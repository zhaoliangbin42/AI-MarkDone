import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chatgptMarkdownParserAdapter } from '@/drivers/content/adapters/parser/chatgpt';
import { normalizeChatGPTRichBlocks } from '@/drivers/content/chatgpt/chatgptRichContent';
import { printPdf } from '@/drivers/content/export/printPdf';
import { RenderAbortError } from '@/drivers/content/export/renderControl';
import { prepareRichOutput } from '@/services/export/prepareRichOutput';
import { exportTurnsPdf, preparePdfExportDraft, type PdfDraftLayout } from '@/services/export/saveMessagesFacade';
import type { ChatTurn, ConversationMetadata } from '@/services/export/saveMessagesTypes';
import { createMarkdownParser } from '@/services/markdown-parser/createMarkdownParser';

vi.mock('@/drivers/content/export/printPdf', () => ({ printPdf: vi.fn() }));
vi.mock('@/services/export/prepareRichOutput', () => ({ prepareRichOutput: vi.fn() }));

const turns: ChatTurn[] = [
    { user: 'Question one', assistant: 'Answer one', index: 0 },
    { user: 'Question two', assistant: 'Answer two', index: 1 },
];
const metadata: ConversationMetadata = {
    title: 'Original title',
    platform: 'ChatGPT',
    url: 'https://chatgpt.com/c/fixture',
    exportedAt: '2026-11-30T00:00:00.000Z',
    count: 2,
};
const t = (key: string) => key;
const defaultLayout: PdfDraftLayout = { theme: 'formal', paperSize: 'a4', marginMm: 20 };

