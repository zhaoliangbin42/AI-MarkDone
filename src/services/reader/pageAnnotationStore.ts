import type {
    ReaderAnnotationDocument,
    ReaderAnnotationTarget,
} from '../../contracts/readerAnnotations';
import { readerAnnotationDocumentKey } from '../../contracts/readerAnnotations';
import {
    fromReaderAnnotationRecord,
    sortReaderComments,
    type ReaderCommentRecord,
} from './commentSession';
import type { ReaderCommentSortMode } from '../../core/settings/readerCommentExport';

import { PersistentComments, type PersistentAnnotationClient } from './persistentComments';

export type PageAnnotationClient = PersistentAnnotationClient;

export type PageAnnotationChangeSubscription = (document: ReaderAnnotationDocument, onChanged: () => void) => () => void;

/**
 * Page-scoped annotation collection mirroring the Reader's persistence model
 * (ADR-0006). Durable annotations are written by the background authority;
 * runtime-only annotations are kept in this controller's memory when
 * `persistAnnotations` is off. `create` honors the persistence toggle while
 * `update`/`remove` keep durable records durable even when the toggle is off.
 */
export class PageAnnotationStore {
    private document: ReaderAnnotationDocument | null = null;
    private persistEnabled = false;
    private readonly durable: PersistentComments;
    private runtime = new Map<string, ReaderCommentRecord[]>();
    private loadedDocumentKey: string | null = null;
    private bindingVersion = 0;
    private loadFailure: string | null = null;
    private unsubscribeChanges: (() => void) | null = null;
    private readonly listeners = new Set<() => void>();
    private readonly client: PageAnnotationClient;
    private readonly subscribeChanges: PageAnnotationChangeSubscription;

    constructor(
        client: PageAnnotationClient,
        subscribeChanges: PageAnnotationChangeSubscription = () => () => undefined,
    ) {
        this.client = client;
        this.durable = new PersistentComments(client);
        this.subscribeChanges = subscribeChanges;
    }

    setPersistEnabled(enabled: boolean): void {
        this.persistEnabled = enabled;
    }

    getDocument(): ReaderAnnotationDocument | null {
        return this.document;
    }

    /** Distinguish a return to the same conversation from the original binding. */
    captureBinding(): () => boolean {
        const version = this.bindingVersion;
        return () => this.bindingVersion === version;
    }

    getLoadFailure(): string | null {
        return this.loadFailure;
    }

    async reload(): Promise<void> {
        const document = this.document;
        if (!document) return;
        await this.loadDurable(document);
        this.emit();
    }

    async bindDocument(document: ReaderAnnotationDocument | null): Promise<void> {
        const nextKey = document ? readerAnnotationDocumentKey(document) : null;
        if (document && nextKey === this.loadedDocumentKey) { this.document = document; return; }
        this.bindingVersion++;
        this.document = document;
        this.loadedDocumentKey = nextKey;
        this.loadFailure = null;
        this.runtime.clear();
        this.durable.bind(document);
        this.unsubscribeChanges?.();
        this.unsubscribeChanges = null;
        if (document) {
            this.unsubscribeChanges = this.subscribeChanges(document, () => {
                void this.loadDurable(document).then(() => this.emit());
            });
            await this.loadDurable(document);
        }
        this.emit();
    }

    listForConversation(sortMode: ReaderCommentSortMode = 'position'): ReaderCommentRecord[] {
        const merged = new Map<string, ReaderCommentRecord>();
        for (const record of this.durable.all()) merged.set(record.id, record);
        for (const bucket of this.runtime.values()) {
            for (const record of bucket) merged.set(record.id, record);
        }
        return sortReaderComments([...merged.values()], sortMode);
    }

    async listAllRecords(): Promise<ReaderCommentRecord[]> {
        const result = await this.client.list();
        if (!result.ok) throw new Error(result.message);
        return (result.data?.entries ?? []).map((entry) => fromReaderAnnotationRecord(entry.annotation, entry.document));
    }

