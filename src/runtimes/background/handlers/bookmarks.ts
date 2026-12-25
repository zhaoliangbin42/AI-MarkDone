import type { BookmarksBulkItem, ChangelogNoticeReason, ChangelogNoticeState, ExtRequest, ExtResponse } from '../../../contracts/protocol';
import { PROTOCOL_VERSION } from '../../../contracts/protocol';
import type { ProtocolErrorCode } from '../../../contracts/protocol';
import { LEGACY_STORAGE_KEYS, STORAGE_KEYS } from '../../../contracts/storage';
import type { Bookmark, Folder } from '../../../core/bookmarks/types';
import { getChatGPTConversationId } from '../../../contracts/chatgptConversationId';
import { bookmarkSelectionKey, hashBookmarkSelection } from '../../../core/bookmarks/selection';
import { checkQuota } from '../../../core/bookmarks/quota';
import { buildBookmarkMessageStorageKey, buildBookmarkStorageKeyForBookmark, buildPageBookmarkStorageKey, normalizeUrlWithoutProtocol, rememberBookmarkStorageKey } from '../../../core/bookmarks/keys';
import { PathUtils, PathValidationError } from '../../../core/bookmarks/path';
import { logger } from '../../../core/logger';
import {
    exportBookmarks,
    listBookmarks,
    planCreateFolder,
    planDeleteFolder,
    planFolderRelocate,
    planImportBookmarks,
    planRemovePageBookmark,
    planRepair,
    planSaveBookmark,
    planSavePageBookmark,
} from '../../../services/bookmarks/bookmarksService';
import { backgroundStorageQueue } from '../../../drivers/background/storage/asyncQueue';
import { localStoragePort } from '../../../drivers/background/storage/localStoragePort';
import { bookmarksIndexStore } from '../../../drivers/background/storage/bookmarksIndexStore';
import { folderIndexStore } from '../../../drivers/background/storage/folderIndexStore';
import { journalStore } from '../../../drivers/background/storage/journalStore';
import { quarantineStore } from '../../../drivers/background/storage/quarantineStore';
import type { LibraryStorageReaders } from './libraryTransfer';

type HandlerResult = { response: ExtResponse };

function ok(id: string, type: ExtRequest['type'], data?: unknown): ExtResponse {
    return { v: PROTOCOL_VERSION, id, ok: true, type, data };
}

function err(id: string, type: ExtRequest['type'], code: ProtocolErrorCode, message: string): ExtResponse {
    return {
        v: PROTOCOL_VERSION,
        id,
        ok: false,
        type,
        error: { code, message },
    };
}

function toProtocolErrorCode(error: unknown): { code: ProtocolErrorCode; message: string } {
    if (error instanceof PathValidationError) {
        return { code: 'INVALID_PATH', message: error.message };
    }

    const message = error instanceof Error ? error.message : String(error);
    if (message.startsWith('Folder not found:')) return { code: 'NOT_FOUND', message };
    if (message.startsWith('Parent folder does not exist:')) return { code: 'NOT_FOUND', message };
    if (message.includes('already exists')) return { code: 'CONFLICT', message };
    if (message.includes('Folder must be empty')) return { code: 'CONFLICT', message };
    if (message.includes('Cannot move folder into its own descendant')) return { code: 'INVALID_PATH', message };

    return { code: 'INTERNAL_ERROR', message };
}

const DEFAULT_FOLDER_PATH = 'Import';
const libraryReaders: LibraryStorageReaders = {
    loadBookmarks: (now) => loadAllBookmarksForBackground(now),
    loadFolders: () => loadAllFoldersForBackground(),
    ensureFolders: (params) => ensureFolderRecordsExistForBackground(params),
};

function parsePositionFromKey(key: string, urlWithoutProtocol: string): number | null {
    if (key.startsWith(`${LEGACY_STORAGE_KEYS.bookmarkKeyPrefix}page:`)) return null;
    const prefix = `${LEGACY_STORAGE_KEYS.bookmarkKeyPrefix}${urlWithoutProtocol}:`;
    if (!key.startsWith(prefix)) return null;
    const posStr = key.slice(prefix.length);
    const pos = Number.parseInt(posStr, 10);
    return Number.isFinite(pos) && pos > 0 ? pos : null;
}

function normalizeBookmarkRef(item: unknown, bookmarks: Bookmark[], strictIdentity = false): { key: string; id: string } | null {
    if (!item || typeof item !== 'object') return null;
    const rec = item as Record<string, unknown>;
    if (rec.kind === 'page') {
        if (typeof rec.url !== 'string' || !rec.url.trim()) return null;
        return {
            key: buildPageBookmarkStorageKey(rec.url),
            id: `page:${normalizeUrlWithoutProtocol(rec.url)}`,
        };
    }
    if (typeof rec.url !== 'string' || typeof rec.position !== 'number') return null;
    const url = rec.url;
    const messageId = typeof rec.messageId === 'string' && rec.messageId.trim() ? rec.messageId.trim() : null;
    const conversationId = getChatGPTConversationId(url);
    const candidates = bookmarks.filter((bookmark) => {
        if (bookmark.kind === 'page') return false;
        if (messageId && conversationId) {
            return getChatGPTConversationId(bookmark.url) === conversationId && bookmark.messageId === messageId;
        }
        return normalizeUrlWithoutProtocol(bookmark.url) === normalizeUrlWithoutProtocol(url)
            && bookmark.position === rec.position
            && (!messageId || bookmark.messageId === messageId);
    });
    if (strictIdentity && candidates.length > 1) return null;
    const exact = candidates.filter((bookmark) => bookmark.position === rec.position
        && normalizeUrlWithoutProtocol(bookmark.url) === normalizeUrlWithoutProtocol(url));
    const selected = exact.length === 1 ? exact[0] : candidates.length === 1 ? candidates[0] : null;
    if (!selected) return null;
    const key = buildBookmarkStorageKeyForBookmark(selected);
    return { key, id: key };
}

