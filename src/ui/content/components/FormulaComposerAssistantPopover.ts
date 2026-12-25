import { getPreviewCreditCss, previewCreditHtml } from './previewCredit';
import type { FormulaAssetActionSettings } from '../../../core/settings/formula';
import type { LatexSnippetItem } from '../../../core/math/latexSnippets';
import type { FormulaSvgAsset } from '../../../core/math/formulaAssetTypes';
import type { MarkdownMathKind } from '../../../core/sending/markdownMath';
import { ensureStyle } from '../../../style/shadow';
import {
    areAppearanceSnapshotsEqual,
    createAppearanceSnapshot,
    type AppearanceSnapshot,
} from '../../../style/appearance';
import { AppearanceScope } from '../../../style/appearanceScope';
import { getLocale, subscribeLocaleChange, t, type UiLocale } from './i18n';
import { isCompositionKey } from './inputEventBoundary';
import { markTransientRoot } from './transientUi';
import {
    COMPOSER_SUGGESTION_LIST_CSS,
    renderComposerSuggestionList,
    revealComposerSuggestion,
} from './ComposerSuggestionList';
import {
    getDefaultSurfaceMotionProfile,
    SurfaceSession,
    type ResponsiveProfile,
    type SurfacePositioner,
} from './SurfaceRuntime';
import { getAnchoredMotionCss } from './styles/anchoredMotionCss';
import { createFormulaAssetActionItems, createFormulaAssetActionButton, getFormulaAssetActionRowCss } from './formulaAssetActionItems';
import type { FormulaAssetAction } from '../../../services/math/formulaAssetActions';
import { getAnnotationActionButtonCss } from '../pageAnnotations/annotationActionButtonCss';
import { getSurfaceMaterialCss } from './styles/surfaceMaterialCss';
import { getFlatWorkflowCss } from './styles/flatWorkflowCss';

export type FormulaPreviewState =
    | { status: 'loading' }
    | {
        status: 'error';
        reason?: 'renderer-unavailable' | 'invalid-result' | 'too-long';
        onRetry?: () => void;
    }
    | { status: 'ready'; asset: FormulaSvgAsset };

export type FormulaComposerAssistantView = {
    anchorRect: DOMRect;
    formulaStart?: number;
    formulaClosed?: boolean;
    mathKind: MarkdownMathKind;
    preview: FormulaPreviewState | null;
    suggestions: readonly LatexSnippetItem[];
    selectedIndex: number;
};

export type FormulaComposerAssistantDismissReason = 'escape' | 'outside';

