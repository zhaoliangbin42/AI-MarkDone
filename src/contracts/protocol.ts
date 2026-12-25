import { isAnnotationPanelState, type AnnotationPanelState } from './annotationPanel';
import { isMarkLibraryOperation, type MarkLibraryOperation } from './markLibrary';
import { isHighlightRecord, type HighlightRecord } from './highlights';
import { isAnnotationDraftIdentity, type AnnotationDraftPayload } from './annotationDrafts';
import { isRichBlocksV1, type RichBlockV1 } from './richContent';
import type { RichAssetRelayRef } from './richContentAssets';
import {
    isReaderAnnotationDocument,
    isReaderAnnotationRecord,
    type ReaderAnnotationDocument,
    type ReaderAnnotationRecord,
} from './readerAnnotations';

export const PROTOCOL_VERSION = 1 as const;
export type ProtocolVersion = typeof PROTOCOL_VERSION;

export type RequestId = string;

export type ProtocolErrorCode =
    | 'UNKNOWN_TYPE'
    | 'UNTRUSTED_SENDER'
    | 'INVALID_REQUEST'
    | 'INTERNAL_ERROR'
    | 'QUOTA_EXCEEDED'
    | 'INVALID_IMPORT'
    | 'MIGRATION_IN_PROGRESS'
    | 'NOT_FOUND'
    | 'INVALID_PATH'
    | 'CONFLICT'
    | 'AUTH_REQUIRED'
    | 'PERMISSION_DENIED'
    | 'RATE_LIMITED'
    | 'PROVIDER_UNAVAILABLE'
    | 'INTEGRITY_MISMATCH'
    | 'SNAPSHOT_CORRUPTED'
    | 'SCHEMA_UNSUPPORTED'
    | 'SOURCE_UNAVAILABLE';

export type BookmarksSortMode = 'time-desc' | 'time-asc' | 'alpha-asc' | 'alpha-desc';

export type SettingsCategory =
    | 'shortcuts'
    | 'platforms'
    | 'behavior'
    | 'reader'
    | 'content'
    | 'formula'
    | 'export'
    | 'chatgptDirectory'
    | 'chatgptBehavior'
    | 'appearance'
    | 'bookmarks'
    | 'language';

export type BookmarksListPayload = {
    query?: string;
    platform?: string;
    kind?: 'all' | 'page' | 'message';
    folderPath?: string;
    recursive?: boolean;
    sortMode?: BookmarksSortMode;
};

export type BookmarksSavePayload = {
    expectedSelectionHash?: string;
    url: string;
    position: number;
    messageId?: string | null;
    userMessage: string;
    aiResponse?: string;
    title?: string;
    platform?: string;
    timestamp?: number;
    folderPath?: string;
    options?: { saveContextOnly?: boolean; updateExisting?: boolean };
};

export type BookmarksRemovePayload = { url: string; position: number; messageId?: string | null };
export type BookmarksPageSavePayload = {
    expectedSelectionHash?: string;
    url: string;
    title: string;
    platform?: string;
    timestamp?: number;
    folderPath?: string;
};
export type BookmarksPageRemovePayload = { url: string };
export type BookmarksPageStatusPayload = { url: string };

export type BookmarksExportPayload = { preserveStructure?: boolean };

export type BookmarksImportPayload = {
    jsonText: string;
    options?: {
        saveContextOnly?: boolean;
    };
};

export type BookmarksPositionsPayload = { url: string };

export type BookmarksBulkItem =
    | { kind?: 'message'; url: string; position: number; messageId?: string | null }
    | { kind: 'page'; url: string };
type BookmarksBatch = { items: BookmarksBulkItem[]; expectedSelectionHash?: string };
export type BookmarksBulkRemovePayload = BookmarksBatch & { folderPaths?: string[] };
export type BookmarksBulkMovePayload = BookmarksBatch & { targetFolderPath: string };
export type BookmarksExportSelectedPayload = BookmarksBatch & { preserveStructure?: boolean };

export type FolderCreatePayload = { path: string };
export type FolderDeletePayload = { path: string };
export type FolderRenamePayload = { oldPath: string; newName: string };
export type FolderMovePayload = { sourcePath: string; targetParentPath: string };

