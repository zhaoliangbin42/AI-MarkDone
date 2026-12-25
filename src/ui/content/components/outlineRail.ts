import { getPreviewCreditCss, previewCreditHtml } from './previewCredit';
export type OutlineRailItem = { text: string; level: number; depth?: number; active: boolean; action?: string; id?: string; label?: string };

function escape(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Shared heading rows; each surface retains ownership of its own navigation. */
export function renderOutlineRailItems(items: readonly OutlineRailItem[]): string {
    const base = Math.min(...items.map(item => item.level));
    return items.map(item => {
        const depth = Math.max(0, Math.min(5, item.depth ?? item.level - base));
        return `<button class="aimd-outline-item reader-outline-rail__item" type="button" data-level="${item.level}" data-active="${item.active ? '1' : '0'}"${item.action ? ` data-action="${escape(item.action)}"` : ''}${item.id ? ` data-outline-id="${escape(item.id)}"` : ''} style="--depth:${depth};--marker-depth:${Math.min(2, depth)}" aria-label="${escape(item.label ?? item.text)}"${item.active ? ' aria-current="location"' : ''}><span class="aimd-outline-label reader-outline-rail__label">${escape(item.text)}</span></button>`;
    }).join('') + (items.length ? previewCreditHtml : '');
}

/** Shared compact marks and expanded hierarchy, scoped to each surface's rail. */
export function getOutlineRailItemsCss(root: string, state = ':is(:hover,:focus-within)'): string {
    const open = root + state;
    return `
${getPreviewCreditCss(root)}
${root}:not(${state}) .aimd-preview-credit-slot { display:none; }
${root} .aimd-outline-item {
  all:unset; box-sizing:border-box; position:relative; display:grid;
  grid-template-columns:minmax(0,1fr) var(--aimd-space-5); align-items:start;
  gap:0; min-width:0; width:100%; flex:none; height:var(--aimd-space-5);
  padding:0; color:var(--_outline-text,var(--aimd-text-secondary)); text-align:left; cursor:pointer;
  font:inherit; font-size:var(--aimd-text-sm); line-height:var(--aimd-leading-normal);
}
${root} .aimd-outline-item::before {
  content:''; grid-column:2; grid-row:1; justify-self:end; align-self:center;
  width:calc(var(--aimd-space-5) - var(--aimd-space-1) * var(--marker-depth));
  height:calc(var(--aimd-space-1) / 2); border-radius:var(--aimd-radius-full);
  background:var(--_outline-marker,var(--aimd-border-strong));
}
${root} .aimd-outline-item::after { content:none; }
${root} .aimd-outline-item[data-active='1'], ${root} .aimd-outline-item:hover { color:var(--_outline-accent,var(--aimd-text-accent)); background:transparent; }
${root} .aimd-outline-item[data-active='1'] { font-weight:var(--aimd-font-semibold); }
${root} .aimd-outline-item[data-active='1']::before { background:var(--_outline-accent,var(--aimd-text-accent)); }
${root} .aimd-outline-item:focus-visible { outline:2px solid var(--_outline-focus,var(--aimd-focus-ring)); outline-offset:-2px; border-radius:var(--aimd-radius-sm); }
${root} .aimd-outline-label { display:none; grid-column:1; grid-row:1; min-width:0; max-width:100%; margin-inline-start:calc(var(--aimd-space-3) * var(--depth)); white-space:normal; overflow:visible; overflow-wrap:anywhere; text-wrap:pretty; opacity:1; color:inherit; font-size:inherit; line-height:inherit; }
${open} .aimd-outline-item { grid-template-columns:minmax(0,1fr); gap:0; height:auto; min-height:calc(var(--aimd-space-5) * 1.5); padding:var(--aimd-space-1) 0; justify-items:stretch; }
${open} .aimd-outline-item::before { display:none; }
${open} .aimd-outline-label { display:block; max-width:100%; }
${open} .aimd-outline-item::after {
  content:''; position:absolute; display:block; pointer-events:none; inset-block:calc(var(--aimd-space-1) / -2);
  inset-inline-start:0; width:calc(var(--aimd-space-3) * var(--depth)); height:auto; border-radius:0; box-shadow:none; transform:none;
  background:repeating-linear-gradient(to right, var(--_outline-guide,var(--aimd-border-subtle)) 0, var(--_outline-guide,var(--aimd-border-subtle)) calc(var(--aimd-space-1) / 4), transparent calc(var(--aimd-space-1) / 4), transparent var(--aimd-space-3));
}
`;
}
