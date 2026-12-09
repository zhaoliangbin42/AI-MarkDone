import type { ExportDocumentV1 } from './imageExportContracts';
import { normalizeMarkdownLatexDelimiters } from '../../core/content/markdownLatexDelimiters';
import { getTokenCss } from '../../style/tokens';
import { renderMarkdownToSanitizedHtml, type MarkdownRenderOptions } from '../renderer/renderMarkdown';
import { getMarkdownThemeCss } from '../renderer/markdownTheme';

export function escapeExportHtml(text: string): string {
    return (text || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function sanitizeExportFilename(name: string): string {
    const base = (name || 'Conversation')
        .replace(/[<>:"/\\|?*]/g, '_')
        .replace(/\s+/g, '_')
        .trim()
        .substring(0, 100);
    return base || 'Conversation';
}

export function tokenCssAsScope(theme: 'light' | 'dark', scope: string): string {
    return getTokenCss(theme).replace(/:host/g, scope);
}

export function renderMarkdownForPdfExport(markdown: string, richContent?: MarkdownRenderOptions['richContent']): string {
    return renderMarkdownToSanitizedHtml(normalizeMarkdownLatexDelimiters(markdown), {
        softBreaks: true,
        highlightCode: Boolean(richContent),
        richContent,
    });
}

export function buildScopedMarkdownCss(containerSelector: string): string {
    const markdownSelector = `${containerSelector} .reader-markdown`;
    return `
${getMarkdownThemeCss(markdownSelector)}

${markdownSelector} {
  font-family: inherit;
}

${markdownSelector} :where(ul:not(.contains-task-list)) {
  list-style-type: disc;
  list-style-position: outside;
}
${markdownSelector} :where(ul:not(.contains-task-list) ul:not(.contains-task-list)) {
  list-style-type: circle;
}
${markdownSelector} :where(ul:not(.contains-task-list) ul:not(.contains-task-list) ul:not(.contains-task-list)) {
  list-style-type: square;
}
${markdownSelector} :where(ol) {
  list-style-type: decimal;
  list-style-position: outside;
}
${markdownSelector} :where(li:not(.task-list-item)) {
  display: list-item;
  list-style-type: inherit;
  list-style-position: inherit;
}

${markdownSelector} .reader-code-block {
  margin: 0 0 1em;
  border-radius: var(--aimd-radius-xl);
  border: 1px solid color-mix(in srgb, var(--aimd-border-default) 78%, transparent);
  background: color-mix(in srgb, var(--aimd-bg-secondary) 88%, var(--aimd-text-primary) 4%);
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--aimd-bg-primary) 60%, transparent);
  overflow: hidden;
}
${markdownSelector} .reader-code-block__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 34px;
  padding: 0 14px;
  border-bottom: 1px solid color-mix(in srgb, var(--aimd-border-default) 66%, transparent);
  color: var(--aimd-text-secondary);
  font-size: var(--aimd-text-xs);
  line-height: 1.2;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
${markdownSelector} .reader-code-block__scroll {
  overflow: auto;
}
${markdownSelector} .reader-code-block__scroll :where(pre) {
  margin: 0;
  border: 0;
  border-radius: 0;
  box-shadow: none;
}
${containerSelector} .markdown-fallback {
  background: var(--aimd-bg-secondary);
  padding: 16px;
  border-radius: var(--aimd-radius-md);
  color: var(--aimd-text-primary);
  font-family: var(--aimd-font-family-mono);
  font-size: var(--aimd-text-sm);
  white-space: pre-wrap;
}
`;
}

export function decorateCodeBlocksForExport(html: string): string {
    if (!html.trim() || typeof document === 'undefined') return html;

    const template = document.createElement('template');
    template.innerHTML = html;
    const codeBlocks = Array.from(template.content.querySelectorAll<HTMLElement>('pre'));
    for (const pre of codeBlocks) {
        if (pre.parentElement?.classList.contains('reader-code-block__scroll')) continue;
        const code = pre.querySelector<HTMLElement>('code');
        if (!code) continue;

        const wrapper = document.createElement('div');
        wrapper.className = 'reader-code-block';

        const header = document.createElement('div');
        header.className = 'reader-code-block__header';

        const language = pre.dataset.codeLanguage?.trim();
        if (language) {
            const languageEl = document.createElement('span');
            languageEl.className = 'reader-code-block__language';
            languageEl.textContent = language.toUpperCase();
            header.appendChild(languageEl);
        }

        const scroll = document.createElement('div');
        scroll.className = 'reader-code-block__scroll';
        pre.parentNode?.insertBefore(wrapper, pre);
        scroll.appendChild(pre);
        wrapper.append(header, scroll);
    }
    return template.innerHTML;
}

export function renderExportMessageSection(
    section: ExportDocumentV1['sections'][number],
    labels: ExportDocumentV1['labels'],
    format: 'pdf' | 'png',
): string {
    let renderedAssistant = '';
    try {
        const richContent = section.richBlocks?.length
            ? { blocks: section.richBlocks, assets: section.richImages }
            : undefined;
        const html = format === 'pdf'
            ? renderMarkdownForPdfExport(section.assistantMarkdown, richContent)
            : renderMarkdownToSanitizedHtml(section.assistantMarkdown, { softBreaks: true, richContent });
        renderedAssistant = decorateCodeBlocksForExport(html);
    } catch {
        renderedAssistant = `<pre class="markdown-fallback">${escapeExportHtml(section.assistantMarkdown)}</pre>`;
    }

    return `
<div class="message-section">
  <div class="message-header">${section.heading}</div>
  <div class="user-prompt">
    <div class="user-prompt-label">${labels.user}</div>
    <div>${escapeExportHtml(section.userText)}</div>
  </div>
  <div class="assistant-response">
    <div class="assistant-response-label">${labels.assistant}</div>
    <div class="reader-markdown markdown-body">${renderedAssistant}</div>
  </div>
</div>
`;
}
