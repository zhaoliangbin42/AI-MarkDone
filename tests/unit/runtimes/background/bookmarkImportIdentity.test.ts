import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/contracts/storage';
import { emptyMarkCatalog } from '@/contracts/markLibrary';
import type { ExtRequest } from '@/contracts/protocol';
import type { Bookmark } from '@/core/bookmarks/types';
import type { CloudBackupProvider } from '@/drivers/background/cloudBackup/provider';
import { createCloudBackupSnapshot, createLibraryCloudBackupSnapshot } from '@/core/cloudBackup/snapshot';
import { buildExportPayload } from '@/core/bookmarks/importExport';
import { buildBookmarkStorageKey } from '@/core/bookmarks/keys';

const url = 'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc';
const legacyKey = (position: number) => buildBookmarkStorageKey(url, position);
const bookmark = (position: number, messageId: string): Bookmark => ({
    url, urlWithoutProtocol: url.slice(8), position, messageId, userMessage: 'Prompt', timestamp: position,
    title: 'Bookmark ' + messageId + ' ' + position, platform: 'ChatGPT', folderPath: 'Import',
});
const index = STORAGE_KEYS.bookmarksIndexV1;
const formats = ['local-3', 'local-4', 'cloud-2', 'cloud-3'] as const;
type Format = typeof formats[number];
let store: Record<string, any>;

async function transfer(format: Format, incoming: Bookmark[]) {
    const legacy = buildExportPayload(incoming, true);
    const library = { ...legacy, version: '4.0' as const, bookmarkFolders: ['Import'], highlights: [], annotations: [], markCatalog: emptyMarkCatalog() };
    if (format === 'local-3' || format === 'local-4') {
        const { handleBookmarksRequest } = await import('@/runtimes/background/handlers/bookmarks');
        const payload = { jsonText: JSON.stringify(format === 'local-4' ? library : legacy) };
        const result = await handleBookmarksRequest({ v: 1, id: 'restore', type: 'bookmarks:import', payload });
        expect(result?.response.ok).toBe(true);
        return (result!.response as any).data;
    }
    const snapshot = format === 'cloud-3' ? await createLibraryCloudBackupSnapshot(library) : await createCloudBackupSnapshot(legacy);
    const { handleCloudBackupRequest, setCloudBackupProviderFactoryForTests } = await import('@/runtimes/background/handlers/cloudBackup');
    const provider: CloudBackupProvider = {
        connect: vi.fn(), disconnect: vi.fn(), uploadSnapshot: vi.fn(), listSnapshots: vi.fn(),
        downloadSnapshot: vi.fn(async () => structuredClone(snapshot)), deleteSnapshot: vi.fn(),
    };
    setCloudBackupProviderFactoryForTests(() => provider);
    const request = async (type: 'cloudBackup:previewRestore' | 'cloudBackup:applyRestore') => {
        const payload = { provider: 'googleDrive', strategy: 'safeMerge', snapshotId: snapshot.snapshotId, payloadHash: snapshot.payloadHash };
        const result = await handleCloudBackupRequest({ v: 1, id: type, type, payload } as ExtRequest);
        expect(result?.response.ok).toBe(true);
        return (result!.response as any).data;
    };
    const { plan } = await request('cloudBackup:previewRestore');
    const result = await request('cloudBackup:applyRestore');
    expect(result.restored).toBe(plan.bookmarksToUpsert.length);
    expect(result.skippedDuplicates).toBe(plan.duplicateCount);
    expect(result.conflicts).toBe(plan.conflictCount);
    return { ...result, imported: result.restored };
}

describe('import identity and occupied historical keys', () => {
    beforeEach(() => {
        vi.resetModules();
        store = { [index]: [], folderPaths: [] };
        const local = {
            get: async (keys?: null | string | string[]) => {
                const list = keys == null ? Object.keys(store) : typeof keys === 'string' ? [keys] : keys;
                return structuredClone(Object.fromEntries(list.filter(key => key in store).map(key => [key, store[key]])));
            },
            set: async (patch: Record<string, unknown>) => { Object.assign(store, structuredClone(patch)); },
            getBytesInUse: async () => JSON.stringify(store).length,
        };
        vi.stubGlobal('browser', { runtime: { getManifest: () => ({ manifest_version: 3 }) }, storage: { local } });
    });
    afterEach(() => vi.unstubAllGlobals());

    it.each(formats)('%s preserves occupied legacy keys when two incoming records share a message ID', async format => {
        const local = bookmark(2, 'local');
        store[index] = [legacyKey(2)];
        store[legacyKey(2)] = local;
        const result = await transfer(format, [bookmark(2, 'same-id'), bookmark(5, 'same-id')]);
        expect(store[legacyKey(2)]).toEqual(local);
        expect(result).toMatchObject({ imported: 1, conflicts: 1 });
        expect(store[index]).toHaveLength(2);
        expect(store[store[index][1]]).toMatchObject({ messageId: 'same-id', position: 5 });
    });

    it.each(formats)('%s imports distinct messages at one position and counts only actual duplicates', async format => {
        const incoming = [bookmark(2, 'first'), bookmark(2, 'second'), bookmark(2, 'first')];
        const result = await transfer(format, incoming);
        expect(result).toMatchObject({ imported: 2, skippedDuplicates: 1, conflicts: 0 });
        expect(store[index].map((key: string) => store[key].messageId)).toEqual(['first', 'second']);
        expect((await transfer(format, incoming)).imported).toBe(0);
        expect(store[index]).toHaveLength(2);
    });

    it.each(formats)('%s does not count two incoming writes to the same fallback key as successful', async format => {
        const result = await transfer(format, [bookmark(2,'a'), bookmark(3,'a'), bookmark(2,'b'), bookmark(4,'b')]);
        expect(result.imported).toBe(store[index].length);
        expect(result.imported + result.conflicts).toBe(4);
        expect(result.skippedDuplicates).toBe(0);
    });

    it.each(['local-3', 'cloud-2'] as const)('%s preserves a historical key missing from a stale index', async format => {
        const local = bookmark(2, 'local');
        store[legacyKey(2)] = local;
        const result = await transfer(format, [bookmark(2, 'same-id'), bookmark(5, 'same-id')]);
        expect(store[legacyKey(2)]).toEqual(local);
        expect(result).toMatchObject({ imported: 1, conflicts: 1 });
    });

    it('does not let a rejected record reserve a title or count as a completed rename', async () => {
        const local = bookmark(2, 'local');
        store[index] = [legacyKey(2)];
        store[legacyKey(2)] = local;
        const collision = { ...bookmark(2, 'same-id'), title: local.title };
        const retained = { ...bookmark(5, 'same-id'), title: local.title + '-1' };
        const result = await transfer('local-3', [collision, retained]);
        expect(result).toMatchObject({ imported: 1, renamed: 0, conflicts: 1 });
        expect(store[store[index][1]].title).toBe(retained.title);
    });
});
