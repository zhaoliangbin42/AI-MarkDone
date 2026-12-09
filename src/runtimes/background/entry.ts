import { handleAnnotationPanelRequest, removeAnnotationPanelTabState } from './handlers/annotationPanel';
import { handleMarkLibraryRequest } from './handlers/markLibrary';
import { PROTOCOL_VERSION, createRequestId, isExtRequest, type ExtResponse, type ExtRequest } from '../../contracts/protocol';
import { handleBookmarksRequest, recoverJournalIfAny, recordPendingChangelogNotice } from './handlers/bookmarks';
import { handleReaderSessionRequest, handleReaderSessionTabRemoved } from './handlers/readerSession';
import { consumeReaderAnnotationNavigationIntent, handleReaderAnnotationRequest } from './handlers/annotations';
import { handleHighlightRequest } from './handlers/highlights';
import { handleSettingsRequest, initializeSettingsForInstall } from './handlers/settings';
import { backgroundBrowser } from '../../drivers/background/browserOperations';
import { browserCompat } from '../../drivers/shared/browser';
import { logger } from '../../core/logger';
import { SUPPORTED_HOST_PATTERNS } from '../../../config/extension/hosts';

function matchesHostPatterns(url: string | undefined, patterns: readonly string[]): boolean {
    if (!url) return false;
    try {
        const hostname = new URL(url).hostname;
        return patterns.some((p) => {
            try {
                const ph = new URL(p.replace('*://', 'https://').replace('/*', '/')).hostname;
                return hostname === ph;
            } catch {
                return false;
            }
        });
    } catch {
        return false;
    }
}

function isSupportedUrl(url?: string): boolean {
    return matchesHostPatterns(url, SUPPORTED_HOST_PATTERNS);
}

function isBenignTabLifecycleError(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error ?? '');
    return [
        'No tab with id',
        'Receiving end does not exist',
        'Could not establish connection',
        'The tab was closed',
        'Extension context invalidated',
    ].some((pattern) => message.includes(pattern));
}

async function safeTabOperation(label: string, operation: () => unknown): Promise<boolean> {
    try {
        await Promise.resolve(operation());
        return true;
    } catch (error) {
        if (!isBenignTabLifecycleError(error)) {
            logger.debug(`[AI-MarkDone][Background] ${label} failed`, error);
        }
        return false;
    }
}

async function safeGetTab(tabId: number) {
    try {
        return await backgroundBrowser.getTab(tabId);
    } catch (error) {
        if (!isBenignTabLifecycleError(error)) {
            logger.debug('[AI-MarkDone][Background] tabs.get failed', error);
        }
        return null;
    }
}

async function requestTab(tabId: number, request: ExtRequest): Promise<ExtResponse | null> {
    try {
        return await backgroundBrowser.requestTab(tabId, request);
    } catch (error) {
        if (!isBenignTabLifecycleError(error)) {
            logger.debug(`[AI-MarkDone][Background] tabs.sendMessage:${request.type} failed`, error);
        }
        return null;
    }
}

async function updateActionState(tabId: number, url?: string) {
    if (!browserCompat.action) return;
    const supported = isSupportedUrl(url);
    const suffix = supported ? '' : '_gray';
    const iconUpdated = await safeTabOperation('action.setIcon', () => backgroundBrowser.setActionIcon(tabId, {
        '16': `icons/icon16${suffix}.png`,
        '48': `icons/icon48${suffix}.png`,
        '128': `icons/icon128${suffix}.png`,
    }));
    if (!iconUpdated) return;
    await safeTabOperation('action.setPopup', () => backgroundBrowser.setActionPopup(
        tabId,
        supported ? '' : 'src/popup/popup.html',
    ));
}

// Chrome MV3: prefer chrome.* events (more direct), but browser.* works as well.
const tabs = browserCompat.tabs;
const action = browserCompat.action;
const runtime = browserCompat.runtime;

runtime?.onInstalled?.addListener?.((details: { reason?: string; previousVersion?: string }) => {
    void initializeSettingsForInstall(details?.reason).catch((error) => {
        logger.warn('[AI-MarkDone][Settings] First-install settings initialization failed', error);
    });
    const manifestVersion = String(runtime?.getManifest?.()?.version ?? '').trim();
    if (!manifestVersion) return;
    if (details?.reason !== 'install' && details?.reason !== 'update') return;
    void recordPendingChangelogNotice({
        currentVersion: manifestVersion,
        reason: details.reason,
        previousVersion: details.previousVersion ?? null,
    }).catch(() => {
        // best-effort metadata write; keep runtime boot non-fatal.
    });
});

