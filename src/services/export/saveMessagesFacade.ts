import { downloadText } from '../../drivers/content/export/downloadFile';
import { downloadBlob } from '../../drivers/content/export/downloadBlob';
import { printPdf, type PdfPrintPlan } from '../../drivers/content/export/printPdf';
import { isRenderAbortError, throwIfAborted } from '../../drivers/content/export/renderControl';
import { zipBlobs } from '../../drivers/content/export/zipBlobs';
import type {
    ChatTurn,
    ConversationMetadata,
    ExportProgressCallback,
    TranslateFn,
} from './saveMessagesTypes';
import type { FormulaSourceFormat } from '../../core/math/formulaSourceFormat';
import type { ContentCleanupSettings } from '../../core/settings/content';
import { projectSelectedTurns } from './projectSelectedTurns';
import { withRenderedMessagePng } from './messagePngWorkflow';
import { buildMarkdownExport } from './saveMessagesMarkdown';
import { buildPdfPrintPlanFromDocument, createPdfMarkdownDraft, type PdfDraftLayout } from './saveMessagesPdf';
import { planMessagePngFilenames } from './messagePngFilenames';
import type { MessagePngRenderSettings } from './messagePngRenderer';
import { prepareRichOutput, type RichOutputManifest } from './prepareRichOutput';
import { prepareVisualMessageDocument } from './prepareVisualMessageDocument';

export type ExportResult =
    | { ok: true; noop: boolean; richContent?: { included: number; placeholders: number } }
    | { ok: false; error: { code: string; message: string }; cancelled?: boolean };

export type ExportOptions = {
    t: TranslateFn;
    markdownFormulaFormat?: FormulaSourceFormat;
    markdownIncludeImages?: boolean;
    contentCleanup?: ContentCleanupSettings;
    png?: MessagePngRenderSettings;
    onProgress?: ExportProgressCallback;
    signal?: AbortSignal;
    visuals?: 'include' | 'placeholder';
    onPrepared?: () => void;
};

export type PdfExportDraft = {
    markdown: string;
    render(markdown: string, layout: PdfDraftLayout, images?: ReadonlyMap<string, string>): PdfPrintPlan;
    print(editedPlan: PdfPrintPlan): Promise<void>;
    dispose(): void;
};

export type { PdfDraftLayout } from './saveMessagesPdf';

function richSummary(manifest: RichOutputManifest) {
    return manifest.blocks.length ? { richContent: {
        included: manifest.blocks.filter(block => block.outcome === 'included').length,
        placeholders: manifest.blocks.filter(block => block.outcome === 'placeholder').length,
    } } : {};
}

export async function exportTurnsMarkdown(
    turns: ChatTurn[],
    selectedIndices: number[],
    metadata: ConversationMetadata,
    options: ExportOptions
): Promise<ExportResult> {
    if (!selectedIndices || selectedIndices.length === 0) return { ok: true, noop: true };
    try {
        throwIfAborted(options.signal);
        const out = buildMarkdownExport(projectSelectedTurns(turns, selectedIndices, options.contentCleanup), selectedIndices, metadata, options.t, {
            formulaFormat: options.markdownFormulaFormat,
            includeImages: options.markdownIncludeImages,
        });
        if (!out) return { ok: true, noop: true };
        throwIfAborted(options.signal);
        downloadText({ filename: out.filename, content: out.markdown, mime: 'text/markdown;charset=utf-8' });
        return { ok: true, noop: false };
    } catch (err: any) {
        return {
            ok: false,
            error: { code: err?.code || 'INTERNAL_ERROR', message: err?.message || 'Export failed' },
        };
    }
}

export async function preparePdfExportDraft(
    turns: ChatTurn[],
    selectedIndices: number[],
    metadata: ConversationMetadata,
    options: ExportOptions,
): Promise<PdfExportDraft | null> {
    if (!selectedIndices?.length) return null;
    const prepared = await prepareVisualMessageDocument(turns, selectedIndices, metadata.title, options);
    if (!prepared) return null;
    let editor: ReturnType<typeof createPdfMarkdownDraft>;
    try {
        editor = createPdfMarkdownDraft(prepared.document, metadata, options.t);
    } catch (error) {
        prepared.release();
        throw error;
    }
    const lifetime = new AbortController();
    let printing = false;
    return {
        markdown: editor.markdown,
        render(markdown, layout, images) {
            throwIfAborted(lifetime.signal);
            return editor.render(markdown, layout, images);
        },
        async print(editedPlan) {
            throwIfAborted(lifetime.signal);
            if (printing) throw new Error('A print preview is already open.');
            printing = true;
            let onCleanup!: () => void;
            const cleaned = new Promise<void>(resolve => { onCleanup = resolve; });
            try {
                // Native print can return while its preview is still open.
                // The cleanup event is the point when its image references are idle.
                await printPdf(editedPlan, { signal: lifetime.signal, onCleanup });
                await cleaned;
            } finally {
                printing = false;
                if (lifetime.signal.aborted) prepared.release();
            }
        },
        dispose() {
            if (lifetime.signal.aborted) return;
            lifetime.abort();
            if (!printing) prepared.release();
        },
    };
}

