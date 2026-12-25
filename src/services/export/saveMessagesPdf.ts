import type { PdfPrintPlan } from '../../drivers/content/export/printPdf';
import type { ConversationMetadata, TranslateFn } from './saveMessagesTypes';
import type { ExportDocumentV1 } from './imageExportContracts';
import { messageExportBasename } from './messageExportFilename';
import { projectRichContentMarkdown } from '../content/richContentProjection';
import { isLocalRichImage } from '../renderer/renderMarkdown';
import {
    buildScopedMarkdownCss,
    decorateCodeBlocksForExport,
    escapeExportHtml,
    renderExportMessageSection,
    renderMarkdownForPdfExport,
    tokenCssAsScope,
} from './saveMessagesDocument';

export type PdfDraftLayout = {
    theme: 'formal' | 'clean' | 'notes';
    paperSize: 'a4' | 'letter';
    marginMm: number;
};

const CONTAINER_ID = 'aimd-pdf-export-container';

const printFont = "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

function pdfStyles(layout?: PdfDraftLayout): string {
    const tokens = tokenCssAsScope('light', `#${CONTAINER_ID}`);
    const scopedMarkdownCss = buildScopedMarkdownCss(`#${CONTAINER_ID}`);
    const baseCss = `
${tokens}

@media print {
  html, body {
    background: #ffffff !important;
    color: #000000 !important;
    color-scheme: light !important;
  }
  body > *:not(#${CONTAINER_ID}) { display: none !important; }
  #${CONTAINER_ID} {
    display: block !important;
    position: static !important;
    max-width: none !important;
    padding: 0 !important;
    font-family: ${printFont} !important;
  }
  #${CONTAINER_ID}, #${CONTAINER_ID} * {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
}

${layout ? '' : '@page { margin: 2cm; background: #ffffff; }'}

#${CONTAINER_ID} {
  display: block;
  box-sizing: border-box;
  max-width: 800px;
  margin: 0 auto;
  padding: 20px;
  background: var(--aimd-bg-primary);
  color: var(--aimd-text-primary);
  color-scheme: light;
}

/* Base markdown styles (legacy parity; scoped to print container) */
${scopedMarkdownCss}

/* A restrained report layout; physical text sizes stay stable across print hosts. */
#${CONTAINER_ID} {
  --_pdf-space-xs: 0.3em;
  --_pdf-space-sm: 0.65em;
  --_pdf-space-md: 1em;
  --_pdf-space-lg: 1.5em;
  --_pdf-space-xl: 2em;
  font-family: var(--aimd-font-family-sans);
  font-size: 10.5pt;
  line-height: 1.65;
}
#${CONTAINER_ID} .pdf-title-page {
  padding: 0 0 var(--_pdf-space-xl);
  margin: 0 0 var(--_pdf-space-xl);
  border-bottom: 2px solid var(--aimd-text-primary);
  break-inside: avoid;
}
#${CONTAINER_ID} .pdf-document-label {
  font-size: 8pt;
  font-weight: 600;
  letter-spacing: 0.12em;
  color: var(--aimd-text-secondary);
  margin-bottom: var(--_pdf-space-md);
}
#${CONTAINER_ID} .pdf-title-page h1 {
  font-family: var(--aimd-font-family-serif);
  font-size: 26pt;
  font-weight: 500;
  line-height: 1.22;
  letter-spacing: -0.02em;
  margin: 0 0 var(--_pdf-space-sm);
  overflow-wrap: anywhere;
}
#${CONTAINER_ID} .metadata {
  display: flex;
  flex-wrap: wrap;
  gap: var(--_pdf-space-sm) var(--_pdf-space-lg);
  font-size: 8pt;
  color: var(--aimd-text-secondary);
  font-variant-numeric: tabular-nums;
}
.message-section { break-before: auto; page-break-before: auto; margin-top: var(--_pdf-space-xl); }
.message-section:first-of-type { margin-top: 0; }
#${CONTAINER_ID} .message-header {
  font-size: 9pt;
  font-weight: 600;
  margin: 0 0 var(--_pdf-space-lg);
  padding-bottom: var(--_pdf-space-sm);
  border-bottom: 1px solid var(--aimd-border-default);
  color: var(--aimd-text-secondary);
}
#${CONTAINER_ID} .user-prompt {
  background: transparent;
  border-left: 2px solid var(--aimd-border-default);
  padding: 0 0 0 var(--_pdf-space-md);
  margin-bottom: var(--_pdf-space-xl);
  font-size: 9.5pt;
  color: var(--aimd-text-secondary);
}
#${CONTAINER_ID} .user-prompt > div:last-child { white-space: pre-wrap; }
#${CONTAINER_ID} .user-prompt-label,
#${CONTAINER_ID} .assistant-response-label {
  font-family: var(--aimd-font-family-sans);
  font-size: 8pt;
  font-weight: 600;
  color: var(--aimd-text-secondary);
  margin-bottom: var(--_pdf-space-sm);
}
#${CONTAINER_ID} .assistant-response { padding: 0; }
#${CONTAINER_ID} .reader-markdown { font-size: inherit; line-height: 1.7; }
#${CONTAINER_ID} p { margin: 0 0 var(--_pdf-space-md); line-height: 1.7; }
#${CONTAINER_ID} p:last-child { margin-bottom: 0; }
#${CONTAINER_ID} ul, #${CONTAINER_ID} ol { margin: 0 0 var(--_pdf-space-md); padding-left: var(--_pdf-space-lg); }
#${CONTAINER_ID} li { margin-bottom: var(--_pdf-space-xs); }
#${CONTAINER_ID} .reader-markdown :where(h1, h2, h3, h4) { margin: var(--_pdf-space-lg) 0 var(--_pdf-space-sm); line-height: 1.3; letter-spacing: 0; }
#${CONTAINER_ID} .reader-markdown :where(h1) { font-size: 19pt; border: 0; padding: 0; }
#${CONTAINER_ID} .reader-markdown :where(h2) { font-size: 14pt; padding-bottom: var(--_pdf-space-xs); border-bottom: 1px solid var(--aimd-border-subtle); }
#${CONTAINER_ID} .reader-markdown :where(h3) { font-size: 11.5pt; }
#${CONTAINER_ID} .reader-markdown > :first-child { margin-top: 0; }
#${CONTAINER_ID} pre { margin: var(--_pdf-space-md) 0; }
#${CONTAINER_ID} .reader-markdown .reader-code-block { border-radius: var(--aimd-radius-sm); box-shadow: none; background: var(--aimd-bg-secondary); }
#${CONTAINER_ID} .reader-markdown .reader-code-block__header { min-height: 0; padding: var(--_pdf-space-sm) var(--_pdf-space-md); font-size: 7.5pt; }
#${CONTAINER_ID} .reader-markdown .reader-code-block__header:empty { display: none; }
#${CONTAINER_ID} .reader-markdown :where(pre code) { font-size: 8.5pt; line-height: 1.55; }
#${CONTAINER_ID} .reader-markdown :where(th, td) { padding: var(--_pdf-space-sm) var(--_pdf-space-sm); border-inline: 0; font-size: 9pt; }
#${CONTAINER_ID} .reader-markdown :where(blockquote) { margin: var(--_pdf-space-md) 0; padding: var(--_pdf-space-xs) 0 var(--_pdf-space-xs) var(--_pdf-space-md); border-left: 2px solid var(--aimd-border-default); border-radius: 0; background: transparent; }
#${CONTAINER_ID} .reader-markdown :where(img) { max-height: 210mm; object-fit: contain; border-radius: var(--aimd-radius-sm); }

#${CONTAINER_ID} .reader-markdown :where(pre),
#${CONTAINER_ID} .reader-markdown .reader-code-block,
#${CONTAINER_ID} .reader-markdown .reader-code-block__scroll {
  overflow: visible;
  break-inside: auto;
}
#${CONTAINER_ID} .reader-markdown :where(pre code) {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
#${CONTAINER_ID} .reader-markdown :where(table) {
  display: table;
  table-layout: fixed;
  overflow: visible;
}
#${CONTAINER_ID} .user-prompt,
#${CONTAINER_ID} .reader-markdown :where(th, td, a) {
  overflow-wrap: anywhere;
}
#${CONTAINER_ID} .reader-markdown :where(thead) { display: table-header-group; }
#${CONTAINER_ID} :where(tr, .reader-code-block__header, img) { break-inside: avoid; }
#${CONTAINER_ID} :where(h1, h2, h3, h4, h5, h6, .message-header, .reader-code-block__header) { break-after: avoid; }
#${CONTAINER_ID} :where(p, li) { orphans: 3; widows: 3; }
#${CONTAINER_ID} .reader-markdown .katex-display {
  overflow: visible;
  break-inside: avoid;
  page-break-inside: avoid;
}
`;

    return baseCss + (layout ? draftPaperCss(layout) : '');
}

