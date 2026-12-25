import type {
    Bookmark,
    ImportMergeEntry,
    ImportMergeStatus,
} from './types';
import { buildBookmarkDedupeKey, buildBookmarkIdentityKeyForBookmark, buildBookmarkStorageKey, buildBookmarkStorageKeyForBookmark } from './keys';

type MergeResult = {
    entries: ImportMergeEntry[];
    accepted: Bookmark[];
    skippedDuplicates: number;
    renamed: Array<{ folderPath: string; from: string; to: string }>;
    redirectedToImport: number;
};

function normalizeTitle(title: string): string {
    return title.trim().toLocaleLowerCase();
}

/** Different replies may share a position. Historical copies of one reply may occupy different positions. */
function importIdentity(bookmark: Bookmark): string {
    return JSON.stringify([buildBookmarkDedupeKey(bookmark), buildBookmarkIdentityKeyForBookmark(bookmark)]);
}

/** Reserve actual destinations before either previewing or applying an import. */
export function planImportDestinations(bookmarks: readonly Bookmark[], occupiedKeys: readonly string[]) {
    const unique = new Map<string, Bookmark>();
    const counts = new Map<string, number>();
    for (const bookmark of bookmarks) {
        const key = importIdentity(bookmark);
        if (unique.has(key)) continue;
        unique.set(key, bookmark);
        const identity = buildBookmarkDedupeKey(bookmark);
        counts.set(identity, (counts.get(identity) ?? 0) + 1);
    }
    const occupied = new Set(occupiedKeys);
    const accepted: Array<{ bookmark: Bookmark; key: string }> = [];
    for (const bookmark of unique.values()) {
        const primary = buildBookmarkStorageKeyForBookmark(bookmark);
        const historical = (counts.get(buildBookmarkDedupeKey(bookmark)) ?? 0) > 1;
        const key = historical ? buildBookmarkStorageKey(bookmark.url, bookmark.position ?? 0) : primary;
        // A surviving singleton may return to its primary key when the plan is parsed again.
        if (occupied.has(primary) || occupied.has(key)) continue;
        occupied.add(key);
        accepted.push({ bookmark, key });
    }
    return { accepted, conflicts: unique.size - accepted.length, duplicates: bookmarks.length - unique.size };
}

function generateUniqueTitle(baseTitle: string, usedTitles: Set<string>): string {
    const trimmedBase = baseTitle.trim() || 'Untitled';
    let candidate = trimmedBase;
    let counter = 1;
    while (usedTitles.has(normalizeTitle(candidate))) {
        candidate = `${trimmedBase}-${counter}`;
        counter += 1;
    }
    return candidate;
}

export function planImportMerge(params: {
    incoming: Bookmark[];
    existing: Bookmark[];
    importFolderKeys: Set<string>;
}): MergeResult {
    const existingByIdentity = new Map<string, Bookmark>();
    for (const b of params.existing) {
        existingByIdentity.set(buildBookmarkDedupeKey(b), b);
    }

    const usedTitlesByFolder = new Map<string, Set<string>>();
    const getUsedTitles = (folderPath: string): Set<string> => {
        const key = folderPath || 'Import';
        let set = usedTitlesByFolder.get(key);
        if (!set) {
            set = new Set<string>();
            usedTitlesByFolder.set(key, set);
        }
        return set;
    };

    for (const b of params.existing) {
        getUsedTitles(b.folderPath).add(normalizeTitle(b.title));
    }

    const accepted: Bookmark[] = [];
    const entries: ImportMergeEntry[] = [];
    const renamed: Array<{ folderPath: string; from: string; to: string }> = [];
    let skippedDuplicates = 0;
    let redirectedToImport = 0;

    // Track accepted import entries so duplicates inside the same file are detected.
    const acceptedByCoordinate = new Map<string, Bookmark>();

    for (const bookmark of params.incoming) {
        const identity = buildBookmarkDedupeKey(bookmark);
        const folderPath = bookmark.folderPath || 'Import';

        let status: ImportMergeStatus = 'normal';
        let renameTo: string | undefined;
        let existingTitle: string | undefined;
        let existingFolderPath: string | undefined;

        const coordinate = importIdentity(bookmark);
        const existingDuplicate = existingByIdentity.get(identity) ?? acceptedByCoordinate.get(coordinate);
        if (existingDuplicate) {
            status = 'duplicate';
            existingTitle = existingDuplicate.title;
            existingFolderPath = existingDuplicate.folderPath;
            skippedDuplicates += 1;
        } else {
            const usedTitles = getUsedTitles(folderPath);
            const normalizedTitle = normalizeTitle(bookmark.title);

            if (normalizedTitle && usedTitles.has(normalizedTitle)) {
                status = 'rename';
                renameTo = generateUniqueTitle(bookmark.title, usedTitles);
                usedTitles.add(normalizeTitle(renameTo));
                renamed.push({ folderPath, from: bookmark.title, to: renameTo });
            } else if (normalizedTitle) {
                usedTitles.add(normalizedTitle);
            }

            if (status !== 'rename' && params.importFolderKeys.has(identity)) {
                status = 'import';
                redirectedToImport += 1;
            }

            const next: Bookmark = renameTo ? { ...bookmark, title: renameTo } : bookmark;
            accepted.push(next);
            acceptedByCoordinate.set(coordinate, next);
        }

        entries.push({ bookmark, status, renameTo, existingTitle, existingFolderPath });
    }

    return { entries, accepted, skippedDuplicates, renamed, redirectedToImport };
}
