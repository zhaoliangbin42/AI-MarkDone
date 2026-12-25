import { outlineIcon } from '../../../assets/workspaceIcons';
import { getOutlineRailItemsCss, renderOutlineRailItems } from '../components/outlineRail';
import { createCanonicalMarkdownSource, semanticContent } from '../../../services/semantic-content/SemanticContent';
import type { ConversationSurfacePortV1, ConversationSurfaceFrameV1 } from '../../../contracts/conversationSurface';
import { findOutlineHeaders, readMountedMessageOutline, readOutlineHeaderBottom, readOutlineWorkspace, type MountedHeading } from '../../../drivers/content/chatgpt/messageOutline';
import { AppearanceScope } from '../../../style/appearanceScope';
import { createAppearanceSnapshot, type AppearanceSnapshot } from '../../../style/appearance';
import { normalizeNavigationScale } from '../../../core/settings/migrations';
import { subscribeLocaleChange, t } from '../components/i18n';
import type { ChatGPTDirectorySettings } from '../../../core/settings/types';

const REVEAL_DELAY_MS = 240;
const MIN_OUTLINE_TOP = 96;
const HEADER_GAP = 16;
const css = `
:host { position:fixed; font-family:var(--aimd-font-family-sans); transform-origin:top right; pointer-events:none; }
nav {
    pointer-events:auto; box-sizing:border-box; display:flex; flex-direction:column; gap:calc(var(--aimd-space-1) / 2);
    width:calc(var(--aimd-space-4) * 2); max-width:var(--_outline-width);
    max-height:var(--_outline-height); overflow-x:hidden; overflow-y:auto;
    overscroll-behavior:contain; scrollbar-width:thin;
    padding:var(--aimd-space-1) 0; border:0; background:transparent; box-shadow:none;
}
nav:not([data-open]) { max-height:var(--_outline-compact-height); }
nav[data-open="1"] { width:var(--_outline-width); transform:translateX(var(--_outline-shift)); gap:var(--aimd-space-1); }
${getOutlineRailItemsCss('nav', '[data-open="1"]')}
nav[data-open="1"] .aimd-outline-item {
    padding-inline:var(--aimd-space-2); border-radius:var(--aimd-radius-md);
}
nav[data-open="1"] .aimd-outline-item:hover { background:var(--aimd-interactive-hover); }
nav[data-open="1"] .aimd-outline-item:active { background:var(--aimd-interactive-selected); }
nav[data-open="1"] {
    padding:var(--aimd-space-2);
    background:var(--aimd-bg-surface);
    border-radius:var(--aimd-radius-xl);
    box-shadow:var(--aimd-shadow-sm);
}
nav[data-collapsed="1"]:not([data-open]) { padding:0; overflow:hidden; }
nav[data-collapsed="1"]:not([data-open]) .aimd-outline-item { display:none; }
.outline-toggle {
    all:unset; box-sizing:border-box; flex:none; display:flex; align-items:center; justify-content:center;
    width:100%; min-height:calc(var(--aimd-space-4) * 2); cursor:pointer; font:inherit;
    color:var(--aimd-text-secondary); background:var(--aimd-bg-surface); border:1px solid var(--aimd-border-subtle);
    border-radius:var(--aimd-radius-lg); gap:var(--aimd-space-2);
}
.outline-toggle svg { flex:none; width:var(--aimd-space-5); height:var(--aimd-space-5); }
.outline-toggle span { display:none; }
nav[data-open] .outline-toggle { border-color:transparent; justify-content:flex-start; padding-inline:var(--aimd-space-2); }
nav[data-open] .outline-toggle span { display:block; font-size:var(--aimd-text-sm); font-weight:var(--aimd-font-semibold); overflow-wrap:anywhere; }
.outline-toggle:hover { color:var(--aimd-text-accent); background:var(--aimd-interactive-hover); }
.outline-toggle:focus-visible { outline:2px solid var(--aimd-focus-ring); outline-offset:-2px; }
@media (prefers-reduced-motion:reduce) { button { transition:none; } }
`;