/** New Library actions identify exact rows. Legacy requests retain their original resolution rules. */
async function resolveBatchKeys(
    payload: { items: BookmarksBulkItem[]; expectedSelectionHash?: string },
    bookmarks: Bookmark[],
    folderPaths: readonly string[] = [],
    includesFolder?: (path: string) => boolean,
): Promise<string[] | null> {
    const items = Array.isArray(payload.items) ? payload.items : [];
    if (payload.expectedSelectionHash === undefined) {
        const unique = new Map<string, string>();
        for (const item of items) {
            const ref = normalizeBookmarkRef(item, bookmarks);
            if (ref) unique.set(ref.id, ref.key);
        }
        return [...unique.values()];
    }

    const wanted = new Set<string>();
    for (const item of items) {
        if (!item || typeof item.url !== 'string') return null;
        wanted.add(bookmarkSelectionKey(item));
    }
    if (wanted.size !== items.length) return null;
    const exact = new Map<string, Bookmark>();
    for (const record of bookmarks) {
        const key = bookmarkSelectionKey(record);
        if (wanted.has(key)) {
            if (exact.has(key)) return null;
            exact.set(key, record);
        } else if (includesFolder?.(record.folderPath)) {
            // Recursive removal must not absorb a new or deselected descendant.
            return null;
        }
    }
    if (exact.size !== wanted.size || await hashBookmarkSelection([...exact.values()], folderPaths) !== payload.expectedSelectionHash) return null;
    return [...wanted].map(key => buildBookmarkStorageKeyForBookmark(exact.get(key)!));
}

function selectionChanged(request: ExtRequest): HandlerResult {
    return { response: err(request.id, request.type, 'CONFLICT', 'Bookmark selection changed. Review the selection again.') };
}

function getQuotaBytesFallback(): number {
    const chromeAny = (globalThis as any).chrome;
    const quota = chromeAny?.storage?.local?.QUOTA_BYTES;
    if (typeof quota === 'number' && quota > 0) return quota;
    return 10 * 1024 * 1024;
}

function normalizeLastSelectedFolderPath(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
        PathUtils.validatePath(trimmed);
        return PathUtils.normalize(trimmed);
    } catch {
        return null;
    }
}

function emptyChangelogNotice(): ChangelogNoticeState {
    return {
        pendingVersion: null,
        lastShownVersion: null,
        reason: null,
        previousVersion: null,
    };
}

function normalizeChangelogNoticeState(raw: unknown): ChangelogNoticeState {
    if (!raw || typeof raw !== 'object') return emptyChangelogNotice();
    const rec = raw as Record<string, unknown>;
    const pendingVersion = typeof rec.pendingVersion === 'string' && rec.pendingVersion.trim()
        ? rec.pendingVersion.trim()
        : null;
    const lastShownVersion = typeof rec.lastShownVersion === 'string' && rec.lastShownVersion.trim()
        ? rec.lastShownVersion.trim()
        : null;
    const reason = rec.reason === 'install' || rec.reason === 'update'
        ? rec.reason
        : null;
    const previousVersion = typeof rec.previousVersion === 'string' && rec.previousVersion.trim()
        ? rec.previousVersion.trim()
        : null;
    return {
        pendingVersion,
        lastShownVersion,
        reason,
        previousVersion,
    };
}

async function readChangelogNoticeState(): Promise<ChangelogNoticeState> {
    const result = await localStoragePort.get([STORAGE_KEYS.changelogNoticeV1]);
    return normalizeChangelogNoticeState(result[STORAGE_KEYS.changelogNoticeV1]);
}

async function writeChangelogNoticeState(next: ChangelogNoticeState): Promise<ChangelogNoticeState> {
    const normalized = normalizeChangelogNoticeState(next);
    await localStoragePort.set({ [STORAGE_KEYS.changelogNoticeV1]: normalized });
    return normalized;
}

export async function recordPendingChangelogNotice(params: {
    currentVersion: string;
    reason: ChangelogNoticeReason;
    previousVersion?: string | null;
}): Promise<ChangelogNoticeState> {
    const currentVersion = String(params.currentVersion ?? '').trim();
    if (!currentVersion) {
        return readChangelogNoticeState();
    }
    return writeChangelogNoticeState({
        pendingVersion: currentVersion,
        lastShownVersion: null,
        reason: params.reason,
        previousVersion: params.previousVersion?.trim() || null,
    });
}

async function readLastSelectedFolderPath(): Promise<string | null> {
    const result = await localStoragePort.get([LEGACY_STORAGE_KEYS.lastSelectedFolderPath]);
    return normalizeLastSelectedFolderPath(result[LEGACY_STORAGE_KEYS.lastSelectedFolderPath]);
}

