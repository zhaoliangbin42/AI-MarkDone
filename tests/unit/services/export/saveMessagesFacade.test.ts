import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../../src/drivers/content/export/downloadFile', () => ({
    downloadText: vi.fn(),
}));
vi.mock('../../../../src/drivers/content/export/printPdf', () => ({
    printPdf: vi.fn(),
}));
vi.mock('../../../../src/services/export/messagePngRenderer', () => ({
    renderMessageDocumentPng: vi.fn(async (_document: any, _settings: any, execution: any) => {
        execution.onProgress?.({ phase: 'rasterizing', completed: 1, total: 3 });
        return [{
            metadata: {
                mimeType: 'image/png',
                widthPx: 800,
                heightPx: 1200,
                effectivePixelRatio: 1,
                partNumber: 1,
                partCount: 1,
            },
            blob: new Blob(['png'], { type: 'image/png' }),
        }];
    }),
}));
vi.mock('../../../../src/drivers/content/export/downloadBlob', () => ({
    downloadBlob: vi.fn(),
}));
vi.mock('../../../../src/drivers/content/export/zipBlobs', () => ({
    zipBlobs: vi.fn(async () => new Blob(['zip'], { type: 'application/zip' })),
}));

import { downloadText } from '../../../../src/drivers/content/export/downloadFile';
import { downloadBlob } from '../../../../src/drivers/content/export/downloadBlob';
import { zipBlobs } from '../../../../src/drivers/content/export/zipBlobs';
import { exportTurnsMarkdown, exportTurnsMarkdownZip, exportTurnsPdf, exportTurnsPng } from '../../../../src/services/export/saveMessagesFacade';
import { printPdf } from '../../../../src/drivers/content/export/printPdf';
import { renderMessageDocumentPng } from '../../../../src/services/export/messagePngRenderer';
import type { ChatTurn, ConversationMetadata } from '../../../../src/services/export/saveMessagesTypes';

function t(key: string, args?: any): string {
    if (args === undefined) return key;
    if (Array.isArray(args)) return `${key}:${args.join('|')}`;
    return `${key}:${String(args)}`;
}

