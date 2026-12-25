import { describe, expect, it } from 'vitest';
import type { Bookmark, Folder } from '../../../../src/core/bookmarks/types';
import { buildFolderTree, countBookmarks, sortBookmarks } from '../../../../src/core/bookmarks/tree';

function folder(path: string): Folder {
    const depth = path.split('/').length;
    return { path, name: path.split('/').slice(-1)[0], depth, createdAt: 1, updatedAt: 1 };
}

function bookmark(position: number, folderPath: string): Bookmark {
    const url = `https://chatgpt.com/c/${position}`;
    return {
        url,
        urlWithoutProtocol: url.replace(/^https?:\/\//, ''),
        position,
        userMessage: `u-${position}`,
        aiResponse: `a-${position}`,
        timestamp: 1000 + position,
        title: `t-${position}`,
        platform: 'ChatGPT',
        folderPath,
    };
}

describe('bookmarks tree', () => {
    it('builds tree in O(F+B) style (grouping) and counts bookmarks correctly', () => {
        const folders: Folder[] = [folder('Import'), folder('Work'), folder('Work/AI')];
        const bookmarks: Bookmark[] = [bookmark(1, 'Import'), bookmark(2, 'Work'), bookmark(3, 'Work/AI')];
        const tree = buildFolderTree({ folders, bookmarks, expandedPaths: new Set(['Import', 'Work', 'Work/AI']) });
        expect(countBookmarks(tree)).toBe(3);
    });

    it('preserves browser locale order and input order for collating ties', () => {
        const titles = ['résumé', 'Resume', 'a\u0308', 'ä', 'Cafe', 'CAFÉ', '中文', 'İstanbul', 'item 2', 'item 10'];
        const records = titles.map((title, index) => ({ ...bookmark(index, 'Work'), title }));
        const compare = (left: Bookmark, right: Bookmark) => left.title.localeCompare(right.title, undefined, { sensitivity: 'base' });
        const ascending = [...records].sort(compare);
        const descending = [...records].sort((left, right) => compare(right, left));
        expect(sortBookmarks(records, 'alpha-asc')).toEqual(ascending);
        expect(sortBookmarks(records, 'alpha-desc')).toEqual(descending);
        expect(buildFolderTree({ folders: [folder('Work')], bookmarks: records, sortMode: 'alpha-asc' })[0]!.bookmarks).toEqual(ascending);
        expect(records.map(record => record.title)).toEqual(titles);
    });
});

