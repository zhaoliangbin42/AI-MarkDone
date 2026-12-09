import { describe, expect, it, vi } from 'vitest';
import type { ChatTurn, ConversationMetadata } from '../../../../src/services/export/saveMessagesTypes';
import { buildVisualMessageDocument } from '../../../../src/services/export/messageExportDocument';
import { buildPdfPrintPlanFromDocument } from '../../../../src/services/export/saveMessagesPdf';
import * as markdownRenderer from '../../../../src/services/renderer/renderMarkdown';

function t(key: string, args?: any): string {
    if (args === undefined) return key;
    if (Array.isArray(args)) return `${key}:${args.join('|')}`;
    return `${key}:${String(args)}`;
}

describe('PDF print plan sanitization', () => {
    it('escapes metadata and user prompt before HTML interpolation, and sanitizes assistant HTML', () => {
        const turns: ChatTurn[] = [
            {
                user: '<script>promptXss()</script>',
                assistant: 'Hello <img src=x onerror="assistantXss()" />',
                index: 0,
            },
        ];
        const meta: ConversationMetadata = {
            url: 'https://chatgpt.com/c/1',
            exportedAt: new Date('2026-03-01T00:00:00.000Z').toISOString(),
            title: '<img src=x onerror="titleXss()" />',
            count: 1,
            platform: 'ChatGPT',
        };

        const document = buildVisualMessageDocument(turns, [0], meta.title, t)!;
        const { html } = buildPdfPrintPlanFromDocument(document, meta, t);

        expect(html).toContain('&lt;img');
        expect(html).toContain('&lt;script');
        expect(html).toContain('class="reader-markdown markdown-body"');
        // Title is escaped text and may contain the substring "onerror=" safely.
        // The assistant HTML must be sanitized so event handlers don't survive.
        expect(html).not.toContain('assistantXss()');
    });

    it('falls back to escaped raw markdown when renderer throws', () => {
        const turns: ChatTurn[] = [{ user: 'u1', assistant: 'raw **md** text', index: 0 }];
        const meta: ConversationMetadata = {
            url: 'https://chatgpt.com/c/1',
            exportedAt: new Date('2026-03-01T00:00:00.000Z').toISOString(),
            title: 'PDF Fallback',
            count: 1,
            platform: 'ChatGPT',
        };

        const document = buildVisualMessageDocument(turns, [0], meta.title, t)!;
        const render = vi.spyOn(markdownRenderer, 'renderMarkdownToSanitizedHtml').mockImplementationOnce(() => {
            throw new Error('render-fail');
        });
        try {
            const plan = buildPdfPrintPlanFromDocument(document, meta, t);
            expect(render).toHaveBeenCalledOnce();
            expect(plan.html).toContain('<pre class="markdown-fallback">raw **md** text</pre>');
        } finally {
            render.mockRestore();
        }
    });
});