function paperDimensions(paperSize: PdfDraftLayout['paperSize']) {
    return paperSize === 'letter' ? { name: 'Letter', width: 215.9, height: 279.4 }
        : { name: 'A4', width: 210, height: 297 };
}

function draftMargin(value: number): number {
    return Number.isFinite(value) ? Math.min(36, Math.max(8, Math.round(value))) : 20;
}

function draftPaperCss(layout: PdfDraftLayout): string {
    const { name, width, height } = paperDimensions(layout.paperSize);
    const margin = draftMargin(layout.marginMm);
    const scope = `#${CONTAINER_ID}`;
    const theme = layout.theme === 'clean'
        ? `${scope} .pdf-title-page { border-bottom-width: 1px; margin-bottom: var(--_pdf-space-lg); padding-bottom: var(--_pdf-space-lg); }
${scope} .pdf-title-page h1 { font-family: var(--aimd-font-family-sans); font-weight: 600; }`
        : layout.theme === 'notes'
            ? `${scope} { font-size: 11.5pt; }
${scope} .pdf-title-page { border-bottom-color: var(--aimd-border-default); }
${scope} .reader-markdown :where(h2) { font-size: 15pt; }`
            : '';
    return `
@page { size: ${name}; margin: ${margin}mm; }
@media screen {
  ${scope} { width: ${width}mm; max-width: none; min-height: ${height}mm; padding: ${margin}mm; font-family: ${printFont}; }
}
@media print {
  html, body { margin: 0; padding: 0; }
}
${scope} .reader-markdown :where(img) { max-width: 100%; max-height: min(210mm, ${height - 2 * margin}mm); object-fit: contain; }
${theme}
`;
}

