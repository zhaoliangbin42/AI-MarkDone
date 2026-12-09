import { getOutlineRailItemsCss, renderOutlineRailItems } from '../components/outlineRail';
import { createCanonicalMarkdownSource, semanticContent } from '../../../services/semantic-content/SemanticContent';
import type { ConversationSurfacePortV1, ConversationSurfaceFrameV1 } from '../../../contracts/conversationSurface';
import { readMountedMessageOutline, readMessageLeftGutterBoundary, type MountedHeading } from '../../../drivers/content/chatgpt/messageOutline';
import { AppearanceScope } from '../../../style/appearanceScope';
import { createAppearanceSnapshot, type AppearanceSnapshot } from '../../../style/appearance';
import { normalizeNavigationScale } from '../../../core/settings/migrations';
import { t } from '../components/i18n';

const css = `
:host { position:fixed; z-index:var(--aimd-z-base); font-family:var(--aimd-font-family-sans); transform-origin:top right; }
nav {
    box-sizing:border-box; display:flex; flex-direction:column; gap:calc(var(--aimd-space-1) / 2);
    width:calc(var(--aimd-space-4) * 2); max-width:var(--_outline-width);
    max-height:var(--_outline-height); overflow-x:hidden; overflow-y:auto;
    overscroll-behavior:contain; scrollbar-width:thin;
    padding:var(--aimd-space-1) 0; border:0; background:transparent; box-shadow:none;
}
nav:is(:hover,:focus-within) { width:var(--_outline-width); transform:translate(var(--_outline-shift), var(--_outline-reveal-y)); gap:var(--aimd-space-1); }
${getOutlineRailItemsCss('nav')}
nav:is(:hover,:focus-within) {
    padding:var(--aimd-space-2);
    background:var(--aimd-bg-surface);
    border-radius:var(--aimd-radius-xl);
    box-shadow:var(--aimd-shadow-sm);
}
@media (prefers-reduced-motion:reduce) { button { transition:none; } }
`;

type OutlineEntry = { root: HTMLElement; headings: MountedHeading[] };

function setAttributeIfChanged(element: HTMLElement, name: string, value: string): void {
    if (element.getAttribute(name) !== value) element.setAttribute(name, value);
}

function setStyleIfChanged(element: HTMLElement, name: string, value: string): void {
    if (element.style.getPropertyValue(name) !== value) element.style.setProperty(name, value);
}