function normalizeStoredBookmark(key: string, raw: unknown, now: number): Bookmark | null {
    if (!raw || typeof raw !== 'object') return null;
    const rec = raw as Record<string, unknown>;

    const url = typeof rec.url === 'string' ? rec.url : null;
    if (typeof rec.timestamp !== 'number') return null;
    // Epoch timestamps on legacy rows must stay identical across list and action reads.
    const timestamp = Number.isFinite(rec.timestamp) ? rec.timestamp : now;
    const kind = rec.kind === 'page' || key.startsWith(`${LEGACY_STORAGE_KEYS.bookmarkKeyPrefix}page:`) ? 'page' : 'message';
    if (kind === 'page') {
        if (!url) return null;
        const keyPrefix = `${LEGACY_STORAGE_KEYS.bookmarkKeyPrefix}page:`;
        const urlWithoutProtocol = typeof rec.urlWithoutProtocol === 'string'
            ? rec.urlWithoutProtocol
            : (key.startsWith(keyPrefix) ? key.slice(keyPrefix.length) : normalizeUrlWithoutProtocol(url));
        const title = typeof rec.title === 'string' && rec.title.trim().length > 0
            ? rec.title
            : url;
        const platform = typeof rec.platform === 'string' && rec.platform.trim().length > 0
            ? rec.platform
            : 'ChatGPT';
        const folderPath = typeof rec.folderPath === 'string' && rec.folderPath.trim().length > 0 && rec.folderPath !== '/'
            ? rec.folderPath
            : 'Import';
        return rememberBookmarkStorageKey({
            kind: 'page',
            url,
            urlWithoutProtocol,
            pageKey: typeof rec.pageKey === 'string' && rec.pageKey.trim().length > 0 ? rec.pageKey : urlWithoutProtocol,
            timestamp,
            title,
            platform,
            folderPath,
        }, key);
    }

    const position = typeof rec.position === 'number' ? rec.position : null;
    const messageId = typeof rec.messageId === 'string' && rec.messageId.trim().length > 0
        ? rec.messageId
        : null;
    const userMessage = typeof rec.userMessage === 'string' ? rec.userMessage : null;

    if (!url || position === null || !userMessage) return null;

    const urlWithoutProtocol = typeof rec.urlWithoutProtocol === 'string'
        ? rec.urlWithoutProtocol
        : (() => {
            // Prefer deriving from key (cheaper + consistent with key schema).
            if (key.startsWith(LEGACY_STORAGE_KEYS.bookmarkKeyPrefix) && !key.startsWith('bookmark:message:v3:')) {
                const lastColon = key.lastIndexOf(':');
                if (lastColon > LEGACY_STORAGE_KEYS.bookmarkKeyPrefix.length) {
                    return key.slice(LEGACY_STORAGE_KEYS.bookmarkKeyPrefix.length, lastColon);
                }
            }
            return normalizeUrlWithoutProtocol(url);
        })();

    const title = typeof rec.title === 'string' && rec.title.trim().length > 0
        ? rec.title
        : userMessage.substring(0, 50) + (userMessage.length > 50 ? '...' : '');

    const platform = typeof rec.platform === 'string' && rec.platform.trim().length > 0
        ? rec.platform
        : 'ChatGPT';

    const folderPath = typeof rec.folderPath === 'string' && rec.folderPath.trim().length > 0 && rec.folderPath !== '/'
        ? rec.folderPath
        : 'Import';

    const aiResponse = typeof rec.aiResponse === 'string' ? rec.aiResponse : undefined;

    return rememberBookmarkStorageKey({
        kind: rec.kind === 'message' ? 'message' : undefined,
        url,
        urlWithoutProtocol,
        position,
        messageId,
        userMessage,
        aiResponse,
        timestamp,
        title,
        platform,
        folderPath,
    }, key);
}

export async function loadAllBookmarksForBackground(now: number): Promise<Bookmark[]> {
    const index = await bookmarksIndexStore.buildIndexIfMissing(now);
    if (index.length === 0) return [];

    const bookmarks: Bookmark[] = [];
    const chunkSize = 200;
    for (let i = 0; i < index.length; i += chunkSize) {
        const chunk = index.slice(i, i + chunkSize);
        const result = await localStoragePort.get(chunk);
        for (const key of chunk) {
            const raw = result[key];
            const normalized = normalizeStoredBookmark(key, raw, now);
            if (normalized) bookmarks.push(normalized);
        }
    }
    return bookmarks;
}

export async function loadAllFoldersForBackground(): Promise<{ folderPaths: string[]; folders: Folder[] }> {
    const folderPaths = await folderIndexStore.buildFolderPathsIfMissing();
    if (folderPaths.length === 0) return { folderPaths: [], folders: [] };

    const folders: Folder[] = [];
    const chunkSize = 200;
    for (let i = 0; i < folderPaths.length; i += chunkSize) {
        const chunkPaths = folderPaths.slice(i, i + chunkSize);
        const keys = chunkPaths.map((p) => `${LEGACY_STORAGE_KEYS.folderKeyPrefix}${p}`);
        const result = await localStoragePort.get(keys);
        for (const p of chunkPaths) {
            const raw = result[`${LEGACY_STORAGE_KEYS.folderKeyPrefix}${p}`];
            if (raw && typeof raw === 'object') {
                folders.push(raw as Folder);
            }
        }
    }
    return { folderPaths, folders };
}

function collectRequiredFolderPaths(bookmarks: Bookmark[]): string[] {
    const set = new Set<string>();
    for (const b of bookmarks) {
        const raw = (b.folderPath ?? '').trim();
        if (!raw || raw === '/') continue;
        const normalized = (() => {
            try {
                PathUtils.validatePath(raw);
                return PathUtils.normalize(raw);
            } catch {
                return null;
            }
        })();
        if (!normalized) continue;

        for (const a of PathUtils.getAncestors(normalized)) set.add(a);
        set.add(normalized);
    }
    return Array.from(set).sort((a, b) => PathUtils.getDepth(a) - PathUtils.getDepth(b));
}

export async function ensureFolderRecordsExistForBackground(params: {
    requiredPaths: string[];
    folderPaths: string[];
    folders: Folder[];
    now: number;
}): Promise<{ updatedFolderPaths: string[]; folderSetPatch: Record<string, Folder>; failedPaths: string[] }> {
    const existingFolderSet = new Set(params.folderPaths);
    const folderByPath = new Map(params.folders.map((f) => [f.path, f]));

    const folderSetPatch: Record<string, Folder> = {};
    const updatedFolderPaths = [...params.folderPaths];
    const failedPaths: string[] = [];

    for (const path of params.requiredPaths) {
        const normalized = (() => {
            try {
                PathUtils.validatePath(path);
                return PathUtils.normalize(path);
            } catch {
                return null;
            }
        })();
        if (!normalized) {
            failedPaths.push(path);
            continue;
        }

        if (!existingFolderSet.has(normalized)) {
            // Create folder record via service-level plan (validates parent and conflicts).
            try {
                const createPlan = planCreateFolder({
                    path: normalized,
                    existingFolders: Array.from(folderByPath.values()),
                    folderPaths: updatedFolderPaths,
                    now: params.now,
                });
                for (const [k, v] of Object.entries(createPlan.setPatch)) {
                    folderSetPatch[k] = v as Folder;
                    folderByPath.set((v as Folder).path, v as Folder);
                }
                updatedFolderPaths.splice(0, updatedFolderPaths.length, ...createPlan.updatedFolderPaths);
                existingFolderSet.add(normalized);
            } catch (e) {
                failedPaths.push(normalized);
            }
        } else if (!folderByPath.has(normalized)) {
            // Self-heal: index says it exists but record missing.
            const folder: Folder = {
                path: normalized,
                name: PathUtils.getFolderName(normalized),
                depth: PathUtils.getDepth(normalized),
                createdAt: params.now,
                updatedAt: params.now,
            };
            folderByPath.set(normalized, folder);
            folderSetPatch[`${LEGACY_STORAGE_KEYS.folderKeyPrefix}${normalized}`] = folder;
        }
    }

    return { updatedFolderPaths, folderSetPatch, failedPaths };
}

