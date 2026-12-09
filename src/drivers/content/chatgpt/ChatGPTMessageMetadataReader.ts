import { getChatGPTConversationId } from './chatgptRoute';
import type { MessageMetadata, MessageMetadataSource } from '../../../contracts/messageMetadata';

const REQUEST = 'aimd:chatgpt-conversation-bridge:request';
const RESPONSE = 'aimd:chatgpt-conversation-bridge:response';
const CAPTURE = 'aimd:chatgpt-conversation-bridge:capture';
let sequence = 0;
const MOUNTED_MESSAGE_SELECTOR = '[data-dil-message-id], [data-chatgpt-search-message-ids]';
const PROMPT_TIME_SELECTOR = '[role="separator"][data-markdown-copy="exclude"] time[datetime]';

export type DirectoryRoundTime = Readonly<{ time: number; source: 'reply' | 'prompt' }>;

/** Reads passive host metadata, falling back to an explicitly associated DOM prompt time. */
export class ChatGPTMessageMetadataReader implements MessageMetadataSource {
    private readonly cache = new Map<string, Map<string, MessageMetadata | null>>();
    private readonly listeners = new Set<() => void>();
    private readonly onCapture = () => {
        this.cache.clear();
        this.listeners.forEach(listener => listener());
    };
    read(conversationId: string, messageId: string): MessageMetadata | null {
        const metadata = this.readBridgeMetadata(conversationId, messageId);
        if (metadata) return metadata;
        const time = this.readPromptTimes(conversationId, new Set([messageId])).get(messageId);
        return time === undefined ? null : { promptCreatedAt: time };
    }

    readMany(conversationId: string, messageIds: readonly string[]): ReadonlyMap<string, MessageMetadata> {
        const metadata = new Map<string, MessageMetadata>();
        const missing = new Set<string>();
        for (const id of new Set(messageIds)) {
            const value = this.readBridgeMetadata(conversationId, id);
            if (value) metadata.set(id, value);
            else missing.add(id);
        }
        for (const [id, time] of this.readPromptTimes(conversationId, missing)) {
            metadata.set(id, { promptCreatedAt: time });
        }
        return metadata;
    }

    private readBridgeMetadata(conversationId: string, messageId: string): MessageMetadata | null {
        let document = this.cache.get(conversationId);
        if (!document) {
            if (this.cache.size >= 3) this.cache.delete(this.cache.keys().next().value!);
            document = new Map(); this.cache.set(conversationId, document);
        }
        if (document.has(messageId)) return document.get(messageId)!;
        const requestId = `metadata-${++sequence}`;
        let metadata: MessageMetadata | null = null;
        const receive = (event: Event) => {
            try {
                const raw = (event as CustomEvent).detail;
                const result = typeof raw === 'string' ? JSON.parse(raw) : raw;
                if (result?.requestId !== requestId || result?.ok !== true) return;
                const validTime = (value: unknown): number | undefined => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 8.64e15 ? value : undefined;
                const createdAt = validTime(result.metadata?.createdAt);
                const updatedAt = validTime(result.metadata?.updatedAt);
                if (createdAt !== undefined || updatedAt !== undefined) metadata = { createdAt, updatedAt };
            } catch { /* Ignore malformed page events. */ }
        };
        window.addEventListener(RESPONSE, receive);
        try {
            // The cache-only bridge responds synchronously; no timeout or polling is needed.
            window.dispatchEvent(new CustomEvent(REQUEST, { detail: JSON.stringify({ type: 'metadata', requestId, conversationId, messageId }) }));
        } finally { window.removeEventListener(RESPONSE, receive); }
        // The host cache can hydrate after the message element; missing time
        // must remain retryable on the next shared Surface update.
        if (metadata) document.set(messageId, metadata);
        return metadata;
    }

    readDirectoryTimes(conversationId: string, messageIds: readonly string[]): ReadonlyMap<string, DirectoryRoundTime> {
        const times = new Map<string, DirectoryRoundTime>();
        if (!messageIds.length || getChatGPTConversationId(window.location.href) !== conversationId) return times;
        const wanted = new Set(messageIds);
        const batches = 10000;
        for (let index = 0; index < messageIds.length; index += batches) {
            const requestId = `metadata-${++sequence}`;
            const receive = (event: Event) => {
                const raw = (event as CustomEvent).detail;
                try {
                    const result = typeof raw === 'string' ? JSON.parse(raw) : raw;
                    if (result?.requestId !== requestId || result.ok !== true || !Array.isArray(result.times)) return;
                    for (const entry of result.times) {
                        if (!Array.isArray(entry)) continue;
                        const [id, time] = entry;
                        if (wanted.has(id) && typeof time === 'number' && Number.isFinite(time) && time > 0 && time <= 8.64e15) {
                            times.set(id, { time, source: 'reply' });
                        }
                    }
                } catch { /* Ignore malformed page events. */ }
            };
            window.addEventListener(RESPONSE, receive);
            try {
                window.dispatchEvent(new CustomEvent(REQUEST, { detail: JSON.stringify({
                    type: 'directory-times', requestId, conversationId, messageIds: messageIds.slice(index, index + batches),
                }) }));
            } finally { window.removeEventListener(RESPONSE, receive); }
        }
        if (times.size === wanted.size) return times;
        for (const id of times.keys()) wanted.delete(id);
        for (const [id, time] of this.readPromptTimes(conversationId, wanted)) times.set(id, { time, source: 'prompt' });
        return times;
    }

    private readPromptTimes(conversationId: string, wanted: ReadonlySet<string>): ReadonlyMap<string, number> {
        const times = new Map<string, number>();
        if (!wanted.size || getChatGPTConversationId(window.location.href) !== conversationId) return times;
        const promptScopes = new Map<string, Set<Element>>();
        for (const element of document.querySelectorAll(MOUNTED_MESSAGE_SELECTOR)) {
            const turn = element.closest('[data-turn-key]');
            if (!turn) continue;
            const ids = [element.getAttribute('data-dil-message-id'), ...(element.getAttribute('data-chatgpt-search-message-ids')?.split(/\s+/) ?? [])];
            for (const id of ids) {
                if (!id || !wanted.has(id)) continue;
                const scopes = promptScopes.get(id) ?? new Set<Element>();
                scopes.add(turn);
                promptScopes.set(id, scopes);
            }
        }
        for (const [id, scopes] of promptScopes) {
            const time = scopes.size === 1 ? this.readScopedPromptTime(scopes.values().next().value!) : undefined;
            if (time !== undefined) times.set(id, time);
        }
        return times;
    }

    private readScopedPromptTime(turn: Element): number | undefined {
        const times = Array.from(turn.querySelectorAll(PROMPT_TIME_SELECTOR))
            .filter(time => time.closest('[data-turn-key]') === turn);
        if (times.length !== 1) return undefined;
        const value = Date.parse(times[0]!.getAttribute('datetime') ?? '');
        // DOM time belongs to the prompt, never to the assistant reply. Do not cache:
        // virtualized turns may be replaced, and host metadata can arrive later.
        return Number.isFinite(value) && value > 0 ? value : undefined;
    }
    subscribe(listener: () => void): () => void {
        if (!this.listeners.size) window.addEventListener(CAPTURE, this.onCapture);
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
            if (!this.listeners.size) { window.removeEventListener(CAPTURE, this.onCapture); this.cache.clear(); }
        };
    }
}