// Best-effort recovery: if a previous folder relocate was interrupted, replay it.
// Why: MV3 service worker can be terminated between async storage ops.
recoverJournalIfAny(Date.now()).catch(() => {
    // recovery is best-effort; keep silent unless debugging is enabled in console.
});

if (tabs?.onUpdated?.addListener) {
    tabs.onUpdated.addListener((tabId: number, changeInfo: { status?: string; url?: string }, tab: { url?: string }) => {
        if (changeInfo.status === 'complete' || changeInfo.url) void updateActionState(tabId, tab.url);
    });
    tabs.onRemoved?.addListener?.((tabId: number) => {
        void handleReaderSessionTabRemoved(tabId);
        void removeAnnotationPanelTabState(tabId).catch(() => undefined);
    });
    tabs.onActivated?.addListener?.(async (activeInfo: { tabId: number }) => {
        const tab = await safeGetTab(activeInfo.tabId);
        if (tab) void updateActionState(activeInfo.tabId, tab.url);
    });
    action?.onClicked?.addListener?.(async (tab: { id?: number; url?: string }) => {
        if (!tab.id) return;
        if (!isSupportedUrl(tab.url)) {
            void updateActionState(tab.id, tab.url);
            return;
        }
        const ping = await requestTab(tab.id, { v: PROTOCOL_VERSION, id: createRequestId(), type: 'ping' });
        if (!ping?.ok || (ping.data as { pong?: unknown } | null)?.pong !== true) return;
        await requestTab(tab.id, { v: PROTOCOL_VERSION, id: createRequestId(), type: 'ui:toggle_toolbar' });
    });
}

async function dispatchRequest(request: ExtRequest, sender: unknown): Promise<{ response: ExtResponse } | null> {
    switch (request.type.split(':', 1)[0]) {
        case 'annotationPanel': return handleAnnotationPanelRequest(request, sender);
        case 'readerSession': return handleReaderSessionRequest(request, sender);
        case 'markLibrary': return handleMarkLibraryRequest(request);
        case 'highlights': return handleHighlightRequest(request);
        case 'annotations': return handleReaderAnnotationRequest(request);
        case 'prompts': return (await import('./backgroundFeatures')).handlePromptsRequest(request);
        case 'settings': return handleSettingsRequest(request);
        case 'cloudBackup': return (await import('./backgroundFeatures')).handleCloudBackupRequest(request);
        case 'bookmarks': return handleBookmarksRequest(request);
        default: return null;
    }
}

runtime?.onMessage?.addListener?.((msg: unknown, sender: any, sendResponse: (r: ExtResponse) => void) => {
    if (!isExtRequest(msg)) return;
    if (msg.type === 'ping') {
        sendResponse({ v: PROTOCOL_VERSION, id: msg.id, ok: true, type: msg.type, data: { pong: true } });
        return true;
    }
    if (msg.type === 'content:ready') {
        const tabId = typeof sender?.tab?.id === 'number' ? sender.tab.id : null;
        if (tabId === null) {
            sendResponse({ v: PROTOCOL_VERSION, id: msg.id, ok: true, type: msg.type, data: { ready: false } });
            return true;
        }
        void updateActionState(tabId, sender?.tab?.url ?? msg.payload.url);
        void consumeReaderAnnotationNavigationIntent(tabId, sender?.tab?.url ?? msg.payload.url).then((intent) => {
            if (!intent) return;
            void requestTab(tabId, {
                v: PROTOCOL_VERSION,
                id: createRequestId(),
                type: 'annotations:focus',
                payload: intent,
            });
        });
        sendResponse({ v: PROTOCOL_VERSION, id: msg.id, ok: true, type: msg.type, data: { ready: true } });
        return true;
    }

    void dispatchRequest(msg, sender).then((result) => {
        if (result) {
            sendResponse(result.response);
        } else {
            sendResponse({ v: PROTOCOL_VERSION, id: msg.id, ok: false, type: msg.type, error: { code: 'UNKNOWN_TYPE', message: 'Unknown request type' } });
        }
    }).catch((error) => {
        sendResponse({
            v: PROTOCOL_VERSION,
            id: msg.id,
            ok: false,
            type: msg.type,
            error: { code: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Internal error' },
        });
    });
    return true;
});
