import type { Theme } from '../../../core/types/theme';
import type { Bookmark, BookmarksKindFilter, Folder, BookmarksSortMode } from '../../../core/bookmarks/types';
import type { StorageUsageResponse } from '../../../drivers/shared/clients/bookmarksClient';
import {
    createProtocolClientFailure,
    type RuntimeClientFailure,
    type RuntimeClientResult,
} from '../../../drivers/shared/clients/clientResult';
import type { SiteAdapter } from '../../../drivers/content/adapters/base';
import { createConversationDocumentKeyV1, type ConversationContentSourceV1 } from '../../../contracts/conversationContent';
import type { ConversationNavigationPortV1 } from '../../../contracts/conversationNavigation';
import type { DiscoveryDiagnosticsSnapshotV1 } from '../../../contracts/conversationDiscoveryDiagnostics';
import { hashBookmarkSelection } from '../../../core/bookmarks/selection';
import { PathUtils } from '../../../core/bookmarks/path';
import { bookmarksClient } from '../../../drivers/shared/clients/bookmarksClient';
import type { BookmarksBulkItem } from '../../../contracts/protocol';
import type { Result } from '../../../drivers/shared/clients/bookmarksClient';
import { computeBookmarksPanelViewModel, type BookmarksPanelState, type BookmarksPanelViewModel } from '../../../services/bookmarks/panelModel';
import { formatCanonicalMarkdownForCopy } from '../../../services/copy/canonicalMarkdownCopy';
import { copyTextToClipboard } from '../../../drivers/content/clipboard/clipboard';
import {
    getBookmarkUrlCandidates,
    isSameChatGPTConversationUrl,
    isSamePageUrl,
    scrollToBookmarkTargetWithRetry,
    setPendingNavigation,
} from '../../../drivers/content/bookmarks/navigation';
import { buildChatGPTMessageUrl } from '../../../contracts/chatgptMessageUrl';
import { showConversationNavigationFailure } from '../components/conversationNavigationFeedback';
import { getChatGPTConversationId } from '../../../contracts/chatgptConversationId';
import {
    resolveConversationBookmarkPositions,
    type CanonicalBookmarkTurnRef,
} from '../../../services/bookmarks/conversationBookmarkResolver';
import { t } from '../components/i18n';
import { logger } from '../../../core/logger';
import {
    bookmarkKey,
    expandPathChain,
    folderKey,
    formatBookmarkTimestamp,
    getBookmarkIdentityKey,
} from './bookmarksPanelControllerHelpers';
import {
    buildFolderCheckboxStateIndex,
    getDescendantKeysForFolder,
    getSelectedBookmarkItems,
    getSelectedFolderPaths,
    type FolderCheckboxState,
} from './bookmarksPanelControllerSelection';
import {
    areAppearanceSnapshotsEqual,
    createAppearanceSnapshot,
    type AppearanceSnapshot,
} from '../../../style/appearance';

export type BookmarkIdentityKey = string;

type BatchSelection = {
    keys: Set<string>;
    records: Bookmark[];
    folderPaths: string[];
};

declare global {
    interface Window {
        __AIMD_BOOKMARKS_PERF__?: boolean;
    }
}

function shouldLogBookmarksPerf(): boolean {
    try {
        if (typeof window !== 'undefined' && window.__AIMD_BOOKMARKS_PERF__) return true;
        if (typeof localStorage !== 'undefined') {
            return localStorage.getItem('aimd:bookmarks-perf') === '1';
        }
    } catch {
        // ignore
    }
    return false;
}

function logBookmarksPerf(stage: string, payload: Record<string, unknown>): void {
    if (!shouldLogBookmarksPerf()) return;
    logger.debug(`[AI-MarkDone][BookmarksPanelController][Perf] ${stage}`, payload);
}

export type BookmarksPanelSnapshot = {
    vm: BookmarksPanelViewModel;
    folders: Folder[];
    folderPaths: string[];
    selectedKeys: Set<string>;
    previewId: BookmarkIdentityKey | null;
    status: string;
    dataState: BookmarksDataState;
    storageUsage: StorageUsageResponse | null;
};

export type BookmarksDataState =
    | { kind: 'idle' }
    | { kind: 'loading' }
    | { kind: 'ready' }
    | { kind: 'error'; failure: RuntimeClientFailure };

function getFailure(result: RuntimeClientResult<unknown>): RuntimeClientFailure | null {
    if (result.ok) return null;
    return result.failure;
}

function selectRefreshFailure(
    results: Array<RuntimeClientResult<unknown>>,
): RuntimeClientFailure | null {
    const failures = results.map(getFailure).filter((failure): failure is RuntimeClientFailure => Boolean(failure));
    return failures.find((failure) => failure.kind === 'transport') ?? failures[0] ?? null;
}

export class BookmarksPanelController {
    private adapter: SiteAdapter;
    private appearance: AppearanceSnapshot = createAppearanceSnapshot('light');

