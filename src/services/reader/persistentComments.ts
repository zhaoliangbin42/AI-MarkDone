import {
    readerAnnotationDocumentKey,
    type ReaderAnnotationDocument,
    type ReaderAnnotationListEntry,
    type ReaderAnnotationRecord,
    type ReaderAnnotationTarget,
} from '../../contracts/readerAnnotations';
import { fromReaderAnnotationRecord, toReaderAnnotationRecord, type ReaderCommentRecord } from './commentSession';

type AnnotationResult<T> = { ok: true; data: T } | { ok: false; message: string; errorCode?: string };
type MutationResult = Promise<AnnotationResult<{ annotation?: ReaderAnnotationRecord; deleted?: boolean }>>;

export type PersistentAnnotationClient = {
    list(document?: ReaderAnnotationDocument): Promise<AnnotationResult<{ entries: ReaderAnnotationListEntry[] }>>;
    create(document: ReaderAnnotationDocument, annotation: ReaderAnnotationRecord): MutationResult;
    update(document: ReaderAnnotationDocument, annotation: ReaderAnnotationRecord, revision: number): MutationResult;
    remove(document: ReaderAnnotationDocument, id: string, revision?: number): MutationResult;
};

export class PersistentComments {
    private readonly records = new Map<string, ReaderCommentRecord[]>();
    private documentKey: string | null = null;
    private scope = 0;
    private loadRequest = 0;

    constructor(private readonly client: PersistentAnnotationClient) {}

    bind(document: ReaderAnnotationDocument | null): void {
        this.documentKey = document ? readerAnnotationDocumentKey(document) : null;
        this.scope++;
        this.records.clear();
    }

    forItem(itemId: string): ReaderCommentRecord[] {
        return this.records.get(itemId) ?? [];
    }

    all(): ReaderCommentRecord[] {
        return [...this.records.values()].flat();
    }

    async load(document: ReaderAnnotationDocument): Promise<'ready' | 'stale' | { error: string }> {
        const key = readerAnnotationDocumentKey(document);
        if (this.documentKey !== key) return 'stale';
        const scope = this.scope;
        const request = ++this.loadRequest;
        const result = await this.client.list(document);
        if (scope !== this.scope || request !== this.loadRequest) return 'stale';
        if (!result.ok) return { error: result.message };
        this.records.clear();
        for (const entry of result.data?.entries ?? []) {
            if (readerAnnotationDocumentKey(entry.document) !== key) continue;
            const record = fromReaderAnnotationRecord(entry.annotation, entry.document);
            const bucket = this.records.get(record.itemId);
            if (bucket) bucket.push(record);
            else this.records.set(record.itemId, [record]);
        }
        return 'ready';
    }

    async save(
        document: ReaderAnnotationDocument,
        record: ReaderCommentRecord,
        target: ReaderAnnotationTarget,
        operation: 'create' | 'update',
    ): Promise<{ record: ReaderCommentRecord; applied: boolean }> {
        const scope = this.scope;
        const annotation = toReaderAnnotationRecord(record, target);
        const revision = record.revision;
        if (operation === 'update' && revision === undefined) throw new Error('Missing annotation revision');
        const result = operation === 'update'
            ? await this.client.update(document, annotation, revision!)
            : await this.client.create(document, annotation);
        if (!result.ok || !result.data?.annotation) {
            const action = operation === 'create' ? 'save' : 'update';
            throw new Error(result.ok ? `Annotation ${action} returned no annotation` : result.message);
        }
        const saved = fromReaderAnnotationRecord(result.data.annotation, document);
        const applied = scope === this.scope && this.documentKey === readerAnnotationDocumentKey(document);
        if (applied) {
            const bucket = this.forItem(saved.itemId);
            const index = bucket.findIndex(entry => entry.id === saved.id);
            if (index < 0) bucket.push({ ...saved });
            else if ((bucket[index]!.revision ?? 0) <= (saved.revision ?? 0)) bucket[index] = { ...saved };
            this.records.set(saved.itemId, bucket);
        }
        return { record: saved, applied };
    }

    async remove(
        document: ReaderAnnotationDocument,
        record: ReaderCommentRecord,
        options: { allowMissing?: boolean } = {},
    ): Promise<void> {
        const scope = this.scope;
        const result = await this.client.remove(document, record.id, record.revision);
        if (!result.ok && !(options.allowMissing && result.errorCode === 'NOT_FOUND')) throw new Error(result.message);
        if (scope === this.scope && this.documentKey === readerAnnotationDocumentKey(document)) this.removeFromView(record);
    }

    private removeFromView(record: ReaderCommentRecord): void {
        const records = this.forItem(record.itemId).filter(entry => entry.id !== record.id);
        if (records.length) this.records.set(record.itemId, records);
        else this.records.delete(record.itemId);
    }
}