const CSS = `
${getAnnotationActionButtonCss()}
${getFormulaAssetActionRowCss()}
:host {
  box-sizing: border-box;
  color: var(--aimd-text-primary);
  font-family: var(--aimd-font-family-sans);
}
* { box-sizing: border-box; }
.formula-assistant {
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - var(--aimd-space-4) * 2);
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.formula-preview-header {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: var(--aimd-space-2);
  padding: var(--aimd-space-3) var(--aimd-space-4) var(--aimd-space-1);
  color: var(--aimd-text-primary);
  font-size: var(--aimd-text-sm);
  font-weight: var(--aimd-font-medium);
  line-height: var(--aimd-leading-normal);
}
.formula-preview-kind {
  color: var(--aimd-text-secondary);
  font-size: var(--aimd-text-xs);
  font-weight: var(--aimd-font-regular);
}
.formula-preview {
  display: flex;
  flex: none;
  min-width: 0;
  min-height: calc(var(--aimd-space-4) * 4);
  max-height: min(240px, 38vh);
  padding: var(--aimd-space-3) var(--aimd-space-4);
  color: var(--aimd-text-primary);
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  font-size: calc(var(--aimd-text-xl) * 1.2);
}
.formula-preview:focus-visible {
  outline: 2px solid var(--aimd-focus-ring);
  outline-offset: -2px;
}
/* Keep MathJax's nested SVG viewports intact. Auto margins only center a
   formula when it fits, leaving the start of an oversized image reachable. */
.formula-preview > svg {
  display: block;
  flex: none;
  margin: auto;
  max-width: none;
  max-height: none;
  color: currentColor;
}
@media (prefers-reduced-motion: no-preference) {
  .formula-preview[aria-busy="true"] > svg {
    opacity: var(--aimd-opacity-disabled);
    transition: opacity var(--aimd-duration-fast) var(--aimd-ease-in-out) var(--aimd-duration-fast);
  }
}
.formula-preview:not([data-state="ready"]) {
  flex-direction: column;
  align-items: center;
  text-align: center;
}
.formula-preview-status {
  margin-block: auto;
  color: var(--aimd-text-secondary);
  font-size: var(--aimd-text-sm);
  line-height: var(--aimd-leading-normal);
  overflow-wrap: anywhere;
}
.formula-preview-retry {
  flex: none;
  margin-top: var(--aimd-space-2);
  padding-inline: var(--aimd-space-3);
  min-height: var(--aimd-size-control-icon-panel);
  font-size: var(--aimd-text-sm);
}
.formula-assistant .formula-export-actions {
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: var(--aimd-space-1) var(--aimd-space-2);
  padding: var(--aimd-space-1) var(--aimd-space-2);
  border-color: var(--aimd-border-subtle);
}
.formula-export-group {
  display: flex;
  align-items: center;
  min-width: 0;
  flex-wrap: wrap;
}
.formula-assistant .formula-export-group button {
  padding-inline: var(--aimd-space-2);
  color: var(--aimd-text-secondary);
  font-size: var(--aimd-text-xs);
  font-weight: var(--aimd-font-medium);
}
.formula-export-group button[disabled] { cursor: default; }
.formula-export-group button:hover:not([disabled]) { color: var(--aimd-text-accent); }
.formula-suggestions {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
}
.formula-assistant[data-has-preview="1"] .formula-suggestions {
  border-top: 1px solid var(--aimd-border-subtle);
}
${getPreviewCreditCss('.formula-assistant')}
.formula-suggestions .aimd-preview-credit-slot { margin-inline: var(--aimd-space-3); }
${COMPOSER_SUGGESTION_LIST_CSS}
.formula-suggestions .composer-suggestion-list {
  flex: 1 1 auto;
  align-content: start;
  max-height: min(220px, 34vh);
  min-height: calc(var(--aimd-size-control-action-panel) + var(--aimd-space-4));
  scrollbar-width: thin;
}
.formula-suggestions .composer-suggestion-row {
  grid-template-columns: minmax(0, 1fr);
  gap: 0;
  min-height: var(--aimd-size-control-action-panel);
  padding: var(--aimd-space-1) var(--aimd-space-2);
}
.formula-suggestions .composer-suggestion-row__main {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: var(--aimd-space-2);
}
.formula-suggestions .composer-suggestion-row__content { text-align: end; }
.formula-suggestions .composer-suggestion-row__title { font-size: var(--aimd-text-sm); }
.formula-preview-header:has(.formula-fit) .formula-preview-kind { display: none; }
.formula-fit {
  all: unset;
  cursor: pointer;
  color: var(--aimd-text-accent);
  font-size: var(--aimd-text-sm);
  padding: var(--aimd-space-1) var(--aimd-space-2);
  border-radius: var(--aimd-radius-md);
}
.formula-fit:hover { background: var(--aimd-interactive-hover); }
.formula-fit:focus-visible { outline: 2px solid var(--aimd-focus-ring); }
.formula-preview[data-fit="1"] > svg {
  max-width: 100%;
  max-height: min(34vh, var(--_formula-fit-height, 200px));
}
.formula-assistant[data-compact="1"] .formula-preview-header:not(:has(.formula-fit)) { display:none; }
.formula-assistant[data-compact="1"] .formula-preview-header { padding-block: var(--aimd-space-1); }
.formula-assistant[data-compact="1"] .formula-preview { overscroll-behavior: auto; }
.formula-assistant[data-compact="1"] .formula-preview {
  min-height: var(--aimd-size-control-action-panel);
  padding-block: var(--aimd-space-2);
}
.formula-assistant[data-compact="1"] .formula-suggestions {
  flex: none;
}
.formula-assistant[data-compact="1"] .composer-suggestion-list {
  max-height: none;
  overflow: visible;
}
@media (max-height: 360px) {
  .formula-assistant { overflow-y: auto; }
}
@media (prefers-reduced-motion: reduce) {
  .formula-assistant { transition: none; }
}
${getSurfaceMaterialCss()}
${getFlatWorkflowCss()}
.formula-export-actions .annotation-action-button:not(:hover):not(:focus-visible) {
    border-color:transparent; background:transparent; box-shadow:none;
}
`;