export type BookmarksUiStateKey = 'lastSelectedFolderPath';
export type BookmarksUiStateGetPayload = { key: BookmarksUiStateKey };
export type BookmarksUiStateSetPayload = { key: BookmarksUiStateKey; value: string | null };
export type ChangelogNoticeReason = 'install' | 'update';
export type ChangelogNoticeState = {
    pendingVersion: string | null;
    lastShownVersion: string | null;
    reason: ChangelogNoticeReason | null;
    previousVersion?: string | null;
};
export type BookmarksChangelogNoticeAckPayload = { version: string };
export type BookmarksStorageUsageResponse = {
    usedBytes: number;
    quotaBytes: number;
    usedPercentage: number;
    warningLevel: 'none' | 'warning' | 'critical';
};

export type CloudBackupProviderId = 'googleDrive';
export type CloudBackupRestoreStrategy = 'previewOnly' | 'safeMerge' | 'replaceLocal';
export type CloudBackupAuthStrategy = 'browserManagedGoogleIdentity' | 'webExtensionAccessToken' | 'unsupported';
export type CloudBackupBrowserFamily = 'googleChrome' | 'webAuthCompatible' | 'firefox' | 'unsupported';
export type CloudBackupSessionState = 'unknown' | 'readyInThisSession' | 'needsConfirmation' | 'error';
export type CloudBackupAccountSummary = {
    accountEmail: string | null;
    accountDisplayName: string | null;
    accountPhotoUrl: string | null;
};
export type CloudBackupConnectedAccount = CloudBackupAccountSummary & {
    connectedAt: string | null;
};
export type CloudBackupDiagnostics = {
    extensionId: string | null;
    expectedExtensionId: string;
    extensionIdMatchesExpected: boolean;
    chromeExtensionClientId: string | null;
    webAuthClientId: string | null;
    browserFamily: CloudBackupBrowserFamily;
    hasIdentityPermission: boolean;
    hasGoogleApiHostPermission: boolean;
    hasManifestOAuthClient: boolean;
    hasDriveFileScope: boolean;
    supportsGetAuthToken: boolean;
    supportsLaunchWebAuthFlow: boolean;
    redirectUrl: string | null;
    oauthRequestPreview: {
        clientId: string | null;
        redirectUri: string | null;
        scope: string;
        responseType: 'token';
    } | null;
    authStrategy: CloudBackupAuthStrategy;
    usesManifestOAuthClient: boolean;
    usesWebOAuthClient: boolean;
    ready: boolean;
};
export type CloudBackupStatusPayload = { provider: CloudBackupProviderId };
export type CloudBackupDiagnosticsPayload = { provider: CloudBackupProviderId };
export type CloudBackupConnectPayload = { provider: CloudBackupProviderId };
export type CloudBackupDisconnectPayload = { provider: CloudBackupProviderId };
export type CloudBackupBackupNowPayload = { provider: CloudBackupProviderId };
export type CloudBackupListSnapshotsPayload = { provider: CloudBackupProviderId };
export type CloudBackupPreviewRestorePayload = {
    provider: CloudBackupProviderId;
    snapshotId: string;
    strategy?: CloudBackupRestoreStrategy;
};
export type CloudBackupApplyRestorePayload = {
    provider: CloudBackupProviderId;
    snapshotId: string;
    strategy: 'safeMerge' | 'replaceLocal';
    payloadHash: string;
};
export type CloudBackupDeleteSnapshotPayload = { provider: CloudBackupProviderId; snapshotId: string };

export type SettingsGetCategoryPayload = { category: SettingsCategory };
export type SettingsSetCategoryPayload = { category: SettingsCategory; value: unknown };
export type ContentReadyPayload = { platform: 'chatgpt' | 'gemini' | 'claude' | 'deepseek'; url: string };
export type PromptContext = 'composer' | 'readerComment';
export type PromptsListPayload = { context?: PromptContext | 'all'; query?: string; includeDisabled?: boolean };
export type PromptsSavePayload = {
    prompt: {
        id?: string;
        title?: string;
        content: string;
        triggerText?: string;
        favorite?: boolean;
        enabled?: boolean;
        contexts?: PromptContext[];
        createdAt?: number;
        updatedAt?: number;
        lastUsedAt?: number | null;
    };
};
export type PromptsDeletePayload = { id: string; expectedUpdatedAt?: number };
export type PromptsReorderPayload = { ids: string[] };
export type PromptsRecordUsePayload = { id: string; usedAt?: number };

