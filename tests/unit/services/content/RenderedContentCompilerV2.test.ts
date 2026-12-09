import { describe, expect, it } from 'vitest';
import { chatgptMarkdownParserAdapter } from '@/drivers/content/adapters/parser/chatgpt';
import { normalizeChatGPTReaderMarkdown } from '@/core/content/chatgptMarkdownCleanup';
import { ChatGPTAdapter } from '@/drivers/content/adapters/sites/chatgpt';
import { RenderedContentCompiler } from '@/services/content/RenderedContentCompiler';
import { renderMarkdownForReader } from '@/services/renderer/renderMarkdown';
import { readFileSync } from 'node:fs';
import {
    createRenderedParserCapabilityV2,
    RenderedContentCompilerV2,
} from '@/services/content/RenderedContentCompilerV2';

function createCompiler() {
    return new RenderedContentCompilerV2({
        markdownParserAdapter: chatgptMarkdownParserAdapter,
        isNoiseNode: (node) => node instanceof HTMLElement && node.matches('button, [aria-hidden="true"]'),
    });
}

function request(userHtml: string, assistantHtml: string) {
    const user = document.createElement('div');
    const assistant = document.createElement('div');
    user.innerHTML = userHtml;
    assistant.innerHTML = assistantHtml;
    return {
        identity: { turnId: 'turn-1', userMessageId: 'user-1', assistantMessageId: 'assistant-1' },
        userRootClone: user,
        assistantRootClone: assistant,
        userSurfaceToken: 'surface-user',
        assistantSurfaceToken: 'surface-assistant',
        parser: createRenderedParserCapabilityV2(chatgptMarkdownParserAdapter),
        policy: {
            maxNodes: 50_000,
            maxInputCodeUnits: 4_000_000,
            maxOutputCodeUnits: 4_000_000,
            maxFormulaCodeUnits: 10_000,
            maxSliceMs: 8,
            maxWallTimeMs: 2_000,
        },
    } as const;
}

