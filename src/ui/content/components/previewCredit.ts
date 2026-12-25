// The attribution sits outside interactive rows and never participates in keyboard navigation.
export const previewCreditHtml = '<span class="aimd-preview-credit-slot" aria-hidden="true"><small class="aimd-preview-credit">Powered by AI-MarkDone</small></span>';

export function getPreviewCreditCss(scope: string): string {
    return `
${scope} .aimd-preview-credit-slot {
    display: block; min-width: 0; container: aimd-credit-space / inline-size;
    pointer-events: none; user-select: none; text-align: end;
}
${scope} .aimd-preview-credit {
    display: block; white-space: nowrap; font: inherit; font-size: var(--aimd-font-size-xs);
    line-height: var(--aimd-leading-normal); color: var(--aimd-text-tertiary);
}
@container aimd-credit-space (max-width: 9rem) { ${scope} .aimd-preview-credit { display: none; } }
@media (max-width: 560px), (max-height: 560px) { ${scope} .aimd-preview-credit-slot { display: none; } }
`;
}