function pdfHeader(titleHtml: string, metadata: ConversationMetadata, t: TranslateFn, count?: number): string {
    return `
<header class="pdf-title-page">
  <div class="pdf-document-label">AI-MarkDone / ${escapeExportHtml(t('pdfDocumentLabel'))}</div>
  <h1>${titleHtml}</h1>
  <div class="metadata">
    <span>${t('pdfExportedFrom', escapeExportHtml(metadata.platform))}</span>
    <span>${new Date(metadata.exportedAt).toLocaleString()}</span>
    ${count === undefined ? '' : `<span>${t('pdfMessagesCount', `${count}`)}</span>`}
  </div>
</header>
`;
}

export function buildPdfPrintPlanFromDocument(
    document: ExportDocumentV1,
    metadata: ConversationMetadata,
    t: TranslateFn,
): PdfPrintPlan {
    let html = `<style>${pdfStyles()}</style>${pdfHeader(escapeExportHtml(document.title), metadata, t, document.sections.length)}`;

    for (const section of document.sections) {
        html += renderExportMessageSection(section, document.labels, 'pdf');
    }

    return {
        containerId: CONTAINER_ID, html, imageUnavailableLabel: t('pdfImageUnavailable'),
        documentTitle: messageExportBasename(document.title, document.sections),
    };
}

