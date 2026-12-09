import { describe, expect, it, vi } from 'vitest';
import { createChatGPTDirectoryAutoLoad, refreshChatGPTMessageDirectory } from '@/runtimes/content/chatgptDirectoryAutoLoad';

const homepage = 'https://chatgpt.com/';
const firstId = 'first-conversation';
const secondId = 'second-conversation';
const conversationUrl = (id: string) => `${homepage}c/${id}`;

function page(
    href = conversationUrl(firstId),
    readyState: DocumentReadyState = 'complete',
    session = new Map<string, string>(),
) {
    const location = { href, assign: vi.fn(), replace: vi.fn(), reload: vi.fn() };
    const document = { readyState };
    const events = new EventTarget();
    const sessionStorage = {
        getItem: vi.fn((key: string) => session.get(key) ?? null),
        setItem: vi.fn((key: string, value: string) => { session.set(key, value); }),
    };
    const window = Object.assign(events, { location, document, sessionStorage }) as unknown as Window;
    const isBusy = vi.fn(() => false);
    const activate = vi.fn();
    const controller = createChatGPTDirectoryAutoLoad({ window, isBusy, activate });
    return {
        window,
        location,
        sessionStorage,
        isBusy,
        activate,
        controller,
        finishLoad() {
            document.readyState = 'complete';
            events.dispatchEvent(new Event('load'));
        },
        enter(id: string | null) {
            location.href = id ? conversationUrl(id) : homepage;
            controller.enterConversation(id);
        },
    };
}

describe('automatic ChatGPT directory loading', () => {
    it('waits for the window load event after settings are confirmed', () => {
        const view = page(undefined, 'loading');
        view.controller.setEnabled(true);
        expect(view.activate).not.toHaveBeenCalled();
        view.finishLoad();
        expect(view.activate).toHaveBeenCalledExactlyOnceWith(view.location.href);
    });

    it('waits for confirmed settings if the window has already loaded', () => {
        const view = page(undefined, 'loading');
        view.finishLoad();
        expect(view.activate).not.toHaveBeenCalled();
        view.controller.setEnabled(true);
        expect(view.activate).toHaveBeenCalledExactlyOnceWith(view.location.href);
    });

    it('honors a disabled setting without reloading the current page when enabled later', () => {
        const view = page();
        view.controller.setEnabled(false);
        view.controller.setEnabled(true);
        expect(view.activate).not.toHaveBeenCalled();
        view.enter(secondId);
        expect(view.activate).toHaveBeenCalledExactlyOnceWith(conversationUrl(secondId));
    });

    it.each(['?message=', '?message=target-id', '?messageId=target-id'])('leaves an existing message parameter alone (%s)', query => {
        const view = page(`${conversationUrl(firstId)}${query}`);
        view.controller.setEnabled(true);
        expect(view.activate).not.toHaveBeenCalled();
        expect(view.sessionStorage.setItem).not.toHaveBeenCalled();
    });

    it('skips the homepage and runs once per settled conversation', () => {
        const view = page(homepage);
        view.controller.setEnabled(true);
        expect(view.activate).not.toHaveBeenCalled();
        view.enter(firstId);
        view.enter(firstId);
        view.controller.setEnabled(true);
        view.enter(secondId);
        view.enter(secondId);
        expect(view.activate.mock.calls).toEqual([[conversationUrl(firstId)], [conversationUrl(secondId)]]);
    });

    it('avoids a reload loop if the host quickly redirects to the same URL without the query', () => {
        const session = new Map<string, string>();
        const first = page(conversationUrl(firstId), 'complete', session);
        first.controller.setEnabled(true);
        expect(first.activate).toHaveBeenCalledOnce();
        const unrelated = page(conversationUrl(secondId), 'complete', session);
        unrelated.controller.setEnabled(true);
        expect(unrelated.activate).toHaveBeenCalledOnce();
        const redirected = page(conversationUrl(firstId), 'complete', session);
        redirected.controller.setEnabled(true);
        expect(redirected.activate).not.toHaveBeenCalled();
    });

    it('skips a busy conversation and leaves subsequent entries eligible', () => {
        const view = page();
        view.isBusy.mockReturnValueOnce(true);
        view.controller.setEnabled(true);
        expect(view.isBusy).toHaveBeenCalledExactlyOnceWith(conversationUrl(firstId));
        expect(view.activate).not.toHaveBeenCalled();
        view.controller.setEnabled(true);
        expect(view.activate).not.toHaveBeenCalled();
        view.enter(secondId);
        expect(view.activate).toHaveBeenCalledExactlyOnceWith(conversationUrl(secondId));
    });

    it('cancels a queued load after teardown', () => {
        const view = page(undefined, 'loading');
        view.controller.setEnabled(true);
        view.controller.dispose();
        view.finishLoad();
        expect(view.activate).not.toHaveBeenCalled();
    });
});

describe('refreshing the ChatGPT directory', () => {
    it('navigates manually while preserving unrelated URL parameters and fragments', () => {
        const view = page(`${conversationUrl(firstId)}?source=sidebar#position`);
        refreshChatGPTMessageDirectory(view.window, view.location.href);
        expect(view.location.assign).toHaveBeenCalledExactlyOnceWith(`${conversationUrl(firstId)}?source=sidebar&message=#position`);
        expect(view.location.replace).not.toHaveBeenCalled();
        expect(view.location.reload).not.toHaveBeenCalled();
    });

    it('reloads manually when the URL already contains the empty trigger', () => {
        const view = page(`${conversationUrl(firstId)}?message=`);
        refreshChatGPTMessageDirectory(view.window, view.location.href);
        expect(view.location.reload).toHaveBeenCalledOnce();
        expect(view.location.assign).not.toHaveBeenCalled();
        expect(view.location.replace).not.toHaveBeenCalled();
    });

    it('replaces the current history entry for an automatic refresh', () => {
        const view = page();
        refreshChatGPTMessageDirectory(view.window, view.location.href, true);
        expect(view.location.replace).toHaveBeenCalledExactlyOnceWith(`${conversationUrl(firstId)}?message=`);
        expect(view.location.assign).not.toHaveBeenCalled();
    });

    it('does not refresh outside a conversation', () => {
        const view = page(homepage);
        refreshChatGPTMessageDirectory(view.window, view.location.href);
        expect(view.location.assign).not.toHaveBeenCalled();
        expect(view.location.replace).not.toHaveBeenCalled();
        expect(view.location.reload).not.toHaveBeenCalled();
    });
});