describe('PDF export draft', () => {
    let release: ReturnType<typeof vi.fn>;
    let completePrint: (() => void) | undefined;

    beforeEach(() => {
        vi.resetAllMocks();
        release = vi.fn();
        completePrint = undefined;
        vi.mocked(prepareRichOutput).mockResolvedValue({
            turns, files: [], manifest: { schemaVersion: 1, blocks: [] }, release,
        });
        vi.mocked(printPdf).mockImplementation(async (_plan, options) => {
            completePrint = options?.onCleanup;
        });
    });

    it('starts from the same ordered document as direct printing', async () => {
        const draft = (await preparePdfExportDraft(turns, [1, 0, 1], metadata, { t }))!;
        expect(draft.markdown).toMatch(/^# Original title\n\n/);
        const preview = draft.render(draft.markdown, defaultLayout);
        expect(printPdf).not.toHaveBeenCalled();

        await expect(exportTurnsPdf(turns, [1, 0, 1], metadata, { t })).resolves.toMatchObject({ ok: true });
        const [directPlan, printOptions] = vi.mocked(printPdf).mock.calls[0]!;
        expect(printOptions).toMatchObject({ onCleanup: release });
        expect(directPlan.documentTitle).toBe('Original_title_1-2');
        expect(preview.documentTitle).toBe(directPlan.documentTitle);
        for (const html of [preview.html, directPlan.html]) {
            expect(html.match(/Answer one/g)).toHaveLength(1);
            expect(html.match(/Answer two/g)).toHaveLength(1);
            expect(html.indexOf('Answer one')).toBeLessThan(html.indexOf('Answer two'));
        }
        draft.dispose();
    });

    it('renders edited Markdown, equations, and one shared screen and print paper layout', async () => {
        const draft = (await preparePdfExportDraft(turns, [0], metadata, { t }))!;
        const plan = draft.render('# Edited title\n\nInline $x+y$.\n\n$$\nx^2\n$$', {
            theme: 'notes', paperSize: 'letter', marginMm: 40,
        });
        expect(plan.documentTitle).toBe('Edited title');
        expect(plan.html).toContain('<h1>Edited title</h1>');
        expect(plan.html).toContain('class="katex"');
        expect(plan.html).toContain('class="katex-display"');
        expect(plan.html).toContain('@page { size: Letter; margin: 36mm');
        expect(plan.html).toContain('width: 215.9mm; max-width: none; min-height: 279.4mm; padding: 36mm');
        expect(plan.html).toContain('font-size: 11.5pt');
        expect(plan.contentWidthMm).toBeCloseTo(143.9);
        expect(prepareRichOutput).toHaveBeenCalledTimes(1);
        draft.dispose();
    });

    it('keeps prepared figures and uploaded raster images behind readable draft references', async () => {
        const figureUrl = `blob:${window.location.origin}/figure`;
        vi.mocked(prepareRichOutput).mockResolvedValueOnce({
            turns: [{
                ...turns[0]!,
                assistant: '![Chart](aimd-rich:chart)\n\n```md\n![Example](aimd-rich:chart)\n```',
                richBlocks: [{
                    id: 'chart', kind: 'image', label: 'Chart', fallbackMarkdown: 'Chart fallback',
                    visualDigest: 'digest', source: { kind: 'loaded-image', url: 'https://example.test/chart.png' },
                }],
                richImages: [{ blockId: 'chart', mimeType: 'image/png', url: figureUrl }],
            }],
            files: [], manifest: { schemaVersion: 1, blocks: [] }, release,
        });
        const draft = (await preparePdfExportDraft(turns, [0], metadata, { t }))!;
        expect(draft.markdown).toContain('![Chart](assets/figure-1)');
        expect(draft.markdown).toContain('![Example](aimd-rich:chart)');
        const edited = [
            draft.markdown, '![New](assets/added-1.png)', '![Invalid](assets/added-2.svg)',
            '![Missing](assets/added-3.png)', '<img src="https://example.test/untrusted.png" onerror="alert(1)">',
        ].join('\n\n');
        const plan = draft.render(edited, { theme: 'formal', paperSize: 'a4', marginMm: 20 }, new Map([
            ['assets/added-1.png', 'data:image/png;base64,AAAA'],
            ['assets/added-2.svg', 'data:image/svg+xml;base64,AAAA'],
            ['assets/added-3.png', 'javascript:alert(1)'],
        ]));
        expect(plan.html).toContain(`src="${figureUrl}"`);
        expect(plan.html).toContain('src="data:image/png;base64,AAAA"');
        expect(plan.html).not.toContain('src="data:image/svg+xml');
        expect(plan.html).not.toContain('javascript:');
        expect(plan.html).not.toContain('onerror=');
        expect(plan.html).toContain('pdfImageUnavailable: Missing');
        draft.dispose();
    });

    it('keeps a captured flowchart as an editable picture reference and leaves source-only Mermaid as code', async () => {
        const rendered = document.createElement('div');
        rendered.innerHTML = `
          <svg xmlns="http://www.w3.org/2000/svg" id="mermaid-flow" viewBox="0 0 240 64">
            <title>Approval flow</title>
            <rect x="4" y="4" width="70" height="44" fill="#eee"/>
            <text x="16" y="31">Draft</text>
            <path d="M 74 26 H 152 L 144 20 M 152 26 L 144 32" stroke="#333" fill="none"/>
            <rect x="152" y="4" width="84" height="44" fill="#eee"/>
            <text x="164" y="31">Review</text>
          </svg>`;
        const [block] = normalizeChatGPTRichBlocks(rendered);
        expect(block).toMatchObject({ kind: 'svg', label: 'Approval flow', source: { kind: 'svg' } });
        const assistant = createMarkdownParser(chatgptMarkdownParserAdapter).parse(rendered).trim();
        const captured = { ...turns[0]!, assistant, richBlocks: [block!] };
        const sourceOnly = { ...turns[1]!, assistant: '```mermaid\nflowchart LR\n  X --> Y\n```' };
        const figureUrl = `blob:${window.location.origin}/approval-flow`;
        vi.mocked(prepareRichOutput).mockResolvedValueOnce({
            turns: [{ ...captured, richImages: [{ blockId: block!.id, mimeType: 'image/png', url: figureUrl }] }, sourceOnly],
            files: [], manifest: { schemaVersion: 1, blocks: [] }, release,
        });
        const draft = (await preparePdfExportDraft([captured, sourceOnly], [0, 1], metadata, { t }))!;
        try {
            expect(draft.markdown).toContain('![Approval flow](assets/figure-1)');
            expect(draft.markdown).toContain(sourceOnly.assistant);

            const edited = draft.markdown.replace('![Approval flow]', '![Review process]');
            const plan = draft.render(edited, { theme: 'formal', paperSize: 'a4', marginMm: 20 });
            const preview = new DOMParser().parseFromString(plan.html, 'text/html');
            const images = preview.querySelectorAll('img');
            expect(images).toHaveLength(1);
            expect(images[0]!.getAttribute('src')).toBe(figureUrl);
            expect(images[0]!.alt).toBe('Review process');
            expect(preview.querySelector('code.language-mermaid')?.textContent).toContain('X --> Y');

            const pendingPrint = draft.print(plan);
            completePrint?.();
            await pendingPrint;
            expect(printPdf).toHaveBeenCalledExactlyOnceWith(plan, expect.objectContaining({ onCleanup: expect.any(Function) }));
        } finally {
            draft.dispose();
        }
    });

    it('prints an edited document while keeping assets for future edits and reprints', async () => {
        const draft = (await preparePdfExportDraft(turns, [0], metadata, { t }))!;
        const firstPlan = draft.render('# Edited title', defaultLayout);
        const markedDone = vi.fn();
        const first = draft.print(firstPlan).then(markedDone);
        await Promise.resolve();
        expect(markedDone).not.toHaveBeenCalled();
        expect(printPdf).toHaveBeenCalledWith(firstPlan, expect.objectContaining({ onCleanup: expect.any(Function) }));
        await expect(draft.print(firstPlan)).rejects.toThrow('already open');
        completePrint?.();
        await first;
        expect(release).not.toHaveBeenCalled();

        const secondPlan = draft.render('# Another title', defaultLayout);
        const second = draft.print(secondPlan);
        expect(printPdf).toHaveBeenLastCalledWith(secondPlan, expect.any(Object));
        completePrint?.();
        await second;
        expect(prepareRichOutput).toHaveBeenCalledTimes(1);
        draft.dispose();
        draft.dispose();
        expect(release).toHaveBeenCalledTimes(1);
    });

    it('retains the print assets after draft disposal until native cleanup', async () => {
        const draft = (await preparePdfExportDraft(turns, [0], metadata, { t }))!;
        const plan = draft.render(draft.markdown, defaultLayout);
        const print = draft.print(plan);
        draft.dispose();
        expect(release).not.toHaveBeenCalled();
        await expect(draft.print(plan)).rejects.toBeInstanceOf(RenderAbortError);
        completePrint?.();
        await print;
        expect(release).toHaveBeenCalledTimes(1);
    });

    it('lets the user retry after a failed print without preparing another draft', async () => {
        const draft = (await preparePdfExportDraft(turns, [0], metadata, { t }))!;
        const plan = draft.render(draft.markdown, defaultLayout);
        vi.mocked(printPdf).mockRejectedValueOnce(new Error('Print failed'));
        await expect(draft.print(plan)).rejects.toThrow('Print failed');
        expect(release).not.toHaveBeenCalled();
        const retry = draft.print(plan);
        completePrint?.();
        await retry;
        draft.dispose();
        expect(release).toHaveBeenCalledTimes(1);
    });

    it('releases assets returned after preparation has been cancelled', async () => {
        const abort = new AbortController();
        vi.mocked(prepareRichOutput).mockImplementationOnce(async () => {
            abort.abort();
            return { turns, files: [], manifest: { schemaVersion: 1, blocks: [] }, release };
        });
        await expect(preparePdfExportDraft(turns, [0], metadata, { t, signal: abort.signal })).rejects.toBeInstanceOf(RenderAbortError);
        expect(release).toHaveBeenCalledTimes(1);
        expect(printPdf).not.toHaveBeenCalled();
    });
});
