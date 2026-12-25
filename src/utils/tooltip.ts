import { showToast } from './toast';

const SHADOW_STYLE_MARK = 'data-aimd-tooltip-style';
const DOC_STYLE_ID = 'aimd-shared-tooltip-style';

type TooltipVariant = 'label' | 'preview';
type TooltipPlacement = 'auto' | 'top' | 'bottom';

type TooltipTarget = HTMLElement & {
    dataset: DOMStringMap & {
        tooltip?: string;
        tooltipTitle?: string;
        tooltipVariant?: TooltipVariant;
        tooltipPlacement?: TooltipPlacement;
    };
};

function getTooltipCss(): string {
    return `
.aimd-tooltip {
  position: fixed;
  left: 0;
  top: 0;
  max-width: 260px;
  padding: var(--aimd-space-2) var(--aimd-space-3);
  border-radius: var(--aimd-radius-lg);
  background: var(--aimd-tooltip-bg);
  color: var(--aimd-tooltip-text);
  box-shadow: var(--aimd-tooltip-shadow);
  font-family: var(--aimd-font-family-sans);
  font-size: var(--aimd-font-size-xs);
  line-height: 1.4;
  letter-spacing: 0;
  pointer-events: none;
  z-index: var(--aimd-tooltip-z);
  opacity: 0;
  transform: translateX(-50%);
  transition: opacity var(--aimd-duration-fast) var(--aimd-ease-in-out),
              translate var(--aimd-duration-fast) var(--aimd-ease-in-out);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  white-space: normal;
  translate: 0 4px;
}
.aimd-tooltip[data-open="1"] {
  opacity: 1;
  translate: 0 0;
}
.aimd-tooltip[data-variant="preview"] {
  padding: var(--aimd-space-2) var(--aimd-space-3);
}
.aimd-tooltip[data-placement="top"] {
  translate: 0 4px;
}
.aimd-tooltip[data-placement="bottom"] {
  translate: 0 -4px;
}
.aimd-tooltip[data-open="1"][data-placement="top"],
.aimd-tooltip[data-open="1"][data-placement="bottom"] {
  translate: 0 0;
}
.aimd-tooltip__title {
  display: block;
  font-size: 18px;
  font-weight: var(--aimd-font-semibold);
  line-height: 1.1;
  margin-bottom: calc(var(--aimd-space-1) + var(--aimd-space-1) / 2);
}
.aimd-tooltip__body {
  display: block;
  font-size: var(--aimd-font-size-sm);
  line-height: 1.4;
}
.aimd-tooltip[data-variant="label"] .aimd-tooltip__body {
  font-size: var(--aimd-font-size-xs);
  font-weight: var(--aimd-font-semibold);
  white-space: nowrap;
}
`;
}

function getStyleHost(root: ShadowRoot | Document | HTMLElement): ShadowRoot | HTMLHeadElement | HTMLElement | null {
    if (root instanceof ShadowRoot) return root;
    return document.head || document.documentElement;
}

