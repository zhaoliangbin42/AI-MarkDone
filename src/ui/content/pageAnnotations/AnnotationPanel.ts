import { getMarkdownThemeCss } from '../../../services/renderer/markdownTheme';
import { getKatexStylesheetHref, getKatexCssWithRuntimeFontUrls, getKatexRuntimeFontFaceCss } from '../../../core/export/katexAssets';
import { AppearanceScope } from '../../../style/appearanceScope';
import { createAppearanceSnapshot, type AppearanceSnapshot } from '../../../style/appearance';
import { ANNOTATION_PANEL_FILTERS, type AnnotationPanelFilter, type AnnotationPanelPreferences, type AnnotationPanelState } from '../../../contracts/annotationPanel';
import { annotationPanelClient } from '../../../drivers/shared/clients/annotationPanelClient';
import { createHighlightSwatches, getHighlightSwatchesCss, type HighlightColor } from '../components/HighlightSwatches';
import { subscribeLocaleChange, t } from '../components/i18n';
import { getChoiceStateCss, getSurfaceFrameCss } from '../components/styles/surfaceMaterialCss';
import { xIcon, moreHorizontalIcon } from '../../../assets/workspaceIcons';
import { panelLeftIcon, pinIcon } from '../../../assets/icons';
export type AnnotationPanelItem = {
    id: string;
    kind: 'notes' | HighlightColor;
    quote: string;
    sourceMarkdown?: string;
    comment: string;
    position: number;
    updatedAt: number;
};
export type AnnotationPanelSnapshot = {
    documentKey: string | null;
    items: AnnotationPanelItem[];
    failed: boolean;
    loading?: boolean;
};
export type AnnotationPanelMarkdownRenderer = (markdown: string) => string;
export type AnnotationPanelRendererLoader = () => Promise<AnnotationPanelMarkdownRenderer>;
type AnnotationPanelCard = {
    item: AnnotationPanelItem;
    documentKey: string | null;
    element: HTMLElement;
    quote: HTMLElement;
    label: HTMLElement;
    more: HTMLButtonElement;
    actions: HTMLElement;
    swatches: HTMLElement;
    locate: HTMLButtonElement;
    remove: HTMLButtonElement;
    renderedSource?: string;
    renderedQuote?: string;
    rendererUsed?: AnnotationPanelMarkdownRenderer | null;
};
function samePanelItem(left: AnnotationPanelItem, right: AnnotationPanelItem): boolean {
    return left.id === right.id && left.kind === right.kind && left.quote === right.quote
        && left.sourceMarkdown === right.sourceMarkdown && left.comment === right.comment
        && left.position === right.position && left.updatedAt === right.updatedAt;
}
export type AnnotationPanelPort = {
    act: (action: 'locate' | 'edit' | 'delete', id: string, documentKey: string | null) => Promise<void>;
    recolor: (id: string, color: HighlightColor, documentKey: string | null) => Promise<void>;
    retry: () => Promise<void>;
    dockWidthChanged?: (width: number) => void;
    changed?: (open: boolean, count: number) => void;
};
type Geometry = {
    left: number;
    top: number;
    width: number;
    height: number;
};
export function clampAnnotationPanelGeometry(rect: Geometry, viewport: {
    left: number;
    top: number;
    width: number;
    height: number;
}): Geometry {
    const gap = 8;
    const width = Math.max(1, Math.min(viewport.width / 2, Math.max(Math.min(280, viewport.width / 2), rect.width)));
    const height = Math.max(1, Math.min(Math.max(1, viewport.height - gap * 2), Math.max(width < 280 ? 400 : 300, rect.height)));
    return { width, height, left: Math.max(viewport.left + gap, Math.min(rect.left, viewport.left + viewport.width - gap - width)), top: Math.max(viewport.top + gap, Math.min(rect.top, viewport.top + viewport.height - gap - height)) };
}
const css = `
:host { container:sticky-panel / size; position:fixed; z-index:var(--aimd-z-panel); color:var(--aimd-text-primary); font-family:var(--aimd-font-family-sans); }
* { box-sizing:border-box; }
${getSurfaceFrameCss()}
.panel { width:100%; height:100%; display:flex; flex-direction:column; overflow:hidden; font-size:var(--aimd-text-sm); }
header { display:flex; flex-wrap:wrap; align-items:center; gap:var(--aimd-space-1); padding:var(--aimd-space-2); cursor:move; touch-action:none; border-bottom:1px solid var(--aimd-border-subtle); }
header, .filters, footer, .status { flex-shrink:0; }
.status:empty { display:none; }
header strong { flex:1 0 auto; min-width:0; max-width:100%; overflow-wrap:anywhere; font-size:var(--aimd-text-base); font-weight:var(--aimd-font-semibold); line-height:var(--aimd-leading-normal); }
.count { color:var(--aimd-text-secondary); font-variant-numeric:tabular-nums; }
button { cursor:pointer; font:inherit; color:inherit; background:transparent; border:0; border-radius:var(--aimd-radius-sm); padding:var(--aimd-space-1) var(--aimd-space-2); }
button:hover { background:var(--aimd-interactive-hover); }
button[aria-pressed='true'] { background:var(--aimd-interactive-selected); color:var(--aimd-text-accent); }
${getChoiceStateCss()}
button:focus-visible,header:focus-visible { outline:2px solid var(--aimd-focus-ring); outline-offset:-2px; } button:disabled { opacity:.5; cursor:default; }
.icon { width:var(--aimd-size-control-icon-panel); height:var(--aimd-size-control-icon-panel); display:grid; place-items:center; padding:var(--aimd-space-1); } svg { width:var(--aimd-space-4); height:var(--aimd-space-4); }
.filters { display:flex; flex-wrap:wrap; gap:var(--aimd-space-1); padding:var(--aimd-space-2); border-bottom:1px solid var(--aimd-border-subtle); }
.filters button { display:flex; gap:var(--aimd-space-1); align-items:center; font-size:var(--aimd-text-sm); min-height:var(--aimd-size-control-compact); border-radius:var(--aimd-radius-lg); }
.dot { width:var(--aimd-space-2); height:var(--aimd-space-2); border-radius:var(--aimd-radius-full); flex:none; background:var(--aimd-border-strong); }
[data-color='yellow'] { --_mark-color:var(--aimd-highlight-yellow); } [data-color='blue'] { --_mark-color:var(--aimd-highlight-blue); } [data-color='red'] { --_mark-color:var(--aimd-highlight-red); }
[data-color] .dot { background:var(--_mark-color); }
.items { flex:1; min-height:0; overflow:hidden auto; overscroll-behavior:contain; padding:0 var(--aimd-space-3); }
article { padding:var(--aimd-space-3) 0; border-bottom:1px solid var(--aimd-border-subtle); overflow-wrap:anywhere; }
.meta { display:flex; align-items:center; gap:var(--aimd-space-2); color:var(--aimd-text-secondary); font-size:var(--aimd-text-sm); margin-bottom:var(--aimd-space-2); font-variant-numeric:tabular-nums; }
.meta .item-more { margin-inline-start:auto; color:var(--aimd-text-secondary); }
.actions > button { min-height:var(--aimd-size-control-icon-panel); }
.actions[hidden] { display:none; }
.quote { margin:0; line-height:var(--aimd-leading-normal); }
.quote[data-plain='true'] { white-space:pre-wrap; }
:host([data-mode='docked']) { z-index:var(--aimd-z-base); }
.note { white-space:pre-wrap; line-height:var(--aimd-leading-normal); padding:var(--aimd-space-2); margin:var(--aimd-space-2) 0 0; background:var(--aimd-bg-secondary); border-radius:var(--aimd-radius-sm); }
.actions { display:flex; flex-wrap:wrap; align-items:center; gap:var(--aimd-space-1); margin-top:var(--aimd-space-2); }
.status { margin:0; padding:var(--aimd-space-2) var(--aimd-space-3); color:var(--aimd-text-secondary); line-height:var(--aimd-leading-normal); overflow-wrap:anywhere; }
footer[hidden] { display:none; }
footer { border-top:1px solid var(--aimd-border-subtle); padding:var(--aimd-space-2); padding-right:var(--aimd-space-6); display:flex; flex-wrap:wrap; }
.resize { position:absolute; right:0; bottom:0; width:var(--aimd-space-6); height:var(--aimd-space-6); cursor:nwse-resize; touch-action:none; padding:var(--aimd-space-1); }
.resize::after { content:''; display:block; width:var(--aimd-space-2); height:var(--aimd-space-2); border-right:2px solid var(--aimd-border-strong); border-bottom:2px solid var(--aimd-border-strong); }
.resize-left { left:0; right:auto; cursor:nesw-resize; }
.resize-left::after { transform:rotate(90deg); }
:host([data-mode='docked']) .panel { border-radius:0; box-shadow:none; }
:host([data-mode='docked']) header { cursor:default; }
:host([data-mode='docked']) .resize { display:none; }
.dock-resize { display:none; position:absolute; left:0; top:0; bottom:0; width:var(--aimd-space-2); padding:0; border-radius:0; cursor:ew-resize; touch-action:none; }
:host([data-mode='docked']) .dock-resize { display:block; }
.dock-resize:hover,.dock-resize:focus-visible { background:var(--aimd-interactive-hover); }
[data-action='dock'] svg { transform:rotate(180deg); }
/* Let filters and excerpts share a scrollport when wrapping consumes the panel. */
@container sticky-panel (max-height: 360px) {
  .panel { overflow-y:auto; overscroll-behavior:contain; }
  header { position:sticky; top:0; background:var(--aimd-workspace-card); z-index:var(--aimd-z-base); }
  .items { flex:none; overflow:visible; padding-bottom:var(--aimd-space-6); }
  .items:empty { display:none; }
}
${getMarkdownThemeCss('.quote')}
${getHighlightSwatchesCss()}
`;
export class AnnotationPanel {
    private host = document.createElement('div');
    private shadow = this.host.attachShadow({ mode: 'open' });
    private scope = AppearanceScope.forShadowRoot(this.shadow);
    private snapshot: AnnotationPanelSnapshot = { documentKey: null, items: [], failed: false };
    private filters = new Set<AnnotationPanelFilter>();
    private filterMemory = new Map<string, AnnotationPanelFilter[]>();
    private preferences: AnnotationPanelPreferences | null = null;
    private visible = false;
    private openRequested = false;
    private rememberOpen = false;
    private presentationEpoch = 0;
    private renderer: AnnotationPanelMarkdownRenderer | null = null;
    private rendererLoading: Promise<AnnotationPanelMarkdownRenderer> | null = null;
    private readonly cards = new Map<string, AnnotationPanelCard>();
    private readonly filterButtons = new Map<AnnotationPanelFilter | 'all', HTMLButtonElement>();
    private nextCardId = 0;
    private initialized = false;
    private disposed = false;
    private revision = 0;
    private mathStylesRequested = false;
    private pending = false;
    private openItemId: string | null = null;
    private unsubscribeLocale: (() => void) | null = null;
    private cancelGesture: (() => void) | null = null;
    private writeQueue: Promise<void> = Promise.resolve();
    private readonly list = document.createElement('div');
    private readonly status = document.createElement('p');
    private readonly filtersEl = document.createElement('div');
    private readonly count = document.createElement('span');
    private readonly lock: HTMLButtonElement;
    private readonly resize: HTMLButtonElement;
    private readonly resizeLeft: HTMLButtonElement;
    private readonly dockResize: HTMLButtonElement;
    private readonly dock: HTMLButtonElement;
    private readonly header = document.createElement('header');
    constructor(private port: AnnotationPanelPort, private persistence = annotationPanelClient,
        private readonly loadRenderer?: AnnotationPanelRendererLoader) {
        this.host.id = 'aimd-annotation-panel';
        this.host.dataset.aimdRole = 'annotation-panel';
        this.host.hidden = true;
        this.scope.apply(createAppearanceSnapshot('light'));
        const style = document.createElement('style');
        style.textContent = css;
        const panel = document.createElement('section');
        panel.className = 'panel aimd-material-surface';
        panel.setAttribute('aria-label', t('annotationPanelTitle'));
        this.header.tabIndex = 0;
        this.header.setAttribute('aria-label', t('annotationPanelMove'));
        const title = document.createElement('strong');
        title.textContent = t('annotationPanelTitle');
        this.count.className = 'count';
        this.lock = this.button(t('annotationPanelLock'), () => { this.cancelGesture?.(); this.preferences = { ...(this.preferences ?? this.readPreferences()), locked: !this.preferences?.locked }; this.revision++; this.applyGeometry(); this.save(true); }, pinIcon);
        this.lock.dataset.action = 'lock';
        const close = this.button(t('btnClose'), () => this.close(), xIcon);
        close.dataset.action = 'close';
        this.dock = this.button(t('annotationPanelDock'), () => this.toggleDock(), panelLeftIcon);
        this.dock.dataset.action = 'dock';
        this.header.append(title, this.count, this.dock, this.lock, close);
        this.filtersEl.className = 'filters';
        this.list.className = 'items';
        this.status.className = 'status';
        this.status.setAttribute('role', 'status');
        const footer = document.createElement('footer');
        const retry = this.button(t('retryAction'), () => void this.run(() => this.port.retry()));
        retry.dataset.action = 'retry';
        footer.append(retry);
        this.resize = this.button(t('pageAnnotationManagerResize'), () => undefined);
        this.resize.textContent = '';
        this.resize.className = 'resize';
        this.resize.dataset.action = 'resize';
        this.resizeLeft = this.button(t('annotationPanelResizeLeft'), () => undefined);
        this.resizeLeft.textContent = '';
        this.resizeLeft.className = 'resize resize-left';
        this.resizeLeft.dataset.action = 'resize-left';
        this.dockResize = this.button(t('annotationPanelResizeWidth'), () => undefined);
        this.dockResize.textContent = '';
        this.dockResize.className = 'dock-resize';
        this.dockResize.dataset.action = 'dock-resize';
        panel.append(this.header, this.filtersEl, this.list, this.status, footer, this.resize, this.resizeLeft, this.dockResize);
        this.shadow.append(style, panel);
        this.unsubscribeLocale = subscribeLocaleChange(() => { title.textContent = t('annotationPanelTitle'); panel.setAttribute('aria-label', t('annotationPanelTitle')); this.header.setAttribute('aria-label', t('annotationPanelMove')); this.lock.setAttribute('aria-label', t('annotationPanelLock')); this.lock.title = t('annotationPanelLock'); close.setAttribute('aria-label', t('btnClose')); close.title = t('btnClose'); retry.textContent = t('retryAction'); retry.setAttribute('aria-label', t('retryAction')); this.resize.setAttribute('aria-label', t('pageAnnotationManagerResize')); this.resizeLeft.setAttribute('aria-label', t('annotationPanelResizeLeft')); this.dockResize.setAttribute('aria-label', t('annotationPanelResizeWidth')); this.applyGeometry(); this.present(); });
        this.list.addEventListener('click', event => {
            if (this.openItemId === null) return;
            const path = event.composedPath();
            if (path.some(node => node instanceof HTMLElement && (node.dataset.action === 'more' || node.classList.contains('actions')))) return;
            this.closeItemActions();
        });
        this.header.addEventListener('pointerdown', e => { if (!(e.target as Element).closest('button'))
            this.startGesture(e, 'move'); });
        this.resize.addEventListener('pointerdown', e => this.startGesture(e, 'right'));
        this.resizeLeft.addEventListener('pointerdown', e => this.startGesture(e, 'left'));
        this.dockResize.addEventListener('pointerdown', e => this.startGesture(e, 'dock'));
        this.host.addEventListener('keydown', e => { if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            if (this.openItemId !== null) this.closeItemActions(true);
            else this.close();
        } });
        this.header.addEventListener('keydown', e => this.keyboardGeometry(e, 'move'));
        this.resize.addEventListener('keydown', e => this.keyboardGeometry(e, 'right'));
        this.resizeLeft.addEventListener('keydown', e => this.keyboardGeometry(e, 'left'));
        this.dockResize.addEventListener('keydown', e => this.keyboardGeometry(e, 'dock'));
    }
    private button(label: string, action: () => void, icon?: string): HTMLButtonElement { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; if (icon) {
        b.innerHTML = icon;
        b.className = 'icon';
    }
    else
        b.textContent = label; b.addEventListener('click', action); return b; }
    init(): void {
        if (this.initialized || this.disposed)
            return;
        this.initialized = true;
        document.addEventListener('pointerdown', this.onOutsidePointer, true);
        window.addEventListener('resize', this.applyGeometry);
        window.visualViewport?.addEventListener('resize', this.applyGeometry);
        window.visualViewport?.addEventListener('scroll', this.applyGeometry);
        const revision = this.revision;
        void this.persistence.load().then(state => { if (this.disposed || revision !== this.revision)
            return; this.preferences = state.preferences; if (state.session?.documentKey)
            this.filterMemory.set(state.session.documentKey, state.session.filters); if (state.session?.documentKey === this.snapshot.documentKey)
            this.filters = new Set(state.session.filters); if (state.session?.open)
            this.open(false); }).catch(() => { if (!this.disposed)
            this.status.textContent = t('annotationPanelStateFailed'); });
    }
    setAppearance(appearance: AppearanceSnapshot): void { this.scope.apply(appearance); }
    isOpen(): boolean { return this.visible; }
    toggle(): void { if (this.openRequested)
        this.close();
    else
        this.open(); }
    open(remember = true): void {
        if (this.disposed) return;
        this.openRequested = true;
        this.rememberOpen ||= remember;
        if (remember) this.revision++;
        this.present();
    }
    close(): void { this.openRequested = false; this.rememberOpen = false; this.presentationEpoch++; this.closeItemActions(); this.cancelGesture?.(); this.visible = false; this.host.hidden = true; this.port.dockWidthChanged?.(0); this.revision++; this.port.changed?.(false, this.snapshot.items.length); this.save(false); }
    update(snapshot: AnnotationPanelSnapshot): void {
        if (this.disposed) return;
        if (this.snapshot.documentKey !== snapshot.documentKey) {
            this.closeItemActions();
            this.cancelGesture?.();
            this.cards.clear();
            this.list.replaceChildren();
            this.filters = new Set(this.filterMemory.get(snapshot.documentKey ?? '') ?? []);
            this.status.textContent = '';
        }
        const items = snapshot.items.filter(item => item.kind !== 'notes');
        const changed = this.snapshot.documentKey !== snapshot.documentKey
            || this.snapshot.failed !== snapshot.failed || this.snapshot.loading !== snapshot.loading
            || this.snapshot.items.length !== items.length
            || items.some((item, index) => !samePanelItem(item, this.snapshot.items[index]!));
        if (changed) {
            this.snapshot = { ...snapshot, items: items.map(item => ({ ...item })) };
            const ids = new Set(items.map(item => item.id));
            for (const [id, card] of this.cards) {
                if (!ids.has(id)) { card.element.remove(); this.cards.delete(id); }
            }
            this.present();
        }
        this.port.changed?.(this.visible, items.length);
    }
    private visibleItems(): AnnotationPanelItem[] {
        return this.snapshot.items.filter(item => !this.filters.size || this.filters.has(item.kind as HighlightColor));
    }
    private present(): void {
        if (!this.openRequested || this.disposed) return;
        // Loading is shared, but presentation belongs to the latest open/document intent.
        // Successful loading commits formatted excerpts once, without a plain-text flash.
        const epoch = ++this.presentationEpoch;
        if (!this.renderer && this.loadRenderer && this.visibleItems().some(item => item.sourceMarkdown?.trim())) {
            if (!this.rendererLoading) {
                try {
                    this.rendererLoading = this.loadRenderer().then(renderer => { this.renderer = renderer; return renderer; });
                } catch (error) { this.rendererLoading = Promise.reject(error); }
            }
            const pending = this.rendererLoading;
            void pending.then(() => {
                if (epoch === this.presentationEpoch && this.openRequested && !this.disposed) this.commitPresentation();
            }, () => {
                if (this.rendererLoading === pending) this.rendererLoading = null;
                if (epoch === this.presentationEpoch && this.openRequested && !this.disposed) this.commitPresentation();
            });
            return;
        }
        this.commitPresentation();
    }
    private commitPresentation(): void {
        const wasVisible = this.visible;
        this.render();
        this.visible = true;
        this.host.hidden = false;
        if (!this.host.isConnected) document.body.append(this.host);
        if (!wasVisible) this.applyGeometry();
        this.port.changed?.(true, this.snapshot.items.length);
        if (this.rememberOpen) { this.rememberOpen = false; this.save(false); }
    }
    private render(): void {
        this.count.textContent = String(this.snapshot.items.length);
        this.shadow.querySelector<HTMLElement>('footer')!.hidden = !this.snapshot.failed;
        const choices: Array<AnnotationPanelFilter | 'all'> = ['all', ...ANNOTATION_PANEL_FILTERS];
        for (const color of choices) {
            const count = color === 'all' ? this.snapshot.items.length : this.snapshot.items.filter(i => i.kind === color).length;
            const label = color === 'all' ? t('annotationPanelAll') : color === 'blue' ? t('highlightColorBlue') : color === 'yellow' ? t('highlightColorYellow') : t('highlightColorRed');
            let b = this.filterButtons.get(color);
            if (!b) {
                b = this.button('', () => { if (color === 'all')
                this.filters.clear();
            else if (this.filters.has(color))
                this.filters.delete(color);
            else
                this.filters.add(color); this.filterMemory.set(this.snapshot.documentKey ?? '', [...this.filters]); this.revision++; this.present(); this.save(false); });
                b.dataset.filter = color;
                b.classList.add('aimd-material-choice');
                if (color !== 'all') {
                    b.dataset.color = color;
                    const dot = document.createElement('i'); dot.className = 'dot'; b.append(dot);
                }
                b.append(document.createTextNode(''));
                this.filterButtons.set(color, b);
                this.filtersEl.append(b);
            }
            const text = `${label} ${count}`;
            if (b.lastChild!.textContent !== text) b.lastChild!.textContent = text;
            b.setAttribute('aria-label', text); b.title = text;
            b.setAttribute('aria-pressed', String(color === 'all' ? this.filters.size === 0 : this.filters.has(color)));
        }
        this.closeItemActions();
        const scrollTop = this.list.scrollTop;
        const focused = this.shadow.activeElement instanceof HTMLElement ? this.shadow.activeElement : null;
        const items = this.visibleItems();
        const visibleIds = new Set(items.map(item => item.id));
        for (const card of this.cards.values()) if (!visibleIds.has(card.item.id)) card.element.remove();
        items.forEach((item, index) => {
            let card = this.cards.get(item.id);
            if (!card) { card = this.createCard(item); this.cards.set(item.id, card); }
            this.updateCard(card, item);
            const current = this.list.children[index] ?? null;
            if (current !== card.element) this.list.insertBefore(card.element, current);
        });
        if (focused?.isConnected && this.shadow.activeElement !== focused) focused.focus({ preventScroll: true });
        this.list.scrollTop = scrollTop;
        this.status.textContent = this.snapshot.failed ? t('annotationPanelLoadFailed') : this.snapshot.loading ? t('loading') : !items.length ? t(this.filters.size ? 'annotationPanelFilteredEmpty' : 'annotationPanelEmpty') : '';
    }
    private createCard(item: AnnotationPanelItem): AnnotationPanelCard {
        const element = document.createElement('article'); element.dataset.id = item.id;
        const meta = document.createElement('div'); meta.className = 'meta';
        const dot = document.createElement('i'); dot.className = 'dot';
        const label = document.createElement('span');
        const quote = document.createElement('div'); quote.className = 'quote';
        const actions = document.createElement('div'); actions.className = 'actions';
        actions.id = `annotation-panel-actions-${this.nextCardId++}`;
        actions.hidden = true; actions.setAttribute('role', 'group');
        const current = () => card.documentKey === this.snapshot.documentKey && this.snapshot.items.some(value => value.id === card.item.id);
        const more = this.button('', () => {
            if (!current()) return;
            const wasOpen = this.openItemId === card.item.id;
            this.closeItemActions();
            if (!wasOpen) {
                this.openItemId = card.item.id; more.setAttribute('aria-expanded', 'true'); actions.hidden = false;
                actions.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
            }
        }, moreHorizontalIcon);
        more.classList.add('item-more'); more.dataset.action = 'more';
        more.setAttribute('aria-expanded', 'false'); more.setAttribute('aria-controls', actions.id);
        const act = (action: 'locate' | 'delete') => {
            if (!current()) return;
            this.closeItemActions();
            void this.run(
                () => this.port.act(action, card.item.id, card.documentKey),
                action === 'locate' ? 'annotationPanelLocateFailed' : 'annotationPanelActionFailed',
            );
        };
        const locate = this.button('', () => act('locate'));
        const remove = this.button('', () => act('delete'));
        const swatches = createHighlightSwatches({ onSelect: color => {
            if (!current()) return;
            this.closeItemActions(); void this.run(() => this.port.recolor(card.item.id, color, card.documentKey));
        } });
        actions.append(locate, swatches, remove); meta.append(dot, label, more); element.append(meta, actions, quote);
        const card: AnnotationPanelCard = { item, documentKey: this.snapshot.documentKey, element, quote, label, more, actions, swatches, locate, remove };
        return card;
    }
    private updateCard(card: AnnotationPanelCard, item: AnnotationPanelItem): void {
        card.item = item;
        card.element.dataset.color = item.kind;
        const message = `${t('annotationPanelMessage')} ${item.position || '—'}`;
        if (card.label.textContent !== message) card.label.textContent = message;
        for (const [button, key] of [[card.more, 'annotationPanelMoreActions'], [card.locate, 'annotationPanelLocate'], [card.remove, 'btnDelete']] as const) {
            const label = t(key); button.setAttribute('aria-label', label); button.title = label;
            if (button !== card.more && button.textContent !== label) button.textContent = label;
        }
        card.actions.setAttribute('aria-label', t('annotationPanelMoreActions'));
        for (const button of card.swatches.querySelectorAll<HTMLButtonElement>('button')) {
            button.setAttribute('aria-pressed', String(button.dataset.color === item.kind));
            button.setAttribute('aria-label', t(button.dataset.color === 'blue' ? 'highlightColorBlue' : button.dataset.color === 'yellow' ? 'highlightColorYellow' : 'highlightColorRed'));
        }
        const source = item.sourceMarkdown?.trim() ? item.sourceMarkdown : undefined;
        if (card.renderedSource === source && card.renderedQuote === item.quote && card.rendererUsed === this.renderer) return;
        card.renderedSource = source; card.renderedQuote = item.quote; card.rendererUsed = this.renderer;
        try {
            if (source && this.renderer) {
                card.quote.innerHTML = this.renderer(source); delete card.quote.dataset.plain;
                if (card.quote.querySelector('.katex')) this.ensureMathStyles(card.quote.innerHTML);
                return;
            }
        } catch { /* A failed excerpt retains its complete readable fallback. */ }
        card.quote.dataset.plain = 'true'; card.quote.textContent = item.quote;
    }
    private ensureMathStyles(html: string): void {
        if (this.mathStylesRequested) return;
        this.mathStylesRequested = true;
        if (!this.shadow.querySelector('link[data-aimd-katex]')) {
            const link = document.createElement('link');
            link.dataset.aimdKatex = '';
            link.rel = 'stylesheet';
            link.href = getKatexStylesheetHref();
            this.shadow.append(link);
        }
        // Shadow-root font faces are not registered consistently in all browsers.
        void Promise.all([getKatexCssWithRuntimeFontUrls(html), getKatexRuntimeFontFaceCss()]).then(([result, fonts]) => {
            if (this.disposed) return;
            const style = document.createElement('style');
            style.textContent = result.css;
            this.shadow.append(style);
            if (fonts && !document.head.querySelector('[data-aimd-style-link="aimd-reader-katex-font-faces"]')) {
                const fontStyle = document.createElement('style');
                fontStyle.dataset.aimdStyleLink = 'aimd-reader-katex-font-faces';
                fontStyle.textContent = fonts;
                document.head.append(fontStyle);
            }
        }).catch(() => { this.mathStylesRequested = false; });
    }
    private closeItemActions(restoreFocus = false): void {
        const id = this.openItemId;
        if (id === null) return;
        const card = this.cards.get(id)?.element;
        const trigger = card?.querySelector<HTMLButtonElement>('[data-action="more"]');
        trigger?.setAttribute('aria-expanded', 'false');
        const actions = card?.querySelector<HTMLElement>('.actions');
        if (actions) actions.hidden = true;
        this.openItemId = null;
        if (restoreFocus) trigger?.focus({ preventScroll: true });
    }
    private readonly onOutsidePointer = (event: PointerEvent): void => {
        if (this.openItemId === null) return;
        const card = this.cards.get(this.openItemId)?.element;
        const path = event.composedPath();
        if (path.some(node => node instanceof HTMLElement && node.tagName === 'ARTICLE' && this.list.contains(node))) return;
        if (!card || !path.includes(card)) this.closeItemActions();
    };
    private async run(action: () => Promise<void>, failureKey = 'annotationPanelActionFailed'): Promise<void> {
        if (this.pending || this.disposed) return;
        this.pending = true;
        const doc = this.snapshot.documentKey;
        if ([t('annotationPanelLocateFailed'), t('annotationPanelActionFailed')].includes(this.status.textContent ?? '')) {
            this.status.textContent = '';
        }
        try {
            await action();
        } catch {
            if (!this.disposed && doc === this.snapshot.documentKey) this.status.textContent = t(failureKey);
        } finally {
            this.pending = false;
        }
    }
    private viewport() { const v = window.visualViewport; return { left: v?.offsetLeft ?? 0, top: v?.offsetTop ?? 0, width: v?.width ?? innerWidth, height: v?.height ?? innerHeight }; }
    private canDock(): boolean { return this.viewport().width >= 900; }
    private isDocked(): boolean { return this.preferences?.mode === 'docked' && this.canDock(); }
    private currentGeometry(): Geometry { const r = this.host.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; }
    private readPreferences(): AnnotationPanelPreferences {
        if (this.isDocked() && this.preferences) return { ...this.preferences };
        const v = this.viewport(), r = this.currentGeometry();
        return { version: 1, x: Math.max(0, Math.min(1, (r.left - v.left) / v.width)), y: Math.max(0, Math.min(1, (r.top - v.top) / v.height)), width: Math.max(.01, Math.min(.5, r.width / v.width)), height: Math.max(.01, Math.min(1, r.height / v.height)), locked: this.preferences?.locked ?? false, mode: this.preferences?.mode ?? 'floating', dockWidth: this.preferences?.dockWidth };
    }
    private toggleDock(): void {
        this.cancelGesture?.();
        const p = this.preferences?.mode === 'docked' ? this.preferences : this.readPreferences();
        this.preferences = { ...p, mode: p.mode === 'docked' ? 'floating' : 'docked', dockWidth: p.dockWidth ?? p.width };
        this.revision++;
        this.applyGeometry();
        this.save(true);
    }
    private setGeometry(rect: Geometry): void {
        const v = this.viewport();
        const docked = this.isDocked();
        // Keep the page tools reachable even if restoring a docked panel automatically floats it.
        const tools = !docked && document.getElementById('aimd-chatgpt-message-stepper')?.getBoundingClientRect();
        const available = tools && tools.height > 0 && tools.top > v.top
            ? { ...v, height: Math.min(v.height, tools.top - v.top) }
            : v;
        const r = clampAnnotationPanelGeometry(rect, available);
        if (docked) { r.left = v.left + v.width - r.width; r.top = v.top; r.height = v.height; }
        Object.assign(this.host.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
        this.port.dockWidthChanged?.(docked ? r.width : 0);
    }
    private applyGeometry = (): void => {
        if (!this.visible) return;
        const v = this.viewport(), p = this.preferences;
        const docked = this.isDocked();
        this.host.dataset.mode = docked ? 'docked' : 'floating';
        this.setGeometry(p ? { left: v.left + p.x * v.width, top: v.top + p.y * v.height, width: (docked ? p.dockWidth ?? p.width : p.width) * v.width, height: p.height * v.height } : { left: v.left + v.width - Math.min(320, v.width / 2) - 24, top: v.top + 80, width: 320, height: Math.min(560, v.height * .7) });
        this.lock.setAttribute('aria-pressed', String(p?.locked ?? false));
        for (const handle of [this.resize, this.resizeLeft, this.dockResize]) handle.disabled = p?.locked ?? false;
        this.header.style.cursor = p?.locked || docked ? 'default' : 'move';
        this.header.tabIndex = docked ? -1 : 0;
        const autoFloat = p?.mode === 'docked' && !docked;
        this.dock.disabled = !this.canDock() && !autoFloat;
        const label = t(autoFloat ? 'annotationPanelAutoFloat' : docked ? 'annotationPanelFloat' : this.canDock() ? 'annotationPanelDock' : 'annotationPanelDockNarrow');
        this.dock.title = label;
        this.dock.setAttribute('aria-label', label);
        this.dock.setAttribute('aria-pressed', String(docked));
    };
    private adjustedGeometry(start: Geometry, dx: number, dy: number, kind: 'move' | 'right' | 'left' | 'dock'): Geometry {
        if (kind === 'move') return { ...start, left: start.left + dx, top: start.top + dy };
        const left = kind === 'left' || kind === 'dock';
        const v = this.viewport();
        const width = Math.min(left ? start.left + start.width - v.left - (kind === 'dock' ? 0 : 8) : v.left + v.width - 8 - start.left,
            clampAnnotationPanelGeometry({ ...start, width: start.width + (left ? -dx : dx) }, v).width);
        return { ...start, left: left ? start.left + start.width - width : start.left, width, height: kind === 'dock' ? start.height : start.height + dy };
    }
    private rememberGeometry(): void {
        this.preferences = this.isDocked() && this.preferences
            ? { ...this.preferences, dockWidth: Math.min(.5, this.currentGeometry().width / this.viewport().width) }
            : this.readPreferences();
        this.revision++;
        this.save(true);
    }
    private startGesture(e: PointerEvent, kind: 'move' | 'right' | 'left' | 'dock'): void {
        if (e.button !== 0 || this.preferences?.locked || (kind === 'move' && this.isDocked())) return;
        e.preventDefault(); e.stopPropagation(); this.cancelGesture?.();
        const start = this.currentGeometry(), x = e.clientX, y = e.clientY;
        let moved = false;
        const move = (ev: PointerEvent) => {
            if (ev.pointerId !== e.pointerId) return;
            moved = true;
            this.setGeometry(this.adjustedGeometry(start, ev.clientX - x, ev.clientY - y, kind));
        };
        const end = (ev?: PointerEvent | Event) => {
            if (ev && 'pointerId' in ev && ev.pointerId !== e.pointerId) return;
            document.removeEventListener('pointermove', move);
            document.removeEventListener('pointerup', end);
            document.removeEventListener('pointercancel', end);
            window.removeEventListener('blur', end);
            this.cancelGesture = null;
            if (moved) this.rememberGeometry();
        };
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', end);
        document.addEventListener('pointercancel', end);
        window.addEventListener('blur', end);
        this.cancelGesture = end;
    }
    private keyboardGeometry(e: KeyboardEvent, kind: 'move' | 'right' | 'left' | 'dock'): void {
        if (e.target !== e.currentTarget || this.preferences?.locked || (kind === 'move' && this.isDocked()) || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
        e.preventDefault();
        const step = e.shiftKey ? 20 : 8;
        this.setGeometry(this.adjustedGeometry(this.currentGeometry(), e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0, e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0, kind));
        this.rememberGeometry();
    }
    private save(preferences: boolean): void { if (!this.initialized || this.disposed)
        return; const state: AnnotationPanelState = { preferences: preferences ? this.preferences : null, session: { open: this.visible, documentKey: this.snapshot.documentKey, filters: [...this.filters] } }; this.writeQueue = this.writeQueue.catch(() => undefined).then(() => this.persistence.save(state)).catch(() => { if (!this.disposed)
        this.status.textContent = t('annotationPanelStateFailed'); }); }
    dispose(): void { this.presentationEpoch++; this.openRequested = false; this.cards.clear(); this.cancelGesture?.(); document.removeEventListener('pointerdown', this.onOutsidePointer, true); this.unsubscribeLocale?.(); this.unsubscribeLocale = null; this.disposed = true; this.visible = false; this.port.dockWidthChanged?.(0); window.removeEventListener('resize', this.applyGeometry); window.visualViewport?.removeEventListener('resize', this.applyGeometry); window.visualViewport?.removeEventListener('scroll', this.applyGeometry); this.scope.dispose(); this.host.remove(); }
}