async function applyFolderRelocateWithJournal(params: {
    oldPath: string;
    newPath: string;
    now: number;
    opId?: string;
}): Promise<void> {
    await backgroundStorageQueue.enqueue(async () => {
        const lastSelected = await readLastSelectedFolderPath();
        const { folderPaths, folders } = await loadAllFoldersForBackground();
        const bookmarks = await loadAllBookmarksForBackground(params.now);

        const relocatePlan = planFolderRelocate({
            oldPath: params.oldPath,
            newPath: params.newPath,
            folders,
            folderPaths,
            bookmarks,
            now: params.now,
            opId: params.opId,
        });

        await journalStore.setJournal(relocatePlan.journal);

        const setPatch: Record<string, unknown> = {
            ...relocatePlan.folderSetPatch,
            ...relocatePlan.bookmarkSetPatch,
            [LEGACY_STORAGE_KEYS.folderPathsIndex]: relocatePlan.updatedFolderPaths,
        };

        if (lastSelected) {
            const updated = PathUtils.updatePathPrefix(params.oldPath, params.newPath, lastSelected);
            if (updated !== lastSelected) {
                setPatch[LEGACY_STORAGE_KEYS.lastSelectedFolderPath] = updated;
            }
        }
        await localStoragePort.set(setPatch);

        if (relocatePlan.folderRemoveKeys.length > 0) {
            await localStoragePort.remove(relocatePlan.folderRemoveKeys);
        }

        await journalStore.clearJournal();
    });
}

export async function recoverJournalIfAny(now: number): Promise<void> {
    const record = await journalStore.getJournal();
    if (!record) return;

    if (record.type === 'folder_relocate') {
        logger.warn('[AI-MarkDone][Bookmarks][Journal] Recovering unfinished folder relocate:', record);
        try {
            await applyFolderRelocateWithJournal({
                oldPath: record.oldPath,
                newPath: record.newPath,
                now,
                opId: record.opId,
            });
        } finally {
            // If relocation throws, journal remains so we can retry on next startup.
        }
    }
}

