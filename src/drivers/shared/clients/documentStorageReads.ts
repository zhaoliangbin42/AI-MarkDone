import { browser } from '../browser';

type DocumentWatch<T> = {
    listeners: Set<() => void>;
    pending?: Promise<T>;
    unsubscribe: () => void;
};

/** Share only in-flight reads. Every storage notification starts a fresh read. */
export class DocumentStorageReads<T> {
    private readonly watches = new Map<string, DocumentWatch<T>>();

    read(key: string, fetch: () => Promise<T>): Promise<T> {
        const watch = this.watches.get(key);
        if (!watch) return fetch();
        if (watch.pending) return watch.pending;
        const pending = fetch().finally(() => {
            if (watch.pending === pending) watch.pending = undefined;
        });
        watch.pending = pending;
        return pending;
    }

    invalidate(key: string): void {
        const watch = this.watches.get(key);
        if (watch) watch.pending = undefined;
    }

    subscribe(key: string, onChanged: () => void): () => void {
        const events = browser?.storage?.onChanged;
        if (!events?.addListener) return () => undefined;
        const watch = this.watches.get(key) ?? this.startWatching(key, events);
        const listener = () => onChanged();
        watch.listeners.add(listener);
        return () => {
            if (!watch.listeners.delete(listener) || watch.listeners.size) return;
            watch.unsubscribe();
            this.watches.delete(key);
        };
    }

    private startWatching(key: string, events: typeof browser.storage.onChanged): DocumentWatch<T> {
        const listeners = new Set<() => void>();
        const notify = (changes: Record<string, unknown>, area: string) => {
            if (area !== 'local' || !Object.prototype.hasOwnProperty.call(changes, key)) return;
            this.invalidate(key);
            for (const listener of listeners) listener();
        };
        events.addListener(notify);
        const watch = { listeners, unsubscribe: () => events.removeListener?.(notify) };
        this.watches.set(key, watch);
        return watch;
    }
}