    private bookmarks: Bookmark[] = [];
    private folders: Folder[] = [];
    private folderPaths: string[] = [];

    private positionsForCurrentUrl = new Set<number>();
    private positionsUrl: string | null = null;
    private positionsLookupSeq = 0;
    private conversationBookmarksForResolution: Bookmark[] | null = null;
    private conversationBookmarksLoadPromise: Promise<Result<void>> | null = null;
    private pageBookmarkUrl: string | null = null;
    private pageBookmarkSaved = false;
    private pageBookmarkLookupSeq = 0;

    private state: BookmarksPanelState = {
        query: '',
        kind: 'all',
        sortMode: 'time-desc',
        selectedFolderPath: null,
        recursive: true,
        expandedPaths: new Set<string>(),
        selectedKeys: new Set<string>(),
    };

    private previewId: BookmarkIdentityKey | null = null;
    private status: string = '';
    private dataState: BookmarksDataState = { kind: 'idle' };
    private storageUsage: StorageUsageResponse | null = null;
    private refreshSeq: number = 0;
    private folderCheckboxStateByPath: Map<string, FolderCheckboxState> | null = null;

    private listeners = new Set<(snapshot: BookmarksPanelSnapshot) => void>();

    constructor(adapter: SiteAdapter, options: Readonly<{
        conversationContentSource?: ConversationContentSourceV1 | null;
        navigation?: ConversationNavigationPortV1 | null;
        readDiscoveryDiagnostics?: () => DiscoveryDiagnosticsSnapshotV1 | null;
    }> = {}) {
        this.adapter = adapter;
        this.conversationContentSource = options.conversationContentSource ?? null;
        this.navigation = options.navigation ?? null;
        this.readDiscoveryDiagnostics = options.readDiscoveryDiagnostics ?? null;
    }

    private readonly conversationContentSource: ConversationContentSourceV1 | null;
    private readonly navigation: ConversationNavigationPortV1 | null;
    private readonly readDiscoveryDiagnostics: (() => DiscoveryDiagnosticsSnapshotV1 | null) | null;

    getDiscoveryDiagnostics(): DiscoveryDiagnosticsSnapshotV1 | null {
        return this.readDiscoveryDiagnostics?.() ?? null;
    }

    private ensureConversationBookmarksForResolution(): Promise<Result<void>> {
        if (this.adapter.getPlatformId?.() !== 'chatgpt' || !this.conversationContentSource) {
            return Promise.resolve({ ok: true, data: undefined });
        }
        if (this.conversationBookmarksForResolution !== null) {
            return Promise.resolve({ ok: true, data: undefined });
        }
        if (this.conversationBookmarksLoadPromise) return this.conversationBookmarksLoadPromise;

        const load = bookmarksClient.list({ kind: 'message', platform: 'ChatGPT' })
            .then((result): Result<void> => {
                if (!result.ok) return result;
                this.conversationBookmarksForResolution = result.data.bookmarks;
                return { ok: true, data: undefined };
            })
            .finally(() => {
                this.conversationBookmarksLoadPromise = null;
            });
        this.conversationBookmarksLoadPromise = load;
        return load;
    }

    /** ChatGPT query flags (for example mweb_fallback) are transport hints, not bookmark identity. */
    private normalizeBookmarkUrl(url: string): string {
        return this.adapter.getPlatformId?.() === 'chatgpt'
            ? getBookmarkUrlCandidates(url)[0] ?? url
            : url;
    }

    private bookmarkUrlCandidates(url: string): string[] {
        return this.adapter.getPlatformId?.() === 'chatgpt'
            ? getBookmarkUrlCandidates(url)
            : [url];
    }

    getAdapter(): SiteAdapter {
        return this.adapter;
    }

    getTheme(): Theme {
        return this.appearance.theme;
    }

    getAppearance(): AppearanceSnapshot {
        return this.appearance;
    }

    setAppearance(snapshot: AppearanceSnapshot): void {
        if (areAppearanceSnapshotsEqual(this.appearance, snapshot)) return;
        this.appearance = snapshot;
        this.emit();
    }

    subscribe(listener: (snapshot: BookmarksPanelSnapshot) => void): () => void {
        this.listeners.add(listener);
        listener(this.getSnapshot());
        return () => this.listeners.delete(listener);
    }

    getSnapshot(): BookmarksPanelSnapshot {
        const startedAt = performance.now();
        const vm = computeBookmarksPanelViewModel({
            folders: this.folders,
            bookmarks: this.bookmarks,
            state: this.state,
        });
        logBookmarksPerf('controller:getSnapshot', {
            durationMs: Number((performance.now() - startedAt).toFixed(2)),
            bookmarks: this.bookmarks.length,
            folders: this.folders.length,
            visibleBookmarks: vm.bookmarks.length,
            folderTreeRoots: vm.folderTree.length,
            selectedKeys: this.state.selectedKeys.size,
            queryLength: this.state.query.length,
            sortMode: this.state.sortMode,
        });
        return {
            vm,
            folders: this.folders,
            folderPaths: this.folderPaths,
            selectedKeys: this.state.selectedKeys,
            previewId: this.previewId,
            status: this.status,
            dataState: this.dataState,
            storageUsage: this.storageUsage,
        };
    }

