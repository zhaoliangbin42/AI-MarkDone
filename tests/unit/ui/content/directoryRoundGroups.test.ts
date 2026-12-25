import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChatGPTConversationRound } from '@/drivers/content/chatgpt/types';
import { ChatGPTDirectoryRail } from '@/ui/content/chatgptDirectory/ChatGPTDirectoryRail';
import { groupDirectoryRounds, type DirectoryRoundTimelineTime } from '@/ui/content/chatgptDirectory/directoryRoundGroups';
import type { ChatGPTDirectoryMode } from '@/core/settings/types';

function makeRounds(count: number): ChatGPTConversationRound[] {
    return Array.from({ length: count }, (_, index) => {
        const position = index + 1;
        return {
            id: `round-${position}`,
            position,
            userPrompt: `Prompt ${position}`,
            assistantContent: `Reply ${position}`,
            preview: `Prompt ${position}`,
            messageId: `reply-${position}`,
            assistantMessageId: `reply-${position}`,
            userMessageId: `user-${position}`,
        };
    });
}

function localTime(day: number, minutes: number, source: DirectoryRoundTimelineTime['source'] = 'reply'): DirectoryRoundTimelineTime {
    return { time: new Date(2026, 10, day, 14, minutes).getTime(), source };
}

function hover(el: Element): void {
    el.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
}

function escape(): void {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
}

let rail: ChatGPTDirectoryRail | undefined;

afterEach(() => {
    rail?.dispose();
    rail = undefined;
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.body.replaceChildren();
});

function createRail(count: number, mode: ChatGPTDirectoryMode = 'grouped') {
    const active = vi.fn();
    rail = new ChatGPTDirectoryRail('light', active);
    rail.ensureAttached();
    rail.setDisplayMode(mode);
    const rounds = makeRounds(count);
    const host = rail.getElement();
    const root = host.shadowRoot!;
    const shell = root.querySelector('.rail')!;
    const setViewport = (width: number) => {
        vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(width);
        vi.spyOn(shell, 'getBoundingClientRect').mockReturnValue(new DOMRect(width - 42, 220, 28, 320));
        window.dispatchEvent(new Event('resize'));
    };
    setViewport(1200);
    rail.setRounds(rounds);
    const group = document.getElementById('aimd-chatgpt-directory-group')!;
    const preview = document.getElementById('aimd-chatgpt-directory-preview')!;
    return { rail, rounds, root, group, preview, active, setViewport };
}

