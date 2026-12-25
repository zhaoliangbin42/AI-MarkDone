import { createRequestId, PROTOCOL_VERSION } from '../../../contracts/protocol';
import type {
    ReaderAnnotationDocument,
    ReaderAnnotationListEntry,
    ReaderAnnotationRecord,
} from '../../../contracts/readerAnnotations';
import type { ExtRequest } from '../../../contracts/protocol';
import { requestRuntimeClient, type RuntimeClientResult } from './clientResult';
import { DocumentStorageReads } from './documentStorageReads';
import { readerAnnotationStorageKey } from '../../../contracts/readerAnnotations';

export type ReaderAnnotationResult<T> = RuntimeClientResult<T>;

async function call<T extends ExtRequest['type']>(type: T, payload?: unknown): Promise<ReaderAnnotationResult<any>> {
    const request = {
        v: PROTOCOL_VERSION,
        id: createRequestId(),
        type,
        ...(payload === undefined ? {} : { payload }),
    } as ExtRequest;
    return requestRuntimeClient(request);
}

export type ReaderAnnotationListResponse = { entries: ReaderAnnotationListEntry[] };
export type ReaderAnnotationMutationResponse = {
    annotation?: ReaderAnnotationRecord;
    document?: ReaderAnnotationDocument;
    deleted?: boolean;
    annotationId?: string;
};

const documentReads = new DocumentStorageReads<ReaderAnnotationResult<ReaderAnnotationListResponse>>();

export function subscribeReaderAnnotationChanges(document: ReaderAnnotationDocument, onChanged: () => void): () => void {
    return documentReads.subscribe(readerAnnotationStorageKey(document), onChanged);
}

async function mutate(
    type: 'annotations:create' | 'annotations:update' | 'annotations:remove',
    document: ReaderAnnotationDocument,
    patch: { annotation?: ReaderAnnotationRecord; annotationId?: string; expectedRevision?: number },
): Promise<ReaderAnnotationResult<ReaderAnnotationMutationResponse>> {
    try {
        return await call(type, { document, ...patch });
    } finally {
        documentReads.invalidate(readerAnnotationStorageKey(document));
    }
}

export const readerAnnotationsClient = {
    async list(document?: ReaderAnnotationDocument): Promise<ReaderAnnotationResult<ReaderAnnotationListResponse>> {
        return document
            ? documentReads.read(readerAnnotationStorageKey(document), () => call('annotations:list', { document }))
            : call('annotations:list');
    },
    async create(document: ReaderAnnotationDocument, annotation: ReaderAnnotationRecord): Promise<ReaderAnnotationResult<ReaderAnnotationMutationResponse>> {
        return mutate('annotations:create', document, { annotation });
    },
    async update(document: ReaderAnnotationDocument, annotation: ReaderAnnotationRecord, expectedRevision: number): Promise<ReaderAnnotationResult<ReaderAnnotationMutationResponse>> {
        return mutate('annotations:update', document, { annotation, expectedRevision });
    },
    async remove(document: ReaderAnnotationDocument, annotationId: string, expectedRevision?: number): Promise<ReaderAnnotationResult<ReaderAnnotationMutationResponse>> {
        return mutate('annotations:remove', document, { annotationId, ...(expectedRevision === undefined ? {} : { expectedRevision }) });
    },
    async navigate(document: ReaderAnnotationDocument, annotationId: string): Promise<ReaderAnnotationResult<{ tabId: number }>> {
        return call('annotations:navigate', { document, annotationId });
    },
};