export type ReaderSessionSerializableItem = {
    id: string;
    userPrompt: string;
    content: string;
    sourceContent?: string;
    richBlocks?: readonly RichBlockV1[];
    meta?: {
        platformId?: string;
        documentKey?: string;
        messageId?: string | null;
        roundId?: string | null;
        userMessageId?: string | null;
        assistantMessageId?: string | null;
        branchKey?: string | null;
        position?: number;
        url?: string;
        bookmarkable?: boolean;
        bookmarked?: boolean;
    };
};

export type ReaderSessionSnapshot = {
    items: ReaderSessionSerializableItem[];
    startIndex: number;
    sourceUrl: string;
    theme: 'light' | 'dark';
    createdAt: number;
    updatedAt: number;
    annotationDocument?: ReaderAnnotationDocument;
};

export type ReaderSessionCreatePayload = {
    snapshot: ReaderSessionSnapshot;
};

export type ReaderSessionByIdPayload = { sessionId: string };
export type ReaderSessionAssetsPayload = {
    version: 1;
    sessionId: string;
    itemId: string;
    leaseId?: string;
    blockVersions: readonly { blockId: string; visualDigest: string }[];
    /** Background supplies this from the sender-bound session, never from the Reader request. */
    sourceItem?: ReaderSessionSerializableItem;
    sourceUrl?: string;
};
export type ReaderSessionReleaseAssetsPayload = { version: 1; sessionId: string; leaseId?: string };
export type ReaderSessionAssetsResultV1 = {
    version: 1;
    leaseId: string | null;
    refs: readonly (RichAssetRelayRef & Readonly<{ pngFallback?: RichAssetRelayRef }>)[];
};

export function isReaderSessionRichContentWithinBudget(snapshot: { items: readonly unknown[] }): boolean {
    let blockCount = 0;
    let bytes = 0;
    for (const item of snapshot.items) {
        if (!item || typeof item !== 'object') return false;
        const blocks = (item as { richBlocks?: unknown }).richBlocks;
        if (blocks === undefined) continue;
        if (!isRichBlocksV1(blocks)) return false;
        blockCount += blocks.length;
        bytes += new TextEncoder().encode(JSON.stringify(blocks)).byteLength;
        if (blockCount > 512 || bytes > 2 * 1024 * 1024) return false;
    }
    return true;
}

export function isReaderSessionSnapshot(value: unknown): value is ReaderSessionSnapshot {
    if (typeof value !== 'object' || value === null) return false;
    const snapshot = value as Record<string, unknown>;
    return typeof snapshot.sourceUrl === 'string'
        && (snapshot.theme === 'light' || snapshot.theme === 'dark')
        && typeof snapshot.startIndex === 'number' && Number.isFinite(snapshot.startIndex)
        && typeof snapshot.createdAt === 'number' && Number.isFinite(snapshot.createdAt)
        && typeof snapshot.updatedAt === 'number' && Number.isFinite(snapshot.updatedAt)
        && (snapshot.annotationDocument === undefined || isReaderAnnotationDocument(snapshot.annotationDocument))
        && Array.isArray(snapshot.items)
        && snapshot.items.every((item: unknown) => {
            if (typeof item !== 'object' || item === null) return false;
            const message = item as Record<string, unknown>;
            return typeof message.id === 'string' && typeof message.userPrompt === 'string'
                && typeof message.content === 'string'
                && (message.sourceContent === undefined || typeof message.sourceContent === 'string');
        })
        && isReaderSessionRichContentWithinBudget({ items: snapshot.items });
}

export type ReaderSessionDraftPayload = { sessionId: string; text?: string };
export type ReaderSessionBeforeSendPayload = { sessionId: string };
export type ReaderSessionSendPayload = { sessionId: string; text: string };
export type ReaderSessionLocatePayload = {
    sessionId: string;
    position?: number;
    documentKey?: string;
    messageId?: string | null;
};

export type ReaderAnnotationListPayload = {
    document?: ReaderAnnotationDocument;
};

export type ReaderAnnotationCreatePayload = {
    document: ReaderAnnotationDocument;
    annotation: ReaderAnnotationRecord;
};