const RESPONSIVE_PROFILE: ResponsiveProfile = {
    viewportGutterPx: 16,
    maxWidthCss: '520px',
    maxHeightCss: 'calc(100vh - var(--aimd-space-4) * 2)',
    collision: 'flip-clamp',
    scrollOwner: 'content',
    narrowFallback: 'compact',
};

function createPreviewSvg(asset: FormulaSvgAsset): SVGElement | null {
    const parsed = new DOMParser().parseFromString(asset.svg, 'image/svg+xml');
    if (parsed.querySelector('parsererror')) return null;
    const svg = parsed.documentElement;
    if (svg.localName !== 'svg') return null;
    svg.querySelectorAll<SVGElement>('[fill], [stroke]').forEach((element) => {
        for (const attribute of ['fill', 'stroke'] as const) {
            const value = element.getAttribute(attribute)?.trim().toLowerCase();
            if (value === '#000' || value === '#000000' || value === 'black') {
                element.setAttribute(attribute, 'currentColor');
            }
        }
    });
    const image = document.importNode(svg, true) as unknown as SVGElement;
    image.setAttribute('role', 'img');
    image.setAttribute('aria-label', asset.source);
    // Display size is independent of the copy/save resolution.
    const em = Math.max(1, asset.fontSizePx);
    image.style.width = `${asset.width / em}em`;
    image.style.height = `${asset.height / em}em`;
    return image;
}

// MathJax stretches delimiter paths inside clipped SVG viewports. getBBox()
// counts the clipped portions too. Measure their viewport rectangles on the
// mounted preview copy so the first and last rows remain reachable.
function trimDelimiterWhitespace(image: SVGSVGElement): void {
    if (image.dataset.measured || !image.getBBox) return;
    image.dataset.measured = '1';
    const nested = image.querySelectorAll<SVGSVGElement>('svg[viewBox][width][height]');
    if (!nested.length) return;
    const box = image.viewBox.baseVal;
    if (!box.height || !box.width) return;
    const proxies = Array.from(nested, viewport => {
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        for (const name of ['x', 'y', 'width', 'height', 'transform']) {
            const value = viewport.getAttribute(name);
            if (value !== null) rect.setAttribute(name, value);
        }
        viewport.replaceWith(rect);
        return { rect, viewport };
    });
    try {
        const ink = image.getBBox();
        if (!ink.height) return;
        const padding = box.height / parseFloat(image.style.height) / 8;
        const top = Math.max(box.y, ink.y - padding);
        const bottom = Math.min(box.y + box.height, ink.y + ink.height + padding);
        const ratio = (bottom - top) / box.height;
        if (!(ratio > 0 && ratio < 0.95)) return;
        image.style.height = `${parseFloat(image.style.height) * ratio}em`;
        image.setAttribute('viewBox', `${box.x} ${top} ${box.width} ${bottom - top}`);
    } finally {
        for (const { rect, viewport } of proxies) rect.replaceWith(viewport);
    }
}

export class FormulaComposerAssistantPopover {
    readonly host: HTMLElement;
    private readonly shadow: ShadowRoot;
    private readonly root: HTMLElement;
    private readonly appearanceScope: AppearanceScope;
    private readonly surfaceSession: SurfaceSession<AppearanceSnapshot, UiLocale>;
    private readonly unsubscribeLocale: () => void;
    private appearance: AppearanceSnapshot = createAppearanceSnapshot('light');
    private view: FormulaComposerAssistantView | null = null;
    private openState = false;

    private exportAvailable = false;
    private exportPending = false;
    private fitted = false;
    private pendingImageTimer: number | null = null;
    private placement: 'above' | 'below' | null = null;
    private anchorLeft: number | null = null;

    setExportAvailable(available: boolean): void {
        this.exportAvailable = available && this.view?.preview?.status === 'ready';
        for (const button of this.root.querySelectorAll<HTMLButtonElement>('.formula-export-actions button')) {
            // Disabling a focused button synchronously blurs it in Chromium,
            // which would close the assistant before the export reads the caret.
            const busy = this.exportPending && this.shadow.activeElement === button;
            button.disabled = !busy && (this.exportPending || !this.exportAvailable);
            if (busy) button.setAttribute('aria-disabled', 'true');
            else button.removeAttribute('aria-disabled');
        }
    }