export class ChatGPTReplyOutlineController {
    private host: HTMLElement;
    private nav: HTMLElement;
    private scope: AppearanceScope;
    private unsubscribe: (() => void) | null = null;
    private frame: ConversationSurfaceFrameV1;
    private entries: OutlineEntry[] = [];
    private current: HTMLElement | null = null;
    private activeButton: HTMLElement | null = null;
    private outlineCache = new WeakMap<object, readonly {text:string;level:number}[]>();
    private enabled = true;
    private scale = 1;
    private raf: number | null = null;
    private observer: ResizeObserver | null = null;
    private initialized = false;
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
        if (this.initialized) return;
        this.initialized = true;
        document.body.append(this.host);
        this.unsubscribe = this.surface.subscribeFrame(frame => { this.frame = frame; this.capture(); });
        document.addEventListener('scroll', this.schedule, {capture:true, passive:true});
        window.addEventListener('resize', this.schedule);
        this.observer = new ResizeObserver(this.schedule); this.observer.observe(this.nav);
        this.capture();
    }
    setAppearance(value: AppearanceSnapshot): void {
        if (this.scope.apply(value)) this.schedule();
    }
    setSettings(enabled: boolean, scale: number): void {
        const wasEnabled = this.enabled;
        this.enabled = enabled;
        this.scale = normalizeNavigationScale(scale) / 100;
        if (!enabled) {
            this.hide();
            if (this.raf !== null) cancelAnimationFrame(this.raf);
            this.raf = null;
            return;
        }
        if (!wasEnabled && this.initialized) {
            this.frame = this.surface.readFrame();
            this.capture();
        } else this.schedule();
    }
    private capture(): void {
        if (!this.enabled) return;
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
    private schedule = (): void => {
        if (!this.initialized || !this.enabled || this.raf !== null) return;
        this.raf = requestAnimationFrame(() => { this.raf = null; this.update(); });
    };
    private hide(): void {
        if (!this.host.hidden) this.host.hidden = true;
    }
    private readActiveEntry(topInset: number): (OutlineEntry & { rect: DOMRect }) | null {
        let upcoming: (OutlineEntry & { rect: DOMRect }) | null = null;
        for (const entry of this.entries) {
            if (!entry.root.isConnected) continue;
            const rect = entry.root.getBoundingClientRect();
            // Preserve source-order precedence without measuring entries after
            // the first containing reply; an upcoming reply is only a fallback.
            if (rect.top <= topInset && rect.bottom > topInset) return { ...entry, rect };
            if (!upcoming && rect.top > topInset && rect.top < innerHeight * .65) upcoming = { ...entry, rect };
        }
        return upcoming;
    }
    private update(): void {
        if (!this.initialized || !this.enabled) return;
        const topInset = 80;
        const active = this.readActiveEntry(topInset);
        if (!active || active.headings.length < 2) { this.hide(); return; }
        const contentLeft = readMessageLeftGutterBoundary(active.rect.left);
        const collapsedWidth = 32 * this.scale;
        const viewportWidth = document.documentElement.clientWidth || innerWidth;
        const rightLimit = Math.min(viewportWidth - 8, active.rect.right - 8);
        const railRight = Math.min(rightLimit, Math.max(active.rect.left - 8, contentLeft + collapsedWidth + 8));
        const available = Math.max(0, railRight - contentLeft - 8);
        if (available < collapsedWidth) { this.hide(); return; }
        // Reveal at a useful reading width; the compact strip stays in its gutter.
        const expandedPhysicalWidth = Math.min(320 * this.scale, Math.max(0, viewportWidth - contentLeft - 24));
        const shift = Math.max(0, expandedPhysicalWidth - available) / this.scale;
        const anchorTop = Math.max(topInset, active.rect.top);
        const spacing = Number.parseFloat(getComputedStyle(this.nav).getPropertyValue('--aimd-space-1')) || 4;
        const compactHeight = Math.min((active.headings.length * spacing * 2.5 + Math.max(0, active.headings.length - 1) * spacing / 2 + spacing * 2) * this.scale, Math.max(0, innerHeight - anchorTop - 32));
        const top = Math.min(anchorTop, active.rect.bottom - compactHeight);
        let selected = 0;
        active.headings.forEach((h,i) => { if (h.element.getBoundingClientRect().top <= topInset + 16) selected = i; });

        // Host geometry stays live for late images/fonts and virtualized roots.
        // Finish those reads before changing the fixed outline's presentation.
        if (!this.host.isConnected) document.body.append(this.host);
        if (this.host.hidden) this.host.hidden = false;
        setAttributeIfChanged(this.nav, 'aria-label', t('replyOutlineLabel'));
        setAttributeIfChanged(this.nav, 'data-layout', available / this.scale >= 200 ? 'rail' : 'labels');
        setAttributeIfChanged(this.nav, 'data-overlap', shift > 0 ? '1' : '0');
        setStyleIfChanged(this.host, '--_outline-width', `${expandedPhysicalWidth / this.scale}px`);
        setStyleIfChanged(this.host, '--_outline-shift', `${shift}px`);
        setStyleIfChanged(this.host, 'transform', `scale(${this.scale})`);
        setStyleIfChanged(this.host, 'right', `${Math.max(0, viewportWidth - railRight)}px`);
        setStyleIfChanged(this.host, '--_outline-reveal-y', `${Math.max(0, 8 - top) / this.scale}px`);
        setStyleIfChanged(this.host, '--_outline-height', `${Math.max(0, innerHeight - Math.max(8, top) - 32) / this.scale}px`);
        setStyleIfChanged(this.host, 'top', `${top}px`);
        if (this.current !== active.root) {
            this.current = active.root;
            this.nav.innerHTML = renderOutlineRailItems(active.headings.map((h, index) => ({ text:h.text, level:h.level, active:index === selected })));
            Array.from(this.nav.querySelectorAll<HTMLButtonElement>('button')).forEach((button, index) => {
                const heading = active.headings[index];
                button.addEventListener('click', () => { if (heading?.element.isConnected) heading.element.scrollIntoView({block:'center',behavior:'smooth'}); });
            });
            this.activeButton = this.nav.children[selected] as HTMLElement | undefined ?? null;
        } else {
            const nextActive = this.nav.children[selected] as HTMLElement | undefined ?? null;
            if (nextActive !== this.activeButton) {
                if (this.activeButton) {
                    this.activeButton.dataset.active = '0';
                    this.activeButton.removeAttribute('aria-current');
                }
                if (nextActive) {
                    nextActive.dataset.active = '1';
                    nextActive.setAttribute('aria-current', 'location');
                }
                this.activeButton = nextActive;
            }
        }
    }
    dispose(): void {
        this.initialized = false;
        this.observer?.disconnect(); this.observer=null;
        this.unsubscribe?.(); this.unsubscribe=null;
        document.removeEventListener('scroll',this.schedule,true); window.removeEventListener('resize',this.schedule);
        if (this.raf !== null) cancelAnimationFrame(this.raf); this.raf=null; this.scope.dispose(); this.host.remove();
    }
}