function ensureTooltipStyle(root: ShadowRoot | Document | HTMLElement): void {
    if (root instanceof ShadowRoot) {
        if (root.querySelector(`style[${SHADOW_STYLE_MARK}]`)) return;
        const style = document.createElement('style');
        style.setAttribute(SHADOW_STYLE_MARK, '1');
        style.textContent = getTooltipCss();
        root.appendChild(style);
        return;
    }

    if (document.getElementById(DOC_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = DOC_STYLE_ID;
    style.textContent = getTooltipCss();
    getStyleHost(root)?.appendChild(style);
}

function getTooltipLayer(root: ShadowRoot | Document | HTMLElement, variant: TooltipVariant): ParentNode {
    if (variant === 'preview' && root instanceof ShadowRoot) return root;
    ensureTooltipStyle(document);
    return document.body;
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

function getTooltipMetrics(tooltip: HTMLElement): { width: number; height: number } {
    const rect = tooltip.getBoundingClientRect();
    return {
        width: rect.width || tooltip.offsetWidth || 260,
        height: rect.height || tooltip.offsetHeight || 36,
    };
}

function resolvePreferredPlacement(value: string | undefined): TooltipPlacement {
    return value === 'top' || value === 'bottom' ? value : 'auto';
}

function positionTooltipElement(tooltip: HTMLElement, rect: DOMRect, preferredPlacement: TooltipPlacement = 'auto'): void {
    const gap = 10;
    const viewportPadding = 12;
    const { width, height } = getTooltipMetrics(tooltip);
    const centerX = rect.left + rect.width / 2;
    const clampedLeft = clamp(centerX, viewportPadding + width / 2, window.innerWidth - viewportPadding - width / 2);

    const preferredTop = rect.top - height - gap;
    const fallbackTop = rect.bottom + gap;
    const maxTop = Math.max(viewportPadding, window.innerHeight - height - viewportPadding);
    const hasRoomAbove = preferredTop >= viewportPadding;
    const hasRoomBelow = fallbackTop <= maxTop;
    const placement = preferredPlacement === 'bottom'
        ? (hasRoomBelow ? 'bottom' : 'top')
        : preferredPlacement === 'top'
            ? (hasRoomAbove ? 'top' : 'bottom')
            : (hasRoomAbove ? 'top' : 'bottom');
    const top = placement === 'top' ? preferredTop : clamp(fallbackTop, viewportPadding, maxTop);

    tooltip.dataset.placement = placement;
    tooltip.style.left = `${clampedLeft}px`;
    tooltip.style.top = `${top}px`;
}

function truncatePreview(text: string, maxLen: number = 96): string {
    const value = text.trim();
    return value.length > maxLen ? `${value.slice(0, maxLen - 1)}…` : value;
}

function buildTooltipEl(root: ShadowRoot | Document | HTMLElement, target: TooltipTarget): HTMLElement | null {
    const bodyText = (target.dataset.tooltip || '').trim();
    if (!bodyText) return null;

    const variant = target.dataset.tooltipVariant === 'preview' ? 'preview' : 'label';
    const tooltip = document.createElement('div');
    tooltip.className = 'aimd-tooltip';
    tooltip.setAttribute('data-aimd-role', 'tooltip');
    tooltip.dataset.open = '0';
    tooltip.dataset.variant = variant;
    tooltip.dataset.placement = 'top';

    const titleText = (target.dataset.tooltipTitle || '').trim();
    if (variant === 'preview' && titleText) {
        const title = document.createElement('span');
        title.className = 'aimd-tooltip__title';
        title.textContent = titleText;
        tooltip.appendChild(title);
    }

    const body = document.createElement('span');
    body.className = 'aimd-tooltip__body';
    body.textContent = variant === 'preview' ? truncatePreview(bodyText) : bodyText;
    tooltip.appendChild(body);

    getTooltipLayer(root, variant).appendChild(tooltip);
    return tooltip;
}

function hasTooltipOwner(node: Element): boolean {
    // The extension sets a theme attribute on <html> for tokens across the page.
    const pageRoot = node.ownerDocument.documentElement;
    for (let element: Element | null = node; element && element !== pageRoot; element = element.parentElement) {
        if (element.id.startsWith('aimd-') || element.hasAttribute('data-aimd-role')
            || element.hasAttribute('data-aimd-theme')) return true;
        if (Array.from(element.classList).some(cls => cls.startsWith('aimd-'))) return true;
    }
    return false;
}

function findTooltipTarget(node: EventTarget | null, boundary: ShadowRoot | Document | HTMLElement): TooltipTarget | null {
    const el = node instanceof Element ? node : null;
    if (!el) return null;
    const target = el.closest<HTMLElement>('[data-tooltip], [data-tooltip-title]');
    if (!target) return null;
    if (boundary instanceof Document ? !hasTooltipOwner(target) : !boundary.contains(target)) return null;
    return target as TooltipTarget;
}

export function upgradeTitleTooltips(root: ParentNode): void {
    const candidates: HTMLElement[] = [];
    if (root instanceof HTMLElement && root.hasAttribute('title')) candidates.push(root);
    root.querySelectorAll<HTMLElement>('[title]').forEach((el) => candidates.push(el));

    candidates.forEach((el) => {
        if (!(root instanceof ShadowRoot) && !hasTooltipOwner(el)) return;
        const title = el.getAttribute('title');
        if (!title) return;
        if (!el.dataset.tooltip) el.dataset.tooltip = title;
        el.removeAttribute('title');
    });
}

export class TooltipDelegate {
    private root: ShadowRoot | Document | HTMLElement;
    private delayMs: number;
    private upgradeTitles: boolean;
    private timer: number | null = null;
    private activeTarget: TooltipTarget | null = null;
    private tooltipEl: HTMLElement | null = null;
    private observer: MutationObserver | null = null;
    private onPointerOver: (e: Event) => void;
    private onPointerOut: (e: Event) => void;
    private onFocusIn: (e: Event) => void;
    private onFocusOut: (e: Event) => void;
    private onPointerDown: () => void;

    constructor(root: ShadowRoot | Document | HTMLElement, opts?: { delayMs?: number; upgradeTitles?: boolean }) {
        this.root = root;
        this.delayMs = opts?.delayMs ?? 150;
        this.upgradeTitles = opts?.upgradeTitles ?? true;
        ensureTooltipStyle(root);
        this.onPointerOver = (e) => this.handlePointerOver(e);
        this.onPointerOut = (e) => this.handlePointerOut(e);
        this.onFocusIn = (e) => this.handleFocusIn(e);
        this.onFocusOut = (e) => this.handleFocusOut(e);
        this.onPointerDown = () => this.hide();

        root.addEventListener('pointerover', this.onPointerOver, true);
        root.addEventListener('pointerout', this.onPointerOut, true);
        root.addEventListener('focusin', this.onFocusIn, true);
        root.addEventListener('focusout', this.onFocusOut, true);
        root.addEventListener('pointerdown', this.onPointerDown, true);
        if (this.upgradeTitles) {
            this.observer = new MutationObserver((mutations) => {
                for (const mutation of mutations) {
                    mutation.addedNodes.forEach((node) => {
                        if (node instanceof HTMLElement) {
                            this.refresh(node);
                        }
                    });
                }
            });
            const observedRoot = root instanceof Document ? document.body : root;
            if (observedRoot) {
                this.observer.observe(observedRoot, { childList: true, subtree: true });
            }
        }
    }

    refresh(scope?: ParentNode): void {
        if (!this.upgradeTitles) return;
        upgradeTitleTooltips(scope ?? (this.root instanceof Document ? document.body : this.root));
    }

    disconnect(): void {
        this.hide();
        this.root.removeEventListener('pointerover', this.onPointerOver, true);
        this.root.removeEventListener('pointerout', this.onPointerOut, true);
        this.root.removeEventListener('focusin', this.onFocusIn, true);
        this.root.removeEventListener('focusout', this.onFocusOut, true);
        this.root.removeEventListener('pointerdown', this.onPointerDown, true);
        this.observer?.disconnect();
        this.observer = null;
    }

    private handlePointerOver(e: Event): void {
        const target = findTooltipTarget(e.target, this.root);
        if (!target) return;
        this.schedule(target);
    }

    private handlePointerOut(e: Event): void {
        const target = findTooltipTarget(e.target, this.root);
        if (!target || target !== this.activeTarget) return;
        const next = 'relatedTarget' in e ? (e.relatedTarget as Node | null) : null;
        if (next && target.contains(next)) return;
        this.hide();
    }

    private handleFocusIn(e: Event): void {
        const target = findTooltipTarget(e.target, this.root);
        if (!target) return;
        this.schedule(target, 0);
    }

    private handleFocusOut(e: Event): void {
        const target = findTooltipTarget(e.target, this.root);
        if (!target || target !== this.activeTarget) return;
        this.hide();
    }

    private schedule(target: TooltipTarget, delayOverride?: number): void {
        this.clearTimer();
        this.activeTarget = target;
        const delay = delayOverride ?? this.delayMs;
        this.timer = window.setTimeout(() => this.show(target), delay);
    }

    private show(target: TooltipTarget): void {
        this.hideTooltipOnly();
        if (target !== this.activeTarget || !target.isConnected) return;
        const rect = target.getBoundingClientRect();
        if (
            !Number.isFinite(rect.left)
            || !Number.isFinite(rect.top)
            || rect.width <= 0
            || rect.height <= 0
        ) {
            this.activeTarget = null;
            return;
        }
        const tooltip = buildTooltipEl(this.root, target);
        if (!tooltip) return;
        this.tooltipEl = tooltip;

        positionTooltipElement(tooltip, rect, resolvePreferredPlacement(target.dataset.tooltipPlacement));

        window.requestAnimationFrame(() => {
            if (tooltip === this.tooltipEl) tooltip.dataset.open = '1';
        });
    }

    hide(): void {
        this.clearTimer();
        this.activeTarget = null;
        this.hideTooltipOnly();
    }

    private hideTooltipOnly(): void {
        this.tooltipEl?.remove();
        this.tooltipEl = null;
    }

    private clearTimer(): void {
        if (this.timer !== null) {
            window.clearTimeout(this.timer);
            this.timer = null;
        }
    }
}

let documentTooltipDelegate: TooltipDelegate | null = null;
let documentTooltipDelegateRefs = 0;

export function getDocumentTooltipDelegate(): TooltipDelegate {
    if (!documentTooltipDelegate) {
        documentTooltipDelegate = new TooltipDelegate(document);
    }
    return documentTooltipDelegate;
}

/** Acquire the shared document delegate with an explicit lifecycle release. */
export function retainDocumentTooltipDelegate(): () => void {
    getDocumentTooltipDelegate();
    documentTooltipDelegateRefs += 1;
    let released = false;
    return () => {
        if (released) return;
        released = true;
        documentTooltipDelegateRefs = Math.max(0, documentTooltipDelegateRefs - 1);
        if (documentTooltipDelegateRefs !== 0) return;
        documentTooltipDelegate?.disconnect();
        documentTooltipDelegate = null;
    };
}

export function showEphemeralTooltip(params: {
    root?: ShadowRoot | Document;
    anchor: HTMLElement;
    text: string;
    durationMs?: number;
}): void {
    showToast({ text: params.text, durationMs: params.durationMs });
}