export async function handleBookmarksRequest(request: ExtRequest): Promise<HandlerResult | null> {
    const now = Date.now();

    if (!request.type.startsWith('bookmarks:')) return null;

    const quotaBytes = getQuotaBytesFallback();

    switch (request.type) {
        case 'bookmarks:list': {
            const bookmarks = await loadAllBookmarksForBackground(now);
            const payload = request.payload ?? {};
            const result = listBookmarks({
                bookmarks,
                query: payload.query,
                platform: payload.platform,
                folderPath: payload.folderPath,
                recursive: payload.recursive,
                sortMode: payload.sortMode,
                kind: (payload as any).kind,
            });
            return { response: ok(request.id, request.type, result) };
        }
        case 'bookmarks:positions': {
            const urlWithoutProtocol = normalizeUrlWithoutProtocol(request.payload.url);
            const index = await bookmarksIndexStore.buildIndexIfMissing(now);
            const positions: number[] = [];
            for (const key of index) {
                const pos = parsePositionFromKey(key, urlWithoutProtocol);
                if (pos !== null) positions.push(pos);
            }
            positions.sort((a, b) => a - b);
            return { response: ok(request.id, request.type, { positions }) };
        }
        case 'bookmarks:export': {
            const preserve = request.payload?.preserveStructure !== false;
            if (preserve) {
                try {
                    const payload = await backgroundStorageQueue.enqueue(async () => {
                        const { captureLibraryExport } = await import('../backgroundFeatures');
                        return captureLibraryExport(now, libraryReaders);
                    });
                    return { response: ok(request.id, request.type, { payload }) };
                } catch {
                    return { response: err(request.id, request.type, 'SNAPSHOT_CORRUPTED', 'Could not export the complete Library') };
                }
            }
            const bookmarks = await loadAllBookmarksForBackground(now);
            return { response: ok(request.id, request.type, exportBookmarks({ bookmarks, preserveStructure: false })) };
        }
        case 'bookmarks:exportSelected': {
            return backgroundStorageQueue.enqueue(async () => {
                const allBookmarks = await loadAllBookmarksForBackground(now);
                const keys = await resolveBatchKeys(request.payload, allBookmarks);
                if (!keys) return selectionChanged(request);
                const byKey = new Map(allBookmarks.map(record => [buildBookmarkStorageKeyForBookmark(record), record]));
                const bookmarks = keys.map(key => byKey.get(key)).filter((record): record is Bookmark => !!record);
                const result = exportBookmarks({ bookmarks, preserveStructure: request.payload.preserveStructure !== false });
                return { response: ok(request.id, request.type, result) };
            });
        }
        case 'bookmarks:save': {
            return backgroundStorageQueue.enqueue(async () => {
                const { expectedSelectionHash } = request.payload;
                if (getChatGPTConversationId(request.payload.url) && !request.payload.messageId?.trim() && !expectedSelectionHash) {
                    return { response: err(request.id, request.type, 'INVALID_REQUEST', 'A stable message ID is required') };
                }
                const index = await bookmarksIndexStore.buildIndexIfMissing(now);
                const existing = await loadAllBookmarksForBackground(now);
                const updateKey = expectedSelectionHash !== undefined
                    ? (await resolveBatchKeys({ items: [request.payload], expectedSelectionHash }, existing))?.[0]
                    : request.payload.options?.updateExisting ? normalizeBookmarkRef(request.payload, existing)?.key : null;
                if ((expectedSelectionHash !== undefined || request.payload.options?.updateExisting) && !updateKey) {
                    return { response: err(request.id, request.type, 'CONFLICT', 'Bookmark record could not be identified') };
                }
                const identityKey = request.payload.messageId
                    ? buildBookmarkMessageStorageKey(request.payload.url, request.payload.messageId)
                    : null;
                if (!updateKey && identityKey && existing.some((bookmark) => bookmark.kind !== 'page'
                    && bookmark.messageId
                    && buildBookmarkMessageStorageKey(bookmark.url, bookmark.messageId) === identityKey)) {
                    return { response: ok(request.id, request.type, { warnings: [] }) };
                }
                const usedBytes = await localStoragePort.getBytesInUse(null);
                const saveContextOnly = Boolean(request.payload.options?.saveContextOnly);
                const plan = planSaveBookmark({
                    input: request.payload,
                    existingIndex: index,
                    now,
                    usedBytes,
                    quotaBytes,
                    saveContextOnly,
                });
                if (!plan.quota.canProceed) {
                    return { response: err(request.id, request.type, 'QUOTA_EXCEEDED', plan.quota.message || 'Storage quota exceeded') };
                }

                const patch: Record<string, unknown> = updateKey
                    ? { [updateKey]: Object.values(plan.setPatch)[0], [STORAGE_KEYS.bookmarksIndexV1]: index }
                    : { ...plan.setPatch, [STORAGE_KEYS.bookmarksIndexV1]: plan.updatedIndex };
                await localStoragePort.set(patch);
                return { response: ok(request.id, request.type, { warnings: plan.warnings }) };
            });
        }
        case 'bookmarks:remove': {
            return backgroundStorageQueue.enqueue(async () => {
                const index = await bookmarksIndexStore.buildIndexIfMissing(now);
                const bookmarks = await loadAllBookmarksForBackground(now);
                const ref = normalizeBookmarkRef(request.payload, bookmarks, Boolean(request.payload.messageId));
                if (!ref && request.payload.messageId) {
                    const conversationId = getChatGPTConversationId(request.payload.url);
                    const ambiguous = bookmarks.filter((bookmark) => bookmark.kind !== 'page'
                        && bookmark.messageId === request.payload.messageId
                        && getChatGPTConversationId(bookmark.url) === conversationId).length > 1;
                    if (ambiguous) return { response: err(request.id, request.type, 'CONFLICT', 'Multiple bookmarks match this message; manage them in the Library') };
                }
                if (!ref) return { response: ok(request.id, request.type, { removed: 0 }) };
                await localStoragePort.remove([ref.key]);
                await bookmarksIndexStore.setIndex(index.filter((key) => key !== ref.key));
                return { response: ok(request.id, request.type, { removed: 1 }) };
            });
        }
        case 'bookmarks:page:status': {
            const key = buildPageBookmarkStorageKey(request.payload.url);
            const index = await bookmarksIndexStore.buildIndexIfMissing(now);
            return { response: ok(request.id, request.type, { saved: index.includes(key) }) };
        }
        case 'bookmarks:page:save': {
            return backgroundStorageQueue.enqueue(async () => {
                const index = await bookmarksIndexStore.buildIndexIfMissing(now);
                const { url, expectedSelectionHash } = request.payload;
                if (expectedSelectionHash !== undefined) {
                    const key = buildPageBookmarkStorageKey(url);
                    const record = normalizeStoredBookmark(key, (await localStoragePort.get(key))[key], now);
                    if (!record || !index.includes(key) || await hashBookmarkSelection([record]) !== expectedSelectionHash) {
                        return selectionChanged(request);
                    }
                }
                const usedBytes = await localStoragePort.getBytesInUse(null);
                const plan = planSavePageBookmark({
                    input: request.payload,
                    existingIndex: index,
                    now,
                    usedBytes,
                    quotaBytes,
                });
                if (!plan.quota.canProceed) {
                    return { response: err(request.id, request.type, 'QUOTA_EXCEEDED', plan.quota.message || 'Storage quota exceeded') };
                }
                await localStoragePort.set({
                    ...plan.setPatch,
                    [STORAGE_KEYS.bookmarksIndexV1]: plan.updatedIndex,
                });
                return { response: ok(request.id, request.type, { warnings: plan.warnings }) };
            });
        }
        case 'bookmarks:page:remove': {
            return backgroundStorageQueue.enqueue(async () => {
                const index = await bookmarksIndexStore.buildIndexIfMissing(now);
                const plan = planRemovePageBookmark({ url: request.payload.url, existingIndex: index });
                await localStoragePort.remove(plan.removeKeys);
                await bookmarksIndexStore.setIndex(plan.updatedIndex);
                return { response: ok(request.id, request.type, { removed: plan.removeKeys.length }) };
            });
        }
        case 'bookmarks:bulkRemove': {
            return backgroundStorageQueue.enqueue(async () => {
                const bookmarks = await loadAllBookmarksForBackground(now);
                const requestedFolderPaths = Array.isArray(request.payload.folderPaths)
                    ? Array.from(new Set(
                        request.payload.folderPaths
                            .filter((path): path is string => typeof path === 'string' && path.trim().length > 0)
                            .map((path) => {
                                try {
                                    return PathUtils.normalize(path);
                                } catch {
                                    return null;
                                }
                            })
                            .filter((path): path is string => Boolean(path)),
                    ))
                    : [];
                const matchesRequestedFolder = requestedFolderPaths.length ? PathUtils.createScopeMatcher(requestedFolderPaths) : undefined;
                const folderPaths = matchesRequestedFolder ? (await loadAllFoldersForBackground()).folderPaths : [];
                const affectedFolderPaths = matchesRequestedFolder ? folderPaths.filter(matchesRequestedFolder) : [];
                const toRemove = await resolveBatchKeys(request.payload, bookmarks, affectedFolderPaths, matchesRequestedFolder);
                if (!toRemove) return selectionChanged(request);
                if (toRemove.length === 0 && requestedFolderPaths.length === 0) {
                    return { response: ok(request.id, request.type, { removed: 0 }) };
                }

                const index = await bookmarksIndexStore.buildIndexIfMissing(now);
                const removeSet = new Set(toRemove);
                let nextFolderPaths: string[] | null = null;

                if (matchesRequestedFolder) {
                    const lastSelected = await readLastSelectedFolderPath();
                    const affectedFolderPathSet = new Set(affectedFolderPaths);

                    for (const bookmark of bookmarks) {
                        if (matchesRequestedFolder(bookmark.folderPath)) {
                            removeSet.add(buildBookmarkStorageKeyForBookmark(bookmark));
                        }
                    }

                    for (const path of affectedFolderPaths) {
                        removeSet.add(`${LEGACY_STORAGE_KEYS.folderKeyPrefix}${path}`);
                    }

                    const remainingFolderPaths = folderPaths.filter((path) => !affectedFolderPathSet.has(path));
                    const remainingFolderPathSet = new Set(remainingFolderPaths);
                    nextFolderPaths = remainingFolderPaths;

                    if (lastSelected && matchesRequestedFolder(lastSelected)) {
                        const nextSelected = PathUtils.getPathChain(lastSelected)
                            .slice(0, -1)
                            .reverse()
                            .find((candidate) => remainingFolderPathSet.has(candidate)) ?? null;
                        if (nextSelected) {
                            await localStoragePort.set({ [LEGACY_STORAGE_KEYS.lastSelectedFolderPath]: nextSelected });
                        } else {
                            removeSet.add(LEGACY_STORAGE_KEYS.lastSelectedFolderPath);
                        }
                    }
                }

                const removeKeys = Array.from(removeSet);
                const updatedIndex = index.filter((k) => !removeSet.has(k));

                await localStoragePort.remove(removeKeys);
                await bookmarksIndexStore.setIndex(updatedIndex);
                if (nextFolderPaths) {
                    await folderIndexStore.setFolderPaths(nextFolderPaths);
                }

                return { response: ok(request.id, request.type, { removed: removeKeys.length }) };
            });
        }
        case 'bookmarks:bulkMove': {
            return backgroundStorageQueue.enqueue(async () => {
                const bookmarks = await loadAllBookmarksForBackground(now);
                const keys = await resolveBatchKeys(request.payload, bookmarks);
                if (!keys) return selectionChanged(request);
                if (keys.length === 0) return { response: ok(request.id, request.type, { moved: 0, missing: 0 }) };

                const targetFolderPath = String(request.payload.targetFolderPath ?? '').trim();
                const normalizedTarget = targetFolderPath && targetFolderPath !== '/'
                    ? PathUtils.normalize(targetFolderPath)
                    : DEFAULT_FOLDER_PATH;
                if (normalizedTarget !== DEFAULT_FOLDER_PATH) PathUtils.validatePath(normalizedTarget);

                const { folderPaths, folders } = await loadAllFoldersForBackground();
                const ensure = await ensureFolderRecordsExistForBackground({
                    requiredPaths: [normalizedTarget],
                    folderPaths,
                    folders,
                    now,
                });
                if (ensure.failedPaths.length > 0) {
                    return { response: err(request.id, request.type, 'INVALID_PATH', 'Target folder path is invalid or cannot be created') };
                }
                if (Object.keys(ensure.folderSetPatch).length > 0 || ensure.updatedFolderPaths !== folderPaths) {
                    await localStoragePort.set({
                        ...ensure.folderSetPatch,
                        [LEGACY_STORAGE_KEYS.folderPathsIndex]: ensure.updatedFolderPaths,
                    });
                }

                const existing = await localStoragePort.get(keys);
                const patch: Record<string, unknown> = {};
                let moved = 0;
                let missing = 0;

                for (const key of keys) {
                    const normalized = normalizeStoredBookmark(key, existing[key], now);
                    if (!normalized) {
                        missing += 1;
                        continue;
                    }
                    patch[key] = { ...normalized, folderPath: normalizedTarget };
                    moved += 1;
                }

                if (Object.keys(patch).length > 0) {
                    await localStoragePort.set(patch);
                }

                return { response: ok(request.id, request.type, { moved, missing }) };
            });
        }
        case 'bookmarks:repair': {
            return backgroundStorageQueue.enqueue(async () => {
                const existingIndex = await bookmarksIndexStore.loadIndex();
                const raw = await localStoragePort.get(null);
                const repairPlan = planRepair({ rawStorage: raw, existingIndex, now });

                await quarantineStore.writeEntries(repairPlan.quarantine, now);
                if (Object.keys(repairPlan.setPatch).length > 0) {
                    await localStoragePort.set(repairPlan.setPatch as any);
                }
                if (repairPlan.removeKeys.length > 0) {
                    await localStoragePort.remove(repairPlan.removeKeys);
                }
                if (repairPlan.updatedIndex) {
                    await bookmarksIndexStore.setIndex(repairPlan.updatedIndex);
                }

                return { response: ok(request.id, request.type, { stats: repairPlan.stats }) };
            });
        }
        case 'bookmarks:import': {
            return backgroundStorageQueue.enqueue(async () => {
                let source: unknown;
                try { source = JSON.parse(request.payload.jsonText); } catch { /* Legacy parser reports invalid JSON. */ }
                const candidate = source && typeof source === 'object' && !Array.isArray(source) ? source as Record<string, unknown> : null;
                const libraryFile = candidate && (candidate.version === '4.0' || 'highlights' in candidate || 'annotations' in candidate || 'markCatalog' in candidate);
                if (libraryFile) {
                    const { isLibraryBackupPayload, applyLibraryExport } = await import('../backgroundFeatures');
                    if (!isLibraryBackupPayload(candidate)) {
                        return { response: err(request.id, request.type, 'SNAPSHOT_CORRUPTED', 'Library export is invalid') };
                    }
                    try {
                        const result = await applyLibraryExport({
                            remote: candidate, readers: libraryReaders, now, strategy: 'safeMerge',
                            saveContextOnly: Boolean(request.payload.options?.saveContextOnly), quotaBytes,
                        });
                        return { response: ok(request.id, request.type, result) };
                    } catch (error) {
                        const code = error instanceof Error && /quota|exceed|maximum/i.test(error.message) ? 'QUOTA_EXCEEDED'
                            : error instanceof Error && error.message === 'SNAPSHOT_CORRUPTED' ? 'SNAPSHOT_CORRUPTED' : 'INTERNAL_ERROR';
                        return { response: err(request.id, request.type, code, 'Could not import the complete Library') };
                    }
                }
                const existingIndex = await bookmarksIndexStore.buildIndexIfMissing(now);
                const existing = await loadAllBookmarksForBackground(now);
                const usedBytes = await localStoragePort.getBytesInUse(null);
                const saveContextOnly = Boolean(request.payload.options?.saveContextOnly);

                const plan = planImportBookmarks({
                    jsonText: request.payload.jsonText,
                    existing,
                    existingIndex,
                    occupiedKeys: Object.keys(await localStoragePort.get(null))
                        .filter(key => key.startsWith(LEGACY_STORAGE_KEYS.bookmarkKeyPrefix)),
                    now,
                    usedBytes,
                    quotaBytes,
                    saveContextOnly,
                });
                if (!plan.quota.canImport) {
                    return { response: err(request.id, request.type, 'QUOTA_EXCEEDED', plan.quota.message || 'Not enough storage space') };
                }

                const { folderPaths, folders } = await loadAllFoldersForBackground();
                const ensure = await ensureFolderRecordsExistForBackground({
                    requiredPaths: plan.foldersToEnsure,
                    folderPaths,
                    folders,
                    now,
                });

                // If some folders fail to create, force affected bookmarks into Import to avoid hidden entries.
                let bookmarksToUpsert = plan.bookmarksToUpsert;
                if (ensure.failedPaths.length > 0) {
                    const matchesFailedFolder = PathUtils.createScopeMatcher(ensure.failedPaths);
                    bookmarksToUpsert = bookmarksToUpsert.map((b) => {
                        const affected = matchesFailedFolder(b.folderPath);
                        return affected
                            ? rememberBookmarkStorageKey({ ...b, folderPath: DEFAULT_FOLDER_PATH }, buildBookmarkStorageKeyForBookmark(b))
                            : b;
                    });
                }

                const bookmarkPatch: Record<string, unknown> = {};
                for (const b of bookmarksToUpsert) {
                    const key = buildBookmarkStorageKeyForBookmark(b);
                    bookmarkPatch[key] = b;
                }

                const patch: Record<string, unknown> = {
                    ...ensure.folderSetPatch,
                    [LEGACY_STORAGE_KEYS.folderPathsIndex]: ensure.updatedFolderPaths,
                    ...bookmarkPatch,
                    [STORAGE_KEYS.bookmarksIndexV1]: Array.from(new Set([
                        ...existingIndex, ...bookmarksToUpsert.map(buildBookmarkStorageKeyForBookmark),
                    ])),
                };
                await localStoragePort.set(patch);

                return {
                    response: ok(request.id, request.type, {
                        imported: bookmarksToUpsert.length,
                        skippedDuplicates: plan.skippedDuplicates,
                        conflicts: plan.storageConflicts,
                        renamed: plan.renamedTitles.length,
                        warnings: plan.warnings,
                        folderCreateFailures: ensure.failedPaths.length,
                    }),
                };
            });
        }
        case 'bookmarks:folders:list': {
            const [{ folderPaths, folders }, bookmarks] = await Promise.all([
                loadAllFoldersForBackground(),
                loadAllBookmarksForBackground(now),
            ]);

            const requiredPaths = Array.from(new Set([
                ...folderPaths,
                ...collectRequiredFolderPaths(bookmarks),
            ])).sort((a, b) => PathUtils.getDepth(a) - PathUtils.getDepth(b));

            if (requiredPaths.length === 0) {
                return { response: ok(request.id, request.type, { folderPaths, folders }) };
            }

            const ensure = await ensureFolderRecordsExistForBackground({
                requiredPaths,
                folderPaths,
                folders,
                now,
            });

            if (Object.keys(ensure.folderSetPatch).length > 0 || ensure.updatedFolderPaths.length !== folderPaths.length) {
                await localStoragePort.set({
                    ...ensure.folderSetPatch,
                    [LEGACY_STORAGE_KEYS.folderPathsIndex]: ensure.updatedFolderPaths,
                });
                await folderIndexStore.setFolderPaths(ensure.updatedFolderPaths);
            }

            const folderByPath = new Map<string, Folder>();
            for (const f of folders) folderByPath.set(f.path, f);
            for (const v of Object.values(ensure.folderSetPatch)) folderByPath.set(v.path, v);

            const nextFolders = ensure.updatedFolderPaths
                .map((p) => folderByPath.get(p))
                .filter(Boolean) as Folder[];

            return { response: ok(request.id, request.type, { folderPaths: ensure.updatedFolderPaths, folders: nextFolders }) };
        }
        case 'bookmarks:folders:create': {
            return backgroundStorageQueue.enqueue(async () => {
                try {
                    const { folderPaths, folders } = await loadAllFoldersForBackground();
                    const plan = planCreateFolder({ path: request.payload.path, existingFolders: folders, folderPaths, now });
                    await localStoragePort.set({
                        ...plan.setPatch,
                        [LEGACY_STORAGE_KEYS.folderPathsIndex]: plan.updatedFolderPaths,
                    });
                    return { response: ok(request.id, request.type, { created: request.payload.path }) };
                } catch (e) {
                    const mapped = toProtocolErrorCode(e);
                    return { response: err(request.id, request.type, mapped.code, mapped.message) };
                }
            });
        }
        case 'bookmarks:folders:delete': {
            return backgroundStorageQueue.enqueue(async () => {
                try {
                    const lastSelected = await readLastSelectedFolderPath();
                    const { folderPaths } = await loadAllFoldersForBackground();
                    const bookmarks = await loadAllBookmarksForBackground(now);
                    const plan = planDeleteFolder({ path: request.payload.path, folderPaths, bookmarks });
                    const removeKeys = [...plan.removeKeys];

                    if (lastSelected) {
                        const deletedPath = PathUtils.normalize(request.payload.path);
                        if (lastSelected === deletedPath || PathUtils.isDescendantOf(lastSelected, deletedPath)) {
                            const parent = PathUtils.getParentPath(deletedPath);
                            if (parent) {
                                await localStoragePort.set({ [LEGACY_STORAGE_KEYS.lastSelectedFolderPath]: parent });
                            } else {
                                removeKeys.push(LEGACY_STORAGE_KEYS.lastSelectedFolderPath);
                            }
                        }
                    }

                    await localStoragePort.remove(removeKeys);
                    await folderIndexStore.setFolderPaths(plan.updatedFolderPaths);
                    return { response: ok(request.id, request.type, { deleted: request.payload.path }) };
                } catch (e) {
                    const mapped = toProtocolErrorCode(e);
                    return { response: err(request.id, request.type, mapped.code, mapped.message) };
                }
            });
        }
        case 'bookmarks:folders:rename': {
            const newName = String(request.payload.newName ?? '').trim();
            if (!PathUtils.isValidFolderName(newName)) {
                return { response: err(request.id, request.type, 'INVALID_PATH', 'Invalid folder name') };
            }
            try {
                const oldPath = PathUtils.normalize(request.payload.oldPath);
                const parentPath = PathUtils.getParentPath(oldPath);
                const newPath = parentPath ? `${parentPath}${PathUtils.SEPARATOR}${newName}` : newName;
                if (oldPath !== newPath && PathUtils.isDescendantOf(newPath, oldPath)) {
                    return { response: err(request.id, request.type, 'INVALID_PATH', 'Cannot move folder into its own descendant') };
                }
                await applyFolderRelocateWithJournal({ oldPath, newPath, now });
                return { response: ok(request.id, request.type, { oldPath, newPath }) };
            } catch (e) {
                const mapped = toProtocolErrorCode(e);
                return { response: err(request.id, request.type, mapped.code, mapped.message) };
            }
        }
        case 'bookmarks:folders:move': {
            try {
                const sourcePath = PathUtils.normalize(request.payload.sourcePath);
                const folderName = PathUtils.getFolderName(sourcePath);
                const targetParent = request.payload.targetParentPath ? PathUtils.normalize(request.payload.targetParentPath) : '';
                const newPath = targetParent ? `${targetParent}${PathUtils.SEPARATOR}${folderName}` : folderName;
                if (sourcePath !== newPath && PathUtils.isDescendantOf(newPath, sourcePath)) {
                    return { response: err(request.id, request.type, 'INVALID_PATH', 'Cannot move folder into its own descendant') };
                }
                await applyFolderRelocateWithJournal({ oldPath: sourcePath, newPath, now });
                return { response: ok(request.id, request.type, { oldPath: sourcePath, newPath }) };
            } catch (e) {
                const mapped = toProtocolErrorCode(e);
                return { response: err(request.id, request.type, mapped.code, mapped.message) };
            }
        }
        case 'bookmarks:storageUsage': {
            const usedBytes = await localStoragePort.getBytesInUse(null);
            const quota = checkQuota({ usedBytes, quotaBytes });
            return {
                response: ok(request.id, request.type, {
                    usedBytes,
                    quotaBytes,
                    usedPercentage: quota.usedPercentage,
                    warningLevel: quota.warningLevel,
                }),
            };
        }
        case 'bookmarks:uiState:get': {
            if (request.payload.key !== 'lastSelectedFolderPath') {
                return { response: err(request.id, request.type, 'INVALID_REQUEST', 'Unknown uiState key') };
            }
            return backgroundStorageQueue.enqueue(async () => {
                const value = await readLastSelectedFolderPath();
                return { response: ok(request.id, request.type, { value }) };
            });
        }
        case 'bookmarks:uiState:set': {
            if (request.payload.key !== 'lastSelectedFolderPath') {
                return { response: err(request.id, request.type, 'INVALID_REQUEST', 'Unknown uiState key') };
            }

            const value = request.payload.value;
            if (value !== null && typeof value !== 'string') {
                return { response: err(request.id, request.type, 'INVALID_REQUEST', 'Invalid uiState value') };
            }

            return backgroundStorageQueue.enqueue(async () => {
                if (value === null) {
                    await localStoragePort.remove([LEGACY_STORAGE_KEYS.lastSelectedFolderPath]);
                    return { response: ok(request.id, request.type, { value: null }) };
                }

                try {
                    PathUtils.validatePath(value);
                    const normalized = PathUtils.normalize(value);
                    await localStoragePort.set({ [LEGACY_STORAGE_KEYS.lastSelectedFolderPath]: normalized });
                    return { response: ok(request.id, request.type, { value: normalized }) };
                } catch (e) {
                    const mapped = toProtocolErrorCode(e);
                    return { response: err(request.id, request.type, mapped.code, mapped.message) };
                }
            });
        }
        case 'bookmarks:changelogNotice:get': {
            return backgroundStorageQueue.enqueue(async () => {
                const notice = await readChangelogNoticeState();
                return { response: ok(request.id, request.type, notice) };
            });
        }
        case 'bookmarks:changelogNotice:ack': {
            const version = String(request.payload?.version ?? '').trim();
            if (!version) {
                return { response: err(request.id, request.type, 'INVALID_REQUEST', 'Invalid changelog notice version') };
            }
            return backgroundStorageQueue.enqueue(async () => {
                const notice = await readChangelogNoticeState();
                const next: ChangelogNoticeState = {
                    pendingVersion: notice.pendingVersion === version ? null : notice.pendingVersion,
                    lastShownVersion: version,
                    reason: notice.pendingVersion === version ? null : notice.reason,
                    previousVersion: notice.pendingVersion === version ? notice.previousVersion ?? null : notice.previousVersion,
                };
                const saved = await writeChangelogNoticeState(next);
                return { response: ok(request.id, request.type, saved) };
            });
        }
        default:
            return { response: err(request.id, request.type, 'UNKNOWN_TYPE', 'Unknown bookmarks request') };
    }
}
