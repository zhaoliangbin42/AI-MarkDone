import { describe, expect, it, vi } from 'vitest';
import { refreshChatGPTMessageDirectory } from '@/runtimes/content/chatgptDirectoryRefresh';

const homepage = 'https://chatgpt.com/';
const firstId = 'first-conversation';
const conversationUrl = (id: string) => `${homepage}c/${id}`;

function page(href: string) {
    const location = { href, assign: vi.fn(), replace: vi.fn(), reload: vi.fn() };
    return { location, window: { location } as unknown as Window };
}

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

    it('does not refresh outside a conversation', () => {
        const view = page(homepage);
        refreshChatGPTMessageDirectory(view.window, view.location.href);
        expect(view.location.assign).not.toHaveBeenCalled();
        expect(view.location.replace).not.toHaveBeenCalled();
        expect(view.location.reload).not.toHaveBeenCalled();
    });
});
