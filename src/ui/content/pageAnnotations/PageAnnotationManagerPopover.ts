import { trashIcon } from '../../../assets/icons';
import { createIcon } from '../components/Icon';
import { ensureStyle } from '../../../style/shadow';
import type { ModalHost } from '../components/ModalHost';
import type { ReaderCommentRecord } from '../../../services/reader/commentSession';
import { t } from '../components/i18n';
import { getFlatWorkflowCss } from '../components/styles/flatWorkflowCss';
import { finishSurfaceMotionOpening } from '../components/motionLifecycle';

type AnchorRect = {
    left: number;
    top: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
};

type WindowGeometry = { left: number; top: number; width: number; height: number };
type PendingAction = { selection: ReaderCommentRecord | null; insertRecords: ReaderCommentRecord[] | null; deleteAfter: boolean };

type OpenParams = {
    shadow: ShadowRoot;
    modalHost: ModalHost;
    anchorRect?: AnchorRect | null;
    getCurrentRecords: () => ReaderCommentRecord[];
    getCurrentLoadFailure?: () => boolean;
    retryCurrent?: () => Promise<void>;
    loadAll: () => Promise<ReaderCommentRecord[]>;
    canLocate?: (record: ReaderCommentRecord) => boolean;
    onSelect: (record: ReaderCommentRecord) => void;
    onDeleteMany: (records: ReaderCommentRecord[]) => Promise<ReaderCommentRecord[]>;
    onInsertAll: (records: ReaderCommentRecord[], deleteAfter?: boolean) => void | Promise<void>;
};

const ANCHOR_GAP_PX = 8;
const ANCHOR_MAX_WIDTH_PX = 720;
const ANCHOR_MIN_WIDTH_PX = 320;
const ANCHOR_FALLBACK_HEIGHT_PX = 520;

function positionDialog(dialog: HTMLElement, anchor: AnchorRect): void {
    const gap = ANCHOR_GAP_PX;
    const width = Math.min(ANCHOR_MAX_WIDTH_PX, Math.max(1, window.innerWidth - gap * 2));
    const height = dialog.offsetHeight || ANCHOR_FALLBACK_HEIGHT_PX;
    let top = anchor.bottom + gap;
    if (top + height > window.innerHeight - gap) top = anchor.top - height - gap;
    if (top < gap) top = gap;
    let left = anchor.right - width;
    left = Math.max(gap, Math.min(left, window.innerWidth - width - gap));
    dialog.style.position = 'fixed';
    dialog.style.left = `${Math.round(left)}px`;
    dialog.style.top = `${Math.round(top)}px`;
    dialog.style.width = `${Math.round(width)}px`;
    dialog.style.maxWidth = `${Math.round(width)}px`;
}

function compact(value: string): string {
    return value.replace(/\s+/g, ' ').trim();
}

function excerpt(value: string): string {
    const source = value.trim();
    const characters = Array.from(source);
    if (characters.length <= 96) return source;
    return `${characters.slice(0, 48).join('')}…${characters.slice(-48).join('')}`;
}

function formatDate(value: number): string {
    return Number.isFinite(value) ? new Date(value).toLocaleString() : '';
}

