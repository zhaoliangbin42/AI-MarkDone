vi.mock('@/ui/content/controllers/ChatGPTReplyOutlineController', () => ({ ChatGPTReplyOutlineController: class { init() {} setSettings() {} setAppearance() {} dispose() {} } }));
vi.mock('@/ui/content/controllers/ChatGPTConversationSearchController', () => ({ ChatGPTConversationSearchController: class { open() {} setAppearance() {} dispose() {} } }));
vi.mock('@/ui/content/components/InputEnhancementPopover', () => ({ InputEnhancementPopover: class { updateSettings = vi.fn(); setAppearance = vi.fn(); close = vi.fn(); toggle = vi.fn(); } }));
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConversationSurfaceFrameV1 } from '@/contracts/conversationSurface';
import type { ConversationNavigationCoordinatorOptionsV1 } from '@/services/content/ConversationNavigationCoordinator';

const ensurePageTokens = vi.fn();
const mathClickEnable = vi.fn();
const mathClickObserveContainers = vi.fn();
const mathClickDisable = vi.fn();
const mathClickSetFormulaSettings = vi.fn();
const mathClickSetAppearance = vi.fn();
const mathClickCtor = vi.fn(function () {
    return {
        enable: mathClickEnable,
        observeContainers: mathClickObserveContainers,
        disable: mathClickDisable,
        setFormulaSettings: mathClickSetFormulaSettings,
        setAppearance: mathClickSetAppearance,
    };
});
let themeAtInit: 'light' | 'dark' = 'light';
const themeInit = vi.fn(() => {
    document.documentElement.setAttribute('data-aimd-theme', themeAtInit);
});
let themeListener: ((theme: 'light' | 'dark') => void) | null = null;
const themeSubscribe = vi.fn((listener: (theme: 'light' | 'dark') => void) => {
    themeListener = listener;
    listener(themeAtInit);
    return () => {
        if (themeListener === listener) themeListener = null;
    };
});
const themeManagerCtor = vi.fn(function () {
    return { init: themeInit, subscribe: themeSubscribe };
});
const readerPanelSetAppearance = vi.fn();
const readerPanelShow = vi.fn(async () => undefined);
const readerPanelFocusAnnotation = vi.fn(async () => true);
const readerPanelHide = vi.fn();
const readerRichAssetsPrepare = vi.fn(async () => ({ version: 1, leaseId: null, refs: [] }));
const readerRichAssetsRelease = vi.fn(async () => undefined);
const readerRichAssetsDispose = vi.fn(async () => undefined);
const readerPanelCtor = vi.fn(function () {
    return {
        setAppearance: readerPanelSetAppearance,
        setRenderCodeInReader: vi.fn(),
        setShowOutlineInReader: vi.fn(),
        setContentMaxWidthPx: vi.fn(),
        setReaderSettings: vi.fn(),
        setContentCleanupSettings: vi.fn(),
        setReaderSettingsController: vi.fn(),
        setPromptManagerController: vi.fn(),
        setCommentExportSettings: vi.fn(),
        isShowingConversationReader: vi.fn(() => false),
        getItemsSnapshot: vi.fn(() => []),
        appendItem: vi.fn(async () => undefined),
        replaceItems: vi.fn(async () => undefined),
        show: readerPanelShow,
        focusAnnotation: readerPanelFocusAnnotation,
        hide: readerPanelHide,
    };
});
const sendControllerSetAppearance = vi.fn();
const sendControllerCtor = vi.fn(function () {
    return {
        setAppearance: sendControllerSetAppearance,
        setPromptAutocompleteController: vi.fn(),
    };
});
const settingsInit = vi.fn();
const settingsSubscribe = vi.fn();
const settingsGetCached = vi.fn(() => null);
const settingsGetCategoryResult = vi.fn(async () => ({ ok: true, data: null } as const));
const settingsSetCategory = vi.fn(async () => true);
const settingsSetCategoryResult = vi.fn(async () => ({ ok: true, data: null } as const));
let settingsSubscriber: ((snap: any) => void) | null = null;
const settingsClientCtor = vi.fn(function () {
    return {
        init: settingsInit,
        subscribe: (fn: (snap: any) => void) => {
            settingsSubscriber = fn;
            return settingsSubscribe(fn);
        },
        getCached: settingsGetCached,
        getCategoryResult: settingsGetCategoryResult,
        setCategory: settingsSetCategory,
        setCategoryResult: settingsSetCategoryResult,
    };
});
const bookmarksControllerRefreshAll = vi.fn(async () => {});
const bookmarksControllerRefreshPositions = vi.fn(async () => {});
const bookmarksControllerRefreshPageBookmarkStatus = vi.fn(async () => false);
const bookmarksControllerSetPageBookmarkSaved = vi.fn(async (_params: unknown, saved: boolean) => ({ ok: true, data: { saved } }));
const bookmarksControllerReadPageBookmarkStatus = vi.fn(async () => ({ ok: true, data: { saved: false } }));
const bookmarksControllerIsCurrentPageBookmarked = vi.fn(() => false);
const bookmarksControllerGetDefaultFolderPath = vi.fn(() => 'Import');
const bookmarksControllerSetPanelStatus = vi.fn();
const bookmarksControllerSetAppearance = vi.fn();
const bookmarksControllerCtor = vi.fn(function () {
    return {
        refreshAll: bookmarksControllerRefreshAll,
        refreshPositionsForUrl: bookmarksControllerRefreshPositions,
        refreshPageBookmarkStatus: bookmarksControllerRefreshPageBookmarkStatus,
        readPageBookmarkStatus: bookmarksControllerReadPageBookmarkStatus,
        setPageBookmarkSaved: bookmarksControllerSetPageBookmarkSaved,
        isCurrentPageBookmarked: bookmarksControllerIsCurrentPageBookmarked,
        getDefaultFolderPath: bookmarksControllerGetDefaultFolderPath,
        setPanelStatus: bookmarksControllerSetPanelStatus,
        setAppearance: bookmarksControllerSetAppearance,
    };
});
const bookmarksToggle = vi.fn(async () => {});
const bookmarksShow = vi.fn(async () => {});
const bookmarksHide = vi.fn();
const bookmarksPanelCtor = vi.fn(function () {
    return { toggle: bookmarksToggle, show: bookmarksShow, hide: bookmarksHide };
});
const submitPageBookmark = async (params?: Parameters<import('@/ui/content/bookmarks/save/BookmarkSaveDialog').BookmarkSaveDialog['open']>[0]) => {
    const draft = { title: 'Saved page title', folderPath: 'Saved/Pages' };
    expect(await params?.onSave?.(draft)).toBeNull();
    return { ok: true, ...draft };
};
const bookmarkSaveDialogOpen = vi.fn(submitPageBookmark);
const bookmarkSaveDialogSetAppearance = vi.fn();
const saveMessagesDialogSetAppearance = vi.fn();
const saveMessagesDialogClose = vi.fn();
const messageToolbarsInit = vi.fn();
const messageToolbarsSetAppearance = vi.fn();
const messageToolbarsSetBehaviorFlags = vi.fn();
const messageToolbarsSetExportSettings = vi.fn();
const messageToolbarsDispose = vi.fn();
const messageToolbarCtor = vi.fn(function () {
    return {
        init: messageToolbarsInit,
        setAppearance: messageToolbarsSetAppearance,
        setBehaviorFlags: messageToolbarsSetBehaviorFlags,
        setExportSettings: messageToolbarsSetExportSettings,
        setContentCleanupSettings: vi.fn(),
        dispose: messageToolbarsDispose,
    };
});
const directoryInit = vi.fn();
const directorySetEnabled = vi.fn();
const directorySetDisplayMode = vi.fn();
const directorySetPromptLabelMode = vi.fn();
const directorySetRightInsetPx = vi.fn();
const directorySetPreviewMaxChars = vi.fn();
const directorySetPreviewFontSizePx = vi.fn();
const directorySetPreviewActionsFactory = vi.fn();
const directorySetPreviewToolbarFactory = vi.fn();
const directorySetAppearance = vi.fn();
const directorySetNavigationControls = vi.fn();
const directoryDispose = vi.fn();
const directoryCtor = vi.fn(function () {
    return {
        init: directoryInit,
        setEnabled: directorySetEnabled,
        setDisplayMode: directorySetDisplayMode,
        setPromptLabelMode: directorySetPromptLabelMode,
        setRightInsetPx: directorySetRightInsetPx,
        setPreviewMaxChars: directorySetPreviewMaxChars,
        setPreviewFontSizePx: directorySetPreviewFontSizePx,
        setPreviewActionsFactory: directorySetPreviewActionsFactory,
        setPreviewToolbarFactory: directorySetPreviewToolbarFactory,
        setAppearance: directorySetAppearance,
        setNavigationControls: directorySetNavigationControls,
        dispose: directoryDispose,
    };
});
const officialNavigationSetEnabled = vi.fn();
const officialNavigationDispose = vi.fn();
const officialNavigationCtor = vi.fn(function () {
    return {
        setEnabled: officialNavigationSetEnabled,
        dispose: officialNavigationDispose,
    };
});
const viewportResizeSuspendInit = vi.fn();
const viewportResizeSuspendDispose = vi.fn();
const viewportResizeSuspendCtor = vi.fn(function () {
    return {
        init: viewportResizeSuspendInit,
        dispose: viewportResizeSuspendDispose,
    };
});
const sendPositionRestoreInit = vi.fn();
const sendPositionRestoreDispose = vi.fn();
const sendPositionRestoreSetEnabled = vi.fn();
const sendPositionRestoreSetEnterKeyNewlineEnabled = vi.fn();
const sendPositionRestoreCtor = vi.fn(function () {
    return {
        init: sendPositionRestoreInit,
        dispose: sendPositionRestoreDispose,
        setEnabled: sendPositionRestoreSetEnabled,
        setEnterKeyNewlineEnabled: sendPositionRestoreSetEnterKeyNewlineEnabled,
    };
});
const composerEnterInit = vi.fn();
const composerEnterDispose = vi.fn();
const composerInputEnhancementSetSettings = vi.fn();
const composerSetAppearance = vi.fn();
let composerEditingOptions: { onInputEnhancementChange?: (settings: any) => Promise<boolean> } | null = null;
const composerEnterCtor = vi.fn(function (_adapter: unknown, options: typeof composerEditingOptions) {
    composerEditingOptions = options;
    return {
        init: composerEnterInit,
        dispose: composerEnterDispose,
        setInputEnhancementSettings: composerInputEnhancementSetSettings,
        setFormulaAssetFontSize: vi.fn(),
        setAppearance: composerSetAppearance,
    };
});
const messageStepperInit = vi.fn();
const messageStepperDispose = vi.fn();
const messageStepperSetKeyboardEnabled = vi.fn();
const messageStepperSetVisible = vi.fn();
const messageStepperSetPageBookmarkControlVisible = vi.fn();
const messageStepperSetDetachedReaderControlVisible = vi.fn();
const messageStepperSetPromptControlVisible = vi.fn();
const messageStepperSetPageBookmarked = vi.fn();
const messageStepperSetAppearance = vi.fn();
const messageStepperSetInputEnhancementEnabled = vi.fn();
const messageStepperCtor = vi.fn(function () {
    return {
        init: messageStepperInit,
        dispose: messageStepperDispose,
        setKeyboardEnabled: messageStepperSetKeyboardEnabled,
        setVisible: messageStepperSetVisible,
        setPageBookmarkControlVisible: messageStepperSetPageBookmarkControlVisible,
        setDetachedReaderControlVisible: messageStepperSetDetachedReaderControlVisible,
        setPromptControlVisible: messageStepperSetPromptControlVisible,
        setPinnedActions: vi.fn(),
        setInputEnhancementControlVisible: vi.fn(),
        setInputEnhancementEnabled: messageStepperSetInputEnhancementEnabled,
        setPageBookmarked: messageStepperSetPageBookmarked,
        setAppearance: messageStepperSetAppearance,
    };
});
const promptLibraryClient = {
    listPrompts: vi.fn(async () => []),
    savePrompt: vi.fn(),
    deletePrompt: vi.fn(),
    restoreDefaults: vi.fn(),
    recordUse: vi.fn(),
};
const createPromptLibraryClient = vi.fn(() => promptLibraryClient);
const promptAutocompleteInit = vi.fn();
const promptAutocompleteDispose = vi.fn();
const promptAutocompleteOpenManager = vi.fn(async () => undefined);
const promptAutocompleteSetAppearance = vi.fn();
const promptAutocompleteSetEnabled = vi.fn();
const promptAutocompleteSetFormulaAuthoringEnabled = vi.fn();
const promptAutocompleteSetAnnotationComposer = vi.fn();
const promptAutocompleteCtor = vi.fn(function () {
    return {
        init: promptAutocompleteInit,
        dispose: promptAutocompleteDispose,
        openManager: promptAutocompleteOpenManager,
        setAppearance: promptAutocompleteSetAppearance,
        setEnabled: promptAutocompleteSetEnabled,
        setFormulaAuthoringEnabled: promptAutocompleteSetFormulaAuthoringEnabled,
        setAnnotationComposer: promptAutocompleteSetAnnotationComposer,
    };
});
const pageWidthInit = vi.fn();
const pageWidthDispose = vi.fn();
const pageWidthSetScale = vi.fn();
const pageWidthCtor = vi.fn(function () {
    return {
        init: pageWidthInit,
        dispose: pageWidthDispose,
        setScale: pageWidthSetScale,
    };
});
const atomicSelectionInit = vi.fn();
const atomicSelectionDispose = vi.fn();
const atomicSelectionSetMarkdownCopyShortcut = vi.fn();
const atomicSelectionCtor = vi.fn(function () {
    return {
        init: atomicSelectionInit,
        dispose: atomicSelectionDispose,
        setMarkdownCopyShortcut: atomicSelectionSetMarkdownCopyShortcut,
    };
});
const pageAnnotationTogglePanel = vi.fn();
const pageAnnotationInit = vi.fn();
const pageAnnotationDispose = vi.fn();
const pageAnnotationSetAppearance = vi.fn();
const pageAnnotationSetReaderSettings = vi.fn();
const pageAnnotationSetEnabled = vi.fn();
const pageAnnotationSetSelectionToolbarEnabled = vi.fn();
const pageAnnotationCtor = vi.fn(function () {
    return {
        init: pageAnnotationInit,
        toggleAnnotationPanel: pageAnnotationTogglePanel,
        dispose: pageAnnotationDispose,
        setAppearance: pageAnnotationSetAppearance,
        setReaderSettings: pageAnnotationSetReaderSettings,
        setEnabled: pageAnnotationSetEnabled,
        setAnnotationsEnabled: vi.fn(),
        setSelectionToolbarEnabled: pageAnnotationSetSelectionToolbarEnabled,
    };
});
const contentRuntimeInit = vi.fn();
const contentRuntimeSuspend = vi.fn();
const contentRuntimeDispose = vi.fn();
const contentRuntimeSource = {
    read: vi.fn(() => ({
        kind: 'unavailable' as const,
        document: null,
        snapshot: null,
        reason: 'source-unavailable' as const,
        retryable: true,
    })),
    subscribe: vi.fn(() => () => undefined),
    refresh: vi.fn(async () => contentRuntimeSource.read()),
    isCurrent: vi.fn(() => false),
};
const contentRuntimeMaterialization = {
    read: vi.fn(() => ({ token: 'materialization:0', entries: [] })),
    subscribe: vi.fn(() => () => undefined),
    resolveElement: vi.fn(() => null),
    locate: vi.fn(async () => 'unavailable' as const),
};
const unsubscribeContentRuntimeSurface = vi.fn();
const subscribeContentRuntimeSurface = vi.fn((_listener: (frame: ConversationSurfaceFrameV1) => void) => unsubscribeContentRuntimeSurface);
const contentRuntimeCtor = vi.fn(function () {
    return {
        init: contentRuntimeInit,
        suspend: contentRuntimeSuspend,
        dispose: contentRuntimeDispose,
        setNavigationPort: vi.fn(),
        source: contentRuntimeSource,
        materialization: contentRuntimeMaterialization,
        surface: { subscribeFrame: subscribeContentRuntimeSurface },
    };
});
const setLocale = vi.fn(async () => {});
const setLazyContentFeatureLocale = vi.fn();
const t = vi.fn((key: string) => key);
const scrollToBookmarkTargetWithRetry = vi.fn(async () => ({ ok: true }));
const consumePendingNavigation = vi.fn(() => null);
const peekPendingNavigation = vi.fn(() => null);
const clearPendingNavigation = vi.fn();
const PENDING_NAVIGATION_EVENT = 'aimd:pending-navigation';
const isSamePageUrl = vi.fn((a: string, b: string) => a.replace(/[#?].*$/, '') === b.replace(/[#?].*$/, ''));
const navigateChatGPTDirectoryTarget = vi.fn(async () => ({ ok: true }));
const conversationNavigationNavigate = vi.fn(async () => ({ ok: true as const }));
const conversationNavigationCtor = vi.fn(function (_options: ConversationNavigationCoordinatorOptionsV1) {
    return {
        navigate: conversationNavigationNavigate,
        cancelActive: vi.fn(),
    };
});
const readComposer = vi.fn(() => ({ ok: true as const, kind: 'contenteditable' as const, text: 'source draft' }));
const isComposerStreaming = vi.fn(() => false);
const refreshDirectory = vi.fn();
const writeComposer = vi.fn(async () => ({ ok: true as const, kind: 'contenteditable' as const }));
const sendText = vi.fn(async () => ({ ok: true as const }));
const armChatGPTSendPositionRestore = vi.fn();
const collectFreshReaderContent = vi.fn(async () => ({
    items: [{ id: 'reader-item-1', userPrompt: 'Prompt', content: 'Answer' }],
    startIndex: 0,
}));
const isReaderContentSourceRevisionCurrent = vi.fn(() => true);
const buildReaderSessionSnapshot = vi.fn(async (input: any) => ({
    items: input.items,
    startIndex: input.startIndex,
    sourceUrl: input.sourceUrl,
    theme: input.theme,
    createdAt: 1,
    updatedAt: 1,
}));
let modalConfirmResult = true;
const modalConfirm = vi.fn(async () => modalConfirmResult);
const overlayUnmount = vi.fn();
const noticeSetAppearance = vi.fn();
const overlaySessionCtor = vi.fn(function () {
    return {
        modalHost: { confirm: modalConfirm },
        setAppearance: noticeSetAppearance,
        unmount: overlayUnmount,
    };
});
const addListener = vi.fn();
const runtimeSendMessage = vi.fn(async (message: any) => ({
    v: 1,
    id: message.id,
    type: message.type,
    ok: true,
    data: {},
}));
let runtimeMessageListener: ((msg: unknown) => void) | null = null;
const startFormulaOnlyRuntime = vi.fn();
let formulaOnlyProfile: any = null;
const markdownParserAdapter = { extractLatex: vi.fn() };

let adapterPlatformId = 'chatgpt';

vi.mock('@/drivers/content/adapters/registry', () => ({
    getAdapter: () => adapterPlatformId === 'unknown'
        ? null
        : ({
            getPlatformId: () => adapterPlatformId,
            getMessageSelector: () => '[data-testid="message"]',
            getObserverContainer: () => document.body,
            getMarkdownParserAdapter: () => markdownParserAdapter,
            isComposerStreaming,
            dispose: vi.fn(),
        }),
}));

vi.mock('@/runtimes/content/formulaOnlyRuntime', () => ({
    getFormulaOnlyPlatformProfile: () => formulaOnlyProfile,
    startFormulaOnlyRuntime,
}));

vi.mock('@/drivers/content/theme/theme-manager', () => ({
    ThemeManager: themeManagerCtor,
}));

vi.mock('@/ui/content/controllers/FormulaAssetHoverController', () => ({
    FormulaAssetHoverController: mathClickCtor,
}));

vi.mock('@/drivers/content/bookmarks/navigation', () => ({
    consumePendingNavigation,
    peekPendingNavigation,
    clearPendingNavigation,
    PENDING_NAVIGATION_EVENT,
    isSamePageUrl,
    isSameChatGPTConversationUrl: isSamePageUrl,
    scrollToBookmarkTargetWithRetry,
}));

vi.mock('@/ui/content/chatgptDirectory/navigation', () => ({
    navigateChatGPTDirectoryTarget,
}));

vi.mock('@/services/content/ConversationNavigationCoordinator', () => ({
    ConversationNavigationCoordinator: conversationNavigationCtor,
}));

vi.mock('@/drivers/shared/browser', () => ({
    browser: {
        runtime: {
            id: 'extension-id',
            onMessage: {
                addListener: (listener: (msg: unknown) => void) => {
                    runtimeMessageListener = listener;
                    addListener(listener);
                },
            },
            sendMessage: runtimeSendMessage,
        },
    },
}));

vi.mock('@/style/pageTokens', () => ({
    ensurePageTokens,
}));

vi.mock('@/ui/content/reader/ReaderPanel', () => ({
    ReaderPanel: readerPanelCtor,
}));

vi.mock('@/ui/content/controllers/MessageToolbarOrchestrator', () => ({
    MessageToolbarOrchestrator: messageToolbarCtor,
}));

vi.mock('@/ui/content/bookmarks/BookmarksPanel', () => ({
    BookmarksPanel: bookmarksPanelCtor,
}));

vi.mock('@/runtimes/content/lazyContentFeatures', () => ({
    createLazyAnnotationPanelRendererLoader: vi.fn(() => vi.fn(async () => (markdown: string) => markdown)),
    createLazyReaderRichAssetSessions: vi.fn(() => ({ prepare: readerRichAssetsPrepare, release: readerRichAssetsRelease, dispose: readerRichAssetsDispose })),
    createLazyReaderPanel: readerPanelCtor,
    createLazyBookmarksPanel: bookmarksPanelCtor,
    createLazySaveMessagesDialog: vi.fn(() => ({
        open: vi.fn(async () => undefined),
        close: saveMessagesDialogClose,
        setAppearance: saveMessagesDialogSetAppearance,
        setExportSettings: vi.fn(),
        setContentCleanupSettings: vi.fn(),
        setMarkdownFormulaFormat: vi.fn(),
    })),
    createLazyBookmarkSaveDialog: vi.fn(() => ({
        open: bookmarkSaveDialogOpen,
        setAppearance: bookmarkSaveDialogSetAppearance,
    })),
    createLazyCopyMessagePng: vi.fn(() => vi.fn(async () => ({ ok: true, noop: false }))),
    createLazyRunFormulaAssetAction: vi.fn(() => vi.fn(async () => ({ ok: true, status: 'copied' }))),
    createLazyRenderFormulaSvgAsset: vi.fn(() => vi.fn()),
    setLazyContentFeatureLocale,
}));

vi.mock('@/ui/content/bookmarks/save/bookmarkSaveDialogSingleton', () => ({
    bookmarkSaveDialog: {
        open: bookmarkSaveDialogOpen,
        setAppearance: bookmarkSaveDialogSetAppearance,
    },
}));

vi.mock('@/ui/content/bookmarks/BookmarksPanelController', () => ({
    BookmarksPanelController: bookmarksControllerCtor,
}));

vi.mock('@/drivers/content/settings/settingsClient', () => ({
    SettingsClient: settingsClientCtor,
}));

vi.mock('@/ui/content/components/i18n', () => ({
    setLocale,
    t,
}));

vi.mock('@/ui/content/overlay/OverlaySession', () => ({
    OverlaySession: overlaySessionCtor,
}));

vi.mock('@/services/reader/readerContentSource', () => ({
    collectFreshReaderContent,
    isReaderContentSourceRevisionCurrent,
}));

vi.mock('@/services/reader/readerSessionSnapshot', () => ({
    buildReaderSessionSnapshot,
}));

vi.mock('@/ui/content/controllers/ChatGPTDirectoryController', () => ({
    ChatGPTDirectoryController: directoryCtor,
}));

vi.mock('@/ui/content/controllers/ChatGPTOfficialNavigationVisibilityController', () => ({
    ChatGPTOfficialNavigationVisibilityController: officialNavigationCtor,
}));

vi.mock('@/ui/content/controllers/ViewportResizeSuspendController', () => ({
    ViewportResizeSuspendController: viewportResizeSuspendCtor,
}));

vi.mock('@/ui/content/controllers/ChatGPTSendPositionRestoreController', () => ({
    ChatGPTSendPositionRestoreController: sendPositionRestoreCtor,
}));

vi.mock('@/ui/content/controllers/ChatGPTComposerEditingController', () => ({
    ChatGPTComposerEditingController: composerEnterCtor,
}));

vi.mock('@/ui/content/controllers/ChatGPTMessageStepperController', () => ({
    ChatGPTMessageStepperController: messageStepperCtor,
}));

vi.mock('@/drivers/content/prompts/promptLibraryClient', () => ({
    createPromptLibraryClient,
}));

vi.mock('@/ui/content/controllers/ChatGPTPromptAutocompleteController', () => ({
    ChatGPTPromptAutocompleteController: promptAutocompleteCtor,
}));

vi.mock('@/ui/content/controllers/ChatGPTPageWidthController', () => ({
    ChatGPTPageWidthController: pageWidthCtor,
}));

vi.mock('@/ui/content/controllers/ChatGPTAtomicSelectionController', () => ({
    ChatGPTAtomicSelectionController: atomicSelectionCtor,
}));

vi.mock('@/ui/content/controllers/ChatGPTPageAnnotationController', () => ({
    ChatGPTPageAnnotationController: pageAnnotationCtor,
}));

vi.mock('@/runtimes/content/ChatGPTConversationContentRuntime', () => ({
    ChatGPTConversationContentRuntime: contentRuntimeCtor,
}));

vi.mock('@/runtimes/content/chatgptDirectoryRefresh', async (importOriginal) => ({
    ...await importOriginal<typeof import('@/runtimes/content/chatgptDirectoryRefresh')>(),
    refreshChatGPTMessageDirectory: refreshDirectory,
}));

vi.mock('@/ui/content/sending/SendController', () => ({
    SendController: sendControllerCtor,
}));

vi.mock('@/drivers/content/sending/composerPort', async () => {
    const actual = await vi.importActual<typeof import('@/drivers/content/sending/composerPort')>('@/drivers/content/sending/composerPort');
    return {
        ...actual,
        readComposer,
        writeComposer,
    };
});

vi.mock('@/services/sending/sendService', () => ({
    sendText,
}));

vi.mock('@/drivers/content/chatgpt/sendPositionRestoreEvents', () => ({
    armChatGPTSendPositionRestore,
}));

vi.mock('@/contracts/protocol', async () => {
    const actual = await vi.importActual<typeof import('@/contracts/protocol')>('@/contracts/protocol');
    return actual;
});

function appearanceConsumers() {
    return [
        mathClickSetAppearance,
        messageToolbarsSetAppearance,
        readerPanelSetAppearance,
        sendControllerSetAppearance,
        bookmarksControllerSetAppearance,
        saveMessagesDialogSetAppearance,
        bookmarkSaveDialogSetAppearance,
        directorySetAppearance,
        promptAutocompleteSetAppearance,
        composerSetAppearance,
        messageStepperSetAppearance,
    ];
}

afterEach(() => {
    vi.clearAllMocks();
    peekPendingNavigation.mockReset().mockReturnValue(null);
    consumePendingNavigation.mockReset().mockReturnValue(null);
    clearPendingNavigation.mockReset();
    isSamePageUrl.mockClear().mockImplementation((a: string, b: string) => a.replace(/[#?].*$/, '') === b.replace(/[#?].*$/, ''));
    runtimeSendMessage.mockImplementation(async (message: any) => ({
        v: 1,
        id: message.id,
        type: message.type,
        ok: true,
        data: {},
    }));
    promptLibraryClient.listPrompts.mockImplementation(async () => []);
    bookmarksControllerRefreshPageBookmarkStatus.mockImplementation(async () => false);
    bookmarksControllerSetPageBookmarkSaved.mockImplementation(async (_params, saved) => ({ ok: true, data: { saved } }));
    bookmarksControllerReadPageBookmarkStatus.mockImplementation(async () => ({ ok: true, data: { saved: false } }));
    bookmarksControllerIsCurrentPageBookmarked.mockReturnValue(false);
    bookmarksControllerGetDefaultFolderPath.mockReturnValue('Import');
    bookmarkSaveDialogOpen.mockImplementation(submitPageBookmark);
    collectFreshReaderContent.mockImplementation(async () => ({
        items: [{ id: 'reader-item-1', userPrompt: 'Prompt', content: 'Answer' }],
        startIndex: 0,
    }));
    isReaderContentSourceRevisionCurrent.mockReturnValue(true);
    buildReaderSessionSnapshot.mockImplementation(async (input: any) => ({
        items: input.items,
        startIndex: input.startIndex,
        sourceUrl: input.sourceUrl,
        theme: input.theme,
        createdAt: 1,
        updatedAt: 1,
    }));
    readComposer.mockReturnValue({ ok: true, kind: 'contenteditable', text: 'source draft' });
    settingsGetCached.mockReturnValue(null);
    settingsGetCategoryResult.mockResolvedValue({ ok: true, data: null });
    settingsSetCategoryResult.mockResolvedValue({ ok: true, data: null });
    themeAtInit = 'light';
    themeListener = null;
    adapterPlatformId = 'chatgpt';
    formulaOnlyProfile = null;
    settingsSubscriber = null;
    composerEditingOptions = null;
    runtimeMessageListener = null;
    modalConfirmResult = true;
    document.documentElement.removeAttribute('data-aimd-theme');
    document.body.innerHTML = '';
});

describe('content runtime entry', () => {
    it('does not refresh an open conversation when settings arrive', async () => {
        const originalUrl = window.location.href;
        window.history.replaceState({}, '', '/c/auto-directory-initial');
        vi.spyOn(document, 'readyState', 'get').mockReturnValue('complete');
        readComposer.mockReturnValue({ ok: true, kind: 'contenteditable', text: '' });
        try {
            vi.resetModules();
            const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
            await import('@/runtimes/content/entry');
            expect(refreshDirectory).not.toHaveBeenCalled();
            settingsSubscriber!({ settings: DEFAULT_SETTINGS });
            settingsSubscriber!({ settings: DEFAULT_SETTINGS });
            expect(refreshDirectory).not.toHaveBeenCalled();
        } finally {
            window.dispatchEvent(new Event('pagehide'));
            window.history.replaceState({}, '', originalUrl);
        }
    });

    it('does not refresh on a new chat or a saved conversation link', async () => {
        const originalUrl = window.location.href;
        window.history.replaceState({}, '', '/');
        vi.spyOn(document, 'readyState', 'get').mockReturnValue('complete');
        readComposer.mockReturnValue({ ok: true, kind: 'contenteditable', text: '' });
        try {
            vi.resetModules();
            const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
            await import('@/runtimes/content/entry');
            settingsSubscriber!({ settings: DEFAULT_SETTINGS });
            const listeners = subscribeContentRuntimeSurface.mock.calls.map(([listener]) => listener);
            const publishConversation = (conversationId: string, obtained = true) => listeners.forEach(publish => publish({
                document: { conversationId },
                snapshot: obtained ? {} : null,
                obtainedTurns: [],
            } as ConversationSurfaceFrameV1));

            window.history.replaceState({}, '', '/c/newly-sent-chat');
            publishConversation('newly-sent-chat');
            expect(refreshDirectory).not.toHaveBeenCalled();

            const link = document.createElement('a');
            link.href = '/c/saved-conversation';
            link.addEventListener('click', event => event.preventDefault());
            document.body.append(link);
            link.click();
            window.history.pushState({}, '', link.href);
            publishConversation('newly-sent-chat');
            publishConversation('saved-conversation', false);
            expect(refreshDirectory).not.toHaveBeenCalled();

            publishConversation('saved-conversation');
            publishConversation('saved-conversation');
            expect(refreshDirectory).not.toHaveBeenCalled();
        } finally {
            window.dispatchEvent(new Event('pagehide'));
            window.history.replaceState({}, '', originalUrl);
        }
    });

    it('keeps the directory and preview toolbar stable on unrelated settings notifications', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        settingsGetCached.mockReturnValue(settings);
        vi.resetModules();
        await import('@/runtimes/content/entry');
        const factory = directorySetPreviewToolbarFactory.mock.calls.at(-1)?.[0];
        expect(factory).toBeTypeOf('function');
        directorySetPreviewToolbarFactory.mockClear();
        directorySetPromptLabelMode.mockClear();

        const unrelated = { ...settings, appearance: { ...settings.appearance, fontSizePx: 18 } };
        settingsSubscriber!({ settings: unrelated });
        settingsSubscriber!({ settings: structuredClone(unrelated) });
        expect(directorySetPromptLabelMode).not.toHaveBeenCalled();
        expect(directorySetPreviewToolbarFactory).not.toHaveBeenCalled();

        settingsSubscriber!({ settings: {
            ...unrelated,
            chatgptDirectory: { ...settings.chatgptDirectory, promptLabelMode: 'headTail' },
            behavior: { ...settings.behavior, showWordCount: !settings.behavior.showWordCount },
        } });
        expect(directorySetPromptLabelMode).toHaveBeenCalledExactlyOnceWith('headTail');
        expect(directorySetPreviewToolbarFactory).toHaveBeenCalledOnce();
    });

    it('skips unchanged host controls on unrelated broadcasts but reapplies them after suspension', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        settingsGetCached.mockReturnValue(settings);
        vi.resetModules();
        await import('@/runtimes/content/entry');
        const consumers = [
            messageStepperSetVisible, messageStepperSetPageBookmarkControlVisible,
            messageStepperSetDetachedReaderControlVisible, messageStepperSetPromptControlVisible,
            composerInputEnhancementSetSettings,
        ];
        for (const consumer of consumers) consumer.mockClear();
        settings.appearance.fontSizePx = 18;
        settingsSubscriber!({ settings });
        settingsSubscriber!({ settings: structuredClone(settings) });
        for (const consumer of consumers) expect(consumer).not.toHaveBeenCalled();

        settings.platforms.chatgpt = false;
        settingsSubscriber!({ settings });
        settings.platforms.chatgpt = true;
        settingsSubscriber!({ settings });
        for (const consumer of consumers) expect(consumer).toHaveBeenCalledOnce();
    });

    it('passes the navigation origin to the shared driver without widening page-control recovery', async () => {
        adapterPlatformId = 'chatgpt';
        vi.resetModules();
        await import('@/runtimes/content/entry');
        const { execute } = conversationNavigationCtor.mock.calls[0]![0];
        const target = {
            documentKey: 'chatgpt:conversation:test', position: 1, roundId: 'round-1',
            userMessageId: 'user-1', assistantMessageId: 'assistant-1',
        };
        for (const source of ['directory', 'stepper', 'reader', 'bookmark'] as const) {
            await execute(target, {}, source);
            expect(navigateChatGPTDirectoryTarget).toHaveBeenLastCalledWith(
                expect.anything(), target, expect.objectContaining({ source }),
            );
        }
    });

    it('loads canonical Reader settings before the first write when startup has no cache', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const canonicalReader = {
            ...structuredClone(DEFAULT_SETTINGS.reader),
            bodyFontSizePx: 20,
            showOutlineInReader: true,
        };
        settingsGetCached.mockReturnValue(null);
        settingsGetCategoryResult.mockResolvedValueOnce({ ok: true, data: canonicalReader });

        vi.resetModules();
        await import('@/runtimes/content/entry');

        const reader = readerPanelCtor.mock.results.at(-1)?.value;
        const controller = reader?.setReaderSettingsController.mock.calls.at(-1)?.[0];
        await controller.onChange({ showOutlineInReader: false });

        expect(settingsGetCategoryResult).toHaveBeenCalledWith('reader');
        expect(settingsSetCategoryResult).toHaveBeenCalledWith('reader', { showOutlineInReader: false });
    });

    it('rolls Reader preview back when the canonical settings write is not confirmed', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        settings.reader.showOutlineInReader = true;
        settingsGetCached.mockReturnValue(settings);
        settingsSetCategoryResult.mockResolvedValueOnce({
            ok: false,
            errorCode: 'CONTEXT_INVALIDATED',
            message: 'Extension context invalidated.',
            failure: {
                kind: 'transport',
                code: 'CONTEXT_INVALIDATED',
                message: 'Extension context invalidated.',
                delivery: 'not-sent',
            },
        } as any);

        vi.resetModules();
        await import('@/runtimes/content/entry');

        const reader = readerPanelCtor.mock.results.at(-1)?.value;
        const controller = reader?.setReaderSettingsController.mock.calls.at(-1)?.[0];
        reader?.setReaderSettings.mockClear();

        await expect(controller.onChange({ showOutlineInReader: false }))
            .rejects.toMatchObject({
                name: 'RuntimeClientRequestError',
                failure: expect.objectContaining({ code: 'CONTEXT_INVALIDATED' }),
            });

        expect(reader?.setReaderSettings).toHaveBeenCalledWith(settings.reader);
    });

    it('serializes only changed Reader fields and never replaces a newer broadcast with an old write result', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        settingsGetCached.mockReturnValue(settings);
        let resolveFirstWrite: ((result: { ok: true; data: { category: 'reader' } }) => void) | null = null;
        settingsSetCategoryResult
            .mockImplementationOnce(() => new Promise((resolve) => {
                resolveFirstWrite = resolve;
            }))
            .mockResolvedValueOnce({ ok: true, data: { category: 'reader' } });

        vi.resetModules();
        await import('@/runtimes/content/entry');

        const reader = readerPanelCtor.mock.results.at(-1)?.value;
        const controller = reader?.setReaderSettingsController.mock.calls.at(-1)?.[0];
        const firstWrite = controller.onChange({ bodyFontSizePx: 22 });
        const secondWrite = controller.onChange({ showOutlineInReader: false });

        await Promise.resolve();
        expect(settingsSetCategoryResult).toHaveBeenCalledTimes(1);

        const latest = structuredClone(settings);
        latest.reader.bodyFontSizePx = 18;
        latest.reader.readingStyle = 'book';
        latest.reader.showOutlineInReader = false;
        settingsSubscriber!({ settings: latest });
        resolveFirstWrite?.({ ok: true, data: { category: 'reader' } });
        await Promise.all([firstWrite, secondWrite]);

        expect(settingsSetCategoryResult).toHaveBeenNthCalledWith(1, 'reader', { bodyFontSizePx: 22 });
        expect(settingsSetCategoryResult).toHaveBeenNthCalledWith(2, 'reader', { showOutlineInReader: false });
        expect(reader.setReaderSettings).toHaveBeenLastCalledWith(latest.reader);
    });

    it('keeps atomic selection active while switching the Markdown copy shortcut live', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const { planSetCategory } = await import('@/services/settings/settingsService');
        const settings = planSetCategory(DEFAULT_SETTINGS, 'chatgptBehavior', { atomicMarkdownCopyShortcut: 'none' }).next;
        settingsGetCached.mockReturnValue(settings);

        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(mathClickCtor).toHaveBeenCalledWith(expect.objectContaining({
            parserAdapter: markdownParserAdapter,
        }));
        expect(atomicSelectionInit).toHaveBeenCalledTimes(1);
        expect(atomicSelectionSetMarkdownCopyShortcut).toHaveBeenLastCalledWith('none');

        settingsSubscriber!({
            settings: planSetCategory(settings, 'chatgptBehavior', { atomicMarkdownCopyShortcut: 'mod-c' }).next,
        });
        expect(atomicSelectionInit).toHaveBeenCalledTimes(1);
        expect(atomicSelectionSetMarkdownCopyShortcut).toHaveBeenLastCalledWith('mod-c');

        settingsSubscriber!({
            settings,
        });
        expect(atomicSelectionInit).toHaveBeenCalledTimes(1);
        expect(atomicSelectionDispose).not.toHaveBeenCalled();
        expect(atomicSelectionSetMarkdownCopyShortcut).toHaveBeenLastCalledWith('none');
    });

    it('keeps page annotations active while switching the page selection toolbar live', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS) as any;
        settings.chatgptBehavior.showPageSelectionToolbar = true;
        settingsGetCached.mockReturnValue(settings);

        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(pageAnnotationSetSelectionToolbarEnabled).toHaveBeenLastCalledWith(true);
        expect(pageAnnotationSetEnabled).toHaveBeenLastCalledWith(true);

        settingsSubscriber!({
            settings: {
                ...settings,
                chatgptBehavior: {
                    ...settings.chatgptBehavior,
                    showPageSelectionToolbar: false,
                },
            },
        });

        expect(pageAnnotationSetSelectionToolbarEnabled).toHaveBeenLastCalledWith(false);
        expect(pageAnnotationSetEnabled).toHaveBeenLastCalledWith(true);
    });

    it('forwards the saved locale into the independently bundled lazy feature graph', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        settings.language = 'zh_CN';
        settingsGetCached.mockReturnValue(settings);

        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(setLocale).toHaveBeenCalledWith('zh_CN');
        expect(setLazyContentFeatureLocale).toHaveBeenCalledWith('zh_CN');

        settingsSubscriber!({
            settings: {
                ...settings,
                language: 'en',
            },
        });

        expect(setLocale).toHaveBeenLastCalledWith('en');
        expect(setLazyContentFeatureLocale).toHaveBeenLastCalledWith('en');
    });

    it('does not construct runtime surfaces for unsupported hosts', async () => {
        adapterPlatformId = 'unknown';
        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(ensurePageTokens).toHaveBeenCalled();
        expect(messageToolbarCtor).not.toHaveBeenCalled();
        expect(messageToolbarsInit).not.toHaveBeenCalled();
        expect(bookmarksControllerCtor).not.toHaveBeenCalled();
        expect(bookmarksPanelCtor).not.toHaveBeenCalled();
        expect(addListener).not.toHaveBeenCalled();
        expect(contentRuntimeCtor).not.toHaveBeenCalled();
        expect(directoryCtor).not.toHaveBeenCalled();
        expect(runtimeSendMessage).not.toHaveBeenCalled();
    });

    it('routes formula-only hosts without constructing the full ChatGPT runtime', async () => {
        formulaOnlyProfile = {
            id: 'gemini',
            hostnames: ['gemini.google.com'],
            observerRootSelectors: ['main'],
            contentRootSelectors: ['model-response'],
        };
        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(ensurePageTokens).toHaveBeenCalled();
        expect(startFormulaOnlyRuntime).toHaveBeenCalledWith(formulaOnlyProfile);
        expect(readerPanelCtor).not.toHaveBeenCalled();
        expect(sendControllerCtor).not.toHaveBeenCalled();
        expect(bookmarksControllerCtor).not.toHaveBeenCalled();
        expect(bookmarksPanelCtor).not.toHaveBeenCalled();
        expect(messageToolbarCtor).not.toHaveBeenCalled();
        expect(contentRuntimeCtor).not.toHaveBeenCalled();
        expect(addListener).not.toHaveBeenCalled();
        expect(runtimeSendMessage).toHaveBeenCalledWith(expect.objectContaining({
            v: 1,
            type: 'content:ready',
            payload: { platform: 'gemini', url: 'http://localhost:3000/' },
        }));
    });

    it('announces a ChatGPT content ready handshake once after runtime setup', async () => {
        adapterPlatformId = 'chatgpt';
        Object.defineProperty(window, 'location', {
            value: new URL('https://chatgpt.com/c/mock'),
            configurable: true,
        });
        vi.resetModules();
        await import('@/runtimes/content/entry');
        await Promise.resolve();

        expect(runtimeSendMessage).toHaveBeenCalledTimes(1);
        expect(runtimeSendMessage).toHaveBeenCalledWith(expect.objectContaining({
            v: 1,
            type: 'content:ready',
            payload: { platform: 'chatgpt', url: 'https://chatgpt.com/c/mock' },
        }));
    });

    it('starts ChatGPT navigation through the Runtime-owned Surface', async () => {
        adapterPlatformId = 'chatgpt';
        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(messageStepperInit).toHaveBeenCalled();
        expect(directoryInit).toHaveBeenCalled();
    });

    it('does not start the ChatGPT content runtime while the platform is disabled', async () => {
        adapterPlatformId = 'chatgpt';
        settingsGetCached.mockReturnValue({
            platforms: { chatgpt: false },
        });
        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(contentRuntimeInit).not.toHaveBeenCalled();
        expect(directoryInit).not.toHaveBeenCalled();
        expect(messageStepperInit).not.toHaveBeenCalled();
    });

    it('keeps host layout suspended across settings broadcasts and applies the latest snapshot once on resume', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        settingsGetCached.mockReturnValue(settings);
        vi.resetModules();
        await import('@/runtimes/content/entry');
        settings.platforms.chatgpt = false;
        settingsSubscriber!({ settings });
        expect(pageWidthDispose).toHaveBeenCalledOnce();
        expect(officialNavigationDispose).toHaveBeenCalledOnce();

        pageWidthSetScale.mockClear();
        officialNavigationSetEnabled.mockClear();
        composerInputEnhancementSetSettings.mockClear();
        settings.chatgptBehavior.pageWidthScale = 150;
        settings.chatgptDirectory.hideOfficialNavigation = true;
        settingsSubscriber!({ settings });
        settingsSubscriber!({ settings: structuredClone(settings) });
        expect(pageWidthSetScale).not.toHaveBeenCalled();
        expect(officialNavigationSetEnabled).not.toHaveBeenCalled();
        expect(composerInputEnhancementSetSettings).not.toHaveBeenCalled();

        settings.platforms.chatgpt = true;
        settingsSubscriber!({ settings });
        expect(pageWidthSetScale).toHaveBeenCalledExactlyOnceWith(150);
        expect(officialNavigationSetEnabled).toHaveBeenCalledExactlyOnceWith(true);
        expect(composerInputEnhancementSetSettings).toHaveBeenCalledOnce();
    });

    it('restores the annotation prompt action when autocomplete restarts', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        vi.resetModules();
        await import('@/runtimes/content/entry');
        expect(promptAutocompleteSetAnnotationComposer).toHaveBeenCalledExactlyOnceWith(expect.any(Function));
        settings.platforms.chatgpt = false;
        settingsSubscriber!({ settings });
        expect(promptAutocompleteDispose).toHaveBeenCalledOnce();
        promptAutocompleteSetAnnotationComposer.mockClear();
        settings.platforms.chatgpt = true;
        settingsSubscriber!({ settings });
        expect(promptAutocompleteSetAnnotationComposer).toHaveBeenCalledExactlyOnceWith(expect.any(Function));
    });

    it('receives input enhancement settings without installing a composer configuration callback', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        adapterPlatformId = 'chatgpt';
        settingsGetCached.mockReturnValue(structuredClone(DEFAULT_SETTINGS));
        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(composerEditingOptions?.onInputEnhancementChange).toBeUndefined();
        const inputEnhancement = {
            ...DEFAULT_SETTINGS.chatgptBehavior.inputEnhancement,
            formulaPreview: false,
        };
        settingsSubscriber!({ settings: { ...structuredClone(DEFAULT_SETTINGS), chatgptBehavior: { ...DEFAULT_SETTINGS.chatgptBehavior, inputEnhancement } } });
        expect(composerInputEnhancementSetSettings).toHaveBeenLastCalledWith(inputEnhancement);
        expect(messageStepperSetInputEnhancementEnabled).toHaveBeenLastCalledWith(inputEnhancement.available && inputEnhancement.enabled);
        settingsSubscriber!({ settings: { ...structuredClone(DEFAULT_SETTINGS), chatgptBehavior: { ...DEFAULT_SETTINGS.chatgptBehavior, inputEnhancement: { ...inputEnhancement, enabled: false } } } });
        expect(messageStepperSetInputEnhancementEnabled).toHaveBeenLastCalledWith(false);
    });

    it('maps cached appearance accent color into runtime theme overrides', async () => {
        adapterPlatformId = 'chatgpt';
        settingsGetCached.mockReturnValue({
            language: 'auto',
            platforms: { chatgpt: true },
            behavior: {
                showSaveMessages: true,
                showWordCount: true,
                enableClickToCopy: true,
                saveContextOnly: false,
                _contextOnlyConfirmed: true,
            },
            formula: {
                clickCopyMarkdown: true,
                assetActions: { copyPng: true, copySvg: true, savePng: true, saveSvg: true },
            },
            reader: {
                renderCodeInReader: true,
                showOutlineInReader: true,
                contentMaxWidthPx: 1000,
                commentExport: {
                    prompts: [{ id: 'prompt-1', title: 'Prompt 1', content: 'Please review.' }],
                    template: [],
                    promptPosition: 'top',
                },
            },
            export: { pngWidthPreset: 'desktop', pngCustomWidth: 920, pngPixelRatio: 1 },
            chatgptDirectory: { enabled: true, mode: 'preview', promptLabelMode: 'head', hideOfficialNavigation: true },
            appearance: { fontSizePx: 18, accentColor: '#7c3aed' },
            bookmarks: { sortMode: 'alpha-asc' },
            chatgptBehavior: { restorePositionAfterSend: false, enterKeyNewline: false, showMessageStepper: true, enableArrowKeyMessageNavigation: true, pageWidthScale: 125 },
        });

        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(ensurePageTokens).toHaveBeenLastCalledWith(expect.objectContaining({
            accentColor: '#7c3aed',
            baseFontScale: 18 / 16,
        }));
        expect(messageToolbarsSetAppearance).toHaveBeenCalledWith(expect.objectContaining({
            theme: 'light',
            overrides: expect.objectContaining({ accentColor: '#7c3aed' }),
        }));
    });

    it('restores the current host theme when a fixed theme is switched back to automatic', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS); settings.appearance.themeMode = 'light';
        adapterPlatformId = 'chatgpt'; settingsGetCached.mockReturnValue(settings);
        vi.resetModules(); await import('@/runtimes/content/entry');
        themeListener?.('dark');
        expect(messageToolbarsSetAppearance).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'light' }));
        settingsSubscriber!({ settings: { ...settings, appearance: { ...settings.appearance, themeMode: 'auto' } } });
        expect(messageToolbarsSetAppearance).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'dark' }));
    });

    it('keeps page tokens and open surfaces on the effective theme through host changes and accent reset', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        settings.appearance = { themeMode: 'dark', accentColor: '#BB4488', fontSizePx: 20 };
        settingsGetCached.mockReturnValue(settings);
        vi.resetModules();
        await import('@/runtimes/content/entry');
        expect.soft(document.documentElement.dataset.aimdTheme).toBe('dark');
        document.documentElement.dataset.aimdTheme = 'dark';
        themeListener?.('dark');
        document.documentElement.dataset.aimdTheme = 'light';
        themeListener?.('light');
        expect.soft(document.documentElement.dataset.aimdTheme).toBe('dark');
        for (const consumer of appearanceConsumers()) {
            expect(consumer).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
                theme: 'dark', overrides: { accentColor: '#bb4488', baseFontScale: 1.25 },
            }));
        }
        settingsSubscriber!({ settings: { ...settings, appearance: DEFAULT_SETTINGS.appearance } });
        expect(document.documentElement.dataset.aimdTheme).toBe('light');
        for (const consumer of appearanceConsumers()) {
            expect(consumer).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'light', overrides: { baseFontScale: 1 } }));
        }
    });

    it('records the host theme from the detached Reader trigger so auto can be restored later', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        settings.reader.detachedNoticeConfirmed = true;
        settings.appearance.themeMode = 'dark';
        settingsGetCached.mockReturnValue(settings);
        vi.resetModules();
        await import('@/runtimes/content/entry');
        await messageStepperCtor.mock.calls[0]?.[1]?.onOpenDetachedReader();
        expect(buildReaderSessionSnapshot).toHaveBeenCalledWith(expect.objectContaining({ theme: 'light' }));
    });

    it('distributes one complete appearance snapshot to every top-level consumer', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        settings.appearance.accentColor = '#7C3AED';
        adapterPlatformId = 'chatgpt';
        settingsGetCached.mockReturnValue(settings);

        vi.resetModules();
        await import('@/runtimes/content/entry');

        for (const setAppearance of appearanceConsumers()) {
            expect(setAppearance).toHaveBeenCalledTimes(1);
            expect(setAppearance).toHaveBeenLastCalledWith(expect.objectContaining({
                theme: 'light',
                overrides: expect.objectContaining({
                    accentColor: '#7c3aed',
                    baseFontScale: 1,
                }),
            }));
        }

        themeListener?.('dark');
        for (const setAppearance of appearanceConsumers()) {
            expect(setAppearance).toHaveBeenCalledTimes(2);
            expect(setAppearance).toHaveBeenLastCalledWith(expect.objectContaining({
                theme: 'dark',
                overrides: expect.objectContaining({ accentColor: '#7c3aed' }),
            }));
        }
    });

    it('broadcasts only the detected dark appearance during initial startup', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        adapterPlatformId = 'chatgpt';
        themeAtInit = 'dark';
        settingsGetCached.mockReturnValue(structuredClone(DEFAULT_SETTINGS));

        vi.resetModules();
        await import('@/runtimes/content/entry');

        for (const setAppearance of appearanceConsumers()) {
            expect(setAppearance.mock.calls.map(([snapshot]) => snapshot.theme)).toEqual(['dark']);
        }
    });

    it('deduplicates an identical appearance snapshot from the theme subscription', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        adapterPlatformId = 'chatgpt';
        settingsGetCached.mockReturnValue(structuredClone(DEFAULT_SETTINGS));

        vi.resetModules();
        await import('@/runtimes/content/entry');

        ensurePageTokens.mockClear();
        for (const setAppearance of appearanceConsumers()) setAppearance.mockClear();
        themeListener?.('light');

        expect(ensurePageTokens).not.toHaveBeenCalled();
        for (const setAppearance of appearanceConsumers()) {
            expect(setAppearance).not.toHaveBeenCalled();
        }
    });

    it('broadcasts one incremental snapshot when appearance settings change', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        adapterPlatformId = 'chatgpt';
        settingsGetCached.mockReturnValue(settings);

        vi.resetModules();
        await import('@/runtimes/content/entry');

        ensurePageTokens.mockClear();
        for (const setAppearance of appearanceConsumers()) setAppearance.mockClear();
        settingsSubscriber?.({
            settings: {
                ...settings,
                appearance: { fontSizePx: 18, accentColor: '#2563EB' },
            },
        });

        expect(ensurePageTokens).toHaveBeenCalledTimes(1);
        for (const setAppearance of appearanceConsumers()) {
            expect(setAppearance).toHaveBeenCalledTimes(1);
            expect(setAppearance).toHaveBeenCalledWith(expect.objectContaining({
                theme: 'light',
                overrides: expect.objectContaining({
                    accentColor: '#2563eb',
                    baseFontScale: 18 / 16,
                }),
            }));
        }
    });

    it('does not rebroadcast appearance when an unrelated setting changes', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        adapterPlatformId = 'chatgpt';
        settingsGetCached.mockReturnValue(settings);

        vi.resetModules();
        await import('@/runtimes/content/entry');

        ensurePageTokens.mockClear();
        for (const setAppearance of appearanceConsumers()) setAppearance.mockClear();

        settingsSubscriber?.({
            settings: {
                ...settings,
                behavior: {
                    ...settings.behavior,
                    showWordCount: !settings.behavior.showWordCount,
                },
            },
        });

        expect(ensurePageTokens).not.toHaveBeenCalled();
        for (const setAppearance of appearanceConsumers()) {
            expect(setAppearance).not.toHaveBeenCalled();
        }
    });

    it('creates the ChatGPT content runtime and hides official navigation only with the optional directory rail', async () => {
        adapterPlatformId = 'chatgpt';
        settingsGetCached.mockReturnValue({
            language: 'auto',
            platforms: { chatgpt: true },
            behavior: {
                showSaveMessages: true,
                showWordCount: true,
                enableClickToCopy: true,
                saveContextOnly: false,
                _contextOnlyConfirmed: false,
            },
            formula: {
                clickCopyMarkdown: true,
                assetActions: { copyPng: true, copySvg: true, savePng: true, saveSvg: true },
            },
            reader: {
                renderCodeInReader: true,
                showOutlineInReader: true,
                contentMaxWidthPx: 1000,
                commentExport: {
                    prompts: [{ id: 'prompt-1', title: 'Prompt 1', content: 'Please review.' }],
                    template: [],
                },
            },
            export: { pngWidthPreset: 'desktop', pngCustomWidth: 920 },
            chatgptDirectory: { enabled: false, mode: 'expanded', promptLabelMode: 'headTail', hideOfficialNavigation: true },
            chatgptBehavior: { restorePositionAfterSend: true, enterKeyNewline: false, showMessageStepper: true, enableArrowKeyMessageNavigation: false, pageWidthScale: 130 },
            bookmarks: { sortMode: 'alpha-asc' },
            appearance: { fontSizePx: 16, accentColor: null },
        });
        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(contentRuntimeCtor).toHaveBeenCalledTimes(1);
        expect(contentRuntimeCtor).toHaveBeenCalledWith(expect.anything());
        expect(directoryCtor).toHaveBeenCalledTimes(1);
        expect(contentRuntimeInit).toHaveBeenCalledTimes(1);
        expect(directoryInit).toHaveBeenCalledTimes(1);
        expect(viewportResizeSuspendCtor).toHaveBeenCalledTimes(1);
        expect(viewportResizeSuspendInit).toHaveBeenCalledTimes(1);
        expect(sendPositionRestoreCtor).toHaveBeenCalledTimes(1);
        expect(composerEnterCtor).toHaveBeenCalledTimes(1);
        expect(composerEnterInit).toHaveBeenCalledTimes(1);
        expect(sendPositionRestoreInit).toHaveBeenCalledTimes(1);
        expect(sendPositionRestoreSetEnabled).toHaveBeenCalledWith(true);
        expect(composerInputEnhancementSetSettings).toHaveBeenCalledWith(expect.objectContaining({
            available: true,
            enabled: false,
            enterKeyNewline: false,
        }));
        expect(messageStepperCtor).toHaveBeenCalledTimes(1);
        expect(messageStepperInit).toHaveBeenCalledTimes(1);
        expect(messageStepperSetVisible).toHaveBeenCalledWith(true);
        expect(messageStepperSetPageBookmarkControlVisible).toHaveBeenCalledWith(true);
        expect(messageStepperSetDetachedReaderControlVisible).toHaveBeenCalledWith(true);
        expect(messageStepperSetPromptControlVisible).toHaveBeenCalledWith(true);
        expect(messageStepperSetKeyboardEnabled).toHaveBeenCalledWith(false);
        expect(messageStepperSetAppearance).toHaveBeenCalledWith(expect.objectContaining({ theme: 'light' }));
        themeListener?.('dark');
        expect(messageStepperSetAppearance).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'dark' }));
        expect(pageWidthCtor).toHaveBeenCalledTimes(1);
        expect(pageWidthInit).toHaveBeenCalledTimes(1);
        expect(pageWidthSetScale).toHaveBeenCalledWith(130);
        expect(atomicSelectionCtor).toHaveBeenCalledTimes(1);
        expect(atomicSelectionInit).toHaveBeenCalledTimes(1);
        expect(directorySetEnabled).toHaveBeenCalledWith(false);
        expect(directorySetDisplayMode).toHaveBeenCalledWith('expanded');
        expect(directorySetPromptLabelMode).toHaveBeenCalledWith('headTail');
        expect(directorySetPreviewFontSizePx).toHaveBeenCalledWith(13);
        expect(directorySetPreviewMaxChars).toHaveBeenCalledWith(600);
        expect(officialNavigationCtor).toHaveBeenCalledTimes(1);
        expect(officialNavigationSetEnabled).toHaveBeenCalledWith(false);
        expect(messageToolbarCtor.mock.calls[0]?.[1]?.conversationContentSource).toBeTruthy();
    });

    it('initializes prompt autocomplete and wires the lower-right prompt button to the manager', async () => {
        adapterPlatformId = 'chatgpt';
        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(createPromptLibraryClient).toHaveBeenCalledTimes(1);
        expect(promptAutocompleteCtor).toHaveBeenCalledWith(
            expect.objectContaining({ getPlatformId: expect.any(Function) }),
            expect.objectContaining({
                listPrompts: promptLibraryClient.listPrompts,
                recordUse: promptLibraryClient.recordUse,
                savePrompt: expect.any(Function),
                deletePrompt: expect.any(Function),
                restoreDefaults: expect.any(Function),
            }),
            expect.anything(),
        );
        expect(promptAutocompleteInit).toHaveBeenCalledTimes(1);
        expect(sendControllerCtor.mock.results[0]?.value.setPromptAutocompleteController).toHaveBeenCalledWith(
            promptAutocompleteCtor.mock.results[0]?.value,
        );

        const anchor = document.createElement('button');
        const onOpenPrompts = messageStepperCtor.mock.calls[0]?.[1]?.onOpenPrompts;
        await onOpenPrompts?.(anchor);

        expect(promptAutocompleteOpenManager).toHaveBeenCalledWith(anchor);

        await messageStepperCtor.mock.calls[0]?.[1]?.onOpenBookmarksPanel?.();

        expect(bookmarksShow).toHaveBeenCalledWith({tab:'settings'});

        const previous = document.createElement('button');
        const next = document.createElement('button');
        const refresh = document.createElement('button');
        messageStepperCtor.mock.calls[0]?.[1]?.onNavigationControlsReady?.(previous, next, refresh);
        expect(directorySetNavigationControls).toHaveBeenCalledWith(previous, next, refresh);

        const settingsAnchor = document.createElement('button');
        const onOpenPromptManager = bookmarksPanelCtor.mock.calls[0]?.[2]?.onOpenPromptManager;
        await onOpenPromptManager?.(settingsAnchor);

        expect(promptAutocompleteOpenManager.mock.calls).toContainEqual([settingsAnchor]);
    });

    it('does not inject the bookmarks entry into ChatGPT header actions', async () => {
        adapterPlatformId = 'chatgpt';
        document.body.innerHTML = `
            <header id="page-header">
                <div id="conversation-header-actions"><span data-host-action></span></div>
            </header>
        `;

        vi.resetModules();
        await import('@/runtimes/content/entry');

        const headerActions = document.getElementById('conversation-header-actions');
        expect(headerActions?.children).toHaveLength(1);
        expect(headerActions?.firstElementChild?.hasAttribute('data-host-action')).toBe(true);
        expect(document.getElementById('aimd-header-icon-btn')).toBeNull();
    });

    it('shares the prompt manager with Reader settings and provides Reader prompts from the unified prompt library on demand', async () => {
        adapterPlatformId = 'chatgpt';
        const cachedCommentExport = {
            prompts: [{ id: 'legacy-reader', title: 'Legacy Reader', content: 'Legacy body.' }],
            template: [{ type: 'text', value: 'Template' }],
            promptPosition: 'bottom',
        };
        const cachedSettings = {
            language: 'auto',
            platforms: { chatgpt: true },
            behavior: {
                showSaveMessages: true,
                showWordCount: true,
                enableClickToCopy: true,
                saveContextOnly: false,
                _contextOnlyConfirmed: true,
            },
            formula: {
                clickCopyMarkdown: false,
                assetActions: { copyPng: true, copySvg: false, savePng: true, saveSvg: false },
            },
            reader: {
                renderCodeInReader: true,
                showOutlineInReader: true,
                contentMaxWidthPx: 1000,
                commentExport: cachedCommentExport,
            },
            export: { pngWidthPreset: 'desktop', pngCustomWidth: 920 },
            chatgptDirectory: { enabled: false, mode: 'preview', promptLabelMode: 'head', hideOfficialNavigation: true },
            chatgptBehavior: { restorePositionAfterSend: false, enterKeyNewline: false, showMessageStepper: true, enableArrowKeyMessageNavigation: true },
            bookmarks: { sortMode: 'alpha-asc' },
            appearance: { fontSizePx: 16, accentColor: null },
        };
        settingsGetCached.mockReturnValue(cachedSettings);
        promptLibraryClient.listPrompts.mockImplementation(async () => [{
            id: 'shared-reader',
            title: 'Shared Reader',
            content: 'Shared body.',
            triggerText: '',
            contexts: ['composer', 'readerComment'],
            favorite: false,
            enabled: true,
            createdAt: 1,
            updatedAt: 2,
            lastUsedAt: null,
        }]);
        vi.resetModules();
        await import('@/runtimes/content/entry');
        await Promise.resolve();
        await Promise.resolve();

        const reader = readerPanelCtor.mock.results[0]?.value;
        expect(reader?.setPromptManagerController).toHaveBeenCalledWith(expect.objectContaining({
            onOpenManager: expect.any(Function),
        }));
        const anchor = document.createElement('button');
        await reader?.setPromptManagerController.mock.calls[0]?.[0]?.onOpenManager(anchor);
        expect(promptAutocompleteOpenManager).toHaveBeenCalledWith(anchor);

        const prompts = await reader?.setPromptManagerController.mock.calls[0]?.[0]?.listReaderPrompts();
        expect(promptLibraryClient.listPrompts).toHaveBeenCalledWith({ context: 'readerComment' });
        expect(prompts).toEqual([{ id: 'shared-reader', title: 'Shared Reader', content: 'Shared body.' }]);
        expect(reader?.setCommentExportSettings).not.toHaveBeenCalled();

        promptLibraryClient.listPrompts.mockResolvedValueOnce([]);
        settingsSubscriber!({ settings: cachedSettings });
        await Promise.resolve();
        await Promise.resolve();

        expect(reader?.setCommentExportSettings).not.toHaveBeenCalled();
    });

    it('routes ChatGPT pending bookmark navigation through the shared navigation port', async () => {
        adapterPlatformId = 'chatgpt';
        window.history.replaceState({}, '', '/c/abc');
        isSamePageUrl.mockReturnValue(true);
        peekPendingNavigation.mockReturnValue({
            url: `${window.location.origin}/c/abc`,
            position: 50,
            messageId: 'payload-a50',
        });
        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(conversationNavigationNavigate).toHaveBeenCalledWith(
            {
                position: 50,
                messageId: 'payload-a50',
                assistantMessageId: 'payload-a50',
                source: 'bookmark',
            },
            expect.objectContaining({ timeoutMs: expect.any(Number), deadlineMs: expect.any(Number), signal: expect.any(AbortSignal), align: 'start' }),
        );
        const options = conversationNavigationNavigate.mock.calls[0]?.[1];
        expect(options?.timeoutMs).toBeGreaterThan(0);
        expect(options?.timeoutMs).toBeLessThanOrEqual(15_000);
        expect(scrollToBookmarkTargetWithRetry).not.toHaveBeenCalled();
    });

    it('syncs optional ChatGPT directory settings and suspends the surface with the runtime', async () => {
        adapterPlatformId = 'chatgpt';
        document.body.innerHTML = '<div data-testid="message"></div><div data-testid="message"></div>';
        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(settingsSubscriber).toBeTypeOf('function');

        settingsSubscriber!({
            settings: {
                language: 'en',
                platforms: { chatgpt: false },
                behavior: {
                    showSaveMessages: true,
                    showWordCount: false,
                    enableClickToCopy: false,
                    saveContextOnly: false,
                    _contextOnlyConfirmed: true,
                },
                formula: {
                    clickCopyMarkdown: false,
                    assetActions: { copyPng: false, copySvg: true, savePng: false, saveSvg: true },
                },
                reader: {
                    renderCodeInReader: false,
                    showOutlineInReader: true,
                    contentMaxWidthPx: 1000,
                    commentExport: {
                        prompts: [{ id: 'prompt-1', title: 'Prompt 1', content: 'Please review.' }],
                        template: [],
                    },
                },
                export: { pngWidthPreset: 'desktop', pngCustomWidth: 920 },
                chatgptDirectory: { enabled: false, mode: 'expanded', promptLabelMode: 'headTail', hideOfficialNavigation: true },
                chatgptBehavior: { restorePositionAfterSend: true, enterKeyNewline: false, showMessageStepper: true, promptAutocomplete: false, enableArrowKeyMessageNavigation: false, pageWidthScale: 145 },
                bookmarks: { sortMode: 'alpha-asc' },
                appearance: { fontSizePx: 16, accentColor: null },
            },
        });

        const reader = readerPanelCtor.mock.results[0]?.value;
        expect(messageToolbarsDispose).toHaveBeenCalledTimes(1);
        expect(viewportResizeSuspendDispose).toHaveBeenCalledTimes(1);
        expect(sendPositionRestoreDispose).toHaveBeenCalledTimes(1);
        expect(composerEnterDispose).toHaveBeenCalledTimes(1);
        expect(messageStepperDispose).toHaveBeenCalledTimes(1);
        expect(pageWidthDispose).toHaveBeenCalledTimes(1);
        expect(atomicSelectionDispose).toHaveBeenCalledTimes(1);
        expect(directoryCtor).toHaveBeenCalledTimes(1);
        expect(directoryDispose).toHaveBeenCalledTimes(1);
        expect(officialNavigationDispose).toHaveBeenCalledTimes(1);
        expect(contentRuntimeSuspend).toHaveBeenCalledTimes(1);
        expect(contentRuntimeDispose).not.toHaveBeenCalled();
        expect(mathClickDisable).toHaveBeenCalledTimes(1);
        expect(mathClickSetFormulaSettings).toHaveBeenLastCalledWith({
            composerAssetActions: { copyPng: true, copySvg: false, copyMathml: false, savePng: true, saveSvg: false },
            clickCopyMarkdown: false,
            clickCopyFormulaFormat: 'markdown-dollar',
            markdownCopyFormulaFormat: 'markdown-dollar',
            assetFontSizePx: 36,
            assetActions: { copyPng: false, copySvg: true, copyMathml: false, savePng: false, saveSvg: true },
        });
        expect(reader?.setReaderSettings).toHaveBeenCalledWith(expect.objectContaining({
            renderCodeInReader: false,
            commentExport: expect.objectContaining({
                prompts: [{ id: 'prompt-1', title: 'Prompt 1', content: 'Please review.' }],
            }),
        }));

        settingsSubscriber!({
            settings: {
                language: 'en',
                platforms: { chatgpt: true },
                behavior: {
                    showSaveMessages: true,
                    showWordCount: true,
                    enableClickToCopy: true,
                    saveContextOnly: false,
                    _contextOnlyConfirmed: true,
                },
                formula: {
                    clickCopyMarkdown: true,
                    assetActions: { copyPng: true, copySvg: true, savePng: true, saveSvg: true },
                },
                reader: {
                    renderCodeInReader: true,
                    showOutlineInReader: true,
                    contentMaxWidthPx: 1000,
                    commentExport: {
                        prompts: [{ id: 'prompt-1', title: 'Prompt 1', content: 'Please review.' }],
                        template: [],
                    },
                },
                export: { pngWidthPreset: 'desktop', pngCustomWidth: 920 },
                chatgptDirectory: { enabled: true, mode: 'preview', promptLabelMode: 'head', hideOfficialNavigation: true },
                chatgptBehavior: { restorePositionAfterSend: false, enterKeyNewline: false, showMessageStepper: true, promptAutocomplete: true, enableArrowKeyMessageNavigation: true, pageWidthScale: 100 },
                bookmarks: { sortMode: 'alpha-asc' },
                appearance: { fontSizePx: 16, accentColor: null },
            },
        });

        expect(messageToolbarsInit).toHaveBeenCalledTimes(2);
        expect(viewportResizeSuspendInit).toHaveBeenCalledTimes(2);
        expect(sendPositionRestoreInit).toHaveBeenCalledTimes(2);
        expect(sendPositionRestoreSetEnabled).toHaveBeenLastCalledWith(false);
        expect(composerEnterInit).toHaveBeenCalledTimes(2);
        expect(composerInputEnhancementSetSettings).toHaveBeenLastCalledWith(expect.objectContaining({
            enabled: false,
            enterKeyNewline: false,
        }));
        expect(promptAutocompleteSetEnabled).toHaveBeenCalledWith(false);
        expect(promptAutocompleteSetEnabled).toHaveBeenLastCalledWith(true);
        expect(messageStepperInit).toHaveBeenCalledTimes(2);
        expect(messageStepperSetKeyboardEnabled).toHaveBeenLastCalledWith(true);
        expect(pageWidthInit).toHaveBeenCalledTimes(2);
        expect(pageWidthSetScale).toHaveBeenLastCalledWith(100);
        expect(directoryCtor).toHaveBeenCalledTimes(1);
        expect(directoryInit).toHaveBeenCalledTimes(2);
        expect(directorySetEnabled).toHaveBeenLastCalledWith(true);
        expect(directorySetDisplayMode).toHaveBeenLastCalledWith('grouped');
        expect(directorySetPromptLabelMode).toHaveBeenLastCalledWith('head');
        expect(directorySetPreviewMaxChars).toHaveBeenLastCalledWith(600);
        expect(officialNavigationSetEnabled).toHaveBeenLastCalledWith(true);
        expect(mathClickObserveContainers).toHaveBeenCalledTimes(1);
        expect(reader?.setReaderSettings).toHaveBeenLastCalledWith(expect.objectContaining({
            renderCodeInReader: true,
        }));
        expect(messageToolbarsSetBehaviorFlags).toHaveBeenLastCalledWith({
            messageControls: { bookmark_toggle: true, copy_markdown: true, copy_prompt_reply: true, reader: true, export: true },
            pinnedMessageControls: [],
            showCopyPng: true,
            showMessageTimestamp: true,
            showMessageToolbar: true,
            showSaveMessages: true,
            showWordCount: true,
        });
    });

    it('does not tear down and rescan formula interactions when unrelated settings change', async () => {
        adapterPlatformId = 'chatgpt';
        document.body.innerHTML = '<div data-testid="message"></div><div data-testid="message"></div>';
        vi.resetModules();
        await import('@/runtimes/content/entry');

        const settings = {
            language: 'en',
            platforms: { chatgpt: true },
            behavior: { showMessageToolbar: true, showSaveMessages: true, showWordCount: true },
            formula: {
                clickCopyMarkdown: true,
                assetActions: { copyPng: true, copySvg: false, copyMathml: false, savePng: false, saveSvg: false },
            },
            reader: {},
            export: {},
            chatgptDirectory: { enabled: true },
            chatgptBehavior: {},
            bookmarks: {},
            appearance: { fontSizePx: 16, accentColor: null },
        };

        settingsSubscriber!({ settings });
        const observeCount = mathClickObserveContainers.mock.calls.length;
        const disableCount = mathClickDisable.mock.calls.length;
        expect(observeCount).toBe(1);

        settingsSubscriber!({
            settings: {
                ...settings,
                appearance: { fontSizePx: 18, accentColor: '#2563eb' },
            },
        });

        expect(mathClickObserveContainers).toHaveBeenCalledTimes(observeCount);
        expect(mathClickDisable).toHaveBeenCalledTimes(disableCount);
    });

    it('keeps the extension-action bookmark panel entry working even when the current platform runtime is disabled', async () => {
        adapterPlatformId = 'chatgpt';
        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(settingsSubscriber).toBeTypeOf('function');
        expect(runtimeMessageListener).toBeTypeOf('function');

        settingsSubscriber!({
            settings: {
                language: 'en',
                platforms: { chatgpt: false },
            behavior: {
                showSaveMessages: true,
                showWordCount: true,
                enableClickToCopy: false,
                saveContextOnly: false,
                _contextOnlyConfirmed: true,
            },
            formula: {
                clickCopyMarkdown: false,
                assetActions: { copyPng: true, copySvg: false, savePng: true, saveSvg: false },
            },
                reader: {
                    renderCodeInReader: true,
                    showOutlineInReader: true,
                    contentMaxWidthPx: 1000,
                    commentExport: {
                        prompts: [{ id: 'prompt-1', title: 'Prompt 1', content: 'Please review.' }],
                        template: [],
                    },
                },
                export: { pngWidthPreset: 'desktop', pngCustomWidth: 920 },
                chatgptDirectory: { enabled: false, mode: 'preview', promptLabelMode: 'head', hideOfficialNavigation: true },
                chatgptBehavior: { restorePositionAfterSend: false, enterKeyNewline: false, showMessageStepper: true, enableArrowKeyMessageNavigation: true },
                bookmarks: { sortMode: 'alpha-asc' },
                appearance: { fontSizePx: 16, accentColor: null },
            },
        });

        runtimeMessageListener!({ v: 1, id: 'toggle_1', type: 'ui:toggle_toolbar' });

        expect(messageToolbarsDispose).toHaveBeenCalledTimes(1);
        expect(readerPanelHide).toHaveBeenCalledTimes(1);
        expect(saveMessagesDialogClose).toHaveBeenCalledTimes(1);
        expect(bookmarksToggle).toHaveBeenCalledTimes(1);
        expect(bookmarksHide).not.toHaveBeenCalled();
    });

    it('applies cached reader comment export settings before the first subscription snapshot', async () => {
        const cachedCommentExport = {
            prompts: [{ id: 'cached', title: 'Cached', content: 'Cached prompt.' }],
            template: [{ type: 'text', value: 'Cached template' }],
        };
        settingsGetCached.mockReturnValue({
            language: 'auto',
            platforms: { chatgpt: true },
            behavior: {
                showSaveMessages: true,
                showWordCount: true,
                enableClickToCopy: true,
                saveContextOnly: false,
                _contextOnlyConfirmed: true,
            },
            formula: {
                clickCopyMarkdown: false,
                assetActions: { copyPng: true, copySvg: false, savePng: true, saveSvg: false },
            },
            reader: {
                renderCodeInReader: false,
                showOutlineInReader: true,
                contentMaxWidthPx: 1000,
                commentExport: cachedCommentExport,
            },
            export: { pngWidthPreset: 'desktop', pngCustomWidth: 920 },
            chatgptDirectory: { enabled: false, mode: 'preview', promptLabelMode: 'head', hideOfficialNavigation: true },
            chatgptBehavior: { restorePositionAfterSend: false, enterKeyNewline: false, showMessageStepper: true, enableArrowKeyMessageNavigation: true },
            bookmarks: { sortMode: 'alpha-asc' },
            appearance: { fontSizePx: 16, accentColor: null },
        });

        vi.resetModules();
        await import('@/runtimes/content/entry');

        const reader = readerPanelCtor.mock.results[0]?.value;
        expect(reader?.setReaderSettings).toHaveBeenCalledWith(expect.objectContaining({
            renderCodeInReader: false,
            commentExport: cachedCommentExport,
        }));
        expect(mathClickSetFormulaSettings).toHaveBeenCalledWith({
            composerAssetActions: { copyPng: true, copySvg: false, copyMathml: false, savePng: true, saveSvg: false },
            clickCopyMarkdown: false,
            clickCopyFormulaFormat: 'markdown-dollar',
            markdownCopyFormulaFormat: 'markdown-dollar',
            assetFontSizePx: 36,
            assetActions: { copyPng: true, copySvg: false, copyMathml: false, savePng: true, saveSvg: false },
        });
    });

    it('syncs ChatGPT arrow-key message navigation alongside the optional directory surface', async () => {
        adapterPlatformId = 'chatgpt';
        vi.resetModules();
        await import('@/runtimes/content/entry');

        expect(messageStepperCtor).toHaveBeenCalledTimes(1);
        expect(composerEnterCtor).toHaveBeenCalledTimes(1);
        expect(messageStepperInit).toHaveBeenCalledTimes(1);
        expect(composerEnterInit).toHaveBeenCalledTimes(1);
        expect(settingsSubscriber).toBeTypeOf('function');

        settingsSubscriber!({
            settings: {
                language: 'auto',
                platforms: { chatgpt: true },
                behavior: {
                    showSaveMessages: true,
                    showWordCount: true,
                    enableClickToCopy: true,
                    saveContextOnly: false,
                    _contextOnlyConfirmed: true,
                },
                formula: {
                    clickCopyMarkdown: true,
                    assetActions: { copyPng: false, copySvg: false, savePng: false, saveSvg: false },
                },
                reader: {
                    renderCodeInReader: true,
                    showOutlineInReader: true,
                    contentMaxWidthPx: 1000,
                    commentExport: { prompts: [], template: [] },
                },
                export: { pngWidthPreset: 'desktop', pngCustomWidth: 920 },
                chatgptDirectory: { enabled: true, mode: 'expanded', promptLabelMode: 'headTail', hideOfficialNavigation: false, rightInsetPx: 40, previewFontSizePx: 18 },
                chatgptBehavior: {
                    restorePositionAfterSend: false,
                    enterKeyNewline: true,
                    markdownComposerEnabled: true,
                    showMessageStepper: false,
                    showPageBookmarkControl: false,
                    showDetachedReaderControl: false,
                    showPromptControl: false,
                    enableArrowKeyMessageNavigation: false,
                },
                bookmarks: { sortMode: 'alpha-asc' },
                appearance: { fontSizePx: 16, accentColor: null },
            },
        });

        expect(messageStepperSetVisible).toHaveBeenLastCalledWith(false);
        expect(messageStepperSetPageBookmarkControlVisible).toHaveBeenLastCalledWith(false);
        expect(messageStepperSetDetachedReaderControlVisible).toHaveBeenLastCalledWith(false);
        expect(messageStepperSetPromptControlVisible).toHaveBeenLastCalledWith(false);
        expect(messageStepperSetKeyboardEnabled).toHaveBeenLastCalledWith(false);
        expect(sendPositionRestoreSetEnterKeyNewlineEnabled).toHaveBeenLastCalledWith(true);
        expect(composerInputEnhancementSetSettings).toHaveBeenLastCalledWith({
            available: true,
            enabled: true,
            enterKeyNewline: true,
            boldShortcut: true,
            lists: { enabled: true, ordered: true, unordered: true },
            formulaSuggestions: true,
            formulaPreview: true,
        });
        expect(promptAutocompleteSetFormulaAuthoringEnabled).toHaveBeenLastCalledWith(true);
        expect(directoryCtor).toHaveBeenCalledTimes(1);
        expect(directorySetEnabled).toHaveBeenLastCalledWith(true);
        expect(directorySetDisplayMode).toHaveBeenLastCalledWith('expanded');
        expect(directorySetPromptLabelMode).toHaveBeenLastCalledWith('headTail');
        expect(directorySetRightInsetPx).toHaveBeenLastCalledWith(40);
        expect(directorySetPreviewFontSizePx).toHaveBeenLastCalledWith(18);
        expect(directorySetPreviewMaxChars).toHaveBeenLastCalledWith(600);
        expect(officialNavigationSetEnabled).toHaveBeenLastCalledWith(false);
    });

    it('updates the active directory to Grouped and back to Expanded from confirmed settings', async () => {
        vi.resetModules();
        await import('@/runtimes/content/entry');
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');

        settingsSubscriber?.({ settings: { ...DEFAULT_SETTINGS, chatgptDirectory: { ...DEFAULT_SETTINGS.chatgptDirectory, mode: 'grouped' } } });
        expect(directorySetDisplayMode).toHaveBeenLastCalledWith('grouped');

        settingsSubscriber?.({ settings: { ...DEFAULT_SETTINGS, chatgptDirectory: { ...DEFAULT_SETTINGS.chatgptDirectory, mode: 'expanded' } } });
        expect(directorySetDisplayMode).toHaveBeenLastCalledWith('expanded');
    });

    it('routes the page drawer annotation control to the current annotation owner', async () => {
        vi.resetModules(); await import('@/runtimes/content/entry');
        messageStepperCtor.mock.calls[0]?.[1]?.onToggleAnnotationPanel?.();
        expect(pageAnnotationTogglePanel).toHaveBeenCalledOnce();
    });

    it('updates the detached Reader notice from live settings only until dismissal', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        const settings = structuredClone(DEFAULT_SETTINGS);
        settings.reader.detachedNoticeConfirmed = false;
        settingsGetCached.mockReturnValue(settings);
        let dismiss!: () => void;
        modalConfirm.mockImplementationOnce(() => new Promise(resolve => { dismiss = () => resolve(false); }));
        vi.resetModules();
        await import('@/runtimes/content/entry');
        const opening = messageStepperCtor.mock.calls[0][1].onOpenDetachedReader();
        const changed = { ...settings, appearance: { themeMode: 'dark', accentColor: '#2266cc', fontSizePx: 20 } };
        settingsSubscriber!({ settings: changed });
        dismiss();
        await opening;
        settingsSubscriber!({ settings });
        expect(noticeSetAppearance).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
            theme: 'dark', overrides: { accentColor: '#2266cc', baseFontScale: 1.25 },
        }));
        expect(overlayUnmount).toHaveBeenCalledOnce();
    });

    it('does not create a detached reader session when the experimental notice is cancelled', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        modalConfirmResult = false;
        settingsGetCached.mockReturnValue({
            ...DEFAULT_SETTINGS,
            reader: {
                ...DEFAULT_SETTINGS.reader,
                detachedNoticeConfirmed: false,
            },
        });
        vi.resetModules();
        await import('@/runtimes/content/entry');

        const onOpenDetachedReader = messageStepperCtor.mock.calls[0]?.[1]?.onOpenDetachedReader;
        await onOpenDetachedReader?.();

        expect(modalConfirm).toHaveBeenCalledTimes(1);
        expect(collectFreshReaderContent).not.toHaveBeenCalled();
        expect(runtimeSendMessage).not.toHaveBeenCalledWith(expect.objectContaining({
            type: 'readerSession:create',
        }));
        expect(settingsSetCategory).not.toHaveBeenCalledWith('reader', expect.objectContaining({
            detachedNoticeConfirmed: true,
        }));
    });

    it('opens the shared save dialog before creating a current-page bookmark', async () => {
        adapterPlatformId = 'chatgpt';
        Object.defineProperty(window, 'location', {
            value: new URL('https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc'),
            configurable: true,
        });
        document.title = 'Research Notes - ChatGPT';
        bookmarksControllerIsCurrentPageBookmarked.mockReturnValue(false);

        vi.resetModules();
        await import('@/runtimes/content/entry');

        const onTogglePageBookmark = messageStepperCtor.mock.calls[0]?.[1]?.onTogglePageBookmark;
        const result = await onTogglePageBookmark?.(
            'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',
        );

        expect(bookmarkSaveDialogSetAppearance).toHaveBeenCalledWith(expect.objectContaining({ theme: 'light' }));
        expect(bookmarkSaveDialogOpen).toHaveBeenCalledWith(expect.objectContaining({
            theme: 'light',
            userPrompt: 'Research Notes',
            existingTitle: 'Research Notes',
            currentFolderPath: 'Import',
            mode: 'create',
        }));
        expect(bookmarksControllerSetPageBookmarkSaved).toHaveBeenCalledWith({
            url: 'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',
            title: 'Saved page title',
            platform: 'ChatGPT',
            folderPath: 'Saved/Pages',
        }, true);
        expect(result).toEqual({ ok: true, saved: true });
    });

    it('does not reopen the save dialog when removing an existing current-page bookmark', async () => {
        adapterPlatformId = 'chatgpt';
        Object.defineProperty(window, 'location', {
            value: new URL('https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc'),
            configurable: true,
        });
        document.title = 'Research Notes - ChatGPT';
        bookmarksControllerIsCurrentPageBookmarked.mockReturnValue(true);
        bookmarksControllerReadPageBookmarkStatus.mockResolvedValueOnce({ ok: true, data: { saved: true } });
        bookmarksControllerSetPageBookmarkSaved.mockResolvedValueOnce({ ok: true, data: { saved: false } });

        vi.resetModules();
        await import('@/runtimes/content/entry');

        const onTogglePageBookmark = messageStepperCtor.mock.calls[0]?.[1]?.onTogglePageBookmark;
        const result = await onTogglePageBookmark?.(
            'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',
        );

        expect(bookmarkSaveDialogOpen).not.toHaveBeenCalled();
        expect(bookmarksControllerSetPageBookmarkSaved).toHaveBeenCalledWith(expect.objectContaining({
            url: 'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',
            title: 'Research Notes',
            platform: 'ChatGPT',
        }), false);
        expect(result).toEqual({ ok: true, saved: false });
    });

    it('does not open the save dialog or mutate when current-page bookmark status is unavailable', async () => {
        adapterPlatformId = 'chatgpt';
        Object.defineProperty(window, 'location', {
            value: new URL('https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc'),
            configurable: true,
        });
        bookmarksControllerReadPageBookmarkStatus.mockResolvedValueOnce({
            ok: false,
            errorCode: 'CONTEXT_INVALIDATED',
            message: 'Extension context invalidated.',
            failure: {
                kind: 'transport',
                code: 'CONTEXT_INVALIDATED',
                message: 'Extension context invalidated.',
                delivery: 'not-sent',
            },
        } as any);

        vi.resetModules();
        await import('@/runtimes/content/entry');

        const onTogglePageBookmark = messageStepperCtor.mock.calls[0]?.[1]?.onTogglePageBookmark;
        const result = await onTogglePageBookmark?.(
            'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',
        );

        expect(bookmarkSaveDialogOpen).not.toHaveBeenCalled();
        expect(bookmarksControllerSetPageBookmarkSaved).not.toHaveBeenCalled();
        expect(bookmarksControllerSetPanelStatus).toHaveBeenCalledWith('Extension context invalidated.');
        expect(result).toEqual({ ok: false, message: 'Extension context invalidated.' });
    });

    it('passes structured page bookmark refresh failures to the stepper', async () => {
        adapterPlatformId = 'chatgpt';
        const url = 'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc';
        Object.defineProperty(window, 'location', {
            value: new URL(url),
            configurable: true,
        });
        bookmarksControllerReadPageBookmarkStatus.mockResolvedValueOnce({
            ok: false,
            errorCode: 'CONTEXT_INVALIDATED',
            message: 'Extension context invalidated.',
            failure: {
                kind: 'transport',
                code: 'CONTEXT_INVALIDATED',
                message: 'Extension context invalidated.',
                delivery: 'not-sent',
            },
        } as any);

        vi.resetModules();
        await import('@/runtimes/content/entry');

        const onRefreshPageBookmarkState = messageStepperCtor.mock.calls[0]?.[1]?.onRefreshPageBookmarkState;
        const result = await onRefreshPageBookmarkState?.(url);

        expect(bookmarksControllerReadPageBookmarkStatus).toHaveBeenCalledWith(url);
        expect(bookmarksControllerRefreshPageBookmarkStatus).not.toHaveBeenCalled();
        expect(result).toEqual({ ok: false, message: 'Extension context invalidated.' });
    });

    it('passes current-page bookmark mutation failures to the stepper', async () => {
        adapterPlatformId = 'chatgpt';
        const url = 'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc';
        Object.defineProperty(window, 'location', {
            value: new URL(url),
            configurable: true,
        });
        bookmarksControllerReadPageBookmarkStatus.mockResolvedValueOnce({ ok: true, data: { saved: true } });
        bookmarksControllerSetPageBookmarkSaved.mockResolvedValueOnce({
            ok: false,
            errorCode: 'INTERNAL_ERROR',
            message: 'Could not remove bookmark.',
            failure: {
                kind: 'protocol',
                code: 'INTERNAL_ERROR',
                message: 'Could not remove bookmark.',
            },
        } as any);

        vi.resetModules();
        await import('@/runtimes/content/entry');

        const onTogglePageBookmark = messageStepperCtor.mock.calls[0]?.[1]?.onTogglePageBookmark;
        const result = await onTogglePageBookmark?.(url);

        expect(bookmarksControllerSetPanelStatus).toHaveBeenCalledWith('Could not remove bookmark.');
        expect(result).toEqual({ ok: false, message: 'Could not remove bookmark.' });
    });

    it('shows refresh guidance from the real Reader trigger when the old extension context is invalidated', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        settingsGetCached.mockReturnValue({ ...DEFAULT_SETTINGS, reader: { ...DEFAULT_SETTINGS.reader, detachedNoticeConfirmed: true } });
        runtimeSendMessage.mockRejectedValue(new Error('Extension context invalidated.'));
        vi.resetModules();
        await import('@/runtimes/content/entry');
        const trigger = messageStepperCtor.mock.calls[0]?.[1]?.onOpenDetachedReader;
        await trigger();
        expect(document.body.textContent).toContain('runtimeContextInvalidatedMessage');
        expect(settingsSetCategory).not.toHaveBeenCalled();
    });

    it('does not persist the detached reader notice when session creation fails', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        settingsGetCached.mockReturnValue({
            ...DEFAULT_SETTINGS,
            reader: {
                ...DEFAULT_SETTINGS.reader,
                detachedNoticeConfirmed: false,
            },
        });
        runtimeSendMessage.mockImplementation(async (message: any) => {
            if (message?.type === 'readerSession:create') {
                return {
                    v: 1,
                    id: message.id,
                    type: message.type,
                    ok: false,
                    error: { code: 'SOURCE_UNAVAILABLE', message: 'source unavailable' },
                };
            }
            return { v: 1, id: message.id, type: message.type, ok: true, data: {} };
        });
        vi.resetModules();
        await import('@/runtimes/content/entry');

        const onOpenDetachedReader = messageStepperCtor.mock.calls[0]?.[1]?.onOpenDetachedReader;
        await onOpenDetachedReader?.();

        expect(runtimeSendMessage).toHaveBeenCalledWith(expect.objectContaining({
            type: 'readerSession:create',
        }));
        expect(settingsSetCategory).not.toHaveBeenCalledWith('reader', expect.objectContaining({
            detachedNoticeConfirmed: true,
        }));
    });

    it('persists the detached reader notice only after session creation succeeds', async () => {
        const { DEFAULT_SETTINGS } = await import('@/core/settings/types');
        settingsGetCached.mockReturnValue({
            ...DEFAULT_SETTINGS,
            reader: {
                ...DEFAULT_SETTINGS.reader,
                detachedNoticeConfirmed: false,
            },
        });
        let completeCreation!: () => void;
        runtimeSendMessage.mockImplementation(async (message: any) => {
            if (message?.type === 'readerSession:create') {
                return await new Promise(resolve => { completeCreation = () => resolve({ v: 1, id: message.id, type: message.type, ok: true, data: { sessionId: 'session-1', readerTabId: 500 } }); });
            }
            return { v: 1, id: message.id, type: message.type, ok: true, data: {} };
        });
        vi.resetModules();
        await import('@/runtimes/content/entry');

        const onOpenDetachedReader = messageStepperCtor.mock.calls[0]?.[1]?.onOpenDetachedReader;
        const opening = onOpenDetachedReader?.();
        await vi.waitFor(() => expect(completeCreation).toBeTypeOf('function'));
        expect(settingsSetCategory).not.toHaveBeenCalledWith('reader', expect.objectContaining({ detachedNoticeConfirmed: true }));
        completeCreation();
        await opening;

        expect(runtimeSendMessage).toHaveBeenCalledWith(expect.objectContaining({
            type: 'readerSession:create',
        }));
        expect(settingsSetCategory).toHaveBeenCalledWith('reader', expect.objectContaining({
            detachedNoticeConfirmed: true,
        }));
    });

    it('returns the source composer draft for detached reader draft requests', async () => {
        adapterPlatformId = 'chatgpt';
        readComposer.mockReturnValueOnce({ ok: true, kind: 'contenteditable', text: 'existing official composer text' });
        vi.resetModules();
        await import('@/runtimes/content/entry');
        await Promise.resolve();

        const sendResponse = vi.fn();
        (runtimeMessageListener as any)!(
            { v: 1, id: 'draft_1', type: 'readerSession:draft', payload: { sessionId: 'session-1' } },
            undefined,
            sendResponse,
        );
        await Promise.resolve();
        await Promise.resolve();

        expect(readComposer).toHaveBeenCalledWith(expect.objectContaining({
            getPlatformId: expect.any(Function),
        }));
        expect(sendResponse).toHaveBeenCalledWith(expect.objectContaining({
            ok: true,
            type: 'readerSession:draft',
            data: { text: 'existing official composer text' },
        }));
    });

    it('requires the background extension sender for detached rich assets', async () => {
        adapterPlatformId = 'chatgpt';
        vi.resetModules();
        await import('@/runtimes/content/entry');
        await Promise.resolve();
        const request = { v: 1, id: 'assets-untrusted', type: 'readerSession:assets', payload: { version: 1, sessionId: 'session-1', itemId: 'item-1', blockVersions: [] } };
        for (const sender of [undefined, { id: 'foreign-extension' }, { id: 'extension-id', tab: { id: 12 } }]) {
            const sendResponse = vi.fn();
            (runtimeMessageListener as any)!(request, sender, sendResponse);
            expect(sendResponse).toHaveBeenCalledWith(expect.objectContaining({ ok: false, error: expect.objectContaining({ code: 'PERMISSION_DENIED' }) }));
        }
    });

    it('uses the lazy source asset facade only for the first bound assets RPC and cleans it on teardown', async () => {
        adapterPlatformId = 'chatgpt';
        vi.resetModules();
        await import('@/runtimes/content/entry');
        await Promise.resolve();
        expect(readerRichAssetsPrepare).not.toHaveBeenCalled();
        const item = { id: 'item-1', userPrompt: '', content: 'Body', richBlocks: [] };
        const sendResponse = vi.fn();
        (runtimeMessageListener as any)!({ v: 1, id: 'assets-lazy', type: 'readerSession:assets', payload: {
            version: 1, sessionId: 'session-1', itemId: 'item-1', leaseId: 'lease-1', blockVersions: [], sourceItem: item, sourceUrl: 'https://chatgpt.com/c/1',
        } }, { id: 'extension-id' }, sendResponse);
        await vi.waitFor(() => expect(readerRichAssetsPrepare).toHaveBeenCalledWith('session-1', item, 'https://chatgpt.com/c/1', 'lease-1'));
        window.dispatchEvent(new Event('pagehide'));
        expect(readerRichAssetsDispose).toHaveBeenCalled();
    });

    it('cleans source asset ownership on every pagehide after a BFCache restore', async () => {
        adapterPlatformId = 'chatgpt';
        vi.resetModules();
        const { createLazyReaderRichAssetSessions } = await import('@/runtimes/content/lazyContentFeatures');
        const scoped = { prepare: vi.fn(async () => ({ version: 1 as const, leaseId: null, refs: [] })), release: vi.fn(async () => undefined), dispose: vi.fn(async () => undefined) };
        vi.mocked(createLazyReaderRichAssetSessions).mockReturnValueOnce(scoped);
        await import('@/runtimes/content/entry');
        await Promise.resolve();
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        expect(scoped.dispose).toHaveBeenCalledTimes(1);
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        const item = { id: 'item-1', userPrompt: '', content: 'Body', richBlocks: [] };
        const sendResponse = vi.fn();
        (runtimeMessageListener as any)!({ v: 1, id: 'assets-after-restore', type: 'readerSession:assets', payload: {
            version: 1, sessionId: 'session-1', itemId: 'item-1', leaseId: 'lease-restored', blockVersions: [], sourceItem: item, sourceUrl: 'https://chatgpt.com/c/1',
        } }, { id: 'extension-id' }, sendResponse);
        await vi.waitFor(() => expect(scoped.prepare).toHaveBeenCalledTimes(1));
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        expect(scoped.dispose).toHaveBeenCalledTimes(2);
    });

    it('rejects a detached Reader refresh when the conversation changes during snapshot construction', async () => {
        adapterPlatformId = 'chatgpt';
        collectFreshReaderContent.mockResolvedValueOnce({
            items: [{ id: 'reader-item-1', userPrompt: 'Prompt', content: 'Answer' }],
            startIndex: 0,
            sourceRevision: {
                routeEpoch: 1,
                revision: 2,
                conversationId: 'mock',
            },
        });
        buildReaderSessionSnapshot.mockImplementationOnce(async (input: any) => {
            isReaderContentSourceRevisionCurrent.mockReturnValue(false);
            return {
                items: input.items,
                startIndex: input.startIndex,
                sourceUrl: input.sourceUrl,
                theme: input.theme,
                createdAt: 1,
                updatedAt: 1,
            };
        });
        vi.resetModules();
        await import('@/runtimes/content/entry');
        await Promise.resolve();

        const sendResponse = vi.fn();
        (runtimeMessageListener as any)!(
            { v: 1, id: 'refresh_stale_1', type: 'readerSession:refresh', payload: { sessionId: 'session-1' } },
            undefined,
            sendResponse,
        );

        await vi.waitFor(() => expect(sendResponse).toHaveBeenCalled());
        expect(sendResponse).toHaveBeenCalledWith(expect.objectContaining({
            ok: false,
            type: 'readerSession:refresh',
            error: expect.objectContaining({ code: 'SOURCE_UNAVAILABLE' }),
        }));
    });

    it('waits through the shared navigation before collecting a late annotation reply', async () => {
        adapterPlatformId = 'chatgpt';
        let finishNavigation!: (value: { ok: true }) => void;
        conversationNavigationNavigate.mockImplementationOnce(() => new Promise(resolve => { finishNavigation = resolve; }));
        collectFreshReaderContent.mockResolvedValueOnce({
            items: [{ id: 'reader-item-1', userPrompt: 'Prompt', content: 'Answer' }], startIndex: 0,
            annotationDocument: { platform: 'chatgpt', conversationId: 'mock' },
            sourceRevision: { routeEpoch: 1, revision: 2, conversationId: 'mock' },
        });
        vi.resetModules();
        await import('@/runtimes/content/entry');
        const sendResponse = vi.fn();
        (runtimeMessageListener as any)!({ v: 1, id: 'late-mark', type: 'annotations:focus', payload: {
            document: { platform: 'chatgpt', conversationId: 'mock' }, annotationId: 'annotation-1', assistantMessageId: 'assistant-1',
        } }, undefined, sendResponse);
        await vi.waitFor(() => expect(conversationNavigationNavigate).toHaveBeenCalled());
        expect(collectFreshReaderContent).not.toHaveBeenCalled();
        expect(readerPanelShow).not.toHaveBeenCalled();
        finishNavigation({ ok: true });
        await vi.waitFor(() => expect(sendResponse).toHaveBeenCalled());
        expect(readerPanelFocusAnnotation).toHaveBeenCalledWith('annotation-1', 'assistant-1');
    });

    it('closes the in-page Reader instead of focusing a stale annotation after the source changes', async () => {
        adapterPlatformId = 'chatgpt';
        collectFreshReaderContent.mockResolvedValueOnce({
            items: [{ id: 'reader-item-1', userPrompt: 'Prompt', content: 'Answer' }],
            startIndex: 0,
            annotationDocument: {
                platform: 'chatgpt',
                conversationId: 'mock',
                title: null,
                lastKnownUrl: 'https://chatgpt.com/c/mock',
            },
            sourceRevision: {
                routeEpoch: 1,
                revision: 2,
                conversationId: 'mock',
            },
        });
        readerPanelShow.mockImplementationOnce(async () => {
            isReaderContentSourceRevisionCurrent.mockReturnValue(false);
        });
        vi.resetModules();
        await import('@/runtimes/content/entry');
        await Promise.resolve();

        const sendResponse = vi.fn();
        (runtimeMessageListener as any)!(
            {
                v: 1,
                id: 'annotation_stale_1',
                type: 'annotations:focus',
                payload: {
                    document: { platform: 'chatgpt', conversationId: 'mock' },
                    annotationId: 'annotation-1',
                },
            },
            undefined,
            sendResponse,
        );

        await vi.waitFor(() => expect(sendResponse).toHaveBeenCalled());
        expect(readerPanelHide).toHaveBeenCalledTimes(1);
        expect(readerPanelFocusAnnotation).not.toHaveBeenCalled();
        expect(sendResponse).toHaveBeenCalledWith(expect.objectContaining({
            ok: false,
            type: 'annotations:focus',
            error: expect.objectContaining({ code: 'SOURCE_UNAVAILABLE' }),
        }));
    });

    it('withdraws annotation focus when the source changes while focus is being applied', async () => {
        adapterPlatformId = 'chatgpt';
        collectFreshReaderContent.mockResolvedValueOnce({
            items: [{ id: 'reader-item-1', userPrompt: 'Prompt', content: 'Answer' }],
            startIndex: 0,
            annotationDocument: {
                platform: 'chatgpt',
                conversationId: 'mock',
                title: null,
                lastKnownUrl: 'https://chatgpt.com/c/mock',
            },
            sourceRevision: {
                routeEpoch: 1,
                revision: 2,
                conversationId: 'mock',
            },
        });
        readerPanelFocusAnnotation.mockImplementationOnce(async () => {
            isReaderContentSourceRevisionCurrent.mockReturnValue(false);
            return true;
        });
        vi.resetModules();
        await import('@/runtimes/content/entry');
        await Promise.resolve();

        const sendResponse = vi.fn();
        (runtimeMessageListener as any)!(
            {
                v: 1,
                id: 'annotation_focus_stale_1',
                type: 'annotations:focus',
                payload: {
                    document: { platform: 'chatgpt', conversationId: 'mock' },
                    annotationId: 'annotation-1',
                },
            },
            undefined,
            sendResponse,
        );

        await vi.waitFor(() => expect(sendResponse).toHaveBeenCalled());
        expect(readerPanelHide).toHaveBeenCalledTimes(1);
        expect(sendResponse).toHaveBeenCalledWith(expect.objectContaining({
            ok: false,
            type: 'annotations:focus',
            error: expect.objectContaining({ code: 'SOURCE_UNAVAILABLE' }),
        }));
    });

    it.each([true, false])('reports the shared detached Reader locate outcome (%s) separately from transport success', async (located) => {
        adapterPlatformId = 'chatgpt';
        conversationNavigationNavigate.mockResolvedValueOnce(located
            ? { ok: true as const }
            : { ok: false, reason: 'stale-target' } as any);
        vi.resetModules();
        await import('@/runtimes/content/entry');
        const sendResponse = vi.fn();
        (runtimeMessageListener as any)!({ v: 1, id: 'bound-reader-locate', type: 'readerSession:locate', payload: {
            sessionId: 'session-1', position: 5, messageId: 'assistant-5', documentKey: 'chatgpt:conversation:original',
        } }, { id: 'extension-id' }, sendResponse);
        await vi.waitFor(() => expect(sendResponse).toHaveBeenCalled());
        expect(conversationNavigationNavigate).toHaveBeenCalledWith({
            position: 5, messageId: 'assistant-5', assistantMessageId: 'assistant-5',
            documentKey: 'chatgpt:conversation:original', source: 'reader',
        }, { timeoutMs: 15_000, align: 'start' });
        expect(sendResponse).toHaveBeenCalledWith(expect.objectContaining({ ok: true, data: { located } }));
        expect(readerPanelHide).not.toHaveBeenCalled();
        expect(scrollToBookmarkTargetWithRetry).not.toHaveBeenCalled();
    });

    it('writes detached reader draft updates back to the source composer', async () => {
        adapterPlatformId = 'chatgpt';
        vi.resetModules();
        await import('@/runtimes/content/entry');
        await Promise.resolve();

        const sendResponse = vi.fn();
        (runtimeMessageListener as any)!(
            { v: 1, id: 'draft_write_1', type: 'readerSession:draft', payload: { sessionId: 'session-1', text: 'edited detached draft' } },
            undefined,
            sendResponse,
        );
        await Promise.resolve();
        await Promise.resolve();

        expect(writeComposer).toHaveBeenCalledWith(expect.objectContaining({
            getPlatformId: expect.any(Function),
        }), 'edited detached draft', { focus: false, strategy: 'auto' });
        expect(sendResponse).toHaveBeenCalledWith(expect.objectContaining({
            ok: true,
            type: 'readerSession:draft',
            data: { written: true },
        }));
    });

    it('arms ChatGPT position restore from detached reader before-send requests', async () => {
        adapterPlatformId = 'chatgpt';
        vi.resetModules();
        await import('@/runtimes/content/entry');
        await Promise.resolve();

        const sendResponse = vi.fn();
        (runtimeMessageListener as any)!(
            { v: 1, id: 'before_send_1', type: 'readerSession:beforeSend', payload: { sessionId: 'session-1' } },
            undefined,
            sendResponse,
        );
        await Promise.resolve();
        await Promise.resolve();

        expect(armChatGPTSendPositionRestore).toHaveBeenCalledTimes(1);
        expect(sendText).not.toHaveBeenCalled();
        expect(sendResponse).toHaveBeenCalledWith(expect.objectContaining({
            ok: true,
            type: 'readerSession:beforeSend',
            data: { ready: true },
        }));
    });

    it('sends detached reader text through the source composer', async () => {
        adapterPlatformId = 'chatgpt';
        vi.resetModules();
        await import('@/runtimes/content/entry');
        await Promise.resolve();

        const sendResponse = vi.fn();
        (runtimeMessageListener as any)!(
            { v: 1, id: 'send_1', type: 'readerSession:send', payload: { sessionId: 'session-1', text: 'send from detached' } },
            undefined,
            sendResponse,
        );
        await Promise.resolve();
        await Promise.resolve();

        expect(armChatGPTSendPositionRestore).not.toHaveBeenCalled();
        expect(sendText).toHaveBeenCalledWith(expect.objectContaining({
            getPlatformId: expect.any(Function),
        }), 'send from detached', { focusComposer: true, timeoutMs: 3000 });
        expect(sendResponse).toHaveBeenCalledWith(expect.objectContaining({
            ok: true,
            type: 'readerSession:send',
            data: { sent: true },
        }));
    });
});