export type ReaderAnnotationUpdatePayload = {
    document: ReaderAnnotationDocument;
    annotation: ReaderAnnotationRecord;
    expectedRevision: number;
};

export type ReaderAnnotationRemovePayload = {
    document: ReaderAnnotationDocument;
    annotationId: string;
    expectedRevision?: number;
};

export type ReaderAnnotationNavigatePayload = {
    document: ReaderAnnotationDocument;
    /** Shared anchor IDs use `highlight:<id>` for stored highlights. */
    annotationId: string;
    /** Background resolves this from the stored mark; older callers may omit it. */
    assistantMessageId?: string;
};

export type ReaderAnnotationFocusPayload = ReaderAnnotationNavigatePayload;

export type ExtRequest =
    | { v: ProtocolVersion; id: RequestId; type: 'ping' }
    | { v: ProtocolVersion; id: RequestId; type: 'content:ready'; payload: ContentReadyPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'ui:toggle_toolbar' }
    | { v: ProtocolVersion; id: RequestId; type: 'annotationPanel:get' }
    | { v: ProtocolVersion; id: RequestId; type: 'annotationPanel:set'; payload: AnnotationPanelState }
    | { v: ProtocolVersion; id: RequestId; type: 'readerSession:create'; payload: ReaderSessionCreatePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'readerSession:get'; payload: ReaderSessionByIdPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'readerSession:refresh'; payload: ReaderSessionByIdPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'readerSession:draft'; payload: ReaderSessionDraftPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'readerSession:beforeSend'; payload: ReaderSessionBeforeSendPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'readerSession:send'; payload: ReaderSessionSendPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'readerSession:locate'; payload: ReaderSessionLocatePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'readerSession:close'; payload: ReaderSessionByIdPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'readerSession:assets'; payload: ReaderSessionAssetsPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'readerSession:releaseAssets'; payload: ReaderSessionReleaseAssetsPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'markLibrary:get' }
    | { v: ProtocolVersion; id: RequestId; type: 'markLibrary:mutate'; payload: { operation: MarkLibraryOperation; expectedRevision: number } }
    | { v: ProtocolVersion; id: RequestId; type: 'highlights:list'; payload?: { document?: ReaderAnnotationDocument } }
    | { v: ProtocolVersion; id: RequestId; type: 'highlights:create'; payload: { document: ReaderAnnotationDocument; highlight: HighlightRecord } }
    | { v: ProtocolVersion; id: RequestId; type: 'highlights:update'; payload: { document: ReaderAnnotationDocument; highlight: HighlightRecord; expectedRevision: number } }
    | { v: ProtocolVersion; id: RequestId; type: 'highlights:remove'; payload: { document: ReaderAnnotationDocument; highlightId: string; expectedRevision: number } }
    | { v: ProtocolVersion; id: RequestId; type: 'annotations:list'; payload?: ReaderAnnotationListPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'annotations:draftRead'; payload: AnnotationDraftPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'annotations:draftWrite'; payload: AnnotationDraftPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'annotations:draftRemove'; payload: AnnotationDraftPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'annotations:create'; payload: ReaderAnnotationCreatePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'annotations:update'; payload: ReaderAnnotationUpdatePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'annotations:remove'; payload: ReaderAnnotationRemovePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'annotations:navigate'; payload: ReaderAnnotationNavigatePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'annotations:focus'; payload: ReaderAnnotationFocusPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'prompts:list'; payload?: PromptsListPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'prompts:save'; payload: PromptsSavePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'prompts:delete'; payload: PromptsDeletePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'prompts:restoreDefaults' }
    | { v: ProtocolVersion; id: RequestId; type: 'prompts:reorder'; payload: PromptsReorderPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'prompts:recordUse'; payload: PromptsRecordUsePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'settings:getAll' }
    | { v: ProtocolVersion; id: RequestId; type: 'settings:getCategory'; payload: SettingsGetCategoryPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'settings:setCategory'; payload: SettingsSetCategoryPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'settings:reset' }
    | { v: ProtocolVersion; id: RequestId; type: 'settings:export' }
    | { v: ProtocolVersion; id: RequestId; type: 'settings:previewImport'; payload: { fileText: string } }
    | { v: ProtocolVersion; id: RequestId; type: 'settings:applyImport'; payload: { fileText: string; expectedFingerprint: string; categories: string[] } }
    | { v: ProtocolVersion; id: RequestId; type: 'settings:getRecovery' }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:list'; payload?: BookmarksListPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:positions'; payload: BookmarksPositionsPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:save'; payload: BookmarksSavePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:remove'; payload: BookmarksRemovePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:page:save'; payload: BookmarksPageSavePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:page:remove'; payload: BookmarksPageRemovePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:page:status'; payload: BookmarksPageStatusPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:bulkRemove'; payload: BookmarksBulkRemovePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:bulkMove'; payload: BookmarksBulkMovePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:export'; payload?: BookmarksExportPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:exportSelected'; payload: BookmarksExportSelectedPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:import'; payload: BookmarksImportPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:repair' }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:folders:list' }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:folders:create'; payload: FolderCreatePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:folders:delete'; payload: FolderDeletePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:folders:rename'; payload: FolderRenamePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:folders:move'; payload: FolderMovePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:storageUsage' }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:uiState:get'; payload: BookmarksUiStateGetPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:uiState:set'; payload: BookmarksUiStateSetPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:changelogNotice:get' }
    | { v: ProtocolVersion; id: RequestId; type: 'bookmarks:changelogNotice:ack'; payload: BookmarksChangelogNoticeAckPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'cloudBackup:status'; payload: CloudBackupStatusPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'cloudBackup:diagnostics'; payload: CloudBackupDiagnosticsPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'cloudBackup:connect'; payload: CloudBackupConnectPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'cloudBackup:disconnect'; payload: CloudBackupDisconnectPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'cloudBackup:backupNow'; payload: CloudBackupBackupNowPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'cloudBackup:listSnapshots'; payload: CloudBackupListSnapshotsPayload }
    | { v: ProtocolVersion; id: RequestId; type: 'cloudBackup:previewRestore'; payload: CloudBackupPreviewRestorePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'cloudBackup:applyRestore'; payload: CloudBackupApplyRestorePayload }
    | { v: ProtocolVersion; id: RequestId; type: 'cloudBackup:deleteSnapshot'; payload: CloudBackupDeleteSnapshotPayload };

