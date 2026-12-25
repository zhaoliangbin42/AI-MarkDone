import { afterEach, describe, expect, it, vi } from 'vitest';

const ensurePageTokens = vi.fn();
const sendExtRequest = vi.fn();
const setLocale = vi.fn(async () => undefined);
const getLocale = vi.fn(() => 'en');
const subscribeLocaleChange = vi.fn(() => undefined);
const t = vi.fn((key: string) => key);
const panelSetAppearance = vi.fn();
const panelSetReaderSettings = vi.fn();
const panelSetShortcutSettings = vi.fn();
const panelSetReaderSettingsController = vi.fn();
const panelSetPromptManagerController = vi.fn();
const panelGetCommentExportContext = vi.fn(() => null);
const panelShow = vi.fn(async () => undefined);
const panelReplaceItems = vi.fn(async () => undefined);
const showConversationNavigationFailure = vi.fn();
let bookmarkSubmitError: string | null | undefined;
const bookmarkSaveDialogOpen = vi.fn(async (params?: Parameters<import('@/ui/content/bookmarks/save/BookmarkSaveDialog').BookmarkSaveDialog['open']>[0]) => {
    const draft = { title: 'Saved title', folderPath: 'Saved/Folder' };
    bookmarkSubmitError = await params?.onSave?.(draft);
    return bookmarkSubmitError ? { ok: false, reason: 'cancel' } : { ok: true, ...draft };
});
const bookmarkSaveDialogSetAppearance = vi.fn();
let settingsSnapshotListener: ((snapshot: { settings: any }) => void) | null = null;
const settingsClientInit = vi.fn();
const settingsClientSetCategoryResult = vi.fn(async () => ({
    ok: true as const,
    data: { category: 'reader' as const },
}));
const settingsClientUnsubscribe = vi.fn(() => {
    settingsSnapshotListener = null;
});
const settingsClientSubscribe = vi.fn((listener: (snapshot: { settings: any }) => void) => {
    settingsSnapshotListener = listener;
    return settingsClientUnsubscribe;
});
const settingsClientCtor = vi.fn(function () {
    return {
        init: settingsClientInit,
        dispose: vi.fn(),
        subscribe: settingsClientSubscribe,
        setCategoryResult: settingsClientSetCategoryResult,
    };
});
const readerPanelCtor = vi.fn(function () {
    return {
        setAppearance: panelSetAppearance,
        setReaderSettings: panelSetReaderSettings,
        setShortcutSettings: panelSetShortcutSettings,
        setContentCleanupSettings: vi.fn(),
        setReaderSettingsController: panelSetReaderSettingsController,
        setPromptManagerController: panelSetPromptManagerController,
        getCommentExportContext: panelGetCommentExportContext,
        notify: vi.fn(),
        show: panelShow,
        replaceItems: panelReplaceItems,
        hide: vi.fn(),
    };
});

vi.mock('@/style/pageTokens', () => ({
    ensurePageTokens,
}));

vi.mock('@/drivers/shared/clients/clientResult', () => ({
    requestRuntimeClient: sendExtRequest,
    createInvalidResponseClientFailure: (message: string) => ({
        ok: false,
        errorCode: 'INVALID_RESPONSE',
        message,
        failure: {
            kind: 'transport',
            code: 'INVALID_RESPONSE',
            message,
            delivery: 'unknown',
        },
    }),
    unwrapRuntimeClientResult: (result: any) => {
        if (result.ok) return result.data;
        throw new Error(result.message ?? 'Request failed');
    },
    RuntimeClientRequestError: class RuntimeClientRequestError extends Error {
        readonly failure: unknown;

        constructor(failure: { message: string }) {
            super(failure.message);
            this.name = 'RuntimeClientRequestError';
            this.failure = failure;
        }
    },
}));

vi.mock('@/drivers/content/settings/settingsClient', () => ({
    SettingsClient: settingsClientCtor,
}));

vi.mock('@/ui/content/components/i18n', () => ({
    getLocale,
    subscribeLocaleChange,
    setLocale,
    t,
}));

vi.mock('@/ui/content/reader/ReaderPanel', () => ({
    ReaderPanel: readerPanelCtor,
}));

vi.mock('@/ui/content/components/conversationNavigationFeedback', () => ({
    showConversationNavigationFailure,
}));

// These runtime action tests close their document before animation timers can settle.
vi.mock('@/ui/content/components/motionLifecycle', async importOriginal => ({
    ...await importOriginal<typeof import('@/ui/content/components/motionLifecycle')>(),
    setSurfaceMotionOpening: (elements: Array<HTMLElement | null | undefined>) => {
        for (const element of elements) {
            if (element) element.dataset.motionState = 'open';
        }
    },
}));

vi.mock('@/ui/content/bookmarks/save/bookmarkSaveDialogSingleton', () => ({
    bookmarkSaveDialog: {
        open: bookmarkSaveDialogOpen,
        setAppearance: bookmarkSaveDialogSetAppearance,
    },
}));

afterEach(() => {
    window.dispatchEvent(new Event('pagehide'));
    vi.clearAllMocks();
    settingsSnapshotListener = null;
    panelGetCommentExportContext.mockReturnValue(null);
    settingsClientSetCategoryResult.mockReset();
    settingsClientSetCategoryResult.mockResolvedValue({ ok: true, data: { category: 'reader' } });
    vi.resetModules();
    document.documentElement.removeAttribute('data-aimd-theme');
    window.location.hash = '';
    document.body.innerHTML = '';
});