    private emit(): void {
        const snap = this.getSnapshot();
        this.listeners.forEach((l) => l(snap));
    }

    private invalidateFolderCheckboxStateIndex(): void {
        this.folderCheckboxStateByPath = null;
    }

    private setStatus(text: string): void {
        this.status = text;
        this.emit();
    }

    setPanelStatus(text: string): void {
        this.setStatus(text);
    }

    async refreshAll(): Promise<void> {
        const seq = ++this.refreshSeq;
        this.dataState = { kind: 'loading' };
        this.setStatus(t('loading'));
        const [listRes, foldersRes, storageUsageRes] = await Promise.all([
            bookmarksClient.list({ sortMode: this.state.sortMode }),
            bookmarksClient.foldersList(),
            bookmarksClient.storageUsage(),
        ]);
        if (seq !== this.refreshSeq) return;

        const reviewed = this.state.selectedKeys.size && listRes.ok ? this.captureBatchSelection() : null;
        if (listRes.ok) {
            this.bookmarks = listRes.data.bookmarks;
            if (this.conversationContentSource) {
                this.conversationBookmarksForResolution = listRes.data.bookmarks;
            }
        }
        if (foldersRes.ok) {
            this.folders = foldersRes.data.folders;
            this.folderPaths = foldersRes.data.folderPaths;
        }
        this.invalidateFolderCheckboxStateIndex();
        if (reviewed) this.reconcileSelection(reviewed);
        if (storageUsageRes.ok) this.storageUsage = storageUsageRes.data;
        const refreshFailure = selectRefreshFailure([listRes, foldersRes]);
        this.dataState = refreshFailure
            ? { kind: 'error', failure: refreshFailure }
            : { kind: 'ready' };

        if (!listRes.ok && !foldersRes.ok) {
            this.setStatus(`${listRes.message}; ${foldersRes.message}`);
        } else if (!listRes.ok) {
            this.setStatus(listRes.message);
        } else if (!foldersRes.ok) {
            this.setStatus(foldersRes.message);
        } else {
            this.setStatus('');
        }
    }

    async refreshUiState(): Promise<void> {
        const res = await bookmarksClient.uiStateGetLastSelectedFolderPath();
        if (!res.ok) return;
        if (this.state.selectedFolderPath !== (res.data.value ?? null)) this.resetSelection();
        this.state.selectedFolderPath = res.data.value ?? null;
        this.state.expandedPaths = expandPathChain(this.state.selectedFolderPath, this.state.expandedPaths);
        this.emit();
    }

    async refreshPositionsForUrl(url: string): Promise<void> {
        await Promise.all([
            this.readPositionBookmarkStatus(url, 0),
            this.ensureConversationBookmarksForResolution(),
        ]);
    }

    async readPositionBookmarkStatus(url: string, position: number): Promise<Result<{ saved: boolean }>> {
        // ChatGPT bookmark state is resolved against the canonical message
        // index. Ensure that the persisted message records are available
        // before a toolbar decides whether a toggle means save or remove.
        const bookmarkLoad = await this.ensureConversationBookmarksForResolution();
        if (!bookmarkLoad.ok) return bookmarkLoad;
        const seq = ++this.positionsLookupSeq;
        const canonicalUrl = this.normalizeBookmarkUrl(url);
        if (this.conversationContentSource) {
            const snapshot = this.conversationContentSource.read().snapshot;
            const positions = snapshot && Array.isArray(snapshot.turns) && this.conversationBookmarksForResolution
                ? resolveConversationBookmarkPositions(
                    this.conversationBookmarksForResolution,
                    url,
                    snapshot.turns.map((turn) => ({ position: turn.ordinal, assistantMessageId: turn.identity.assistantMessageId })),
                    isSamePageUrl,
                )
                : new Set<number>();
            if (seq === this.positionsLookupSeq) {
                this.positionsUrl = canonicalUrl;
                this.positionsForCurrentUrl = new Set(positions);
                this.emit();
            }
            return { ok: true, data: { saved: position > 0 && positions.has(position) } };
        }
        const results = await Promise.all(
            this.bookmarkUrlCandidates(url).map((candidate) => bookmarksClient.positions({ url: candidate })),
        );
        const failure = results.find((result) => !result.ok);
        if (failure && !failure.ok) return failure;
        const positions = new Set(
            results.flatMap((result) => result.ok ? result.data.positions : []),
        );
        if (seq === this.positionsLookupSeq) {
            this.positionsUrl = canonicalUrl;
            this.positionsForCurrentUrl = positions;
            this.emit();
        }
        return { ok: true, data: { saved: position > 0 && positions.has(position) } };
    }

