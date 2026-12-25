import { readerAnnotationStorageKey } from '@/contracts/readerAnnotations';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConversationContentSourceV1 } from '@/contracts/conversationContent';
import { highlightStorageKey, type HighlightBundle } from '@/contracts/highlights';
import type { ExtRequest } from '@/contracts/protocol';
import { ChatGPTAdapter } from '@/drivers/content/adapters/sites/chatgpt';
import { browser } from '@/drivers/shared/browser';
import { handleHighlightRequest } from '@/runtimes/background/handlers/highlights';
import { ChatGPTPageAnnotationController } from '@/ui/content/controllers/ChatGPTPageAnnotationController';
import { HighlightSession } from '@/ui/content/highlights/HighlightSession';
import { ReaderPanel } from '@/ui/content/reader/ReaderPanel';

const annotationDocument = { platform: 'chatgpt', conversationId: 'highlight-reads' } as const;
const storageKey = highlightStorageKey(annotationDocument);
const assistantMessageId = 'assistant-1';
const markdown = 'A selection shared by the page and Reader.';
const contentDocument = {
    key: 'chatgpt:conversation:highlight-reads',
    platformId: 'chatgpt',
    conversationId: annotationDocument.conversationId,
} as const;
const savedBundle: HighlightBundle = {
    schemaVersion: 1,
    document: annotationDocument,
    highlights: [{
        id: 'saved-highlight',
        itemId: assistantMessageId,
        target: { assistantMessageId },
        quoteText: markdown,
        sourceMarkdown: markdown,
        selectors: {
            textQuote: { exact: markdown, prefix: '', suffix: '' },
            textPosition: { start: 0, end: markdown.length },
            domRange: null,
            atomicRefs: [],
        },
        color: 'blue',
        createdAt: 1,
        updatedAt: 1,
        revision: 1,
    }],
};
const state = {
    kind: 'ready',
    document: contentDocument,
    snapshot: {
        schemaVersion: 1,
        document: contentDocument,
        contentToken: 'content-1',
        coverage: 'complete',
        turns: [{
            key: 'turn-1:assistant-1',
            ordinal: 1,
            identity: { turnId: 'turn-1', userMessageId: 'user-1', assistantMessageId },
            userText: 'Question',
            assistantMarkdown: markdown,
        }],
    },
} as const;
const contentSource: ConversationContentSourceV1 = {
    read: () => state,
    subscribe: () => () => undefined,
    refresh: async () => state,
    isCurrent: token => token === state.snapshot.contentToken,
};

type StorageListener = Parameters<typeof browser.storage.onChanged.addListener>[0];

function wireHighlightRuntime() {
    const stored: Record<string, unknown> = {};
    const listeners = new Set<StorageListener>();
    Object.defineProperty(browser.storage, 'onChanged', {
        configurable: true,
        value: {
            addListener: (listener: StorageListener) => listeners.add(listener),
            removeListener: (listener: StorageListener) => listeners.delete(listener),
        },
    });
    const publish = (patch: Record<string, unknown>) => {
        const changes = Object.fromEntries(Object.entries(patch).map(([key, value]) => {
            const oldValue = stored[key];
            if (value === undefined) delete stored[key];
            else stored[key] = structuredClone(value);
            return [key, { oldValue, newValue: stored[key] }];
        }));
        for (const listener of listeners) listener(changes, 'local');
    };
    const readStorage = vi.spyOn(browser.storage.local, 'get').mockImplementation(async key =>
        structuredClone(typeof key === 'string' ? (key in stored ? { [key]: stored[key] } : {}) : stored));
    vi.spyOn(browser.storage.local, 'set').mockImplementation(async patch => publish(patch));
    const requests = vi.spyOn(browser.runtime, 'sendMessage').mockImplementation(async (request: ExtRequest) =>
        (await handleHighlightRequest(request))?.response ?? { ...request, ok: true, data: { entries: [] } });
    const listRequests = () => requests.mock.calls.filter(([request]) => request.type === 'highlights:list');
    const annotationReads = () => requests.mock.calls.filter(([request]) => request.type === 'annotations:list');
    return { stored, listRequests, annotationReads, publish, readStorage };
}

afterEach(() => {
    Reflect.deleteProperty(browser.storage, 'onChanged');
    document.body.replaceChildren();
});