    async create(record: ReaderCommentRecord, target: ReaderAnnotationTarget | null): Promise<ReaderCommentRecord> {
        const document = this.document;
        if (!this.persistEnabled || !document || !target) {
            return this.saveRuntime(record);
        }
        const saved = await this.durable.save(document, record, target, 'create');
        if (saved.applied) this.emit();
        return saved.record;
    }

    async update(record: ReaderCommentRecord, target: ReaderAnnotationTarget | null): Promise<ReaderCommentRecord> {
        const document = this.document;
        if (!document || !target || record.revision === undefined) {
            return this.saveRuntime(record);
        }
        const saved = await this.durable.save(document, record, record.target ?? target, 'update');
        if (saved.applied) this.emit();
        return saved.record;
    }

    async remove(record: ReaderCommentRecord): Promise<void> {
        const isBound = this.captureBinding();
        await this.removeEntry(record);
        if (isBound()) this.emit();
    }

    private async removeEntry(record: ReaderCommentRecord): Promise<void> {
        const document = this.document;
        if (record.document && readerAnnotationDocumentKey(record.document) !== this.loadedDocumentKey) {
            throw new Error('Annotation source changed');
        }
        if (!document || record.revision === undefined) {
            this.removeRuntime(record);
        } else {
            await this.durable.remove(document, record);
        }
    }

    async removeMany(records: ReaderCommentRecord[]): Promise<ReaderCommentRecord[]> {
        const failed: ReaderCommentRecord[] = [];
        const isBound = this.captureBinding();
        for (const record of records) {
            // The background checks durable revisions. Check local edits again
            // here because previous deletes in this batch may have yielded.
            const current = record.revision === undefined
                ? this.runtime.get(record.itemId)?.find(item => item.id === record.id)
                : this.durable.forItem(record.itemId).find(item => item.id === record.id);
            if (!isBound() || (current ? !sameAnnotationVersion(current, record) : record.revision === undefined)) {
                failed.push(record);
                continue;
            }
            try {
                await this.removeEntry(record);
            } catch {
                failed.push(record);
            }
        }
        if (isBound() && failed.length < records.length) this.emit();
        return failed;
    }

    onChange(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    dispose(): void {
        this.bindingVersion++;
        this.unsubscribeChanges?.();
        this.unsubscribeChanges = null;
        this.listeners.clear();
        this.durable.bind(null);
        this.runtime.clear();
        this.document = null;
        this.loadedDocumentKey = null;
        this.loadFailure = null;
    }

    private async loadDurable(document: ReaderAnnotationDocument): Promise<void> {
        const result = await this.durable.load(document);
        if (result !== 'stale') this.loadFailure = result === 'ready' ? null : result.error;
    }

    private saveRuntime(record: ReaderCommentRecord): ReaderCommentRecord {
        const next = { ...record };
        const bucket = this.runtime.get(next.itemId) ?? [];
        const index = bucket.findIndex((entry) => entry.id === next.id);
        if (index >= 0) bucket[index] = next;
        else bucket.push(next);
        this.runtime.set(next.itemId, bucket);
        this.emit();
        return next;
    }

    private removeRuntime(record: ReaderCommentRecord): void {
        const bucket = this.runtime.get(record.itemId) ?? [];
        const next = bucket.filter((entry) => entry.id !== record.id);
        if (next.length > 0) this.runtime.set(record.itemId, next);
        else this.runtime.delete(record.itemId);
    }

    private emit(): void {
        for (const listener of this.listeners) listener();
    }
}

export function sameAnnotationVersion(left: ReaderCommentRecord, right: ReaderCommentRecord): boolean {
    return left.id === right.id && left.itemId === right.itemId && left.revision === right.revision
        && left.updatedAt === right.updatedAt && left.comment === right.comment
        && left.sourceMarkdown === right.sourceMarkdown && left.quoteText === right.quoteText;
}