    async refreshPageBookmarkStatus(url: string): Promise<boolean> {
        const res = await this.readPageBookmarkStatus(url);
        return res.ok ? res.data.saved : this.isCurrentPageBookmarked(url);
    }

    async readPageBookmarkStatus(url: string): Promise<Result<{ saved: boolean }>> {
        const seq = ++this.pageBookmarkLookupSeq;
        const canonicalUrl = this.normalizeBookmarkUrl(url);
        const results = await Promise.all(
            this.bookmarkUrlCandidates(url).map((candidate) => bookmarksClient.pageStatus({ url: candidate })),
        );
        const failure = results.find((result) => !result.ok);
        if (failure && !failure.ok) return failure;
        const saved = results.some((result) => result.ok && result.data.saved);
        if (seq === this.pageBookmarkLookupSeq) {
            this.pageBookmarkUrl = canonicalUrl;
            this.pageBookmarkSaved = saved;
            this.emit();
        }
        return { ok: true, data: { saved } };
    }

    isCurrentPageBookmarked(url: string): boolean {
        if (!this.pageBookmarkUrl || !isSamePageUrl(this.pageBookmarkUrl, url)) return false;
        return this.pageBookmarkSaved;
    }

    isPositionBookmarked(url: string, position: number): boolean {
        if (!this.positionsUrl || !isSamePageUrl(this.positionsUrl, url)) return false;
        return this.positionsForCurrentUrl.has(position);
    }

    /**
     * Resolve persisted message bookmarks against canonical conversation
     * turns. This is a read-only projection; it never rewrites old records,
     * storage keys, or the import/export format.
     */
    resolveConversationBookmarkPositions(
        url: string,
        turns: readonly CanonicalBookmarkTurnRef[],
    ): ReadonlySet<number> {
        if (this.conversationContentSource) {
            // Once the canonical source is injected, position-only state is
            // not a safe projection for ChatGPT. During source or bookmark
            // loading, fail closed until both facts are available.
            if (!this.conversationContentSource.read().snapshot) return new Set();
            if (this.conversationBookmarksForResolution === null) return new Set();
            return resolveConversationBookmarkPositions(
                this.conversationBookmarksForResolution,
                url,
                turns,
                isSamePageUrl,
            );
        }

        const records = this.conversationBookmarksForResolution ?? this.bookmarks;
        const hasLoadedRecords = this.conversationBookmarksForResolution !== null
            || this.dataState.kind === 'ready';
        if (hasLoadedRecords) {
            return resolveConversationBookmarkPositions(records, url, turns, isSamePageUrl);
        }
        if (!this.positionsUrl || !isSamePageUrl(this.positionsUrl, url)) return new Set();
        return new Set(this.positionsForCurrentUrl);
    }

    getDefaultFolderPath(): string {
        return this.state.selectedFolderPath || 'Import';
    }

    setQuery(query: string): void {
        if (this.state.query !== query) this.resetSelection();
        this.state.query = query;
        this.emit();
    }

    setKindFilter(kind: BookmarksKindFilter): void {
        if (this.state.kind !== kind) this.resetSelection();
        this.state.kind = kind;
        this.emit();
    }

    setSortMode(mode: BookmarksSortMode): void {
        this.state.sortMode = mode;
        this.emit();
    }

    toggleRecursive(): void {
        this.resetSelection();
        this.state.recursive = !this.state.recursive;
        this.emit();
    }

    selectFolder(path: string | null): void {
        if (this.state.selectedFolderPath !== path) this.resetSelection();
        this.state.selectedFolderPath = path;
        this.state.expandedPaths = expandPathChain(path, this.state.expandedPaths);
        this.emit();
        void bookmarksClient.uiStateSetLastSelectedFolderPath(path);
    }

    toggleFolderExpanded(path: string): void {
        const set = this.state.expandedPaths;
        if (set.has(path)) set.delete(path);
        else set.add(path);
        this.emit();
    }

    getFolderCheckboxState(path: string): { checked: boolean; indeterminate: boolean } {
        if (!this.folderCheckboxStateByPath) {
            this.folderCheckboxStateByPath = buildFolderCheckboxStateIndex({
                folders: this.folders,
                bookmarks: this.bookmarks,
                selectedKeys: this.state.selectedKeys,
            });
        }
        try {
            const normalized = PathUtils.normalize(path);
            return this.folderCheckboxStateByPath.get(normalized) ?? {
                checked: this.state.selectedKeys.has(folderKey(normalized)),
                indeterminate: false,
            };
        } catch {
            return { checked: false, indeterminate: false };
        }
    }