describe('same-source highlight refreshes', () => {
    it('shares an annotation refresh between the page and Reader after the same storage change', async () => {
        const { annotationReads, publish } = wireHighlightRuntime();
        const page = new ChatGPTPageAnnotationController(new ChatGPTAdapter(), { contentSource });
        const reader = new ReaderPanel();
        try {
            page.setEnabled(true);
            await reader.show([{
                id: assistantMessageId,
                userPrompt: 'Question',
                content: markdown,
                meta: { platformId: 'chatgpt', assistantMessageId },
            }], 0, 'light', { annotationDocument });
            const before = annotationReads().length;
            publish({ [readerAnnotationStorageKey(annotationDocument)]: undefined });
            await vi.waitFor(() => expect(annotationReads().length - before).toBe(1));
        } finally {
            page.dispose();
            reader.hide();
            document.querySelector('#aimd-reader-panel-host')?.shadowRoot?.querySelector('.panel-window')
                ?.dispatchEvent(new Event('animationend', { bubbles: true }));
        }
    });

    it('reads once for both open surfaces after a real Reader swatch saves a selection', async () => {
        const { stored, listRequests } = wireHighlightRuntime();
        const page = new ChatGPTPageAnnotationController(new ChatGPTAdapter(), { contentSource });
        const reader = new ReaderPanel();
        const geometry = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects');
        Object.defineProperty(Range.prototype, 'getClientRects', {
            configurable: true,
            value: () => [{ left: 10, top: 20, width: 80, height: 18, right: 90, bottom: 38 }],
        });
        try {
            page.setEnabled(true);
            await reader.show([{
                id: assistantMessageId,
                userPrompt: 'Question',
                content: markdown,
                meta: { platformId: 'chatgpt', assistantMessageId },
            }], 0, 'light', { annotationDocument });
            const readsBeforeSave = listRequests().length;
            const shadow = document.querySelector('#aimd-reader-panel-host')!.shadowRoot!;
            const range = document.createRange();
            range.selectNodeContents(shadow.querySelector('.reader-markdown p')!);
            vi.spyOn(window, 'getSelection').mockReturnValue({
                rangeCount: 1,
                getRangeAt: () => range,
                getComposedRanges: () => [range],
                toString: () => range.toString(),
            } as unknown as Selection);
            document.dispatchEvent(new Event('selectionchange'));
            const swatchSelector = '[data-action="highlight-selection"][data-color="blue"]';
            await vi.waitFor(() => expect(shadow.querySelector(swatchSelector)).toBeTruthy());
            const swatch = shadow.querySelector<HTMLButtonElement>(swatchSelector)!;
            swatch.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true, cancelable: true }));
            swatch.click();

            await vi.waitFor(() => expect(shadow.querySelector('.reader-text-highlights .reader-comment-highlight')).toBeTruthy());
            page.toggleAnnotationPanel();
            const panel = document.querySelector('#aimd-annotation-panel')!.shadowRoot!;
            await vi.waitFor(() => expect(panel.querySelector('.quote')?.textContent).toContain(markdown));
            expect(stored[storageKey]).toMatchObject({
                highlights: [{ color: 'blue', revision: 1, target: { assistantMessageId } }],
            });
            expect(listRequests().length - readsBeforeSave).toBe(1);
        } finally {
            reader.hide();
            page.dispose();
            await vi.waitFor(() => expect(document.querySelector('#aimd-reader-panel-host')).toBeNull());
            if (geometry) Object.defineProperty(Range.prototype, 'getClientRects', geometry);
            else Reflect.deleteProperty(Range.prototype, 'getClientRects');
        }
    });

    it('shares a pending open and reload until a newer change to that source arrives', async () => {
        const { listRequests, publish, readStorage } = wireHighlightRuntime();
        const otherDocument = { ...annotationDocument, conversationId: 'other-conversation' };
        publish({ [storageKey]: savedBundle });
        const read = readStorage.getMockImplementation()!;
        let release!: () => void;
        const blocked = new Promise<void>(resolve => { release = resolve; });
        readStorage.mockImplementationOnce(async key => {
            const snapshot = await read(key);
            await blocked;
            return snapshot;
        });
        const page = new HighlightSession(vi.fn(), vi.fn());
        const reader = new HighlightSession(vi.fn(), vi.fn());
        try {
            page.bind(annotationDocument);
            reader.bind({ ...annotationDocument, title: 'Reader display title' });
            expect(listRequests()).toHaveLength(1);

            const olderRead = page.reload();
            publish({ 'unrelated-setting': true, [highlightStorageKey(otherDocument)]: { ...savedBundle, document: otherDocument } });
            expect(listRequests()).toHaveLength(1);

            // Model another tab writing while the earlier snapshot is still in transit.
            const newerRecord = { ...savedBundle.highlights[0]!, color: 'red', revision: 2, updatedAt: 2 };
            publish({ [storageKey]: { ...savedBundle, highlights: [newerRecord] } });
            expect(listRequests()).toHaveLength(2);
            await vi.waitFor(() => {
                expect(page.list()).toEqual([newerRecord]);
                expect(reader.list()).toEqual([newerRecord]);
            });

            release();
            await olderRead;
            expect(page.list()).toEqual([newerRecord]);
            expect(reader.list()).toEqual([newerRecord]);

            reader.bind(otherDocument);
            await vi.waitFor(() => expect(reader.list()).toEqual(savedBundle.highlights));
            publish({ [storageKey]: undefined });
            await vi.waitFor(() => expect(page.list()).toEqual([]));
            expect(reader.list()).toEqual(savedBundle.highlights);
            expect(listRequests()).toHaveLength(4);
        } finally {
            release();
            page.dispose();
            reader.dispose();
        }
    });

    it('keeps acknowledged highlights when a shared read fails and allows a fresh retry', async () => {
        const { listRequests, publish, readStorage } = wireHighlightRuntime();
        publish({ [storageKey]: savedBundle });
        const pageFailed = vi.fn();
        const readerFailed = vi.fn();
        const page = new HighlightSession(vi.fn(), pageFailed);
        const reader = new HighlightSession(vi.fn(), readerFailed);
        try {
            page.bind(annotationDocument);
            reader.bind(annotationDocument);
            await vi.waitFor(() => expect(reader.list()).toEqual(savedBundle.highlights));

            readStorage.mockRejectedValueOnce(new Error('Read unavailable'));
            await Promise.all([page.reload(), reader.reload()]);
            expect(listRequests()).toHaveLength(2);
            expect(page.hasLoadFailure()).toBe(true);
            expect(reader.hasLoadFailure()).toBe(true);
            expect(pageFailed).toHaveBeenCalledOnce();
            expect(readerFailed).toHaveBeenCalledOnce();
            expect(page.list()).toEqual(savedBundle.highlights);
            expect(reader.list()).toEqual(savedBundle.highlights);

            await Promise.all([page.reload(), reader.reload()]);
            expect(listRequests()).toHaveLength(3);
            expect(page.hasLoadFailure()).toBe(false);
            expect(reader.hasLoadFailure()).toBe(false);
        } finally {
            page.dispose();
            reader.dispose();
        }
    });
});