export type ExtResponse =
    | { v: ProtocolVersion; id: RequestId; ok: true; type: ExtRequest['type']; data?: unknown }
    | { v: ProtocolVersion; id: RequestId; ok: false; type: ExtRequest['type']; error: { code: ProtocolErrorCode; message: string } };

const PROTOCOL_ERROR_CODES = new Set<ProtocolErrorCode>([
    'UNKNOWN_TYPE',
    'UNTRUSTED_SENDER',
    'INVALID_REQUEST',
    'INTERNAL_ERROR',
    'QUOTA_EXCEEDED',
    'INVALID_IMPORT',
    'MIGRATION_IN_PROGRESS',
    'NOT_FOUND',
    'INVALID_PATH',
    'CONFLICT',
    'AUTH_REQUIRED',
    'PERMISSION_DENIED',
    'RATE_LIMITED',
    'PROVIDER_UNAVAILABLE',
    'INTEGRITY_MISMATCH',
    'SNAPSHOT_CORRUPTED',
    'SCHEMA_UNSUPPORTED',
    'SOURCE_UNAVAILABLE',
]);

export function isExtResponseForRequest(value: unknown, request: ExtRequest): value is ExtResponse {
    if (typeof value !== 'object' || value === null) return false;
    const response = value as Record<string, unknown>;
    if (response.v !== PROTOCOL_VERSION || response.id !== request.id || response.type !== request.type) return false;
    if (response.ok === true) return true;
    if (response.ok !== false || typeof response.error !== 'object' || response.error === null) return false;
    const error = response.error as Record<string, unknown>;
    return typeof error.code === 'string'
        && PROTOCOL_ERROR_CODES.has(error.code as ProtocolErrorCode)
        && typeof error.message === 'string';
}

export function createRequestId(): RequestId {
    const rand = Math.random().toString(16).slice(2);
    return `req_${Date.now().toString(16)}_${rand}`;
}

function isPromptContext(value: unknown): value is PromptContext {
    return value === 'composer' || value === 'readerComment';
}

function isPromptContexts(value: unknown): value is PromptContext[] {
    return Array.isArray(value) && value.every(isPromptContext);
}

