import { getEffectiveLocale, t } from '../components/i18n';
import type { ChatGPTConversationRound } from '../../../drivers/content/chatgpt/types';
import { readDirectoryRoundTime, directoryRoundKey, type DirectoryRoundGroup, type DirectoryRoundTimelineTime } from './directoryRoundGroups';

const formatters = new Map<string | undefined, { date: Intl.DateTimeFormat; time: Intl.DateTimeFormat }>();

function getFormatters() {
    const locale = getEffectiveLocale()?.replace('_', '-');
    const existing = formatters.get(locale);
    if (existing) return existing;
    const created = {
        date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }),
        time: new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }),
    };
    formatters.set(locale, created);
    return created;
}

function label(key: string, fallback: string, substitutions?: string[]): string {
    const translated = t(key, substitutions);
    return translated === key ? fallback : translated;
}

export function groupTitle(group: DirectoryRoundGroup): string {
    return group.dateTime === null
        ? label('chatgptDirectoryUnknownDate', 'Date unavailable')
        : getFormatters().date.format(group.dateTime);
}

function formatTime(time: number): string {
    return getFormatters().time.format(time);
}

export function groupDetails(group: DirectoryRoundGroup): string {
    const first = group.rounds[0]!.position.toString();
    const last = group.rounds[group.rounds.length - 1]!.position.toString();
    const count = group.rounds.length.toString();
    const start = group.startTime === null ? null : formatTime(group.startTime);
    const end = group.endTime === null ? null : formatTime(group.endTime);
    const rounds = first === last
        ? label('chatgptDirectoryGroupSingleRound', `Round ${first}`, [first])
        : label('chatgptDirectoryGroupRoundRange', `Rounds ${first}–${last}`, [first, last]);
    const range = start === null || end === null
        ? rounds
        : start === end ? start : `${start}–${end}`;
    const length = count === '1'
        ? label('chatgptDirectoryGroupSingleCount', '1 round')
        : label('chatgptDirectoryGroupCount', `${count} rounds`, [count]);
    return `${range} · ${length}`;
}

export function groupBackLabel(): string {
    return label('chatgptDirectoryGroupBack', 'Back to messages');
}

export function createGroupRow(
    round: ChatGPTConversationRound,
    times: ReadonlyMap<string, DirectoryRoundTimelineTime>,
    text: string,
): HTMLLIElement {
    const row = document.createElement('li');
    row.className = 'aimd-chatgpt-directory-group__row';
    row.dataset.roundKey = directoryRoundKey(round);
    row.dataset.position = String(round.position);

    const time = document.createElement('span');
    time.className = 'aimd-chatgpt-directory-group__time';
    const value = readDirectoryRoundTime(round, times);
    time.textContent = value ? formatTime(value.time) : '—';
    if (value?.source === 'prompt') {
        const promptTime = label('chatgptDirectoryGroupPromptTime', 'Prompt time');
        time.title = promptTime;
        time.setAttribute('aria-label', `${promptTime}, ${time.textContent}`);
    }
    const labelEl = document.createElement('span');
    labelEl.className = 'aimd-chatgpt-directory-group__text';
    labelEl.textContent = text || `#${round.position}`;
    const entry = document.createElement('button');
    entry.type = 'button';
    entry.className = 'aimd-chatgpt-directory-group__entry';
    entry.append(time, labelEl);

    const peek = document.createElement('button');
    peek.type = 'button';
    peek.className = 'aimd-chatgpt-directory-group__peek';
    const previewLabel = label('chatgptDirectoryGroupPreview', 'Preview message');
    peek.setAttribute('aria-label', `${previewLabel} #${round.position}`);
    peek.textContent = '‹';
    row.append(entry, peek);
    return row;
}