    private async performExport(action: FormulaAssetAction, asset: FormulaSvgAsset): Promise<void> {
        if (this.exportPending || !this.exportAvailable || this.view?.preview?.status !== 'ready'
            || this.view.preview.asset !== asset) return;
        this.exportPending = true;
        this.setExportAvailable(true);
        try {
            await this.params.onExport?.(action, asset);
        } catch {
            // The export controller owns user-visible errors.
        } finally {
            this.exportPending = false;
            this.setExportAvailable(this.exportAvailable);
        }
    }

    private assetActionSettings: FormulaAssetActionSettings | undefined;
    setAssetActionSettings(settings: FormulaAssetActionSettings | undefined): void {
        if (JSON.stringify(this.assetActionSettings) === JSON.stringify(settings)) return;
        this.assetActionSettings = settings;
        if (this.openState) this.refreshView();
    }

    private clearPendingImage(): void {
        if (this.pendingImageTimer !== null) window.clearTimeout(this.pendingImageTimer);
        this.pendingImageTimer = null;
    }

    private refreshView(): void {
        this.clearPendingImage();
        this.render();
        this.surfaceSession.position();
    }

    private renderUpdate(view: FormulaComposerAssistantView, sameFormula: boolean): void {
        const preview = this.root.querySelector<HTMLElement>('.formula-preview');
        if (sameFormula && view.preview?.status === 'loading' && preview?.querySelector('svg')) {
            // Keep the last good frame while typing, never its export capability.
            this.setExportAvailable(false);
            preview.setAttribute('aria-busy', 'true');
            this.replaceSuggestions(view.suggestions, view.selectedIndex);
            if (this.pendingImageTimer === null) {
                this.pendingImageTimer = window.setTimeout(() => {
                    this.pendingImageTimer = null;
                    if (this.openState && this.view?.preview?.status === 'loading') this.refreshView();
                }, 420);
            }
            return;
        }
        this.clearPendingImage();
        this.render();
    }

    constructor(private readonly params: {
        onSelect: (index: number) => void;
        onHover?: (index: number) => void;
        onDismiss?: (reason: FormulaComposerAssistantDismissReason) => void;
        getAnchorRect?: () => DOMRect | null;
        getDismissRoots?: () => ReadonlyArray<HTMLElement | null | undefined>;
        onExport?: (action: FormulaAssetAction, asset: FormulaSvgAsset) => Promise<void>;
    }) {
        this.host = markTransientRoot(document.createElement('div'));
        this.host.dataset.aimdRole = 'formula-composer-assistant';
        this.host.dataset.aimdTheme = this.appearance.theme;
        this.host.style.position = 'fixed';
        this.host.style.left = '0px';
        this.host.style.top = '0px';
        this.host.style.zIndex = 'var(--aimd-z-tooltip)';
        this.host.hidden = true;
        this.shadow = this.host.attachShadow({ mode: 'open' });
        this.root = document.createElement('section');
        this.root.className = 'formula-assistant aimd-material-surface flat-workflow';
        this.root.setAttribute('role', 'region');
        this.root.dataset.aimdSurfaceProfile = 'anchored';
        this.root.addEventListener('keydown', event => {
            if (event.key !== 'Escape' || event.defaultPrevented || isCompositionKey(event)) return;
            event.preventDefault();
            event.stopPropagation();
            this.dismiss('escape');
        });
        this.shadow.appendChild(this.root);
        document.body.appendChild(this.host);
        this.appearanceScope = AppearanceScope.forShadowRoot(this.shadow, {
            styleId: 'aimd-formula-assistant-tokens',
        });
        this.appearanceScope.apply(this.appearance);
        ensureStyle(this.shadow, `${getAnchoredMotionCss()}\n${CSS}`, {
            id: 'aimd-formula-assistant-base',
            cache: 'shared',
        });
        this.surfaceSession = new SurfaceSession<AppearanceSnapshot, UiLocale>({
            profile: 'anchored',
            responsiveProfile: RESPONSIVE_PROFILE,
            motionProfile: getDefaultSurfaceMotionProfile('anchored'),
            appearance: {
                currentValue: this.appearance,
                equals: areAppearanceSnapshotsEqual,
                apply: (snapshot) => {
                    this.appearance = snapshot;
                    this.host.dataset.aimdTheme = snapshot.theme;
                    this.appearanceScope.apply(snapshot);
                    if (this.openState) this.refreshView();
                },
            },
            locale: {
                currentValue: getLocale(),
                apply: () => {
                    if (this.openState) this.refreshView();
                },
            },
        });
        this.unsubscribeLocale = subscribeLocaleChange((locale) => this.surfaceSession.setLocale(locale));
    }

