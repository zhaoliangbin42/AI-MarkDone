import { ChatGPTReplyOutlineController } from '../../ui/content/controllers/ChatGPTReplyOutlineController';
import { ChatGPTConversationSearchController } from '../../ui/content/controllers/ChatGPTConversationSearchController';
import { ChatGPTMessageMetadataReader } from '../../drivers/content/chatgpt/ChatGPTMessageMetadataReader';
import { getAdapter } from '../../drivers/content/adapters/registry';
import { ThemeManager } from '../../drivers/content/theme/theme-manager';
import { FormulaAssetHoverController } from '../../ui/content/controllers/FormulaAssetHoverController';
import { isSameChatGPTConversationUrl, peekPendingNavigation } from '../../drivers/content/bookmarks/navigation';
import { browser } from '../../drivers/shared/browser';
import {
    requestRuntimeClient,
    RuntimeClientRequestError,
} from '../../drivers/shared/clients/clientResult';
import { PROTOCOL_VERSION, createRequestId, isExtRequest, type ExtRequest, type ExtResponse } from '../../contracts/protocol';
import { logger } from '../../core/logger';
import { createConversationDocumentKeyV1 } from '../../contracts/conversationContent';
import { showToast } from '../../utils/toast';
import { showConversationNavigationFailure } from '../../ui/content/components/conversationNavigationFeedback';
import { ensurePageTokens } from '../../style/pageTokens';
import { MessageToolbarOrchestrator } from '../../ui/content/controllers/MessageToolbarOrchestrator';
import { BookmarksPanelController } from '../../ui/content/bookmarks/BookmarksPanelController';
import { SettingsClient } from '../../drivers/content/settings/settingsClient';
import { DEFAULT_SETTINGS } from '../../core/settings/types';
import { resolveChatGPTInputEnhancement } from '../../core/settings/inputEnhancement';
import { setLocale, t } from '../../ui/content/components/i18n';
import { SendController } from '../../ui/content/sending/SendController';
import { ChatGPTConversationContentRuntime } from './ChatGPTConversationContentRuntime';
import { ChatGPTDirectoryController } from '../../ui/content/controllers/ChatGPTDirectoryController';
import { ChatGPTSendPositionRestoreController } from '../../ui/content/controllers/ChatGPTSendPositionRestoreController';
import { ChatGPTComposerEditingController } from '../../ui/content/controllers/ChatGPTComposerEditingController';
import { ChatGPTMessageStepperController } from '../../ui/content/controllers/ChatGPTMessageStepperController';
import { InputEnhancementPopover } from '../../ui/content/components/InputEnhancementPopover';
import { ChatGPTPromptAutocompleteController } from '../../ui/content/controllers/ChatGPTPromptAutocompleteController';
import { ChatGPTOfficialNavigationVisibilityController } from '../../ui/content/controllers/ChatGPTOfficialNavigationVisibilityController';
import { ChatGPTPageWidthController } from '../../ui/content/controllers/ChatGPTPageWidthController';
import { ChatGPTAtomicSelectionController } from '../../ui/content/controllers/ChatGPTAtomicSelectionController';
import { ChatGPTPageAnnotationController } from '../../ui/content/controllers/ChatGPTPageAnnotationController';
import { ChatGPTActivePositionTracker } from '../../ui/content/controllers/ChatGPTActivePositionTracker';
import { ChatGPTComposerBindingSource } from '../../ui/content/controllers/ChatGPTComposerBindingSource';
import { ChatGPTShortcutController } from '../../ui/content/shortcuts/ChatGPTShortcutController';
import { getShortcutPlatform } from '../../ui/content/shortcuts/shortcutEventScope';
import { getEffectiveBinding, normalizeShortcutSettings } from '../../core/shortcuts';
import { DOMContentSurfaceAdapter } from '../../drivers/content/adapters/ContentSurfaceAdapter';
import { ChatGPTPageSelectionCoordinator } from '../../ui/content/controllers/ChatGPTPageSelectionCoordinator';
import { PageMarkdownSelectionResolver } from '../../ui/content/selectionMarkdownSnapshot';
import { ChatGPTConversationReaderBinding } from '../../ui/content/controllers/ChatGPTConversationReaderBinding';
import { createPromptLibraryClient } from '../../drivers/content/prompts/promptLibraryClient';
import { OverlaySession } from '../../ui/content/overlay/OverlaySession';
import { ViewportResizeSuspendController } from '../../ui/content/controllers/ViewportResizeSuspendController';
import { navigateChatGPTDirectoryTarget } from '../../ui/content/chatgptDirectory/navigation';
import { ConversationNavigationCoordinator } from '../../services/content/ConversationNavigationCoordinator';
import { ConversationPendingNavigationRestorer } from '../../services/content/ConversationPendingNavigationRestorer';
import {
    collectFreshReaderContent,
    isReaderContentSourceRevisionCurrent,
} from '../../services/reader/readerContentSource';
import { setCanonicalMarkdownCopyFormulaFormat } from '../../services/copy/canonicalMarkdownCopy';
import { buildReaderSessionSnapshot } from '../../services/reader/readerSessionSnapshot';
import { matchesReaderRichBlockVersions } from '../../services/reader/readerRichAssetProtocol';
import { sendText } from '../../services/sending/sendService';
import { readComposer, writeComposer } from '../../drivers/content/sending/composerPort';
import { armChatGPTSendPositionRestore } from '../../drivers/content/chatgpt/sendPositionRestoreEvents';
import { DEFAULT_GLOBAL_FONT_SIZE_PX } from '../../core/settings/types';
import {
    normalizeChatGPTDirectoryMode,
    normalizeChatGPTInputEnhancementSettings,
    normalizeChatGPTNavigationSeekStepPx,
    normalizeGlobalFontSizePx,
    normalizeThemeAccentColor,
    loadAndNormalize,
} from '../../core/settings/migrations';
import { getChatGPTConversationId } from '../../drivers/content/chatgpt/chatgptRoute';
import { createChatGPTDirectoryAutoLoad, refreshChatGPTMessageDirectory } from './chatgptDirectoryAutoLoad';
import type { UserThemeOverrides } from '../../style/tokens';
import { areAppearanceSnapshotsEqual, createAppearanceSnapshot, resolveAppearanceTheme, type AppearanceSnapshot } from '../../style/appearance';
import { getFormulaOnlyPlatformProfile, startFormulaOnlyRuntime } from './formulaOnlyRuntime';
import { resolveFormulaSettings, shouldEnableFormulaInteractions } from './formulaRuntimeSettings';
import {
    createLazyAnnotationPanelRendererLoader,
    createLazyBookmarkSaveDialog,
    createLazyBookmarksPanel,
    createLazyCopyMessagePng,
    createLazyRenderFormulaSvgAsset,
    createLazyReaderPanel,
    createLazyRunFormulaAssetAction,
    createLazySaveMessagesDialog,
    createLazyReaderRichAssetSessions,
    scheduleLazyContentFeaturePrewarm,
    setLazyContentFeatureLocale,
} from './lazyContentFeatures';

const isDebugEnabled = () => {
    try {
        return window.localStorage.getItem('aimd:debug') === '1';
    } catch {
        return false;
    }
};