describe('exportTurnsMarkdown', () => {
    const turns: ChatTurn[] = [
        { user: 'u1', assistant: 'MD', index: 0 },
    ];
    const metadata: ConversationMetadata = {
        url: 'https://chatgpt.com/c/1',
        exportedAt: new Date('2026-03-01T00:00:00.000Z').toISOString(),
        title: 'My Title',
        count: 1,
        platform: 'ChatGPT',
    };

    it('no-ops when selection is empty', async () => {
        (downloadText as any).mockClear?.();
        const res = await exportTurnsMarkdown(turns, [], metadata, { t });
        expect(res.ok).toBe(true);
        expect(res.noop).toBe(true);
        expect(downloadText).not.toHaveBeenCalled();
    });

    it('builds markdown and triggers download when selection is present', async () => {
        const res = await exportTurnsMarkdown([
            { user: 'Question $q$', assistant: 'Inline $x+y$', index: 0 },
        ], [0], metadata, {
            t,
            markdownFormulaFormat: 'latex-brackets',
        });
        expect(res.ok).toBe(true);
        expect(res.noop).toBe(false);
        expect(downloadText).toHaveBeenCalledTimes(1);

        const arg = (downloadText as any).mock.calls[0][0];
        expect(arg.filename.endsWith('.md')).toBe(true);
        expect(arg.content).toContain('Question \\(q\\)');
        expect(arg.content).toContain('Inline \\(x+y\\)');
    });

    it('uses the same content rules for Markdown, PDF, and PNG output', async () => {
        const sourceTurn: ChatTurn = {
            user: 'Question', index: 0,
            assistant: 'Read paper\n\n```ts\nconst answer = 42;\n```',
            assistantSource: 'Read [paper](https://example.com)\n\n```ts\nconst answer = 42;\n```',
        };
        const contentCleanup = { preserveLinks: true, includeCodeBlocks: false };
        vi.mocked(downloadText).mockClear();
        vi.mocked(printPdf).mockClear();
        vi.mocked(renderMessageDocumentPng).mockClear();
        await exportTurnsMarkdown([sourceTurn], [0], metadata, { t, contentCleanup });
        await exportTurnsPdf([sourceTurn], [0], metadata, { t, contentCleanup });
        await exportTurnsPng([sourceTurn], [0], metadata, { t, contentCleanup });

        const markdown = vi.mocked(downloadText).mock.calls[0]![0].content;
        const pdf = vi.mocked(printPdf).mock.calls[0]![0].html;
        expect(vi.mocked(printPdf).mock.calls[0]![0].imageUnavailableLabel).toBe('pdfImageUnavailable');
        const png = vi.mocked(renderMessageDocumentPng).mock.calls[0]![0].sections[0].assistantMarkdown;
        expect(markdown).toContain('[paper](https://example.com)');
        expect(pdf).toContain('https://example.com');
        expect(png).toContain('[paper](https://example.com)');
        for (const output of [markdown, pdf, png]) expect(output).not.toContain('const answer');
    });

    it('projects only selected turns and preserves source order and indices in every format', async () => {
        const readUncheckedSource = vi.fn(() => '[Unchecked](https://example.com/third)');
        const readUncheckedRichBlocks = vi.fn(() => []);
        const turns: ChatTurn[] = [
            { user: 'First', assistant: 'first', assistantSource: '[First link](https://example.com/first)', index: 10 },
            { user: 'Unchecked', assistant: 'unchecked', index: 20,
                get assistantSource() { return readUncheckedSource(); },
                get richBlocks() { return readUncheckedRichBlocks(); } },
            { user: 'Last', assistant: 'last', assistantSource: '[Last link](https://example.com/last)', index: 30 },
        ];
        const selection = [2, -1, 0, 0, 12, 1.5];
        const options = { t, contentCleanup: { preserveLinks: true, includeCodeBlocks: false } };
        vi.mocked(downloadText).mockClear();
        vi.mocked(printPdf).mockClear();
        vi.mocked(renderMessageDocumentPng).mockClear();
        vi.mocked(zipBlobs).mockClear();

        for (const exportTurns of [exportTurnsMarkdown, exportTurnsPdf, exportTurnsPng, exportTurnsMarkdownZip]) {
            expect(await exportTurns(turns, selection, metadata, options)).toEqual({ ok: true, noop: false });
        }

        const markdown = vi.mocked(downloadText).mock.calls[0]![0].content;
        const pdf = vi.mocked(printPdf).mock.calls[0]![0].html;
        expect(vi.mocked(downloadText).mock.calls[0]![0].filename).toBe('My_Title_11,31.md');
        expect(vi.mocked(printPdf).mock.calls[0]![0].documentTitle).toBe('My_Title_11,31');
        expect(vi.mocked(downloadBlob).mock.calls.slice(-2).map(([args]) => args.filename))
            .toEqual(['My_Title_11,31.png', 'My_Title_11,31-offline.zip']);
        const archive = vi.mocked(zipBlobs).mock.calls[0]![0].files;
        const conversation = archive.find(file => file.filename === 'conversation.md');
        const archivedMarkdown = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsText(conversation!.blob!);
        });
        for (const output of [markdown, pdf, archivedMarkdown]) {
            expect(output.indexOf('https://example.com/first')).toBeGreaterThanOrEqual(0);
            expect(output.indexOf('https://example.com/last')).toBeGreaterThan(output.indexOf('https://example.com/first'));
            expect(output).not.toContain('Unchecked');
        }
        expect(markdown).toContain('exportMessagePrefix:1');
        expect(markdown).toContain('exportMessagePrefix:2');
        expect(archivedMarkdown).toBe(markdown);
        expect(vi.mocked(renderMessageDocumentPng).mock.calls[0]![0].sections).toEqual([
            { sourceIndex: 10, heading: 'pdfMessagePrefix:1', userText: 'First', assistantMarkdown: turns[0]!.assistantSource },
            { sourceIndex: 30, heading: 'pdfMessagePrefix:2', userText: 'Last', assistantMarkdown: turns[2]!.assistantSource },
        ]);
        expect(readUncheckedSource).not.toHaveBeenCalled();
        expect(readUncheckedRichBlocks).not.toHaveBeenCalled();
    });

    it.each([true, false])('keeps an empty-source snapshot readable across formats (include code: %s)', async (includeCodeBlocks) => {
        const code = '    first()\n\n\n    ```\n    last()';
        const body = `Answer\n\n\`\`\`\`ts\n${code}\n\`\`\`\``;
        const turn = { user: 'Question', assistant: body, assistantSource: '', index: 0 };
        const contentCleanup = { preserveLinks: true, includeCodeBlocks };
        vi.mocked(downloadText).mockClear();
        vi.mocked(printPdf).mockClear();
        vi.mocked(renderMessageDocumentPng).mockClear();

        await exportTurnsMarkdown([turn], [0], metadata, { t, contentCleanup });
        await exportTurnsPdf([turn], [0], metadata, { t, contentCleanup });
        await exportTurnsPng([turn], [0], metadata, { t, contentCleanup });

        const markdown = vi.mocked(downloadText).mock.calls[0]![0].content;
        const pdf = document.createElement('div');
        pdf.innerHTML = vi.mocked(printPdf).mock.calls[0]![0].html;
        const png = vi.mocked(renderMessageDocumentPng).mock.calls[0]![0].sections[0].assistantMarkdown;
        expect(markdown).toContain('Answer');
        expect(pdf.querySelector('.assistant-response')?.textContent).toContain('Answer');
        expect(png).toBe(includeCodeBlocks ? body : 'Answer');
        if (includeCodeBlocks) {
            expect(markdown).toContain(body);
            expect(pdf.querySelector('pre code')?.textContent).toBe(`${code}\n`);
        } else {
            expect(markdown).not.toContain('first()');
            expect(pdf.querySelector('pre')).toBeNull();
        }
    });
});

