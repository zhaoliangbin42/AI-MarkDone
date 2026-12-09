import type { ConversationTurnV1 } from '../../contracts/conversationContent';
import { createCanonicalMarkdownSource, semanticContent } from '../semantic-content/SemanticContent';
import { projectRichContentMarkdown } from './richContentProjection';

export type ConversationSearchHit = {
    turn: ConversationTurnV1;
    role: 'user' | 'assistant';
    sourceText: string;
    start: number;
    end: number;
    snippet: string;
    snippetMatchStart: number;
    match: string;
};
export type ConversationSearchResults = { hits: ConversationSearchHit[]; total: number; truncated: boolean };
export const MAX_CONVERSATION_SEARCH_MATCHES = 10_000;
const searchText = new WeakMap<ConversationTurnV1, { markdown: string; richBlocks: ConversationTurnV1['assistantRichBlocks']; assistant: string }>();

/** Use the existing semantic projection so Markdown destinations do not masquerade as visible text. */
export function conversationSearchText(turn: ConversationTurnV1, role: 'user' | 'assistant'): string {
    if (role === 'user') return turn.userText;
    let cached = searchText.get(turn);
    if (!cached || cached.markdown !== turn.assistantMarkdown || cached.richBlocks !== turn.assistantRichBlocks) {
        const projected = turn.assistantRichBlocks?.length ? projectRichContentMarkdown(turn.assistantMarkdown, turn.assistantRichBlocks) : null;
        const markdown = projected?.status === 'ready' && projected.kind === 'rich-content' ? projected.markdown : turn.assistantMarkdown;
        const compiled = semanticContent.compile(createCanonicalMarkdownSource(markdown, { producer: 'conversation-search' }));
        cached = { markdown: turn.assistantMarkdown, richBlocks: turn.assistantRichBlocks, assistant: compiled.status === 'ready' ? compiled.document.plainText : markdown };
        searchText.set(turn, cached);
    }
    return cached.assistant;
}

function* scanConversationSearchHits(turns: readonly ConversationTurnV1[], query: string, displayLimit: number): Generator<void, ConversationSearchResults> {
    const needle = query.trim();
    if (!needle) return { hits: [], total: 0, truncated: false };
    const pattern = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
    const hits: ConversationSearchHit[] = [];
    let total = 0;
    for (const turn of turns) {
        for (const role of ['user', 'assistant'] as const) {
            const sourceText = conversationSearchText(turn, role);
            // A body projection remains atomic; yielding between sources prevents a cold
            // query from compiling every reply in one main-thread task.
            yield;
            pattern.lastIndex = 0;
            for (let result = pattern.exec(sourceText); result; result = pattern.exec(sourceText)) {
                if (total === MAX_CONVERSATION_SEARCH_MATCHES) return { hits, total, truncated: true };
                const start = result.index, end = start + result[0].length;
                if (hits.length < displayLimit) {
                    const left = Math.max(0, start - 70), right = Math.min(sourceText.length, end + 150);
                    hits.push({ turn, role, sourceText, start, end, match: result[0],
                        snippet: `${left ? '…' : ''}${sourceText.slice(left, right)}${right < sourceText.length ? '…' : ''}`,
                        snippetMatchStart: start - left + Number(left > 0) });
                }
                total++;
                if (total % 64 === 0) yield;
            }
        }
    }
    return { hits, total, truncated: false };
}

export type ConversationSearchTask = {
    runSlice(budgetMs: number): ConversationSearchResults | null;
};

/** Results are published only when the exact ordered scan is complete. */
export function createConversationSearchTask(turns: readonly ConversationTurnV1[], query: string, displayLimit: number): ConversationSearchTask {
    const scan = scanConversationSearchHits(turns, query, displayLimit);
    let completed: ConversationSearchResults | null = null;
    return {
        runSlice(budgetMs) {
            if (completed) return completed;
            const deadline = performance.now() + Math.max(0, budgetMs);
            do {
                const step = scan.next();
                if (step.done) { completed = step.value; return completed; }
            } while (performance.now() < deadline);
            return null;
        },
    };
}

/** Count occurrences without allocating every result row; disclose the hard cap. */
export function collectConversationSearchHits(turns: readonly ConversationTurnV1[], query: string, displayLimit: number): ConversationSearchResults {
    const scan = scanConversationSearchHits(turns, query, displayLimit);
    while (true) {
        const step = scan.next();
        if (step.done) return step.value;
    }
}

export function searchConversation(turns: readonly ConversationTurnV1[], query: string): ConversationSearchHit[] {
    return collectConversationSearchHits(turns, query, MAX_CONVERSATION_SEARCH_MATCHES).hits;
}