const writeDebugState = (patch: Record<string, string | boolean | number | null | undefined>) => {
    if (!isDebugEnabled()) return;
    for (const [key, value] of Object.entries(patch)) {
        document.documentElement.dataset[`aimdDebug${key}`] = value == null ? '' : String(value);
    }
};

const formulaOnlyProfile = getFormulaOnlyPlatformProfile();
ensurePageTokens();
if (formulaOnlyProfile) {
    writeDebugState({
        Content: 'formula-only',
        Platform: formulaOnlyProfile.id,
        RuntimeEnabled: true,
    });
    startFormulaOnlyRuntime(formulaOnlyProfile);
    void browser.runtime.sendMessage({
        v: PROTOCOL_VERSION,
        id: createRequestId(),
        type: 'content:ready',
        payload: { platform: formulaOnlyProfile.id, url: window.location.href },
    }).catch(() => {
        // Background may be unavailable during extension reload or tab teardown; the next page lifecycle will retry.
    });
}

const chatGPTAdapter = formulaOnlyProfile ? null : getAdapter();
if (chatGPTAdapter) {
    const adapter = chatGPTAdapter;
    const themeManager = new ThemeManager();
    const mathClick = new FormulaAssetHoverController({
        parserAdapter: adapter.getMarkdownParserAdapter() ?? undefined,
        runFormulaAssetAction: createLazyRunFormulaAssetAction(),
    });
    const readerPanel = createLazyReaderPanel();
    const readerRichAssets = createLazyReaderRichAssetSessions();
    window.addEventListener('pagehide', () => { void readerRichAssets.dispose(); });
    const saveMessagesDialog = createLazySaveMessagesDialog();
    const bookmarkSaveDialog = createLazyBookmarkSaveDialog();
    const copyMessagePng = createLazyCopyMessagePng();
    const sendController = new SendController();
    const settingsClient = new SettingsClient();
    const chatGptConversationContentRuntime = new ChatGPTConversationContentRuntime(adapter);
    const { source: conversationContentSource, materialization: conversationMaterialization, surface: conversationSurface } = chatGptConversationContentRuntime;
    const chatGptMessageMetadata = new ChatGPTMessageMetadataReader();
    const directoryAutoLoad = createChatGPTDirectoryAutoLoad({
        window,
        isBusy: url => {
            const pending = peekPendingNavigation();
            if (pending && isSameChatGPTConversationUrl(pending.url, url)) return true;
            if (adapter.isComposerStreaming?.()) return true;
            const draft = readComposer(adapter);
            return draft.ok && Boolean(draft.text.trim());
        },
        activate: url => refreshChatGPTMessageDirectory(window, url, true),
    });
    let cancelContentFeaturePrewarm: (() => void) | null = null;
    let unsubscribeContentFeaturePrewarm: (() => void) | null = null;
    const startContentFeaturePrewarm = () => {
        if (unsubscribeContentFeaturePrewarm) return;
        unsubscribeContentFeaturePrewarm = conversationContentSource.subscribe((state) => {
            if (!state.snapshot || cancelContentFeaturePrewarm) return;
            cancelContentFeaturePrewarm = scheduleLazyContentFeaturePrewarm();
        });
    };
    const stopContentFeaturePrewarm = () => {
        unsubscribeContentFeaturePrewarm?.();
        unsubscribeContentFeaturePrewarm = null;
        cancelContentFeaturePrewarm?.();
        cancelContentFeaturePrewarm = null;
    };
    let chatGptNavigationSeekStepPx = DEFAULT_SETTINGS.chatgptBehavior.navigationSeekStepPx;
    const conversationNavigation = new ConversationNavigationCoordinator({
        source: conversationContentSource,
        execute: (target, options, source) => navigateChatGPTDirectoryTarget(adapter, target, {
            source,
            timeoutMs: options.timeoutMs,
            deadlineMs: options.deadlineMs,
            signal: options.signal,
            resolvePassage: options.resolvePassage,
            seekStepPx: chatGptNavigationSeekStepPx,
            alignmentTimeoutMs: Math.min(options.timeoutMs ?? 15000, 1500),
            surface: conversationSurface,
        }),
    });
    chatGptConversationContentRuntime.setNavigationPort(conversationNavigation);
    const bookmarksController = new BookmarksPanelController(adapter, {
        conversationContentSource,
        navigation: conversationNavigation,
        readDiscoveryDiagnostics: () => chatGptConversationContentRuntime.readDiscoveryDiagnostics(),
    });
    const pendingNavigationRestorer = new ConversationPendingNavigationRestorer({
        navigation: conversationNavigation,
        source: conversationContentSource,
        onUnavailable: (result, pending) => {
            bookmarksController.setPanelStatus(t('bookmarkUnreliableLocation'));
            showConversationNavigationFailure('reason' in result ? result : { ok: false, reason: 'source-unavailable' }, pending.url, pending.messageId);
        },
    });
    if (!('__AIMD_DISCOVERY_DIAGNOSTICS__' in window)) {
        // Advanced-troubleshooting seam. The snapshot contains only counts and
        // status facts; it never exposes message bodies or personal content.
        Object.defineProperty(window, '__AIMD_DISCOVERY_DIAGNOSTICS__', {
            value: () => chatGptConversationContentRuntime.readDiscoveryDiagnostics(),
            configurable: true,
        });
    }
    // Formula actions resolve directly from their mounted DOM nodes and parser
    // adapter; they do not wait for conversation content admission.
    // The directory is a host surface and mounts while the pool is empty.
    const chatGptActivePositionTracker = new ChatGPTActivePositionTracker(conversationSurface);
    const chatGptDirectory = new ChatGPTDirectoryController(adapter, bookmarksController, {
        surface: conversationSurface,
        navigation: conversationNavigation,
        activePositionTracker: chatGptActivePositionTracker,
        messageMetadata: chatGptMessageMetadata,
    });
    const replyOutline = new ChatGPTReplyOutlineController(conversationSurface);
    const conversationSearch = new ChatGPTConversationSearchController(conversationSurface, conversationNavigation, chatGptDirectory, {
        getScrollRoot: () => adapter.getConversationScrollRoot?.() ?? null,
    });
    const chatGptOfficialNavigationVisibility = new ChatGPTOfficialNavigationVisibilityController();
    const viewportResizeSuspend = new ViewportResizeSuspendController();
    const chatGptSendPositionRestore = new ChatGPTSendPositionRestoreController(adapter);
    const chatGptComposerBindingSource = new ChatGPTComposerBindingSource(() => adapter.getComposerInputElement?.() ?? null);
    const chatGptComposerEditing = new ChatGPTComposerEditingController(adapter, {
        bindingSource: chatGptComposerBindingSource,
        renderFormula: createLazyRenderFormulaSvgAsset(),
        runFormulaAssetAction: createLazyRunFormulaAssetAction(),
    });
    const promptLibraryClient = createPromptLibraryClient();
    const chatGptPromptAutocomplete = new ChatGPTPromptAutocompleteController(adapter, promptLibraryClient, chatGptComposerBindingSource);
    sendController.setPromptAutocompleteController(chatGptPromptAutocomplete);
    const saveChatGPTBehavior = (patch: unknown) => settingsClient.setCategoryResult('chatgptBehavior', patch);
    const bookmarksPanel = createLazyBookmarksPanel(bookmarksController, readerPanel, {
        onOpenPromptManager: (anchor) => chatGptPromptAutocomplete?.openManager(anchor),
        saveChatGPTBehavior,
        annotations: {
            listLive: () => [...(chatGptPageAnnotation?.getLibraryAnnotations() ?? []), ...(readerPanel.getLibraryAnnotations?.() ?? [])],
            subscribe: listener => chatGptPageAnnotation?.subscribeLibraryAnnotations(listener) ?? (() => undefined),
            updateLive: async record => {
                const matches = (item: typeof record) => item.id === record.id && item.document?.conversationId === record.document?.conversationId;
                if (chatGptPageAnnotation?.getLibraryAnnotations().some(matches)) await chatGptPageAnnotation.updateLibraryAnnotation(record);
                else if (readerPanel.getLibraryAnnotations?.().some(matches)) readerPanel.updateLibraryAnnotation?.(record);
                else throw new Error('Annotation no longer available');
            },
            removeLive: async record => {
                const matches = (item: typeof record) => item.id === record.id && item.document?.conversationId === record.document?.conversationId;
                if (chatGptPageAnnotation?.getLibraryAnnotations().some(matches)) await chatGptPageAnnotation.removeLibraryAnnotation(record);
                else if (readerPanel.getLibraryAnnotations?.().some(matches)) readerPanel.removeLibraryAnnotation?.(record);
                else throw new Error('Annotation no longer available');
            },
            canInsert: record => chatGptPageAnnotation?.canInsertLibraryAnnotation(record) ?? false,
            insert: async record => { await chatGptPageAnnotation?.insertLibraryAnnotation(record); },
            compose: record => chatGptPageAnnotation?.composeLibraryAnnotation(record) ?? record.comment,
        },
    });
    const inputEnhancementPopover = new InputEnhancementPopover(async inputEnhancement => (await saveChatGPTBehavior({ inputEnhancement })).ok);
    const chatGptMessageStepper = new ChatGPTMessageStepperController(adapter, {
        surface: conversationSurface,
        navigation: conversationNavigation,
        activePositionTracker: chatGptActivePositionTracker,
        onOpenConversationSearch: () => conversationSearch?.open(),
        onToggleAnnotationPanel: () => chatGptPageAnnotation?.toggleAnnotationPanel(),
        onOpenBookmarksPanel: () => bookmarksPanel.show({tab:'settings'}),
        onNavigationControlsReady: (previous, next, refresh) => chatGptDirectory?.setNavigationControls(previous, next, refresh),
        onOpenDetachedReader: () => openDetachedReaderFromStepper(),
        onOpenPrompts: (anchor) => chatGptPromptAutocomplete?.openManager(anchor),
        onOpenInputEnhancement: anchor => inputEnhancementPopover?.toggle(anchor),
        onRefreshMessageNavigation: () => refreshChatGPTMessageDirectory(window, window.location.href),
        onTogglePageBookmark: async (url) => {
            const status = await bookmarksController.readPageBookmarkStatus(url);
            if (!status.ok) {
                bookmarksController.setPanelStatus(status.message);
                return { ok: false as const, message: status.message };
            }
            const alreadySaved = status.data.saved;
            const title = resolveCurrentPageBookmarkTitle(url);
            const folderPath = bookmarksController.getDefaultFolderPath();
            const isCurrentPage = () => (window.location.href.split('#')[0] || window.location.href) === url;

            if (!alreadySaved) {
                const result = await bookmarkSaveDialog.open({
                    theme: getCurrentAppearance().theme,
                    userPrompt: title,
                    existingTitle: title,
                    currentFolderPath: folderPath,
                    mode: 'create',
                    onSave: async draft => {
                        if (!isCurrentPage()) return t('contentNotFound');
                        const save = await bookmarksController.setPageBookmarkSaved({ url, platform: 'ChatGPT', ...draft }, true);
                        return save.ok ? null : save.message;
                    },
                });
                return result.ok ? { ok: true as const, saved: true } : { ok: false as const, cancelled: true as const };
            }

            if (!isCurrentPage()) return { ok: false as const, message: t('contentNotFound') };
            const res = await bookmarksController.setPageBookmarkSaved({ url, title, platform: 'ChatGPT', folderPath }, false);
            if (!res.ok) {
                bookmarksController.setPanelStatus(res.message);
                return { ok: false as const, message: res.message };
            }
            return { ok: true as const, saved: res.data.saved };
        },
        onRefreshPageBookmarkState: async (url) => {
            const status = await bookmarksController.readPageBookmarkStatus(url);
            return status.ok
                ? { ok: true as const, saved: status.data.saved }
                : { ok: false as const, message: status.message };
        },
    });
    const chatGptPageWidth = new ChatGPTPageWidthController();
    const sharedChatGptSurfaceAdapter = new DOMContentSurfaceAdapter(adapter, conversationMaterialization);
    const sharedChatGptSelectionCoordinator = new ChatGPTPageSelectionCoordinator({
        surfaceAdapter: sharedChatGptSurfaceAdapter,
        materialization: conversationMaterialization,
    });
    const sharedChatGptMarkdownResolver = new PageMarkdownSelectionResolver({
        adapter,
        contentSource: conversationContentSource,
        materialization: conversationMaterialization,
        surfaceAdapter: sharedChatGptSurfaceAdapter,
    });
    const chatGptAtomicSelection = new ChatGPTAtomicSelectionController(adapter, {
        contentSource: conversationContentSource,
        materialization: conversationMaterialization,
        surfaceAdapter: sharedChatGptSurfaceAdapter,
        selectionCoordinator: sharedChatGptSelectionCoordinator,
        markdownResolver: sharedChatGptMarkdownResolver,
    });
    const chatGptPageAnnotation = new ChatGPTPageAnnotationController(adapter, {
        loadAnnotationPanelRenderer: createLazyAnnotationPanelRendererLoader(),
        onPanelChanged: (open, count) => chatGptMessageStepper.setAnnotationPanelState?.(open, count),
        contentSource: conversationContentSource,
        materialization: conversationMaterialization,
        surfaceAdapter: sharedChatGptSurfaceAdapter,
        selectionCoordinator: sharedChatGptSelectionCoordinator,
        markdownResolver: sharedChatGptMarkdownResolver,
        navigation: conversationNavigation,
    });
    chatGptAtomicSelection?.setExternalKeyboardRouting?.(true);
    chatGptMessageStepper?.setExternalKeyboardRouting?.(true);
    const chatGptShortcuts = new ChatGPTShortcutController({
        copy: event => chatGptAtomicSelection?.tryExecuteMarkdownShortcut?.(event) ?? false,
        selection: command => chatGptPageAnnotation?.tryExecuteSelectionShortcut?.(command) ?? false,
        navigate: delta => chatGptMessageStepper?.tryExecuteNavigationShortcut?.(delta) ?? false,
        search: () => { conversationSearch.open(); return true; },
        prompts: chatGptPromptAutocomplete,
    });
    chatGptPromptAutocomplete?.setAnnotationComposer?.((userPrompt) => (
        chatGptPageAnnotation?.composeCurrentAnnotations(userPrompt) ?? ''
    ));
    const messageToolbars = new MessageToolbarOrchestrator(adapter, {
        messageMetadata: chatGptMessageMetadata,
        readerPanel,
        sendController,
        bookmarksController,
        saveMessagesDialog,
        bookmarkSaveDialog,
        copyMessagePng,
        conversationContentSource,
        conversationMaterialization,
        conversationSurface,
        conversationNavigation,
    });
    const chatGptConversationReaderBinding = new ChatGPTConversationReaderBinding({
        adapter,
        source: conversationContentSource,
        materialization: conversationMaterialization,
        readerPanel,
        pageUrl: () => window.location.href.split('#')[0] || window.location.href,
        prepareItems: (items) => {
            const url = window.location.href.split('#')[0] || window.location.href;
            const bookmarkable = Boolean(conversationContentSource.read().document?.conversationId);
            const turns = items
                .map((item) => ({
                    position: Number(item.meta?.position ?? 0),
                    assistantMessageId: String(item.meta?.assistantMessageId ?? item.meta?.messageId ?? '').trim(),
                }))
                .filter((turn) => turn.position > 0 && turn.assistantMessageId.length > 0);
            const bookmarkedPositions = bookmarkable
                ? bookmarksController.resolveConversationBookmarkPositions(url, turns)
                : new Set<number>();
            for (const item of items) {
                const position = Number(item.meta?.position ?? 0);
                item.meta = {
                    ...(item.meta ?? {}),
                    url,
                    bookmarkable: bookmarkable && position > 0,
                    bookmarked: bookmarkable && position > 0
                        ? bookmarkedPositions.has(position)
                        : false,
                };
            }
        },
    });

    settingsClient.init();
    const cachedSettings = settingsClient.getCached();
    themeManager.init(adapter);
    let lastLocale = cachedSettings?.language ?? DEFAULT_SETTINGS.language;
    let runtimeEnabled = cachedSettings?.platforms?.chatgpt ?? true;
    let atomicSelectionEnabled = false;
    let pageAnnotationEnabled = false;
    const syncPageSelectionCoordinator = () => {
        if (atomicSelectionEnabled || pageAnnotationEnabled) sharedChatGptSelectionCoordinator.init();
        else sharedChatGptSelectionCoordinator.dispose();
    };
    const setAtomicSelectionEnabled = (enabled: boolean) => {
        if (enabled === atomicSelectionEnabled) return;
        atomicSelectionEnabled = enabled;
        if (enabled) {
            chatGptAtomicSelection?.init();
        } else {
            chatGptAtomicSelection?.dispose();
        }
        syncPageSelectionCoordinator();
    };
    let hostTheme: 'light' | 'dark' = document.documentElement.getAttribute('data-aimd-theme') === 'dark' ? 'dark' : 'light';
    let appearanceMode = cachedSettings?.appearance?.themeMode;
    const initialAppearance = createAppearanceSnapshot(
        resolveAppearanceTheme(hostTheme, appearanceMode),
        getThemeOverrides(cachedSettings),
    );
    let currentAppearance: AppearanceSnapshot | null = null;
    const getCurrentAppearance = (): AppearanceSnapshot => currentAppearance ?? initialAppearance;
    let formulaInteractionsEnabled: boolean | null = null;
    writeDebugState({
        Content: 'loaded',
        Platform: 'chatgpt',
        RuntimeEnabled: runtimeEnabled,
        DirectoryAvailable: true,
    });
    const syncClickToCopy = (enabled: boolean) => {
        if (formulaInteractionsEnabled === enabled) return;
        formulaInteractionsEnabled = enabled;
        if (!enabled) {
            mathClick.disable();
            return;
        }
        mathClick.observeContainers(document.body || document.documentElement, adapter.getMessageSelector());
    };

    const syncFormulaSettings = (
        settings: typeof DEFAULT_SETTINGS.formula | undefined,
        options: { applyInteractionGate?: boolean } = {},
    ) => {
        const next = resolveFormulaSettings(settings);
        mathClick.setFormulaSettings(next);
        chatGptComposerEditing?.setFormulaAssetFontSize(next.assetFontSizePx);
        chatGptComposerEditing?.setFormulaAssetActions?.(next.composerAssetActions);
        setCanonicalMarkdownCopyFormulaFormat(next.markdownCopyFormulaFormat);
        saveMessagesDialog.setMarkdownFormulaFormat(next.markdownCopyFormulaFormat);
        if (options.applyInteractionGate === false) return;
        if (!runtimeEnabled) {
            syncClickToCopy(false);
            return;
        }
        syncClickToCopy(shouldEnableFormulaInteractions(next));
    };

    async function confirmDetachedReaderExperimentIfNeeded(): Promise<boolean> {
        const settings = settingsClient.getCached() ?? DEFAULT_SETTINGS;
        if (settings.reader.detachedNoticeConfirmed) return true;

        const noticeSession = new OverlaySession({
            id: 'aimd-detached-reader-notice-host',
            theme: getCurrentAppearance().theme,
            themeOverrides: getCurrentAppearance().overrides,
            surfaceCss: '',
            lockScroll: true,
            surfaceStyleId: 'aimd-detached-reader-notice-surface',
            overlayStyleId: 'aimd-detached-reader-notice-overlay',
        });
        try {
            const ok = await noticeSession.modalHost.confirm({
                kind: 'warning',
                title: t('detachedReaderExperimentalTitle'),
                message: t('detachedReaderExperimentalMessage'),
                confirmText: t('detachedReaderExperimentalConfirm'),
                cancelText: t('detachedReaderExperimentalCancel'),
            });
            return ok;
        } finally {
            noticeSession.unmount();
        }
    }

    async function markDetachedReaderNoticeConfirmed(): Promise<void> {
        const current = settingsClient.getCached()?.reader ?? DEFAULT_SETTINGS.reader;
        if (current.detachedNoticeConfirmed) return;
        await settingsClient.setCategory('reader', {
            ...current,
            detachedNoticeConfirmed: true,
        });
    }

    async function openDetachedReaderFromStepper(): Promise<void> {
        if (!runtimeEnabled) return;
        const confirmed = await confirmDetachedReaderExperimentIfNeeded();
        if (!confirmed) return;

        const itemsResult = await collectFreshReaderContent(adapter, null, {
            conversationContentSource,
            conversationMaterialization,
            pageUrl: window.location.href,
        });
        const snapshot = await buildReaderSessionSnapshot({
            items: itemsResult.items,
            startIndex: itemsResult.startIndex,
            sourceUrl: window.location.href,
            theme: getCurrentAppearance().theme,
            annotationDocument: itemsResult.annotationDocument,
        });
        if (!isReaderContentSourceRevisionCurrent(
            conversationContentSource,
            itemsResult.sourceRevision,
        )) {
            return;
        }
        const response = await requestRuntimeClient({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'readerSession:create',
            payload: { snapshot },
        }, { timeoutMs: 12000 });
        if (!response.ok) {
            logger.warn('[AI-MarkDone][DetachedReader] Open failed', { errorCode: response.errorCode });
            showToast({
                text: t(response.errorCode === 'CONTEXT_INVALIDATED'
                    ? 'runtimeContextInvalidatedMessage'
                    : 'detachedReaderStartFailed'),
                tone: 'error',
                durationMs: 6000,
            });
            return;
        }
        await markDetachedReaderNoticeConfirmed();
    }

    async function listReaderPromptsFromLibrary() {
        const prompts = await promptLibraryClient.listPrompts({ context: 'readerComment' });
        return prompts.map((prompt) => ({
            id: prompt.id,
            title: prompt.title,
            content: prompt.content,
        }));
    }

    const startChatGptRuntime = () => {
        chatGptConversationReaderBinding.init();
        viewportResizeSuspend.init();
        chatGptSendPositionRestore.init();
        chatGptComposerEditing.init();
        chatGptPromptAutocomplete.init();
        chatGptMessageStepper.init();
        chatGptShortcuts.init();
        chatGptShortcuts.setActive(true);
        chatGptPageWidth.init();
        syncChatGptBehaviorSettings(settingsClient.getCached()?.chatgptBehavior);
        syncShortcutSettings(settingsClient.getCached()?.shortcuts, settingsClient.getCached()?.chatgptBehavior);
        chatGptConversationContentRuntime.init();
        startContentFeaturePrewarm();
        writeDebugState({ ChatGptInit: 'start' });
        chatGptDirectory.init(getCurrentAppearance().theme);
        replyOutline?.setAppearance(getCurrentAppearance());
        conversationSearch?.setAppearance(getCurrentAppearance());
        replyOutline?.init();
        syncChatGptDirectorySettings(settingsClient.getCached()?.chatgptDirectory);
        writeDebugState({ ChatGptInit: 'done' });
        pendingNavigationRestorer.start();
    };

    let appliedDirectorySettings: string | null = null;
    const syncChatGptDirectorySettings = (settings: typeof DEFAULT_SETTINGS.chatgptDirectory | undefined) => {
        const next = {
            ...DEFAULT_SETTINGS.chatgptDirectory,
            ...settings,
        };
        const fingerprint = JSON.stringify(next);
        if (fingerprint === appliedDirectorySettings) return;
        appliedDirectorySettings = fingerprint;
        chatGptDirectory.setScale?.(next.railScale);
        replyOutline?.setSettings(next.outlineEnabled, next.outlineScale);
        chatGptDirectory.setDisplayMode(normalizeChatGPTDirectoryMode(next.mode));
        chatGptDirectory.setPromptLabelMode(next.promptLabelMode === 'headTail' ? 'headTail' : 'head');
        chatGptDirectory.setPreviewFontSizePx?.(next.previewFontSizePx);
        chatGptDirectory.setPreviewMaxChars?.(next.previewMaxChars);
        chatGptDirectory.setPreviewAssistant?.(next.previewAssistant);
        chatGptDirectory.setRightInsetPx(next.rightInsetPx);
        chatGptDirectory.setEnabled(Boolean(next.enabled));
        chatGptOfficialNavigationVisibility?.setEnabled(Boolean(next.enabled && next.hideOfficialNavigation));
    };

    const syncChatGptBehaviorSettings = (settings: typeof DEFAULT_SETTINGS.chatgptBehavior | undefined) => {
        const next = {
            ...DEFAULT_SETTINGS.chatgptBehavior,
            ...settings,
        };
        const inputEnhancement = normalizeChatGPTInputEnhancementSettings(
            (settings as any)?.inputEnhancement,
            settings,
        );
        const effectiveInputEnhancement = resolveChatGPTInputEnhancement(inputEnhancement);
        chatGptMessageStepper?.setInputEnhancementEnabled?.(effectiveInputEnhancement.enabled);
        chatGptNavigationSeekStepPx = normalizeChatGPTNavigationSeekStepPx(next.navigationSeekStepPx);
        setAtomicSelectionEnabled(Boolean(runtimeEnabled));
        chatGptSendPositionRestore?.setEnabled(Boolean(next.restorePositionAfterSend));
        chatGptSendPositionRestore?.setEnterKeyNewlineEnabled(effectiveInputEnhancement.enterKeyNewline);
        chatGptComposerEditing?.setInputEnhancementSettings(inputEnhancement);
        inputEnhancementPopover?.updateSettings(inputEnhancement);
        chatGptPromptAutocomplete?.setFormulaAuthoringEnabled?.(
            effectiveInputEnhancement.formulaSuggestions || effectiveInputEnhancement.formulaPreview,
        );
        chatGptMessageStepper?.setVisible(Boolean(next.showMessageStepper));
        chatGptMessageStepper?.setAnnotationPanelControlVisible?.(next.showAnnotationPanelControl ?? true);
        chatGptMessageStepper?.setPageBookmarkControlVisible(Boolean(next.showPageBookmarkControl));
        chatGptMessageStepper?.setDetachedReaderControlVisible(Boolean(next.showDetachedReaderControl));
        chatGptMessageStepper?.setPromptControlVisible(Boolean(next.showPromptControl));
        chatGptMessageStepper?.setInputEnhancementControlVisible(next.showInputEnhancementControl ?? true);
        chatGptMessageStepper?.setRefreshNavigationControlVisible?.(next.showRefreshNavigationControl ?? true);
        chatGptMessageStepper?.setPinnedActions(next.pinnedPageControls ?? []);
        chatGptPromptAutocomplete?.setEnabled(Boolean(next.promptAutocomplete));
        chatGptMessageStepper?.setKeyboardEnabled(Boolean(next.enableArrowKeyMessageNavigation));
        chatGptPageWidth?.setScale(next.pageWidthScale);
        pageAnnotationEnabled = runtimeEnabled;
        chatGptPageAnnotation?.setAnnotationsEnabled(Boolean(next.pageAnnotationsEnabled));
        chatGptPageAnnotation?.setSelectionToolbarEnabled(Boolean(next.showPageSelectionToolbar));
        chatGptPageAnnotation?.setEnabled(pageAnnotationEnabled);
        syncPageSelectionCoordinator();
    };

    const syncShortcutSettings = (settings: typeof DEFAULT_SETTINGS.shortcuts | undefined,
        legacyBehavior?: typeof DEFAULT_SETTINGS.chatgptBehavior): void => {
        const next = normalizeShortcutSettings(settings, legacyBehavior);
        chatGptShortcuts?.setSettings(next);
        chatGptShortcuts?.setActive(runtimeEnabled);
        readerPanel.setShortcutSettings?.(next);
        chatGptMessageStepper?.setShortcutSettings?.(next);
        const copy = getEffectiveBinding(next, 'selection.copyMarkdown', getShortcutPlatform());
        chatGptAtomicSelection?.setMarkdownCopyShortcut(copy?.code === 'KeyC' && copy.primary
            && !copy.shift && !copy.alt && !copy.control ? 'mod-c' : 'none');
    };

    const applyAppearance = (nextSnapshot: AppearanceSnapshot) => {
        if (currentAppearance && areAppearanceSnapshotsEqual(currentAppearance, nextSnapshot)) {
            return;
        }
        currentAppearance = nextSnapshot;
        ensurePageTokens(nextSnapshot.overrides);
        mathClick.setAppearance(nextSnapshot);
        messageToolbars.setAppearance(nextSnapshot);
        readerPanel.setAppearance(nextSnapshot);
        sendController.setAppearance(nextSnapshot);
        bookmarksController.setAppearance(nextSnapshot);
        saveMessagesDialog.setAppearance(nextSnapshot);
        bookmarkSaveDialog.setAppearance(nextSnapshot);
        chatGptDirectory?.setAppearance(nextSnapshot);
        replyOutline?.setAppearance(nextSnapshot);
        conversationSearch?.setAppearance(nextSnapshot);
        chatGptPromptAutocomplete?.setAppearance(nextSnapshot);
        chatGptComposerEditing?.setAppearance(nextSnapshot);
        chatGptMessageStepper?.setAppearance(nextSnapshot);
        inputEnhancementPopover?.setAppearance(nextSnapshot);
        chatGptPageAnnotation?.setAppearance(nextSnapshot);
    };

    const syncAppearanceOverrides = (settings: typeof DEFAULT_SETTINGS | null | undefined) => {
        appearanceMode = settings?.appearance?.themeMode;
        applyAppearance(createAppearanceSnapshot(resolveAppearanceTheme(hostTheme, appearanceMode), getThemeOverrides(settings)));
    };

    const enableRuntime = () => {
        if (runtimeEnabled) return;
        runtimeEnabled = true;
        writeDebugState({ RuntimeEnabled: runtimeEnabled });
        startChatGptRuntime();
        messageToolbars.init();
    };

    const disableRuntime = () => {
        if (!runtimeEnabled) return;
        runtimeEnabled = false;
        chatGptShortcuts?.setActive(false);
        chatGptShortcuts?.dispose();
        void readerRichAssets.dispose();
        writeDebugState({ RuntimeEnabled: runtimeEnabled });
        messageToolbars.dispose();
        conversationNavigation?.cancelActive();
        pendingNavigationRestorer?.dispose();
        stopContentFeaturePrewarm();
        chatGptConversationReaderBinding?.dispose();
        readerPanel.hide();
        saveMessagesDialog.close();
        conversationSearch?.dispose();
        replyOutline?.dispose();
        chatGptDirectory?.dispose();
        appliedDirectorySettings = null;
        chatGptOfficialNavigationVisibility?.dispose();
        chatGptConversationContentRuntime.suspend();
        viewportResizeSuspend?.dispose();
        chatGptSendPositionRestore?.dispose();
        chatGptComposerEditing?.dispose();
        chatGptPromptAutocomplete?.dispose();
        chatGptMessageStepper?.dispose();
        inputEnhancementPopover?.close(false);
        chatGptPageWidth?.dispose();
        chatGptPageAnnotation?.dispose();
        pageAnnotationEnabled = false;
        setAtomicSelectionEnabled(false);
        syncPageSelectionCoordinator();
    };

    // Apply initial UI locale immediately (otherwise switching to a non-auto locale won't take effect until a change event).
    void Promise.resolve(setLocale(lastLocale));
    setLazyContentFeatureLocale(lastLocale);
    applyAppearance(initialAppearance);
    if (cachedSettings?.reader) {
        readerPanel.setReaderSettings(cachedSettings.reader);
        chatGptPageAnnotation?.setReaderSettings(cachedSettings.reader);
    }
    readerPanel.setContentCleanupSettings(cachedSettings?.content ?? DEFAULT_SETTINGS.content);
    syncShortcutSettings(cachedSettings?.shortcuts, cachedSettings?.chatgptBehavior);
    saveMessagesDialog.setContentCleanupSettings(cachedSettings?.content ?? DEFAULT_SETTINGS.content);
    messageToolbars.setContentCleanupSettings(cachedSettings?.content ?? DEFAULT_SETTINGS.content);
    const initialReaderSettings = cachedSettings?.reader ?? DEFAULT_SETTINGS.reader;
    let confirmedReaderSettings = cachedSettings?.reader ?? null;
    let readerSettingsWriteQueue: Promise<void> = Promise.resolve();
    readerPanel.setReaderSettingsController({
        onChange: (patch) => {
            const write = readerSettingsWriteQueue.then(async () => {
                if (!confirmedReaderSettings) {
                    const canonical = await settingsClient.getCategoryResult('reader');
                    if (!canonical.ok) {
                        readerPanel.setReaderSettings(initialReaderSettings);
                        throw new RuntimeClientRequestError(canonical.failure);
                    }
                    if (typeof canonical.data !== 'object' || canonical.data === null || Array.isArray(canonical.data)) {
                        readerPanel.setReaderSettings(initialReaderSettings);
                        throw new RuntimeClientRequestError({
                            kind: 'transport',
                            code: 'INVALID_RESPONSE',
                            message: 'Invalid Reader settings response',
                            delivery: 'unknown',
                        });
                    }
                    confirmedReaderSettings = loadAndNormalize({ version: 4, reader: canonical.data }).reader;
                }
                const next = { ...confirmedReaderSettings, ...patch };
                const result = await settingsClient.setCategoryResult('reader', next);
                if (!result.ok) {
                    readerPanel.setReaderSettings(confirmedReaderSettings);
                    throw new RuntimeClientRequestError(result.failure);
                }
                confirmedReaderSettings = next;
                readerPanel.setReaderSettings(confirmedReaderSettings);
            });
            readerSettingsWriteQueue = write.catch(() => undefined);
            return write;
        },
    });
    readerPanel.setPromptManagerController({
        onOpenManager: (anchor) => chatGptPromptAutocomplete?.openManager(anchor),
        listReaderPrompts: listReaderPromptsFromLibrary,
    });
    syncFormulaSettings(cachedSettings?.formula, { applyInteractionGate: false });
    saveMessagesDialog.setExportSettings(cachedSettings?.export ?? DEFAULT_SETTINGS.export);
    messageToolbars.setExportSettings(cachedSettings?.export ?? DEFAULT_SETTINGS.export);
    let appliedToolbarSettings: string | null = null;
    const syncMessageToolbarSettings = (settings: typeof DEFAULT_SETTINGS.behavior | undefined) => {
        const next = {
            showMessageToolbar: settings?.showMessageToolbar ?? DEFAULT_SETTINGS.behavior.showMessageToolbar,
            showSaveMessages: settings?.showSaveMessages ?? DEFAULT_SETTINGS.behavior.showSaveMessages,
            showWordCount: settings?.showWordCount ?? DEFAULT_SETTINGS.behavior.showWordCount,
            pinnedMessageControls: settings?.pinnedMessageControls ?? DEFAULT_SETTINGS.behavior.pinnedMessageControls,
            messageControls: settings?.messageControls ?? DEFAULT_SETTINGS.behavior.messageControls,
            showCopyPng: settings?.showCopyPng ?? DEFAULT_SETTINGS.behavior.showCopyPng,
            showMessageTimestamp: settings?.showMessageTimestamp ?? DEFAULT_SETTINGS.behavior.showMessageTimestamp,
        };
        const fingerprint = JSON.stringify(next);
        if (fingerprint === appliedToolbarSettings) return;
        appliedToolbarSettings = fingerprint;
        messageToolbars.setBehaviorFlags(next);
        chatGptDirectory?.setPreviewToolbarFactory?.(round => messageToolbars.createDirectoryPreviewToolbar(round));
    };
    syncMessageToolbarSettings(cachedSettings?.behavior);
    settingsClient.subscribe((snap) => {
        if (snap.settings.language !== lastLocale) {
            lastLocale = snap.settings.language;
            void Promise.resolve(setLocale(lastLocale));
            setLazyContentFeatureLocale(lastLocale);
        }
        const nextRuntimeEnabled = snap.settings.platforms?.chatgpt ?? true;
        if (nextRuntimeEnabled) enableRuntime();
        syncChatGptDirectorySettings(snap.settings.chatgptDirectory);
        syncChatGptBehaviorSettings(snap.settings.chatgptBehavior);
        syncShortcutSettings(snap.settings.shortcuts, snap.settings.chatgptBehavior);
        if (!nextRuntimeEnabled) disableRuntime();
        directoryAutoLoad?.setEnabled(nextRuntimeEnabled
            && (snap.settings.chatgptDirectory?.enabled ?? DEFAULT_SETTINGS.chatgptDirectory.enabled)
            && (snap.settings.chatgptBehavior?.autoLoadDirectoryOnOpen ?? DEFAULT_SETTINGS.chatgptBehavior.autoLoadDirectoryOnOpen));
        syncFormulaSettings(snap.settings.formula);
        confirmedReaderSettings = snap.settings.reader;
        readerPanel.setReaderSettings(snap.settings.reader);
        readerPanel.setContentCleanupSettings(snap.settings.content);
        saveMessagesDialog.setContentCleanupSettings(snap.settings.content);
        messageToolbars.setContentCleanupSettings(snap.settings.content);
        chatGptPageAnnotation?.setReaderSettings(snap.settings.reader);
        saveMessagesDialog.setExportSettings(snap.settings.export ?? DEFAULT_SETTINGS.export);
        messageToolbars.setExportSettings(snap.settings.export ?? DEFAULT_SETTINGS.export);
        syncAppearanceOverrides(snap.settings);
        syncMessageToolbarSettings(snap.settings.behavior);
    });

    themeManager.subscribe((theme) => {
        hostTheme = theme;
        applyAppearance(createAppearanceSnapshot(resolveAppearanceTheme(hostTheme, appearanceMode), getCurrentAppearance().overrides));
    });

    const handleDetachedReaderRequest = async (request: ExtRequest): Promise<ExtResponse> => {
        try {
            if (request.type === 'readerSession:assets') {
                const item = request.payload.sourceItem;
                if (!runtimeEnabled || !item || item.id !== request.payload.itemId || !request.payload.sourceUrl
                    || !matchesReaderRichBlockVersions(item.richBlocks ?? [], request.payload.blockVersions)) {
                    return { v: PROTOCOL_VERSION, id: request.id, type: request.type, ok: false, error: { code: 'INVALID_REQUEST', message: 'Missing bound Reader asset source' } };
                }
                const data = await readerRichAssets.prepare(request.payload.sessionId, item, request.payload.sourceUrl, request.payload.leaseId ?? crypto.randomUUID());
                return { v: PROTOCOL_VERSION, id: request.id, type: request.type, ok: true, data };
            }
            if (request.type === 'readerSession:releaseAssets') {
                await readerRichAssets.release(request.payload.sessionId, request.payload.leaseId);
                return { v: PROTOCOL_VERSION, id: request.id, type: request.type, ok: true, data: { released: true } };
            }
            if (request.type === 'readerSession:refresh') {
                const result = await collectFreshReaderContent(adapter, null, {
                    conversationContentSource,
                    conversationMaterialization,
                    pageUrl: window.location.href,
                });
                const snapshot = await buildReaderSessionSnapshot({
                    items: result.items,
                    startIndex: result.startIndex,
                    sourceUrl: window.location.href,
                    theme: getCurrentAppearance().theme,
                    annotationDocument: result.annotationDocument,
                });
                if (!isReaderContentSourceRevisionCurrent(conversationContentSource, result.sourceRevision)) {
                    return {
                        v: PROTOCOL_VERSION,
                        id: request.id,
                        ok: false,
                        type: request.type,
                        error: {
                            code: 'SOURCE_UNAVAILABLE',
                            message: 'Conversation changed before Reader refreshed',
                        },
                    };
                }
                return { v: PROTOCOL_VERSION, id: request.id, ok: true, type: request.type, data: { snapshot } };
            }

            if (request.type === 'readerSession:draft') {
                if (typeof request.payload.text === 'string') {
                    const result = await writeComposer(adapter, request.payload.text, { focus: false, strategy: 'auto' });
                    if (!result.ok) {
                        return {
                            v: PROTOCOL_VERSION,
                            id: request.id,
                            ok: false,
                            type: request.type,
                            error: { code: 'SOURCE_UNAVAILABLE', message: result.message },
                        };
                    }
                    return { v: PROTOCOL_VERSION, id: request.id, ok: true, type: request.type, data: { written: true } };
                }

                const result = readComposer(adapter);
                if (!result.ok) {
                    return {
                        v: PROTOCOL_VERSION,
                        id: request.id,
                        ok: false,
                        type: request.type,
                        error: { code: 'SOURCE_UNAVAILABLE', message: result.message },
                    };
                }
                return { v: PROTOCOL_VERSION, id: request.id, ok: true, type: request.type, data: { text: result.text } };
            }

            if (request.type === 'readerSession:beforeSend') {
                armChatGPTSendPositionRestore();
                return { v: PROTOCOL_VERSION, id: request.id, ok: true, type: request.type, data: { ready: true } };
            }

            if (request.type === 'readerSession:send') {
                const result = await sendText(adapter, request.payload.text, { focusComposer: true, timeoutMs: 3000 });
                if (!result.ok) {
                    return {
                        v: PROTOCOL_VERSION,
                        id: request.id,
                        ok: false,
                        type: request.type,
                        error: { code: 'SOURCE_UNAVAILABLE', message: result.message },
                    };
                }
                return { v: PROTOCOL_VERSION, id: request.id, ok: true, type: request.type, data: { sent: true } };
            }

            if (request.type === 'readerSession:locate') {
                const position = Math.max(1, Math.round(Number(request.payload.position ?? 0)));
                const result = await conversationNavigation.navigate({
                    position,
                    documentKey: request.payload.documentKey,
                    messageId: request.payload.messageId ?? null,
                    assistantMessageId: request.payload.messageId ?? null,
                    source: 'reader',
                }, { timeoutMs: 15000, align: 'start' });
                if (!result.ok) showConversationNavigationFailure(result, window.location.href, request.payload.messageId);
                return { v: PROTOCOL_VERSION, id: request.id, ok: true, type: request.type, data: { located: result.ok } };
            }
        } catch (error) {
            return {
                v: PROTOCOL_VERSION,
                id: request.id,
                ok: false,
                type: request.type,
                error: { code: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Detached reader request failed' },
            };
        }

        return {
            v: PROTOCOL_VERSION,
            id: request.id,
            ok: false,
            type: request.type,
            error: { code: 'UNKNOWN_TYPE', message: 'Unsupported detached reader request' },
        };
    };

    browser.runtime.onMessage.addListener((msg: unknown, _sender: unknown, sendResponse?: (response: unknown) => void) => {
        if (!isExtRequest(msg)) return;
        if (msg.type === 'readerSession:assets' || msg.type === 'readerSession:releaseAssets') {
            const sender = _sender as { id?: string; tab?: unknown } | null;
            if (!sender || typeof sender.id !== 'string' || !browser.runtime.id || sender.id !== browser.runtime.id || sender.tab !== undefined) {
                sendResponse?.({ v: PROTOCOL_VERSION, id: msg.id, type: msg.type, ok: false, error: { code: 'PERMISSION_DENIED', message: 'Reader assets require the bound background relay' } });
                return true;
            }
            void handleDetachedReaderRequest(msg).then(response => sendResponse?.(response));
            return true;
        }
        if (msg.type === 'ping') {
            sendResponse?.({ v: PROTOCOL_VERSION, id: msg.id, ok: true, type: msg.type, data: { pong: true } });
            return true;
        }
        if (msg.type === 'ui:toggle_toolbar') {
            void bookmarksPanel.toggle();
        }
        if (msg.type === 'annotations:focus') {
            void (async () => {
                if (!runtimeEnabled) {
                    sendResponse?.({ v: PROTOCOL_VERSION, id: msg.id, ok: false, type: msg.type, error: { code: 'SOURCE_UNAVAILABLE', message: 'ChatGPT Reader is unavailable' } });
                    return;
                }
                if (msg.payload.assistantMessageId && conversationNavigation) {
                    const located = await conversationNavigation.navigate({
                        documentKey: createConversationDocumentKeyV1('chatgpt', msg.payload.document.conversationId),
                        position: 0,
                        assistantMessageId: msg.payload.assistantMessageId,
                        source: 'reader',
                    }, { timeoutMs: 15000, align: 'start' });
                    if (!located.ok) {
                        showToast({ text: t('pageAnnotationSourceUnavailable'), tone: 'error' });
                        sendResponse?.({ v: PROTOCOL_VERSION, id: msg.id, ok: false, type: msg.type, error: { code: 'SOURCE_UNAVAILABLE', message: 'The marked reply could not be located' } });
                        return;
                    }
                }
                const result = await collectFreshReaderContent(adapter, null, {
                    conversationContentSource,
                    conversationMaterialization,
                    pageUrl: window.location.href,
                });
                if (!result.annotationDocument || result.annotationDocument.conversationId !== msg.payload.document.conversationId) {
                    sendResponse?.({ v: PROTOCOL_VERSION, id: msg.id, ok: false, type: msg.type, error: { code: 'SOURCE_UNAVAILABLE', message: 'Conversation identity could not be verified' } });
                    return;
                }
                const sourceRevisionIsCurrent = () => isReaderContentSourceRevisionCurrent(
                    conversationContentSource,
                    result.sourceRevision,
                );
                if (!sourceRevisionIsCurrent()) {
                    sendResponse?.({ v: PROTOCOL_VERSION, id: msg.id, ok: false, type: msg.type, error: { code: 'SOURCE_UNAVAILABLE', message: 'Conversation changed before Reader opened' } });
                    return;
                }
                await readerPanel.show(result.items, result.startIndex, getCurrentAppearance().theme, {
                    profile: 'conversation-reader',
                    annotationDocument: result.annotationDocument,
                });
                if (!sourceRevisionIsCurrent()) {
                    readerPanel.hide();
                    sendResponse?.({ v: PROTOCOL_VERSION, id: msg.id, ok: false, type: msg.type, error: { code: 'SOURCE_UNAVAILABLE', message: 'Conversation changed before annotation focus' } });
                    return;
                }
                const focused = await readerPanel.focusAnnotation(msg.payload.annotationId, msg.payload.assistantMessageId);
                if (!sourceRevisionIsCurrent()) {
                    readerPanel.hide();
                    sendResponse?.({ v: PROTOCOL_VERSION, id: msg.id, ok: false, type: msg.type, error: { code: 'SOURCE_UNAVAILABLE', message: 'Conversation changed during annotation focus' } });
                    return;
                }
                if (!focused) showToast({ text: t('pageAnnotationSourceUnavailable'), tone: 'error' });
                sendResponse?.({ v: PROTOCOL_VERSION, id: msg.id, ok: focused, type: msg.type, ...(focused ? { data: { focused: true } } : { error: { code: 'NOT_FOUND', message: 'Annotation was not found in this conversation' } }) });
            })().catch((error) => {
                sendResponse?.({ v: PROTOCOL_VERSION, id: msg.id, ok: false, type: msg.type, error: { code: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Could not focus annotation' } });
            });
            return true;
        }
        if (msg.type === 'readerSession:refresh' || msg.type === 'readerSession:draft' || msg.type === 'readerSession:beforeSend' || msg.type === 'readerSession:send' || msg.type === 'readerSession:locate') {
            void handleDetachedReaderRequest(msg).then((response) => sendResponse?.(response));
            return true;
        }
    });

    if (runtimeEnabled) {
        messageToolbars.init();
        startChatGptRuntime();
    }
    // A saved-conversation link can navigate inside the existing document.
    // Wait for that conversation's Surface so sending a new chat isn't a reload trigger.
    let linkedConversation: { id: string; from: string | null } | null = null;
    const rememberConversationLink = (event: MouseEvent) => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const anchor = event.composedPath().find(node => node instanceof HTMLAnchorElement);
        if (!anchor || (anchor.target && anchor.target !== '_self') || anchor.origin !== window.location.origin) return;
        const id = getChatGPTConversationId(anchor.href);
        const from = getChatGPTConversationId(window.location.href);
        linkedConversation = id && id !== from ? { id, from } : null;
    };
    document.addEventListener('click', rememberConversationLink, true);
    const unsubscribeDirectoryEntry = conversationSurface.subscribeFrame(frame => {
        if (!linkedConversation) return;
        const id = getChatGPTConversationId(window.location.href);
        if (id === linkedConversation.id && frame.document?.conversationId === id
            && (frame.snapshot || frame.obtainedTurns.length)) {
            directoryAutoLoad?.enterConversation(id);
            linkedConversation = null;
        } else if (id !== linkedConversation.from && id !== linkedConversation.id) {
            linkedConversation = null;
        }
    });
    const disposeAfterPageHide = (event: PageTransitionEvent) => {
        if (event.persisted) return;
        window.removeEventListener('pagehide', disposeAfterPageHide);
        document.removeEventListener('click', rememberConversationLink, true);
        unsubscribeDirectoryEntry();
        directoryAutoLoad.dispose();
        pendingNavigationRestorer.dispose();
        chatGptConversationContentRuntime.dispose();
        adapter.dispose();
    };
    window.addEventListener('pagehide', disposeAfterPageHide);
    void browser.runtime.sendMessage({
        v: PROTOCOL_VERSION,
        id: createRequestId(),
        type: 'content:ready',
        payload: { platform: 'chatgpt', url: window.location.href },
    }).catch(() => {
        // Background may be unavailable during extension reload or tab teardown; the next page lifecycle will retry.
    });
}

function resolveCurrentPageBookmarkTitle(url: string): string {
    const raw = (document.title || '').trim();
    const cleaned = raw
        .replace(/\s*[|·-]\s*ChatGPT\s*$/i, '')
        .replace(/^ChatGPT\s*[|·-]\s*/i, '')
        .trim();
    if (cleaned && !/^chatgpt$/i.test(cleaned)) return cleaned;
    try {
        const parsed = new URL(url);
        const last = parsed.pathname.split('/').filter(Boolean).pop();
        return last || parsed.hostname || url;
    } catch {
        return url;
    }
}

function getThemeOverrides(settings: typeof DEFAULT_SETTINGS | null | undefined): UserThemeOverrides {
    const fontSizePx = normalizeGlobalFontSizePx(settings?.appearance?.fontSizePx);
    const accentColor = normalizeThemeAccentColor(settings?.appearance?.accentColor);
    return {
        ...(accentColor ? { accentColor } : {}),
        baseFontScale: fontSizePx / DEFAULT_GLOBAL_FONT_SIZE_PX,
    };
}
