import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatGPTAdapter } from '@/drivers/content/adapters/sites/chatgpt';
import { ChatGPTComposerEditingController } from '@/ui/content/controllers/ChatGPTComposerEditingController';
import { ChatGPTPromptAutocompleteController } from '@/ui/content/controllers/ChatGPTPromptAutocompleteController';
import {
    ChatGPTComposerBindingSource,
    type ChatGPTComposerInput,
} from '@/ui/content/controllers/ChatGPTComposerBindingSource';

class FakeMutationObserver {
    static instances: FakeMutationObserver[] = [];
    callback: MutationCallback;
    observe = vi.fn();
    disconnect = vi.fn();

    constructor(callback: MutationCallback) {
        this.callback = callback;
        FakeMutationObserver.instances.push(this);
    }

    trigger(records: MutationRecord[] = []): void {
        this.callback(records, this as unknown as MutationObserver);
    }
}

describe('ChatGPTComposerBindingSource', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        FakeMutationObserver.instances = [];
        vi.stubGlobal('MutationObserver', FakeMutationObserver);
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        document.body.innerHTML = '';
    });

    it('shares one host lookup between editing and prompts on initial bind and after SPA replacement', async () => {
        document.body.innerHTML = '<form><textarea name="prompt-textarea"></textarea></form>';
        const input = document.querySelector('textarea')!;
        const adapter = new ChatGPTAdapter();
        const readInput = vi.spyOn(adapter, 'getComposerInputElement');
        const source = new ChatGPTComposerBindingSource(() => adapter.getComposerInputElement());
        const editing = new ChatGPTComposerEditingController(adapter, { bindingSource: source });
        const prompts = new ChatGPTPromptAutocompleteController(adapter, {
            listPrompts: vi.fn(), recordUse: vi.fn(), savePrompt: vi.fn(), deletePrompt: vi.fn(), restoreDefaults: vi.fn(),
        }, source);
        try {
            editing.init();
            prompts.init();
            expect(readInput).toHaveBeenCalledOnce();
            expect(FakeMutationObserver.instances).toHaveLength(1);
            const observer = FakeMutationObserver.instances[0]!;
            readInput.mockClear();
            const replacement = input.cloneNode() as HTMLTextAreaElement;
            const attached = vi.spyOn(replacement, 'addEventListener');
            const removed = vi.spyOn(input, 'removeEventListener');
            input.replaceWith(replacement);
            observer.trigger();
            observer.trigger();
            await vi.advanceTimersByTimeAsync(32);
            expect(readInput).toHaveBeenCalledOnce();
            expect(attached.mock.calls.filter(([type]) => type === 'input')).toHaveLength(2);
            expect(removed.mock.calls.filter(([type]) => type === 'input')).toHaveLength(2);

            observer.trigger();
            prompts.dispose();
            expect(observer.disconnect).not.toHaveBeenCalled();
            editing.dispose();
            expect(observer.disconnect).toHaveBeenCalledOnce();
            await vi.advanceTimersByTimeAsync(32);
            expect(readInput).toHaveBeenCalledOnce();
        } finally {
            prompts.dispose();
            editing.dispose();
        }
    });

    it('does not rebind for mutations unrelated to the current composer', async () => {
        const composer = document.createElement('div');
        composer.id = 'prompt-textarea';
        document.body.appendChild(composer);
        const unrelated = document.createElement('article');
        document.body.appendChild(unrelated);
        const readInput = vi.fn(() => composer as ChatGPTComposerInput);
        const source = new ChatGPTComposerBindingSource(readInput);
        const unsubscribe = source.subscribe(() => undefined);
        const initialCalls = readInput.mock.calls.length;

        FakeMutationObserver.instances[0]!.trigger([{
            type: 'childList',
            target: unrelated,
            addedNodes: [],
            removedNodes: [],
        } as unknown as MutationRecord]);
        await vi.advanceTimersByTimeAsync(32);

        expect(readInput).toHaveBeenCalledTimes(initialCalls);
        unsubscribe();
        source.dispose();
    });

    it('does not transfer an unfinished IME composition to the new composer', async () => {
        const first = document.createElement('textarea');
        const next = document.createElement('textarea');
        document.body.append(first);
        const adapter = new ChatGPTAdapter();
        vi.spyOn(adapter, 'getComposerInputElement').mockImplementation(() => document.querySelector('textarea'));
        vi.spyOn(adapter, 'getComposerKind').mockReturnValue('textarea');
        const source = new ChatGPTComposerBindingSource(() => adapter.getComposerInputElement());
        const renderFormula = vi.fn(async () => ({
            source: 'x', displayMode: false, fontSizePx: 36, width: 30, height: 20, viewBox: '0 0 30 20',
            svg: '<svg xmlns="http://www.w3.org/2000/svg"/>',
        }));
        const editing = new ChatGPTComposerEditingController(adapter, { bindingSource: source, renderFormula });
        const prompts = new ChatGPTPromptAutocompleteController(adapter, {
            listPrompts: vi.fn(), recordUse: vi.fn(), savePrompt: vi.fn(), deletePrompt: vi.fn(), restoreDefaults: vi.fn(),
        }, source);
        try {
            editing.init();
            prompts.init();
            first.focus();
            first.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
            expect(prompts.canOpenSuggestions()).toBe(false);
            first.replaceWith(next);
            source.refreshNow();
            next.focus();
            expect.soft(prompts.canOpenSuggestions()).toBe(true);
            next.value = '$x$';
            next.setSelectionRange(3, 3);
            next.dispatchEvent(new Event('input', { bubbles: true }));
            await vi.advanceTimersByTimeAsync(160);
            expect(renderFormula).toHaveBeenCalledOnce();
        } finally {
            prompts.dispose();
            editing.dispose();
        }
    });

    it('still refreshes when the composer subtree changes', async () => {
        const form = document.createElement('form');
        const composer = document.createElement('div');
        composer.id = 'prompt-textarea';
        form.appendChild(composer);
        document.body.appendChild(form);
        const readInput = vi.fn(() => composer as ChatGPTComposerInput);
        const source = new ChatGPTComposerBindingSource(readInput);
        const unsubscribe = source.subscribe(() => undefined);
        const initialCalls = readInput.mock.calls.length;

        FakeMutationObserver.instances[0]!.trigger([{
            type: 'childList',
            target: form,
            addedNodes: [document.createElement('span')],
            removedNodes: [],
        } as unknown as MutationRecord]);
        await vi.advanceTimersByTimeAsync(32);

        expect(readInput.mock.calls.length).toBeGreaterThan(initialCalls);
        unsubscribe();
        source.dispose();
    });
});