describe('exportTurnsPng', () => {
    const turns: ChatTurn[] = [
        { user: 'u1', assistant: 'a1', index: 0 },
        { user: 'u2', assistant: 'a2', index: 1 },
    ];
    const metadata: ConversationMetadata = {
        url: 'https://chatgpt.com/c/1',
        exportedAt: new Date('2026-03-01T00:00:00.000Z').toISOString(),
        title: 'PNG Export',
        count: 2,
        platform: 'ChatGPT',
    };

    it('downloads a single PNG directly when one message is selected', async () => {
        vi.mocked(downloadBlob).mockClear();
        vi.mocked(zipBlobs).mockClear();

        const res = await exportTurnsPng(turns, [0], metadata, { t });

        expect(res.ok).toBe(true);
        expect(res.noop).toBe(false);
        expect(downloadBlob).toHaveBeenCalledTimes(1);
        expect(vi.mocked(downloadBlob).mock.calls[0][0].filename).toBe('PNG_Export_1.png');
        expect(zipBlobs).not.toHaveBeenCalled();
    });

    it('renders multiple selected messages once and downloads one long PNG', async () => {
        vi.mocked(downloadBlob).mockClear();
        vi.mocked(zipBlobs).mockClear();
        vi.mocked(renderMessageDocumentPng).mockClear();

        const res = await exportTurnsPng(turns, [0, 1], metadata, { t });

        expect(res.ok).toBe(true);
        expect(res.noop).toBe(false);
        expect(renderMessageDocumentPng).toHaveBeenCalledTimes(1);
        expect(vi.mocked(renderMessageDocumentPng).mock.calls[0][0].sections).toHaveLength(2);
        expect(zipBlobs).not.toHaveBeenCalled();
        expect(downloadBlob).toHaveBeenCalledTimes(1);
        expect(vi.mocked(downloadBlob).mock.calls[0][0].filename).toBe('PNG_Export_1-2.png');
    });

    it('packages only hard-limit multipart artifacts into a ZIP download', async () => {
        vi.mocked(downloadBlob).mockClear();
        vi.mocked(zipBlobs).mockClear();
        vi.mocked(renderMessageDocumentPng).mockResolvedValueOnce([1, 2].map((partNumber) => ({
            chunks: [new TextEncoder().encode(`part-${partNumber}`).buffer],
            metadata: {
                mimeType: 'image/png' as const,
                widthPx: 800,
                heightPx: 60_000,
                effectivePixelRatio: 1,
                partNumber,
                partCount: 2,
            },
            blob: new Blob([`part-${partNumber}`], { type: 'image/png' }),
        })));

        const res = await exportTurnsPng(turns, [0, 1], metadata, { t });

        expect(res.ok).toBe(true);
        expect(zipBlobs).toHaveBeenCalledWith({
            files: [
                expect.objectContaining({
                    filename: 'PNG_Export_1-2-part-001-of-2.png',
                    chunks: expect.any(Array),
                }),
                expect.objectContaining({
                    filename: 'PNG_Export_1-2-part-002-of-2.png',
                    chunks: expect.any(Array),
                }),
            ],
            signal: undefined,
        });
        expect(downloadBlob).toHaveBeenCalledWith(expect.objectContaining({ filename: 'PNG_Export_1-2-png.zip' }));
    });

    it('reports one render job followed by the final download', async () => {
        vi.mocked(downloadBlob).mockClear();
        vi.mocked(zipBlobs).mockClear();
        const progress: string[] = [];

        const res = await exportTurnsPng(turns, [0, 1], metadata, {
            t,
            onProgress: (event: any) => progress.push(`${event.phase}:${event.completed}/${event.total}`),
        });

        expect(res.ok).toBe(true);
        expect(progress).toEqual([
            'preparing:0/1',
            'rendering:0/1',
            'downloading:1/1',
            'done:1/1',
        ]);
    });

    it('preserves detailed renderer progress inside the single long-image export job', async () => {
        const progress: any[] = [];

        const res = await exportTurnsPng(turns, [0], metadata, {
            t,
            onProgress: (event: any) => progress.push(event),
        });

        expect(res.ok).toBe(true);
        expect(progress).toContainEqual({
            phase: 'rendering',
            completed: 0,
            total: 1,
            render: {
                phase: 'rasterizing',
                completed: 1,
                total: 3,
            },
        });
    });

    it('cancels PNG export before downloading when the abort signal fires', async () => {
        vi.mocked(downloadBlob).mockClear();
        const abort = new AbortController();
        vi.mocked(renderMessageDocumentPng).mockImplementationOnce(async (_document, _settings, execution) => {
            execution.onProgress?.({ phase: 'rasterizing', completed: 1, total: 2 });
            abort.abort();
            return [{
                metadata: {
                    mimeType: 'image/png',
                    widthPx: 800,
                    heightPx: 1200,
                    effectivePixelRatio: 1,
                    partNumber: 1,
                    partCount: 1,
                },
                blob: new Blob(['png'], { type: 'image/png' }),
            }];
        });

        const res = await exportTurnsPng(turns, [0], metadata, {
            t,
            signal: abort.signal,
        });

        expect(res).toEqual({
            ok: false,
            cancelled: true,
            error: { code: 'CANCELLED', message: 'pngExportCancelled' },
        });
        expect(downloadBlob).not.toHaveBeenCalled();
    });
});
