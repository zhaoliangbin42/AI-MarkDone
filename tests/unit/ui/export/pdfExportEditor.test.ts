import { afterEach, describe, expect, it, vi } from 'vitest';
import { PdfExportEditor } from '@/ui/content/export/PdfExportEditor';
import type { PdfDraftLayout, PdfExportDraft } from '@/services/export/saveMessagesFacade';
import type { PdfPrintPlan } from '@/drivers/content/export/printPdf';

vi.mock('@/ui/content/components/i18n', () => ({
    t: (key: string) => key,
}));

const sessions: PdfExportEditor[] = [];
afterEach(() => {
    for (const session of sessions.splice(0)) session.dispose();
    vi.useRealTimers();
});

function setup(print: PdfExportDraft['print'] = async () => {}) {
    const markdown = '# Initial title\n\nA formula: $x$.';
    const render = vi.fn((source: string, layout: PdfDraftLayout): PdfPrintPlan => ({
        html: `<style>#aimd-pdf-export-container { padding: ${layout.marginMm}mm }</style><p>${source}</p>`,
        imageUnavailableLabel: 'Image unavailable',
    }));
    const draft: PdfExportDraft = { markdown, render, print: vi.fn(print), dispose: vi.fn() };
    const onBack = vi.fn();
    const onClose = vi.fn();
    const editor = new PdfExportEditor({ draft, onBack, onClose });
    sessions.push(editor);
    document.body.append(editor.element);
    const root = editor.element;
    const control = (id: string) => root.querySelector<HTMLButtonElement>(`[data-action="pdf-editor-${id}"]`)!;
    const source = root.querySelector<HTMLTextAreaElement>('[data-role="pdf-editor-source"]')!;
    const preview = root.querySelector<HTMLElement>('[data-role="pdf-editor-preview"]')!;
    return { editor, root, control, onBack, onClose, source, preview, render, draft };
}

function input(node: HTMLTextAreaElement, value: string) {
    node.value = value;
    node.dispatchEvent(new InputEvent('input', { bubbles: true }));
}