const addedImageRef = /^assets\/added-\d+\.(?:png|jpe?g|webp|gif)$/;
const localRasterDataUrl = /^data:image\/(?:png|jpeg|webp|gif);base64,[\da-z+/]+={0,2}$/i;
const maxRasterDataUrlLength = Math.ceil(8 * 1024 * 1024 / 3) * 4 + 32;

function escapeMarkdownText(value: string): string {
    return value.replace(/[\r\n]+/g, ' ').replace(/[\\`#*_[\]{}<>!$]/g, '\\$&');
}

export function createPdfMarkdownDraft(
    document: ExportDocumentV1,
    metadata: ConversationMetadata,
    t: TranslateFn,
): {
    markdown: string;
    render(markdown: string, layout: PdfDraftLayout, images?: ReadonlyMap<string, string>): PdfPrintPlan;
} {
    const defaultName = messageExportBasename(document.title, document.sections);
    const assets = new Map<string, string>();
    const sections = document.sections.map(section => {
        const prompt = section.userText.replace(/\r\n?/g, '\n').split('\n').map(line => `> ${line}`).join('\n');
        let source = section.assistantMarkdown;
        if (source.includes('aimd-rich:')) {
            const blocks = section.richBlocks ?? [];
            const replacements = blocks.flatMap(block => {
                const image = section.richImages?.find(asset => asset.blockId === block.id && isLocalRichImage(asset.url, asset.mimeType));
                if (!image) return [];
                const reference = `assets/figure-${assets.size + 1}`;
                assets.set(reference, image.url);
                return [{ id: block.id, markdown: `![${escapeMarkdownText(block.label)}](${reference})` }];
            });
            const projection = projectRichContentMarkdown(source, blocks, { replacements });
            if (projection.status === 'ready' && projection.kind === 'rich-content') source = projection.markdown;
        }
        return `## ${escapeMarkdownText(section.heading)}

### ${escapeMarkdownText(document.labels.user)}

${prompt}

### ${escapeMarkdownText(document.labels.assistant)}

${source}`;
    });
    let previousLayout = '';
    let css = '';
    return {
        markdown: [`# ${escapeMarkdownText(document.title)}`, ...sections].join('\n\n'),
        render(markdown, layout, images) {
            const template = window.document.createElement('template');
            template.innerHTML = decorateCodeBlocksForExport(renderMarkdownForPdfExport(markdown));
            const imageLabel = t('pdfImageUnavailable');
            for (const image of template.content.querySelectorAll('img')) {
                const reference = image.getAttribute('src') ?? '';
                const captured = assets.get(reference);
                const added = addedImageRef.test(reference) ? images?.get(reference) : undefined;
                if (captured) image.setAttribute('src', captured);
                else if (added && added.length <= maxRasterDataUrlLength && localRasterDataUrl.test(added)) image.setAttribute('src', added);
                else if (reference.startsWith('assets/figure-') || addedImageRef.test(reference)) {
                    const placeholder = window.document.createElement('span');
                    placeholder.className = 'pdf-image-unavailable';
                    placeholder.textContent = image.alt ? `${imageLabel}: ${image.alt}` : imageLabel;
                    image.replaceWith(placeholder);
                }
            }
            const heading = template.content.firstElementChild;
            let title = document.title;
            let titleHtml = escapeExportHtml(title);
            if (heading?.tagName === 'H1') {
                title = heading.textContent?.trim() || document.title;
                titleHtml = heading.innerHTML;
                heading.remove();
            }
            const normalized: PdfDraftLayout = { ...layout, marginMm: draftMargin(layout.marginMm) };
            const key = `${normalized.paperSize}|${normalized.theme}|${normalized.marginMm}`;
            if (previousLayout !== key) {
                css = pdfStyles(normalized);
                previousLayout = key;
            }
            return {
                containerId: CONTAINER_ID,
                html: `<style>${css}</style>${pdfHeader(titleHtml, metadata, t)}<div class="reader-markdown">${template.innerHTML}</div>`,
                imageUnavailableLabel: imageLabel,
                documentTitle: title === document.title ? defaultName : title,
                contentWidthMm: paperDimensions(normalized.paperSize).width - 2 * normalized.marginMm,
            };
        },
    };
}