    setAppearance(snapshot: AppearanceSnapshot): void {
        this.surfaceSession.setAppearance(snapshot);
    }

    show(view: FormulaComposerAssistantView): void {
        const wasOpen = this.openState;
        this.surfaceSession.cancelClose();
        const sameFormula = wasOpen && view.formulaStart !== undefined
            && this.view?.formulaStart === view.formulaStart && this.view.mathKind === view.mathKind;
        if (!sameFormula) {
            this.fitted = false;
            this.placement = null;
            this.anchorLeft = null;
        }
        this.view = view;
        this.exportAvailable = view.preview?.status === 'ready';
        this.openState = true;
        this.host.style.pointerEvents = '';
        this.root.inert = false;
        this.renderUpdate(view, sameFormula);
        if (wasOpen) {
            this.surfaceSession.position();
            this.surfaceSession.syncMotion({ surface: this.root });
            return;
        }
        this.host.hidden = true;
        this.surfaceSession.syncPositioner(this.createPositioner());
        this.surfaceSession.syncOutsideDismiss({
            eventTarget: document,
            roots: () => [this.host, ...(this.params.getDismissRoots?.() ?? [])],
            onDismiss: () => this.dismiss('outside'),
        });
        this.surfaceSession.open({ surface: this.root });
    }

    updateSelectedIndex(selectedIndex: number, ensureVisible = false): void {
        if (!this.view || (!ensureVisible && this.view.selectedIndex === selectedIndex)) return;
        this.view = { ...this.view, selectedIndex };
        const rows = this.root.querySelectorAll<HTMLButtonElement>('[data-role="formula-suggestion"]');
        rows.forEach((button, index) => {
            button.classList.toggle('is-active', index === selectedIndex);
            button.setAttribute('aria-selected', String(index === selectedIndex));
        });
        const selected = rows[selectedIndex];
        if (!ensureVisible || !selected || !selected.parentElement) return;
        if (this.root.dataset.compact !== '1') revealComposerSuggestion(selected.parentElement, selected);
        if (this.root.scrollHeight > this.root.clientHeight) revealComposerSuggestion(this.root, selected);
    }

    reposition(anchorRect: DOMRect): void {
        if (!this.view || !this.openState) return;
        this.view = { ...this.view, anchorRect };
        this.surfaceSession.position();
    }

    setSuggestions(suggestions: readonly LatexSnippetItem[], selectedIndex: number): void {
        if (!this.view || !this.openState) return;
        this.replaceSuggestions(suggestions, selectedIndex);
        this.surfaceSession.position();
    }

    private replaceSuggestions(suggestions: readonly LatexSnippetItem[], selectedIndex: number): void {
        if (!this.view) return;
        this.view = { ...this.view, suggestions, selectedIndex };
        this.root.querySelector('.formula-suggestions')?.remove();
        appendSuggestions(this.root, this.view, this.params);
    }

    isOpen(): boolean {
        return this.openState;
    }

    close(): void {
        if (!this.openState) return;
        this.openState = false;
        this.clearPendingImage();
        this.setExportAvailable(false);
        this.surfaceSession.clearOutsideDismiss();
        this.surfaceSession.clearEscapeScope();
        this.surfaceSession.clearPositioner();
        this.root.inert = true;
        this.host.style.pointerEvents = 'none';
        const finalize = () => {
            if (this.openState) return;
            this.view = null;
            this.host.hidden = true;
            this.host.style.pointerEvents = '';
            this.root.inert = false;
            this.root.replaceChildren();
        };
        if (!this.surfaceSession.close({ surface: this.root, onClosed: finalize })) finalize();
    }

    dispose(): void {
        this.clearPendingImage();
        this.unsubscribeLocale();
        this.surfaceSession.destroy();
        this.appearanceScope.dispose();
        this.host.remove();
        this.view = null;
        this.openState = false;
    }

    private render(): void {
        const view = this.view;
        if (!view) return;
        renderFormulaAssistantView(this.root, view, {
            onSelect: this.params.onSelect,
            onHover: this.params.onHover,
            onExport: this.params.onExport ? (action, asset) => this.performExport(action, asset) : undefined,
            assetActions: this.assetActionSettings,
            exportPending: this.exportPending || !this.exportAvailable,
        });
    }

