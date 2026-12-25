import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatGPTComposerEditingController } from '@/ui/content/controllers/ChatGPTComposerEditingController';
import { ChatGPTAdapter } from '@/drivers/content/adapters/sites/chatgpt';
import { armChatGPTSendPositionRestore } from '@/drivers/content/chatgpt/sendPositionRestoreEvents';
import {
    parseContenteditableToPlainText,
    setContenteditablePlainTextSelection,
} from '@/core/sending/contenteditable';
import { DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS } from '@/core/settings/types';
import { ExportRenderHostError } from '@/services/export/exportRenderHostClient';
import { showToast } from '@/utils/toast';
vi.mock('@/utils/toast', () => ({ showToast: vi.fn() }));

vi.mock('@/drivers/content/chatgpt/sendPositionRestoreEvents', () => ({
    armChatGPTSendPositionRestore: vi.fn(),
}));

class FakeMutationObserver {
    static instances: FakeMutationObserver[] = [];
    callback: MutationCallback;
    observedTarget: Node | null = null;
    observedTargets: Array<{ target: Node; options?: MutationObserverInit }> = [];
    observe = vi.fn((target: Node, options?: MutationObserverInit) => {
        this.observedTarget = target;
        this.observedTargets.push({ target, options });
    });
    disconnect = vi.fn(() => {
        this.observedTarget = null;
        this.observedTargets = [];
    });

    constructor(callback: MutationCallback) {
        this.callback = callback;
        FakeMutationObserver.instances.push(this);
    }

    trigger(records: MutationRecord[] = []): void {
        this.callback(records, this as any);
    }

    triggerMutationAt(target: Node): void {
        const isObserved = this.observedTargets.some((entry) => (
            entry.target === target
            || (Boolean(entry.options?.subtree) && entry.target.contains(target))
        ));
        if (isObserved) this.trigger();
    }
}

function createAdapter(inputRef: { current: HTMLElement | HTMLTextAreaElement | HTMLInputElement | null }) {
    return {
        getComposerInputElement: () => inputRef.current,
    } as any;
}

function installNativeTextCommand(editable: HTMLElement): () => void {
    const realExecCommand = document.execCommand;
    (document as any).execCommand = vi.fn((command: string, _showUi: boolean, value?: string) => {
        const selection = window.getSelection();
        const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
        if (!range) return false;
        if (command === 'delete') {
            range.deleteContents();
        } else if (command === 'insertText') {
            range.deleteContents();
            const inserted = document.createTextNode(value ?? '');
            range.insertNode(inserted);
            range.setStartAfter(inserted);
            range.collapse(true);
            selection!.removeAllRanges();
            selection!.addRange(range);
        } else {
            return false;
        }
        editable.dispatchEvent(new InputEvent('input', {
            bubbles: true,
            inputType: command === 'delete' ? 'deleteContentBackward' : 'insertText',
            data: command === 'insertText' ? value ?? '' : null,
        }));
        return true;
    });
    return () => {
        (document as any).execCommand = realExecCommand;
    };
}

