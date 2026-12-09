import type { ChatGPTConversationRound } from '../../../drivers/content/chatgpt/types';

export const DIRECTORY_RECENT_ROUND_COUNT = 20;
const GROUP_ROUND_LIMIT = 15;

export type DirectoryRoundTimelineTime = Readonly<{
    time: number;
    source: 'reply' | 'prompt';
}>;

export type DirectoryRoundGroup = Readonly<{
    key: string;
    rounds: readonly ChatGPTConversationRound[];
    dateTime: number | null;
    startTime: number | null;
    endTime: number | null;
}>;

export function directoryRoundKey(round: ChatGPTConversationRound): string {
    return JSON.stringify([round.id, round.assistantMessageId ?? round.messageId]);
}

export function readDirectoryRoundTime(
    round: ChatGPTConversationRound,
    times: ReadonlyMap<string, DirectoryRoundTimelineTime>,
): DirectoryRoundTimelineTime | undefined {
    const entry = times.get(round.assistantMessageId ?? round.messageId ?? round.id);
    return entry && Number.isFinite(entry.time) && entry.time > 0 && entry.time <= 8.64e15 ? entry : undefined;
}

function localDateKey(time: number): string {
    const date = new Date(time);
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function groupDirectoryRounds(
    rounds: readonly ChatGPTConversationRound[],
    times: ReadonlyMap<string, DirectoryRoundTimelineTime>,
): { groups: DirectoryRoundGroup[]; recent: readonly ChatGPTConversationRound[] } {
    const groups: DirectoryRoundGroup[] = [];
    const recentStart = Math.max(0, rounds.length - DIRECTORY_RECENT_ROUND_COUNT);
    let members: ChatGPTConversationRound[] = [];
    let groupDate: string | null = null;
    let startTime: number | null = null;
    let endTime: number | null = null;

    const flush = () => {
        const first = members[0];
        if (!first) return;
        groups.push({ key: directoryRoundKey(first), rounds: members, dateTime: startTime, startTime, endTime });
        members = [];
        startTime = null;
        endTime = null;
    };

    for (const round of rounds.slice(0, recentStart)) {
        const time = readDirectoryRoundTime(round, times)?.time ?? null;
        const date = time === null ? null : localDateKey(time);
        if (date !== groupDate || members.length === GROUP_ROUND_LIMIT) flush();
        groupDate = date;
        members.push(round);
        if (time !== null) {
            startTime = startTime === null ? time : Math.min(startTime, time);
            endTime = endTime === null ? time : Math.max(endTime, time);
        }
    }
    flush();

    return { groups, recent: rounds.slice(recentStart) };
}