    private position(view: FormulaComposerAssistantView): void {
        const visual = window.visualViewport;
        const margin = RESPONSIVE_PROFILE.viewportGutterPx;
        const minLeft = (visual?.offsetLeft ?? 0) + margin;
        const minTop = (visual?.offsetTop ?? 0) + margin;
        const viewportWidth = visual?.width || document.documentElement.clientWidth || window.innerWidth;
        const viewportHeight = visual?.height || document.documentElement.clientHeight || window.innerHeight;
        const maxBottom = minTop + viewportHeight - margin * 2;
        const availableWidth = Math.max(0, viewportWidth - margin * 2);
        const width = Math.min(view.mathKind === 'display' ? 520 : 440, availableWidth);
        const composer = this.params.getDismissRoots?.()[0]?.getBoundingClientRect();
        const input = composer?.width && composer.height ? composer : null;
        const caret = view.anchorRect;
        // Use the whole editor when possible. A tall expanded composer may leave
        // room only alongside its current line. Never clamp the panel over that line.
        const bounds = (anchor: DOMRect, gap: number) => ({
            above: Math.min(maxBottom, anchor.top - gap),
            below: Math.max(minTop, anchor.bottom + gap),
        });
        let edges = input ? bounds(input, 20) : bounds(caret, 8);
        if (input && Math.max(edges.above - minTop, maxBottom - edges.below) < 128
            && caret.height > 0 && caret.top >= input.top && caret.bottom <= input.bottom) {
            edges = bounds(caret, 8);
        }
        const above = edges.above - minTop;
        const below = maxBottom - edges.below;
        // The placement must not depend on the height of a loading placeholder,
        // a newly arrived suggestion list, or the next rendered fraction.
        const keep = this.placement && (this.placement === 'above' ? above : below) >= 160;
        if (!keep) this.placement = above >= below ? 'above' : 'below';
        const placeAbove = this.placement === 'above';
        const room = Math.floor(placeAbove ? above : below);
        const hidden = room < 32 || width <= 0;
        if (this.host.hidden !== hidden) {
            this.host.hidden = hidden;
            if (hidden) this.surfaceSession.clearEscapeScope();
            else this.attachEscapeScope();
        }
        if (hidden) return;
        const left = input?.left ?? (this.anchorLeft ??= caret.left);
        this.host.dataset.placement = this.placement!;
        this.host.style.width = `${width}px`;
        this.host.style.left = `${Math.max(minLeft, Math.min(left, minLeft + availableWidth - width))}px`;
        this.host.style.top = `${placeAbove ? edges.above : edges.below}px`;
        this.host.style.transform = placeAbove ? 'translateY(-100%)' : 'none';
        this.root.style.maxHeight = `${room}px`;
        this.root.dataset.compact = room < 300 ? '1' : '0';
        const preview = this.root.querySelector<HTMLElement>('.formula-preview[data-state="ready"]');
        if (preview) this.syncFormulaFit(preview, room);
        if (view.suggestions.length && this.root.scrollHeight > this.root.clientHeight) {
            this.updateSelectedIndex(view.selectedIndex, true);
        }
    }

    private syncFormulaFit(preview: HTMLElement, room: number): void {
        const image = preview.querySelector<SVGSVGElement>(':scope > svg');
        if (image) trimDelimiterWhitespace(image);
        const header = this.root.querySelector<HTMLElement>('.formula-preview-header')!;
        let button = header.querySelector<HTMLButtonElement>('.formula-fit');
        const overflow = preview.scrollWidth > preview.clientWidth + 1 || preview.scrollHeight > preview.clientHeight + 1;
        if (!overflow && !(this.fitted && button)) {
            button?.remove();
            preview.tabIndex = -1;
            return;
        }
        if (!button) {
            button = document.createElement('button');
            button.type = 'button';
            button.className = 'formula-fit';
            button.dataset.action = 'fit-formula-preview';
            button.addEventListener('pointerdown', event => event.preventDefault());
            button.addEventListener('click', () => {
                this.fitted = !this.fitted;
                preview.dataset.fit = '0';
                preview.scrollLeft = preview.scrollTop = 0;
                this.surfaceSession.position();
            });
            header.append(button);
        }
        const label = t(this.fitted ? 'formulaActualSize' : 'formulaFit');
        if (button.textContent !== label) button.textContent = label;
        preview.dataset.fit = this.fitted ? '1' : '0';
        preview.tabIndex = this.fitted ? -1 : 0;
        if (this.fitted) {
            const actions = this.root.querySelector<HTMLElement>('.formula-export-actions');
            const padding = getComputedStyle(preview);
            const limit = Math.min(parseFloat(padding.maxHeight) || room, room - header.offsetHeight - (actions?.offsetHeight ?? 0) - 2);
            const remaining = limit - (parseFloat(padding.paddingTop) || 0) - (parseFloat(padding.paddingBottom) || 0);
            preview.style.setProperty('--_formula-fit-height', `${Math.max(32, Math.floor(remaining))}px`);
        }
    }

