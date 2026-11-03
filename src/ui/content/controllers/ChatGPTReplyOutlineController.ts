import { createCanonicalMarkdownSource, semanticContent } from '../../../services/semantic-content/SemanticContent';
import type { ConversationSurfacePortV1, ConversationSurfaceFrameV1 } from '../../../contracts/conversationSurface';
import { readMountedMessageOutline, readMessageLeftGutterBoundary, type MountedHeading } from '../../../drivers/content/chatgpt/messageOutline';
import { AppearanceScope } from '../../../style/appearanceScope';
import { createAppearanceSnapshot, type AppearanceSnapshot } from '../../../style/appearance';
import { normalizeNavigationScale } from '../../../core/settings/migrations';
import { t } from '../components/i18n';

const css = `
:host { position:fixed; z-index:var(--aimd-z-panel); font-family:var(--aimd-font-family-sans); transform-origin:top right; }
nav { box-sizing:border-box; display:grid; gap:var(--aimd-space-1); width:calc(var(--aimd-space-4) * 2); max-height:var(--_outline-height); overflow:auto; padding:var(--aimd-space-1); border-radius:var(--aimd-radius-lg); background:var(--aimd-bg-surface); box-shadow:var(--aimd-shadow-sm); }
nav:hover,nav:focus-within { width:var(--_outline-width); }
button { display:flex; align-items:center; gap:var(--aimd-space-2); border:0; background:transparent; color:var(--aimd-text-secondary); border-radius:var(--aimd-radius-sm); min-height:var(--aimd-space-5); padding:var(--aimd-space-1); text-align:left; cursor:pointer; font:inherit; font-size:var(--aimd-text-xs); }
button::before { content:''; width:var(--aimd-space-3); height:var(--aimd-space-1); background:var(--aimd-border-strong); flex:none; border-radius:var(--aimd-radius-full); }
button[data-active='1'],button:hover { color:var(--aimd-interactive-primary); background:var(--aimd-interactive-hover); }
button[data-active='1']::before { background:var(--aimd-interactive-primary); }
button:focus-visible { outline:2px solid var(--aimd-focus-ring); }
span { display:none; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-inline-start:calc(var(--aimd-space-2) * var(--level)); }
nav:hover span,nav:focus-within span { display:block; }
`;
export class ChatGPTReplyOutlineController {
    private host: HTMLElement;
    private nav: HTMLElement;
    private scope: AppearanceScope;
    private unsubscribe: (() => void) | null = null;
    private frame: ConversationSurfaceFrameV1;
    private entries: Array<{ root: HTMLElement; headings: MountedHeading[] }> = [];
    private current: HTMLElement | null = null;
    private outlineCache = new WeakMap<object, readonly {text:string;level:number}[]>();
    private enabled = true;
    private scale = 1;
    private raf: number | null = null;
    private observer: ResizeObserver | null = null;
    constructor(private surface: ConversationSurfacePortV1) {
        this.frame = surface.readFrame();
        this.host = document.createElement('div'); this.host.id = 'aimd-reply-outline';
        this.host.dataset.aimdRole = 'reply-outline';
        const shadow = this.host.attachShadow({mode:'open'});
        this.scope = AppearanceScope.forShadowRoot(shadow); this.scope.apply(createAppearanceSnapshot('light'));
        const style = document.createElement('style'); style.textContent = css;
        this.nav = document.createElement('nav'); shadow.append(style, this.nav);
    }
    init(): void {
        if (this.unsubscribe) return;
        document.body.append(this.host);
        this.unsubscribe = this.surface.subscribeFrame(frame => { this.frame = frame; this.capture(); });
        document.addEventListener('scroll', this.schedule, {capture:true, passive:true});
        window.addEventListener('resize', this.schedule);
        this.observer = new ResizeObserver(this.schedule); this.observer.observe(this.nav);
        this.capture();
    }
    setAppearance(value: AppearanceSnapshot): void { this.scope.apply(value); }
    setSettings(enabled: boolean, scale: number): void { this.enabled = enabled; this.scale = normalizeNavigationScale(scale) / 100; this.schedule(); }
    private capture(): void {
        const previous = this.entries.find(e => e.root === this.current);
        this.entries = this.frame.obtainedTurns.flatMap(item => {
            const root = item.materialization?.assistantElement;
            if (!root?.isConnected) return [];
            let expected = this.outlineCache.get(item.turn);
            if (!expected) {
                const compiled = semanticContent.compile(createCanonicalMarkdownSource(item.turn.assistantMarkdown, {producer:'page-reply-outline'}));
                const structure = compiled.status === 'ready' ? semanticContent.project(compiled.document, {kind:'reader-structure'}) : null;
                expected = structure?.status === 'ready' && structure.kind === 'reader-structure' ? structure.outline : [];
                this.outlineCache.set(item.turn, expected);
            }
            return [{root, headings:readMountedMessageOutline(root, expected)}];
        });
        const next = this.entries.find(e => e.root === this.current);
        if (!previous || !next || previous.headings.length !== next.headings.length || previous.headings.some((h,i)=>h.element!==next.headings[i].element || h.text!==next.headings[i].text)) this.current = null;
        this.schedule();
    }
    private schedule = (): void => { if (this.raf === null) this.raf = requestAnimationFrame(() => { this.raf = null; this.update(); }); };
    private update(): void {
        const topInset = 80;
        const candidates = this.entries.filter(e => e.root.isConnected).map(e => ({...e, rect:e.root.getBoundingClientRect()}));
        const active = candidates.find(e => e.rect.top <= topInset && e.rect.bottom > topInset)
            ?? candidates.find(e => e.rect.top > topInset && e.rect.top < innerHeight * .65);
        if (!this.enabled || !active || active.headings.length < 2 || active.rect.left < 60) { this.host.hidden = true; return; }
        const contentLeft = readMessageLeftGutterBoundary(active.rect.left);
        const available = Math.max(0, active.rect.left - contentLeft - 16);
        if (available < 40 * this.scale) { this.host.hidden = true; return; }
        this.host.hidden = false;
        if (!this.host.isConnected) document.body.append(this.host);
        this.nav.setAttribute('aria-label', t('replyOutlineLabel'));
        this.host.style.setProperty('--_outline-width', `${Math.min(240, available / this.scale)}px`);
        this.host.style.setProperty('--_outline-height', `${Math.max(80, innerHeight - topInset - 32) / this.scale}px`);
        this.host.style.transform = `scale(${this.scale})`;
        this.host.style.right = `${Math.max(0, innerWidth - active.rect.left + 8)}px`;
        if (this.current !== active.root) {
            this.current = active.root;
            const base = Math.min(...active.headings.map(h=>h.level));
            this.nav.replaceChildren(...active.headings.map(h => {
                const button = document.createElement('button'); button.type = 'button'; button.title = h.text;
                button.setAttribute('aria-label', h.text); const text = document.createElement('span'); text.textContent = h.text;
                text.style.setProperty('--level', String(h.level - base)); button.append(text);
                button.addEventListener('click', () => { if (h.element.isConnected) h.element.scrollIntoView({block:'center',behavior:'smooth'}); });
                return button;
            }));
        }
        const height = this.nav.getBoundingClientRect().height;
        const top = Math.min(Math.max(topInset, active.rect.top), active.rect.bottom - height);
        this.host.style.top = `${top}px`;
        let selected = 0;
        active.headings.forEach((h,i) => { if (h.element.getBoundingClientRect().top <= topInset + 16) selected = i; });
        Array.from(this.nav.children).forEach((el,i) => { (el as HTMLElement).dataset.active = String(Number(i === selected)); });
    }
    dispose(): void {
        this.observer?.disconnect(); this.observer=null;
        this.unsubscribe?.(); this.unsubscribe=null;
        document.removeEventListener('scroll',this.schedule,true); window.removeEventListener('resize',this.schedule);
        if (this.raf !== null) cancelAnimationFrame(this.raf); this.raf=null; this.scope.dispose(); this.host.remove();
    }
}
