import type { BookmarksPanelController } from '../../ui/content/bookmarks/BookmarksPanelController';
import type { BookmarksPanelOptions, BookmarksPanelPort } from '../../ui/content/bookmarks/BookmarksPanelPort';
import type { ReaderPanelPort } from '../../ui/content/reader/ReaderPanelPort';
import type { copyMessagePng as copyMessagePngImplementation } from '../../services/copy/copy-turn-png';
import type { runFormulaAssetAction as runFormulaAssetActionImplementation } from '../../services/math/formulaAssetActions';
import type { renderFormulaSvgAsset as renderFormulaSvgAssetImplementation } from '../../services/math/formulaAssetRenderer';
import type { UiLocale } from '../../ui/content/components/i18n';
import type { ReaderRichAssetSessions } from '../../services/reader/readerRichAssetSession';
import type { AnnotationPanelMarkdownRenderer } from '../../ui/content/pageAnnotations/AnnotationPanel';
import { disposeLoadedRichContentAssets } from '../../drivers/content/export/richContentAssetLifecycle';

export async function createReaderRichAssetSessions(): Promise<ReaderRichAssetSessions> {
    const { ReaderRichAssetSessions } = await import('../../services/reader/readerRichAssetSession');
    return new ReaderRichAssetSessions();
}

export async function loadAnnotationPanelRenderer(): Promise<AnnotationPanelMarkdownRenderer> {
    const { renderMarkdownToSanitizedHtml } = await import('../../services/renderer/renderMarkdown');
    // Excerpts consume HTML only; Reader's semantic outline/selection projection is not needed.
    return markdown => renderMarkdownToSanitizedHtml(markdown, { softBreaks: true, highlightCode: true });
}

/** Teardown must not load an asset feature that has never been used. */
export function disposeRichContentResources(): void {
    disposeLoadedRichContentAssets();
}

export async function setContentFeatureLocale(locale: UiLocale): Promise<void> {
    const { setLocale } = await import('../../ui/content/components/i18n');
    await setLocale(locale);
}

export async function createReaderPanel(): Promise<ReaderPanelPort> {
    const { ReaderPanel } = await import('../../ui/content/reader/ReaderPanel');
    return new ReaderPanel();
}

/** Load the Reader feature module without creating or mounting its surface. */
export async function preloadReaderPanel(): Promise<void> {
    await import('../../ui/content/reader/ReaderPanel');
}

export async function createBookmarksPanel(
    controller: BookmarksPanelController,
    readerPanel: ReaderPanelPort,
    options: BookmarksPanelOptions = {},
): Promise<BookmarksPanelPort> {
    const { BookmarksPanel } = await import('../../ui/content/bookmarks/BookmarksPanel');
    return new BookmarksPanel(controller, readerPanel, options);
}

export async function getSaveMessagesDialog() {
    const { saveMessagesDialog } = await import('../../ui/content/export/SaveMessagesDialog');
    return saveMessagesDialog;
}

/** Load the export feature module without creating or mounting its dialog. */
export async function preloadSaveMessagesDialog(): Promise<void> {
    await import('../../ui/content/export/SaveMessagesDialog');
}

export async function getBookmarkSaveDialog() {
    const { bookmarkSaveDialog } = await import('../../ui/content/bookmarks/save/bookmarkSaveDialogSingleton');
    return bookmarkSaveDialog;
}

export const copyMessagePng: typeof copyMessagePngImplementation = async (...args) => {
    const { copyMessagePng: implementation } = await import('../../services/copy/copy-turn-png');
    return implementation(...args);
};

export const runFormulaAssetAction: typeof runFormulaAssetActionImplementation = async (...args) => {
    const { runFormulaAssetAction: implementation } = await import('../../services/math/formulaAssetActions');
    return implementation(...args);
};

export const renderFormulaSvgAsset: typeof renderFormulaSvgAssetImplementation = async (...args) => {
    const { renderFormulaSvgAsset: implementation } = await import('../../services/math/formulaAssetRenderer');
    return implementation(...args);
};
