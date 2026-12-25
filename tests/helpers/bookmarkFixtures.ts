import type { Bookmark } from '../../src/core/bookmarks/types';

export function createLegacyBookmarkFixture(count: number): Bookmark[] {
    const folders = ['Research/Methods', 'Research/Notes', '读书/摘录', 'Archive'];
    return Array.from({ length: count }, (_, index) => {
        const urlWithoutProtocol = `chatgpt.com/c/synthetic-${Math.floor(index / 3)}`;
        return {
            url: `https://${urlWithoutProtocol}`,
            urlWithoutProtocol,
            position: index % 3 + 1,
            timestamp: 1_700_000_000_000 + index,
            title: `Fixture bookmark ${index}`,
            userMessage: `Fixture prompt ${index}`,
            aiResponse: `Fixture reply ${index}`,
            platform: 'ChatGPT',
            folderPath: folders[index % folders.length]!,
        };
    });
}
