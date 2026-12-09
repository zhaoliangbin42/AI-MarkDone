import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExtRequest, ExtResponse } from '@/contracts/protocol';
import { LEGACY_STORAGE_KEYS, STORAGE_KEYS } from '@/contracts/storage';
import { ChatGPTAdapter } from '@/drivers/content/adapters/sites/chatgpt';
import { browser } from '@/drivers/shared/browser';
import { ContentFeatureModuleLoader, createLazyBookmarksPanel, createLazyReaderPanel } from '@/runtimes/content/lazyContentFeatures';
import { BookmarksPanelController } from '@/ui/content/bookmarks/BookmarksPanelController';
import { ChatGPTMessageStepperController } from '@/ui/content/controllers/ChatGPTMessageStepperController';
import type { ConversationSurfacePortV1 } from '@/contracts/conversationSurface';

type BackgroundListener = (request: unknown, sender: unknown, respond: (response: ExtResponse) => void) => boolean | undefined;

let backgroundListener: BackgroundListener;

async function startRuntime(store: Record<string, unknown>, unavailableOnWake: ExtRequest['type'][] = [], contextInvalidated = false) {
    const rejectOnce = new Set(unavailableOnWake);
    const storageGet = vi.spyOn(browser.storage.local, 'get').mockImplementation(async keys => {
        if (keys == null) return { ...store };
        const list = Array.isArray(keys) ? keys : [String(keys)];
        return Object.fromEntries(list.filter(key => Object.hasOwn(store, key)).map(key => [key, store[key]]));
    });
    const storageSet = vi.spyOn(browser.storage.local, 'set').mockImplementation(async patch => {
        Object.assign(store, patch);
    });
    Object.defineProperty(browser.storage.local, 'getBytesInUse', {
        configurable: true,
        value: async () => JSON.stringify(store).length,
    });
    const send = vi.spyOn(browser.runtime, 'sendMessage').mockImplementation(async (request: ExtRequest) => {
        if (contextInvalidated) throw new Error('Extension context invalidated.');
        if (rejectOnce.delete(request.type)) {
            throw new Error('Could not establish connection. Receiving end does not exist.');
        }
        return new Promise<ExtResponse | undefined>((resolve) => {
            const keepsResponseOpen = backgroundListener(request, {}, resolve);
            if (!keepsResponseOpen) resolve(undefined);
        });
    });
    vi.spyOn(browser.runtime.onMessage, 'addListener').mockImplementation(listener => {
        backgroundListener = listener as BackgroundListener;
    });
    await import('@/runtimes/background/entry');
    return { send, storageGet, storageSet };
}

function click(button: HTMLButtonElement): void {
    button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
    button.click();
}

function createEntrypoint() {
    const adapter = new ChatGPTAdapter();
    const controller = new BookmarksPanelController(adapter);
    const loader = new ContentFeatureModuleLoader(async () => ({
        ...(await import('@/runtimes/content/contentFeatures')),
        setContentFeatureLocale: async () => undefined,
    }));
    const panel = createLazyBookmarksPanel(controller, createLazyReaderPanel(loader), {}, loader);
    let opening: Promise<void> | undefined;
    const stepper = new ChatGPTMessageStepperController(adapter, {
        surface: {
            readFrame: () => ({ frameToken: 'test', obtainedTurns: [] }),
            subscribeFrame: () => () => undefined,
        } as unknown as ConversationSurfacePortV1,
        onOpenBookmarksPanel: () => (opening = panel.show({ tab: 'settings' })),
    });
    stepper.init();
    return {
        controller,
        async openLibrary(): Promise<ShadowRoot> {
            click(document.querySelector<HTMLButtonElement>('[data-action="open-bookmarks-panel"]')!);
            await opening;
            const shadow = document.getElementById('aimd-bookmarks-panel-host')!.shadowRoot!;
            click(shadow.querySelector<HTMLButtonElement>('[data-action="set-bookmarks-tab"][data-tab="bookmarks"]')!);
            return shadow;
        },
        close() {
            panel.hide();
            document.getElementById('aimd-bookmarks-panel-host')?.shadowRoot
                ?.querySelector('.panel-window')?.dispatchEvent(new Event('animationend', { bubbles: true }));
            stepper.dispose();
        },
    };
}

const oldKey = 'bookmark:chatgpt.com/c/sample:1';
const oldBookmark = { url: 'https://chatgpt.com/c/sample', position: 1, userMessage: 'Question', timestamp: 1, folderPath: 'Work' };