describe('ChatGPTComposerEditingController behavior', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        FakeMutationObserver.instances = [];
        vi.stubGlobal('MutationObserver', FakeMutationObserver);
        vi.useFakeTimers();
        vi.mocked(armChatGPTSendPositionRestore).mockClear();
        vi.mocked(showToast).mockClear();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        document.body.innerHTML = '';
    });

    function formulaFixture(text: string, preview = true) {
        const composer = document.createElement('textarea');
        composer.value = text;
        composer.setSelectionRange(text.length, text.length);
        const outside = document.createElement('button');
        document.body.append(composer, outside);
        const renderFormula = vi.fn(async ({ source, displayMode, fontSizePx }) => ({
            source, displayMode, fontSizePx, width: 30, height: 20, viewBox: '0 0 30 20',
            svg: '<svg xmlns="http://www.w3.org/2000/svg"/>',
        }));
        const runFormulaAssetAction = vi.fn(async () => ({ ok:true as const, status:'saved' as const }));
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), {
            renderFormula, runFormulaAssetAction,
            loadFormulaSnippets: async () => ({
                version: 1, source: { project: 'LaTeX Workshop', commit: 'fixed', license: 'MIT' },
                items: [{ id:'frac', label:'\\frac', insertText:'\\frac{$1}{$2}', detail:'fraction', category:'structure', priority:100 }],
            }),
        });
        controller.setInputEnhancementSettings({ ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS, formulaPreview:preview });
        controller.init();
        const host = () => document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]');
        const visible = () => Boolean(host() && !host()!.hidden);
        const key = (value: string) => {
            const event = new KeyboardEvent('keydown', { key: value, bubbles:true, cancelable:true });
            composer.dispatchEvent(event);
            return event;
        };
        return { composer, outside, controller, renderFormula, runFormulaAssetAction, host, visible, key };
    }

    it.each(['$x', '$\\zzzzz'])('never opens an empty suggestions-only panel for %s', async text => {
        const f = formulaFixture(text, false);
        f.composer.focus();
        await vi.advanceTimersByTimeAsync(180);
        expect(f.visible()).toBe(false);
        expect(f.key('Escape').defaultPrevented).toBe(false);
        expect(f.renderFormula).not.toHaveBeenCalled();
        f.controller.dispose();
    });

    it('cancels startup on blur and does not reopen when an inactive composer gets new settings', async () => {
        const f = formulaFixture('$x');
        f.composer.focus();
        f.outside.focus();
        await vi.advanceTimersByTimeAsync(180);
        f.controller.setFormulaAssetFontSize(48);
        await vi.advanceTimersByTimeAsync(180);
        expect(f.renderFormula).not.toHaveBeenCalled();
        expect(f.visible()).toBe(false);
        f.controller.dispose();
    });

    it('keeps the panel open when focus enters actions and closes when focus leaves both', async () => {
        const f = formulaFixture('$x');
        f.composer.focus();
        await vi.advanceTimersByTimeAsync(160);
        const button = f.host()!.shadowRoot!.querySelector<HTMLButtonElement>('.formula-export-actions button')!;
        button.focus();
        await vi.advanceTimersByTimeAsync(280);
        expect(f.visible()).toBe(true);
        f.outside.focus();
        await vi.advanceTimersByTimeAsync(280);
        expect(f.visible()).toBe(false);
        f.controller.dispose();
    });

    it.each(['Tab', 'ArrowDown', 'pointer'])('ignores stale suggestions after moving outside the command before %s', async action => {
        const f = formulaFixture('note $\\fr', false);
        f.composer.focus();
        await vi.advanceTimersByTimeAsync(160);
        const row = f.host()!.shadowRoot!.querySelector<HTMLButtonElement>('[data-role="formula-suggestion"]')!;
        f.composer.setSelectionRange(1, 1);
        f.composer.dispatchEvent(new KeyboardEvent('keyup', { key:'Home', bubbles:true }));
        if (action === 'pointer') {
            row.dispatchEvent(new MouseEvent('pointerdown', { bubbles:true, composed:true, cancelable:true }));
            row.click();
        } else {
            expect(f.key(action).defaultPrevented).toBe(false);
        }
        expect(f.composer.value).toBe('note $\\fr');
        f.controller.dispose();
    });

    it('does not send or overwrite the next letter when Enter races a formula completion refresh', async () => {
        const f = formulaFixture('$\\fr');
        f.composer.focus();
        await vi.advanceTimersByTimeAsync(160);
        f.composer.value += 'a';
        f.composer.dispatchEvent(new InputEvent('input', { bubbles:true, data:'a' }));
        expect(f.key('Enter').defaultPrevented).toBe(true);
        expect(f.composer.value).toBe('$\\fra');
        await vi.advanceTimersByTimeAsync(160);
        expect(f.key('Tab').defaultPrevented).toBe(true);
        expect(f.composer.value).toBe('$\\frac{}{}');
        f.controller.dispose();
    });

    it('does not export or repaint a late result when the caret has already left the formula', async () => {
        const f = formulaFixture('$x$ tail');
        let finish!: () => void;
        f.renderFormula.mockImplementationOnce(options => new Promise(resolve => {
            finish = () => resolve({ ...options, width:30, height:20, viewBox:'0 0 30 20', svg:'<svg xmlns="http://www.w3.org/2000/svg"/>' });
        }));
        f.composer.focus();
        f.composer.setSelectionRange(2, 2);
        await vi.advanceTimersByTimeAsync(125);
        f.composer.setSelectionRange(8, 8);
        f.composer.dispatchEvent(new KeyboardEvent('keyup', {key:'End', bubbles:true}));
        finish();
        await vi.advanceTimersByTimeAsync(0);
        const shadow = f.host()!.shadowRoot!;
        shadow.querySelector<HTMLButtonElement>('.formula-export-actions button')?.click();
        expect(f.runFormulaAssetAction).not.toHaveBeenCalled();
        expect(shadow.querySelector('[data-role="formula-preview"] svg')).toBeNull();
        f.controller.dispose();
    });

    it('recovers from a discarded render when the caret returns to the same formula before refresh', async () => {
        const f = formulaFixture('$x$ tail');
        let finish!: () => void;
        f.renderFormula.mockImplementationOnce(options => new Promise(resolve => {
            finish = () => resolve({ ...options, width:30, height:20, viewBox:'0 0 30 20', svg:'<svg xmlns="http://www.w3.org/2000/svg"/>' });
        }));
        const move = (index: number) => {
            f.composer.setSelectionRange(index, index);
            f.composer.dispatchEvent(new KeyboardEvent('keyup', {key:'ArrowRight', bubbles:true}));
        };
        f.composer.focus();
        move(2);
        await vi.advanceTimersByTimeAsync(125);
        move(8);
        finish();
        await vi.advanceTimersByTimeAsync(0);
        move(2);
        await vi.advanceTimersByTimeAsync(180);
        expect(f.host()!.shadowRoot!.querySelector('[data-role="formula-preview"] svg')).toBeTruthy();
        f.controller.dispose();
    });

    it('distinguishes an empty backslash command from no command and does not act on a moved caret', async () => {
        const f = formulaFixture('$x+\\');
        f.composer.focus();
        await vi.advanceTimersByTimeAsync(160);
        const shadow = f.host()!.shadowRoot!;
        expect(shadow.querySelector('[data-role=formula-suggestion]')).toBeTruthy();
        f.composer.setSelectionRange(2, 2);
        f.composer.click();
        await vi.advanceTimersByTimeAsync(160);
        expect(shadow.querySelector('[data-role=formula-suggestion]')).toBeNull();
        expect(shadow.querySelector<HTMLButtonElement>('.formula-export-actions button')!.disabled).toBe(false);
        expect(f.renderFormula).toHaveBeenCalledOnce();
        f.controller.dispose();
    });

    it('does not reopen a suggestions-only panel after Escape during catalog loading', async () => {
        const composer = document.createElement('textarea');
        composer.value = '$\\fra';
        document.body.append(composer);
        let finish!: () => void;
        const controller = new ChatGPTComposerEditingController(createAdapter({current:composer}), {
            loadFormulaSnippets: () => new Promise(resolve => {
                finish = () => resolve({
                    version:1, source:{project:'LaTeX Workshop',commit:'fixed',license:'MIT'},
                    items:[{id:'frac', label:'\\frac', insertText:'\\frac{$1}{$2}', detail:'fraction',category:'structure',priority:100}],
                });
            }),
        });
        controller.setInputEnhancementSettings({...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS, formulaPreview:false});
        controller.init();
        composer.focus();
        await vi.advanceTimersByTimeAsync(160);
        composer.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
        finish();
        await vi.advanceTimersByTimeAsync(260);
        expect(document.querySelector<HTMLElement>('[data-aimd-role=formula-composer-assistant]')?.hidden).not.toBe(false);
        controller.dispose();
    });

    it('checks marked text and host key ownership before accepting a completion', async () => {
        const f = formulaFixture('$\\fr');
        f.composer.focus();
        await vi.advanceTimersByTimeAsync(160);
        const composing = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true });
        f.composer.dispatchEvent(composing);
        expect(composing.defaultPrevented).toBe(false);
        f.composer.setAttribute('role', 'combobox');
        f.composer.setAttribute('aria-expanded', 'true');
        expect(f.key('Tab').defaultPrevented).toBe(false);
        expect(f.composer.value).toBe('$\\fr');
        f.composer.removeAttribute('aria-expanded');
        f.composer.dispatchEvent(new InputEvent('input',{bubbles:true, inputType:'insertCompositionText', isComposing:true}));
        await vi.advanceTimersByTimeAsync(300);
        expect(f.visible()).toBe(false);
        f.controller.dispose();
    });

    it('keeps the completion target tied to the current command among repeated commands', async () => {
        const f = formulaFixture('$\\fr+\\fr');
        f.composer.focus();
        f.composer.setSelectionRange(4, 4);
        await vi.advanceTimersByTimeAsync(160);
        f.composer.setSelectionRange(8, 8);
        f.composer.dispatchEvent(new KeyboardEvent('keyup', {key:'End', bubbles:true}));
        await vi.advanceTimersByTimeAsync(160);
        expect(f.key('Tab').defaultPrevented).toBe(true);
        expect(f.composer.value).toBe('$\\fr+\\frac{}{}');
        f.controller.dispose();
    });

    it('checks the live formula before exporting even when the editor changed without an input event', async () => {
        const f = formulaFixture('$x$');
        f.composer.focus();
        await vi.advanceTimersByTimeAsync(160);
        f.composer.value = '$y$';
        const action = f.host()!.shadowRoot!.querySelector<HTMLButtonElement>('.formula-export-actions button')!;
        action.dispatchEvent(new MouseEvent('pointerdown', { bubbles:true, composed:true, cancelable:true }));
        action.click();
        expect(f.runFormulaAssetAction).not.toHaveBeenCalled();
        f.controller.dispose();
    });

    it('leaves Tab and arrow navigation alone when the viewport cannot show any suggestions', async () => {
        const f = formulaFixture('$\\fr', false);
        vi.spyOn(f.composer, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, innerWidth, innerHeight));
        f.composer.focus();
        await vi.advanceTimersByTimeAsync(160);
        expect(f.visible()).toBe(false);
        expect(f.key('ArrowDown').defaultPrevented).toBe(false);
        expect(f.key('Tab').defaultPrevented).toBe(false);
        expect(f.composer.value).toBe('$\\fr');
        f.controller.dispose();
    });

    it('keeps the preview when an action is replaced and refocused in the same render', async () => {
        const f = formulaFixture('$x');
        f.composer.focus();
        await vi.advanceTimersByTimeAsync(160);
        const buttons = f.host()!.shadowRoot!.querySelectorAll<HTMLButtonElement>('.formula-export-actions button');
        buttons[0].focus();
        buttons[0].blur();
        buttons[1].focus();
        await vi.advanceTimersByTimeAsync(260);
        expect(f.visible()).toBe(true);
        buttons[1].blur();
        await vi.advanceTimersByTimeAsync(260);
        expect(f.visible()).toBe(false);
        f.controller.dispose();
    });

    it('returns action focus to the editor on Escape without immediately reopening the preview', async () => {
        const f = formulaFixture('$x');
        f.composer.focus();
        await vi.advanceTimersByTimeAsync(160);
        const button = f.host()!.shadowRoot!.querySelector<HTMLButtonElement>('.formula-export-actions button')!;
        button.focus();
        const key = new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true, composed:true});
        button.dispatchEvent(key);
        await vi.advanceTimersByTimeAsync(320);
        expect(key.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(f.composer);
        expect(f.visible()).toBe(false);
        expect(f.renderFormula).toHaveBeenCalledOnce();
        f.controller.dispose();
    });

    it('allows a manual retry for a closed expression after a renderer failure', async () => {
        const f = formulaFixture('$x$');
        f.renderFormula.mockRejectedValueOnce(new ExportRenderHostError('RENDER_FAILED', 'render failed'));
        f.composer.focus();
        await vi.advanceTimersByTimeAsync(180);
        const retry = f.host()!.shadowRoot!.querySelector<HTMLButtonElement>('[data-action=retry-formula-preview]')!;
        expect(retry).toBeTruthy();
        retry.click();
        await vi.advanceTimersByTimeAsync(0);
        expect(f.renderFormula).toHaveBeenCalledTimes(2);
        f.controller.dispose();
    });

    it.each(['$E=mc^2$', '$$E=mc^2$$'])('keeps the preview when typing a complete formula at its closing boundary: %s', async value => {
        const composer = document.createElement('textarea');
        composer.value = value;
        composer.setSelectionRange(value.length, value.length);
        document.body.append(composer);
        const renderFormula = vi.fn(async options => ({ source: options.source, displayMode: options.displayMode, fontSizePx: 36, width: 30, height: 20, viewBox: '0 0 30 20', svg: '<svg xmlns="http://www.w3.org/2000/svg"/>' }));
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), { renderFormula });
        controller.init();
        composer.focus();
        composer.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: '$' }));
        await vi.advanceTimersByTimeAsync(160);
        expect(renderFormula).toHaveBeenCalledWith(expect.objectContaining({ source: 'E=mc^2', displayMode: value.startsWith('$$') }));
        expect(document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')?.hidden).toBe(false);
        composer.value += ' text';
        composer.setSelectionRange(composer.value.length, composer.value.length);
        composer.dispatchEvent(new Event('input', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(350);
        expect(document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')?.hidden).toBe(true);
        controller.dispose();
    });

    it('previews a prefilled formula on keyboard focus without requiring edits', async () => {
        const composer = document.createElement('textarea');
        composer.value = '$x$';
        document.body.append(composer);
        const renderFormula = vi.fn(async () => ({ source: 'x', displayMode: false, fontSizePx: 36, width: 30, height: 20, viewBox: '0 0 30 20', svg: '<svg xmlns="http://www.w3.org/2000/svg"/>' }));
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), { renderFormula });
        controller.init();
        composer.focus();
        composer.setSelectionRange(3, 3);
        await vi.advanceTimersByTimeAsync(160);
        expect(renderFormula).toHaveBeenCalledOnce();
        controller.dispose();
    });

    it('retries the same formula when the user returns to it after a host failure', async () => {
        const composer = document.createElement('textarea');
        composer.value = '$x+1$';
        document.body.append(composer);
        const renderFormula = vi.fn(async () => ({
            source: 'x+1', displayMode: false, fontSizePx: 36,
            width: 30, height: 20, viewBox: '0 0 30 20',
            svg: '<svg xmlns="http://www.w3.org/2000/svg"/>',
        })).mockRejectedValueOnce(new ExportRenderHostError('HOST_UNAVAILABLE', 'Host did not become ready.'));
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), { renderFormula });
        controller.init();
        composer.focus();
        composer.setSelectionRange(3, 3);
        await vi.advanceTimersByTimeAsync(160);
        const shadow = document.querySelector('[data-aimd-role="formula-composer-assistant"]')?.shadowRoot;
        expect(shadow?.querySelector('[data-state="error"]')).toBeTruthy();
        await vi.advanceTimersByTimeAsync(500);
        expect(renderFormula).toHaveBeenCalledTimes(1);

        composer.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
        composer.click();
        await vi.advanceTimersByTimeAsync(160);

        expect(renderFormula).toHaveBeenCalledTimes(2);
        expect(shadow?.querySelector('[data-role="formula-preview"] svg')).toBeTruthy();
        controller.dispose();
    });

    it.each(['retry', 'dismissed', 'edited', 'composing', 'caret moved'] as const)('guards formula preview retry when %s', async (scenario) => {
        const composer = document.createElement('textarea');
        const outside = document.createElement('button');
        composer.value = '$x+1$';
        document.body.append(composer, outside);
        const renderFormula = vi.fn(async ({ source }) => ({
            source, displayMode: false, fontSizePx: 36,
            width: 30, height: 20, viewBox: '0 0 30 20',
            svg: '<svg xmlns="http://www.w3.org/2000/svg"/>',
        })).mockRejectedValueOnce(new ExportRenderHostError('HOST_UNAVAILABLE', 'private diagnostic'));
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), {
            renderFormula,
            runFormulaAssetAction: vi.fn(),
        });
        controller.init();
        composer.focus();
        composer.setSelectionRange(3, 3);
        composer.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
        await vi.advanceTimersByTimeAsync(160);
        const shadow = document.querySelector('[data-aimd-role="formula-composer-assistant"]')!.shadowRoot!;
        expect(shadow.querySelector('[data-role="formula-preview-status"][data-state="error"]')?.textContent).toBe('chatgptFormulaPreviewRendererUnavailable');
        expect(shadow.querySelector('[data-action="save_formula_svg"]')).toBeNull();
        const retry = shadow.querySelector<HTMLButtonElement>('[data-action="retry-formula-preview"]')!;
        expect(retry).toBeTruthy();

        if (scenario === 'dismissed') {
            outside.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            outside.click();
        }
        if (scenario === 'edited') {
            composer.value = '$y$';
            composer.setSelectionRange(2, 2);
            composer.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
        }
        if (scenario === 'composing') composer.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        if (scenario === 'caret moved') {
            composer.setSelectionRange(0, 0);
            composer.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowLeft', bubbles: true }));
        }
        const pointerDown = new MouseEvent('pointerdown', { bubbles: true, composed: true, cancelable: true });
        retry.dispatchEvent(pointerDown);
        retry.click();
        await vi.advanceTimersByTimeAsync(0);

        if (scenario === 'retry') {
            expect(pointerDown.defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(composer);
            expect([composer.value, composer.selectionStart, composer.selectionEnd]).toEqual(['$x+1$', 3, 3]);
            expect(renderFormula).toHaveBeenCalledTimes(2);
            expect(renderFormula).toHaveBeenLastCalledWith(expect.objectContaining({ source: 'x+1' }));
            expect(shadow.querySelector('[data-role="formula-preview"] svg')).toBeTruthy();
            expect(shadow.querySelector('[data-action="save_formula_svg"]')).toBeTruthy();
        } else {
            expect(renderFormula).toHaveBeenCalledTimes(1);
            await vi.advanceTimersByTimeAsync(160);
            expect(renderFormula).toHaveBeenCalledTimes(scenario === 'edited' ? 2 : 1);
            if (scenario === 'edited') {
                expect(renderFormula).toHaveBeenLastCalledWith(expect.objectContaining({ source: 'y' }));
            }
        }
        controller.dispose();
    });

    it.each([
        ['protocol error', new ExportRenderHostError('PROTOCOL_ERROR', 'internal protocol details'), 'chatgptFormulaPreviewInvalidResult'],
        ['untyped render error', new Error('internal render details'), 'chatgptFormulaPreviewError'],
        ['overlong formula', null, 'chatgptFormulaPreviewTooLong'],
    ] as const)('shows a preview-specific message for %s', async (_scenario, error, message) => {
        const composer = document.createElement('textarea');
        composer.value = error ? '$x$' : `$${'x'.repeat(4001)}$`;
        document.body.append(composer);
        composer.setSelectionRange(composer.value.length, composer.value.length);
        const renderFormula = vi.fn().mockRejectedValue(error);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), { renderFormula });
        controller.init();
        composer.focus();
        composer.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
        await vi.advanceTimersByTimeAsync(160);

        const shadow = document.querySelector('[data-aimd-role="formula-composer-assistant"]')!.shadowRoot!;
        expect(shadow.querySelector('[data-role="formula-preview-status"][data-state="error"]')?.textContent).toBe(message);
        expect(shadow.querySelector('[data-action="retry-formula-preview"]')).toBeNull();
        expect(renderFormula).toHaveBeenCalledTimes(error ? 1 : 0);
        controller.dispose();
    });

    it('leaves plain Enter alone while disabled', () => {
        const composer = document.createElement('div');
        composer.id = 'prompt-textarea';
        composer.setAttribute('contenteditable', 'true');
        document.body.appendChild(composer);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.setInputEnhancementSettings({
            ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS,
            enabled: false,
        });
        controller.init();

        const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        composer.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(false);
    });

    it('prevents a host capture handler from sending plain Enter when newline is enabled', () => {
        const form = document.createElement('form');
        const composer = document.createElement('div');
        composer.id = 'prompt-textarea';
        composer.setAttribute('contenteditable', 'true');
        form.appendChild(composer);
        document.body.appendChild(form);
        const hostSend = vi.fn();
        form.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.defaultPrevented) hostSend();
        }, { capture: true });
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.setInputEnhancementSettings({ ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS, enterKeyNewline: true });
        controller.init();

        const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        composer.dispatchEvent(enter);

        expect(enter.defaultPrevented).toBe(true);
        expect(hostSend).not.toHaveBeenCalled();
        controller.dispose();
    });

    it('binds the current data-composer-markdown editor instead of another ProseMirror', () => {
        document.body.innerHTML = `<div class="ProseMirror" contenteditable="true"></div>
            <form><div class="ProseMirror" contenteditable="true" data-composer-markdown="" role="textbox"></div></form>`;
        const composer = document.querySelector<HTMLElement>('[data-composer-markdown]')!;
        const adapter = new ChatGPTAdapter();
        const hostSend = vi.fn();
        const onHostKeydown = (event: KeyboardEvent) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.defaultPrevented) hostSend();
        };
        document.addEventListener('keydown', onHostKeydown);
        const controller = new ChatGPTComposerEditingController(adapter);
        controller.setInputEnhancementSettings({ ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS, enterKeyNewline: true });
        controller.init();
        try {
            expect(adapter.getComposerInputElement()).toBe(composer);
            const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
            composer.dispatchEvent(enter);
            expect(enter.defaultPrevented).toBe(true);
            expect(hostSend).not.toHaveBeenCalled();
        } finally {
            controller.dispose();
            adapter.dispose();
            document.removeEventListener('keydown', onHostKeydown);
        }
    });

    it('yields Enter to an open host combobox and resumes newline editing when it collapses', () => {
        const host = document.createElement('div');
        host.setAttribute('role', 'combobox');
        host.setAttribute('aria-expanded', 'true');
        const composer = document.createElement('textarea');
        host.append(composer);
        document.body.append(host);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.setInputEnhancementSettings({ ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS, enterKeyNewline: true });
        controller.init();
        try {
            composer.focus();
            composer.value = 'Draft';
            const enter = () => composer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
            expect(enter()).toBe(true);
            expect(composer.value).toBe('Draft');
            host.setAttribute('aria-expanded', 'false');
            expect(enter()).toBe(false);
        } finally { controller.dispose(); }
    });

    it('does not convert plain Enter merely because list and bold authoring are enabled', () => {
        const composer = document.createElement('div');
        composer.id = 'prompt-textarea';
        composer.setAttribute('contenteditable', 'true');
        document.body.appendChild(composer);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.setInputEnhancementSettings({
            ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS,
            enterKeyNewline: false,
        });
        const shiftedEvents: KeyboardEvent[] = [];
        composer.addEventListener('keydown', (event) => {
            if (event.shiftKey) shiftedEvents.push(event);
        });
        controller.init();

        const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        composer.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(false);
        expect(shiftedEvents).toHaveLength(0);
    });

    it('intercepts Enter only inside an enabled list when ordinary Enter-newline is disabled', () => {
        const composer = document.createElement('textarea');
        composer.value = 'plain';
        composer.setSelectionRange(composer.value.length, composer.value.length);
        document.body.appendChild(composer);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.setInputEnhancementSettings({
            ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS,
            enterKeyNewline: false,
        });
        controller.init();

        const plainEnter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        composer.dispatchEvent(plainEnter);
        expect(plainEnter.defaultPrevented).toBe(false);

        composer.value = '1. first';
        composer.setSelectionRange(composer.value.length, composer.value.length);
        const listEnter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        composer.dispatchEvent(listEnter);

        expect(listEnter.defaultPrevented).toBe(true);
        expect(composer.value).toBe('1. first\n2. ');
    });

    it('keeps ordered, unordered, and bold capabilities independently configurable', () => {
        const composer = document.createElement('textarea');
        document.body.appendChild(composer);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.setInputEnhancementSettings({
            ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS,
            enterKeyNewline: false,
            boldShortcut: false,
            lists: { enabled: true, ordered: false, unordered: true },
        });
        controller.init();

        composer.value = '1. first';
        composer.setSelectionRange(composer.value.length, composer.value.length);
        const orderedEnter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        composer.dispatchEvent(orderedEnter);
        expect(orderedEnter.defaultPrevented).toBe(false);

        composer.value = '- first';
        composer.setSelectionRange(composer.value.length, composer.value.length);
        const unorderedEnter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        composer.dispatchEvent(unorderedEnter);
        expect(unorderedEnter.defaultPrevented).toBe(true);
        expect(composer.value).toBe('- first\n- ');

        composer.value = 'bold';
        composer.setSelectionRange(0, composer.value.length);
        const bold = new KeyboardEvent('keydown', {
            key: 'b',
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
        });
        composer.dispatchEvent(bold);
        expect(bold.defaultPrevented).toBe(false);
        expect(composer.value).toBe('bold');
    });

    it('continues a Markdown list through a native composer range edit', () => {
        const composer = document.createElement('div');
        composer.id = 'prompt-textarea';
        composer.setAttribute('contenteditable', 'true');
        composer.innerHTML = '<p>- first</p>';
        document.body.appendChild(composer);
        const paragraph = composer.firstElementChild;
        const restoreExecCommand = installNativeTextCommand(composer);

        try {
            expect(setContenteditablePlainTextSelection(composer, 7)).toBe(true);
            const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
            controller.init();

            const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
            composer.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(true);
            expect(parseContenteditableToPlainText(composer)).toBe('- first\n- ');
            expect(composer.firstElementChild).toBe(paragraph);
        } finally {
            restoreExecCommand();
        }
    });

    it('renumbers following ordered items through one textarea range edit on Enter', () => {
        const composer = document.createElement('textarea');
        composer.value = '1. first\n2. second';
        composer.setSelectionRange(8, 8);
        document.body.appendChild(composer);
        const setRangeText = vi.spyOn(composer, 'setRangeText');
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.init();

        const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        composer.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(true);
        expect(composer.value).toBe('1. first\n2. \n3. second');
        expect(composer.selectionStart).toBe(12);
        expect(setRangeText).toHaveBeenCalledTimes(1);
    });

    it('renumbers a blockquoted ordered list through the real composer key path', () => {
        const composer = document.createElement('textarea');
        composer.value = '> 1. first\n> 2. second';
        composer.setSelectionRange(10, 10);
        document.body.appendChild(composer);
        const setRangeText = vi.spyOn(composer, 'setRangeText');
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.init();

        const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        composer.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(true);
        expect(composer.value).toBe('> 1. first\n> 2. \n> 3. second');
        expect(setRangeText).toHaveBeenCalledTimes(1);
    });

    it('uses a plain newline instead of list markup inside a CommonMark code block', () => {
        const composer = document.createElement('textarea');
        composer.value = '1.     code';
        composer.setSelectionRange(composer.value.length, composer.value.length);
        document.body.appendChild(composer);
        const setRangeText = vi.spyOn(composer, 'setRangeText');
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.setInputEnhancementSettings({ ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS, enterKeyNewline: true });
        controller.init();

        const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        composer.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(true);
        expect(composer.value).toBe('1.     code\n');
        expect(setRangeText).not.toHaveBeenCalled();
    });

    it('renumbers ordered items in the ProseMirror composer without rebuilding its paragraph', () => {
        const composer = document.createElement('div');
        composer.id = 'prompt-textarea';
        composer.className = 'ProseMirror';
        composer.setAttribute('contenteditable', 'true');
        composer.innerHTML = '<p>1. first\n2. second</p>';
        document.body.appendChild(composer);
        const paragraph = composer.firstElementChild;
        const restoreExecCommand = installNativeTextCommand(composer);

        try {
            expect(setContenteditablePlainTextSelection(composer, 8)).toBe(true);
            const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
            controller.init();

            const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
            composer.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(true);
            expect(parseContenteditableToPlainText(composer)).toBe('1. first\n2. \n3. second');
            expect(composer.firstElementChild).toBe(paragraph);
        } finally {
            restoreExecCommand();
        }
    });

    it('falls back to a plain newline when a native list edit is rejected', () => {
        const composer = document.createElement('div');
        composer.setAttribute('contenteditable', 'true');
        composer.innerHTML = '<p>- first</p>';
        document.body.appendChild(composer);
        const realExecCommand = document.execCommand;
        (document as any).execCommand = vi.fn(() => false);
        const shiftedEvents: KeyboardEvent[] = [];
        composer.addEventListener('keydown', (event) => {
            if (event.shiftKey) shiftedEvents.push(event);
        });

        try {
            expect(setContenteditablePlainTextSelection(composer, 7)).toBe(true);
            const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
            controller.init();
            composer.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Enter',
                bubbles: true,
                cancelable: true,
            }));

            expect(parseContenteditableToPlainText(composer)).toBe('- first');
            expect(shiftedEvents).toHaveLength(1);
        } finally {
            (document as any).execCommand = realExecCommand;
        }
    });

    it('yields to an active IME even when its keydown lacks the composing flag', () => {
        const composer = document.createElement('textarea');
        document.body.append(composer);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.init();
        try {
            composer.value = '文字';
            composer.setSelectionRange(0, 2);
            composer.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
            const bold = () => composer.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true, cancelable: true }));
            expect(bold()).toBe(true);
            expect(composer.value).toBe('文字');
            composer.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
            expect(bold()).toBe(false);
            expect(composer.value).toBe('**文字**');
        } finally { controller.dispose(); }
    });

    it('wraps the current selection in visible bold markers with Cmd/Ctrl+B', () => {
        const composer = document.createElement('div');
        composer.id = 'prompt-textarea';
        composer.setAttribute('contenteditable', 'true');
        composer.innerHTML = '<p>hello world</p>';
        document.body.appendChild(composer);
        const restoreExecCommand = installNativeTextCommand(composer);

        try {
            expect(setContenteditablePlainTextSelection(composer, 6, 11)).toBe(true);
            const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
            controller.init();

            const event = new KeyboardEvent('keydown', {
                key: 'b',
                metaKey: true,
                bubbles: true,
                cancelable: true,
            });
            composer.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(true);
            expect(parseContenteditableToPlainText(composer)).toBe('hello **world**');
        } finally {
            restoreExecCommand();
        }
    });

    it('removes the entry and pauses every capability when availability is disabled', () => {
        const form = document.createElement('form');
        const buttonRow = document.createElement('span');
        const plus = document.createElement('button');
        const composer = document.createElement('textarea');
        plus.dataset.testid = 'composer-plus-btn';
        composer.value = '1. first';
        composer.setSelectionRange(composer.value.length, composer.value.length);
        buttonRow.appendChild(plus);
        form.append(buttonRow, composer);
        document.body.appendChild(form);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.setInputEnhancementSettings({
            ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS,
            available: false,
        });
        controller.init();

        expect(buttonRow.querySelector('[data-aimd-role="input-enhancement-button"]')).toBeNull();
        const disabledEnter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        composer.dispatchEvent(disabledEnter);
        expect(disabledEnter.defaultPrevented).toBe(false);

        controller.setInputEnhancementSettings(DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS);
        expect(buttonRow.querySelectorAll('[data-aimd-role="input-enhancement-button"]')).toHaveLength(0);
        const enabledEnter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        composer.dispatchEvent(enabledEnter);
        expect(enabledEnter.defaultPrevented).toBe(true);
        expect(composer.value).toBe('1. first\n2. ');
    });

    it('rebinds Enter without mounting a configuration button when ChatGPT replaces the observed hydration shell', async () => {
        const firstShell = document.createElement('section');
        const secondShell = document.createElement('section');
        const firstRoot = document.createElement('div');
        const secondRoot = document.createElement('div');
        const firstForm = document.createElement('form');
        const firstButtonRow = document.createElement('span');
        const firstPlus = document.createElement('button');
        const firstComposer = document.createElement('div');
        const secondForm = document.createElement('form');
        const secondButtonRow = document.createElement('span');
        const secondPlus = document.createElement('button');
        const secondComposer = document.createElement('div');
        firstPlus.dataset.testid = 'composer-plus-btn';
        firstComposer.id = 'prompt-textarea';
        firstComposer.setAttribute('contenteditable', 'true');
        secondPlus.dataset.testid = 'composer-plus-btn';
        secondComposer.id = 'prompt-textarea';
        secondComposer.setAttribute('contenteditable', 'true');
        firstButtonRow.appendChild(firstPlus);
        firstForm.append(firstButtonRow, firstComposer);
        firstRoot.appendChild(firstForm);
        firstShell.appendChild(firstRoot);
        secondButtonRow.appendChild(secondPlus);
        secondForm.append(secondButtonRow, secondComposer);
        secondRoot.appendChild(secondForm);
        secondShell.appendChild(secondRoot);
        document.body.appendChild(firstShell);

        let observerRoot: HTMLElement = firstRoot;
        let composer: HTMLElement = firstComposer;
        const adapter = {
            getComposerInputElement: () => composer,
            getObserverContainer: () => observerRoot,
        } as any;
        const controller = new ChatGPTComposerEditingController(adapter);
        controller.setInputEnhancementSettings({ ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS, enterKeyNewline: true });
        controller.init();

        const observer = FakeMutationObserver.instances[0]!;
        const selector = '[data-aimd-role="input-enhancement-button"]';
        expect(firstButtonRow.querySelectorAll(selector)).toHaveLength(0);
        controller.setInputEnhancementSettings({ ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS, enterKeyNewline: true });

        observerRoot = secondRoot;
        composer = secondComposer;
        firstShell.replaceWith(secondShell);
        observer.triggerMutationAt(document.body);
        await vi.advanceTimersByTimeAsync(200);

        const enter = new KeyboardEvent('keydown', {
            key: 'Enter',
            bubbles: true,
            cancelable: true,
        });
        secondComposer.dispatchEvent(enter);

        expect(enter.defaultPrevented).toBe(true);
        expect(firstButtonRow.querySelectorAll(selector)).toHaveLength(0);
        expect(secondButtonRow.querySelectorAll(selector)).toHaveLength(0);
        expect(secondPlus.nextElementSibling).toBeNull();
    });

    it('converts plain Enter in contenteditable composer into native Shift+Enter events', () => {
        const composer = document.createElement('div');
        composer.id = 'prompt-textarea';
        composer.setAttribute('contenteditable', 'true');
        document.body.appendChild(composer);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.setInputEnhancementSettings({ ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS, enterKeyNewline: true });
        const shiftedEvents: string[] = [];
        composer.addEventListener('keydown', (event) => {
            if ((event as KeyboardEvent).shiftKey) shiftedEvents.push('keydown');
        });
        composer.addEventListener('keypress', (event) => {
            if ((event as KeyboardEvent).shiftKey) shiftedEvents.push('keypress');
        });
        composer.addEventListener('keyup', (event) => {
            if ((event as KeyboardEvent).shiftKey) shiftedEvents.push('keyup');
        });
        controller.init();

        const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        composer.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(true);
        expect(shiftedEvents).toEqual(['keydown', 'keypress', 'keyup']);
    });

    it('does not convert Shift/Alt Enter or composing Enter', () => {
        const composer = document.createElement('div');
        composer.id = 'prompt-textarea';
        composer.setAttribute('contenteditable', 'true');
        document.body.appendChild(composer);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.init();

        const shiftEnter = new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true });
        const altEnter = new KeyboardEvent('keydown', { key: 'Enter', altKey: true, bubbles: true, cancelable: true });
        const composingEnter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true });
        composer.dispatchEvent(shiftEnter);
        composer.dispatchEvent(altEnter);
        composer.dispatchEvent(composingEnter);

        expect(shiftEnter.defaultPrevented).toBe(false);
        expect(altEnter.defaultPrevented).toBe(false);
        expect(composingEnter.defaultPrevented).toBe(false);
    });

    it('sends with Cmd/Ctrl+Enter by dispatching native plain Enter', async () => {
        const composer = document.createElement('div');
        composer.id = 'prompt-textarea';
        composer.setAttribute('contenteditable', 'true');
        document.body.appendChild(composer);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        const nativeEnterEvents: KeyboardEvent[] = [];
        composer.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                nativeEnterEvents.push(event);
            }
        });
        controller.init();

        const event = new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true, cancelable: true });
        composer.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(true);
        expect(armChatGPTSendPositionRestore).toHaveBeenCalledTimes(1);
        expect(nativeEnterEvents).toHaveLength(1);
        expect(nativeEnterEvents[0]!.defaultPrevented).toBe(false);

        await vi.advanceTimersByTimeAsync(50);
    });

    it('does not intercept the bold shortcut during IME composition', () => {
        const composer = document.createElement('div');
        composer.setAttribute('contenteditable', 'true');
        composer.textContent = '输入中';
        document.body.appendChild(composer);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.init();

        const event = new KeyboardEvent('keydown', {
            key: 'b',
            metaKey: true,
            isComposing: true,
            bubbles: true,
            cancelable: true,
        });
        composer.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(false);
        expect(composer.textContent).toBe('输入中');
    });

    it('inserts a newline into textarea fallback composers', () => {
        const composer = document.createElement('textarea');
        composer.value = 'hello world';
        composer.selectionStart = 5;
        composer.selectionEnd = 5;
        document.body.appendChild(composer);
        const inputSpy = vi.fn();
        const changeSpy = vi.fn();
        composer.addEventListener('input', inputSpy);
        composer.addEventListener('change', changeSpy);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.setInputEnhancementSettings({ ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS, enterKeyNewline: true });
        controller.init();

        const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        composer.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(true);
        expect(composer.value).toBe('hello\n world');
        expect(composer.selectionStart).toBe(6);
        expect(inputSpy).toHaveBeenCalledTimes(1);
        expect(changeSpy).toHaveBeenCalledTimes(1);
    });

    it('rebinds when ChatGPT replaces the composer element', async () => {
        const firstForm = document.createElement('form');
        const firstRow = document.createElement('span');
        const firstPlus = document.createElement('button');
        const first = document.createElement('div');
        firstPlus.dataset.testid = 'composer-plus-btn';
        first.id = 'prompt-textarea';
        first.setAttribute('contenteditable', 'true');
        firstRow.appendChild(firstPlus);
        firstForm.append(firstRow, first);
        const secondForm = document.createElement('form');
        const secondRow = document.createElement('span');
        const secondPlus = document.createElement('button');
        const second = document.createElement('div');
        secondPlus.dataset.testid = 'composer-plus-btn';
        second.id = 'prompt-textarea';
        second.setAttribute('contenteditable', 'true');
        secondRow.appendChild(secondPlus);
        secondForm.append(secondRow, second);
        const inputRef = { current: first as HTMLElement | null };
        document.body.appendChild(firstForm);
        const controller = new ChatGPTComposerEditingController(createAdapter(inputRef));
        controller.setInputEnhancementSettings({ ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS, enterKeyNewline: true });
        controller.init();

        inputRef.current = second;
        firstForm.replaceWith(secondForm);
        FakeMutationObserver.instances[0]!.trigger();
        await vi.advanceTimersByTimeAsync(200);

        const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        second.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(true);
        expect(firstRow.querySelectorAll('[data-aimd-role="input-enhancement-button"]')).toHaveLength(0);
        expect(secondRow.querySelectorAll('[data-aimd-role="input-enhancement-button"]')).toHaveLength(0);
        expect(secondPlus.nextElementSibling).toBeNull();
    });

    it('removes a list marker as one unit on Backspace at the item body', () => {
        const composer = document.createElement('textarea');
        composer.value = '  12. item';
        composer.setSelectionRange(6, 6);
        document.body.appendChild(composer);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.init();

        const event = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
        composer.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(true);
        expect(composer.value).toBe('  item');
        expect(composer.selectionStart).toBe(2);
    });

    it('uses two native Backspace edits to outdent then join a middle ordered item', () => {
        const composer = document.createElement('textarea');
        composer.value = '1. one\n2. two\n3. three';
        composer.setSelectionRange(10, 10);
        document.body.appendChild(composer);
        const setRangeText = vi.spyOn(composer, 'setRangeText');
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.init();

        const first = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
        composer.dispatchEvent(first);

        expect(first.defaultPrevented).toBe(true);
        expect(composer.value).toBe('1. one\n   two\n2. three');
        expect(composer.selectionStart).toBe(10);
        expect(setRangeText).toHaveBeenCalledTimes(1);

        const second = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
        composer.dispatchEvent(second);

        expect(second.defaultPrevented).toBe(true);
        expect(composer.value).toBe('1. onetwo\n2. three');
        expect(composer.selectionStart).toBe(6);
        expect(setRangeText).toHaveBeenCalledTimes(2);
    });

    it('leaves ordered-list Backspace to the host during IME and modified deletion', () => {
        const composer = document.createElement('textarea');
        composer.value = '1. one\n2. two\n3. three';
        composer.setSelectionRange(10, 10);
        document.body.appendChild(composer);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.init();

        const composing = new KeyboardEvent('keydown', {
            key: 'Backspace',
            bubbles: true,
            cancelable: true,
            isComposing: true,
        });
        const legacyIme = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
        Object.defineProperty(legacyIme, 'keyCode', { value: 229 });
        const modified = new KeyboardEvent('keydown', {
            key: 'Backspace',
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
        });
        composer.dispatchEvent(composing);
        composer.dispatchEvent(legacyIme);
        composer.dispatchEvent(modified);

        expect(composing.defaultPrevented).toBe(false);
        expect(legacyIme.defaultPrevented).toBe(false);
        expect(modified.defaultPrevented).toBe(false);
        expect(composer.value).toBe('1. one\n2. two\n3. three');
    });

    it('does not consume ordered-list Backspace when the native edit is rejected unchanged', () => {
        const composer = document.createElement('div');
        composer.setAttribute('contenteditable', 'true');
        composer.innerHTML = '<p>1. one\n2. two\n3. three</p>';
        document.body.appendChild(composer);
        const realExecCommand = document.execCommand;
        (document as any).execCommand = vi.fn(() => false);

        try {
            expect(setContenteditablePlainTextSelection(composer, 10)).toBe(true);
            const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
            controller.init();

            const event = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
            composer.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(false);
            expect(parseContenteditableToPlainText(composer)).toBe('1. one\n2. two\n3. three');
        } finally {
            (document as any).execCommand = realExecCommand;
        }
    });

    it('uses the same two-step ordered-list Backspace behavior in a ProseMirror fixture', () => {
        const composer = document.createElement('div');
        composer.id = 'prompt-textarea';
        composer.className = 'ProseMirror';
        composer.setAttribute('contenteditable', 'true');
        composer.innerHTML = '<p>1. one\n2. two\n3. three</p>';
        document.body.appendChild(composer);
        const paragraph = composer.firstElementChild;
        const restoreExecCommand = installNativeTextCommand(composer);

        try {
            expect(setContenteditablePlainTextSelection(composer, 10)).toBe(true);
            const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
            controller.init();

            const first = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
            composer.dispatchEvent(first);
            expect(first.defaultPrevented).toBe(true);
            expect(parseContenteditableToPlainText(composer)).toBe('1. one\n   two\n2. three');
            expect(composer.firstElementChild).toBe(paragraph);

            const second = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
            composer.dispatchEvent(second);
            expect(second.defaultPrevented).toBe(true);
            expect(parseContenteditableToPlainText(composer)).toBe('1. onetwo\n2. three');
            expect(composer.firstElementChild).toBe(paragraph);
            expect(document.execCommand).toHaveBeenCalledTimes(2);
        } finally {
            restoreExecCommand();
        }
    });

    it('renumbers a contiguous ordered block when a complete middle line is deleted', () => {
        const composer = document.createElement('textarea');
        composer.value = '1. one\n2. two\n3. three\n4. four';
        composer.setSelectionRange(7, 14);
        document.body.appendChild(composer);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.init();

        const event = new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true });
        composer.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(true);
        expect(composer.value).toBe('1. one\n2. three\n3. four');
    });

    it('opens formula-only completion, previews with MathJax, and inserts a snippet with tab stops', async () => {
        const composer = document.createElement('textarea');
        composer.value = '$\\fra';
        composer.setSelectionRange(composer.value.length, composer.value.length);
        document.body.appendChild(composer);
        const renderFormula = vi.fn(async ({ source, displayMode }: { source: string; displayMode: boolean }) => ({
            source,
            displayMode,
            fontSizePx: 36,
            width: 72,
            height: 36,
            viewBox: '0 0 72 36',
            svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 36"><path d="M0 0h1v1z"/></svg>',
        }));
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), {
            loadFormulaSnippets: async () => ({
                version: 1,
                source: { project: 'LaTeX Workshop', commit: 'fixed', license: 'MIT' },
                items: [{
                    id: 'frac',
                    label: '\\frac',
                    insertText: '\\frac{${1:a}}{${2:b}}$0',
                    detail: 'fraction',
                    category: 'structure',
                    priority: 100,
                }],
            }),
            renderFormula,
        });
        controller.init();
        composer.focus();

        composer.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: 'a' }));
        await vi.advanceTimersByTimeAsync(160);
        await Promise.resolve();
        await Promise.resolve();

        const host = document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]');
        expect(host?.hidden).toBe(false);
        expect(host?.shadowRoot?.querySelector('[data-role="formula-suggestion"]')?.textContent).toContain('\\frac');
        expect(host?.shadowRoot?.textContent).toMatch(/@media \(max-height: 360px\)\s*\{\s*\.formula-assistant\s*\{[^}]*overflow-y: auto/);
        expect(renderFormula).toHaveBeenCalledWith(expect.objectContaining({ source: '\\fra', displayMode: false }));

        const suggestions = host!.shadowRoot!.querySelector<HTMLElement>('.composer-suggestion-list')!;
        const row = suggestions.querySelector<HTMLElement>('[data-role="formula-suggestion"]')!;
        Object.defineProperties(suggestions, { clientHeight: { value: 80 }, scrollHeight: { value: 300 } });
        vi.spyOn(suggestions, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 80));
        vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 130, 100, 40));
        composer.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true, cancelable: true}));
        expect(suggestions.scrollTop).toBe(90);

        for (const keys of [{ key: 'ArrowDown', shiftKey: true }, { key: 'Tab', ctrlKey: true }, { key: 'Tab', shiftKey: true }]) {
            const modified = new KeyboardEvent('keydown', { ...keys, bubbles: true, cancelable: true });
            composer.dispatchEvent(modified);
            expect(modified.defaultPrevented).toBe(false);
            expect(composer.value).toBe('$\\fra');
        }
        const insert = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
        composer.dispatchEvent(insert);
        expect(insert.defaultPrevented).toBe(true);
        expect(composer.value).toBe('$\\frac{a}{b}');
        expect([composer.selectionStart, composer.selectionEnd]).toEqual([7, 8]);
        expect(host!.shadowRoot!.querySelector('.formula-assistant')!.hasAttribute('inert')).toBe(false);
        await vi.advanceTimersByTimeAsync(300);
        expect(host!.hidden).toBe(false);
        expect(renderFormula).toHaveBeenLastCalledWith(expect.objectContaining({ source: '\\frac{a}{b}' }));
        expect(host!.shadowRoot!.querySelector('[data-role="formula-suggestion"]')).toBeNull();

        const nextTabStop = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
        composer.dispatchEvent(nextTabStop);
        expect([composer.selectionStart, composer.selectionEnd]).toEqual([10, 11]);
        controller.dispose();
    });

    it('dismisses the formula assistant through the real composer trigger path after a complete outside click', async () => {
        const composer = document.createElement('textarea');
        composer.value = '$x';
        composer.setSelectionRange(composer.value.length, composer.value.length);
        const outside = document.createElement('button');
        document.body.append(composer, outside);
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), {
            renderFormula: async () => ({
                source: 'x',
                displayMode: false,
                fontSizePx: 36,
                width: 30,
                height: 20,
                viewBox: '0 0 30 20',
                svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"></svg>',
            }),
        });
        controller.setInputEnhancementSettings({
            ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS,
            formulaSuggestions: false,
            formulaPreview: true,
        });
        controller.init();
        composer.focus();
        composer.dispatchEvent(new Event('input', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(160);
        await Promise.resolve();
        await Promise.resolve();

        const host = document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')!;
        const root = host.shadowRoot!.querySelector<HTMLElement>('.formula-assistant')!;
        outside.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }));
        expect(root.dataset.motionState).not.toBe('closing');

        outside.dispatchEvent(new Event('click', { bubbles: true, composed: true }));
        expect(root.dataset.motionState).toBe('closing');
        root.dispatchEvent(new Event('animationend'));
        expect(host.hidden).toBe(true);
        controller.dispose();
    });

    it('does not open formula completion for the same backslash token outside math', async () => {
        const composer = document.createElement('textarea');
        composer.value = '\\fra';
        composer.setSelectionRange(composer.value.length, composer.value.length);
        document.body.appendChild(composer);
        const loadFormulaSnippets = vi.fn(async () => ({
            version: 1 as const,
            source: { project: 'x', commit: 'x', license: 'MIT' },
            items: [],
        }));
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), { loadFormulaSnippets });
        controller.init();
        composer.focus();
        composer.dispatchEvent(new Event('input', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(160);

        expect(loadFormulaSnippets).not.toHaveBeenCalled();
        expect(document.querySelector('[data-aimd-role="formula-composer-assistant"]')).toBeNull();
        controller.dispose();
    });

    it('shows formula suggestions without invoking the preview renderer when preview is disabled', async () => {
        const composer = document.createElement('textarea');
        composer.value = '$\\fra';
        composer.setSelectionRange(composer.value.length, composer.value.length);
        document.body.appendChild(composer);
        const renderFormula = vi.fn();
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), {
            loadFormulaSnippets: async () => ({
                version: 1,
                source: { project: 'LaTeX Workshop', commit: 'fixed', license: 'MIT' },
                items: [{
                    id: 'frac',
                    label: '\\frac',
                    insertText: '\\frac{$1}{$2}',
                    detail: 'fraction',
                    category: 'structure',
                    priority: 100,
                }],
            }),
            renderFormula,
        });
        controller.setInputEnhancementSettings({
            ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS,
            formulaSuggestions: true,
            formulaPreview: false,
        });
        controller.init();
        composer.focus();

        composer.dispatchEvent(new Event('input', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(160);
        await Promise.resolve();
        await Promise.resolve();

        const shadow = document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')?.shadowRoot;
        expect(shadow?.querySelector('[data-role="formula-suggestion"]')).not.toBeNull();
        expect(shadow?.querySelector('[data-role="formula-preview"]')).toBeNull();
        expect(renderFormula).not.toHaveBeenCalled();
        controller.dispose();
    });

    it('renders a formula preview without loading snippets when suggestions are disabled', async () => {
        const composer = document.createElement('textarea');
        composer.value = '$x';
        composer.setSelectionRange(composer.value.length, composer.value.length);
        document.body.appendChild(composer);
        const loadFormulaSnippets = vi.fn();
        const renderFormula = vi.fn(async (options) => ({
            source: 'x',
            displayMode: false,
            fontSizePx: options.fontSizePx,
            width: 30,
            height: 20,
            viewBox: '0 0 30 20',
            svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"></svg>',
        }));
        const runFormulaAssetAction = vi.fn(async () => ({ ok: true as const, status: 'saved' as const }));
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), {
            loadFormulaSnippets,
            renderFormula,
            runFormulaAssetAction,
        });
        controller.setInputEnhancementSettings({
            ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS,
            formulaSuggestions: false,
            formulaPreview: true,
        });
        controller.setFormulaAssetFontSize(48);
        controller.init();
        composer.focus();

        composer.dispatchEvent(new Event('input', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(160);
        await Promise.resolve();
        await Promise.resolve();

        const shadow = document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')?.shadowRoot;
        expect(shadow?.querySelector('[data-role="formula-preview"]')).not.toBeNull();
        expect(shadow?.querySelector('[data-role="formula-suggestion"]')).toBeNull();
        expect(loadFormulaSnippets).not.toHaveBeenCalled();
        expect(renderFormula).toHaveBeenCalledOnce();
        expect(renderFormula).toHaveBeenCalledWith(expect.objectContaining({fontSizePx:48}));
        const exportButton = shadow!.querySelector<HTMLButtonElement>('[data-action="save_formula_svg"]')!;
        exportButton.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true, cancelable: true }));
        exportButton.click();
        await Promise.resolve();
        expect(runFormulaAssetAction).toHaveBeenCalledWith(expect.objectContaining({
            action: 'save_svg', source: { kind: 'tex', value: 'x', confidence: 'authoritative' }, fontSizePx: 48,
        }));

        const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        composer.dispatchEvent(escape);
        await vi.advanceTimersByTimeAsync(250);

        expect(escape.defaultPrevented).toBe(true);
        expect(document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')?.hidden).toBe(true);
        controller.dispose();
    });

    it('refreshes an open formula preview within one short coalescing window', async () => {
        const composer = document.createElement('div');
        composer.setAttribute('contenteditable', 'true');
        document.body.append(composer);
        const renderFormula = vi.fn(async options => ({
            source: options.source, displayMode: false, fontSizePx: 36,
            width: 30, height: 20, viewBox: '0 0 30 20',
            svg: '<svg xmlns="http://www.w3.org/2000/svg"/>',
        }));
        const adapter = createAdapter({ current: composer });
        const readComposer = vi.spyOn(adapter, 'getComposerInputElement');
        const controller = new ChatGPTComposerEditingController(adapter, { renderFormula });
        const typeFormula = (source: string, key: string, release = true) => {
            composer.textContent = `$${source}$`;
            setContenteditablePlainTextSelection(composer, source.length + 1, source.length + 1);
            composer.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: key }));
            if (release) composer.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key }));
        };
        controller.init();
        composer.focus();
        typeFormula('x', 'x');
        await vi.advanceTimersByTimeAsync(119);
        expect(renderFormula).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(renderFormula).toHaveBeenCalledOnce();

        typeFormula('xy', 'y');
        await vi.advanceTimersByTimeAsync(10);
        typeFormula('xyz', 'z', false);
        expect(renderFormula).toHaveBeenCalledOnce();
        await vi.advanceTimersByTimeAsync(6);
        expect(renderFormula).toHaveBeenCalledTimes(2);
        expect(renderFormula).toHaveBeenLastCalledWith(expect.objectContaining({ source: 'xyz' }));

        const host = document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')!;
        expect(host.shadowRoot?.querySelector('[data-role="formula-preview"] svg')).toBeTruthy();
        readComposer.mockClear();
        composer.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'z' }));
        await vi.advanceTimersByTimeAsync(160);
        expect(readComposer).not.toHaveBeenCalled();

        setContenteditablePlainTextSelection(composer, 1, 1);
        composer.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'Home' }));
        await vi.advanceTimersByTimeAsync(16);
        expect(readComposer).toHaveBeenCalledOnce();
        expect(renderFormula).toHaveBeenCalledTimes(2);
        controller.dispose();
    });

    it.each(['Escape', 'composition', 'caret exit'] as const)('cancels a queued open-preview update on %s', async interruption => {
        const composer = document.createElement('textarea');
        composer.value = '$x$ text';
        composer.setSelectionRange(2, 2);
        document.body.append(composer);
        const renderFormula = vi.fn(async options => ({
            source: options.source, displayMode: false, fontSizePx: 36,
            width: 30, height: 20, viewBox: '0 0 30 20',
            svg: '<svg xmlns="http://www.w3.org/2000/svg"/>',
        }));
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), { renderFormula });
        controller.init();
        composer.focus();
        await vi.advanceTimersByTimeAsync(120);
        expect(renderFormula).toHaveBeenCalledOnce();

        composer.value = '$xy$ text';
        composer.setSelectionRange(3, 3);
        composer.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: 'y' }));
        if (interruption === 'Escape') {
            composer.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' }));
            composer.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'Escape' }));
        } else if (interruption === 'composition') {
            composer.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
            composer.dispatchEvent(new InputEvent('input', {
                bubbles: true, inputType: 'insertCompositionText', data: '中', isComposing: true,
            }));
        } else {
            composer.setSelectionRange(composer.value.length, composer.value.length);
            composer.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'End' }));
        }

        await vi.advanceTimersByTimeAsync(500);
        expect(renderFormula).toHaveBeenCalledOnce();
        expect(document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')?.hidden).toBe(true);
        if (interruption === 'composition') {
            composer.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
            await vi.advanceTimersByTimeAsync(119);
            expect(renderFormula).toHaveBeenCalledOnce();
            await vi.advanceTimersByTimeAsync(1);
            expect(renderFormula).toHaveBeenLastCalledWith(expect.objectContaining({ source: 'xy' }));
        }
        controller.dispose();
    });

    it('coalesces 100 input events, reuses the SVG on caret movement, and blocks stale export during debounce', async () => {
        const composer = document.createElement('textarea');
        document.body.appendChild(composer);
        const renderFormula = vi.fn(async (options) => ({
            source: options.source, displayMode: false, fontSizePx: 36,
            width: 30, height: 20, viewBox: '0 0 30 20',
            svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"/>',
        }));
        const runFormulaAssetAction = vi.fn(async () => ({ ok: true as const, status: 'saved' as const }));
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), { renderFormula, runFormulaAssetAction });
        controller.init();
        composer.focus();
        for (let index = 0; index < 100; index++) {
            composer.value = `$x+${index}`;
            composer.setSelectionRange(composer.value.length, composer.value.length);
            composer.dispatchEvent(new Event('input', { bubbles: true }));
            await vi.advanceTimersByTimeAsync(5);
        }
        expect(renderFormula).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(160);
        expect(renderFormula).toHaveBeenCalledOnce();
        const shadow = document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')!.shadowRoot!;
        const svg = shadow.querySelector('svg');
        composer.dispatchEvent(new Event('keyup', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(160);
        expect(renderFormula).toHaveBeenCalledOnce();
        expect(shadow.querySelector('svg')).toBe(svg);
        composer.value = '$y';
        composer.setSelectionRange(2, 2);
        composer.dispatchEvent(new Event('input', { bubbles: true }));
        const button = shadow.querySelector<HTMLButtonElement>('[data-action="save_formula_svg"]')!;
        expect(button.disabled).toBe(true);
        button.click();
        expect(runFormulaAssetAction).not.toHaveBeenCalled();
        controller.dispose();
    });

    it('suppresses a delayed export error after the composer controller is disposed', async () => {
        const composer = document.createElement('textarea');
        composer.value = '$x';
        composer.setSelectionRange(2, 2);
        document.body.appendChild(composer);
        let rejectExport!: (error: Error) => void;
        const runFormulaAssetAction = vi.fn(() => new Promise<any>((_resolve, reject) => { rejectExport = reject; }));
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), {
            renderFormula: async () => ({ source: 'x', displayMode: false, fontSizePx: 36, width: 30, height: 20, viewBox: '0 0 30 20', svg: '<svg xmlns="http://www.w3.org/2000/svg"/>' }),
            runFormulaAssetAction,
        });
        controller.init();
        composer.focus();
        composer.dispatchEvent(new Event('input', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(160);
        document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')!.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="save_formula_svg"]')!.click();
        expect(runFormulaAssetAction).toHaveBeenCalledOnce();
        controller.dispose();
        rejectExport(new Error('Renderer disconnected'));
        await vi.advanceTimersByTimeAsync(0);
        expect(showToast).not.toHaveBeenCalled();
    });

    it('invalidates an older font-size render before the settings refresh timer runs', async () => {
        const composer = document.createElement('textarea');
        composer.value = '$x';
        composer.setSelectionRange(2, 2);
        document.body.appendChild(composer);
        let complete!: (asset: any) => void;
        const asset = (fontSizePx: number) => ({ source: 'x', displayMode: false, fontSizePx, width: 30, height: 20, viewBox: '0 0 30 20', svg: '<svg xmlns="http://www.w3.org/2000/svg"/>' });
        const renderFormula = vi.fn().mockImplementationOnce(() => new Promise(resolve => { complete = resolve; })).mockResolvedValue(asset(48));
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), { renderFormula, runFormulaAssetAction: vi.fn() });
        controller.init();
        composer.focus();
        composer.dispatchEvent(new Event('input', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(120);
        controller.setFormulaAssetFontSize(48);
        complete(asset(36));
        for (let index = 0; index < 6; index++) await Promise.resolve();
        const shadow = document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')!.shadowRoot!;
        expect(shadow.querySelector('[data-action="save_formula_svg"]')).toBeNull();
        await vi.advanceTimersByTimeAsync(0);
        expect(renderFormula).toHaveBeenLastCalledWith(expect.objectContaining({ fontSizePx: 48 }));
        controller.dispose();
    });

    it('does not schedule formula work when both formula capabilities are disabled', async () => {
        const composer = document.createElement('textarea');
        composer.value = '$\\fra';
        composer.setSelectionRange(composer.value.length, composer.value.length);
        document.body.appendChild(composer);
        const loadFormulaSnippets = vi.fn();
        const renderFormula = vi.fn();
        const prewarmFormula = vi.fn();
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), {
            loadFormulaSnippets,
            renderFormula,
            prewarmFormula,
        });
        controller.setInputEnhancementSettings({
            ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS,
            formulaSuggestions: false,
            formulaPreview: false,
        });
        controller.init();

        composer.dispatchEvent(new Event('input', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(200);

        expect(loadFormulaSnippets).not.toHaveBeenCalled();
        expect(renderFormula).not.toHaveBeenCalled();
        expect(prewarmFormula).not.toHaveBeenCalled();
        expect(document.querySelector('[data-aimd-role="formula-composer-assistant"]')).toBeNull();
        controller.dispose();
    });

    it('ignores pointer dwell and previews only after the caret enters the formula', async () => {
        const composer = document.createElement('div');
        composer.setAttribute('contenteditable', 'true');
        composer.innerHTML = '<p>Before $x+y$ after</p>';
        document.body.appendChild(composer);
        const textNode = composer.querySelector('p')!.firstChild!;
        Object.defineProperty(document, 'caretPositionFromPoint', {
            configurable: true,
            value: vi.fn(() => ({ offsetNode: textNode, offset: 9 })),
        });
        expect(setContenteditablePlainTextSelection(composer, 0)).toBe(true);
        const renderFormula = vi.fn(async ({ source, displayMode }: { source: string; displayMode: boolean }) => ({
            source,
            displayMode,
            fontSizePx: 36,
            width: 30,
            height: 20,
            viewBox: '0 0 30 20',
            svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"></svg>',
        }));
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), { renderFormula });
        controller.init();

        composer.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 120, clientY: 220 }));
        await vi.advanceTimersByTimeAsync(160);
        await Promise.resolve();
        await Promise.resolve();

        expect(renderFormula).not.toHaveBeenCalled();
        composer.focus();
        expect(setContenteditablePlainTextSelection(composer, 9)).toBe(true);
        composer.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(160);
        expect(renderFormula).toHaveBeenCalledWith(expect.objectContaining({ source: 'x+y', displayMode: false }));
        expect(document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')?.hidden).toBe(false);
        expect(window.getSelection()?.isCollapsed).toBe(true);
        controller.dispose();
        delete (document as any).caretPositionFromPoint;
    });

    it('ignores a stale formula render that completes after a newer preview', async () => {
        const composer = document.createElement('textarea');
        composer.value = '$x';
        composer.setSelectionRange(2, 2);
        document.body.appendChild(composer);
        let resolveFirst!: (asset: any) => void;
        let resolveSecond!: (asset: any) => void;
        const first = new Promise<any>((resolve) => { resolveFirst = resolve; });
        const second = new Promise<any>((resolve) => { resolveSecond = resolve; });
        const renderFormula = vi.fn()
            .mockReturnValueOnce(first)
            .mockReturnValueOnce(second);
        const asset = (source: string, id: string) => ({
            source,
            displayMode: false,
            fontSizePx: 36,
            width: 30,
            height: 20,
            viewBox: '0 0 30 20',
            svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><path id="${id}" d="M0 0h1v1z"/></svg>`,
        });
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }), {
            renderFormula,
            prewarmFormula: vi.fn(),
        });
        controller.init();
        composer.focus();

        composer.dispatchEvent(new Event('input', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(120);
        composer.value = '$y';
        composer.setSelectionRange(2, 2);
        composer.dispatchEvent(new Event('input', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(120);

        expect(renderFormula).toHaveBeenCalledTimes(1);
        resolveFirst(asset('x', 'stale-preview'));
        await vi.advanceTimersByTimeAsync(0);
        expect(renderFormula).toHaveBeenCalledTimes(2);
        resolveSecond(asset('y', 'new-preview'));
        await Promise.resolve();
        await Promise.resolve();

        const shadow = document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')?.shadowRoot;
        expect(shadow?.querySelector('#new-preview')).not.toBeNull();
        expect(shadow?.querySelector('#stale-preview')).toBeNull();
        controller.dispose();
    });
});


describe('Removed composer enhancement entry', () => {
    it('keeps the official composer action and never mounts the removed enhancement button', () => {
        document.body.innerHTML='<form><textarea id="input"></textarea><div><span><button data-testid="composer-plus-btn">+</button></span></div></form>';
        const composer=document.querySelector<HTMLTextAreaElement>('#input')!;
        const controller = new ChatGPTComposerEditingController(createAdapter({ current: composer }));
        controller.init();
        expect(document.querySelector('[data-aimd-role="composer-input-enhancement-chip"]')).toBeNull();
        expect(document.querySelector('[data-testid="composer-plus-btn"]')).toBeTruthy();
        controller.dispose();
    });
});