type OutlineEntry = { root: HTMLElement; headings: MountedHeading[] };
type OutlineOptions = Partial<Pick<ChatGPTDirectorySettings, 'outlineLevels' | 'outlineCollapsed'>>;

function visibleHeadings(headings: MountedHeading[], levels: ChatGPTDirectorySettings['outlineLevels']): MountedHeading[] {
    // A multi-heading reply can legitimately have just one top-level heading.
    if (headings.length < 2) return [];
    if (levels === 'all') return headings;
    const ranks = [...new Set(headings.map(heading => heading.level))].sort((a, b) => a - b);
    const limit = levels === 'one' ? ranks[0] : ranks[1] ?? ranks[0];
    return headings.filter(heading => heading.level <= limit);
}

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
    private unsubscribeLocale: (() => void) | null = null;
    private entries: OutlineEntry[] = [];
    private current: HTMLElement | null = null;
    private readonly toggle = document.createElement('button');
    private buttons: HTMLButtonElement[] = [];
    private compactScrollTop = 0;
    private collapsed = false;
    private levels: ChatGPTDirectorySettings['outlineLevels'] = 'all';
    private activeButton: HTMLElement | null = null;
    private outlineCache = new WeakMap<object, { markdown: string; headings: readonly {text:string;level:number}[] }>();
    private enabled = true;
    private scale = 1;
    private position: ChatGPTDirectorySettings['outlinePosition'] = 'page';
    private trigger: ChatGPTDirectorySettings['outlineTrigger'] = 'hover';
    private hoverTimer: number | null = null;
    private pointerDown = false;
    private headers: HTMLElement[] = [];
    private observed: Element[] = [];
    private raf: number | null = null;
    private observer: ResizeObserver | null = null;
    private initialized = false;
    constructor(private surface: ConversationSurfacePortV1) {
        this.host = document.createElement('div'); this.host.id = 'aimd-reply-outline';
        this.host.dataset.aimdRole = 'reply-outline';
        const shadow = this.host.attachShadow({mode:'open'});
        this.scope = AppearanceScope.forShadowRoot(shadow); this.scope.apply(createAppearanceSnapshot('light'));
        const style = document.createElement('style'); style.textContent = css;
        this.nav = document.createElement('nav');
        this.toggle.type = 'button';
        this.toggle.className = 'outline-toggle';
        this.toggle.dataset.action = 'toggle-outline';
        this.toggle.innerHTML = outlineIcon + '<span></span>';
        this.toggle.setAttribute('aria-expanded', 'false');
        this.toggle.addEventListener('click', () => {
            if (this.isOpen) this.dismiss(true);
            else this.reveal();
        });
        this.nav.addEventListener('pointerenter', event => {
            if (event.pointerType === 'touch' || event.buttons || this.trigger !== 'hover' || this.isOpen) return;
            this.cancelHover();
            this.hoverTimer = window.setTimeout(() => this.reveal(), REVEAL_DELAY_MS);
        });
        this.nav.addEventListener('pointerleave', event => {
            this.cancelHover();
            if (event.pointerType === 'touch') return;
            if (this.collapsed || (this.trigger === 'hover' && !shadow.activeElement)) this.dismiss();
        });
        this.nav.addEventListener('pointerdown', () => {
            this.cancelHover();
            this.pointerDown = true;
        });
        this.nav.addEventListener('pointercancel', () => { this.pointerDown = false; });
        this.nav.addEventListener('focusin', event => { if (event.target !== this.toggle && !this.pointerDown) this.reveal(); });
        this.nav.addEventListener('focusout', event => {
            if (!this.nav.contains(event.relatedTarget as Node | null)) this.dismiss();
        });
        shadow.append(style, this.nav);
    }
    private get isOpen(): boolean { return this.nav.dataset.open === '1'; }
    private cancelHover(): void {
        if (this.hoverTimer !== null) window.clearTimeout(this.hoverTimer);
        this.hoverTimer = null;
    }
    private reveal(): void {
        this.cancelHover();
        if (this.isOpen || this.host.hidden || !this.enabled || !this.initialized) return;
        this.nav.dataset.open = '1';
        if (this.collapsed) this.toggle.setAttribute('aria-expanded', 'true');
        document.addEventListener('pointerdown', this.onOutside, true);
        document.addEventListener('keydown', this.onEscape, true);
    }
    private onOutside = (event: Event): void => {
        if (!event.composedPath().includes(this.host)) this.dismiss();
    };
    private onEscape = (event: KeyboardEvent): void => {
        if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return;
        this.dismiss(this.collapsed && !!this.host.shadowRoot?.activeElement);
        event.preventDefault();
        event.stopPropagation();
    };
    private dismiss(restoreFocus = false): void {
        this.cancelHover();
        this.pointerDown = false;
        if (!this.isOpen) return;
        if (this.collapsed) {
            this.toggle.setAttribute('aria-expanded', 'false');
            if (restoreFocus) this.toggle.focus({ preventScroll:true });
        }
        delete this.nav.dataset.open;
        this.nav.scrollTop = this.compactScrollTop;
        document.removeEventListener('pointerdown', this.onOutside, true);
        document.removeEventListener('keydown', this.onEscape, true);
        if (!restoreFocus) (this.host.shadowRoot?.activeElement as HTMLElement | null)?.blur();
    }
    private endPointer = (): void => { this.pointerDown = false; };
    init(): void {
        if (this.initialized) return;
        this.initialized = true;
        document.body.append(this.host);
        const updateLabels = () => {
            const label = t('replyOutlineLabel');
            this.nav.setAttribute('aria-label', label);
            this.toggle.setAttribute('aria-label', label);
            this.toggle.querySelector('span')!.textContent = label;
        };
        updateLabels();
        this.unsubscribeLocale = subscribeLocaleChange(updateLabels);
        this.unsubscribe = this.surface.subscribeFrame(frame => this.capture(frame));
        document.addEventListener('scroll', this.schedule, {capture:true, passive:true});
        window.addEventListener('resize', this.onResize);
        document.addEventListener('pointerup', this.endPointer, true);
        this.observer = new ResizeObserver(this.schedule);
        if (this.enabled) this.observer.observe(document.body);
        this.capture(this.surface.readFrame());
    }
    setAppearance(value: AppearanceSnapshot): void {
        if (this.scope.apply(value)) this.schedule();
    }
    setSettings(
        enabled: boolean, scale: number,
        position: ChatGPTDirectorySettings['outlinePosition'] = 'page',
        trigger: ChatGPTDirectorySettings['outlineTrigger'] = 'hover',
        { outlineLevels = 'all', outlineCollapsed = false }: OutlineOptions = {},
    ): void {
        const levelsChanged = this.levels !== outlineLevels;
        if (levelsChanged || this.collapsed !== outlineCollapsed) this.current = null;
        if (!this.current || this.position !== position || this.trigger !== trigger) this.dismiss();
        this.levels = outlineLevels;
        this.collapsed = outlineCollapsed;
        this.position = position;
        this.trigger = trigger;
        const wasEnabled = this.enabled;
        this.enabled = enabled;
        this.scale = normalizeNavigationScale(scale) / 100;
        if (!enabled) {
            this.reset();
            if (this.raf !== null) cancelAnimationFrame(this.raf);
            this.raf = null;
            return;
        }
        if ((!wasEnabled || levelsChanged) && this.initialized) {
            this.observer?.observe(document.body);
            this.capture(this.surface.readFrame());
        } else this.schedule();
    }
    private reset(): void {
        this.hide();
        this.observer?.disconnect();
        this.observed = [];
        this.headers = [];
        this.entries = [];
        this.current = null;
        this.activeButton = null;
        this.buttons = [];
        this.nav.replaceChildren();
    }
    private capture(frame: ConversationSurfaceFrameV1): void {
        if (!this.enabled) return;
        this.headers = findOutlineHeaders();
        const previous = this.entries.find(e => e.root === this.current);
        this.entries = frame.obtainedTurns.flatMap(item => {
            const root = item.materialization?.assistantElement;
            if (!root?.isConnected) return [];
            let cached = this.outlineCache.get(item.turn);
            if (!cached || cached.markdown !== item.turn.assistantMarkdown) {
                const compiled = semanticContent.compile(createCanonicalMarkdownSource(item.turn.assistantMarkdown, {producer:'page-reply-outline'}));
                const structure = compiled.status === 'ready' ? semanticContent.project(compiled.document, {kind:'reader-structure'}) : null;
                const headings = structure?.status === 'ready' && structure.kind === 'reader-structure' ? structure.outline : [];
                cached = { markdown: item.turn.assistantMarkdown, headings };
                this.outlineCache.set(item.turn, cached);
            }
            const mounted = readMountedMessageOutline(root, cached.headings);
            return [{root, headings:visibleHeadings(mounted, this.levels)}];
        });
        const next = this.entries.find(e => e.root === this.current);
        if (!previous || !next || previous.headings.length !== next.headings.length || previous.headings.some((h,i)=>h.element!==next.headings[i].element || h.text!==next.headings[i].text)) this.current = null;
        this.schedule();
    }
    private onResize = (): void => {
        if (!this.enabled) return;
        this.headers = findOutlineHeaders();
        this.schedule();
    };
    private schedule = (): void => {
        if (!this.initialized || !this.enabled || this.raf !== null) return;
        this.raf = requestAnimationFrame(() => { this.raf = null; this.update(); });
    };
    private hide(): void {
        this.dismiss();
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
    private observeLayout(elements: Element[]): void {
        if (elements.length === this.observed.length && elements.every((el, i) => el === this.observed[i])) return;
        this.observer?.disconnect();
        this.observer?.observe(document.body);
        elements.forEach(el => this.observer?.observe(el));
        this.observed = elements;
    }
    private update(): void {
        if (!this.initialized || !this.enabled) return;
        const topInset = Math.max(MIN_OUTLINE_TOP, readOutlineHeaderBottom(this.headers) + HEADER_GAP);
        const active = this.readActiveEntry(topInset);
        if (!active || !active.headings.length) {
            this.hide();
            this.observeLayout(this.headers);
            if (this.nav.childElementCount) {
                this.nav.replaceChildren();
                this.buttons = [];
                this.activeButton = null;
                this.current = null;
            }
            return;
        }
        const workspace = readOutlineWorkspace(active.root);
        this.observeLayout([active.root, ...this.headers, ...workspace.observe]);

        // Some ChatGPT turn wrappers span the entire main column. Use the mounted
        // headings to locate the text edge rather than treating the wrapper as text.
        let textLeft = Infinity;
        let selected = 0;
        active.headings.forEach((heading, index) => {
            const rect = heading.element.getBoundingClientRect();
            if (rect.width > 0) textLeft = Math.min(textLeft, rect.left);
            if (rect.top <= topInset + 16) selected = index;
        });
        if (!Number.isFinite(textLeft)) textLeft = active.rect.left;
        const collapsedWidth = 32 * this.scale;
        const gutter = textLeft - workspace.left;
        const inset = Math.min(16, (gutter - collapsedWidth) / 2);
        if (inset < 8 || workspace.right - workspace.left < 128 || textLeft > workspace.right) {
            this.hide();
            return;
        }
        const edge = workspace.left + inset;
        const railRight = this.position === 'page' ? edge + collapsedWidth : Math.max(edge + collapsedWidth, textLeft - 32);
        const available = railRight - edge;
        const beforeText = textLeft - edge - 16;
        const targetWidth = beforeText >= 240 * this.scale ? Math.min(beforeText, 320 * this.scale) : 320 * this.scale;
        const expandedPhysicalWidth = Math.min(targetWidth, workspace.right - edge - 16);
        const shift = Math.max(0, expandedPhysicalWidth - available) / this.scale;
        // Both positions share the same safe top. At the end of a reply, reduce
        // the strip's scroll area instead of pushing it over the page header.
        const top = Math.max(topInset, active.rect.top);
        const availableHeight = innerHeight - top - 32;
        const spacing = Number.parseFloat(getComputedStyle(this.nav).getPropertyValue('--aimd-space-1')) || 4;
        const minimumHeight = this.collapsed ? collapsedWidth : 7 * spacing * this.scale;
        const rowStep = this.collapsed ? 0 : 5.5 * spacing * this.scale;
        const rowsHeight = minimumHeight + (active.headings.length - 1) * rowStep;
        const compactHeight = Math.min(rowsHeight, availableHeight, active.rect.bottom - top);
        if (compactHeight < minimumHeight) {
            this.hide();
            return;
        }

        // Host geometry stays live for late images/fonts and virtualized roots.
        // Finish those reads before changing the fixed outline's presentation.
        if (!this.host.isConnected) document.body.append(this.host);
        if (this.host.hidden) this.host.hidden = false;
        setAttributeIfChanged(this.nav, 'data-layout', available / this.scale >= 200 ? 'rail' : 'labels');
        setAttributeIfChanged(this.nav, 'data-overlap', shift > 0 ? '1' : '0');
        setStyleIfChanged(this.host, '--_outline-width', `${expandedPhysicalWidth / this.scale}px`);
        setStyleIfChanged(this.host, '--_outline-shift', `${shift}px`);
        setStyleIfChanged(this.host, 'transform', `scale(${this.scale})`);
        setStyleIfChanged(this.host, 'right', `${Math.max(0, workspace.viewport - railRight)}px`);
        setStyleIfChanged(this.host, '--_outline-height', `${availableHeight / this.scale}px`);
        setStyleIfChanged(this.host, '--_outline-compact-height', `${compactHeight / this.scale}px`);
        setStyleIfChanged(this.host, 'top', `${top}px`);
        const rebuilding = this.current !== active.root;
        if (rebuilding) {
            this.dismiss();
            this.current = active.root;
            this.nav.dataset.collapsed = this.collapsed ? '1' : '0';
            const highest = Math.min(...active.headings.map(heading => heading.level));
            this.nav.innerHTML = renderOutlineRailItems(active.headings.map((h, index) => ({
                text:h.text, level:h.level, active:index === selected,
                depth: this.levels === 'two' ? Number(h.level !== highest) : undefined,
            })));
            if (this.collapsed) this.nav.prepend(this.toggle);
            this.buttons = Array.from(this.nav.querySelectorAll<HTMLButtonElement>('.aimd-outline-item'));
            this.buttons.forEach((button, index) => {
                const heading = active.headings[index];
                button.addEventListener('click', () => {
                    this.pointerDown = false;
                    if (!this.isOpen && this.trigger === 'click') { this.reveal(); return; }
                    this.dismiss();
                    if (heading.element.isConnected) heading.element.scrollIntoView({
                        block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
                    });
                });
            });
            this.activeButton = this.buttons[selected] ?? null;
        } else {
            const nextActive = this.buttons[selected] ?? null;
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
        // Keep the current marker visible as the strip shortens. Leave the
        // expanded list's scroll position under the user's control.
        const offset = Math.max(0, selected * rowStep + minimumHeight - compactHeight) / this.scale;
        if (rebuilding || this.compactScrollTop !== offset) {
            this.compactScrollTop = offset;
            if (!this.isOpen) this.nav.scrollTop = offset;
        }
    }
    dispose(): void {
        this.initialized = false;
        this.reset();
        document.removeEventListener('pointerup', this.endPointer, true);
        this.observer = null;
        this.unsubscribe?.(); this.unsubscribe=null;
        this.unsubscribeLocale?.(); this.unsubscribeLocale = null;
        document.removeEventListener('scroll',this.schedule,true); window.removeEventListener('resize',this.onResize);
        if (this.raf !== null) cancelAnimationFrame(this.raf); this.raf=null; this.scope.dispose(); this.host.remove();
    }
}
