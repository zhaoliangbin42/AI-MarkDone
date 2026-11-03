import type { ConversationTurnV1 } from '../../contracts/conversationContent';
export type ConversationSearchHit = { turn: ConversationTurnV1; role: 'user' | 'assistant'; snippet: string; match: string };
const searchText = new WeakMap<ConversationTurnV1, { user: string; assistant: string }>();
/** Search obtained immutable content only; HTML is never generated from the query. */
export function searchConversation(turns: readonly ConversationTurnV1[], query: string): ConversationSearchHit[] {
    const needle = query.trim().toLocaleLowerCase();
    if (!needle) return [];
    const hits: ConversationSearchHit[] = [];
    for (const turn of turns) {
        const user = turn.userText;
        const reply = turn.assistantMarkdown;
        let indexed = searchText.get(turn);
        if (!indexed) { indexed = { user: user.toLocaleLowerCase(), assistant: reply.toLocaleLowerCase() }; searchText.set(turn, indexed); }
        const userAt = indexed.user.indexOf(needle);
        const replyAt = indexed.assistant.indexOf(needle);
        if (userAt < 0 && replyAt < 0) continue;
        const role = replyAt >= 0 ? 'assistant' : 'user';
        const source = role === 'assistant' ? reply : user;
        const at = role === 'assistant' ? replyAt : userAt;
        const start = Math.max(0, at - 70), end = Math.min(source.length, at + needle.length + 150);
        hits.push({ turn, role, snippet: `${start ? '…' : ''}${source.slice(start, end).replace(/\s+/g, ' ')}${end < source.length ? '…' : ''}`, match: query.trim() });
    }
    return hits;
}