    toggleFolderSelection(path: string): void {
        const key = folderKey(path);
        const descendants = getDescendantKeysForFolder({
            path,
            folders: this.folders,
            bookmarks: this.bookmarks,
        });
        const allKeys = [key, ...descendants];
        const anySelected = allKeys.some((k) => this.state.selectedKeys.has(k));
        if (anySelected) {
            allKeys.forEach((k) => this.state.selectedKeys.delete(k));
        } else {
            allKeys.forEach((k) => this.state.selectedKeys.add(k));
        }
        this.reconcileFolderSelection();
        this.emit();
    }

    toggleBookmarkSelection(bookmark: Bookmark): void {
        const id = getBookmarkIdentityKey(bookmark);
        const key = bookmarkKey(id);
        if (this.state.selectedKeys.has(key)) this.state.selectedKeys.delete(key);
        else this.state.selectedKeys.add(key);
        this.reconcileFolderSelection();
        this.emit();
    }

    selectBookmarks(bookmarks: readonly Bookmark[]): void {
        let changed = false;
        for (const bookmark of bookmarks) {
            const key = bookmarkKey(getBookmarkIdentityKey(bookmark));
            if (this.state.selectedKeys.has(key)) continue;
            this.state.selectedKeys.add(key);
            changed = true;
        }
        if (!changed) return;
        this.invalidateFolderCheckboxStateIndex();
        this.emit();
    }

    invertBookmarkSelection(bookmarks: readonly Bookmark[]): void {
        const keys = new Set(bookmarks.map((bookmark) => bookmarkKey(getBookmarkIdentityKey(bookmark))));
        for (const key of keys) {
            if (this.state.selectedKeys.has(key)) this.state.selectedKeys.delete(key);
            else this.state.selectedKeys.add(key);
        }
        if (keys.size === 0) return;
        this.reconcileFolderSelection();
        this.emit();
    }

    // An explicit folder key authorizes recursive deletion. It must disappear
    // whenever even one descendant is no longer checked.
    private reconcileFolderSelection(): void {
        this.invalidateFolderCheckboxStateIndex();
        const incomplete = getSelectedFolderPaths(this.state.selectedKeys)
            .filter(path => !this.getFolderCheckboxState(path).checked);
        for (const path of incomplete) this.state.selectedKeys.delete(folderKey(path));
        if (incomplete.length) this.invalidateFolderCheckboxStateIndex();
    }

    private reconcileSelection(reviewed: BatchSelection): void {
        const records = new Map(this.bookmarks.map(record => [getBookmarkIdentityKey(record), record]));
        const folders = new Set(this.folderPaths);
        for (const path of reviewed.folderPaths) {
            if (!folders.has(path)) {
                for (const parent of PathUtils.getPathChain(path)) this.state.selectedKeys.delete(folderKey(parent));
            }
        }
        for (const old of reviewed.records) {
            const id = getBookmarkIdentityKey(old);
            const next = records.get(id);
            if (next && old.folderPath === next.folderPath && old.title === next.title && old.timestamp === next.timestamp
                && old.userMessage === next.userMessage && old.aiResponse === next.aiResponse) continue;
            this.state.selectedKeys.delete(bookmarkKey(id));
            for (const parent of PathUtils.getPathChain(old.folderPath)) this.state.selectedKeys.delete(folderKey(parent));
        }
        this.reconcileFolderSelection();
    }

    private resetSelection(): void {
        this.state.selectedKeys.clear();
        this.invalidateFolderCheckboxStateIndex();
    }

    clearSelection(): void {
        if (!this.state.selectedKeys.size) return;
        this.resetSelection();
        this.emit();
    }

    setPreview(id: BookmarkIdentityKey | null): void {
        this.previewId = id;
        this.emit();
    }

    getBookmarkById(id: BookmarkIdentityKey): Bookmark | null {
        return this.bookmarks.find((b) => getBookmarkIdentityKey(b) === id) || null;
    }

    async copyBookmarkMarkdown(bookmark: Bookmark): Promise<void> {
        const text = bookmark.kind === 'page'
            ? `${bookmark.title}\n${bookmark.url}`
            : formatCanonicalMarkdownForCopy(bookmark.aiResponse ?? '');
        const ok = await copyTextToClipboard(text);
        this.setStatus(ok ? t('btnCopied') : t('copyFailed'));
    }

    async deleteBookmark(bookmark: Bookmark): Promise<Result<any>> {
        const items = getSelectedBookmarkItems({
            bookmarks: [bookmark], selectedKeys: new Set([bookmarkKey(getBookmarkIdentityKey(bookmark))]),
        });
        if (!items.length) return this.selectionChanged();
        const res = await bookmarksClient.bulkRemove({ items, expectedSelectionHash: await hashBookmarkSelection([bookmark]) });
        if (!res.ok) return this.checkBatchResult(res);
        if (bookmark.kind === 'page') {
            if (this.pageBookmarkUrl && isSamePageUrl(this.pageBookmarkUrl, bookmark.url)) this.pageBookmarkSaved = false;
        } else if (bookmark.position !== undefined && this.positionsUrl && isSamePageUrl(this.positionsUrl, bookmark.url)) {
            this.positionsForCurrentUrl.delete(bookmark.position);
        }
        await this.refreshAll();
        this.setStatus(t('deletedStatus'));
        return res;
    }

