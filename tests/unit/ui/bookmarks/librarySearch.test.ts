import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Bookmark } from '@/core/bookmarks/types';
import { bookmarksClient } from '@/drivers/shared/clients/bookmarksClient';
import { BookmarksPanelController } from '@/ui/content/bookmarks/BookmarksPanelController';
import { BookmarksTabView } from '@/ui/content/bookmarks/ui/tabs/BookmarksTabView';
import { createNoopBookmarksTabActions } from '@/ui/content/bookmarks/ui/tabs/bookmarksTabActions';

function bookmark(position: number): Bookmark {
    return {
        kind: 'message', title: 'Title ' + position, position, platform: 'ChatGPT', timestamp: 100 - position,
        url: 'https://chatgpt.com/c/example', urlWithoutProtocol: 'chatgpt.com/c/example',
        userMessage: 'Question', aiResponse: 'Unrelated answer', folderPath: 'Work',
    };
}

async function mount(records: Bookmark[]) {
    vi.spyOn(bookmarksClient, 'list').mockResolvedValue({ ok: true, data: { bookmarks: records } });
    vi.spyOn(bookmarksClient, 'foldersList').mockResolvedValue({ ok: true, data: { folders: [], folderPaths: [] } });
    vi.spyOn(bookmarksClient, 'storageUsage').mockResolvedValue({ ok: true, data: { usedBytes: 0, quotaBytes: null, usedPercentage: 0, warningLevel: 'none' } });
    const controller = new BookmarksPanelController({} as any);
    const showPreview = vi.fn();
    const view = new BookmarksTabView({ controller, actions: { ...createNoopBookmarksTabActions(), showPreview } });
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    root.append(view.getElement());
    controller.subscribe(snapshot => view.update(snapshot));
    await controller.refreshAll();
    const input = root.querySelector<HTMLInputElement>('[data-role="bookmark-query"]')!;
    return {
        root, controller, showPreview, input,
        search(text: string, composing = false) {
            input.focus();
            input.value = text;
            input.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, data: text, isComposing: composing }));
        },
    };
}

afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); });

describe('Library search through the bookmark input', () => {
    it.each(['title', 'userMessage', 'aiResponse', 'url'] as const)('shows a late literal match in %s and opens the original bookmark', async field => {
        const text = 'İstart ' + '🧭'.repeat(151) + ' near A+B.[✓] after <img src=x>';
        const item = { ...bookmark(1), [field]: text };
        const f = await mount([item, bookmark(2)]);
        f.search(' a+b.[✓] ');
        const row = f.root.querySelector<HTMLButtonElement>('.library-bookmark-open')!;
        expect(f.root.querySelectorAll('.library-bookmark-open')).toHaveLength(1);
        expect(row.querySelector('mark')?.textContent).toBe('A+B.[✓]');
        expect(row.textContent).toContain('near A+B.[✓] after');
        expect(row.textContent).not.toContain('İstart');
        expect(row.textContent).not.toMatch(/[\uD800-\uDFFF]/u);
        expect(row.querySelector('img')).toBeNull();
        expect(f.root.activeElement).toBe(f.input);
        row.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        row.click();
        expect(f.showPreview.mock.calls[0]![0].bookmark[field]).toBe(text);
    });

    it('keeps the focused IME input and restores the default excerpt on clearing', async () => {
        const f = await mount([{ ...bookmark(1), userMessage: '待办：撰写摘要' }]);
        f.search('摘要', true);
        expect(f.input.value).toBe('摘要');
        expect(f.root.activeElement).toBe(f.input);
        expect(f.root.querySelector('.library-bookmark-open mark')?.textContent).toBe('摘要');
        f.search('');
        expect(f.root.querySelector('.library-bookmark-open mark')).toBeNull();
        expect(f.root.querySelector('.library-bookmark-open span')?.textContent).toBe('Unrelated answer');
    });

    it('commits IME candidates once and blocks stale batch actions until the query is committed', async () => {
        const f = await mount([bookmark(1), { ...bookmark(2), title: '摘要' }]);
        f.root.querySelector<HTMLButtonElement>('[data-action="manage-library"]')!.click();
        const select = f.root.querySelector<HTMLButtonElement>('[data-action="select-all-results"]')!;
        const update = vi.fn();
        f.controller.subscribe(update);
        update.mockClear();
        f.input.focus();
        f.input.dispatchEvent(new CompositionEvent('compositionstart'));
        f.search('zh', true);
        f.search('摘', true);
        f.search('摘要', true);
        expect(update).not.toHaveBeenCalled();
        select.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        select.click();
        expect(f.controller.getSelectedBookmarkItems()).toHaveLength(0);
        f.input.dispatchEvent(new CompositionEvent('compositionend', { data: '摘要' }));
        f.search('摘要');
        expect(update).toHaveBeenCalledOnce();
        expect(f.root.querySelectorAll('.library-record')).toHaveLength(1);
        expect(f.root.activeElement).toBe(f.input);
        f.root.querySelector<HTMLButtonElement>('[data-action="select-all-results"]')!.click();
        expect(f.controller.getSelectedBookmarkItems()).toHaveLength(1);
    });

    it('recovers from interrupted composition on blur without changing disabled or inert state', async () => {
        const f = await mount([bookmark(1)]);
        const batch = f.root.querySelector<HTMLElement>('.batch-bar')!;
        const initial = batch.inert;
        f.input.focus();
        f.input.dispatchEvent(new CompositionEvent('compositionstart'));
        f.search('Question', true);
        expect(f.controller.getSnapshot().vm.query).toBe('');
        expect(batch.inert).toBe(initial);
        f.input.blur();
        expect(f.controller.getSnapshot().vm.query).toBe('Question');
        expect(batch.inert).toBe(initial);
        f.search('');
        f.search('Question');
        expect(f.root.querySelector('mark')?.textContent).toBe('Question');
    });

    it('starts a search or another page at the top without resetting ordinary updates', async () => {
        const f = await mount(Array.from({ length: 42 }, (_, i) => bookmark(i)));
        const list = f.root.querySelector<HTMLElement>('.library-collection')!;
        list.scrollTop = 450;
        f.controller.setPanelStatus('Ready');
        expect(list.scrollTop).toBe(450);
        f.search('answer');
        expect(list.scrollTop).toBe(0);
        list.scrollTop = 400;
        const next = f.root.querySelector<HTMLButtonElement>('.library-pagination button:last-child')!;
        next.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        next.click();
        expect(list.scrollTop).toBe(0);
        expect(list.querySelector('strong')?.textContent).toBe('Title 20');
    });
});