describe('PdfExportEditor', () => {
    it('debounces the draft preview without replacing the focused textarea or moving either pane', () => {
        vi.useFakeTimers();
        const { editor, source, preview, render } = setup();
        expect(editor.isDirty).toBe(false);
        source.focus();
        input(source, 'A new formula: $y$.');
        source.setSelectionRange(4, 8);
        source.scrollTop = 84;
        preview.scrollTop = 50;

        expect(render).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(150);

        expect(render).toHaveBeenCalledTimes(2);
        expect(preview.textContent).toContain('A new formula: $y$.');
        expect(document.activeElement).toBe(source);
        expect(source.selectionStart).toBe(4);
        expect(source.selectionEnd).toBe(8);
        expect(source.scrollTop).toBe(84);
        expect(preview.scrollTop).toBe(50);
        expect(editor.isDirty).toBe(true);
    });

    it('waits for composition to commit before updating the preview', () => {
        vi.useFakeTimers();
        const { source, render, control } = setup();

        source.dispatchEvent(new CompositionEvent('compositionstart'));
        input(source, '临时字');
        vi.advanceTimersByTime(200);
        control('block-math').click();
        expect(render).toHaveBeenCalledTimes(1);
        expect(source.value).toBe('临时字');

        input(source, '提交后的中文');
        source.dispatchEvent(new CompositionEvent('compositionend'));
        vi.advanceTimersByTime(150);
        expect(render.mock.lastCall?.[0]).toBe('提交后的中文');
    });

    it('uses the current document and all page settings when printing before the debounce expires', async () => {
        vi.useFakeTimers();
        let finishPrint!: () => void;
        const { editor, root, control, source, render, draft } = setup(() => new Promise<void>(resolve => { finishPrint = resolve; }));
        const change = (name: string, value: string, type: string) => {
            const element = root.querySelector<HTMLSelectElement | HTMLInputElement>(`[data-role="pdf-editor-${name}"]`)!;
            element.value = value;
            element.dispatchEvent(new Event(type));
        };
        change('theme', 'notes', 'change');
        change('paper', 'letter', 'change');
        change('margins', '27', 'input');
        input(source, '# Latest chapter\n\n$$ y = 2 $$');

        control('print').click();
        expect(render.mock.lastCall?.slice(0, 2)).toEqual([
            '# Latest chapter\n\n$$ y = 2 $$', { theme: 'notes', paperSize: 'letter', marginMm: 27 },
        ]);
        expect(draft.print).toHaveBeenCalledWith(render.mock.results[render.mock.results.length - 1]!.value);
        expect(control('print').disabled).toBe(true);
        finishPrint();
        await Promise.resolve();
        expect(control('print').disabled).toBe(false);
        expect(editor.isDirty).toBe(true);
        expect(source.value).toBe('# Latest chapter\n\n$$ y = 2 $$');
        expect(source.isConnected).toBe(true);
    });

    it('inserts formula templates at the native selection and selects the empty template variable', () => {
        const { source, control } = setup();
        source.value = 'ab';
        source.setSelectionRange(0, 2);
        control('inline-math').click();
        expect(source.value).toBe('$ab$');
        source.setSelectionRange(source.value.length, source.value.length);
        control('block-math').click();
        expect(source.value).toBe('$ab$\n\n$$\nx\n$$\n\n');
        expect(source.value.slice(source.selectionStart, source.selectionEnd)).toBe('x');
    });

    it('uses the same inline formatting for the toolbar and the editor shortcut', () => {
        const { source, control } = setup();
        source.value = 'Opening text';
        source.setSelectionRange(8, 12);
        control('bold').click();
        expect(source.value).toBe('Opening **text**');
        expect(source.value.slice(source.selectionStart, source.selectionEnd)).toBe('text');
        expect(document.activeElement).toBe(source);
        const keydown = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true, cancelable: true });
        source.dispatchEvent(keydown);
        expect(keydown.defaultPrevented).toBe(true);
        expect(source.value).toBe('Opening text');
        control('link').click();
        expect(source.value).toBe('Opening [text](https://)');
        expect(source.value.slice(source.selectionStart, source.selectionEnd)).toBe('https://');
    });

    it('changes line styles without touching a following line when selection ends at its start', () => {
        const { root, source, control } = setup();
        source.value = 'Keep this\nAlpha\nBeta\nUnselected';
        const start = source.value.indexOf('Alpha');
        const end = source.value.indexOf('Unselected');
        source.setSelectionRange(start, end);
        control('numbered-list').click();
        expect(source.value).toBe('Keep this\n1. Alpha\n2. Beta\nUnselected');
        control('task-list').click();
        expect(source.value).toBe('Keep this\n- [ ] Alpha\n- [ ] Beta\nUnselected');
        control('task-list').click();
        expect(source.value).toBe('Keep this\nAlpha\nBeta\nUnselected');

        const level = root.querySelector<HTMLSelectElement>('[data-role="pdf-editor-heading-level"]')!;
        source.setSelectionRange(1, 1);
        level.value = '2';
        level.dispatchEvent(new Event('change'));
        expect(source.value.split('\n')[0]).toBe('## Keep this');
        expect(source.selectionStart).toBe(4);
        level.value = 'paragraph';
        level.dispatchEvent(new Event('change'));
        expect(source.value.split('\n')[0]).toBe('Keep this');
        expect(source.selectionStart).toBe(1);
    });

    it('inserts a table scaffold and wraps copied code with a fence longer than its contents', () => {
        const { source, control } = setup();
        source.value = 'before\n```text\nexample\n```\nafter';
        source.setSelectionRange(source.value.indexOf('`'), source.value.indexOf('\nafter'));
        control('code-block').click();
        expect(source.value).toBe('before\n\n````\n```text\nexample\n```\n````\n\nafter');
        expect(source.value.slice(source.selectionStart, source.selectionEnd)).toBe('```text\nexample\n```');
        source.setSelectionRange(source.value.length, source.value.length);
        control('table').click();
        expect(source.value).toMatch(/after\n\n\| .* \| .* \|\n\| --- \| --- \|\n\|  \|  \|/);
    });

    it('sizes both panes with bounded pointer capture and keyboard controls without changing the draft', () => {
        const { root, editor, source, preview } = setup();
        const workspace = root.querySelector<HTMLElement>('.pdf-editor__workspace')!;
        const splitter = root.querySelector<HTMLElement>('[data-role="pdf-editor-splitter"]')!;
        const width = () => workspace.style.getPropertyValue('--_pdf-source-width');
        const sourceWidth = () => parseFloat(width()) || 400;
        Object.defineProperty(source.parentElement, 'offsetWidth', { get: sourceWidth });
        Object.defineProperty(preview.parentElement, 'offsetWidth', { get: () => 1000 - sourceWidth() });
        splitter.setPointerCapture = vi.fn();
        splitter.hasPointerCapture = vi.fn(() => true);
        splitter.releasePointerCapture = vi.fn();
        const pointer = (type: string, clientX: number) => {
            const event = new MouseEvent(type, { clientX, button: 0, bubbles: true, cancelable: true });
            Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } });
            splitter.dispatchEvent(event);
        };
        pointer('pointerdown', 400);
        expect(workspace.hasAttribute('data-resizing')).toBe(true);
        expect(splitter.setPointerCapture).toHaveBeenCalledWith(1);
        pointer('pointermove', 490);
        expect(width()).toBe('490px');
        expect(splitter.getAttribute('aria-valuenow')).toBe('49');
        pointer('pointermove', 990);
        expect(width()).toBe('730px');
        pointer('pointercancel', 990);
        expect(workspace.hasAttribute('data-resizing')).toBe(false);
        expect(splitter.releasePointerCapture).toHaveBeenCalledWith(1);
        pointer('pointermove', 500);
        expect(width()).toBe('730px');

        splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
        expect(width()).toBe('270px');
        expect(splitter.getAttribute('aria-valuenow')).toBe('27');
        splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
        expect(width()).toBe('302px');
        const outerShortcut = vi.fn();
        root.addEventListener('keydown', outerShortcut);
        pointer('pointerdown', 302);
        pointer('pointermove', 510);
        splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        expect(width()).toBe('302px');
        expect(outerShortcut).not.toHaveBeenCalled();
        splitter.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        expect(width()).toBe('400px');
        expect(editor.isDirty).toBe(false);
    });

    it('closes page settings before the outer draft Escape handler and keeps preview clicks inside the editor', () => {
        const { root, source, preview } = setup();
        const settings = root.querySelector<HTMLDetailsElement>('.pdf-editor__settings')!;
        const outerShortcut = vi.fn();
        root.addEventListener('keydown', outerShortcut);
        settings.open = true;

        source.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        expect(settings.open).toBe(false);
        expect(outerShortcut).not.toHaveBeenCalled();

        settings.open = true;
        const link = document.createElement('a');
        link.href = 'https://example.test';
        preview.querySelector('#aimd-pdf-export-container')!.append(link);
        expect(link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))).toBe(false);
        expect(settings.open).toBe(false);
    });

    it.each(['selection', 'draft', 'composition'])('never overwrites a changed %s while an image is loading', async reason => {
        const { source, root, control, render } = setup();
        const png = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0])], 'Proof.png', { type: 'image/png' });
        const event = new Event('paste', { cancelable: true });
        Object.defineProperty(event, 'clipboardData', { value: { files: [png] } });
        source.setSelectionRange(0, 0);
        source.dispatchEvent(event);
        expect(control('print').disabled).toBe(true);
        if (reason === 'selection') source.setSelectionRange(2, 9);
        if (reason === 'draft') {
            input(source, '新的输入');
            source.setSelectionRange(0, 0);
        }
        if (reason === 'composition') source.dispatchEvent(new CompositionEvent('compositionstart'));
        const expected = [source.value, source.selectionStart, source.selectionEnd];
        await vi.waitFor(() => expect(control('print').disabled).toBe(false));
        if (reason === 'draft') await vi.waitFor(() => expect(render.mock.lastCall?.[0]).toBe('新的输入'));
        expect([source.value, source.selectionStart, source.selectionEnd]).toEqual(expected);
        expect(root.querySelector('[role=status]')?.textContent).toBe('pdfEditorImageDraftChanged');
    });

    it('pastes a local raster image using a short draft asset reference', async () => {
        const { source, render } = setup();
        const png = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0])], 'Formula proof.png', { type: 'image/png' });
        const event = new Event('paste', { cancelable: true });
        Object.defineProperty(event, 'clipboardData', { value: { files: [png] } });
        source.setSelectionRange(source.value.length, source.value.length);
        source.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(true);
        await vi.waitFor(() => expect(source.value).toContain('![Formula proof](assets/added-1.png)'));
        await vi.waitFor(() => expect(render.mock.lastCall?.[0]).toContain('![Formula proof](assets/added-1.png)'));
        const images = render.mock.lastCall?.[2] as ReadonlyMap<string, string>;
        expect(images.get('assets/added-1.png')).toMatch(/^data:image\/png;base64,/);
        expect(source.value).not.toContain('base64');
    });
});
