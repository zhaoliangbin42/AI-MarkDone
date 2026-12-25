import { describe, expect, it, vi } from 'vitest';

import {
    captureReaderReflow,
    getReaderScrollPositionKey,
    readReaderScrollProgress,
    restoreReaderScrollProgress,
} from '@/ui/content/reader/readerScrollPosition';

function container(scrollTop: number, scrollHeight: number, clientHeight: number) {
    return { scrollTop, scrollHeight, clientHeight };
}

describe('reader scroll position', () => {
    it('preserves the fraction read inside a tall paragraph, even when the panel moves', () => {
        const body = document.createElement('div');
        Object.defineProperties(body, { clientHeight: { value: 400 }, scrollHeight: { value: 2400 } });
        body.scrollTop = 800;
        const root = document.createElement('div'), paragraph = document.createElement('p');
        body.append(root); root.append(paragraph);
        vi.spyOn(body, 'getBoundingClientRect').mockReturnValueOnce({ top: 100 } as DOMRect).mockReturnValue({ top: 0 } as DOMRect);
        vi.spyOn(paragraph, 'getBoundingClientRect').mockReturnValue({ top: -50, height: 600, bottom: 550 } as DOMRect);
        const restore = captureReaderReflow(body, root);
        vi.mocked(paragraph.getBoundingClientRect).mockReturnValue({ top: 600, height: 1200, bottom: 1800 } as DOMRect);
        restore();
        expect(body.scrollTop).toBe(1700);
    });

    it('keeps the bottom pinned and never scrolls a replacement block', () => {
        const body = document.createElement('div'), root = document.createElement('div');
        const paragraph = document.createElement('p');
        body.append(root); root.append(paragraph);
        let height = 800;
        Object.defineProperties(body, { clientHeight: { value: 400 }, scrollHeight: { get: () => height } });
        body.scrollTop = 400;
        const pin = captureReaderReflow(body, root);
        height = 1200;
        pin();
        expect(body.scrollTop).toBe(800);
        body.scrollTop = 200;
        vi.spyOn(paragraph, 'getBoundingClientRect').mockReturnValue({ top: 20, height: 40, bottom: 60 } as DOMRect);
        const restore = captureReaderReflow(body, root);
        paragraph.replaceWith(document.createElement('p'));
        height = 1800;
        restore();
        expect(body.scrollTop).toBe(200);
    });
    it('uses stable item identity and isolates Reader profiles', () => {
        const item = {
            id: 'fallback-id',
            userPrompt: 'Question',
            content: 'Answer',
            meta: {
                platformId: 'chatgpt',
                assistantMessageId: 'assistant-1',
                position: 4,
            },
        };

        expect(getReaderScrollPositionKey(item, 'conversation-reader')).toBe('conversation-reader:chatgpt:assistant-1');
        expect(getReaderScrollPositionKey(item, 'bookmark-preview')).toBe('bookmark-preview:chatgpt:assistant-1');
        expect(getReaderScrollPositionKey({ ...item, meta: undefined }, 'conversation-reader')).toBe('conversation-reader:unknown-platform:fallback-id');
    });

    it('reads a clamped normalized progress and treats a non-scrollable body as the top', () => {
        expect(readReaderScrollProgress(container(750, 2000, 500))).toBe(0.5);
        expect(readReaderScrollProgress(container(-1, 2000, 500))).toBe(0);
        expect(readReaderScrollProgress(container(2000, 2000, 500))).toBe(1);
        expect(readReaderScrollProgress(container(10, 500, 500))).toBe(0);
    });

    it('restores progress against the current body height and reports unsettled layout', () => {
        const body = container(0, 1000, 500);
        expect(restoreReaderScrollProgress(body, 0.5)).toBe(true);
        expect(body.scrollTop).toBe(250);

        expect(restoreReaderScrollProgress(body, 2)).toBe(true);
        expect(body.scrollTop).toBe(500);

        const unsettledBody = container(40, 0, 500);
        expect(restoreReaderScrollProgress(unsettledBody, 0.5)).toBe(false);
        expect(unsettledBody.scrollTop).toBe(0);
    });
});