    private attachEscapeScope(): void {
        this.surfaceSession.syncEscapeScope({
            root: this.host,
            keydownTarget: this.getComposerEscapeTarget(),
            onEscape: () => this.dismiss('escape'),
            maintainFocus: false,
        });
    }

    private dismiss(reason: FormulaComposerAssistantDismissReason): void {
        if (!this.openState) return;
        this.params.onDismiss?.(reason);
        this.close();
    }

    private getComposerEscapeTarget(): EventTarget {
        return this.params.getDismissRoots?.().find(
            (root): root is HTMLElement => root instanceof HTMLElement,
        ) ?? this.host;
    }

    private createPositioner(): SurfacePositioner {
        const onViewportChange = () => {
            if (!this.openState || !this.view) return;
            const anchor = this.params.getAnchorRect?.();
            if (anchor) this.view = { ...this.view, anchorRect: anchor };
            this.surfaceSession.position();
        };
        const input = this.params.getDismissRoots?.()[0];
        const observer = input && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onViewportChange) : null;
        if (input) observer?.observe(input);
        window.addEventListener('resize', onViewportChange);
        window.addEventListener('scroll', onViewportChange, { capture: true });
        window.visualViewport?.addEventListener('resize', onViewportChange);
        window.visualViewport?.addEventListener('scroll', onViewportChange);
        return {
            update: () => {
                if (this.view) this.position(this.view);
            },
            destroy: () => {
                observer?.disconnect();
                window.removeEventListener('resize', onViewportChange);
                window.removeEventListener('scroll', onViewportChange, { capture: true } as any);
                window.visualViewport?.removeEventListener('resize', onViewportChange);
                window.visualViewport?.removeEventListener('scroll', onViewportChange);
            },
        };
    }
}

export type FormulaAssistantViewActions = {
    onSelect: (index: number) => void;
    onHover?: (index: number) => void;
    onExport?: (action: FormulaAssetAction, asset: FormulaSvgAsset) => Promise<void>;
    assetActions?: FormulaAssetActionSettings;
    exportPending?: boolean;
};

function getFormulaPreviewErrorMessage(reason: Extract<FormulaPreviewState, { status: 'error' }>['reason']): string {
    switch (reason) {
        case 'renderer-unavailable': return t('chatgptFormulaPreviewRendererUnavailable');
        case 'invalid-result': return t('chatgptFormulaPreviewInvalidResult');
        case 'too-long': return t('chatgptFormulaPreviewTooLong');
        default: return t('chatgptFormulaPreviewError');
    }
}

function suggestionDetail(item: LatexSnippetItem): string {
    if (item.detail === 'Insert fraction') return t('formulaFraction');
    if (item.id.split(':')[0] !== item.detail && item.detail !== item.category) return item.detail;
    // Show the argument pattern instead of a package name. Two variants of a
    // command can differ only by an optional argument.
    const suffix = item.insertText.startsWith(item.label) ? item.insertText.slice(item.label.length) : '';
    return suffix.replace(/\$\{\d+(?::[^}]*)?\}|\$[1-9]\d*/g, '□').replace(/\$0/g, '');
}