    async exportAll(preserveStructure: boolean): Promise<Result<{ payload: any }>> {
        return bookmarksClient.exportAll({ preserveStructure });
    }

    async exportSelected(preserveStructure: boolean): Promise<Result<{ payload: any }>> {
        const reviewed = this.captureBatchSelection();
        const batch = await this.prepareBatch(reviewed, false);
        if (!batch) return this.selectionChanged();
        const result = await bookmarksClient.exportSelected({ ...batch, preserveStructure });
        return this.checkBatchResult(result);
    }

    async importJsonText(jsonText: string, saveContextOnly: boolean): Promise<Result<any>> {
        const res = await bookmarksClient.import({ jsonText, options: { saveContextOnly } });
        if (res.ok) await this.refreshAll();
        return res;
    }

    async repair(): Promise<Result<any>> {
        const res = await bookmarksClient.repair();
        if (res.ok) await this.refreshAll();
        return res;
    }

    async createFolder(path: string): Promise<Result<any>> {
        const normalized = PathUtils.normalize(path);
        const res = await bookmarksClient.foldersCreate({ path: normalized });
        if (res.ok) await this.refreshAll();
        return res;
    }

    async renameFolder(oldPath: string, newName: string): Promise<Result<any>> {
        const res = await bookmarksClient.foldersRename({ oldPath, newName });
        if (res.ok) await this.refreshAll();
        return res;
    }

    async renameBookmark(bookmark: Bookmark, title: string): Promise<Result<any>> {
        if (bookmark.kind === 'page') {
            const res = await bookmarksClient.pageSave({
                expectedSelectionHash: await hashBookmarkSelection([bookmark]),
                url: bookmark.url,
                title,
                platform: bookmark.platform,
                folderPath: bookmark.folderPath,
                timestamp: bookmark.timestamp,
            });
            if (res.ok) await this.refreshAll();
            return this.checkBatchResult(res);
        }
        if (typeof bookmark.position !== 'number' || typeof bookmark.userMessage !== 'string') {
            return createProtocolClientFailure('INVALID_REQUEST', 'Invalid message bookmark');
        }
        const res = await bookmarksClient.save({
            expectedSelectionHash: await hashBookmarkSelection([bookmark]),
            url: bookmark.url,
            position: bookmark.position,
            messageId: bookmark.messageId ?? null,
            userMessage: bookmark.userMessage,
            aiResponse: bookmark.aiResponse,
            title,
            platform: bookmark.platform,
            folderPath: bookmark.folderPath,
            timestamp: bookmark.timestamp,
            options: { saveContextOnly: false, updateExisting: true },
        });
        if (res.ok) await this.refreshAll();
        return this.checkBatchResult(res);
    }

    async moveFolder(sourcePath: string, targetParentPath: string): Promise<Result<any>> {
        const res = await bookmarksClient.foldersMove({ sourcePath, targetParentPath });
        if (res.ok) await this.refreshAll();
        return res;
    }

    async deleteFolder(path: string): Promise<Result<any>> {
        const res = await bookmarksClient.foldersDelete({ path });
        if (res.ok) await this.refreshAll();
        return res;
    }

    captureBatchSelection(): BatchSelection {
        const keys = new Set(this.state.selectedKeys);
        return {
            keys,
            records: this.bookmarks.filter(record => keys.has(bookmarkKey(getBookmarkIdentityKey(record)))),
            folderPaths: getSelectedFolderPaths(keys),
        };
    }

    private async prepareBatch(reviewed: BatchSelection, deleting: boolean) {
        const { keys, records, folderPaths } = reviewed;
        if (!keys.size || records.length + folderPaths.length !== keys.size || (!deleting && !records.length)) return null;
        const items = getSelectedBookmarkItems({ bookmarks: records, selectedKeys: keys });
        if (items.length !== records.length) return null;
        const expectedSelectionHash = await hashBookmarkSelection(records, deleting ? folderPaths : []);
        if (this.dataState.kind !== 'ready' || keys.size !== this.state.selectedKeys.size
            || [...keys].some(key => !this.state.selectedKeys.has(key))) return null;
        return { items, expectedSelectionHash };
    }

    private selectionChanged() {
        return createProtocolClientFailure('CONFLICT', t('librarySelectionChanged'));
    }

    private async checkBatchResult<T>(result: Result<T>): Promise<Result<T>> {
        if (!result.ok && result.errorCode === 'CONFLICT') {
            await this.refreshAll();
            return this.selectionChanged();
        }
        return result;
    }