describe('RenderedContentCompilerV2', () => {
    it('compiles semantic structure and removes UI chrome', async () => {
        const result = await createCompiler().compile(request(
            '<p>Hello <strong>world</strong></p><button>copy</button>',
            '<h2>Answer</h2><ul><li>One</li><li>Two</li></ul>',
        ));

        expect(result.kind).toBe('ready');
        if (result.kind !== 'ready') return;
        expect(result.user.markdown).toContain('**world**');
        expect(result.user.markdown).not.toContain('copy');
        expect(result.assistant.markdown).toContain('- One');
        expect(result.manifest.nodeCount).toBeGreaterThan(0);
    });

    it('retains parsed source links alongside the legacy cleaned body', async () => {
        const compiler = new RenderedContentCompilerV2({
            markdownParserAdapter: chatgptMarkdownParserAdapter,
            cleanMarkdown: normalizeChatGPTReaderMarkdown,
        });
        const result = await compiler.compile(request('<p>Question</p>', '<p>Read <a href="https://example.com">paper</a>.</p>'));
        expect(result.kind).toBe('ready');
        if (result.kind !== 'ready') return;
        expect(result.assistant.markdown).toBe('Read paper.');
        expect(result.assistantSourceMarkdown).toContain('[paper](https://example.com)');
    });

    it('preserves ChatGPT task markers in shared source and Reader without importing form controls', async () => {
        const adapter = new ChatGPTAdapter();
        const capabilities = {
            normalizeDOM: (clone: HTMLElement) => adapter.normalizeDOM(clone),
            isNoiseNode: adapter.isNoiseNode.bind(adapter),
            cleanMarkdown: adapter.cleanMarkdown.bind(adapter),
        };
        const input = request('', [
            '<ul>',
            '<li> <!-- marker --> <input type="checkbox" checked> Completed<ul><li><input type="checkbox" disabled> Nested task</li></ul></li>',
            '<li><p><input type="checkbox" checked> Scheduled</p></li>',
            '<li>Ordinary text <input type="checkbox" checked></li>',
            '<li><input type="checkbox" name="filter" checked> Filter preference</li>',
            '<li><input type="checkbox" aria-checked="mixed"> Mixed state</li>',
            '<li><form><input type="checkbox" checked> Form control</form></li>',
            '<li><code>&lt;input type="checkbox"&gt;</code> example</li>',
            '</ul>',
        ].join(''));
        input.assistantRootClone.querySelector<HTMLInputElement>('li > p > input')!.checked = false;
        const current = new RenderedContentCompiler({ parserAdapter: chatgptMarkdownParserAdapter, ...capabilities })
            .compile(input.assistantRootClone);
        const pooled = await new RenderedContentCompilerV2({ markdownParserAdapter: chatgptMarkdownParserAdapter, ...capabilities })
            .compile(input);
        expect(current.kind).toBe('ready');
        expect(pooled.kind).toBe('ready');
        if (current.kind !== 'ready' || pooled.kind !== 'ready') return;

        expect(pooled.assistant.markdown).toBe(current.markdown);
        expect(pooled.assistantSourceMarkdown).toBe(current.sourceMarkdown ?? current.markdown);
        expect(current.markdown).toContain('- [x] Completed\n  - [ ] Nested task');
        expect(current.markdown).toContain('- [ ] Scheduled');
        expect(current.markdown).toContain('- Ordinary text');
        expect(current.markdown).toContain('- Filter preference');
        expect(current.markdown).toContain('- Mixed state');
        expect(current.markdown).toContain('- Form control');
        expect(current.markdown).toContain('- `<input type="checkbox">` example');
        const reader = document.createElement('div');
        reader.innerHTML = renderMarkdownForReader(current.markdown).html;
        const tasks = Array.from(reader.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
        expect(tasks.map(input => [input.checked, input.disabled])).toEqual([[true, true], [false, true], [false, true]]);
        expect(reader.querySelector('li ul li.task-list-item')?.textContent).toContain('Nested task');
    });

    it('uses formula source when available without rejecting the whole message when it is absent', async () => {
        const ready = await createCompiler().compile(request(
            '<p>Question</p>',
            '<p>Value <span class="katex" data-math-source="x^2">x²</span></p>',
        ));
        expect(ready.kind).toBe('ready');
        if (ready.kind === 'ready') {
            expect(ready.assistant.markdown).toContain('x^2');
        }

        const bestEffort = await createCompiler().compile(request(
            '<p>Question</p>',
            '<p><span class="katex">x²</span></p>',
        ));
        expect(bestEffort.kind).toBe('ready');
    });

    it('ignores formatting-only whitespace between rendered block nodes', async () => {
        const result = await createCompiler().compile(request(
            '<p>Question</p>',
            `
                <h1>Answer</h1>
                <p><strong>Before <span class="katex" data-math-source="\\frac{x}{y}">x/y</span> after.</strong></p>
            `,
        ));

        expect(result.kind).toBe('ready');
        if (result.kind !== 'ready') return;
        expect(result.assistant.markdown).toBe('# Answer\n\n**Before $\\frac{x}{y}$ after.**');
    });

    it('rejects oversized input before publishing any Markdown', async () => {
        const result = await createCompiler().compile({
            ...request('<p>Question</p>', '<p>Answer</p>'),
            policy: {
                maxNodes: 50_000,
                maxInputCodeUnits: 2,
                maxOutputCodeUnits: 4_000_000,
                maxFormulaCodeUnits: 10_000,
                maxSliceMs: 8,
                maxWallTimeMs: 2_000,
            },
        });
        expect(result).toEqual({ kind: 'rejected', reason: 'budget-exceeded' });
    });

    it('does not add a second full-body semantic comparison after adapter conversion', async () => {
        const compiler = new RenderedContentCompilerV2({
            markdownParserAdapter: chatgptMarkdownParserAdapter,
            cleanMarkdown: () => 'unrelated output',
        });
        const result = await compiler.compile(request(
            '<p>Question with a stable identity</p>',
            '<p>Answer with a stable body</p>',
        ));
        expect(result.kind).toBe('ready');
    });

    it('accepts an assistant body when the previous user prompt is not mounted', async () => {
        const result = await createCompiler().compile(request('', '<p>Answer</p>'));

        expect(result.kind).toBe('ready');
        if (result.kind !== 'ready') return;
        expect(result.user).toEqual({ markdown: '', text: '' });
        expect(result.assistant.markdown).toBe('Answer');
    });

    it('uses the same body conversion and rich sidecar for current-message and pool captures', async () => {
        const adapter = new ChatGPTAdapter();
        const root = document.createElement('div');
        root.innerHTML = readFileSync('tests/testdata/chatgpt/rich-content.html', 'utf8');
        const capabilities = {
            normalizeDOM: (clone: HTMLElement) => adapter.normalizeDOM(clone),
            isNoiseNode: adapter.isNoiseNode.bind(adapter),
            cleanMarkdown: adapter.cleanMarkdown.bind(adapter),
            collectRichBlocks: adapter.collectRichBlocks.bind(adapter),
        };
        const current = new RenderedContentCompiler({ parserAdapter: chatgptMarkdownParserAdapter, ...capabilities }).compile(root);
        const pooled = await new RenderedContentCompilerV2({ markdownParserAdapter: chatgptMarkdownParserAdapter, ...capabilities })
            .compile({ ...request('', ''), assistantRootClone: root.cloneNode(true) as HTMLElement });
        expect(current.kind).toBe('ready');
        expect(pooled.kind).toBe('ready');
        if (current.kind !== 'ready' || pooled.kind !== 'ready') return;
        expect(pooled.assistant.markdown).toBe(current.markdown);
        expect(pooled.assistantRichBlocks).toEqual(current.richBlocks);
        expect(pooled.assistantSourceMarkdown).toBe(current.sourceMarkdown ?? current.markdown);
    });

    it('retains authoritative inline, display and table formulas across both ChatGPT compiler paths', async () => {
        const adapter = new ChatGPTAdapter();
        const capabilities = {
            normalizeDOM: adapter.normalizeDOM.bind(adapter),
            isNoiseNode: adapter.isNoiseNode.bind(adapter),
            cleanMarkdown: adapter.cleanMarkdown.bind(adapter),
            collectRichBlocks: adapter.collectRichBlocks.bind(adapter),
        };
        const input = request('<p>Question</p>', [
            String.raw`<p>Before <span data-math-source="\frac{1}{2}">1/2</span> after.</p>`,
            String.raw`<div data-testid="generated-math-block-container"><div class="katex-display"><span class="katex" data-math-source="\sum_i x_i">visual sum</span></div></div>`,
            String.raw`<div class="math-block"><span class="katex" data-math-source="\boxed{x}">visual box</span></div>`,
            String.raw`<p>Exact <math><semantics><mi>γ</mi><annotation encoding="application/x-tex">\gamma</annotation></semantics></math>.</p>`,
            String.raw`<p>Flag <span data-math="true"><math><semantics><mi>β</mi><annotation encoding="application/x-tex">\beta</annotation></semantics></math></span>.</p>`,
            String.raw`<table><tr><th>Formula</th></tr><tr><td><span data-math="\alpha"><span class="katex">α</span></span></td></tr></table>`,
            String.raw`<pre><code class="language-tex" data-math-source="fake">\frac{a}{b}</code></pre>`,
            '<div data-testid="new-feature-block-container"><p>Opaque widget</p><canvas></canvas></div>',
        ].join(''));
        const current = new RenderedContentCompiler({ parserAdapter: chatgptMarkdownParserAdapter, ...capabilities })
            .compile(input.assistantRootClone);
        const pooled = await new RenderedContentCompilerV2({ markdownParserAdapter: chatgptMarkdownParserAdapter, ...capabilities })
            .compile(input);
        expect(current.kind).toBe('ready');
        expect(pooled.kind).toBe('ready');
        if (current.kind !== 'ready' || pooled.kind !== 'ready') return;
        expect(pooled.assistant.markdown).toBe(current.markdown);
        expect(pooled.assistant.markdown).toContain(String.raw`Before $\frac{1}{2}$ after.`);
        expect(pooled.assistant.markdown).toContain(['$$', String.raw`\sum_i x_i`, '$$'].join('\n'));
        expect(pooled.assistant.markdown).toContain(['$$', String.raw`\boxed{x}`, '$$'].join('\n'));
        expect(pooled.assistant.markdown).toContain(String.raw`Exact $\gamma$.`);
        expect(pooled.assistant.markdown).toContain(String.raw`Flag $\beta$.`);
        expect(pooled.assistant.markdown).toContain(String.raw`| $\alpha$ |`);
        expect(pooled.assistant.markdown).toContain(['```tex', String.raw`\frac{a}{b}`, '```'].join('\n'));
        expect(pooled.assistantRichBlocks).toHaveLength(1);
        expect(pooled.assistantRichBlocks?.[0]?.fallbackMarkdown).toContain('Opaque widget');
    });

    it('admits a path-only assistant SVG without requiring readable text or a user prompt', async () => {
        const adapter = new ChatGPTAdapter();
        const result = await new RenderedContentCompilerV2({
            markdownParserAdapter: chatgptMarkdownParserAdapter,
            collectRichBlocks: adapter.collectRichBlocks.bind(adapter),
            cleanMarkdown: adapter.cleanMarkdown.bind(adapter),
        }).compile(request('', '<svg viewBox="0 0 10 10"><path d="M0 0L10 10"/></svg>'));
        expect(result.kind).toBe('ready');
        if (result.kind !== 'ready') return;
        expect(result.user).toEqual({ text: '', markdown: '' });
        expect(result.assistant.markdown).toContain('aimd-rich:');
        expect(result.assistantRichBlocks).toHaveLength(1);
    });
});
