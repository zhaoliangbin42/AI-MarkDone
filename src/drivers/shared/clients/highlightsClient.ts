import { createRequestId, PROTOCOL_VERSION, type ExtRequest } from '../../../contracts/protocol';
import { HIGHLIGHT_STORAGE_PREFIX, highlightStorageKey, isHighlightEntry, type HighlightEntry, type HighlightRecord } from '../../../contracts/highlights';
import type { ReaderAnnotationDocument } from '../../../contracts/readerAnnotations';
import { browser } from '../browser';
import { DocumentStorageReads } from './documentStorageReads';
import { createInvalidResponseClientFailure, requestRuntimeClient, unwrapRuntimeClientResult } from './clientResult';

async function call(type: ExtRequest['type'], payload?: unknown): Promise<unknown> {
    return unwrapRuntimeClientResult(await requestRuntimeClient({v: PROTOCOL_VERSION, id: createRequestId(), type, payload} as ExtRequest));
}
function invalid(): never { return unwrapRuntimeClientResult(createInvalidResponseClientFailure('Invalid highlight response')); }

const documentReads = new DocumentStorageReads<HighlightEntry[]>();

async function listHighlights(document?: ReaderAnnotationDocument): Promise<HighlightEntry[]> {
    const data = await call('highlights:list', document ? {document} : undefined) as {entries?: unknown};
    if (!Array.isArray(data?.entries) || !data.entries.every(isHighlightEntry)) return invalid();
    return data.entries;
}

function subscribeToStorage(onChanged: () => void): () => void {
    const events = browser?.storage?.onChanged;
    if (!events) return () => undefined;
    const listener = (changes: Record<string, unknown>, area: string) => {
        if (area !== 'local') return;
        const matched = Object.keys(changes).some(k => k.startsWith(HIGHLIGHT_STORAGE_PREFIX));
        if (matched) onChanged();
    };
    events.addListener(listener);
    return () => events.removeListener(listener);
}

export const highlightsClient = {
    async list(document?: ReaderAnnotationDocument): Promise<HighlightEntry[]> {
        return document
            ? documentReads.read(highlightStorageKey(document), () => listHighlights(document))
            : listHighlights();
    },
    async create(document: ReaderAnnotationDocument, highlight: HighlightRecord): Promise<HighlightEntry> {
        const data = await call('highlights:create', {document, highlight});
        if (!isHighlightEntry(data)) return invalid();
        documentReads.invalidate(highlightStorageKey(document));
        return data;
    },
    async update(document: ReaderAnnotationDocument, highlight: HighlightRecord, expectedRevision: number): Promise<HighlightEntry> {
        const data = await call('highlights:update', {document, highlight, expectedRevision});
        if (!isHighlightEntry(data)) return invalid();
        documentReads.invalidate(highlightStorageKey(document));
        return data;
    },
    async remove(document: ReaderAnnotationDocument, highlightId: string, expectedRevision: number): Promise<void> {
        const data = await call('highlights:remove', {document, highlightId, expectedRevision}) as {deleted?: boolean; highlightId?: string};
        if (data?.deleted !== true || data.highlightId !== highlightId) invalid();
        documentReads.invalidate(highlightStorageKey(document));
    },
    subscribe(onChanged: () => void, document?: ReaderAnnotationDocument): () => void {
        return document
            ? documentReads.subscribe(highlightStorageKey(document), onChanged)
            : subscribeToStorage(onChanged);
    },
};
