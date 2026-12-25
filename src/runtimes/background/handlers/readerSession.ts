import { backgroundStorageQueue } from '../../../drivers/background/storage/asyncQueue';
import { getChatGPTConversationId } from '../../../contracts/chatgptConversationId';
import { createConversationDocumentKeyV1, isConversationDocumentRefV1 } from '../../../contracts/conversationContent';
import { isChatGPTPageUrl } from '../../../contracts/chatgptHosts';
import {
    PROTOCOL_VERSION,
    createRequestId,
    type ExtRequest,
    type ExtResponse,
    type ProtocolErrorCode,
    type ReaderSessionSnapshot,
    isReaderSessionRichContentWithinBudget,
    isReaderSessionSnapshot,
} from '../../../contracts/protocol';
import { backgroundBrowser } from '../../../drivers/background/browserOperations';
import { browser, browserCompat } from '../../../drivers/shared/browser';
import { isRichBlocksV1 } from '../../../contracts/richContent';
import { readReaderSessionAssetResult, matchesReaderRichBlockVersions } from '../../../services/reader/readerRichAssetProtocol';

const STORAGE_KEY = 'aimd:readerSessions:v1';
// A newly opened tab can request its snapshot before tabs.create returns its ID.
const pendingSessionBindings = new Map<string, Promise<void>>();

type ReaderSessionRecord = {
    sessionId: string;
    sourceTabId: number;
    readerTabId: number | null;
    sourceUrl: string;
    createdAt: number;
    updatedAt: number;
    snapshot: ReaderSessionSnapshot;
};

type ReaderSessionStore = Record<string, ReaderSessionRecord>;

function getReaderSourceDocumentKey(record: ReaderSessionRecord): string | null {
    const conversationId = getChatGPTConversationId(record.sourceUrl);
    if (conversationId) return createConversationDocumentKeyV1('chatgpt', conversationId);
    if (!isChatGPTPageUrl(record.sourceUrl)) return null;
    const sourceUrl = new URL(record.sourceUrl);
    if (sourceUrl.protocol !== 'https:' || sourceUrl.username || sourceUrl.password || sourceUrl.port) return null;

    const annotationDocument = record.snapshot.annotationDocument;
    if (annotationDocument && annotationDocument.platform !== 'chatgpt') return null;
    const keys = new Set([
        annotationDocument?.conversationId,
        ...record.snapshot.items.map(item => item.meta?.documentKey),
    ].filter(key => key !== undefined));
    if (keys.size !== 1) return null;
    const key = [...keys][0];
    return isConversationDocumentRefV1({ key, platformId: 'chatgpt', identityKind: 'page', conversationId: null })
        ? key! : null;
}

function ok(request: ExtRequest, data?: unknown): ExtResponse {
    return { v: PROTOCOL_VERSION, id: request.id, ok: true, type: request.type, data };
}

function errorResponse(request: ExtRequest, code: ProtocolErrorCode, message: string): ExtResponse {
    return {
        v: PROTOCOL_VERSION,
        id: request.id,
        ok: false,
        type: request.type,
        error: { code, message },
    };
}

function createSessionId(): string {
    const rand = Math.random().toString(16).slice(2);
    return `reader_${Date.now().toString(16)}_${rand}`;
}

function getStorageArea(): any | null {
    const storage = (browser as any).storage;
    return storage?.session ?? null;
}

function hasSessionStorageArea(): boolean {
    const area = getStorageArea();
    return Boolean(area?.get && area?.set);
}

async function readStore(): Promise<ReaderSessionStore> {
    const area = getStorageArea();
    if (!area?.get) return {};
    const result = await area.get(STORAGE_KEY);
    const value = result?.[STORAGE_KEY];
    return value && typeof value === 'object' ? value as ReaderSessionStore : {};
}

async function writeStore(store: ReaderSessionStore): Promise<void> {
    const area = getStorageArea();
    if (!area?.set) return;
    await area.set({ [STORAGE_KEY]: store });
}

async function upsertSession(record: ReaderSessionRecord): Promise<void> {
    await backgroundStorageQueue.enqueue(async () => {
        const store = await readStore();
        store[record.sessionId] = record;
        await writeStore(store);
    });
}

async function updateExistingSession(record: ReaderSessionRecord, expectedUpdatedAt: number): Promise<boolean> {
    return backgroundStorageQueue.enqueue(async () => {
        const store = await readStore();
        const current = store[record.sessionId];
        if (!current || current.updatedAt !== expectedUpdatedAt) return false;
        store[record.sessionId] = record;
        await writeStore(store);
        return true;
    });
}

async function removeSession(sessionId: string): Promise<ReaderSessionRecord | null> {
    return backgroundStorageQueue.enqueue(async () => {
        const store = await readStore();
        const record = store[sessionId] ?? null;
        delete store[sessionId];
        await writeStore(store);
        return record;
    });
}

async function findSessionsByTab(tabId: number): Promise<ReaderSessionRecord[]> {
    const store = await readStore();
    return Object.values(store).filter((record) => record.sourceTabId === tabId || record.readerTabId === tabId);
}