describe('bookmarks manager runtime recovery', () => {
    afterEach(() => {
        document.body.replaceChildren();
        Reflect.deleteProperty(browser.storage.local, 'getBytesInUse');
        vi.restoreAllMocks();
        vi.resetModules();
    });

    it('loads the first Library snapshot when the background receiver briefly refuses both critical reads', async () => {
        const store = { [oldKey]: oldBookmark };
        const { send } = await startRuntime(store, ['bookmarks:list', 'bookmarks:folders:list']);
        const entry = createEntrypoint();
        try {
            const shadow = await entry.openLibrary();
            expect(shadow.querySelector('[data-action="retry-bookmarks-load"]')).toBeNull();
            expect(entry.controller.getSnapshot().dataState).toEqual({ kind: 'ready' });
            expect(entry.controller.getSnapshot().vm.bookmarks).toHaveLength(1);
            expect(entry.controller.getSnapshot().folderPaths).toEqual(['Work']);
            expect(send.mock.calls.filter(([request]) => request.type === 'bookmarks:folders:list')).toHaveLength(2);
            expect(store[oldKey]).toEqual(oldBookmark);
        } finally {
            entry.close();
        }
    });

    it('opens the Library with an existing empty folder index without rescanning or rewriting it', async () => {
        const { storageGet, storageSet } = await startRuntime({ [LEGACY_STORAGE_KEYS.folderPathsIndex]: [] });
        const entry = createEntrypoint();
        try {
            await entry.openLibrary();
            storageGet.mockClear();
            storageSet.mockClear();
            await entry.controller.refreshAll();
            expect(entry.controller.getSnapshot().dataState).toEqual({ kind: 'ready' });
            expect(storageGet.mock.calls.some(([keys]) => keys == null)).toBe(false);
            expect(storageSet).not.toHaveBeenCalled();
        } finally {
            entry.close();
        }
    });

    it('recovers standalone folders when a nonempty legacy index has no readable paths', async () => {
        const folder = { path: 'Work', name: 'Work', depth: 1, createdAt: 1, updatedAt: 1 };
        await startRuntime({
            [LEGACY_STORAGE_KEYS.folderPathsIndex]: [null, '  '],
            [`${LEGACY_STORAGE_KEYS.folderKeyPrefix}Work`]: folder,
        });
        const entry = createEntrypoint();
        try {
            await entry.openLibrary();
            expect(entry.controller.getSnapshot().folderPaths).toEqual(['Work']);
            expect(entry.controller.getSnapshot().folders).toEqual([folder]);
        } finally {
            entry.close();
        }
    });

    it('offers page refresh for invalidated content and never retries the stale read', async () => {
        const { send, storageSet } = await startRuntime({}, [], true);
        const entry = createEntrypoint();
        try {
            const shadow = await entry.openLibrary();
            expect(shadow.querySelector('[data-action="reload-bookmarks-page"]')).toBeTruthy();
            expect(entry.controller.getSnapshot().dataState).toMatchObject({
                kind: 'error', failure: { kind: 'transport', code: 'CONTEXT_INVALIDATED' },
            });
            expect(send.mock.calls.filter(([request]) => request.type === 'bookmarks:folders:list')).toHaveLength(1);
            expect(storageSet).not.toHaveBeenCalled();
        } finally {
            entry.close();
        }
    });

    it('keeps the last Library snapshot during a folder payload failure and recovers on explicit Retry', async () => {
        const folderKey = `${LEGACY_STORAGE_KEYS.folderKeyPrefix}Work`;
        const folder = { path: 'Work', name: 'Work', depth: 1, createdAt: 1, updatedAt: 1 };
        const store: Record<string, unknown> = {
            [oldKey]: oldBookmark,
            [STORAGE_KEYS.bookmarksIndexV1]: [oldKey],
            [LEGACY_STORAGE_KEYS.folderPathsIndex]: ['Work'],
            [folderKey]: folder,
        };
        const { storageSet } = await startRuntime(store);
        const entry = createEntrypoint();
        try {
            const shadow = await entry.openLibrary();
            const unreadableFolder = { ...folder, updatedAt: 'invalid' };
            store[folderKey] = unreadableFolder;
            await entry.controller.refreshAll();

            const failed = entry.controller.getSnapshot();
            expect(failed.dataState).toMatchObject({ kind: 'error', failure: { code: 'INVALID_RESPONSE' } });
            expect(failed.vm.bookmarks).toHaveLength(1);
            expect(failed.vm.folderTree[0]?.folder).toEqual(folder);
            expect(store[folderKey]).toEqual(unreadableFolder);
            expect(shadow.querySelector('[data-action="reload-bookmarks-page"]')).toBeNull();

            store[folderKey] = folder;
            click(shadow.querySelector<HTMLButtonElement>('[data-action="retry-bookmarks-load"]')!);
            await vi.waitFor(() => expect(entry.controller.getSnapshot().dataState).toEqual({ kind: 'ready' }));
            expect(storageSet).not.toHaveBeenCalled();
        } finally {
            entry.close();
        }
    });
});
