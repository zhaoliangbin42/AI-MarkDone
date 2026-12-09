import { describe, expect, it } from 'vitest';
import { chatgptMarkdownParserAdapter } from '@/drivers/content/adapters/parser/chatgpt';
import { ChatGPTAdapter } from '@/drivers/content/adapters/sites/chatgpt';
import { RenderedContentCompiler } from '@/services/content/RenderedContentCompiler';
import { RenderedContentCompilerV2, createRenderedParserCapabilityV2 } from '@/services/content/RenderedContentCompilerV2';
import { renderMarkdownForPdfExport } from '@/services/export/saveMessagesDocument';
import { renderMarkdownForReader } from '@/services/renderer/renderMarkdown';

describe('ChatGPT table formula bar preservation', () => {
    it('keeps norm and absolute-value formulas in their cells through both compilers and renderers', async () => {
        const adapter = new ChatGPTAdapter();
        const capabilities = {
            normalizeDOM: adapter.normalizeDOM.bind(adapter),
            isNoiseNode: adapter.isNoiseNode.bind(adapter),
            cleanMarkdown: adapter.cleanMarkdown.bind(adapter),
            collectRichBlocks: adapter.collectRichBlocks.bind(adapter),
        };
        const assistant = document.createElement('div');
        assistant.innerHTML = String.raw`
            <table>
                <thead><tr><th>Formula</th><th>Notes</th></tr></thead>
                <tbody>
                    <tr><td><span class="katex" data-math-source="\left\|x\right\|">norm</span></td><td>Norm note</td></tr>
                    <tr><td><strong>Value <span class="katex" data-math-source="\left|x\right|\text{a|b}">absolute</span></strong></td><td>Absolute note</td></tr>
                    <tr><td><code>a|b</code></td><td>Plain | value</td></tr>
                </tbody>
            </table>
        `;
        const current = new RenderedContentCompiler({ parserAdapter: chatgptMarkdownParserAdapter, ...capabilities }).compile(assistant);
        const pooled = await new RenderedContentCompilerV2({ markdownParserAdapter: chatgptMarkdownParserAdapter, ...capabilities }).compile({
            identity: { turnId: 'turn', userMessageId: 'user', assistantMessageId: 'assistant' },
            userRootClone: document.createElement('div'),
            assistantRootClone: assistant.cloneNode(true) as HTMLElement,
            userSurfaceToken: 'user',
            assistantSurfaceToken: 'assistant',
            parser: createRenderedParserCapabilityV2(chatgptMarkdownParserAdapter),
            policy: { maxNodes: 5_000, maxInputCodeUnits: 40_000, maxOutputCodeUnits: 40_000, maxFormulaCodeUnits: 10_000, maxSliceMs: 8, maxWallTimeMs: 2_000 },
        });
        expect(current.kind).toBe('ready');
        expect(pooled.kind).toBe('ready');
        if (current.kind !== 'ready' || pooled.kind !== 'ready') return;
        expect(pooled.assistant.markdown).toBe(current.markdown);

        for (const html of [renderMarkdownForReader(current.markdown).html, renderMarkdownForPdfExport(current.markdown)]) {
            const rendered = document.createElement('div');
            rendered.innerHTML = html;
            const [norm, absolute, code] = Array.from(rendered.querySelectorAll('tbody tr'));
            expect(norm?.cells[1]?.textContent).toBe('Norm note');
            expect(absolute?.cells[1]?.textContent).toBe('Absolute note');
            expect(Array.from(norm?.querySelectorAll('math mo') ?? [], node => node.textContent)).toEqual(['∥', '∥']);
            expect(Array.from(absolute?.querySelectorAll('math mo') ?? [], node => node.textContent)).toEqual(['∣', '∣']);
            expect(Array.from(absolute?.querySelectorAll('math mtext') ?? [], node => node.textContent).join('')).toBe('a|b');
            expect(code?.querySelector('code')?.textContent).toBe('a|b');
            expect(code?.cells[1]?.textContent).toBe('Plain | value');
        }
    });
});
