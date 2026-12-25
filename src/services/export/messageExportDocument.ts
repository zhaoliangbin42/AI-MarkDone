import type { ChatTurn, TranslateFn } from './saveMessagesTypes';
import type { ExportDocumentV1 } from './imageExportContracts';

export type BuildMessageExportDocumentOptions = {
    title: string;
    labels: ExportDocumentV1['labels'];
    formatHeading: (ordinal: number, turn: ChatTurn) => string;
};

export function buildMessageExportDocument(
    turns: readonly ChatTurn[],
    selectedIndices: readonly number[],
    options: BuildMessageExportDocumentOptions,
): ExportDocumentV1 | null {
    const selectedPositions = selectMessageExportPositions(turns, selectedIndices);
    const sections = selectedPositions.map((sourcePosition, ordinalIndex) => {
        const turn = turns[sourcePosition];
        return {
            sourceIndex: turn.index,
            heading: options.formatHeading(ordinalIndex + 1, turn),
            userText: turn.user,
            assistantMarkdown: turn.assistant,
            ...(turn.richBlocks?.length ? { richBlocks: turn.richBlocks } : {}),
            ...(turn.richImages?.length ? { richImages: turn.richImages } : {}),
        };
    });

    if (sections.length === 0) return null;

    return {
        schemaVersion: 1,
        profile: 'message-card-v1',
        title: options.title,
        labels: { ...options.labels },
        sections,
    };
}

export function selectMessageExportPositions(turns: readonly ChatTurn[], selectedIndices: readonly number[]): number[] {
    return Array.from(new Set(selectedIndices))
        .filter(index => Number.isInteger(index) && index >= 0 && index < turns.length)
        .sort((left, right) => left - right);
}

export function buildVisualMessageDocument(
    turns: readonly ChatTurn[],
    selectedIndices: readonly number[],
    title: string,
    t: TranslateFn,
): ExportDocumentV1 | null {
    return buildMessageExportDocument(turns, selectedIndices, {
        title,
        labels: { user: t('pdfUserLabel'), assistant: t('pdfAssistantLabel') },
        formatHeading: ordinal => t('pdfMessagePrefix', String(ordinal)),
    });
}