    async batchDelete(reviewed = this.captureBatchSelection()): Promise<Result<any>> {
        const batch = await this.prepareBatch(reviewed, true);
        if (!batch) return this.selectionChanged();
        const result = await bookmarksClient.bulkRemove({ ...batch, folderPaths: reviewed.folderPaths });
        if (result.ok) {
            this.clearSelection();
            await this.refreshAll();
        }
        return this.checkBatchResult(result);
    }

    async batchMove(targetFolderPath: string, reviewed = this.captureBatchSelection()): Promise<Result<any>> {
        const batch = await this.prepareBatch(reviewed, false);
        if (!batch) return this.selectionChanged();
        const result = await bookmarksClient.bulkMove({ ...batch, targetFolderPath });
        if (result.ok) {
            this.clearSelection();
            await this.refreshAll();
        }
        return this.checkBatchResult(result);
    }

    async moveBookmark(bookmark: Bookmark, targetFolderPath: string): Promise<Result<any>> {
        const item: BookmarksBulkItem | null = bookmark.kind === 'page'
            ? { kind: 'page', url: bookmark.url }
            : (typeof bookmark.position === 'number' ? { kind: 'message', url: bookmark.url, position: bookmark.position, messageId: bookmark.messageId } : null);
        if (!item) return createProtocolClientFailure('INVALID_REQUEST', 'Invalid bookmark');
        const res = await bookmarksClient.bulkMove({
            items: [item],
            expectedSelectionHash: await hashBookmarkSelection([bookmark]),
            targetFolderPath,
        });
        if (res.ok) {
            await this.refreshAll();
        }
        return this.checkBatchResult(res);
    }

    async goToBookmark(bookmark: Bookmark): Promise<void> {
        const current = window.location.href;
        const target = bookmark.url;
        if (bookmark.kind === 'page') {
            if (!isSamePageUrl(current, target)) window.location.href = target;
            else this.setStatus(t('alreadyOnPageStatus'));
            return;
        }
        if (typeof bookmark.position !== 'number') return;
        if (this.adapter.getPlatformId() === 'chatgpt') {
            const sameConversation = isSameChatGPTConversationUrl(current, target);
            if (!bookmark.messageId && sameConversation) {
                this.setStatus(t('bookmarkUnreliableLocation'));
                return;
            }
            if (this.navigation && sameConversation) {
                this.setStatus('Navigating…');
                const result = await this.navigation.navigate({
                    documentKey: createConversationDocumentKeyV1('chatgpt', getChatGPTConversationId(target)!),
                    position: bookmark.position,
                    messageId: bookmark.messageId ?? null,
                    assistantMessageId: bookmark.messageId ?? null,
                    source: 'bookmark',
                }, { timeoutMs: 15_000, align: 'start' });
                if (!result.ok && result.reason !== 'cancelled' && result.reason !== 'stale-target') {
                    this.setStatus(t('bookmarkUnreliableLocation'));
                    showConversationNavigationFailure(result, target, bookmark.messageId);
                }
                return;
            }
            if (sameConversation) {
                this.setStatus(t('bookmarkUnreliableLocation'));
                showConversationNavigationFailure({ ok: false, reason: 'source-unavailable' }, target, bookmark.messageId);
                return;
            }
            const messageUrl = buildChatGPTMessageUrl(target, bookmark.messageId);
            if (messageUrl) setPendingNavigation({ url: target, position: bookmark.position, messageId: bookmark.messageId });
            // Opening a different conversation is the user's explicit action.
            // A same-page failure must never enter this full-navigation path.
            window.location.assign(messageUrl ?? target);
            return;
        }
        if (isSamePageUrl(current, target)) {
            this.setStatus('Navigating…');
            await scrollToBookmarkTargetWithRetry(this.adapter, {
                position: bookmark.position,
                messageId: bookmark.messageId ?? null,
            }, { timeoutMs: 2000, intervalMs: 200 });
            return;
        }
        setPendingNavigation({ url: target, position: bookmark.position, messageId: bookmark.messageId ?? null });
        window.location.href = target;
    }

    getSelectedBookmarkItems(): BookmarksBulkItem[] {
        return getSelectedBookmarkItems({
            bookmarks: this.bookmarks,
            selectedKeys: this.state.selectedKeys,
        });
    }

    getSelectedFolderPaths(): string[] {
        return getSelectedFolderPaths(this.state.selectedKeys);
    }

    getSortModes(): Array<{ id: BookmarksSortMode; label: string }> {
        return [
            { id: 'time-desc', label: 'Time ↓' },
            { id: 'time-asc', label: 'Time ↑' },
            { id: 'alpha-asc', label: 'A → Z' },
            { id: 'alpha-desc', label: 'Z → A' },
        ];
    }

