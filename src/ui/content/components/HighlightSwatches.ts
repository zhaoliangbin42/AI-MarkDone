import { t } from './i18n';

import { HIGHLIGHT_COLORS, type HighlightColor } from '../../../contracts/highlights';
export { HIGHLIGHT_COLORS, type HighlightColor } from '../../../contracts/highlights';

export function createHighlightSwatches(params: {
    document?: Document;
    selected?: HighlightColor;
    onSelect: (color: HighlightColor) => void;
}): HTMLElement {
    const doc = params.document ?? document;
    const group = doc.createElement('span');
    group.className = 'aimd-highlight-swatches';
    for (const color of HIGHLIGHT_COLORS) {
        const button = doc.createElement('button');
        button.type = 'button';
        button.className = 'aimd-highlight-swatch';
        button.dataset.color = color;
        button.dataset.action = 'highlight-selection';
        button.setAttribute('aria-label', color === 'blue' ? t('highlightColorBlue') : color === 'yellow' ? t('highlightColorYellow') : t('highlightColorRed'));
        button.setAttribute('aria-pressed', String(params.selected === color));
        button.addEventListener('pointerdown', (event) => event.preventDefault());
        button.addEventListener('click', () => params.onSelect(color));
        group.append(button);
    }
    return group;
}

export function getHighlightSwatchesCss(): string {
    return `
.aimd-highlight-swatches { display:inline-flex; align-items:center; gap:var(--aimd-space-1); }
.reader-comment-action .aimd-highlight-swatches { gap:calc(var(--aimd-space-1) / 2); }
.reader-comment-action :is(.reader-comment-action__button, .aimd-highlight-swatch) {
  width:calc(var(--aimd-size-control-compact) - var(--aimd-space-1) / 2);
  min-width:calc(var(--aimd-size-control-compact) - var(--aimd-space-1) / 2);
  height:calc(var(--aimd-size-control-compact) - var(--aimd-space-1) / 2);
}
.aimd-highlight-swatch { appearance:none; box-sizing:border-box; display:inline-flex; align-items:center; justify-content:center; padding:0; cursor:pointer; flex:none; width:var(--aimd-size-control-icon-panel); height:var(--aimd-size-control-icon-panel); border-radius:var(--aimd-radius-lg); border:1px solid transparent; background:transparent; transition:background var(--aimd-duration-fast) var(--aimd-ease-in-out); }
.aimd-highlight-swatch::before { content:''; box-sizing:border-box; width:var(--aimd-size-control-glyph-panel); height:var(--aimd-size-control-glyph-panel); border-radius:var(--aimd-radius-full); border:1px solid var(--aimd-border-subtle); }
.aimd-highlight-swatch[data-color="blue"]::before { background:var(--aimd-highlight-blue); }
.aimd-highlight-swatch[data-color="yellow"]::before { background:var(--aimd-highlight-yellow); }
.aimd-highlight-swatch[data-color="red"]::before { background:var(--aimd-highlight-red); }
.aimd-highlight-swatch:hover:not(:disabled) { background:var(--aimd-interactive-hover); }
.aimd-highlight-swatch:active:not(:disabled) { background:var(--aimd-button-icon-active); }
.aimd-highlight-swatch:focus-visible { outline:2px solid var(--aimd-focus-ring); outline-offset:2px; }
.aimd-highlight-swatch[aria-pressed="true"]::before { outline:2px solid var(--aimd-focus-ring); outline-offset:2px; }
.aimd-highlight-swatch:disabled { opacity:var(--aimd-opacity-disabled); cursor:not-allowed; }
@media (prefers-reduced-motion:reduce) { .aimd-highlight-swatch { transition:none; } }
`;
}