function getCss(): string {
    return `
${getFlatWorkflowCss()}
.mock-modal--page-annotation-manager {
  position: relative;
  container-type: inline-size;
  --_modal-content-max-width: 720px;
  --_modal-content-max-height: 640px;
  border-color: var(--aimd-workspace-border);
  background: var(--aimd-workspace-card);
  box-shadow: var(--aimd-shadow-workspace);
}
.mock-modal--page-annotation-manager .mock-modal__head, .mock-modal--page-annotation-manager .mock-modal__footer { background: var(--aimd-workspace-card); border-color: var(--aimd-workspace-border); }
.mock-modal--page-annotation-manager .mock-modal__title-copy strong { color: var(--aimd-text-primary); }
.mock-modal--page-annotation-manager .mock-modal__content { overflow: hidden; flex: 1 1 auto; }
.mock-modal--page-annotation-manager[data-compact-viewport="true"] .mock-modal__content { overflow: auto; }
.mock-modal--page-annotation-manager[data-compact-viewport="true"] :is(.page-annotation-manager, .page-annotation-manager__collection) { flex: none; display: flex; flex-direction: column; min-height: max-content; }
.mock-modal--page-annotation-manager[data-compact-viewport="true"] [data-role="bulk-actions"] { flex: none; }
.mock-modal--page-annotation-manager[data-compact-viewport="true"] .page-annotation-manager__items { min-height: calc(var(--aimd-space-5) * 5); max-height: calc(var(--aimd-space-5) * 10); }
.mock-modal--page-annotation-manager .mock-modal__head { cursor: move; touch-action: none; }
.mock-modal--page-annotation-manager .mock-modal__head:focus-visible { outline: 2px solid var(--aimd-focus-ring); outline-offset: -2px; }
.page-annotation-manager__resize { position: absolute; bottom: 0; right: 0; width: var(--aimd-size-control-icon-panel); height: var(--aimd-size-control-icon-panel); padding: 0; border: 0; background: transparent; cursor: nwse-resize; touch-action: none; color: var(--aimd-text-secondary); }
.page-annotation-manager__resize::after { content: ''; position: absolute; inset: var(--aimd-space-2); border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; opacity: 0.7; }
.page-annotation-manager__resize:focus-visible { outline: 2px solid var(--aimd-focus-ring); outline-offset: -2px; }
.mock-modal--page-annotation-manager .mock-modal__footer { flex-shrink: 0; align-items: center; max-height: 44dvh; overflow: auto; padding-right: calc(var(--aimd-size-control-icon-panel) + var(--aimd-space-2)); }

.page-annotation-manager, .page-annotation-manager * { box-sizing: border-box; }
.page-annotation-manager { min-width: 0; min-height: 0; width: 100%; flex: 1 1 auto; display: grid; grid-template-rows: auto minmax(0, 1fr); gap: var(--aimd-space-4); }
.page-annotation-manager__toolbar { min-width: 0; display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: var(--aimd-space-4); }
.page-annotation-manager__collection { min-width: 0; min-height: 0; display: grid; grid-template-rows: auto minmax(0, 1fr); gap: var(--aimd-space-3); }
.page-annotation-manager__row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--aimd-space-2); }
.page-annotation-manager__row--primary { justify-content: space-between; }
.page-annotation-manager__tabs { width: 100%; max-width: 100%; }
.page-annotation-manager__tab { flex: 0 1 auto; }
.page-annotation-manager__tab[data-active="1"] { color: var(--aimd-text-accent); font-weight: var(--aimd-font-semibold); }
.page-annotation-manager__search { width: 100%; min-height: var(--aimd-size-control-action-panel); box-sizing: border-box; padding: 0 var(--aimd-space-3); border: 1px solid var(--aimd-workspace-border); border-radius: var(--aimd-radius-lg); background: var(--aimd-bg-primary); box-shadow: none; color: var(--aimd-text-primary); font: inherit; }
.page-annotation-manager__search::placeholder { color: var(--aimd-text-secondary); opacity: 1; }
.page-annotation-manager__search:focus-visible { outline: none; border-color: var(--aimd-focus-ring); box-shadow: var(--aimd-shadow-focus); }
.page-annotation-manager__items { min-height: 0; overflow: auto; overscroll-behavior: contain; scrollbar-gutter: stable; scrollbar-color: var(--aimd-border-strong) transparent; border-radius: var(--aimd-radius-xl); }
.page-annotation-manager [data-role="bulk-actions"] { align-items: center; gap: var(--aimd-space-2); }
.page-annotation-manager [data-role="bulk-actions"] { min-height: var(--aimd-size-control-icon-panel); padding-inline: var(--aimd-space-3); }
.page-annotation-manager__choose { display: inline-flex; gap: var(--aimd-space-2); align-items: center; font-size: var(--aimd-text-sm); min-height: var(--aimd-size-control-icon-panel); cursor: pointer; }
.page-annotation-manager input[type="checkbox"] { margin: 0; width: var(--aimd-text-base); height: var(--aimd-text-base); cursor: pointer; accent-color: var(--aimd-interactive-primary); }
.page-annotation-manager input[type="checkbox"]:focus-visible, .page-annotation-manager__action:focus-visible { outline: 2px solid var(--aimd-focus-ring); outline-offset: 2px; }
.page-annotation-manager__controls {
  display: grid;
  grid-template-columns: minmax(max-content, 1fr) var(--aimd-size-control-icon-panel);
  align-items: center;
  justify-self: end;
  gap: var(--aimd-space-1);
}
.page-annotation-manager__controls::before {
  content: attr(data-confirm);
  visibility: hidden;
  grid-area: 1 / 1 / 2 / -1;
  padding-inline: var(--aimd-space-2);
  font-size: var(--aimd-text-sm);
  font-weight: var(--aimd-font-medium);
  white-space: nowrap;
}
.page-annotation-manager__action {
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--aimd-space-1);
  cursor: pointer;
  min-height: var(--aimd-size-control-icon-panel);
  padding-inline: var(--aimd-space-2);
  border-radius: var(--aimd-radius-md);
  color: var(--aimd-text-accent);
  font-size: var(--aimd-text-sm);
  font-weight: var(--aimd-font-medium);
}
.page-annotation-manager__action .aimd-icon { display: inline-flex; pointer-events: none; }
.page-annotation-manager__action:hover { background: var(--aimd-interactive-hover); }
.page-annotation-manager__controls [data-action="page-annotation-insert-one"] { grid-area: 1 / 1; }
.page-annotation-manager__delete { grid-area: 1 / 2; color: var(--aimd-text-secondary); }
.page-annotation-manager__delete:hover, .page-annotation-manager__bulk-delete, .page-annotation-manager__warning { color: var(--aimd-interactive-danger); }
.page-annotation-manager__bulk-delete { margin-inline-start: auto; }
.page-annotation-manager__controls:has([data-action="page-annotation-confirm"]) [data-action="page-annotation-insert-one"] { visibility: hidden; }
.page-annotation-manager__delete[data-action="page-annotation-confirm"] { grid-column: 1 / -1; }
.mock-modal--page-annotation-manager button[data-action="page-annotation-confirm"] {
  color: var(--aimd-interactive-danger);
  background: var(--aimd-feedback-danger-bg);
  box-shadow: none;
}
@media (prefers-reduced-motion: no-preference) {
  .mock-modal--page-annotation-manager button[data-action="page-annotation-confirm"] {
    animation: aimd-confirm-note calc(var(--aimd-duration-fast) / 2) var(--aimd-ease-out);
  }
  @keyframes aimd-confirm-note { from { opacity: 0.6; } to { opacity: 1; } }
}
.page-annotation-manager__warning { min-width: 0; margin-inline-end: auto; font-size: var(--aimd-text-sm); overflow-wrap: anywhere; }
.page-annotation-manager__item { min-width: 0; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--aimd-space-3); padding: var(--aimd-space-3); }
.page-annotation-manager__item:hover, .page-annotation-manager__item:focus-within { background: var(--aimd-surface-hover); }
.page-annotation-manager__item:has(input:checked) { background: var(--aimd-interactive-selected); }
.page-annotation-manager__open[aria-expanded="true"] :is(.page-annotation-manager__comment, .page-annotation-manager__quote, .page-annotation-manager__meta) { display: block; white-space: pre-wrap; }
.page-annotation-manager__open:only-child { grid-column: 1 / -1; }
.page-annotation-manager__open { all: unset; min-width: 0; cursor: pointer; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--aimd-space-1); border-radius: var(--aimd-radius-md); }
.page-annotation-manager__open:focus-visible, .page-annotation-manager__delete:focus-visible { outline: 2px solid var(--aimd-focus-ring); outline-offset: 2px; }
.page-annotation-manager__quote { overflow-wrap: anywhere; min-width: 0; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; color: var(--aimd-text-secondary); font-size: var(--aimd-text-sm); line-height: var(--aimd-leading-normal); border-left: 2px solid var(--aimd-border-default); padding-left: var(--aimd-space-3); text-wrap: pretty; }
.page-annotation-manager__comment { min-width: 0; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow-wrap: anywhere; color: var(--aimd-text-primary); font-size: var(--aimd-text-base); font-weight: var(--aimd-font-medium); line-height: var(--aimd-leading-normal); }
.page-annotation-manager__meta { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; min-width: 0; overflow: hidden; overflow-wrap: anywhere; color: var(--aimd-text-secondary); font-size: var(--aimd-text-sm); font-variant-numeric: tabular-nums; }
.page-annotation-manager__hint { color: var(--aimd-text-secondary); font-size: var(--aimd-text-sm); line-height: var(--aimd-leading-normal); overflow-wrap: anywhere; }
.page-annotation-manager__empty, .page-annotation-manager__loading { padding: var(--aimd-space-6) var(--aimd-space-3); color: var(--aimd-text-secondary); text-align: center; font-size: var(--aimd-text-sm); }
.page-annotation-manager__error { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--aimd-space-3); padding: var(--aimd-space-6) var(--aimd-space-3); color: var(--aimd-text-secondary); text-align: center; font-size: var(--aimd-text-sm); }
@container (max-width: 560px) {
  .page-annotation-manager__toolbar { grid-template-columns: minmax(0, 1fr); gap: var(--aimd-space-2); }
  .page-annotation-manager__tab { flex: 1; min-width: 0; white-space: normal; }
  .page-annotation-manager__item { grid-template-columns: auto minmax(0, 1fr); row-gap: var(--aimd-space-1); }
  .page-annotation-manager__controls { grid-column: 2; justify-content: flex-end; }
}
`;
}

