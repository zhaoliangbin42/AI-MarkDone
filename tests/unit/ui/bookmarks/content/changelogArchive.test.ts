import { expect, it, vi } from 'vitest';
import { ChangelogTabView } from '@/ui/content/bookmarks/ui/tabs/ChangelogTabView';

vi.mock('@/ui/content/bookmarks/content/changelog', () => ({
    loadParsedChangelogDoc: () => ({
        title: 'Changelog', entries: [{ version: '6.5.5', date: '2026-12-25', leadBlocks: [], sections: [] }],
    }),
}));

it('loads the local archive on demand and preserves the current disclosure on retry', async () => {
    const request = vi.spyOn(globalThis, 'fetch')
        .mockRejectedValueOnce(new Error('unavailable'))
        .mockResolvedValue(new Response('# Changelog\n\n# 6.5.0\n2026-12-09\n\nOlder entry'));
    try {
        const view = new ChangelogTabView({ resolveAssetUrl: path => 'chrome-extension://test/' + path });
        const el = view.getElement();
        const latest = el.querySelector('button')!;
        latest.click();
        expect(request).not.toHaveBeenCalled();
        await view.loadHistory();
        expect(el.querySelectorAll('button')).toHaveLength(1);
        await Promise.all([view.loadHistory(), view.loadHistory()]);
        expect(request).toHaveBeenCalledTimes(2);
        expect(request).toHaveBeenCalledWith('chrome-extension://test/history/changelog.en.md');
        expect(el.querySelector('button')).toBe(latest);
        expect(latest.getAttribute('aria-expanded')).toBe('false');
        expect(el.textContent).toContain('Older entry');
        expect(el.querySelectorAll('button')).toHaveLength(2);
    } finally { request.mockRestore(); }
});