describe('detached reader runtime entry', () => {
    async function loadLocateAction(result: unknown) {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const sourceUrl = 'https://chatgpt.com/g/project-id/c/bound-12345678';
        const session = {
            sessionId: 'session-1', sourceTabId: 10, readerTabId: 11, sourceUrl,
            snapshot: {
                items: [{ id: 'assistant-1', userPrompt: 'Prompt', content: 'Answer', meta: { position: 4, assistantMessageId: 'assistant-1' } }],
                startIndex: 0, sourceUrl, theme: 'light' as const, createdAt: 1, updatedAt: 1,
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') return { ok: true, data: { settings: structuredClone(DEFAULT_SETTINGS) } };
            if (request.type === 'readerSession:get') return { ok: true, data: { session } };
            if (request.type === 'readerSession:locate') return result;
            if (request.type === 'bookmarks:list') return { ok: true, data: { bookmarks: [] } };
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [] } };
            return { ok: true, data: {} };
        });
        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(panelShow).toHaveBeenCalledOnce());
        const item = panelShow.mock.calls[0][0][0];
        const action = panelShow.mock.calls[0][3].actions.find((candidate: any) => candidate.id === 'locate');
        const notify = vi.fn();
        const context = { item, index: 0, items: [item], notify, rerender: vi.fn() };
        return { action, context, sourceUrl };
    }

    it('opens send and bookmark actions in the current forced theme and keeps the live send draft on reset', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const { context } = await loadLocateAction({ ok: true });
        const settings = structuredClone(DEFAULT_SETTINGS);
        settings.appearance = { themeMode: 'dark', accentColor: '#ee44aa', fontSizePx: 20 };
        settingsSnapshotListener?.({ settings });
        const actions = panelShow.mock.calls[0][3].actions;
        const host = document.createElement('div');
        host.id = 'aimd-reader-panel-host';
        document.body.append(host);
        const shadow = host.attachShadow({ mode: 'open' });
        const anchorEl = document.createElement('button');
        shadow.append(anchorEl);
        await actions.find((action: any) => action.id === 'send').onClick({ ...context, shadow, anchorEl });
        const popover = shadow.querySelector<HTMLElement>('.send-popover')!;
        expect.soft(popover.dataset.aimdTheme).toBe('dark');
        const draft = popover.querySelector('textarea')!;
        draft.value = 'Unsent text';
        await actions.find((action: any) => action.id === 'bookmark_toggle').onClick(context);
        expect.soft(bookmarkSaveDialogOpen).toHaveBeenCalledWith(expect.objectContaining({ theme: 'dark' }));
        settingsSnapshotListener?.({ settings: structuredClone(DEFAULT_SETTINGS) });
        expect(popover.dataset.aimdTheme).toBe('light');
        expect(draft.value).toBe('Unsent text');
        expect(bookmarkSaveDialogSetAppearance).toHaveBeenLastCalledWith(expect.objectContaining({
            theme: 'light', overrides: { baseFontScale: 1 },
        }));
    });

    it('keeps a newer storage appearance and shortcut snapshot when a Reader write resolves', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        await loadLocateAction({ ok: true });
        let finish!: () => void;
        settingsClientSetCategoryResult.mockImplementationOnce(() => new Promise(resolve => {
            finish = () => resolve({ ok: true, data: { category: 'reader' } });
        }));
        const controller = panelSetReaderSettingsController.mock.calls[0][0];
        const pending = controller.onChange({ bodyFontSizePx: 22 });
        await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
        const newer = structuredClone(DEFAULT_SETTINGS);
        newer.appearance = { themeMode: 'dark', accentColor: '#cc3388', fontSizePx: 20 };
        newer.shortcuts.enabled = false;
        newer.reader.showOutlineInReader = false;
        newer.reader.bodyFontSizePx = 19;
        settingsSnapshotListener?.({ settings: newer });
        finish();
        await pending;
        expect.soft(document.documentElement.dataset.aimdTheme).toBe('dark');
        expect.soft(panelSetAppearance).toHaveBeenLastCalledWith(expect.objectContaining({
            theme: 'dark', overrides: { accentColor: '#cc3388', baseFontScale: 1.25 },
        }));
        expect(panelSetReaderSettings).toHaveBeenLastCalledWith(expect.objectContaining({
            showOutlineInReader: false, bodyFontSizePx: 19,
        }));
    });

    it('reports locate success only for a positive source outcome and allows the full navigation budget', async () => {
        const { action, context } = await loadLocateAction({ ok: true, data: { located: true } });

        await action.onClick(context);

        const locateCall = sendExtRequest.mock.calls.find(([request]) => request.type === 'readerSession:locate')!;
        expect(locateCall[0]).toMatchObject({ type: 'readerSession:locate', payload: {
            sessionId: 'session-1', position: 4, messageId: 'assistant-1',
        } });
        expect(locateCall[1]).toEqual({ timeoutMs: 20_000 });
        expect(locateCall[1].timeoutMs).toBeGreaterThan(15_000);
        expect(context.notify).toHaveBeenCalledExactlyOnceWith('detachedReaderLocated');
        expect(showConversationNavigationFailure).not.toHaveBeenCalled();
    });

    it.each([false, undefined, 'true', 1])('does not treat a routed protocol success with located=%s as a successful locate', async (located) => {
        const { action, context } = await loadLocateAction({ ok: true, data: { located } });

        await action.onClick(context);

        expect(context.notify).not.toHaveBeenCalled();
        expect(showConversationNavigationFailure).not.toHaveBeenCalled();
    });

    it('shows the shared failure fallback in Reader when the locate transport cannot reach its source', async () => {
        const { action, context, sourceUrl } = await loadLocateAction({
            ok: false, errorCode: 'TIMEOUT', message: 'Runtime request timed out',
            failure: { kind: 'transport', code: 'TIMEOUT', message: 'Runtime request timed out', delivery: 'unknown' },
        });

        await action.onClick(context);

        expect(showConversationNavigationFailure).toHaveBeenCalledExactlyOnceWith(
            { ok: false, reason: 'source-unavailable' }, sourceUrl, 'assistant-1',
        );
        expect(context.notify).not.toHaveBeenCalled();
    });

    it('marks an identified bookmark by message ID when its stored ordinal changed', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const url = 'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc';
        const session = {
            sessionId: 'session-1', sourceTabId: 10, readerTabId: 11, sourceUrl: url,
            snapshot: {
                items: [{ id: 'assistant-1', userPrompt: 'Prompt', content: 'Answer', meta: { position: 4, assistantMessageId: 'assistant-1', messageId: 'assistant-1' } }],
                startIndex: 0, sourceUrl: url, theme: 'light' as const, createdAt: 1, updatedAt: 1,
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') return { ok: true, data: { settings: structuredClone(DEFAULT_SETTINGS) } };
            if (request.type === 'readerSession:get') return { ok: true, data: { session } };
            if (request.type === 'bookmarks:list') return { ok: true, data: { bookmarks: [{ url, urlWithoutProtocol: url.slice(8), position: 1, messageId: 'assistant-1', userMessage: 'Prompt', timestamp: 1, title: 'Prompt', platform: 'ChatGPT', folderPath: 'Import' }] } };
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(panelShow).toHaveBeenCalledOnce());

        expect(panelShow.mock.calls[0][0][0].meta.bookmarked).toBe(true);
        expect(sendExtRequest.mock.calls.some(([request]) => request.type === 'bookmarks:positions')).toBe(false);
    });

    it('passes the forced interface theme to Reader instead of the source page theme', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        settings.appearance.themeMode = 'light';
        const session = {
            sessionId: 'session-1', sourceTabId: 10, readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer' }],
                startIndex: 0, sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'dark' as const, createdAt: 1, updatedAt: 1,
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') return { ok: true, data: { settings } };
            if (request.type === 'readerSession:get') return { ok: true, data: { session } };
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [] } };
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(panelShow).toHaveBeenCalledTimes(1));
        expect(panelSetAppearance).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'light' }));
        expect(panelShow).toHaveBeenCalledWith(expect.any(Array), 0, 'light', expect.any(Object));
    });

    it('shows a runtime failure instead of misreporting a disconnected session as expired', async () => {
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockResolvedValue({
            ok: false,
            errorCode: 'CONTEXT_INVALIDATED',
            message: 'Extension context invalidated.',
            failure: {
                kind: 'transport',
                code: 'CONTEXT_INVALIDATED',
                message: 'Extension context invalidated.',
                delivery: 'not-sent',
            },
        });

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(document.body.textContent).toContain('detachedReaderSettingsFailed'));

        expect(document.body.textContent).not.toContain('detachedReaderSessionExpired');
        expect(panelShow).not.toHaveBeenCalled();
    });

    it.each([
        ['NOT_FOUND', 'detachedReaderSessionExpired'],
        ['PERMISSION_DENIED', 'detachedReaderSessionDenied'],
        ['SOURCE_UNAVAILABLE', 'detachedReaderSessionLoadFailed'],
    ])('distinguishes session failure %s', async (code, message) => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => request.type === 'settings:getAll'
            ? { ok: true, data: { settings: structuredClone(DEFAULT_SETTINGS) } }
            : { ok: false, failure: { kind: 'protocol', code, message: 'private error detail' } });
        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(document.body.textContent).toContain(message));
        expect(document.body.textContent).not.toContain('private error detail');
        expect(panelShow).not.toHaveBeenCalled();
    });

    it('identifies display failures separately from session loading', async () => {
        panelShow.mockRejectedValueOnce(new Error('private content must not appear'));
        await loadLocateAction({ ok: true, data: { located: true } });
        await vi.waitFor(() => expect(document.body.textContent).toContain('detachedReaderRenderFailed'));
        expect(document.body.textContent).toContain('[render:UNEXPECTED]');
        expect(document.body.textContent).not.toContain('private content');
    });

    it('does not interpret a missing reader session payload as an expired session', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') {
                return { ok: true, data: { settings: structuredClone(DEFAULT_SETTINGS) } };
            }
            if (request.type === 'readerSession:get') return { ok: true, data: {} };
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(document.body.textContent).toContain('detachedReaderSessionInvalid'));

        expect(document.body.textContent).not.toContain('detachedReaderSessionExpired');
        expect(panelShow).not.toHaveBeenCalled();
    });

    it('treats only an explicit null reader session as expired', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') {
                return { ok: true, data: { settings: structuredClone(DEFAULT_SETTINGS) } };
            }
            if (request.type === 'readerSession:get') return { ok: true, data: { session: null } };
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(document.body.textContent).toContain('detachedReaderSessionExpired'));

        expect(panelShow).not.toHaveBeenCalled();
    });

    it('rejects a malformed reader session record instead of mounting or reporting expiration', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') {
                return { ok: true, data: { settings: structuredClone(DEFAULT_SETTINGS) } };
            }
            if (request.type === 'readerSession:get') {
                return { ok: true, data: { session: { sessionId: 'session-1', snapshot: 'malformed' } } };
            }
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(document.body.textContent).toContain('detachedReaderSessionInvalid'));

        expect(document.body.textContent).not.toContain('detachedReaderSessionExpired');
        expect(panelShow).not.toHaveBeenCalled();
    });

    it('rejects malformed reader item metadata instead of coercing session identity fields', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer', meta: { position: '1' } }],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'light' as const,
                createdAt: 1,
                updatedAt: 1,
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') {
                return { ok: true, data: { settings: structuredClone(DEFAULT_SETTINGS) } };
            }
            if (request.type === 'readerSession:get') return { ok: true, data: { session } };
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(document.body.textContent).toContain('detachedReaderSessionInvalid'));

        expect(panelShow).not.toHaveBeenCalled();
    });

    it('rejects a malformed annotation document inside an otherwise valid reader session', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer' }],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'light' as const,
                createdAt: 1,
                updatedAt: 1,
                annotationDocument: { platform: 'chatgpt', conversationId: 42 },
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') {
                return { ok: true, data: { settings: structuredClone(DEFAULT_SETTINGS) } };
            }
            if (request.type === 'readerSession:get') return { ok: true, data: { session } };
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(document.body.textContent).toContain('detachedReaderSessionInvalid'));

        expect(panelShow).not.toHaveBeenCalled();
    });

    it('keeps reading available when bookmark positions are missing', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer', meta: { position: 1 } }],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'light' as const,
                createdAt: 1,
                updatedAt: 1,
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') {
                return { ok: true, data: { settings: structuredClone(DEFAULT_SETTINGS) } };
            }
            if (request.type === 'readerSession:get') return { ok: true, data: { session } };
            if (request.type === 'bookmarks:positions') return { ok: true, data: {} };
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(panelShow).toHaveBeenCalledTimes(1));

        expect(panelShow.mock.calls[0]?.[0][0].meta.bookmarkable).toBe(false);
    });

    it.each(['malformed', 'transport', 'list-transport'])('renders body and recovers on refresh after %s bookmark failure', async (fault) => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: fault === 'list-transport' ? 'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc' : 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer', meta: { position: 1 } }],
                startIndex: 0,
                sourceUrl: fault === 'list-transport' ? 'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc' : 'https://chatgpt.com/c/mock',
                theme: 'light' as const,
                createdAt: 1,
                updatedAt: 1,
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') {
                return { ok: true, data: { settings: structuredClone(DEFAULT_SETTINGS) } };
            }
            if (request.type === 'readerSession:get') return { ok: true, data: { session } };
            if (request.type === 'bookmarks:positions' || request.type === 'bookmarks:list') return fault === 'malformed'
                ? { ok: true, data: { positions: [1, '2', Number.NaN] } }
                : { ok: false, failure: { kind: 'transport', code: 'TIMEOUT', message: 'timeout', delivery: 'unknown' } };
            return { ok: true, data: {} };
            sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'readerSession:refresh') return { ok: true, data: { session } };
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [1] } };
            if (request.type === 'bookmarks:list') return { ok: true, data: { bookmarks: [] } };
            return { ok: true, data: {} };
        });
        const refresh = panelShow.mock.calls[0]?.[3].actions.find((action: any) => action.id === 'refresh');
        expect(refresh).toBeDefined();
        const bookmark = panelShow.mock.calls[0]?.[3].actions.find((action: any) => action.id === 'bookmark_toggle');
        expect(bookmark.isEnabled({ item: panelShow.mock.calls[0]?.[0][0] })).toBe(false);
        await refresh.onClick({ notify: vi.fn() });
        expect(panelReplaceItems).toHaveBeenCalledWith([expect.objectContaining({ content: 'Answer', meta: expect.objectContaining({ bookmarkable: true }) })], { preserveCurrentIdentity: true });
        expect(bookmark.isEnabled({ item: panelReplaceItems.mock.calls[0]?.[0][0] })).toBe(true);
    });

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(panelShow).toHaveBeenCalledTimes(1));

        expect(readerPanelCtor.mock.results.at(-1)?.value.notify).toHaveBeenCalledWith('detachedReaderBookmarksFailed', 6000);
        expect(panelShow.mock.calls[0]?.[0]).toEqual([expect.objectContaining({ content: 'Answer', meta: expect.objectContaining({ bookmarkable: false }) })]);
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'readerSession:refresh') return { ok: true, data: { session } };
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [1] } };
            if (request.type === 'bookmarks:list') return { ok: true, data: { bookmarks: [] } };
            return { ok: true, data: {} };
        });
        const refresh = panelShow.mock.calls[0]?.[3].actions.find((action: any) => action.id === 'refresh');
        expect(refresh).toBeDefined();
        const bookmark = panelShow.mock.calls[0]?.[3].actions.find((action: any) => action.id === 'bookmark_toggle');
        expect(bookmark.isEnabled({ item: panelShow.mock.calls[0]?.[0][0] })).toBe(false);
        await refresh.onClick({ notify: vi.fn() });
        expect(panelReplaceItems).toHaveBeenCalledWith([expect.objectContaining({ content: 'Answer', meta: expect.objectContaining({ bookmarkable: true }) })], { preserveCurrentIdentity: true });
        expect(bookmark.isEnabled({ item: panelReplaceItems.mock.calls[0]?.[0][0] })).toBe(true);
    });

    it('does not carry a failed Reader settings write into the next category save', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer' }],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'light' as const,
                createdAt: 1,
                updatedAt: 1,
            },
        };
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') return { ok: true, data: { settings } };
            if (request.type === 'readerSession:get') return { ok: true, data: { session } };
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [] } };
            return { ok: true, data: {} };
        });
        settingsClientSetCategoryResult
            .mockResolvedValueOnce({
                ok: false,
                errorCode: 'RECEIVER_UNAVAILABLE',
                message: 'Receiving end does not exist.',
                failure: {
                    kind: 'transport',
                    code: 'RECEIVER_UNAVAILABLE',
                    message: 'Receiving end does not exist.',
                    delivery: 'not-sent',
                },
            } as any)
            .mockResolvedValueOnce({ ok: true, data: { category: 'reader' } });
        window.location.hash = '#sessionId=session-1';

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(panelShow).toHaveBeenCalledTimes(1));
        const controller = panelSetReaderSettingsController.mock.calls[0][0];

        await expect(controller.onChange({ bodyFontSizePx: 22 })).rejects.toThrow('Receiving end does not exist.');
        await controller.onChange({ showOutlineInReader: false });

        expect(settingsClientSetCategoryResult.mock.calls[1][1]).toEqual({ showOutlineInReader: false });
    });

    it('serializes detached Reader writes without resending unrelated settings', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer' }],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'light' as const,
                createdAt: 1,
                updatedAt: 1,
            },
        };
        let resolveFirstWrite: ((result: { ok: true; data: { category: 'reader' } }) => void) | null = null;
        sendExtRequest.mockImplementation((request: any) => {
            if (request.type === 'settings:getAll') return Promise.resolve({ ok: true, data: { settings } });
            if (request.type === 'readerSession:get') return Promise.resolve({ ok: true, data: { session } });
            if (request.type === 'bookmarks:positions') return Promise.resolve({ ok: true, data: { positions: [] } });
            return Promise.resolve({ ok: true, data: {} });
        });
        settingsClientSetCategoryResult
            .mockImplementationOnce(() => new Promise((resolve) => {
                resolveFirstWrite = resolve;
            }))
            .mockResolvedValueOnce({ ok: true, data: { category: 'reader' } });
        window.location.hash = '#sessionId=session-1';

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(panelShow).toHaveBeenCalledTimes(1));
        const controller = panelSetReaderSettingsController.mock.calls[0][0];
        const firstWrite = controller.onChange({ bodyFontSizePx: 22 });
        const secondWrite = controller.onChange({ showOutlineInReader: false });

        await Promise.resolve();
        expect(settingsClientSetCategoryResult).toHaveBeenCalledTimes(1);

        resolveFirstWrite?.({ ok: true, data: { category: 'reader' } });
        await Promise.all([firstWrite, secondWrite]);

        expect(settingsClientSetCategoryResult.mock.calls).toEqual([
            ['reader', { bodyFontSizePx: 22 }],
            ['reader', { showOutlineInReader: false }],
        ]);
    });

    it('rejects a successful refresh envelope whose reader session payload is missing', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer' }],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'light' as const,
                createdAt: 1,
                updatedAt: 1,
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') return { ok: true, data: { settings } };
            if (request.type === 'readerSession:get') return { ok: true, data: { session } };
            if (request.type === 'readerSession:refresh') return { ok: true, data: {} };
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [] } };
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(panelShow).toHaveBeenCalledTimes(1));
        const refreshAction = panelShow.mock.calls[0][3].actions.find((action: any) => action.id === 'refresh');
        const currentItem = panelShow.mock.calls[0][0][0];

        await expect(refreshAction.onClick({
            item: currentItem,
            index: 0,
            items: panelShow.mock.calls[0][0],
            notify: vi.fn(),
            rerender: vi.fn(),
        })).rejects.toMatchObject({
            name: 'RuntimeClientRequestError',
            failure: {
                kind: 'transport',
                code: 'INVALID_RESPONSE',
                delivery: 'unknown',
            },
        });
        expect(panelReplaceItems).not.toHaveBeenCalled();
    });


    it('refreshes in place and preserves the current typed identity instead of reopening at the fresh tail', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = { ...structuredClone(DEFAULT_SETTINGS), language: 'en' as const };
        const initialSession = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [
                    { id: 'old-a1', userPrompt: 'Question 1', content: 'Old answer 1', meta: { position: 1, roundId: 'round-1', userMessageId: 'u1', assistantMessageId: 'old-a1', messageId: 'old-a1' } },
                    { id: 'old-a2', userPrompt: 'Question 2', content: 'Old answer 2', meta: { position: 2, roundId: 'round-2', userMessageId: 'u2', assistantMessageId: 'old-a2', messageId: 'old-a2' } },
                ],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'light' as const,
                createdAt: 1,
                updatedAt: 1,
            },
        };
        const refreshedSession = {
            ...initialSession,
            snapshot: {
                ...initialSession.snapshot,
                items: [
                    { id: 'new-a1', userPrompt: 'Question 1', content: 'New answer 1', meta: { position: 1, roundId: 'round-1', userMessageId: 'u1', assistantMessageId: 'new-a1', messageId: 'new-a1' } },
                    { id: 'new-a2', userPrompt: 'Question 2', content: 'New answer 2', meta: { position: 2, roundId: 'round-2', userMessageId: 'u2', assistantMessageId: 'new-a2', messageId: 'new-a2' } },
                ],
                startIndex: 1,
                updatedAt: 2,
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') return { ok: true, data: { settings } };
            if (request.type === 'readerSession:get') return { ok: true, data: { session: initialSession } };
            if (request.type === 'readerSession:refresh') return { ok: true, data: { session: refreshedSession } };
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [1] } };
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(panelShow).toHaveBeenCalledTimes(1));
        const refreshAction = panelShow.mock.calls[0][3].actions.find((action: any) => action.id === 'refresh');
        const currentItem = panelShow.mock.calls[0][0][0];

        await refreshAction.onClick({
            item: currentItem,
            index: 0,
            items: panelShow.mock.calls[0][0],
            notify: vi.fn(),
            rerender: vi.fn(),
        });

        expect(panelShow).toHaveBeenCalledTimes(1);
        expect(panelReplaceItems).toHaveBeenCalledWith(
            [
                expect.objectContaining({
                    id: 'new-a1',
                    meta: expect.objectContaining({
                        position: 1,
                        roundId: 'round-1',
                        userMessageId: 'u1',
                        assistantMessageId: 'new-a1',
                        bookmarked: true,
                    }),
                }),
                expect.objectContaining({ id: 'new-a2' }),
            ],
            { preserveCurrentIdentity: true },
        );
    });

    it('syncs page appearance without broadcasting Reader-owned layout settings', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = {
            ...DEFAULT_SETTINGS,
            language: 'en',
            appearance: {
                ...DEFAULT_SETTINGS.appearance,
                fontSizePx: 18,
                accentColor: '#2563eb',
            },
            reader: {
                ...DEFAULT_SETTINGS.reader,
                bodyFontSizePx: 19,
                contentMaxWidthPx: 1180,
            },
        };
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer' }],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'dark',
                createdAt: 1,
                updatedAt: 1,
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') {
                return { ok: true, data: { settings } };
            }
            if (request.type === 'readerSession:get') {
                return { ok: true, data: { session } };
            }
            if (request.type === 'readerSession:draft') {
                return { ok: true, data: { text: 'source composer draft' } };
            }
            if (request.type === 'prompts:list') {
                return {
                    ok: true,
                    data: {
                        prompts: [
                            {
                                id: 'rewrite',
                                title: 'Rewrite Clearly',
                                content: 'Rewrite this clearly:\n{{cursor}}',
                                triggerText: 'rewrite',
                                contexts: ['composer', 'readerComment'],
                                favorite: false,
                                enabled: true,
                                createdAt: 1,
                                updatedAt: 1,
                                lastUsedAt: null,
                            },
                        ],
                    },
                };
            }
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [] } };
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        expect(document.documentElement.getAttribute('data-aimd-theme')).toBe('dark');
        expect(ensurePageTokens).toHaveBeenLastCalledWith(expect.objectContaining({
            accentColor: '#2563eb',
            baseFontScale: 18 / 16,
        }));
        expect(ensurePageTokens).toHaveBeenLastCalledWith(expect.not.objectContaining({
            readerBodyFontSizePx: expect.anything(),
            readerContentWidthPx: expect.anything(),
        }));
        expect(panelSetAppearance).toHaveBeenCalledTimes(1);
        expect(panelSetAppearance).toHaveBeenLastCalledWith(expect.objectContaining({
            theme: 'dark',
            overrides: expect.objectContaining({ accentColor: '#2563eb' }),
        }));
        expect(panelSetAppearance).toHaveBeenLastCalledWith(expect.objectContaining({
            overrides: expect.not.objectContaining({
                readerBodyFontSizePx: expect.anything(),
                readerContentWidthPx: expect.anything(),
            }),
        }));
        expect(panelShow).toHaveBeenCalledWith(
            [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer', meta: undefined }],
            0,
            'dark',
            expect.objectContaining({ profile: 'conversation-reader' }),
        );
    });

    it('applies storage-backed locale and appearance updates once per distinct snapshot', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = {
            ...structuredClone(DEFAULT_SETTINGS),
            language: 'en' as const,
            appearance: {
                ...DEFAULT_SETTINGS.appearance,
                fontSizePx: 16,
                accentColor: '#2563eb',
            },
        };
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer' }],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'dark' as const,
                createdAt: 1,
                updatedAt: 1,
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') return { ok: true, data: { settings } };
            if (request.type === 'readerSession:get') return { ok: true, data: { session } };
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [] } };
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(panelShow).toHaveBeenCalledTimes(1));

        const updatedSettings = {
            ...structuredClone(settings),
            language: 'zh_CN' as const,
            appearance: {
                ...settings.appearance,
                fontSizePx: 20,
                accentColor: '#e11d48',
            },
            shortcuts: { enabled: false, overrides: {}, disabled: [] },
            chatgptBehavior: { ...settings.chatgptBehavior, promptAutocomplete: false },
        };
        settingsSnapshotListener?.({ settings: updatedSettings });
        expect(panelSetReaderSettings).toHaveBeenLastCalledWith(updatedSettings.reader);
        expect(panelSetShortcutSettings).toHaveBeenLastCalledWith(updatedSettings.shortcuts);

        await vi.waitFor(() => {
            expect(setLocale).toHaveBeenLastCalledWith('zh_CN');
            expect(panelSetAppearance).toHaveBeenCalledTimes(2);
        });
        expect(document.documentElement.getAttribute('data-aimd-theme')).toBe('dark');
        expect(panelSetAppearance).toHaveBeenLastCalledWith(expect.objectContaining({
            theme: 'dark',
            overrides: expect.objectContaining({
                accentColor: '#e11d48',
                baseFontScale: 20 / 16,
            }),
        }));

        settingsSnapshotListener?.({ settings: structuredClone(updatedSettings) });
        await Promise.resolve();

        expect(panelSetAppearance).toHaveBeenCalledTimes(2);
        expect(ensurePageTokens).toHaveBeenCalledTimes(3);
        expect(setLocale).toHaveBeenCalledTimes(2);
    });

    it('does not replace Reader content after disposal while refresh was pending', async () => {
        await loadLocateAction({ ok: true, data: { located: true } });
        const refresh = panelShow.mock.calls[0][3].actions.find((action: any) => action.id === 'refresh');
        let finish!: () => void;
        sendExtRequest.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({ ok: false, message: 'stale failure' }); }));
        const notify = vi.fn();
        const pending = refresh.onClick({ notify });
        await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
        window.dispatchEvent(new Event('pagehide'));
        finish(); await pending;
        expect(notify).not.toHaveBeenCalled();
        expect(panelReplaceItems).not.toHaveBeenCalled();
    });

    it('unsubscribes settings backflow when the detached Reader page is disposed', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = { ...structuredClone(DEFAULT_SETTINGS), language: 'en' as const };
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer' }],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'light' as const,
                createdAt: 1,
                updatedAt: 1,
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') return { ok: true, data: { settings } };
            if (request.type === 'readerSession:get') return { ok: true, data: { session } };
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [] } };
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(panelShow).toHaveBeenCalledTimes(1));

        expect(settingsClientInit).toHaveBeenCalledTimes(1);
        expect(settingsClientSubscribe).toHaveBeenCalledTimes(1);
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        expect(settingsClientUnsubscribe).not.toHaveBeenCalled();
        expect(readerPanelCtor.mock.results.at(-1)?.value.hide).not.toHaveBeenCalled();
        window.dispatchEvent(new Event('pagehide'));

        expect(settingsClientUnsubscribe).toHaveBeenCalledTimes(1);
        const appearanceCallsAfterDispose = panelSetAppearance.mock.calls.length;
        settingsSnapshotListener?.({
            settings: {
                ...structuredClone(settings),
                appearance: { ...settings.appearance, fontSizePx: 20 },
            },
        });
        await Promise.resolve();
        expect(panelSetAppearance).toHaveBeenCalledTimes(appearanceCallsAfterDispose);
    });

    it('wires detached Reader Prompt settings to the shared Prompt manager', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = { ...DEFAULT_SETTINGS, language: 'en' };
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer' }],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'light',
                createdAt: 1,
                updatedAt: 1,
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') {
                return { ok: true, data: { settings } };
            }
            if (request.type === 'readerSession:get') {
                return { ok: true, data: { session } };
            }
            if (request.type === 'readerSession:draft') {
                return { ok: true, data: { text: 'source composer draft' } };
            }
            if (request.type === 'prompts:list') {
                return {
                    ok: true,
                    data: {
                        prompts: [
                            {
                                id: 'prompt-1',
                                title: 'Reader shared prompt',
                                content: 'Please review this.',
                                triggerText: 'review',
                                contexts: ['composer', 'readerComment'],
                                favorite: false,
                                enabled: true,
                                createdAt: 1,
                                updatedAt: 1,
                                lastUsedAt: null,
                            },
                        ],
                    },
                };
            }
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [] } };
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        expect(panelSetPromptManagerController).toHaveBeenCalledWith(expect.objectContaining({
            onOpenManager: expect.any(Function),
            listReaderPrompts: expect.any(Function),
        }));

        const readerPrompts = await panelSetPromptManagerController.mock.calls[0][0].listReaderPrompts();
        expect(readerPrompts).toEqual([
            { id: 'prompt-1', title: 'Reader shared prompt', content: 'Please review this.' },
        ]);
        expect(sendExtRequest).toHaveBeenCalledWith(expect.objectContaining({
            type: 'prompts:list',
            payload: { context: 'readerComment' },
        }));

        const anchor = document.createElement('button');
        document.body.appendChild(anchor);
        await panelSetPromptManagerController.mock.calls[0][0].onOpenManager(anchor);
        await Promise.resolve();

        expect(sendExtRequest).toHaveBeenCalledWith(expect.objectContaining({
            type: 'prompts:list',
            payload: { context: 'all', includeDisabled: true },
        }));
        const host = document.getElementById('aimd-chatgpt-prompt-popover-host')!;
        expect(host).toBeTruthy();
        expect(host.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="insert-prompt"]')?.disabled).toBe(true);
    });

    it('opens the shared send popover for detached send instead of using a native prompt', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = { ...DEFAULT_SETTINGS, language: 'en' };
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer', meta: { position: 1 } }],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'light',
                createdAt: 1,
                updatedAt: 1,
            },
        };
        window.location.hash = '#sessionId=session-1';
        panelGetCommentExportContext.mockReturnValue({
            listReaderPrompts: async () => [{ id: 'review', title: 'Review', content: 'Review these notes:' }],
            template: [{ type: 'token', key: 'selected_source' }],
            promptPosition: 'top',
            sortMode: 'position',
            comments: [
                {
                    id: 'later', itemId: 'item-1', quoteText: 'later', sourceMarkdown: 'Later note', comment: 'later',
                    selectors: { textQuote: { exact: '', prefix: '', suffix: '' }, textPosition: { start: 20, end: 30 }, domRange: null, atomicRefs: [] },
                    createdAt: 1, updatedAt: 1,
                },
                {
                    id: 'earlier', itemId: 'item-1', quoteText: 'earlier', sourceMarkdown: 'Earlier note', comment: 'earlier',
                    selectors: { textQuote: { exact: '', prefix: '', suffix: '' }, textPosition: { start: 2, end: 10 }, domRange: null, atomicRefs: [] },
                    createdAt: 2, updatedAt: 2,
                },
            ],
        });
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') {
                return { ok: true, data: { settings } };
            }
            if (request.type === 'readerSession:get') {
                return { ok: true, data: { session } };
            }
            if (request.type === 'readerSession:draft') {
                return { ok: true, data: { text: 'source composer draft' } };
            }
            if (request.type === 'prompts:list') {
                return {
                    ok: true,
                    data: {
                        prompts: [
                            {
                                id: 'rewrite',
                                title: 'Rewrite Clearly',
                                content: 'Rewrite this clearly:\n{{cursor}}',
                                triggerText: 'rewrite',
                                contexts: ['composer', 'readerComment'],
                                favorite: false,
                                enabled: true,
                                createdAt: 1,
                                updatedAt: 1,
                                lastUsedAt: null,
                            },
                        ],
                    },
                };
            }
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [] } };
            if (request.type === 'readerSession:beforeSend') return { ok: true, data: { ready: true } };
            if (request.type === 'readerSession:send') return { ok: true, data: { sent: true } };
            return { ok: true, data: {} };
        });
        const promptSpy = vi.spyOn(window, 'prompt');

        await import('@/runtimes/reader/entry');
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        const options = panelShow.mock.calls[0][3];
        const sendAction = options.actions.find((action: any) => action.id === 'send');
        expect(sendAction).toBeTruthy();

        const host = document.createElement('div');
        document.body.appendChild(host);
        const shadow = host.attachShadow({ mode: 'open' });
        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);
        const button = document.createElement('button');
        footerLeft.appendChild(button);

        await sendAction.onClick({
            item: { id: 'item-1', userPrompt: 'Prompt', content: 'Answer', meta: { position: 1 } },
            index: 0,
            items: [],
            shadow,
            anchorEl: button,
            notify: vi.fn(),
            rerender: vi.fn(),
        });

        expect(promptSpy).not.toHaveBeenCalled();
        await Promise.resolve();
        await Promise.resolve();
        const popover = footerLeft.querySelector<HTMLElement>('.send-popover');
        expect(popover).toBeTruthy();
        const input = popover!.querySelector<HTMLTextAreaElement>('[data-role="text"]')!;
        expect(input.value).toBe('source composer draft');
        popover!.querySelector<HTMLButtonElement>('[data-action="insert-comments"]')!.click();
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        shadow.querySelector<HTMLButtonElement>('.comment-prompt-picker__item[data-prompt-id="review"]')!.click();
        await Promise.resolve();
        expect(input.value.indexOf('Earlier note')).toBeLessThan(input.value.indexOf('Later note'));
        input.value = '\\re';
        input.setSelectionRange(input.value.length, input.value.length);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await vi.waitFor(() => {
            const promptHost = document.getElementById('aimd-chatgpt-prompt-popover-host');
            expect(promptHost?.shadowRoot?.querySelector('[data-role="prompt-suggestion"]')?.textContent)
                .toContain('Rewrite Clearly');
        });

        input.value = 'hello from detached';
        popover!.querySelector<HTMLButtonElement>('[data-action="send"]')!.click();
        await Promise.resolve();
        await Promise.resolve();

        expect(sendExtRequest).toHaveBeenCalledWith(expect.objectContaining({
            type: 'readerSession:beforeSend',
            payload: { sessionId: 'session-1' },
        }), { timeoutMs: 4000 });
        expect(sendExtRequest).toHaveBeenCalledWith(expect.objectContaining({
            type: 'readerSession:send',
            payload: { sessionId: 'session-1', text: 'hello from detached' },
        }), { timeoutMs: 12000 });
    });

    it('syncs detached send popover draft edits back to the source composer when closed', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = { ...DEFAULT_SETTINGS, language: 'en' };
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer', meta: { position: 1 } }],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'light',
                createdAt: 1,
                updatedAt: 1,
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') {
                return { ok: true, data: { settings } };
            }
            if (request.type === 'readerSession:get') {
                return { ok: true, data: { session } };
            }
            if (request.type === 'readerSession:draft' && typeof request.payload.text === 'string') {
                return { ok: true, data: { written: true } };
            }
            if (request.type === 'readerSession:draft') {
                return { ok: true, data: { text: 'source composer draft' } };
            }
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [] } };
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        const options = panelShow.mock.calls[0][3];
        const sendAction = options.actions.find((action: any) => action.id === 'send');
        const host = document.createElement('div');
        document.body.append(host);
        const shadow = host.attachShadow({ mode: 'open' });
        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);
        const button = document.createElement('button');
        footerLeft.appendChild(button);

        await sendAction.onClick({
            item: { id: 'item-1', userPrompt: 'Prompt', content: 'Answer', meta: { position: 1 } },
            index: 0,
            items: [],
            shadow,
            anchorEl: button,
            notify: vi.fn(),
            rerender: vi.fn(),
        });
        await Promise.resolve();
        await Promise.resolve();

        const popover = footerLeft.querySelector<HTMLElement>('.send-popover')!;
        const input = popover.querySelector<HTMLTextAreaElement>('[data-role="text"]')!;
        input.focus();
        input.value = 'edited detached draft';
        popover.querySelector<HTMLButtonElement>('[data-action="close"]')!.click();
        await Promise.resolve();
        await Promise.resolve();
        expect(shadow.activeElement === button).toBe(true);
        host.remove();

        expect(sendExtRequest).toHaveBeenCalledWith(expect.objectContaining({
            type: 'readerSession:draft',
            payload: { sessionId: 'session-1', text: 'edited detached draft' },
        }), { timeoutMs: 4000 });
    });

    it('routes manual Prompt shortcuts in detached Reader with live disable, rebind, and pagehide cleanup', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const { getEffectiveBinding, getShortcutPlatform } = await import('@/core/shortcuts');
        const settings = {
            ...structuredClone(DEFAULT_SETTINGS), language: 'en',
            chatgptBehavior: { ...DEFAULT_SETTINGS.chatgptBehavior, promptAutocomplete: false },
            shortcuts: { enabled: true, overrides: {}, disabled: [] },
        };
        const session = {
            sessionId: 'session-1', sourceTabId: 10, readerTabId: 11, sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: { items: [{ id: 'item-1', userPrompt: 'Prompt', content: 'Answer' }], startIndex: 0, sourceUrl: 'https://chatgpt.com/c/mock', theme: 'light', createdAt: 1, updatedAt: 1 },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') return { ok: true, data: { settings } };
            if (request.type === 'readerSession:get') return { ok: true, data: { session } };
            if (request.type === 'readerSession:draft') return { ok: true, data: { text: '' } };
            if (request.type === 'prompts:list') return { ok: true, data: { prompts: [{ id: 'rewrite', title: 'Rewrite', content: 'Rewrite {{cursor}}', triggerText: 'rewrite', contexts: ['composer', 'readerComment'], favorite: false, enabled: true, createdAt: 1, updatedAt: 1, lastUsedAt: null }] } };
            if (request.type === 'prompts:recordUse') return { ok: true, data: { recorded: true } };
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [] } };
            return { ok: true, data: {} };
        });
        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(panelShow).toHaveBeenCalledOnce());
        const host = document.createElement('div'); host.id = 'aimd-reader-panel-host'; document.body.append(host);
        const shadow = host.attachShadow({ mode: 'open' });
        const anchor = document.createElement('button'); shadow.append(anchor);
        await panelShow.mock.calls[0][3].actions.find((action: any) => action.id === 'send').onClick({ shadow, anchorEl: anchor });
        const input = shadow.querySelector<HTMLTextAreaElement>('[data-role="text"]')!;
        input.focus(); input.value = '\\re'; input.setSelectionRange(3, 3);
        input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        await Promise.resolve();
        expect(sendExtRequest.mock.calls.some(([request]) => request.type === 'prompts:list')).toBe(false);
        input.value = 'before after'; input.setSelectionRange(7, 7);
        const platform = getShortcutPlatform(navigator.platform);
        const defaultBinding = getEffectiveBinding(settings.shortcuts, 'prompts.openSuggestions', platform)!;
        const key = (binding = defaultBinding) => {
            const event = new KeyboardEvent('keydown', { key: binding.code.replace(/^Key/, '').toLowerCase(), code: binding.code,
                ctrlKey: Boolean(binding.control) || (platform !== 'mac' && binding.primary), metaKey: platform === 'mac' && binding.primary,
                shiftKey: binding.shift, altKey: binding.alt, bubbles: true, composed: true, cancelable: true });
            input.dispatchEvent(event); return event;
        };
        expect(key().defaultPrevented).toBe(true);
        await vi.waitFor(() => expect(document.getElementById('aimd-chatgpt-prompt-popover-host')).toBeTruthy());
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }));
        expect(document.getElementById('aimd-chatgpt-prompt-popover-host')).toBeNull();
        settingsSnapshotListener?.({ settings: { ...settings, shortcuts: { ...settings.shortcuts, enabled: false } } });
        expect(key().defaultPrevented).toBe(false);
        const rebound = { ...settings, shortcuts: { enabled: true, overrides: { 'prompts.openSuggestions': { code: 'Digit7', primary: true, shift: true, alt: false } }, disabled: [] } };
        const reboundBinding = rebound.shortcuts.overrides['prompts.openSuggestions'];
        settingsSnapshotListener?.({ settings: rebound });
        expect(key().defaultPrevented).toBe(false);
        expect(key(reboundBinding).defaultPrevented).toBe(true);
        await vi.waitFor(() => expect(document.getElementById('aimd-chatgpt-prompt-popover-host')).toBeTruthy());
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true }));
        await vi.waitFor(() => expect(input.value).toBe('before Rewrite after'));
        window.dispatchEvent(new Event('pagehide'));
        expect(document.getElementById('aimd-chatgpt-prompt-popover-host')).toBeNull();
        expect(key(reboundBinding).defaultPrevented).toBe(false);
    });

    it('renders bookmark actions in detached reader and toggles through the shared bookmarks protocol', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = { ...DEFAULT_SETTINGS, language: 'en' };
        const canonicalPositions = new Set([1]);
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [
                    {
                        id: 'item-1',
                        userPrompt: 'Prompt',
                        content: 'Answer',
                        meta: {
                            position: 1,
                            messageId: 'assistant-1',
                            url: 'https://chatgpt.com/c/mock',
                        },
                    },
                ],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'light',
                createdAt: 1,
                updatedAt: 1,
            },
        };
        window.location.hash = '#sessionId=session-1';
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') {
                return { ok: true, data: { settings } };
            }
            if (request.type === 'readerSession:get') {
                return { ok: true, data: { session } };
            }
            if (request.type === 'bookmarks:positions') {
                return { ok: true, data: { positions: [...canonicalPositions] } };
            }
            if (request.type === 'bookmarks:remove') {
                canonicalPositions.delete(request.payload.position);
                return { ok: true, data: { removed: 1 } };
            }
            if (request.type === 'bookmarks:save') {
                canonicalPositions.add(request.payload.position);
                return { ok: true, data: { warnings: [] } };
            }
            return { ok: true, data: {} };
        });

        await import('@/runtimes/reader/entry');
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        expect(panelShow).toHaveBeenCalledWith(
            [expect.objectContaining({
                id: 'item-1',
                meta: expect.objectContaining({
                    position: 1,
                    bookmarked: true,
                    bookmarkable: true,
                }),
            })],
            0,
            'light',
            expect.any(Object),
        );

        const options = panelShow.mock.calls[0][3];
        const bookmarkAction = options.actions.find((action: any) => action.id === 'bookmark_toggle');
        expect(bookmarkAction).toBeTruthy();

        const notify = vi.fn();
        const rerender = vi.fn();
        const item = {
            id: 'item-1',
            userPrompt: 'Prompt',
            content: 'Answer',
            meta: {
                position: 1,
                messageId: 'assistant-1',
                url: 'https://chatgpt.com/c/mock',
                bookmarked: true,
            },
        };
        await bookmarkAction.onClick({
            item,
            index: 0,
            items: [item],
            notify,
            rerender,
        });

        expect(sendExtRequest).toHaveBeenCalledWith(expect.objectContaining({
            type: 'bookmarks:remove',
            payload: { url: 'https://chatgpt.com/c/mock', position: 1, messageId: 'assistant-1' },
        }), { recoverReadOnWake: false });
        expect(item.meta.bookmarked).toBe(false);
        expect(notify).toHaveBeenCalledWith('removedStatus');
        expect(rerender).toHaveBeenCalled();

        await bookmarkAction.onClick({
            item,
            index: 0,
            items: [item],
            notify,
            rerender,
        });

        expect(sendExtRequest).toHaveBeenCalledWith(expect.objectContaining({
            type: 'bookmarks:save',
            payload: expect.objectContaining({
                url: 'https://chatgpt.com/c/mock',
                position: 1,
                messageId: 'assistant-1',
                userMessage: 'Prompt',
                aiResponse: 'Answer',
                platform: 'ChatGPT',
                title: 'Saved title',
                folderPath: 'Saved/Folder',
            }),
        }), { recoverReadOnWake: false });
        expect(bookmarkSaveDialogOpen).toHaveBeenCalledWith(expect.objectContaining({
            theme: 'light',
            userPrompt: 'Prompt',
            existingTitle: 'Prompt',
            mode: 'create',
        }));
        expect(item.meta.bookmarked).toBe(true);
        expect(notify).toHaveBeenCalledWith('savedStatus');
    });

    it('fails closed when the canonical bookmark status response is malformed', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = { ...DEFAULT_SETTINGS, language: 'en' };
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{
                    id: 'item-1',
                    userPrompt: 'Prompt',
                    content: 'Answer',
                    meta: { position: 1, messageId: 'assistant-1', url: 'https://chatgpt.com/c/mock' },
                }],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'light',
                createdAt: 1,
                updatedAt: 1,
            },
        };
        let positionReadCount = 0;
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') return { ok: true, data: { settings } };
            if (request.type === 'readerSession:get') return { ok: true, data: { session } };
            if (request.type === 'bookmarks:positions') {
                positionReadCount += 1;
                return positionReadCount === 1
                    ? { ok: true, data: { positions: [] } }
                    : { ok: true, data: {} };
            }
            return { ok: true, data: {} };
        });
        window.location.hash = '#sessionId=session-1';

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(panelShow).toHaveBeenCalledTimes(1));
        const bookmarkAction = panelShow.mock.calls[0][3].actions
            .find((action: any) => action.id === 'bookmark_toggle');
        const item = {
            id: 'item-1',
            userPrompt: 'Prompt',
            content: 'Answer',
            meta: {
                position: 1,
                messageId: 'assistant-1',
                url: 'https://chatgpt.com/c/mock',
                bookmarked: false,
            },
        };
        const notify = vi.fn();
        const rerender = vi.fn();

        await bookmarkAction.onClick({ item, index: 0, items: [item], notify, rerender });

        expect(bookmarkSaveDialogOpen).not.toHaveBeenCalled();
        expect(sendExtRequest.mock.calls.some(([request]) => (
            request.type === 'bookmarks:save' || request.type === 'bookmarks:remove'
        ))).toBe(false);
        expect(item.meta.bookmarked).toBe(false);
        expect(rerender).not.toHaveBeenCalled();
        expect(notify).toHaveBeenCalledWith('Invalid bookmarks:positions response payload');
    });

    it('does not update detached Reader bookmark state for a malformed save acknowledgement', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = { ...DEFAULT_SETTINGS, language: 'en' };
        const session = {
            sessionId: 'session-1',
            sourceTabId: 10,
            readerTabId: 11,
            sourceUrl: 'https://chatgpt.com/c/mock',
            snapshot: {
                items: [{
                    id: 'item-1',
                    userPrompt: 'Prompt',
                    content: 'Answer',
                    meta: { position: 1, messageId: 'assistant-1', url: 'https://chatgpt.com/c/mock' },
                }],
                startIndex: 0,
                sourceUrl: 'https://chatgpt.com/c/mock',
                theme: 'light',
                createdAt: 1,
                updatedAt: 1,
            },
        };
        sendExtRequest.mockImplementation(async (request: any) => {
            if (request.type === 'settings:getAll') return { ok: true, data: { settings } };
            if (request.type === 'readerSession:get') return { ok: true, data: { session } };
            if (request.type === 'bookmarks:positions') return { ok: true, data: { positions: [] } };
            if (request.type === 'bookmarks:save') return { ok: true, data: {} };
            return { ok: true, data: {} };
        });
        window.location.hash = '#sessionId=session-1';

        await import('@/runtimes/reader/entry');
        await vi.waitFor(() => expect(panelShow).toHaveBeenCalledTimes(1));
        const bookmarkAction = panelShow.mock.calls[0][3].actions
            .find((action: any) => action.id === 'bookmark_toggle');
        const item = {
            id: 'item-1',
            userPrompt: 'Prompt',
            content: 'Answer',
            meta: {
                position: 1,
                messageId: 'assistant-1',
                url: 'https://chatgpt.com/c/mock',
                bookmarked: false,
            },
        };
        const notify = vi.fn();
        const rerender = vi.fn();

        await bookmarkAction.onClick({ item, index: 0, items: [item], notify, rerender });

        expect(bookmarkSaveDialogOpen).toHaveBeenCalledTimes(1);
        expect(item.meta.bookmarked).toBe(false);
        expect(rerender).not.toHaveBeenCalled();
        expect(bookmarkSubmitError).toBe('Invalid bookmarks:save response payload');
    });
});