export const directoryGroupCss = `
.aimd-chatgpt-directory-group {
    position: fixed;
    box-sizing: border-box;
    display: none;
    flex-direction: column;
    padding: var(--aimd-space-2);
    border: 1px solid var(--aimd-border-subtle);
    border-radius: var(--aimd-radius-xl);
    background: var(--aimd-bg-surface);
    color: var(--aimd-text-primary);
    box-shadow: var(--aimd-shadow-sm);
    z-index: var(--aimd-z-tooltip);
    font-family: var(--aimd-font-family-sans);
    overflow: hidden;
}
.aimd-chatgpt-directory-group[data-open="1"] { display: flex; }
.aimd-chatgpt-directory-group[data-replaced="1"] {
    visibility: hidden;
    pointer-events: none;
}
.aimd-chatgpt-directory-group__header {
    padding: var(--aimd-space-2) var(--aimd-space-1) var(--aimd-space-3);
}
.aimd-chatgpt-directory-group__title {
    font-size: var(--aimd-text-item);
    font-weight: var(--aimd-font-semibold);
}
.aimd-chatgpt-directory-group__details,
.aimd-chatgpt-directory-group__time {
    color: var(--aimd-text-secondary);
    font-size: var(--aimd-font-size-xs);
    font-variant-numeric: tabular-nums;
}
.aimd-chatgpt-directory-group__details { margin-block-start: var(--aimd-space-1); }
.aimd-chatgpt-directory-group__list {
    overflow: auto;
    overscroll-behavior: contain;
    margin: 0;
    padding: 0;
    list-style: none;
}
.aimd-chatgpt-directory-group__row {
    display: flex;
    border-radius: var(--aimd-radius-md);
}
.aimd-chatgpt-directory-group__entry,
.aimd-chatgpt-directory-group__peek,
.aimd-chatgpt-directory-preview__back {
    all: unset;
    box-sizing: border-box;
    cursor: pointer;
    border-radius: var(--aimd-radius-md);
}
.aimd-chatgpt-directory-group__entry {
    display: flex;
    align-items: flex-start;
    flex: 1;
    min-width: 0;
    gap: var(--aimd-space-2);
    padding: var(--aimd-space-2) var(--aimd-space-1);
    font-size: var(--aimd-text-sm);
    line-height: var(--aimd-leading-normal);
}
.aimd-chatgpt-directory-group__entry:focus-visible,
.aimd-chatgpt-directory-group__peek:focus-visible,
.aimd-chatgpt-directory-preview__back:focus-visible {
    outline: 2px solid var(--aimd-focus-ring);
    outline-offset: -2px;
}
.aimd-chatgpt-directory-group__row:hover,
.aimd-chatgpt-directory-group__row[data-previewing="1"] { background: var(--aimd-interactive-hover); }
.aimd-chatgpt-directory-group__row[data-active="1"] { background: var(--aimd-interactive-selected); color: var(--aimd-text-accent); font-weight: var(--aimd-font-medium); }
.aimd-chatgpt-directory-group__time {
    flex: none;
    line-height: calc(var(--aimd-text-sm) * var(--aimd-leading-normal));
    min-inline-size: 5ch;
    white-space: nowrap;
}
.aimd-chatgpt-directory-group__text {
    display: -webkit-box;
    flex: 1;
    min-inline-size: 0;
    min-block-size: calc(2em * var(--aimd-leading-normal));
    overflow: hidden;
    overflow-wrap: anywhere;
    white-space: normal;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
}
.aimd-chatgpt-directory-group__row[data-bookmarked="1"] .aimd-chatgpt-directory-group__entry::after {
    content: "";
    flex: none;
    inline-size: var(--aimd-space-1);
    block-size: var(--aimd-space-1);
    margin-block-start: calc((var(--aimd-text-sm) * var(--aimd-leading-normal) - var(--aimd-space-1)) / 2);
    border-radius: var(--aimd-radius-full);
    background: var(--aimd-bookmark-marker-gradient);
}
.aimd-chatgpt-directory-group__peek { display: none; }
.aimd-chatgpt-directory-group[data-explicit-preview="1"] .aimd-chatgpt-directory-group__peek {
    display: grid;
    flex: none;
    inline-size: var(--aimd-size-control-icon-toolbar);
    place-items: center;
    color: var(--aimd-text-secondary);
}
.aimd-chatgpt-directory-group__peek:hover,
.aimd-chatgpt-directory-preview__back:hover { background: var(--aimd-button-icon-hover); }
.aimd-chatgpt-directory-preview__back {
    display: none;
    align-self: flex-start;
    margin-block-end: var(--aimd-space-2);
    padding: var(--aimd-space-1) var(--aimd-space-2);
    font-size: var(--aimd-font-size-sm);
}
.aimd-chatgpt-directory-preview[data-group-return="1"] .aimd-chatgpt-directory-preview__back { display: block; }
`;