function isOptionalString(value: unknown): boolean {
    return value === undefined || typeof value === 'string';
}

function isOptionalBoolean(value: unknown): boolean {
    return value === undefined || typeof value === 'boolean';
}

function isOptionalNumber(value: unknown): boolean {
    return value === undefined || (typeof value === 'number' && Number.isFinite(value));
}

const REQUEST_TYPES: ReadonlySet<string> = new Set<ExtRequest['type']>([
    'ping',
    'content:ready',
    'ui:toggle_toolbar',
    'annotationPanel:get', 'annotationPanel:set',
    'readerSession:create',
    'readerSession:get',
    'readerSession:refresh',
    'readerSession:draft',
    'readerSession:beforeSend',
    'readerSession:send',
    'readerSession:locate',
    'readerSession:close',
    'readerSession:assets',
    'readerSession:releaseAssets',
    'markLibrary:get', 'markLibrary:mutate',
    'highlights:list', 'highlights:create', 'highlights:update', 'highlights:remove',
    'annotations:list',
    'annotations:draftRead',
    'annotations:draftWrite',
    'annotations:draftRemove',
    'annotations:create',
    'annotations:update',
    'annotations:remove',
    'annotations:navigate',
    'annotations:focus',
    'prompts:list',
    'prompts:save',
    'prompts:delete',
    'prompts:restoreDefaults',
    'prompts:reorder',
    'prompts:recordUse',
    'settings:getAll',
    'settings:getCategory',
    'settings:setCategory',
    'settings:reset',
    'settings:export', 'settings:previewImport', 'settings:applyImport', 'settings:getRecovery',
    'bookmarks:list',
    'bookmarks:positions',
    'bookmarks:save',
    'bookmarks:remove',
    'bookmarks:page:save',
    'bookmarks:page:remove',
    'bookmarks:page:status',
    'bookmarks:bulkRemove',
    'bookmarks:bulkMove',
    'bookmarks:export',
    'bookmarks:exportSelected',
    'bookmarks:import',
    'bookmarks:repair',
    'bookmarks:folders:list',
    'bookmarks:folders:create',
    'bookmarks:folders:delete',
    'bookmarks:folders:rename',
    'bookmarks:folders:move',
    'bookmarks:storageUsage',
    'bookmarks:uiState:get',
    'bookmarks:uiState:set',
    'bookmarks:changelogNotice:get',
    'bookmarks:changelogNotice:ack',
    'cloudBackup:status',
    'cloudBackup:diagnostics',
    'cloudBackup:connect',
    'cloudBackup:disconnect',
    'cloudBackup:backupNow',
    'cloudBackup:listSnapshots',
    'cloudBackup:previewRestore',
    'cloudBackup:applyRestore',
    'cloudBackup:deleteSnapshot',
]);