function getRuntimeUrl(path: string): string {
    return browserCompat.runtime?.getURL?.(path) ?? path;
}

async function createReaderTab(sessionId: string): Promise<number | null> {
    const url = getRuntimeUrl(`reader.html#sessionId=${encodeURIComponent(sessionId)}`);
    try {
        return await backgroundBrowser.createTab(url);
    } catch {
        return null;
    }
}

async function removeTab(tabId: number): Promise<void> {
    try {
        await backgroundBrowser.closeTab(tabId);
    } catch {
        // Tab closure is best effort; it may already be gone.
    }
}

async function activateTab(tabId: number): Promise<void> {
    try {
        await backgroundBrowser.activateTab(tabId);
    } catch {
        // Activation is a convenience for locate; routing can still succeed if it fails.
    }
}

async function sendSourceTabMessage(sourceTabId: number, request: ExtRequest): Promise<ExtResponse> {
    try {
        return await backgroundBrowser.requestTab(sourceTabId, request);
    } catch (error) {
        return errorResponse(request, 'SOURCE_UNAVAILABLE',
            error instanceof Error ? error.message : 'Source tab is unavailable');
    }
}

function getSenderTabId(sender: any): number | null {
    return typeof sender?.tab?.id === 'number' ? sender.tab.id : null;
}

function ensureReaderSender(request: ExtRequest, record: ReaderSessionRecord, senderTabId: number | null): ExtResponse | null {
    if (senderTabId === null || record.readerTabId !== senderTabId) {
        return errorResponse(request, 'PERMISSION_DENIED', 'Reader session sender does not match the detached reader tab');
    }
    return null;
}

