import type { ContentCleanupSettings } from '../../core/settings/content';
import { throwIfAborted } from '../../drivers/content/export/renderControl';
import type { ExportDocumentV1, ImageExportProgressEvent } from './imageExportContracts';
import { renderMessageDocumentPng, type MessagePngRenderSettings } from './messagePngRenderer';
import type { RichOutputManifest } from './prepareRichOutput';
import { prepareVisualMessageDocument } from './prepareVisualMessageDocument';
import type { ChatTurn, ConversationMetadata, ExportProgressCallback, TranslateFn } from './saveMessagesTypes';

type PngArtifacts = Awaited<ReturnType<typeof renderMessageDocumentPng>>;

export async function withRenderedMessagePng<T>(
    turns: ChatTurn[],
    selected: number[],
    metadata: ConversationMetadata,
    options: {
        t: TranslateFn;
        contentCleanup?: ContentCleanupSettings;
        png?: MessagePngRenderSettings;
        signal?: AbortSignal;
        visuals?: 'include' | 'placeholder';
        onAssetProgress?: ExportProgressCallback;
        onDocumentReady?: (document: ExportDocumentV1) => void;
        onRenderProgress?: (event: ImageExportProgressEvent) => void;
    },
    deliver: (output: { document: ExportDocumentV1; artifacts: PngArtifacts; manifest: RichOutputManifest }) => Promise<T>,
): Promise<T | null> {
    const prepared = await prepareVisualMessageDocument(turns, selected, metadata.title, {
        ...options,
        onProgress: options.onAssetProgress,
    });
    if (!prepared) return null;
    try {
        const { document } = prepared;
        options.onDocumentReady?.(document);
        throwIfAborted(options.signal);
        const artifacts = await renderMessageDocumentPng(document, options.png, {
            signal: options.signal,
            onProgress: options.onRenderProgress,
        });
        throwIfAborted(options.signal);
        if (!artifacts.length) throw new Error('PNG renderer returned no artifacts.');
        return await deliver({ document, artifacts, manifest: prepared.manifest });
    } finally {
        prepared.release();
    }
}