function appendSuggestions(root: HTMLElement, view: FormulaComposerAssistantView, params: FormulaAssistantViewActions): void {
    if (!view.suggestions.length) return;
    const suggestions = document.createElement('div');
    suggestions.className = 'formula-suggestions';
    const list = renderComposerSuggestionList({
        root: suggestions,
        items: view.suggestions.map(item => ({ title: item.label, content: suggestionDetail(item) })),
        selectedIndex: view.selectedIndex,
        role: 'formula-suggestion',
        rowClassName: 'aimd-material-choice',
        onHover: index => params.onHover?.(index),
        onSelect: params.onSelect,
    });
    list.setAttribute('aria-label', t('formulaCommandSuggestions'));
    suggestions.insertAdjacentHTML('beforeend', previewCreditHtml);
    root.appendChild(suggestions);
}

function appendActions(root: HTMLElement, asset: FormulaSvgAsset, params: FormulaAssistantViewActions): void {
    if (!params.onExport) return;
    const items = createFormulaAssetActionItems(action => void params.onExport?.(action, asset), params.assetActions);
    if (!items.length) return;
    const actions = document.createElement('div');
    actions.className = 'formula-export-actions aimd-material-chrome';
    for (const operation of ['copy', 'save']) {
        const group = document.createElement('div');
        group.className = 'formula-export-group';
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', t(operation === 'copy' ? 'formulaCopyGroup' : 'btnSave'));
        for (const item of items.filter(item => item.id.startsWith(operation))) {
            const button = createFormulaAssetActionButton(item);
            button.disabled = Boolean(params.exportPending);
            group.append(button);
        }
        if (group.childElementCount) actions.append(group);
    }
    root.appendChild(actions);
}

/** Same view for the live caret popover and isolated Settings sample. */
export function renderFormulaAssistantView(root: HTMLElement, view: FormulaComposerAssistantView, params: FormulaAssistantViewActions): void {
    const focused = (root.getRootNode() as ShadowRoot).activeElement;
    const action = focused instanceof HTMLElement && root.contains(focused) ? focused.dataset.action : null;
    root.replaceChildren();
    root.classList.add('aimd-material-surface');
    root.dataset.hasPreview = view.preview ? '1' : '0';
    root.setAttribute('aria-label', t(view.preview ? 'chatgptFormulaPreviewTitle' : 'formulaCommandSuggestions'));

    if (view.preview) {
        const header = document.createElement('header');
        header.className = 'formula-preview-header';
        const title = document.createElement('span');
        title.textContent = t('chatgptFormulaPreviewTitle');
        const kind = document.createElement('span');
        kind.className = 'formula-preview-kind';
        kind.textContent = t(view.mathKind === 'display' ? 'chatgptFormulaDisplayKind' : 'chatgptFormulaInlineKind');
        header.append(title, kind);

        const preview = document.createElement('div');
        preview.className = 'formula-preview';
        preview.dataset.role = 'formula-preview';
        const state = view.preview;
        const image = state.status === 'ready' ? createPreviewSvg(state.asset) : null;
        root.append(header, preview);
        if (state.status === 'ready' && image) {
            preview.dataset.state = 'ready';
            preview.appendChild(image);
            appendActions(root, state.asset, params);
        } else {
            const incomplete = state.status === 'error' && !state.reason && !state.onRetry && view.formulaClosed === false;
            const status = document.createElement('span');
            status.className = 'formula-preview-status';
            status.dataset.role = 'formula-preview-status';
            status.dataset.state = incomplete ? 'editing' : state.status === 'loading' ? 'loading' : 'error';
            status.setAttribute('role', 'status');
            status.setAttribute('aria-live', 'polite');
            status.textContent = state.status === 'loading' ? t('chatgptFormulaPreviewLoading')
                : incomplete ? t('formulaPreviewEditing')
                : getFormulaPreviewErrorMessage(state.status === 'error' ? state.reason : 'invalid-result');
            preview.appendChild(status);
            if (state.status === 'error' && state.onRetry) {
                const retry = document.createElement('button');
                retry.type = 'button';
                retry.className = 'formula-preview-retry aimd-material-button';
                retry.dataset.action = 'retry-formula-preview';
                retry.textContent = t('retryAction');
                retry.addEventListener('pointerdown', event => event.preventDefault());
                retry.addEventListener('click', state.onRetry);
                preview.appendChild(retry);
            }
        }
    }
    appendSuggestions(root, view, params);
    if (action) root.querySelector<HTMLButtonElement>(`button[data-action="${action}"]`)?.focus({preventScroll: true});
}
export function getFormulaAssistantViewCss():string{return CSS;}
export function getFormulaAssistantMaxWidth():string{return RESPONSIVE_PROFILE.maxWidthCss!;}
