import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatGPTAdapter } from '@/drivers/content/adapters/sites/chatgpt';
import { ChatGPTConversationSurface } from '@/drivers/content/chatgpt/ChatGPTConversationSurface';
import { materializeChatGPTConversationTarget } from '@/drivers/content/chatgpt/ChatGPTConversationNavigation';
import { createConversationContentSource, readyConversationState } from '../../../../helpers/chatgptContentFixtures';

function messageMarkup(position: number): string {
    return `<div data-content-search-turn-key="round-${position}">
        <div data-chatgpt-search-unit-key="round-${position}:0:user" data-chatgpt-search-message-ids="user-${position}">Prompt ${position}</div>
        <div data-chatgpt-search-unit-key="round-${position}:1:assistant" data-chatgpt-search-message-ids="assistant-${position}">
            <div data-markdown-text-style="assistant-message">Answer ${position}</div>
        </div>
        <div class="turn-action-controls"><button data-testid="copy-turn-action-button">Copy</button></div>
    </div>`;
}

describe('ChatGPT navigation coarse-slot to pixel-seek settling boundary', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        window.history.replaceState({}, '', '/c/settling-contract');
        document.body.innerHTML = `<div id="scroll-root"><main>
            <div data-turn-key="user-1"></div>
            <div data-turn-key="user-2">${messageMarkup(2)}</div>
        </main></div>`;
    });

    afterEach(() => {
        vi.clearAllTimers();
        vi.useRealTimers();
    });

    it.each(['mount', 'abort', 'projection'] as const)(
        'handles %s immediately after the third coarse scroll without an early pixel seek', async (event) => {
            const adapter = new ChatGPTAdapter();
            const initial = readyConversationState({
                conversationId: 'settling-contract',
                rounds: [1, 2].map(position => ({
                    id: `round-${position}`, userMessageId: `user-${position}`, assistantMessageId: `assistant-${position}`,
                    userPrompt: `Prompt ${position}`, assistantContent: `Answer ${position}`,
                })),
            });
            if (initial.kind !== 'ready') throw new Error('Expected ready source fixture');
            const source = createConversationContentSource({
                ...initial, snapshot: { ...initial.snapshot, projectionId: 'projection:first' },
            });
            const surface = new ChatGPTConversationSurface({ adapter, content: source });
            const root = document.getElementById('scroll-root')!;
            Object.defineProperties(root, {
                clientHeight: { value: 500 }, scrollHeight: { value: 5_000 }, scrollTop: { writable: true, value: 3_000 },
            });
            root.getBoundingClientRect = () => ({ top: 0, bottom: 500, height: 500 } as DOMRect);
            root.scrollTo = vi.fn();
            vi.spyOn(adapter, 'getConversationScrollRoot').mockReturnValue(root);
            const slot = document.querySelector<HTMLElement>('[data-turn-key="user-1"]')!;
            slot.getBoundingClientRect = () => ({ top: 1_500, bottom: 1_540, height: 40 } as DOMRect);
            slot.scrollIntoView = vi.fn();
            const controller = new AbortController();
            const startedAt = Date.now();
            let settledAt: number | undefined;
            let activity = 0;
            try {
                const pending = materializeChatGPTConversationTarget(adapter, {
                    position: 1, assistantMessageId: 'assistant-1',
                }, { surface, source: 'directory', signal: controller.signal, timeoutMs: 1_000 }).then(result => {
                    settledAt = Date.now() - startedAt;
                    return result;
                });
                await vi.advanceTimersByTimeAsync(161);
                expect(slot.scrollIntoView).toHaveBeenCalledTimes(3);
                expect(root.scrollTo).not.toHaveBeenCalled();
                expect(settledAt).toBeUndefined();

                const action = document.querySelector<HTMLButtonElement>('[data-turn-key="user-2"] button')!;
                let revision = 0;
                activity = window.setInterval(() => {
                    action.setAttribute('data-testid', ++revision % 2 ? 'hydrating-action' : 'copy-turn-action-button');
                }, 2);
                window.setTimeout(() => {
                    if (event === 'abort') controller.abort();
                    else if (event === 'projection') source.publish({
                        ...initial, snapshot: { ...initial.snapshot, projectionId: 'projection:replacement' },
                    });
                    else {
                        slot.innerHTML = messageMarkup(1);
                        surface.refreshSurface();
                    }
                }, 19);

                await vi.advanceTimersByTimeAsync(25);
                const result = await pending;

                expect(settledAt).toBe(180);
                if (event === 'mount') {
                    expect(result).toMatchObject({ ok: true, round: { assistantMessageId: 'assistant-1' } });
                    if (result.ok) expect(slot.contains(result.anchor)).toBe(true);
                } else if (event === 'abort') expect(result).toEqual({ ok: false, message: 'Navigation cancelled' });
                else expect(result).toEqual({ ok: false, message: 'Conversation changed', reason: 'stale-target' });
                await vi.advanceTimersByTimeAsync(100);
                expect(slot.scrollIntoView).toHaveBeenCalledTimes(3);
                expect(root.scrollTo).not.toHaveBeenCalled();
            } finally {
                window.clearInterval(activity);
                controller.abort();
                surface.dispose();
                adapter.dispose();
            }
        },
    );
});