describe('Directory timeline groups', () => {
    it('retains the newest twenty individually and splits each older local date at fifteen', () => {
        const rounds = makeRounds(60);
        const times = new Map(rounds.map((round, index) => [
            round.assistantMessageId!,
            localTime(index < 31 ? 28 : 29, index),
        ]));
        const { groups, recent } = groupDirectoryRounds(rounds, times);

        expect(groups.map(group => group.rounds.map(round => round.position))).toEqual([
            Array.from({ length: 15 }, (_, index) => index + 1),
            Array.from({ length: 15 }, (_, index) => index + 16),
            [31],
            [32, 33, 34, 35, 36, 37, 38, 39, 40],
        ]);
        expect(recent).toEqual(rounds.slice(-20));
        expect(groupDirectoryRounds(rounds.slice(0, 20), times).groups).toEqual([]);
    });

    it('keeps contiguous unknown times and out-of-order timestamps in the original sequence', () => {
        const rounds = makeRounds(27);
        const times = new Map([
            ['reply-1', { time: new Date(2026, 10, 28, 23, 59).getTime(), source: 'reply' as const }],
            ['reply-2', { time: new Date(2026, 10, 29, 0, 0).getTime(), source: 'reply' as const }],
            ['reply-3', { time: Number.NaN, source: 'reply' as const }],
            ['reply-5', localTime(29, 30)],
            ['reply-6', localTime(29, 5, 'prompt')],
        ]);
        const { groups } = groupDirectoryRounds(rounds, times);
        expect(groups.map(group => group.rounds.map(round => round.position))).toEqual([[1], [2], [3, 4], [5, 6], [7]]);
        expect(groups[2]?.dateTime).toBeNull();
        expect(groups[3]?.startTime).toBe(localTime(29, 5).time);
        expect(groups[3]?.endTime).toBe(localTime(29, 30).time);
    });

    it('keeps all messages individually accessible in Expanded mode', () => {
        const { root, group, preview, active } = createRail(35, 'expanded');
        const list = root.querySelector<HTMLElement>('.rail__list')!;
        const oldest = () => list.querySelector<HTMLButtonElement>('[data-position="1"]')!;
        expect(list.querySelectorAll('.rail__item')).toHaveLength(35);
        const styles = Array.from(root.querySelectorAll('style'), style => style.textContent).join('');
        expect(styles).toMatch(/\.rail__item\s*\{[^}]*flex: none;[^}]*height: var\(--aimd-space-5\)/);
        expect(list.querySelector('.rail__group')).toBeNull();
        list.dispatchEvent(new Event('pointerenter'));
        expect(list.dataset.expanded).toBe('1');
        expect(group.dataset.open).not.toBe('1');
        expect(preview.dataset.open).toBe('0');
        expect(oldest().querySelector('.rail__label')?.textContent).toBe('Prompt 1');
        hover(oldest());
        expect(preview.dataset.open).toBe('1');
        oldest().click();
        expect(active).toHaveBeenCalledWith(expect.objectContaining({ assistantMessageId: 'reply-1' }));
    });

    it('clears the former mode panels and keeps focus on the same message through mode changes', () => {
        const { rail, root, group, preview } = createRail(35);
        rail.setActivePosition(2, { follow: false });
        hover(root.querySelector('.rail__group')!);
        group.querySelectorAll<HTMLButtonElement>('.aimd-chatgpt-directory-group__entry')[1]!.focus();
        expect(preview.dataset.open).toBe('1');

        rail.setDisplayMode('expanded');
        expect(group.dataset.open).toBe('0');
        expect(preview.dataset.open).toBe('0');
        expect(root.activeElement).toBe(root.querySelector('.rail__item[data-position="2"][data-active="1"]'));

        rail.setDisplayMode('grouped');
        expect(root.querySelectorAll('.rail__item')).toHaveLength(20);
        expect(root.activeElement).toBe(root.querySelector('.rail__group[data-active="1"]'));
        expect(group.dataset.open).toBe('0');
    });

    it('opens the date list first, reveals only the hovered row preview, and keeps the original jump target', () => {
        const { rail, root, group, preview, active } = createRail(35);
        rail.setRoundTimelineTimes(new Map([['reply-1', localTime(29, 5, 'prompt')], ['reply-2', localTime(29, 12)]]));
        const groupButton = root.querySelector<HTMLButtonElement>('.rail__group')!;
        expect(root.querySelectorAll('.rail__item')).toHaveLength(20);

        hover(groupButton);
        expect(groupButton.getAttribute('aria-expanded')).toBe('true');
        expect(group.dataset.open).toBe('1');
        expect(group.textContent).toContain('2 rounds');
        expect(group.querySelector('span[title]')?.getAttribute('title')).toBe('Prompt time');
        expect(preview.dataset.open).toBe('0');
        const rows = group.querySelectorAll<HTMLButtonElement>('.aimd-chatgpt-directory-group__entry');
        expect(rows).toHaveLength(2);

        hover(rows[1]!);
        expect(preview.dataset.open).toBe('1');
        expect(preview.textContent).toContain('Prompt 2');
        expect(group.dataset.replaced).toBe('0');
        escape();
        expect(preview.dataset.open).toBe('0');
        expect(group.dataset.open).toBe('1');
        escape();
        expect(group.dataset.open).toBe('0');
        expect(root.activeElement).toBe(groupButton);

        hover(groupButton);
        group.querySelector<HTMLButtonElement>('.aimd-chatgpt-directory-group__entry')!.click();
        expect(active).toHaveBeenCalledWith(expect.objectContaining({ assistantMessageId: 'reply-1' }));
    });

    it('uses an explicit compact preview and returns to the same row and scroll offset', () => {
        const { root, group, preview, setViewport } = createRail(50);
        setViewport(450);
        hover(root.querySelector('.rail__group')!);
        const list = group.querySelector('ul')!;
        const entry = list.querySelector<HTMLButtonElement>('.aimd-chatgpt-directory-group__entry')!;
        const peek = list.querySelector<HTMLButtonElement>('.aimd-chatgpt-directory-group__peek')!;
        list.scrollTop = 36;

        hover(entry);
        expect(preview.dataset.open).toBe('0');
        peek.click();
        expect(group.dataset.replaced).toBe('1');
        expect(preview.style.left).toBe(group.style.left);
        preview.querySelector<HTMLButtonElement>('.aimd-chatgpt-directory-preview__back')!.click();

        expect(preview.dataset.open).toBe('0');
        expect(group.dataset.replaced).toBe('0');
        expect(list.scrollTop).toBe(36);
        expect(document.activeElement).toBe(entry);
    });

    it('keeps an open row focused by stable identity while earlier history and new replies arrive', () => {
        const { rail, rounds, root, group, preview, active } = createRail(35);
        hover(root.querySelector('.rail__group')!);
        const row = group.querySelector<HTMLButtonElement>('.aimd-chatgpt-directory-group__entry')!;
        row.focus();
        const extra = makeRounds(37);
        rail.setRounds([
            { ...extra[35]!, position: 1 },
            ...rounds.map(round => ({ ...round, position: round.position + 1 })),
            extra[36]!,
        ]);

        expect(document.activeElement).toBe(row);
        expect(preview.textContent).toContain('Prompt 1');
        expect(preview.querySelector('.aimd-chatgpt-directory-preview__title')?.textContent).toBe('#2');
        row.click();
        expect(active).toHaveBeenCalledWith(expect.objectContaining({ assistantMessageId: 'reply-1', position: 2 }));
        expect(root.querySelectorAll('.rail__group')).toHaveLength(2);
    });
});