export class PageAnnotationManagerPopover {
    private rootEl: HTMLElement | null = null;
    private closeModal: (() => void) | null = null;
    private params: OpenParams | null = null;
    private view: 'current' | 'all' = 'current';
    private query = '';
    private selected = new Set<string>();
    private footer: HTMLElement | null = null;
    private armed: { button: HTMLButtonElement; cancel: () => void; commit: () => Promise<void> } | null = null;
    private deleting = false;
    private allRecords: ReaderCommentRecord[] = [];
    private loadedAll = false;
    private loadingAll = false;
    private allLoadGeneration = 0;
    private allLoadFailed = false;
    private pendingAction: PendingAction = { selection: null, insertRecords: null, deleteAfter: false };
    private rememberedGeometry: WindowGeometry | null = null;
    private lastVisibleRecordsKey: string | null = null;
    private lastVisibleRecords: ReaderCommentRecord[] = [];
    private lastListRenderKey: string | null = null;
    private updateCompactLayout: (() => void) | null = null;
    private geometryCleanup: (() => void) | null = null;

    isOpen(): boolean {
        return Boolean(this.rootEl?.isConnected);
    }

    close(): void {
        this.closeModal?.();
    }

    refresh(): void {
        if (!this.isOpen() || this.deleting) return;
        this.loadedAll = false;
        this.loadingAll = false;
        this.allLoadGeneration += 1;
        if (this.view === 'all') void this.setView('all');
        else this.render();
    }

    open(params: OpenParams): void {
        this.close();
        this.params = params;
        this.footer = null;
        this.updateCompactLayout = null;
        this.selected.clear();
        this.armed = null;
        this.deleting = false;
        this.view = 'current';
        this.query = '';
        this.allRecords = [];
        this.loadedAll = false;
        this.loadingAll = false;
        this.allLoadGeneration += 1;
        this.allLoadFailed = false;
        const pendingAction: PendingAction = { selection: null, insertRecords: null, deleteAfter: false };
        this.pendingAction = pendingAction;
        let cleanupGeometry: (() => void) | null = null;
        this.lastVisibleRecordsKey = null;
        this.lastVisibleRecords = [];
        this.lastListRenderKey = null;
        ensureStyle(params.shadow, getCss(), { id: 'aimd-page-annotation-manager-style', cache: 'shared' });

        const body = document.createElement('div');
        body.className = 'page-annotation-manager flat-workflow';
        body.dataset.aimdRole = 'page-annotation-manager';

        const toolbar = document.createElement('div');
        toolbar.className = 'page-annotation-manager__toolbar flat-workflow__toolbar';
        const primaryRow = document.createElement('div');
        primaryRow.className = 'page-annotation-manager__row page-annotation-manager__row--primary';
        const tabs = document.createElement('div');
        tabs.className = 'page-annotation-manager__tabs flat-workflow__tabs';
        for (const [view, label] of [['current', this.getLabel('pageAnnotationManagerCurrent', 'Current conversation')], ['all', this.getLabel('pageAnnotationManagerAll', 'All')]] as const) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'page-annotation-manager__tab flat-workflow__tab';
            button.dataset.view = view;
            button.textContent = label;
            button.addEventListener('click', () => { void this.setView(view); });
            tabs.appendChild(button);
        }
        primaryRow.appendChild(tabs);
        const search = document.createElement('input');
        search.type = 'search';
        search.className = 'page-annotation-manager__search flat-workflow__input';
        search.placeholder = this.getLabel('pageAnnotationManagerSearch', 'Search annotations');
        search.setAttribute('aria-label', search.placeholder);
        search.addEventListener('input', () => {
            const query = search.value.trim().toLowerCase();
            if (query !== this.query) this.selected.clear();
            this.query = query;
            this.render();
        });
        const actionsRow = document.createElement('div');
        actionsRow.className = 'page-annotation-manager__row';
        actionsRow.dataset.role = 'bulk-actions';
        toolbar.append(primaryRow, search);
        body.appendChild(toolbar);
        const collection = document.createElement('section');
        collection.className = 'page-annotation-manager__collection';
        const items = document.createElement('div');
        items.className = 'page-annotation-manager__items flat-workflow__list';
        items.dataset.role = 'items';
        collection.append(actionsRow, items);
        body.appendChild(collection);
        this.rootEl = body;
        this.render();