    getBookmarkRowSubtitle(bookmark: Bookmark): string {
        const type = bookmark.kind === 'page' ? t('bookmarkTypePage') : t('bookmarkTypeMessage');
        return `${type} · ${bookmark.platform} · ${bookmark.folderPath} · ${formatBookmarkTimestamp(bookmark.timestamp)}`;
    }

    async togglePageBookmarkForCurrentPage(params: {
        url: string;
        title: string;
        platform: string;
        folderPath?: string;
    }): Promise<Result<{ saved: boolean }>> {
        const statusRes = await this.readPageBookmarkStatus(params.url);
        if (!statusRes.ok) return statusRes;
        return this.setPageBookmarkSaved(params, !statusRes.data.saved);
    }

    async setPageBookmarkSaved(params: {
        url: string;
        title: string;
        platform: string;
        folderPath?: string;
    }, saved: boolean): Promise<Result<{ saved: boolean }>> {
        const canonicalUrl = this.normalizeBookmarkUrl(params.url);
        if (!saved) {
            const results = await Promise.all(
                this.bookmarkUrlCandidates(params.url).map((candidate) => bookmarksClient.pageRemove({ url: candidate })),
            );
            const failure = results.find((result) => !result.ok);
            if (failure && !failure.ok) return failure;
            if (this.pageBookmarkUrl && isSamePageUrl(this.pageBookmarkUrl, params.url)) {
                this.pageBookmarkSaved = false;
            }
            await this.refreshAll();
            this.emit();
            return { ok: true, data: { saved: false } };
        }

        const res = await bookmarksClient.pageSave({
            url: canonicalUrl,
            title: params.title,
            platform: params.platform,
            folderPath: params.folderPath ?? this.getDefaultFolderPath(),
            timestamp: Date.now(),
        });
        if (!res.ok) return res;
        if (!this.pageBookmarkUrl || isSamePageUrl(this.pageBookmarkUrl, params.url)) {
            this.pageBookmarkUrl = canonicalUrl;
            this.pageBookmarkSaved = true;
        }
        await this.refreshAll();
        this.emit();
        return { ok: true, data: { saved: true } };
    }

    async toggleBookmarkFromToolbar(params: {
        url: string;
        position: number;
        messageId?: string | null;
        folderPath: string;
        userMessage: string;
        aiResponse: string;
        platform: string;
        title: string;
    }): Promise<Result<{ saved: boolean }>> {
        const positionsRes = await this.readPositionBookmarkStatus(params.url, params.position);
        if (!positionsRes.ok) return positionsRes;
        return this.setPositionBookmarkSaved(params, !positionsRes.data.saved);
    }

    async setPositionBookmarkSaved(params: {
        url: string;
        position: number;
        messageId?: string | null;
        folderPath: string;
        userMessage: string;
        aiResponse: string;
        platform: string;
        title: string;
    }, saved: boolean): Promise<Result<{ saved: boolean }>> {
        const canonicalUrl = this.normalizeBookmarkUrl(params.url);
        if (!saved) {
            const results = params.messageId
                ? [await bookmarksClient.remove({ url: params.url, position: params.position, messageId: params.messageId })]
                : await Promise.all(this.bookmarkUrlCandidates(params.url).map((candidate) => bookmarksClient.remove({ url: candidate, position: params.position })));
            const failure = results.find((result) => !result.ok);
            if (failure && !failure.ok) {
                return failure.errorCode === 'CONFLICT'
                    ? createProtocolClientFailure('CONFLICT', t('bookmarkDuplicateManagedInLibrary'))
                    : failure;
            }
            if (this.positionsUrl && isSamePageUrl(this.positionsUrl, params.url)) {
                this.positionsForCurrentUrl.delete(params.position);
            }
            this.conversationBookmarksForResolution = null;
            void this.ensureConversationBookmarksForResolution().then(() => this.emit());
            this.emit();
            return { ok: true, data: { saved: false } };
        }

        if (getChatGPTConversationId(params.url) && !params.messageId?.trim()) {
            return createProtocolClientFailure('INVALID_REQUEST', t('bookmarkUnavailable'));
        }

        const res = await bookmarksClient.save({
            url: canonicalUrl,
            position: params.position,
            messageId: params.messageId ?? null,
            userMessage: params.userMessage,
            aiResponse: params.aiResponse,
            title: params.title,
            platform: params.platform,
            folderPath: params.folderPath,
            timestamp: Date.now(),
            options: { saveContextOnly: false },
        });
        if (!res.ok) return res;
        if (this.positionsUrl && isSamePageUrl(this.positionsUrl, params.url)) {
            this.positionsForCurrentUrl.add(params.position);
        }
        this.conversationBookmarksForResolution = null;
        void this.ensureConversationBookmarksForResolution().then(() => this.emit());
        this.emit();
        return { ok: true, data: { saved: true } };
    }
}