export async function exportTurnsPdf(
    turns: ChatTurn[],
    selectedIndices: number[],
    metadata: ConversationMetadata,
    options: ExportOptions
): Promise<ExportResult> {
    if (!selectedIndices || selectedIndices.length === 0) return { ok: true, noop: true };
    let prepared: Awaited<ReturnType<typeof prepareVisualMessageDocument>> = null;
    let printOwnsResources = false;
    try {
        prepared = await prepareVisualMessageDocument(turns, selectedIndices, metadata.title, options);
        if (!prepared) return { ok: true, noop: true };
        const plan = buildPdfPrintPlanFromDocument(prepared.document, metadata, options.t);
        throwIfAborted(options.signal);
        await printPdf(plan, { signal: options.signal, onBeforePrint: options.onPrepared, onCleanup: prepared.release });
        printOwnsResources = true;
        return { ok: true, noop: false, ...richSummary(prepared.manifest) };
    } catch (err: any) {
        if (isRenderAbortError(err)) return { ok: false, cancelled: true, error: { code: 'CANCELLED', message: options.t('pngExportCancelled') } };
        return {
            ok: false,
            error: { code: err?.code || 'INTERNAL_ERROR', message: err?.message || 'Export failed' },
        };
    } finally { if (!printOwnsResources) prepared?.release(); }
}

export async function exportTurnsMarkdownZip(
    turns: ChatTurn[], selectedIndices: number[], metadata: ConversationMetadata, options: ExportOptions,
): Promise<ExportResult> {
    if (!selectedIndices.length) return { ok: true, noop: true };
    let prepared: Awaited<ReturnType<typeof prepareRichOutput>> | null = null;
    try {
        prepared = await prepareRichOutput(projectSelectedTurns(turns, selectedIndices, options.contentCleanup), selectedIndices, {
            target: 'archive', visuals: options.visuals ?? 'include', signal: options.signal, onProgress: options.onProgress,
        });
        const markdown = buildMarkdownExport(prepared.turns, selectedIndices, metadata, options.t, { formulaFormat: options.markdownFormulaFormat });
        if (!markdown) return { ok: true, noop: true };
        const filename = markdown.filename.replace(/\.md$/i, '-offline.zip');
        const files = [
            { filename: 'conversation.md', blob: new Blob([markdown.markdown], { type: 'text/markdown;charset=utf-8' }) },
            ...prepared.files,
            { filename: 'manifest.json', blob: new Blob([JSON.stringify({ ...prepared.manifest, sourceUrl: metadata.url }, null, 2)], { type: 'application/json' }) },
        ];
        options.onProgress?.({ phase: 'zipping', completed: files.length, total: files.length, filename });
        const zip = await zipBlobs({ files, signal: options.signal });
        throwIfAborted(options.signal);
        downloadBlob({ filename, blob: zip });
        options.onProgress?.({ phase: 'done', completed: files.length, total: files.length, filename });
        return { ok: true, noop: false, ...richSummary(prepared.manifest) };
    } catch (err: any) {
        return { ok: false, ...(isRenderAbortError(err) ? { cancelled: true } : {}),
            error: { code: isRenderAbortError(err) ? 'CANCELLED' : 'EXPORT_FAILED', message: err?.message || 'Export failed' } };
    } finally { prepared?.release(); }
}

export async function exportTurnsPng(
    turns: ChatTurn[],
    selectedIndices: number[],
    metadata: ConversationMetadata,
    options: ExportOptions
): Promise<ExportResult> {
    if (!selectedIndices || selectedIndices.length === 0) return { ok: true, noop: true };
    try {
        return await withRenderedMessagePng<ExportResult>(turns, selectedIndices, metadata, {
            ...options,
            onAssetProgress: options.onProgress,
            onDocumentReady: () => options.onProgress?.({ phase: 'preparing', completed: 0, total: 1 }),
            onRenderProgress: current => options.onProgress?.({
                phase: 'rendering',
                completed: current.phase === 'finalizing' ? 1 : 0,
                total: 1,
                render: current,
            }),
        }, async ({ artifacts, document, manifest }) => {
            const filenames = planMessagePngFilenames(metadata.title, document.sections.length, artifacts.length);
            const total = artifacts.length;
            if (artifacts.length === 1) {
                const artifact = artifacts[0]!;
                const filename = filenames.artifactFilenames[0]!;
                throwIfAborted(options.signal);
                options.onProgress?.({ phase: 'downloading', completed: 1, total, filename });
                throwIfAborted(options.signal);
                downloadBlob({ filename, blob: artifact.blob });
                options.onProgress?.({ phase: 'done', completed: 1, total, filename });
                return { ok: true, noop: false, ...richSummary(manifest) };
            }
            const files = artifacts.map((artifact, index) => ({
                filename: filenames.artifactFilenames[index]!,
                chunks: artifact.chunks,
            }));
            throwIfAborted(options.signal);
            options.onProgress?.({ phase: 'zipping', completed: files.length, total, filename: filenames.zipFilename });
            const zip = await zipBlobs({ files, signal: options.signal });
            throwIfAborted(options.signal);
            options.onProgress?.({ phase: 'downloading', completed: files.length, total, filename: filenames.zipFilename });
            throwIfAborted(options.signal);
            downloadBlob({ filename: filenames.zipFilename, blob: zip });
            options.onProgress?.({ phase: 'done', completed: files.length, total, filename: filenames.zipFilename });
            return { ok: true, noop: false, ...richSummary(manifest) };
        }) ?? { ok: true, noop: true };
    } catch (err: any) {
        if (isRenderAbortError(err)) {
            return { ok: false, cancelled: true, error: { code: 'CANCELLED', message: options.t('pngExportCancelled') } };
        }
        return {
            ok: false,
            error: { code: err?.code || 'INTERNAL_ERROR', message: err?.message || 'Export failed' },
        };
    }
}
