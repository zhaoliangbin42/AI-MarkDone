import type { ContentCleanupSettings } from '../../core/settings/content';
import { throwIfAborted } from '../../drivers/content/export/renderControl';
import type { ExportDocumentV1 } from './imageExportContracts';
import { buildVisualMessageDocument } from './messageExportDocument';
import { prepareRichOutput, type RichOutputManifest } from './prepareRichOutput';
import { projectSelectedTurns } from './projectSelectedTurns';
import type { ChatTurn, ExportProgressCallback, TranslateFn } from './saveMessagesTypes';

type PreparedVisualMessageDocument = {
    document: ExportDocumentV1;
    manifest: RichOutputManifest;
    release(): void;
};

export async function prepareVisualMessageDocument(
    turns: ChatTurn[],
    selected: number[],
    title: string,
    options: {
        t: TranslateFn;
        contentCleanup?: ContentCleanupSettings;
        visuals?: 'include' | 'placeholder';
        signal?: AbortSignal;
        onProgress?: ExportProgressCallback;
    },
): Promise<PreparedVisualMessageDocument | null> {
    throwIfAborted(options.signal);
    const prepared = await prepareRichOutput(projectSelectedTurns(turns, selected, options.contentCleanup), selected, {
        target: 'visual',
        visuals: options.visuals ?? 'include',
        signal: options.signal,
        onProgress: options.onProgress,
    });
    let document: ExportDocumentV1 | null = null;
    try {
        throwIfAborted(options.signal);
        document = buildVisualMessageDocument(prepared.turns, selected, title, options.t);
        return document ? { document, manifest: prepared.manifest, release: prepared.release } : null;
    } finally {
        if (!document) prepared.release();
    }
}
