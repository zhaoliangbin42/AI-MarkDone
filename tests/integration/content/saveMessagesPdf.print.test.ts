import { afterEach, describe, expect, it, vi } from 'vitest';
import { SaveMessagesDialog } from '@/ui/content/export/SaveMessagesDialog';
import { createConversationContentSource, readyConversationState } from '../../helpers/chatgptContentFixtures';

describe('Save Messages PDF print trigger', () => {
    afterEach(() => {
        document.body.innerHTML = '';
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('keeps the Save Messages cancellation button available while print images are pending', async () => {
        const source = createConversationContentSource({
            conversationId: 'slow-image-pdf',
            rounds: [{
                id: 'turn-1', position: 1, userPrompt: 'Show the plot.',
                assistantContent: 'Plot below.\n\n![Slow plot](https://example.test/plot.png)',
                messageId: 'assistant-1', assistantMessageId: 'assistant-1', userMessageId: 'user-1',
            }],
        });
        const framePrint = vi.fn();
        const append = document.body.appendChild.bind(document.body);
        vi.spyOn(document.body, 'appendChild').mockImplementation(node => {
            const result = append(node);
            if (node instanceof HTMLIFrameElement) node.contentWindow!.print = framePrint;
            return result;
        });
        const dialog = new SaveMessagesDialog();
        await dialog.open({ getPlatformId: () => 'chatgpt' } as any, 'light', { conversationContentSource: source });
        const host = document.getElementById('aimd-save-messages-dialog-host')!;
        const click = (selector: string) => {
            const button = host.shadowRoot!.querySelector<HTMLButtonElement>(selector)!;
            button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
        };
        click('[data-format="pdf"]');
        click('[data-action="save-turns"]');
        const frameId = '#aimd-pdf-export-container-frame';
        try {
            await vi.waitFor(() => expect(document.querySelector(frameId)).not.toBeNull());
            expect(host.isConnected).toBe(true);
            click('[data-action="cancel-export"]');

            await vi.waitFor(() => expect(host.shadowRoot!.querySelector('[data-action="cancel-export"]')).toBeNull());
            expect(document.querySelector(frameId)).toBeNull();
            expect(framePrint).not.toHaveBeenCalled();
            expect(host.isConnected).toBe(true);
        } finally {
            dialog.close();
            await vi.waitFor(() => expect(host.isConnected).toBe(false));
        }
    });

    it.each([false, true])('prints canonical content from the real save button (all messages: %s)', async (selectAll) => {
        const source = createConversationContentSource({
            conversationId: 'pdf-conversation',
            rounds: [1, 2].map((position) => ({
                id: `turn-${position}`, position,
                userPrompt: `Question ${position}`,
                assistantContent: `Answer ${position}\n\n- item ${position}`,
                messageId: `assistant-${position}`, assistantMessageId: `assistant-${position}`,
                userMessageId: `user-${position}`,
            })),
        });
        const hostPrint = vi.spyOn(window, 'print').mockImplementation(() => {});
        const framePrint = vi.fn();
        const append = document.body.appendChild.bind(document.body);
        vi.spyOn(document.body, 'appendChild').mockImplementation((node) => {
            const result = append(node);
            if (node instanceof HTMLIFrameElement) node.contentWindow!.print = framePrint;
            return result;
        });
        const dialog = new SaveMessagesDialog();
        await dialog.open({ getPlatformId: () => 'chatgpt' } as any, 'light', { conversationContentSource: source });
        const shadow = document.getElementById('aimd-save-messages-dialog-host')!.shadowRoot!;
        const click = (selector: string) => {
            const button = shadow.querySelector<HTMLButtonElement>(selector)!;
            button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
        };
        if (selectAll) click('[data-action="select-all-turns"]');
        click('[data-format="pdf"]');
        click('[data-action="save-turns"]');
        await vi.waitFor(() => expect(framePrint).toHaveBeenCalledTimes(1));

        const frame = document.querySelector<HTMLIFrameElement>('#aimd-pdf-export-container-frame')!;
        const printDoc = frame.contentDocument!;
        expect(printDoc.title).toBe(selectAll ? 'Conversation_1-2' : 'Conversation_2');
        expect(printDoc.querySelector('h1')?.textContent).toBe('Conversation');
        expect(printDoc.querySelectorAll('.message-section')).toHaveLength(selectAll ? 2 : 1);
        expect(printDoc.body.textContent).toContain('Question 2');
        expect(printDoc.body.textContent).toContain('Answer 2');
        expect(printDoc.body.textContent?.includes('Answer 1')).toBe(selectAll);
        expect(printDoc.querySelector('li')?.textContent).toBe(`item ${selectAll ? 1 : 2}`);
        expect(document.getElementById('aimd-save-messages-dialog-host')).toBeNull();
        expect(hostPrint).not.toHaveBeenCalled();
        frame.contentWindow!.dispatchEvent(new Event('afterprint'));
        expect(document.getElementById('aimd-pdf-export-container-frame')).toBeNull();
    });

    it.each([false, true])('typesets chemistry and preserves formatting in the selected PDF (draft: %s)', async (draft) => {
        const chemistry = String.raw`\ce{H2O + CO2 -> H2CO3}`;
        const source = createConversationContentSource({
            conversationId: 'chemistry-pdf',
            rounds: [{
                id: 'turn-1', position: 1, userPrompt: 'Balance the reaction.',
                assistantContent: `A **balanced** reaction follows.\n\n$$\n${chemistry}\n$$\n\n| Compound | Formula |\n| --- | --- |\n| Water | $H_2O$ |`,
                messageId: 'assistant-1', assistantMessageId: 'assistant-1', userMessageId: 'user-1',
            }],
        });
        const framePrint = vi.fn();
        const append = document.body.appendChild.bind(document.body);
        vi.spyOn(document.body, 'appendChild').mockImplementation(node => {
            const result = append(node);
            if (node instanceof HTMLIFrameElement) node.contentWindow!.print = framePrint;
            return result;
        });
        vi.stubGlobal('fetch', vi.fn(async () => new Response('.katex{font-family:KaTeX_Main}')));
        const dialog = new SaveMessagesDialog();
        await dialog.open({ getPlatformId: () => 'chatgpt' } as any, 'light', { conversationContentSource: source });
        const host = document.getElementById('aimd-save-messages-dialog-host')!;
        const shadow = host.shadowRoot!;
        const click = (selector: string) => {
            const button = shadow.querySelector<HTMLButtonElement>(selector)!;
            button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
        };
        click('[data-format="pdf"]');
        if (draft) {
            click('[data-action="edit-pdf-draft"]');
            await vi.waitFor(() => expect(shadow.querySelector('[data-action="pdf-editor-print"]')).not.toBeNull());
            click('[data-action="pdf-editor-print"]');
        } else {
            click('[data-action="save-turns"]');
        }
        await vi.waitFor(() => expect(framePrint).toHaveBeenCalledTimes(1));
        const frame = document.querySelector<HTMLIFrameElement>('#aimd-pdf-export-container-frame')!;
        try {
            const printDocument = frame.contentDocument!;
            expect(printDocument.querySelector('strong')?.textContent).toBe('balanced');
            expect(printDocument.querySelector('table td')?.textContent).toBe('Water');
            const formula = printDocument.querySelector('.katex-display');
            expect(formula?.querySelector('annotation')?.textContent).toBe(chemistry);
            expect(formula?.querySelector('.katex-mathml mo[stretchy="true"]')?.textContent).toBe('→');
            expect(formula?.querySelector('.katex-html .x-arrow svg path')).not.toBeNull();
            expect(formula?.querySelector('.katex-html')?.textContent).not.toContain('\\ce');
            expect(printDocument.querySelector('td .katex-html')?.textContent).toContain('H');
        } finally {
            frame.contentWindow!.dispatchEvent(new Event('afterprint'));
            dialog.close();
            await vi.waitFor(() => expect(host.isConnected).toBe(false));
        }
    });

    it.each([false, true])('typesets LaTeX brackets in the actual PDF print path and leaves code literal (draft: %s)', async (draft) => {
        const matrix = String.raw`D_n=\begin{vmatrix}\lambda & (n-1)a \\ b & \alpha+(n-2)\beta\end{vmatrix}(\alpha-\beta)^{n-2}`;
        const boxed = String.raw`\boxed{\begin{aligned}D_n &= (\alpha-\beta)^{n-2} \\ &\cdot[\lambda(\alpha+(n-2)\beta)-(n-1)ab]\end{aligned}}`;
        const literalInline = String.raw`\(\alpha\)`;
        const literalBlock = [String.raw`\[`, matrix, String.raw`\]`, literalInline].join('\n');
        const markdown = [
            '### 矩阵和公式复现',
            String.raw`\[` + `\n${matrix}\n` + String.raw`\]`,
            String.raw`\[${boxed}\]`,
            String.raw`其中 \(n\geq 2\)，且 \(\alpha\neq\beta\)。保留原有的 $x^2$。`,
            ['| 评分点 | 分值 |', '| --- | --- |', String.raw`| \((\alpha-\beta)^{n-2}\) | 2 分 |`].join('\n'),
            `Markdown 示例 \`${literalInline}\`。`,
            `~~~latex\n${literalBlock}\n~~~`,
            '    ' + literalInline,
        ].join('\n\n');
        const state = readyConversationState({
            conversationId: 'latex-brackets-pdf',
            rounds: [{
                id: 'turn-1', position: 1, userPrompt: '导出公式。', assistantContent: draft ? 'Initial draft.' : markdown,
                messageId: 'assistant-1', assistantMessageId: 'assistant-1', userMessageId: 'user-1',
            }],
        });
        if (state.kind !== 'ready') throw new Error('Expected a ready PDF fixture');
        const source = createConversationContentSource({
            ...state,
            snapshot: { ...state.snapshot, turns: state.snapshot.turns.map(turn => ({
                ...turn, assistantMarkdown: draft ? 'Initial draft.' : markdown,
            })) },
        });
        const framePrint = vi.fn();
        const append = document.body.appendChild.bind(document.body);
        vi.spyOn(document.body, 'appendChild').mockImplementation(node => {
            const result = append(node);
            if (node instanceof HTMLIFrameElement) node.contentWindow!.print = framePrint;
            return result;
        });
        vi.stubGlobal('fetch', vi.fn(async () => new Response('.katex{font-family:KaTeX_Main}')));
        const dialog = new SaveMessagesDialog();
        await dialog.open({ getPlatformId: () => 'chatgpt' } as any, 'light', { conversationContentSource: source });
        const host = document.getElementById('aimd-save-messages-dialog-host')!;
        const shadow = host.shadowRoot!;
        const click = (selector: string) => {
            const button = shadow.querySelector<HTMLButtonElement>(selector)!;
            button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
        };
        try {
            click('[data-role="export-format-control"] [aria-haspopup="listbox"]');
            click('[data-format="pdf"]');
            if (draft) {
                click('[data-action="edit-pdf-draft"]');
                await vi.waitFor(() => expect(shadow.querySelector('[data-role="pdf-editor-source"]')).not.toBeNull());
                const input = shadow.querySelector<HTMLTextAreaElement>('[data-role="pdf-editor-source"]')!;
                input.value = `# 公式验证\n\n${markdown}`;
                input.dispatchEvent(new Event('input', { bubbles: true }));
                click('[data-action="pdf-editor-print"]');
            } else {
                click('[data-action="save-turns"]');
            }
            await vi.waitFor(() => expect(framePrint).toHaveBeenCalledTimes(1));
            const printDocument = document.querySelector<HTMLIFrameElement>('#aimd-pdf-export-container-frame')!.contentDocument!;
            const formulas = [...printDocument.querySelectorAll('.reader-markdown annotation[encoding="application/x-tex"]')]
                .map(node => node.textContent);
            expect(formulas).toEqual([matrix, boxed, 'n\\geq 2', '\\alpha\\neq\\beta', 'x^2', '(\\alpha-\\beta)^{n-2}']);
            expect(printDocument.querySelectorAll('.reader-markdown .katex-display')).toHaveLength(2);
            expect(printDocument.querySelector('td .katex-html')?.textContent).toContain('α');
            expect(printDocument.querySelector('p > code')?.textContent).toBe(literalInline);
            expect([...printDocument.querySelectorAll('pre > code')].map(node => node.textContent?.trimEnd()))
                .toEqual([literalBlock, literalInline]);
        } finally {
            const frame = document.querySelector<HTMLIFrameElement>('#aimd-pdf-export-container-frame');
            frame?.contentWindow?.dispatchEvent(new Event('afterprint'));
            dialog.close();
            await vi.waitFor(() => expect(host.isConnected).toBe(false));
        }
    });
});