export async function handleReaderSessionRequest(request: ExtRequest, sender: any): Promise<{ response: ExtResponse } | null> {
    if (!request.type.startsWith('readerSession:')) return null;

    if (request.type === 'readerSession:create') {
        if (!isReaderSessionRichContentWithinBudget(request.payload.snapshot)) {
            return { response: errorResponse(request, 'SOURCE_UNAVAILABLE', 'Detached Reader rich content metadata exceeds the session budget') };
        }
        if (!hasSessionStorageArea()) {
            return { response: errorResponse(request, 'SOURCE_UNAVAILABLE', 'Detached Reader requires extension session storage') };
        }
        const sourceTabId = getSenderTabId(sender);
        if (sourceTabId === null) {
            return { response: errorResponse(request, 'PERMISSION_DENIED', 'Reader session requires a source tab') };
        }
        const sessionId = createSessionId();
        const record: ReaderSessionRecord = {
            sessionId,
            sourceTabId,
            readerTabId: null,
            sourceUrl: request.payload.snapshot.sourceUrl,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            snapshot: request.payload.snapshot,
        };
        let releaseBinding!: () => void;
        pendingSessionBindings.set(sessionId, new Promise<void>(resolve => { releaseBinding = resolve; }));
        try {
            await upsertSession(record);
            const readerTabId = await createReaderTab(sessionId);
            if (readerTabId === null) {
                await removeSession(sessionId);
                return { response: errorResponse(request, 'SOURCE_UNAVAILABLE', 'Unable to open detached reader tab') };
            }
            const boundRecord = { ...record, readerTabId, updatedAt: Math.max(Date.now(), record.updatedAt + 1) };
            if (!await updateExistingSession(boundRecord, record.updatedAt)) {
                await removeTab(readerTabId);
                return { response: errorResponse(request, 'SOURCE_UNAVAILABLE', 'Reader source closed during tab registration') };
            }
            return { response: ok(request, { sessionId, readerTabId }) };
        } finally {
            pendingSessionBindings.delete(sessionId);
            releaseBinding();
        }
    }

    const sessionId = (request as Extract<ExtRequest, { payload: { sessionId: string } }>).payload.sessionId;
    await pendingSessionBindings.get(sessionId);
    const store = await readStore();
    const record = store[sessionId] ?? null;
    if (!record) return { response: errorResponse(request, 'NOT_FOUND', 'Reader session not found') };

    if (request.type === 'readerSession:get') {
        if (record.readerTabId === null) {
            return { response: errorResponse(request, 'SOURCE_UNAVAILABLE', 'Reader tab registration did not complete') };
        }
        const senderTabId = getSenderTabId(sender);
        const senderError = ensureReaderSender(request, record, senderTabId);
        if (senderError) return { response: senderError };
        return { response: ok(request, { session: record }) };
    }

    if (request.type === 'readerSession:close') {
        const senderTabId = getSenderTabId(sender);
        if (senderTabId !== record.readerTabId && senderTabId !== record.sourceTabId) {
            return { response: errorResponse(request, 'PERMISSION_DENIED', 'Reader session sender does not match this session') };
        }
        await sendSourceTabMessage(record.sourceTabId, { v: PROTOCOL_VERSION, id: createRequestId(), type: 'readerSession:releaseAssets', payload: { version: 1, sessionId } });
        await removeSession(sessionId);
        return { response: ok(request, { closed: true }) };
    }

    const senderError = ensureReaderSender(request, record, getSenderTabId(sender));
    if (senderError) return { response: senderError };

    if (request.type === 'readerSession:locate' || request.type === 'readerSession:send') {
        await activateTab(record.sourceTabId);
    }

    let forwarded: ExtRequest = { ...request, id: createRequestId() } as ExtRequest;
    if (request.type === 'readerSession:locate') {
        const documentKey = getReaderSourceDocumentKey(record);
        if (!documentKey) return { response: errorResponse(request, 'SOURCE_UNAVAILABLE', 'Reader source conversation is unavailable') };
        forwarded = { ...request, id: createRequestId(), payload: { ...request.payload, documentKey } };
    }
    if (request.type === 'readerSession:assets') {
        const matches = record.snapshot.items.filter(item => item.id === request.payload.itemId);
        if (matches.length !== 1 || !isRichBlocksV1(matches[0]!.richBlocks ?? [])
            || !matchesReaderRichBlockVersions(matches[0]!.richBlocks ?? [], request.payload.blockVersions)) {
            return { response: errorResponse(request, 'INVALID_REQUEST', 'Reader item is missing or ambiguous') };
        }
        forwarded = { ...request, id: createRequestId(), payload: {
            version: 1, sessionId, itemId: matches[0]!.id, leaseId: request.payload.leaseId,
            blockVersions: request.payload.blockVersions,
            sourceItem: matches[0]!, sourceUrl: record.snapshot.sourceUrl,
        } };
    }
    const sourceResponse = await sendSourceTabMessage(record.sourceTabId, forwarded);
    if (request.type === 'readerSession:assets' && sourceResponse.ok) {
        const current = (await readStore())[sessionId];
        const currentItems = current?.snapshot.items.filter(item => item.id === request.payload.itemId) ?? [];
        if (!current || current.sourceTabId !== record.sourceTabId || current.readerTabId !== record.readerTabId
            || currentItems.length !== 1 || !matchesReaderRichBlockVersions(currentItems[0]!.richBlocks ?? [], request.payload.blockVersions)) {
            const responseLeaseId = sourceResponse.data && typeof sourceResponse.data === 'object'
                ? (sourceResponse.data as { leaseId?: unknown }).leaseId : undefined;
            const leaseId = request.payload.leaseId ?? (typeof responseLeaseId === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,511}$/.test(responseLeaseId) ? responseLeaseId : undefined);
            await sendSourceTabMessage(record.sourceTabId, { v: PROTOCOL_VERSION, id: createRequestId(), type: 'readerSession:releaseAssets', payload: { version: 1, sessionId, ...(leaseId ? { leaseId } : {}) } });
            return { response: errorResponse(request, 'SOURCE_UNAVAILABLE', 'Reader session changed during asset preparation') };
        }
        const item = record.snapshot.items.find(item => item.id === request.payload.itemId)!;
        const result = readReaderSessionAssetResult(sourceResponse.data, item.richBlocks ?? [], getRuntimeUrl(''), request.payload.leaseId);
        if (!result) {
            if (request.payload.leaseId) await sendSourceTabMessage(record.sourceTabId, { v: PROTOCOL_VERSION, id: createRequestId(), type: 'readerSession:releaseAssets', payload: { version: 1, sessionId, leaseId: request.payload.leaseId } });
            return { response: errorResponse(request, 'INVALID_REQUEST', 'Invalid Reader asset response') };
        }
        return { response: ok(request, result) };
    }
    if (request.type === 'readerSession:refresh' && sourceResponse.ok) {
        const snapshot = (sourceResponse.data as { snapshot?: unknown } | null)?.snapshot;
        if (!isReaderSessionSnapshot(snapshot)) {
            return { response: errorResponse(request, 'SOURCE_UNAVAILABLE', 'Reader source returned an invalid snapshot') };
        }
        const refreshed = { ...record, snapshot, sourceUrl: snapshot.sourceUrl, updatedAt: Math.max(Date.now(), record.updatedAt + 1) };
        if (!await updateExistingSession(refreshed, record.updatedAt)) {
            return { response: errorResponse(request, 'SOURCE_UNAVAILABLE', 'Reader session changed during refresh') };
        }
        return { response: ok(request, { session: refreshed }) };
    }
    if (!sourceResponse.ok) {
        return {
            response: errorResponse(request, sourceResponse.error.code, sourceResponse.error.message),
        };
    }
    return { response: ok(request, sourceResponse.data) };
}

export async function handleReaderSessionTabRemoved(tabId: number): Promise<void> {
    const sessions = await findSessionsByTab(tabId);
    for (const record of sessions) {
        await removeSession(record.sessionId);
        if (record.sourceTabId !== tabId) await sendSourceTabMessage(record.sourceTabId, { v: PROTOCOL_VERSION, id: createRequestId(), type: 'readerSession:releaseAssets', payload: { version: 1, sessionId: record.sessionId } });
        if (record.sourceTabId === tabId && typeof record.readerTabId === 'number') {
            await removeTab(record.readerTabId);
        }
    }
}
