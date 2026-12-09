import { DEFAULT_CONTENT_CLEANUP_SETTINGS, type ContentCleanupSettings } from '../../core/settings/content';
import { omitMarkdownCodeBlocks, projectChatGPTMarkdown } from '../../core/content/chatgptMarkdownCleanup';
import { selectMessageExportPositions } from './messageExportDocument';
import type { ChatTurn } from './saveMessagesTypes';

export function projectSelectedTurns(
    turns: ChatTurn[],
    selectedIndices: readonly number[],
    settings: ContentCleanupSettings = DEFAULT_CONTENT_CLEANUP_SETTINGS,
): ChatTurn[] {
    if (!settings.preserveLinks && settings.includeCodeBlocks) return turns;
    const projected = turns.slice();
    for (const position of selectMessageExportPositions(turns, selectedIndices)) {
        const turn = turns[position]!;
        projected[position] = {
            ...turn,
            assistant: !settings.preserveLinks
                ? omitMarkdownCodeBlocks(turn.assistant)
                : turn.assistantSource?.trim()
                ? projectChatGPTMarkdown(turn.assistantSource, settings)
                : settings.includeCodeBlocks ? turn.assistant : omitMarkdownCodeBlocks(turn.assistant),
        };
    }
    return projected;
}
