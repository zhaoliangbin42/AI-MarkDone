import type { Bookmark } from './types';

/** Library rows must distinguish legacy copies of the same ChatGPT message. */
export function bookmarkSelectionKey(item: Pick<Bookmark, 'kind' | 'url' | 'position' | 'messageId'>): string {
    return item.kind === 'page' ? JSON.stringify(['page', item.url])
        : JSON.stringify(['message', item.url, item.position, item.messageId ?? null]);
}

/** Bind a user action to reviewed data without sending message bodies in the request. */
export async function hashBookmarkSelection(bookmarks: readonly Bookmark[], folderPaths: readonly string[] = []): Promise<string> {
    const rows = bookmarks.map(record => [
        bookmarkSelectionKey(record), record.folderPath, record.title, record.timestamp,
        record.userMessage, record.aiResponse, record.platform, record.pageKey,
    ] as const);
    rows.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    const bytes = new TextEncoder().encode(JSON.stringify([rows, [...folderPaths].sort()]));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return 'sha256:' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