export function isExtRequest(value: unknown): value is ExtRequest {
    if (typeof value !== 'object' || value === null) return false;
    const rec = value as Record<string, unknown>;
    if (rec.v !== PROTOCOL_VERSION) return false;
    if (typeof rec.id !== 'string' || rec.id.length < 6) return false;
    const type = rec.type;
    if (typeof type !== 'string') return false;

    if (!REQUEST_TYPES.has(type)) return false;
    if (type === 'bookmarks:bulkRemove' || type === 'bookmarks:bulkMove' || type === 'bookmarks:exportSelected'
        || type === 'bookmarks:save' || type === 'bookmarks:page:save') {
        const payload = rec.payload as BookmarksBatch & BookmarksSavePayload | undefined;
        if (!payload || typeof payload !== 'object') return false;
        if (type !== 'bookmarks:save' && type !== 'bookmarks:page:save' && !Array.isArray(payload.items)) return false;
        if (payload.expectedSelectionHash === undefined) return true;
        return (type !== 'bookmarks:save' || payload.options?.updateExisting === true)
            && typeof payload.expectedSelectionHash === 'string' && /^sha256:[0-9a-f]{64}$/.test(payload.expectedSelectionHash);
    }
    if (type === 'cloudBackup:applyRestore') {
        const payload = rec.payload as Record<string, unknown> | undefined;
        return !!payload && payload.provider === 'googleDrive'
            && typeof payload.snapshotId === 'string' && payload.snapshotId.trim().length > 0
            && (payload.strategy === 'safeMerge' || payload.strategy === 'replaceLocal')
            && typeof payload.payloadHash === 'string' && /^sha256:[0-9a-f]{64}$/.test(payload.payloadHash);
    }
    if (type === 'content:ready') {
        const payload = rec.payload;
        if (typeof payload !== 'object' || payload === null) return false;
        const readyPayload = payload as Record<string, unknown>;
        return (
            readyPayload.platform === 'chatgpt'
            || readyPayload.platform === 'gemini'
            || readyPayload.platform === 'claude'
            || readyPayload.platform === 'deepseek'
        )
            && typeof readyPayload.url === 'string'
            && readyPayload.url.trim().length > 0;
    }

    if (type === 'annotationPanel:get') return rec.payload === undefined;
    if (type === 'annotationPanel:set') return isAnnotationPanelState(rec.payload);

    if (type.startsWith('readerSession:')) {
        const payload = rec.payload;
        if (typeof payload !== 'object' || payload === null) return false;
        const sessionPayload = payload as Record<string, unknown>;
        if (type === 'readerSession:create') {
            return isReaderSessionSnapshot(sessionPayload.snapshot);
        }
        if (typeof sessionPayload.sessionId !== 'string' || sessionPayload.sessionId.trim().length === 0) return false;
        if (type === 'readerSession:assets') {
            return sessionPayload.version === 1 && typeof sessionPayload.itemId === 'string'
                && sessionPayload.itemId.trim().length > 0 && sessionPayload.itemId.length <= 512
                && Array.isArray(sessionPayload.blockVersions) && sessionPayload.blockVersions.length <= 128
                && sessionPayload.blockVersions.every(version => version && typeof version === 'object'
                    && typeof version.blockId === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,255}$/.test(version.blockId)
                    && typeof version.visualDigest === 'string' && /^[A-Za-z0-9._-]{1,256}$/.test(version.visualDigest))
                && new Set(sessionPayload.blockVersions.map(version => version.blockId)).size === sessionPayload.blockVersions.length
                && (sessionPayload.leaseId === undefined || (typeof sessionPayload.leaseId === 'string'
                    && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,511}$/.test(sessionPayload.leaseId)));
        }
        if (type === 'readerSession:releaseAssets') {
            return sessionPayload.version === 1 && (sessionPayload.leaseId === undefined
                || (typeof sessionPayload.leaseId === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,511}$/.test(sessionPayload.leaseId)));
        }
        if (type === 'readerSession:draft' && sessionPayload.text !== undefined) {
            return typeof sessionPayload.text === 'string';
        }
        if (type === 'readerSession:send') {
            return typeof sessionPayload.text === 'string';
        }
        if (type === 'readerSession:locate') {
            return (sessionPayload.position === undefined || typeof sessionPayload.position === 'number' || typeof sessionPayload.messageId === 'string' || sessionPayload.messageId === null)
                && (sessionPayload.documentKey === undefined || (typeof sessionPayload.documentKey === 'string' && sessionPayload.documentKey.trim().length > 0));
        }
        return true;
    }

    if (type === 'markLibrary:get') return true;
    if (type === 'markLibrary:mutate') {
        const p = rec.payload as Record<string, unknown> | undefined;
        return !!p && Number.isSafeInteger(p.expectedRevision) && (p.expectedRevision as number) >= 0 && isMarkLibraryOperation(p.operation);
    }
    if (type.startsWith('highlights:')) {
        const p = (value as { payload?: Record<string, unknown> }).payload;
        if (type === 'highlights:list') return p === undefined || (!!p && typeof p === 'object' && (p.document === undefined || isReaderAnnotationDocument(p.document)));
        if (!p || !isReaderAnnotationDocument(p.document)) return false;
        if (type !== 'highlights:create' && !(typeof p.expectedRevision === 'number' && Number.isInteger(p.expectedRevision) && p.expectedRevision > 0)) return false;
        return type === 'highlights:remove' ? typeof p.highlightId === 'string' && p.highlightId.trim().length > 0 : isHighlightRecord(p.highlight);
    }
    if (type.startsWith('annotations:')) {
        const payload = rec.payload;
        if (type === 'annotations:draftRead' || type === 'annotations:draftWrite' || type === 'annotations:draftRemove') {
            if (typeof payload !== 'object' || payload === null) return false;
            const draft = payload as Record<string, unknown>;
            return isAnnotationDraftIdentity(draft.identity)
                && (type === 'annotations:draftRead' || (Number.isInteger(draft.expectedRevision) && (draft.expectedRevision as number) >= 0))
                && (type !== 'annotations:draftWrite' || typeof draft.text === 'string');
        }
        if (type === 'annotations:list') {
            if (payload === undefined) return true;
            if (typeof payload !== 'object' || payload === null) return false;
            const listPayload = payload as Record<string, unknown>;
            return listPayload.document === undefined || isReaderAnnotationDocument(listPayload.document);
        }
        if (typeof payload !== 'object' || payload === null) return false;
        const annotationPayload = payload as Record<string, unknown>;
        if (!isReaderAnnotationDocument(annotationPayload.document)) return false;
        if (type === 'annotations:remove') {
            return typeof annotationPayload.annotationId === 'string'
                && annotationPayload.annotationId.trim().length > 0
                && (annotationPayload.expectedRevision === undefined
                    || (typeof annotationPayload.expectedRevision === 'number' && Number.isInteger(annotationPayload.expectedRevision) && annotationPayload.expectedRevision > 0));
        }
        if (type === 'annotations:navigate' || type === 'annotations:focus') {
            return typeof annotationPayload.annotationId === 'string' && annotationPayload.annotationId.trim().length > 0
                && (annotationPayload.assistantMessageId === undefined
                    || (typeof annotationPayload.assistantMessageId === 'string' && annotationPayload.assistantMessageId.trim().length > 0));
        }
        if (!isReaderAnnotationRecord(annotationPayload.annotation)) return false;
        if (type === 'annotations:update') {
            return typeof annotationPayload.expectedRevision === 'number'
                && Number.isInteger(annotationPayload.expectedRevision)
                && annotationPayload.expectedRevision > 0;
        }
        return true;
    }

    if (type === 'prompts:restoreDefaults') {
        return rec.payload === undefined;
    }

    if (type.startsWith('prompts:')) {
        const payload = rec.payload;
        if (type === 'prompts:list') {
            if (payload === undefined) return true;
            if (typeof payload !== 'object' || payload === null) return false;
            const listPayload = payload as Record<string, unknown>;
            return (
                (listPayload.context === undefined || listPayload.context === 'all' || isPromptContext(listPayload.context))
                && isOptionalString(listPayload.query)
                && isOptionalBoolean(listPayload.includeDisabled)
            );
        }

        if (typeof payload !== 'object' || payload === null) return false;
        const promptPayload = payload as Record<string, unknown>;
        if (type === 'prompts:delete') {
            return typeof promptPayload.id === 'string' && promptPayload.id.trim().length > 0
                && (promptPayload.expectedUpdatedAt === undefined
                    || (typeof promptPayload.expectedUpdatedAt === 'number' && Number.isFinite(promptPayload.expectedUpdatedAt) && promptPayload.expectedUpdatedAt >= 0));
        }
        if (type === 'prompts:reorder') {
            return Array.isArray(promptPayload.ids)
                && promptPayload.ids.length > 0
                && promptPayload.ids.every((id) => typeof id === 'string' && id.trim().length > 0);
        }
        if (type === 'prompts:recordUse') {
            return (
                typeof promptPayload.id === 'string'
                && promptPayload.id.trim().length > 0
                && isOptionalNumber(promptPayload.usedAt)
            );
        }
        if (type === 'prompts:save') {
            const prompt = promptPayload.prompt;
            if (typeof prompt !== 'object' || prompt === null) return false;
            const promptRecord = prompt as Record<string, unknown>;
            return (
                isOptionalString(promptRecord.id)
                && isOptionalString(promptRecord.title)
                && typeof promptRecord.content === 'string'
                && isOptionalString(promptRecord.triggerText)
                && isOptionalBoolean(promptRecord.favorite)
                && isOptionalBoolean(promptRecord.enabled)
                && (promptRecord.contexts === undefined || isPromptContexts(promptRecord.contexts))
                && isOptionalNumber(promptRecord.createdAt)
                && isOptionalNumber(promptRecord.updatedAt)
                && (promptRecord.lastUsedAt === null || isOptionalNumber(promptRecord.lastUsedAt))
            );
        }
    }

    return true;
}