        void params.modalHost.showCustom({
            kind: 'info',
            title: this.getLabel('pageAnnotationManagerTitle', 'Annotations'),
            body,
            dialogClassName: 'mock-modal--page-annotation-manager',
            footer: (footer, close) => {
                this.closeModal = close;
                this.footer = footer;
                this.renderActions();
            },
            canDismiss: () => !this.deleting,
            onClosed: () => {
                cleanupGeometry?.();
                const selected = pendingAction.selection;
                const insertRecords = pendingAction.insertRecords;
                const deleteAfter = pendingAction.deleteAfter;
                if (this.rootEl === body) {
                    this.allLoadGeneration += 1;
                    this.geometryCleanup = null;
                    this.updateCompactLayout = null;
                    this.rootEl = null;
                    this.footer = null;
                    this.armed = null;
                    this.selected.clear();
                    this.closeModal = null;
                    this.params = null;
                }
                if (selected) params.onSelect(selected);
                if (insertRecords && insertRecords.length > 0) {
                    if (deleteAfter) void params.onInsertAll(insertRecords, true);
                    else void params.onInsertAll(insertRecords);
                }
            },
        });
        // The modal shell appends the dialog synchronously; anchor it next to
        // the input box instead of the default centered placement.
        const dialog = body.closest<HTMLElement>('.mock-modal--page-annotation-manager');
        if (dialog) {
            const cancelOutside = (event: Event) => {
                const armed = this.armed;
                if (this.rootEl === body && armed && !event.composedPath().includes(armed.button)) armed.cancel();
            };
            dialog.addEventListener('pointerdown', cancelOutside, true);
            dialog.addEventListener('focusin', cancelOutside, true);
            dialog.addEventListener('click', cancelOutside, true);
            dialog.addEventListener('keydown', event => {
                if (this.rootEl !== body || !this.armed || event.key !== 'Escape' || event.isComposing) return;
                event.preventDefault();
                this.armed.cancel();
            }, true);
            // Keep the backdrop fade, but do not move the target between two fast clicks.
            finishSurfaceMotionOpening(dialog);
            if (params.anchorRect) positionDialog(dialog, params.anchorRect);
            this.installGeometry(dialog);
            cleanupGeometry = this.geometryCleanup;
        }
    }

    private installGeometry(dialog: HTMLElement): void {
        this.geometryCleanup?.();
        const header = dialog.querySelector<HTMLElement>('.mock-modal__head');
        if (!header) return;
        const handle = document.createElement('button');
        handle.type = 'button';
        handle.className = 'page-annotation-manager__resize';
        handle.dataset.action = 'page-annotation-resize';
        const resizeLabel = this.getLabel('pageAnnotationManagerResize', 'Resize annotation window');
        handle.setAttribute('aria-label', resizeLabel);
        handle.title = resizeLabel;
        dialog.appendChild(handle);
        header.tabIndex = 0;
        const moveLabel = this.getLabel('pageAnnotationManagerMove', 'Move annotation window');
        header.setAttribute('aria-label', moveLabel);
        header.title = moveLabel;

        const gap = ANCHOR_GAP_PX;
        const step = 16;
        type Rect = WindowGeometry;
        const viewport = () => {
            const v = window.visualViewport;
            const left = v?.offsetLeft ?? 0;
            const top = v?.offsetTop ?? 0;
            return { left, top, width: v?.width ?? window.innerWidth, height: v?.height ?? window.innerHeight };
        };
        const read = (): Rect => {
            const rect = dialog.getBoundingClientRect();
            return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
        };
        const measureMinimumHeight = () => {
            const elementHeight = (selector: string) => dialog.querySelector<HTMLElement>(selector)?.getBoundingClientRect().height ?? 0;
            const cssLength = (element: HTMLElement | null, property: string) => {
                if (!element) return 0;
                return Number.parseFloat(getComputedStyle(element).getPropertyValue(property)) || 0;
            };
            const content = dialog.querySelector<HTMLElement>('.mock-modal__content');
            const manager = dialog.querySelector<HTMLElement>('.page-annotation-manager');
            const collection = dialog.querySelector<HTMLElement>('.page-annotation-manager__collection');
            const chromeHeight = elementHeight('.mock-modal__head') + elementHeight('.mock-modal__footer')
                + elementHeight('.page-annotation-manager__toolbar') + elementHeight('[data-role="bulk-actions"]')
                + cssLength(content, 'padding-top') + cssLength(content, 'padding-bottom')
                + cssLength(manager, 'row-gap') + cssLength(collection, 'row-gap');
            // Leave room for at least a short readable list while controls fit in the viewport.
            return Math.max(360, chromeHeight + 96);

        };
        // Search, selection and translated labels may wrap after opening.
        this.updateCompactLayout = () => {
            const available = Math.max(1, viewport().height - gap * 2);
            const limit = Number.parseFloat(dialog.style.height) || available;
            dialog.dataset.compactViewport = String(measureMinimumHeight() > Math.min(available, limit));
        };
        this.updateCompactLayout();
        const apply = (desired: Rect, remember = false) => {
            const v = viewport();
            const availableWidth = Math.max(1, v.width - gap * 2);
            const availableHeight = Math.max(1, v.height - gap * 2);
            const width = Math.min(availableWidth, Math.max(Math.min(ANCHOR_MIN_WIDTH_PX, availableWidth), desired.width));
            // Measure the controls at the requested width, where wrapping can change their height.
            dialog.style.width = `${Math.round(width)}px`;
            dialog.style.maxWidth = `${Math.round(width)}px`;
            const minimumHeight = measureMinimumHeight();
            dialog.dataset.compactViewport = String(minimumHeight > availableHeight);
            const height = Math.min(availableHeight, Math.max(Math.min(minimumHeight, availableHeight), desired.height));
            const left = Math.max(v.left + gap, Math.min(desired.left, v.left + v.width - gap - width));
            const top = Math.max(v.top + gap, Math.min(desired.top, v.top + v.height - gap - height));
            dialog.style.position = 'fixed';
            dialog.style.left = `${Math.round(left)}px`;
            dialog.style.top = `${Math.round(top)}px`;
            dialog.style.width = `${Math.round(width)}px`;
            dialog.style.maxWidth = `${Math.round(width)}px`;
            dialog.style.height = `${Math.round(height)}px`;
            dialog.style.maxHeight = `${Math.round(height)}px`;
            if (remember) this.rememberedGeometry = { left: Math.round(left), top: Math.round(top), width: Math.round(width), height: Math.round(height) };
        };
        if (this.rememberedGeometry) apply(this.rememberedGeometry);
        let stopGesture: (() => void) | null = null;
        const start = (event: PointerEvent, mode: 'move' | 'resize') => {
            if (event.button !== 0 || (mode === 'move' && event.target instanceof Element && event.target.closest('button, input, select, textarea, a'))) return;
            event.preventDefault();
            event.stopPropagation();
            stopGesture?.();
            finishSurfaceMotionOpening(dialog);
            const origin = read();
            const startX = event.clientX;
            const startY = event.clientY;
            const onMove = (next: PointerEvent) => {
                next.preventDefault();
                const dx = next.clientX - startX;
                const dy = next.clientY - startY;
                apply(mode === 'move' ? { ...origin, left: origin.left + dx, top: origin.top + dy }
                    : { ...origin, width: origin.width + dx, height: origin.height + dy }, true);
            };
            const stop = () => {
                document.removeEventListener('pointermove', onMove);
                document.removeEventListener('pointerup', stop);
                document.removeEventListener('pointercancel', stop);
                stopGesture = null;
            };
            stopGesture = stop;
            document.addEventListener('pointermove', onMove);
            document.addEventListener('pointerup', stop);
            document.addEventListener('pointercancel', stop);
        };
        const onHeaderPointer = (event: PointerEvent) => start(event, 'move');
        const onHandlePointer = (event: PointerEvent) => start(event, 'resize');
        const directions: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        const onKey = (event: KeyboardEvent, mode: 'move' | 'resize') => {
            if (mode === 'move' && event.target !== header) return;
            const delta = directions[event.key];
            if (!delta) return;
            event.preventDefault(); event.stopPropagation();
            finishSurfaceMotionOpening(dialog);
            const origin = read();
            apply(mode === 'move' ? { ...origin, left: origin.left + delta[0], top: origin.top + delta[1] }
                : { ...origin, width: origin.width + delta[0], height: origin.height + delta[1] }, true);
        };
        const onHeaderKey = (event: KeyboardEvent) => onKey(event, 'move');
        const onHandleKey = (event: KeyboardEvent) => onKey(event, 'resize');
        const onViewportChange = () => { apply(read()); };
        header.addEventListener('pointerdown', onHeaderPointer);
        header.addEventListener('keydown', onHeaderKey);
        handle.addEventListener('pointerdown', onHandlePointer);
        handle.addEventListener('keydown', onHandleKey);
        window.addEventListener('resize', onViewportChange);
        window.visualViewport?.addEventListener('resize', onViewportChange);
        window.visualViewport?.addEventListener('scroll', onViewportChange);
        this.geometryCleanup = () => {
            stopGesture?.();
            header.removeEventListener('pointerdown', onHeaderPointer);
            header.removeEventListener('keydown', onHeaderKey);
            handle.removeEventListener('pointerdown', onHandlePointer);
            handle.removeEventListener('keydown', onHandleKey);
            window.removeEventListener('resize', onViewportChange);
            window.visualViewport?.removeEventListener('resize', onViewportChange);
            window.visualViewport?.removeEventListener('scroll', onViewportChange);
        };
    }

    private getLabel(key: string, fallback: string, substitutions?: string | string[]): string {
        const translated = t(key, substitutions as any);
        if (!translated || translated === key) return typeof substitutions === 'string' ? fallback.replace('$1', substitutions) : fallback;
        return translated;
    }

    private async setView(view: 'current' | 'all'): Promise<void> {
        if (this.deleting) return;
        if (this.view !== view) this.selected.clear();
        this.view = view;
        this.lastListRenderKey = null;
        if (view === 'all' && !this.loadedAll && !this.loadingAll) {
            const generation = ++this.allLoadGeneration;
            this.loadingAll = true;
            this.render();
            try {
                const records = await this.params?.loadAll() ?? [];
                if (generation !== this.allLoadGeneration) return;
                this.allRecords = records;
                this.loadedAll = true;
                this.allLoadFailed = false;
            } catch {
                if (generation !== this.allLoadGeneration) return;
                this.allRecords = [];
                this.loadedAll = true;
                this.allLoadFailed = true;
            } finally {
                if (generation === this.allLoadGeneration) this.loadingAll = false;
            }
        }
        this.render();
    }

    private getViewRecords(): ReaderCommentRecord[] {
        if (!this.params) return [];
        return this.view === 'current' ? this.params.getCurrentRecords() : this.allRecords;
    }

    private getVisibleRecords(source = this.getViewRecords()): ReaderCommentRecord[] {
        const sourceKey = source.map((record) => this.recordSignature(record)).join('|');
        const visibleKey = `${this.view}|${this.query}|${sourceKey}`;
        if (visibleKey === this.lastVisibleRecordsKey) return this.lastVisibleRecords;

        this.lastVisibleRecordsKey = visibleKey;
        if (!this.query) {
            this.lastVisibleRecords = source;
            return source;
        }
        this.lastVisibleRecords = source.filter((record) => {
            const haystack = [
                record.document?.title,
                record.document?.conversationId,
                record.quoteText,
                record.sourceMarkdown,
                record.comment,
            ].filter(Boolean).join(' ').toLowerCase();
            return haystack.includes(this.query);
        });
        return this.lastVisibleRecords;
    }

    private render(): void {
        if (!this.rootEl || !this.params) return;
        const viewRecords = this.getViewRecords();
        const visible = this.getVisibleRecords(viewRecords);
        const listKey = [
            this.view,
            this.query,
            this.params.getCurrentLoadFailure?.() ? 'current-failed' : 'current-ok',
            this.loadedAll ? 'loaded' : 'not-loaded',
            this.loadingAll ? 'loading' : 'idle',
            this.allLoadFailed ? 'failed' : 'ok',
            this.lastVisibleRecordsKey ?? '',
        ].join('|');
        if (listKey === this.lastListRenderKey) return;
        const interrupted = Boolean(this.armed);
        this.armed?.cancel();
        this.lastListRenderKey = listKey;

        this.rootEl.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((button) => {
            button.dataset.active = button.dataset.view === this.view ? '1' : '0';
            button.setAttribute('aria-pressed', String(button.dataset.view === this.view));
        });
        const ids = new Set(visible.map(record => record.id));
        for (const id of this.selected) if (!ids.has(id)) this.selected.delete(id);
        this.renderActions();
        if (interrupted) this.warnChanged();
        const list = this.rootEl.querySelector<HTMLElement>('[data-role="items"]');
        if (!list) return;
        if (this.view === 'current' && this.params.getCurrentLoadFailure?.()) {
            const error = document.createElement('div');
            error.className = 'page-annotation-manager__error';
            error.dataset.role = 'current-load-error';
            const message = document.createElement('span');
            message.textContent = this.getLabel('pageAnnotationManagerLoadFailed', 'Could not load annotations');
            const retry = document.createElement('button');
            retry.type = 'button';
            retry.className = 'mock-modal__button mock-modal__button--secondary';
            retry.dataset.action = 'page-annotation-retry-current';
            retry.textContent = this.getLabel('pageAnnotationManagerRetry', 'Retry');
            retry.addEventListener('click', () => {
                const reload = this.params?.retryCurrent;
                if (!reload) return;
                retry.disabled = true;
                void reload().finally(() => {
                    this.lastListRenderKey = null;
                    this.render();
                });
            });
            error.append(message, retry);
            list.replaceChildren(error);
            return;
        }
        if (this.view === 'all' && !this.loadedAll) {
            list.innerHTML = `<div class="page-annotation-manager__loading">${this.getLabel('pageAnnotationManagerLoading', 'Loading annotations…')}</div>`;
            return;
        }
        if (this.view === 'all' && this.allLoadFailed) {
            const error = document.createElement('div');
            error.className = 'page-annotation-manager__error';
            error.dataset.role = 'all-load-error';
            const message = document.createElement('span');
            message.textContent = this.getLabel('pageAnnotationManagerLoadFailed', 'Could not load all annotations');
            const retry = document.createElement('button');
            retry.type = 'button';
            retry.className = 'mock-modal__button mock-modal__button--secondary';
            retry.dataset.action = 'page-annotation-retry-all';
            retry.textContent = this.getLabel('pageAnnotationManagerRetry', 'Retry');
            retry.addEventListener('click', () => {
                this.loadedAll = false;
                this.allLoadFailed = false;
                void this.setView('all');
            });
            error.append(message, retry);
            list.replaceChildren(error);
            return;
        }
        if (visible.length < 1) {
            list.innerHTML = `<div class="page-annotation-manager__empty">${this.query ? this.getLabel('pageAnnotationNoMatches', 'No matching annotations.') : this.getLabel('pageAnnotationManagerEmpty', 'No annotations yet.')}</div>`;
            return;
        }
        list.replaceChildren(...visible.map((record) => this.createRow(record)));
    }

    private recordSignature(record: ReaderCommentRecord): string {
        return [
            record.id,
            record.revision ?? '',
            record.updatedAt,
            record.lastKnownAnchorState ?? '',
            record.quoteText,
            record.sourceMarkdown,
            record.comment,
            record.target?.assistantMessageId ?? '',
            record.target?.roundId ?? '',
            record.target?.userMessageId ?? '',
            record.target?.position ?? '',
            record.document?.conversationId ?? '',
            record.document?.title ?? '',
            record.document?.lastKnownUrl ?? '',
        ].map((value) => `${String(value).length}:${String(value)}`).join('|');
    }

    private action(name: string, label: string, run: (button: HTMLButtonElement) => void, className = 'page-annotation-manager__action'): HTMLButtonElement {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.action = 'page-annotation-' + name;
        button.className = className;
        button.textContent = label;
        button.addEventListener('click', () => {
            if (button.isConnected && !this.deleting) run(button);
        });
        return button;
    }

    private renderActions(): void {
        const actions = this.rootEl?.querySelector<HTMLElement>('[data-role="bulk-actions"]');
        const footer = this.footer;
        if (!actions || !footer || this.deleting) return;
        this.armed?.cancel();
        actions.replaceChildren();
        footer.replaceChildren();
        const secondary = 'mock-modal__button mock-modal__button--secondary';
        const primary = 'mock-modal__button mock-modal__button--primary';
        if (this.view === 'all') {
            const hint = document.createElement('span');
            hint.className = 'page-annotation-manager__hint';
            hint.dataset.role = 'all-view-hint';
            hint.textContent = this.getLabel('pageAnnotationManagerAllHint', 'Switch to Current conversation to insert or delete annotations.');
            actions.append(hint);
            footer.append(this.action('close', this.getLabel('btnClose', 'Close'), () => this.close(), secondary));
            this.updateCompactLayout?.();
            return;
        }

        const visible = this.params?.getCurrentLoadFailure?.() ? [] : this.lastVisibleRecords;
        const marked = visible.filter(record => this.selected.has(record.id));
        const batch = marked.length ? marked : visible;
        const label = document.createElement('label');
        label.className = 'page-annotation-manager__choose';
        const all = document.createElement('input');
        all.type = 'checkbox';
        all.dataset.action = 'page-annotation-select-all';
        all.checked = visible.length > 0 && marked.length === visible.length;
        all.disabled = !visible.length;
        all.indeterminate = marked.length > 0 && !all.checked;
        all.addEventListener('change', () => {
            this.selected = new Set(all.checked ? visible.map(record => record.id) : []);
            this.rootEl?.querySelectorAll<HTMLInputElement>('[data-action="page-annotation-select"]').forEach(input => {
                input.checked = all.checked;
            });
            this.renderActions();
            actions.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
        });
        label.append(all, this.query ? this.getLabel('readerCommentSelectAll', 'Select results') : this.getLabel('selectAll', 'Select all'));
        const count = document.createElement('span');
        count.className = 'page-annotation-manager__hint';
        count.setAttribute('role', 'status');
        count.textContent = marked.length
            ? this.getLabel('pageAnnotationSelected', '$1 selected', String(marked.length))
            : this.getLabel('pageAnnotationCount', '$1 annotations', String(visible.length));
        actions.append(label, count);
        if (marked.length) {
            const remove = this.action('delete-selected', this.getLabel('readerCommentDeleteSelected', 'Delete selected'),
                button => this.confirmDeletion(marked, false, button));
            remove.classList.add('page-annotation-manager__bulk-delete');
            remove.prepend(createIcon(trashIcon));
            actions.append(remove);
        }
        const insertLabel = marked.length ? this.getLabel('pageAnnotationInsertSelected', 'Insert selected')
            : this.query ? this.getLabel('pageAnnotationInsertResults', 'Insert results') : this.getLabel('pageAnnotationInsertAll', 'Insert all');
        const insert = this.action('insert-all', insertLabel + ' (' + batch.length + ')', () => this.insert(batch), primary);
        const combined = this.action('insert-and-delete', this.getLabel('pageAnnotationInsertAndDelete', 'Insert and delete'),
            button => this.confirmDeletion(batch, true, button), secondary);
        insert.disabled = combined.disabled = !batch.length;
        footer.append(combined, insert);
        this.updateCompactLayout?.();
    }

    private insert(records: ReaderCommentRecord[], deleteAfter = false): void {
        if (this.view !== 'current' || !records.length || this.pendingAction.insertRecords) return;
        this.pendingAction.insertRecords = records.map(record => ({ ...record }));
        this.pendingAction.deleteAfter = deleteAfter;
        this.close();
    }

    private confirmDeletion(records: ReaderCommentRecord[], insertFirst: boolean, button: HTMLButtonElement): void {
        const body = this.rootEl;
        const params = this.params;
        if (!body || !params || this.view !== 'current' || this.deleting) return;
        if (this.armed?.button === button) {
            void this.armed.commit();
            return;
        }
        this.armed?.cancel();
        const snapshot = records.map(record => ({ ...record }));
        const action = button.dataset.action!;
        const label = button.getAttribute('aria-label') ?? button.textContent!;
        const title = button.title;
        const idle = Array.from(button.childNodes);
        const confirmLabel = this.getLabel('pageAnnotationConfirmDelete', 'Confirm delete');
        const count = String(records.length);
        const description = insertFirst
            ? this.getLabel('pageAnnotationConfirmInsertDelete', 'Insert and then delete ($1)', count)
            : confirmLabel + ' (' + count + ')';
        // Keep this exact node and its outer hit area through both clicks.
        const oldMinimum = button.style.minInlineSize;
        if (action !== 'page-annotation-delete-one') button.style.minInlineSize = getComputedStyle(button).width;
        button.dataset.action = 'page-annotation-confirm';
        button.setAttribute('aria-label', description);
        button.title = description;
        button.textContent = confirmLabel;
        button.focus({ preventScroll: true });
        const cancel = () => {
            this.armed = null;
            button.style.minInlineSize = oldMinimum;
            button.dataset.action = action;
            button.title = title;
            button.setAttribute('aria-label', label);
            button.replaceChildren(...idle);
        };
        const commit = async () => {
            this.armed = null;
            const current = new Map(params.getCurrentRecords().map(record => [record.id, this.recordSignature(record)]));
            if (params.getCurrentLoadFailure?.() || snapshot.some(record => current.get(record.id) !== this.recordSignature(record))) {
                cancel();
                this.render();
                this.warnChanged();
                return;
            }
            if (insertFirst) {
                this.insert(snapshot, true);
                return;
            }
            this.deleting = true;
            body.inert = true;
            button.disabled = true;
            button.textContent = this.getLabel('pageAnnotationDeleting', 'Deleting…');
            let failed = snapshot;
            try {
                failed = await params.onDeleteMany(snapshot);
            } catch {
                // Keep the selection available for retry on a transport failure.
            }
            if (this.rootEl !== body) return;
            this.deleting = false;
            body.inert = false;
            this.loadedAll = false;
            if (action === 'page-annotation-delete-selected') this.selected = new Set(failed.map(record => record.id));
            this.lastListRenderKey = null;
            this.render();
            if (failed.length) this.warnChanged(this.getLabel('readerCommentDeleteSelectionFailed', 'Could not delete all annotations. Try again.'));
            const next = body.querySelector<HTMLButtonElement>('[data-action="' + action + '"]');
            (next ?? body.querySelector<HTMLInputElement>('input[type="search"]'))?.focus();
        };
        this.armed = { button, cancel, commit };
    }

    private warnChanged(message = this.getLabel('readerCommentDeleteSelectionChanged', 'Annotations changed. Review your selection.')): void {
        const warning = document.createElement('span');
        warning.setAttribute('role', 'alert');
        warning.className = 'page-annotation-manager__warning';
        warning.textContent = message;
        this.footer?.prepend(warning);
        this.updateCompactLayout?.();
    }

    private createRow(record: ReaderCommentRecord): HTMLElement {
        const row = document.createElement('article');
        row.className = 'page-annotation-manager__item flat-workflow__item';
        const open = document.createElement('button');
        open.type = 'button';
        open.className = 'page-annotation-manager__open';
        const quote = document.createElement('span');
        quote.className = 'page-annotation-manager__quote';
        quote.textContent = excerpt(record.quoteText || record.sourceMarkdown);
        const comment = document.createElement('span');
        comment.className = 'page-annotation-manager__comment';
        comment.textContent = compact(record.comment);
        const meta = document.createElement('span');
        meta.className = 'page-annotation-manager__meta';
        const conversation = compact(record.document?.title ?? '') || compact(record.document?.conversationId ?? '');
        const parts = [
            this.getLabel('pageAnnotationManagerReply', 'Reply') + ' ' + String(record.target?.position ?? '—'),
            formatDate(record.updatedAt),
        ];
        if (conversation && this.view === 'all') parts.unshift(conversation);
        if (record.lastKnownAnchorState === 'unanchored') parts.push(this.getLabel('pageAnnotationManagerUnanchored', 'Not located'));
        meta.textContent = parts.filter(Boolean).join(' · ');
        if (comment.textContent) open.append(comment);
        if (quote.textContent) open.append(quote);
        open.append(meta);
        if (this.view === 'all' && !this.params?.canLocate?.(record)) {
            // Other conversations have no local anchor to navigate to.
            open.setAttribute('aria-expanded', 'false');
            open.addEventListener('click', () => {
                const expand = open.getAttribute('aria-expanded') !== 'true';
                open.setAttribute('aria-expanded', String(expand));
                const source = record.quoteText || record.sourceMarkdown;
                quote.textContent = expand ? source : excerpt(source);
                comment.textContent = expand ? record.comment : compact(record.comment);
            });
        } else {
            open.title = this.getLabel('pageAnnotationLocate', 'Go to annotation');
            open.addEventListener('click', () => {
                this.pendingAction.selection = record;
                this.close();
            });
        }
        if (this.view === 'all') {
            row.append(open);
            return row;
        }
        const summary = excerpt(comment.textContent || quote.textContent || meta.textContent);
        const check = document.createElement('input');
        check.type = 'checkbox';
        check.dataset.action = 'page-annotation-select';
        check.setAttribute('aria-label', this.getLabel('pageAnnotationChoose', 'Select annotation') + ' · ' + summary);
        check.checked = this.selected.has(record.id);
        check.addEventListener('change', () => {
            if (check.checked) this.selected.add(record.id);
            else this.selected.delete(record.id);
            this.renderActions();
        });
        const controls = document.createElement('div');
        controls.className = 'page-annotation-manager__controls';
        const insert = this.action('insert-one', this.getLabel('promptInsert', 'Insert'), () => this.insert([record]));
        const remove = this.action('delete-one', this.getLabel('btnDelete', 'Delete'), button => this.confirmDeletion([record], false, button));
        remove.classList.add('page-annotation-manager__delete');
        for (const button of [insert, remove]) button.setAttribute('aria-label', button.textContent + ' · ' + summary);
        controls.dataset.confirm = this.getLabel('pageAnnotationConfirmDelete', 'Confirm delete');
        remove.title = this.getLabel('btnDelete', 'Delete');
        remove.replaceChildren(createIcon(trashIcon));
        controls.append(insert, remove);
        row.append(check, open, controls);
        return row;
    }
}
