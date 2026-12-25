import { PersistentComments } from '../../../services/reader/persistentComments';
import { getSelectionToolbarSize } from '../pageAnnotations/annotationActionButtonCss';
import { normalizeReaderReadingStyle, type ReaderReadingStyle } from '../../../core/settings/readerStyle';
import { normalizeSelectionToolbarActions } from '../../../core/settings/selectionToolbar';
import { SHORTCUT_COMMAND_IDS, chordMatchesEvent, getEffectiveBinding, normalizeShortcutSettings, type ShortcutCommandId, type ShortcutSettings } from '../../../core/shortcuts';
import type { HighlightColor } from '../../../contracts/highlights';
import { getChatGPTConversationId } from '../../../contracts/chatgptConversationId';
import { createConversationDocumentKeyV1 } from '../../../contracts/conversationContent';
import { getShortcutPlatform, isShortcutEventEligible } from '../shortcuts/shortcutEventScope';
import { readMarkDocumentTitle } from '../../../drivers/content/chatgpt/readMarkDocumentTitle';
import type { Theme } from '../../../core/types/theme';
import { pinIcon } from '../../../assets/icons';
import { copyIcon, messageSquareTextIcon } from '../../../assets/workspaceIcons';
import { HighlightSession, createHighlightRecord, highlightAnchor } from '../highlights/HighlightSession';
import { createHighlightSwatches } from '../components/HighlightSwatches';
import type { ReaderItem } from '../../../services/reader/types';
import { copyReaderItemMarkdownToClipboard } from '../../../services/reader/readerMarkdownCopy';
import { DEFAULT_CONTENT_CLEANUP_SETTINGS, type ContentCleanupSettings } from '../../../core/settings/content';
import {
    copyCanonicalMarkdownToClipboard,
    formatCanonicalMarkdownForCopy,
} from '../../../services/copy/canonicalMarkdownCopy';
import type { AppSettings, ReaderSettingsPatch } from '../../../core/settings/types';
import {
    DEFAULT_READER_BODY_FONT_SIZE_PX,
    DEFAULT_READER_CONTENT_MAX_WIDTH_PX,
    DEFAULT_READER_OPEN_MODE,
    DEFAULT_READER_PANEL_SIZE_RATIO,
    MAX_READER_PANEL_HEIGHT_RATIO,
    MAX_READER_PANEL_WIDTH_RATIO,
    MIN_READER_PANEL_HEIGHT_RATIO,
    MIN_READER_PANEL_WIDTH_RATIO,
} from '../../../core/settings/types';
import {
    normalizeReaderBodyFontSizePx,
    normalizeReaderContentMaxWidthPx,
    normalizeReaderOpenMode,
    normalizeReaderPanelSizeRatio,
} from '../../../core/settings/migrations';
import {
    annotateRenderedAtomicUnits,
    applyRenderedAtomicSelection,
    clearRenderedAtomicSelection,
    resolveReaderSelectionRange,
    resolveSelectedAtomicUnitsFromRendered,
    type SelectedAtomicUnit,
} from '../../../services/reader/atomicSelection';
import { buildAtomicSelectionExport } from '../../../services/reader/atomicExport';
import { isHighlightableTextSelection } from '../../../services/reader/highlightSelection';
import { createSelectionHighlightRecord } from '../../../services/reader/highlightRecord';
import {
    createReaderCommentRecord,
    resolveReaderCommentAnchor,
    resolveSelectionLayout,
    type ReaderCommentRect,
} from '../../../services/reader/commentAnchoring';
import {
    buildCommentsExport,
    createDefaultReaderCommentExportSettings,
    normalizeReaderCommentExportSettings,
    type ReaderCommentExportSettings,
    type ReaderCommentSortMode,
} from '../../../services/reader/commentExport';
import { listReaderComments, removeReaderComment, saveReaderComment, sortReaderComments, type ReaderCommentRecord } from '../../../services/reader/commentSession';
import {
    fromReaderAnnotationRecord,
    toReaderAnnotationRecord,
} from '../../../services/reader/commentSession';
import type { ReaderAnnotationDocument, ReaderAnnotationListEntry, ReaderAnnotationTarget } from '../../../contracts/readerAnnotations';
import { readerAnnotationDocumentKey } from '../../../contracts/readerAnnotations';
import { readerAnnotationsClient, subscribeReaderAnnotationChanges } from '../../../drivers/shared/clients/readerAnnotationsClient';
import { RuntimeClientRequestError } from '../../../drivers/shared/clients/clientResult';
import { copyTextToClipboard } from '../../../drivers/content/clipboard/clipboard';
import { createIcon } from '../components/Icon';
import { getRuntimeFailurePresentation } from '../components/runtimeFailurePresentation';
import { subscribeLocaleChange, t } from '../components/i18n';
import { ensureBackdropElement, ensureStableElementFromHtml } from '../components/stableSurface';
import { SurfaceFocusLifecycle } from '../components/surfaceFocusLifecycle';
import { TooltipDelegate, showEphemeralTooltip } from '../../../utils/tooltip';
import { OverlaySession } from '../overlay/OverlaySession';
import {
    areAppearanceSnapshotsEqual,
    createAppearanceSnapshot,
    type AppearanceSnapshot,
} from '../../../style/appearance';
import { getKatexCssWithRuntimeFontUrls, getKatexRuntimeFontFaceCss, hasKatexMarkup } from '../../../core/export/katexAssets';
import { ReaderCommentPopover, getAnnotationEditorLabels } from './ReaderCommentPopover';
import { ReaderCommentExportPopover } from './ReaderCommentExportPopover';
import { ReaderCommentListPopover } from './ReaderCommentListPopover';
import { ReaderAnnotationManagerPopover } from './ReaderAnnotationManagerPopover';
import { ReaderSettingsPopover } from './ReaderSettingsPopover';
import { toggleReaderCodeWrap } from './readerCodeBlockEnhancer';
import { CommentPromptPickerPopover } from '../components/CommentPromptPickerPopover';
import { showChangelogNoticeIfNeeded } from '../changelog/ChangelogNoticePresenter';
import type {
    ReaderCommentExportContext,
    ReaderPanelActionContext,
    ReaderPanelPromptManagerController,
    ReaderPanelReplaceItemsOptions,
    ReaderPanelSettingsController,
    ReaderPanelShowOptions,
} from './ReaderPanelContracts';
import { ReaderWorkflow } from './ReaderWorkflow';
import { createReaderPanelViewModel } from './ReaderViewModel';
import {
    captureReaderReflow,
    getReaderScrollPositionKey,
    readReaderScrollProgress,
    restoreReaderScrollProgress,
} from './readerScrollPosition';
import {
    createEmptyReaderRenderResult,
    ensureReaderStylesheetLink,
    getReaderSurfaceCss,
    renderReaderItem,
    renderReaderStickyBlock,
    renderReaderSurface,
    updateReaderLayout,
    type ReaderRenderResult,
} from './ReaderRendering';
import { BrowserReaderHostAdapter, type ReaderHostAdapter } from './ReaderHostAdapter';
import { fallbackReaderRichSlot, hydrateReaderRichSlots, prepareReaderRichContent, type ReaderRichContentLease, type ReaderRichContentResolver } from './readerRichContent';

export type {
    ReaderCommentExportContext,
    ReaderCommentPromptProvider,
    ReaderPanelAction,
    ReaderPanelActionContext,
    ReaderPanelProfile,
    ReaderPanelPromptManagerController,
    ReaderPanelReplaceItemsOptions,
    ReaderPanelSettingsController,
    ReaderPanelShowOptions,
} from './ReaderPanelContracts';

type ReaderPanelState = {
    visible: boolean;
    fullscreen: boolean;
    defaultOpenMode: AppSettings['reader']['defaultOpenMode'];
    panelSizeRatio: AppSettings['reader']['panelSizeRatio'];
    bodyFontSizePx: number;
    detachedNoticeConfirmed: boolean;
    renderedHtml: string;
    renderedMarkdownSource: string;
    renderedAtomicUnits: ReaderRenderResult['atomicUnits'];
    outlineItems: ReaderRenderResult['outlineItems'];
    activeOutlineId: string;
    showOutlineInReader: boolean;
    selectedAtomicUnitIds: string[];
    selectionSourceText: string;
    selectionExport: string;
    userPromptDisplay: ReaderRenderResult['userPromptDisplay'];
    statusText: string;
    contentMaxWidthPx: number;
    stickyOpen: boolean;
    stickyWidthPx: number;
    stickyBlocks: ReaderStickyBlock[];
};

type ReaderStickyBlock = {
    id: string;
    sourceMarkdown: string;
    renderedHtml: string;
    createdAt: number;
};

type ReaderCommentSelectionSnapshot = {
    range: Range;
    selectedUnits: SelectedAtomicUnit[];
    selectedText: string;
    sourceMarkdown: string;
    hasSelection: boolean;
};

const READER_COMMENT_SCOPE_ID = 'reader-panel-comments-v1';
const STICKY_WIDTH_DEFAULT_PX = 320;
const STICKY_WIDTH_MIN_PX = 240;
const STICKY_WIDTH_FALLBACK_MAX_PX = 460;
const STICKY_WIDTH_MAX_RATIO = 2 / 3;

function readerAnnotationDocumentKeyOrNull(document: ReaderAnnotationDocument | null): string | null {
    return document ? readerAnnotationDocumentKey(document) : null;
}

function isLocalAnswerPromotion(previous: ReaderItem, next: ReaderItem, document: ReaderAnnotationDocument | null): boolean {
    const local = previous.meta;
    const canonical = next.meta;
    const conversationId = document?.conversationId;
    if (!conversationId || local?.platformId !== 'chatgpt' || canonical?.platformId !== 'chatgpt'
        || local.documentKey || local.position !== 0 || !local.assistantMessageId
        || !local.url || !canonical.url || !canonical.position) return false;
    return local.assistantMessageId === canonical.assistantMessageId
        && previous.id === next.id
        && getChatGPTConversationId(local.url) === conversationId
        && getChatGPTConversationId(canonical.url) === conversationId
        && canonical.documentKey === createConversationDocumentKeyV1('chatgpt', conversationId)
        && previous.userPrompt === next.userPrompt
        && typeof previous.content === 'string' && previous.content === next.content
        && previous.sourceContent === next.sourceContent
        && !previous.richBlocks?.length && !next.richBlocks?.length;
}

export class ReaderPanel {
    private overlaySession: OverlaySession | null = null;
    private readonly commentPopover = new ReaderCommentPopover();
    private readonly commentExportPopover = new ReaderCommentExportPopover();
    private readonly commentListPopover = new ReaderCommentListPopover();
    private readonly annotationManagerPopover = new ReaderAnnotationManagerPopover();
    private readonly settingsPopover = new ReaderSettingsPopover();
    private readonly commentPromptPicker = new CommentPromptPickerPopover();
    private selectionToolbarActions = normalizeSelectionToolbarActions(undefined);
    private shortcutSettings: ShortcutSettings = normalizeShortcutSettings(undefined);
    private settingsController: ReaderPanelSettingsController | null = null;
    private promptManagerController: ReaderPanelPromptManagerController | null = null;
    private onKeyDown: ((e: KeyboardEvent) => void) | null = null;
    private unsubscribeLocale: (() => void) | null = null;
    private tooltipDelegate: TooltipDelegate | null = null;
    private contentRenderToken = 0;
    private pagerCloseTimer: number | null = null;
    private pagerEvents: AbortController | null = null;
    private readingStyle: ReaderReadingStyle = 'modern';
    private showImagesInReader = true;
    private richContentController: AbortController | null = null;
    private richContentLease: ReaderRichContentLease | null = null;
    private resolveRichContent: ReaderRichContentResolver = prepareReaderRichContent;
    private readonly richImageListeners = new WeakSet<HTMLImageElement>();
    private katexCssToken = 0;
    private statusTimer: number | null = null;
    private renderCodeInReader = true;
    private contentCleanup: ContentCleanupSettings = DEFAULT_CONTENT_CLEANUP_SETTINGS;
    private appearance: AppearanceSnapshot = createAppearanceSnapshot('light');
    private closing = false;
    private motionNeedsOpen = false;
    private onSelectionChange: (() => void) | null = null;
    private onPointerUp: (() => void) | null = null;
    private selectionRafId: number | null = null;
    private onSurfacePointerDown: ((event: PointerEvent) => void) | null = null;
    private onSurfaceDragStart: ((event: DragEvent) => void) | null = null;
    private onSurfaceDragOver: ((event: DragEvent) => void) | null = null;
    private onSurfaceDrop: ((event: DragEvent) => void) | null = null;
    private onSurfaceDragEnd: ((event: DragEvent) => void) | null = null;
    private onShadowCopy: EventListener | null = null;
    private readerBodyEl: HTMLElement | null = null;
    private onReaderBodyScroll: (() => void) | null = null;
    private outlineScrollFrame: number | null = null;
    private outlineMarkdownRoot: HTMLElement | null = null;
    private outlineHeadings = new Map<string, HTMLElement | null>();
    private outlineButtons = new Map<string, HTMLElement>();
    private activeOutlineButton: HTMLElement | null = null;
    private readerScrollRestoreFrame: number | null = null;
    private restoringReaderScrollPosition = false;
    private readonly readerScrollProgress = new Map<string, number>();
    private renderedAtomicElements: SelectedAtomicUnit[] = [];
    private commentSelectionSnapshot: ReaderCommentSelectionSnapshot | null = null;
    private commentPersistentLayer: HTMLElement | null = null;
    private commentTransientLayer: HTMLElement | null = null;
    private activeCommentId: string | null = null;
    private stickyDragBlockId: string | null = null;
    private stickyResizeCleanup: (() => void) | null = null;
    private panelResizeCleanup: (() => void) | null = null;
    private stickyDragCleanup: (() => void) | null = null;
    private commentExportSettings: ReaderCommentExportSettings = createDefaultReaderCommentExportSettings();
    private readonly persistAnnotations = true;
    private annotationDocument: ReaderAnnotationDocument | null = null;
    private readonly highlights = new HighlightSession(() => this.syncCommentUi(), () => this.notify(t('highlightLoadFailed')));
    private highlightSaving = false;
    private readonly persistentComments = new PersistentComments(readerAnnotationsClient);
    private persistentCommentsLoaded = false;
    private showGeneration = 0;
    private unsubscribeAnnotationChanges: (() => void) | null = null;
    private readonly focusLifecycle = new SurfaceFocusLifecycle();
    private readonly workflow = new ReaderWorkflow();
    private state: ReaderPanelState = {
        visible: false,
        fullscreen: false,
        defaultOpenMode: DEFAULT_READER_OPEN_MODE,
        panelSizeRatio: DEFAULT_READER_PANEL_SIZE_RATIO,
        bodyFontSizePx: DEFAULT_READER_BODY_FONT_SIZE_PX,
        detachedNoticeConfirmed: false,
        renderedHtml: '',
        renderedMarkdownSource: '',
        renderedAtomicUnits: [],
        outlineItems: [],
        activeOutlineId: '',
        showOutlineInReader: true,
        selectedAtomicUnitIds: [],
        selectionSourceText: '',
        selectionExport: '',
        userPromptDisplay: createEmptyReaderRenderResult().userPromptDisplay,
        statusText: '',
        contentMaxWidthPx: DEFAULT_READER_CONTENT_MAX_WIDTH_PX,
        stickyOpen: false,
        stickyWidthPx: STICKY_WIDTH_DEFAULT_PX,
        stickyBlocks: [],
    };

    constructor(private readonly host: ReaderHostAdapter = new BrowserReaderHostAdapter()) {}

    setAppearance(snapshot: AppearanceSnapshot): void {
        if (areAppearanceSnapshotsEqual(this.appearance, snapshot)) return;
        const fontChanged = this.appearance.overrides.baseFontScale !== snapshot.overrides.baseFontScale;
        const restore = fontChanged && this.state.visible ? this.captureLayoutPosition() : undefined;
        this.appearance = snapshot;
        this.overlaySession?.setAppearance(snapshot);
        this.commentPopover.setAppearance(snapshot);
        // Rebuilding the shell would discard native selections and unsent drafts in footer actions.
        if (this.state.visible && fontChanged) {
            restore?.();
            this.settingsPopover.reposition();
            this.syncActiveOutlineFromScroll();
            this.syncCommentUi();
        }
    }

    isVisible(): boolean {
        return this.state.visible;
    }

    isShowingConversationReader(): boolean {
        return this.state.visible && this.workflow.options.profile === 'conversation-reader';
    }

    getItemsSnapshot(): ReaderItem[] {
        return this.workflow.getItemsSnapshot();
    }

    async focusAnnotation(annotationId: string, assistantMessageId?: string | null): Promise<boolean> {
        const documentKey = readerAnnotationDocumentKeyOrNull(this.annotationDocument);
        let highlightedRecord: ReaderCommentRecord | undefined;
        if (annotationId.startsWith('highlight:')) {
            await this.highlights.reload();
            if (readerAnnotationDocumentKeyOrNull(this.annotationDocument) !== documentKey) return false;
            const highlight = this.highlights.list().find(record => `highlight:${record.id}` === annotationId);
            if (!highlight || (assistantMessageId && highlight.target.assistantMessageId !== assistantMessageId)) return false;
            highlightedRecord = highlightAnchor(highlight);
            assistantMessageId = highlight.target.assistantMessageId;
        }
        const itemIndex = this.workflow.items.findIndex((item) => (
            (Boolean(assistantMessageId) && item.meta?.assistantMessageId === assistantMessageId)
            || this.persistentComments.forItem(item.id).some(record => record.id === annotationId)
        ));
        if (itemIndex < 0) return false;
        if (itemIndex !== this.workflow.index) {
            this.saveCurrentReaderScrollPosition();
            this.workflow.jump(itemIndex);
            await this.renderCurrentContent({ restoreScrollPosition: false });
        }
        if (readerAnnotationDocumentKeyOrNull(this.annotationDocument) !== documentKey) return false;
        this.cancelPendingReaderScrollRestore();
        const record = highlightedRecord ?? this.getCurrentComments('created').find((candidate) => candidate.id === annotationId);
        if (!record) return false;
        const root = this.getMarkdownRoot();
        const resolved = root ? resolveReaderCommentAnchor(root, record) : null;
        if (!resolved || (!resolved.range && resolved.units.length === 0)) return false;
        if (highlightedRecord) {
            if (resolved.unionRect) this.scrollCommentRectIntoView(resolved.unionRect);
            this.syncCommentUi();
            return true;
        }
        const panel = this.overlaySession?.surfaceRoot.querySelector<HTMLElement>('.panel-window--reader');
        if (!panel) return false;
        this.openExistingComment(record, panel.getBoundingClientRect(), { scrollIntoView: true });
        return true;
    }

    setRenderCodeInReader(enabled: boolean): void {
        if (this.renderCodeInReader === enabled) return;
        this.renderCodeInReader = enabled;
        if (this.state.visible) {
            void this.renderCurrentContent();
        }
    }

    setCommentExportSettings(settings: AppSettings['reader']['commentExport']): void {
        this.commentExportSettings = normalizeReaderCommentExportSettings(settings);
        this.syncReaderSettingsSurfaces();
    }



    setContentMaxWidthPx(widthPx: number): void {
        const next = normalizeReaderContentMaxWidthPx(widthPx);
        if (this.state.contentMaxWidthPx === next) return;
        this.state.contentMaxWidthPx = next;
        this.settingsPopover.updateSettings(this.getReaderSettingsSnapshot());
        this.syncReadingLayout();
    }

    setShowOutlineInReader(enabled: boolean): void {
        const next = Boolean(enabled);
        if (this.state.showOutlineInReader === next) return;
        this.state.showOutlineInReader = next;
        this.settingsPopover.updateSettings(this.getReaderSettingsSnapshot());
        if (this.state.visible) this.render();
    }

    setReaderSettingsController(controller: ReaderPanelSettingsController | null): void {
        this.settingsController = controller;
    }

    setPromptManagerController(controller: ReaderPanelPromptManagerController | null): void {
        this.promptManagerController = controller;
    }

    setShortcutSettings(settings: ShortcutSettings): void {
        this.shortcutSettings = normalizeShortcutSettings(settings);
    }

    tryExecuteSelectionShortcut(commandId: ShortcutCommandId): boolean {
        if (!commandId.startsWith('selection.') || !this.state.visible || this.closing || !this.overlaySession) return false;
        // Capture now rather than borrowing the last toolbar snapshot. A keyboard
        // action must also work when selection buttons are hidden or never shown.
        this.syncAtomicSelection(false);
        const selection = this.commentSelectionSnapshot;
        const root = this.getMarkdownRoot();
        if (!selection || !root || (!selection.hasSelection && selection.selectedUnits.length < 1)) return false;
        if (commandId === 'selection.copyMarkdown') {
            if (!this.materializeSelectionExport(selection).trim()) return false;
            void this.copySelection(selection, root);
            return true;
        }
        if (commandId === 'selection.annotate') return this.annotateSelection(selection, root.getBoundingClientRect());
        const color: HighlightColor = commandId === 'selection.highlight.blue' ? 'blue'
            : commandId === 'selection.highlight.red' ? 'red' : 'yellow';
        const item = this.getCurrentItem();
        if (!item || !this.annotationDocument || !this.getAnnotationTarget(item) || this.highlightSaving
            || !isHighlightableTextSelection(selection.range, root)) return false;
        void this.highlightSelection(selection, color);
        return true;
    }

    setReaderSettings(settings: AppSettings['reader']): void {
        const previous = this.getReaderSettingsSnapshot();
        const normalized = this.normalizeReaderSettings(settings);
        this.selectionToolbarActions = normalized.selectionToolbar;
        this.renderCodeInReader = normalized.renderCodeInReader;
        this.showImagesInReader = normalized.showImagesInReader;
        this.readingStyle = normalized.readingStyle;
        this.state.showOutlineInReader = normalized.showOutlineInReader;
        this.state.defaultOpenMode = normalized.defaultOpenMode;
        this.state.panelSizeRatio = normalized.panelSizeRatio;
        this.state.bodyFontSizePx = normalized.bodyFontSizePx;
        this.state.detachedNoticeConfirmed = normalized.detachedNoticeConfirmed;
        this.state.contentMaxWidthPx = normalized.contentMaxWidthPx;
        this.commentExportSettings = normalized.commentExport;
        this.syncReaderSettingsSurfaces();
        this.syncTransientCommentUi();
        if (this.state.visible) {
            if (previous.defaultOpenMode !== normalized.defaultOpenMode && normalized.defaultOpenMode === 'panel') {
                this.state.fullscreen = false;
            }
            const needsContentRender = previous.renderCodeInReader !== normalized.renderCodeInReader
                || previous.showImagesInReader !== normalized.showImagesInReader;
            const layoutChanged = previous.readingStyle !== normalized.readingStyle
                || previous.defaultOpenMode !== normalized.defaultOpenMode
                || previous.panelSizeRatio.widthRatio !== normalized.panelSizeRatio.widthRatio
                || previous.panelSizeRatio.heightRatio !== normalized.panelSizeRatio.heightRatio
                || previous.bodyFontSizePx !== normalized.bodyFontSizePx
                || previous.contentMaxWidthPx !== normalized.contentMaxWidthPx;
            if (needsContentRender) {
                void this.renderCurrentContent();
            } else if (previous.showOutlineInReader !== normalized.showOutlineInReader) {
                this.render();
            } else if (layoutChanged) {
                this.syncReadingLayout();
            }
        }
    }

    setContentCleanupSettings(settings: ContentCleanupSettings): void {
        if (this.contentCleanup.preserveLinks === settings.preserveLinks
            && this.contentCleanup.includeCodeBlocks === settings.includeCodeBlocks) return;
        this.contentCleanup = { ...settings };
        if (this.overlaySession) void this.renderCurrentContent({ restoreScrollPosition: true });
    }

    getCommentExportContext(): ReaderCommentExportContext | null {
        const comments = this.getCurrentComments();
        return {
            comments: comments.map((record) => ({ ...record })),
            listReaderPrompts: () => this.listReaderPrompts(),
            template: this.commentExportSettings.template.map((segment) => ({ ...segment })),
            promptPosition: this.commentExportSettings.promptPosition,
            sortMode: this.commentExportSettings.sortMode,
        };
    }

    async show(items: ReaderItem[], startIndex: number, theme: Theme, options?: ReaderPanelShowOptions): Promise<void> {
        this.clearRichContentAssets();
        this.resolveRichContent = options?.resolveRichContent ?? prepareReaderRichContent;
        if (!this.closing) this.saveCurrentReaderScrollPosition();
        this.cancelPendingReaderScrollRestore();
        if (this.overlaySession && this.closing && !this.overlaySession.cancelSurfaceClose()) {
            this.unmount();
        }
        if (!this.overlaySession) this.focusLifecycle.capture();
        // A live appearance update during annotation hydration must win over the opening theme.
        if (this.appearance.theme !== theme) {
            this.setAppearance(createAppearanceSnapshot(theme, this.appearance.overrides));
        }
        const generation = ++this.showGeneration;
        this.workflow.open(items, startIndex, options);
        const nextAnnotationDocument = options?.annotationDocument ? readMarkDocumentTitle(options.annotationDocument) : null;
        const documentChanged = readerAnnotationDocumentKeyOrNull(this.annotationDocument) !== readerAnnotationDocumentKeyOrNull(nextAnnotationDocument);
        this.annotationDocument = nextAnnotationDocument;
        this.highlights.bind(nextAnnotationDocument);
        if (documentChanged) {
            if (this.overlaySession) this.commentPopover.close(this.overlaySession.shadow, false);
            this.unsubscribeAnnotationChanges?.();
            this.unsubscribeAnnotationChanges = null;
            this.persistentComments.bind(nextAnnotationDocument);
            this.persistentCommentsLoaded = false;
        }
        if (this.annotationDocument && !this.unsubscribeAnnotationChanges) {
            const document = this.annotationDocument;
            this.unsubscribeAnnotationChanges = subscribeReaderAnnotationChanges(document, () => {
                void this.loadPersistentComments(document).then(() => {
                    if (this.state.visible) {
                        this.syncCommentUi();
                        this.syncCommentControls();
                        this.annotationManagerPopover.update(this.getCurrentAnnotationEntries());
                    }
                });
            });
        }
        if (this.annotationDocument && !this.persistentCommentsLoaded) {
            await this.loadPersistentComments(this.annotationDocument);
        }
        if (generation !== this.showGeneration) return;
        this.state.visible = true;
        this.state.fullscreen = this.state.defaultOpenMode === 'fullscreen';
        this.state.renderedHtml = '';
        this.state.renderedMarkdownSource = '';
        this.state.renderedAtomicUnits = [];
        this.state.outlineItems = [];
        this.state.activeOutlineId = '';
        this.state.selectedAtomicUnitIds = [];
        this.state.selectionSourceText = '';
        this.state.selectionExport = '';
        this.state.userPromptDisplay = createEmptyReaderRenderResult(this.workflow.currentItem?.userPrompt ?? '').userPromptDisplay;
        this.state.statusText = '';
        this.state.panelSizeRatio = normalizeReaderPanelSizeRatio(this.state.panelSizeRatio);
        this.closing = false;
        this.motionNeedsOpen = !this.overlaySession;
        this.mount();
        this.render(false);

        await this.renderCurrentContent();
        if (this.workflow.options.profile === 'conversation-reader' && this.overlaySession) {
            void showChangelogNoticeIfNeeded({
                modalHost: this.overlaySession.modalHost,
                loggerScope: 'ReaderPanel',
                resolveAssetUrl: (assetPath) => this.host.resolveAssetUrl(assetPath),
            });
        }
    }

    async appendItem(item: ReaderItem): Promise<void> {
        this.workflow.append([item]);
        this.render();
    }

    appendItems(items: readonly ReaderItem[]): void {
        if (!this.isShowingConversationReader() || !this.workflow.currentItem || items.length === 0) return;
        this.workflow.append(items);
        this.syncPagination();
    }

    async replaceItems(items: ReaderItem[], options?: ReaderPanelReplaceItemsOptions): Promise<void> {
        if (!this.isShowingConversationReader()) return;
        const previousItem = this.workflow.currentItem;
        const previousKey = previousItem
            ? getReaderScrollPositionKey(previousItem, this.workflow.options.profile)
            : null;
        this.saveCurrentReaderScrollPosition();
        const previousProgress = previousKey ? this.readerScrollProgress.get(previousKey) : undefined;
        this.workflow.replaceItems(items, options);
        const nextItem = this.workflow.currentItem;
        if (options?.preserveCurrentIdentity && previousProgress !== undefined && nextItem) {
            const nextKey = getReaderScrollPositionKey(nextItem, this.workflow.options.profile);
            if (nextKey !== previousKey && !this.readerScrollProgress.has(nextKey)) {
                this.readerScrollProgress.set(nextKey, previousProgress);
            }
        }
        this.cancelPendingReaderScrollRestore();
        // An immediately opened local answer may join the pool while the user is typing.
        // Refresh its controls and annotations without moving the live draft to another item.
        if (options?.preserveCurrentIdentity && previousItem && nextItem && this.state.renderedHtml
            && isLocalAnswerPromotion(previousItem, nextItem, this.annotationDocument)
            && this.overlaySession?.surfaceRoot.querySelector('[data-role="footer-left-actions"] > .send-popover textarea')) {
            this.renderActions('header');
            this.syncPagination();
            this.syncCommentUi();
            this.syncCommentControls();
            return;
        }
        this.state.renderedHtml = '';
        this.state.renderedMarkdownSource = '';
        this.state.renderedAtomicUnits = [];
        this.state.outlineItems = [];
        this.state.activeOutlineId = '';
        this.state.selectedAtomicUnitIds = [];
        this.state.selectionSourceText = '';
        this.state.selectionExport = '';
        this.state.userPromptDisplay = createEmptyReaderRenderResult(this.workflow.currentItem?.userPrompt ?? '').userPromptDisplay;
        this.commentSelectionSnapshot = null;
        this.render(false);
        await this.renderCurrentContent();
    }

    hide(): void {
        if (this.closing) return;
        this.clearRichContentAssets();
        this.contentRenderToken += 1;
        this.saveCurrentReaderScrollPosition();
        this.cancelPendingReaderScrollRestore();
        this.state.visible = false;
        const panel = this.overlaySession?.surfaceRoot.querySelector<HTMLElement>('.panel-window');
        const backdrop = this.overlaySession?.backdropRoot.querySelector<HTMLElement>('.panel-stage__overlay');
        if (this.overlaySession && panel) {
            this.closing = true;
            const closeStarted = this.overlaySession.closeSurface({
                surface: panel,
                backdrop,
                onClosed: () => this.unmount(),
            });
            if (closeStarted) return;
        }
        this.unmount();
    }

    private handleEscape(): void {
        if (this.overlaySession?.modalHost.isOpen()) {
            this.overlaySession.modalHost.closeTop();
        } else if (this.commentExportPopover.isOpen()) {
            this.commentExportPopover.requestClose();
        } else {
            this.requestClose();
        }
    }

    private requestClose(): void {
        const customClose = this.workflow.options.onRequestClose;
        if (!customClose) {
            this.hide();
            return;
        }
        void Promise.resolve(customClose()).catch((error) => {
            const message = error instanceof Error ? error.message : 'Unable to close Reader';
            this.notify(message);
        });
    }

    notify(text: string, timeoutMs: number = 1400): void {
        this.setStatus(text);
        if (this.statusTimer) this.host.window.clearTimeout(this.statusTimer);
        this.statusTimer = this.host.window.setTimeout(() => this.setStatus(''), timeoutMs);
    }

    private mount(): void {
        if (this.overlaySession) return;

        const session = new OverlaySession({
            id: 'aimd-reader-panel-host',
            theme: this.appearance.theme,
            themeOverrides: this.appearance.overrides,
            surfaceCss: getReaderSurfaceCss(),
            modalStyles: 'in-panel',
            lockScroll: true,
            surfaceStyleId: 'aimd-reader-panel-structure',
            overlayStyleId: 'aimd-reader-panel-overlay-extra',
            profile: 'panel',
            responsiveProfile: {
                viewportGutterPx: 24,
                maxWidthCss: 'calc(100vw - (var(--aimd-space-6) * 2))',
                maxHeightCss: 'calc(100vh - (var(--aimd-space-6) * 2))',
                collision: 'clamp',
                scrollOwner: 'content',
                narrowFallback: 'fullscreen',
            },
        });

        this.overlaySession = session;
        this.tooltipDelegate = new TooltipDelegate(session.shadow, { upgradeTitles: false });

        session.syncBackdropDismiss(() => this.requestClose());
        session.surfaceRoot.addEventListener('click', (event) => void this.handleSurfaceClick(event));
        this.onSurfacePointerDown = (event: PointerEvent) => this.handleSurfacePointerDown(event);
        this.onSurfaceDragStart = (event: DragEvent) => this.handleSurfaceDragStart(event);
        this.onSurfaceDragOver = (event: DragEvent) => this.handleSurfaceDragOver(event);
        this.onSurfaceDrop = (event: DragEvent) => this.handleSurfaceDrop(event);
        this.onSurfaceDragEnd = () => { this.stickyDragBlockId = null; };
        session.surfaceRoot.addEventListener('pointerdown', this.onSurfacePointerDown);
        session.surfaceRoot.addEventListener('dragstart', this.onSurfaceDragStart);
        session.surfaceRoot.addEventListener('dragover', this.onSurfaceDragOver);
        session.surfaceRoot.addEventListener('drop', this.onSurfaceDrop);
        session.surfaceRoot.addEventListener('dragend', this.onSurfaceDragEnd);

        this.onKeyDown = (event: KeyboardEvent) => {
            // Send handles draft dismissal locally but still shares Reader's prompt shortcuts.
            if (event.key === 'Escape' && event.composedPath().some(node => node instanceof HTMLElement && node.classList.contains('send-popover'))) return;
            const pages = session.surfaceRoot.querySelector<HTMLElement>('.reader-pages:not([hidden])');
            const input = event.composedPath().find(node => node instanceof HTMLInputElement && node.dataset.role === 'reader-page-input') as HTMLInputElement | undefined;
            if (input && (event.key === 'Enter' || (event.key === 'Escape' && !pages))) {
                if (event.isComposing || event.keyCode === 229) return;
                event.preventDefault();
                event.stopPropagation();
                const page = /^\d+$/.test(input.value.trim()) ? Number(input.value) : NaN;
                if (event.key === 'Enter' && Number.isInteger(page) && page >= 1 && page <= this.workflow.items.length) void this.jumpTo(page - 1, true);
                else input.value = String(this.workflow.index + 1);
                return;
            }
            if (event.key === 'Escape' && !event.isComposing && pages) {
                event.preventDefault();
                event.stopPropagation();
                pages.hidden = true;
                session.surfaceRoot.querySelector<HTMLButtonElement>('.reader-dots .reader-dot--active')?.focus();
                pages.hidden = true;
                this.tooltipDelegate?.hide();
                return;
            }
            // The pager and Reader shortcuts handle Escape before the bubbling dialog scope.
            if (event.key === 'Escape' && isShortcutEventEligible(event, { owner: session.host, allowEditable: true })) {
                event.preventDefault();
                event.stopPropagation();
                this.handleEscape();
                return;
            }
            if (!isShortcutEventEligible(event, { owner: session.host })) return;
            const platform = getShortcutPlatform();
            for (const id of SHORTCUT_COMMAND_IDS) {
                const binding = getEffectiveBinding(this.shortcutSettings, id, platform);
                if (!binding || !chordMatchesEvent(binding, event, platform)) continue;
                if (id.startsWith('selection.')) {
                    // Preserve the existing native copy-event path for Mod+C.
                    if (id === 'selection.copyMarkdown' && binding.code === 'KeyC' && !binding.shift && !binding.alt) return;
                    if (!this.tryExecuteSelectionShortcut(id)) return;
                } else if (id === 'navigation.previous' || id === 'navigation.next') {
                    const nextIndex = this.workflow.index + (id === 'navigation.previous' ? -1 : 1);
                    if (nextIndex < 0 || nextIndex >= this.workflow.items.length) return;
                    void this.go(id === 'navigation.previous' ? -1 : 1);
                } else continue;
                event.preventDefault();
                event.stopPropagation();
                return;
            }
            if (!event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
                && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
                this.scrollReaderBodyByKeyboard(event);
            }
        };
        session.host.addEventListener('keydown', this.onKeyDown, true);

        this.onSelectionChange = () => this.scheduleAtomicSelectionSync();
        this.onPointerUp = () => {
            if (this.selectionRafId !== null) {
                this.host.window.cancelAnimationFrame(this.selectionRafId);
                this.selectionRafId = null;
            }
            this.syncAtomicSelection(false);
        };
        this.onShadowCopy = (event: Event) => this.handleAtomicCopy(event as ClipboardEvent);
        this.host.document.addEventListener('selectionchange', this.onSelectionChange);
        this.host.document.addEventListener('pointerup', this.onPointerUp);
        session.shadow.addEventListener('copy', this.onShadowCopy, true);

        const katexUrl = this.getKatexUrl();
        if (katexUrl) ensureReaderStylesheetLink(session.shadow, katexUrl, 'aimd-reader-panel-katex');

        if (!this.unsubscribeLocale) {
            this.unsubscribeLocale = subscribeLocaleChange(() => this.render());
        }
    }

    private unmount(): void {
        this.clearPagerInteraction();
        this.clearRichContentAssets();
        this.showGeneration += 1;
        this.unsubscribeAnnotationChanges?.();
        this.unsubscribeAnnotationChanges = null;
        this.highlights.dispose();
        this.persistentComments.bind(null);
        this.annotationDocument = null;
        this.persistentCommentsLoaded = false;
        if (this.overlaySession?.host && this.onKeyDown) {
            this.overlaySession.host.removeEventListener('keydown', this.onKeyDown, true);
        }
        this.onKeyDown = null;
        if (this.overlaySession?.surfaceRoot && this.onSurfacePointerDown) {
            this.overlaySession.surfaceRoot.removeEventListener('pointerdown', this.onSurfacePointerDown);
        }
        if (this.overlaySession?.surfaceRoot && this.onSurfaceDragStart) {
            this.overlaySession.surfaceRoot.removeEventListener('dragstart', this.onSurfaceDragStart);
        }
        if (this.overlaySession?.surfaceRoot && this.onSurfaceDragOver) {
            this.overlaySession.surfaceRoot.removeEventListener('dragover', this.onSurfaceDragOver);
        }
        if (this.overlaySession?.surfaceRoot && this.onSurfaceDrop) {
            this.overlaySession.surfaceRoot.removeEventListener('drop', this.onSurfaceDrop);
        }
        if (this.overlaySession?.surfaceRoot && this.onSurfaceDragEnd) {
            this.overlaySession.surfaceRoot.removeEventListener('dragend', this.onSurfaceDragEnd);
        }
        this.onSurfacePointerDown = null;
        this.onSurfaceDragStart = null;
        this.onSurfaceDragOver = null;
        this.onSurfaceDrop = null;
        this.onSurfaceDragEnd = null;
        this.stickyResizeCleanup?.();
        this.stickyResizeCleanup = null;
        this.panelResizeCleanup?.();
        this.panelResizeCleanup = null;
        this.stickyDragCleanup?.();
        this.stickyDragCleanup = null;
        this.stickyDragBlockId = null;
        if (this.selectionRafId !== null) {
            this.host.window.cancelAnimationFrame(this.selectionRafId);
            this.selectionRafId = null;
        }
        if (this.onSelectionChange) this.host.document.removeEventListener('selectionchange', this.onSelectionChange);
        if (this.onPointerUp) this.host.document.removeEventListener('pointerup', this.onPointerUp);
        if (this.overlaySession?.shadow && this.onShadowCopy) {
            this.overlaySession.shadow.removeEventListener('copy', this.onShadowCopy, true);
        }
        this.onSelectionChange = null;
        this.onPointerUp = null;
        this.onShadowCopy = null;
        this.cancelPendingReaderScrollRestore();
        this.clearReaderBodyScrollListener();
        this.outlineMarkdownRoot = null;
        this.outlineHeadings.clear();
        this.outlineButtons.clear();
        this.activeOutlineButton = null;
        this.renderedAtomicElements = [];
        this.commentSelectionSnapshot = null;
        this.commentPersistentLayer = null;
        this.commentTransientLayer = null;
        this.activeCommentId = null;
        if (this.overlaySession?.shadow) {
            this.commentPopover.destroy();
            this.commentExportPopover.close(this.overlaySession.shadow);
            this.commentListPopover.close();
            this.annotationManagerPopover.close();
            this.settingsPopover.close();
            this.commentPromptPicker.close(this.overlaySession.shadow);
        }

        if (this.statusTimer) {
            this.host.window.clearTimeout(this.statusTimer);
            this.statusTimer = null;
        }

        this.contentRenderToken += 1;
        this.katexCssToken += 1;
        this.tooltipDelegate?.disconnect();
        this.tooltipDelegate = null;
        this.unsubscribeLocale?.();
        this.unsubscribeLocale = null;
        this.overlaySession?.unmount();
        this.overlaySession = null;
        this.focusLifecycle.restore(this.host.document);
        this.closing = false;
        this.motionNeedsOpen = false;
    }

    private async handleSurfaceClick(event: Event): Promise<void> {
        const target = event.target as HTMLElement | null;
        if (!target?.closest('.reader-footer__center')) {
            const pages = this.overlaySession?.surfaceRoot.querySelector<HTMLElement>('.reader-pages');
            if (pages) pages.hidden = true;
        }
        const actionEl = target?.closest<HTMLElement>('[data-action]');
        if (!actionEl) return;

        const action = actionEl.dataset.action;
        switch (action) {
            case 'close-panel':
                this.requestClose();
                return;
            case 'reader-prev':
                await this.go(-1);
                return;
            case 'reader-next':
                await this.go(1);
                return;
            case 'reader-jump': {
                const index = Number(actionEl.dataset.index ?? -1);
                if (Number.isFinite(index) && index >= 0) this.jumpTo(index);
                return;
            }
            case 'reader-outline-jump': {
                const outlineId = actionEl.dataset.outlineId ?? '';
                if (outlineId) this.jumpToOutline(outlineId);
                return;
            }
            case 'reader-copy':
                await this.copyCurrent();
                return;
            case 'reader-comment-list':
                if (this.annotationDocument) void this.openAnnotationManager();
                else this.openCommentListPopover();
                return;
            case 'reader-copy-comments':
                void this.openCommentExportPopover();
                return;
            case 'reader-settings':
                this.openReaderSettingsPopover(actionEl);
                return;
            case 'reader-copy-code':
                await this.copyCodeBlock(actionEl);
                return;
            case 'reader-code-wrap-toggle':
                toggleReaderCodeWrap(actionEl);
                return;
            case 'reader-fullscreen':
                this.toggleFullscreen();
                return;
            case 'reader-open-conversation':
                this.openConversation();
                return;
            case 'reader-sticky-toggle':
                this.toggleStickyWorkspace();
                return;
            case 'reader-sticky-delete':
                this.deleteStickyBlock(actionEl.dataset.stickyId ?? '');
                return;
            default:
                return;
        }
    }

    private handleSurfacePointerDown(event: PointerEvent): void {
        // Moving focus into the header after a pointer selection starts can clear it in Firefox.
        this.focusLifecycle.cancelPendingFocus();
        const target = event.target as HTMLElement | null;
        const dragHandle = target?.closest<HTMLElement>('[data-action="reader-sticky-drag"]');
        if (dragHandle) {
            this.startStickyPointerDrag(event, dragHandle.dataset.stickyId ?? '');
            return;
        }

        const panelResizeHandle = target?.closest<HTMLElement>('[data-action="reader-panel-resize"]');
        if (panelResizeHandle) {
            this.startPanelResize(event, panelResizeHandle);
            return;
        }

        const handle = target?.closest<HTMLElement>('[data-action="reader-sticky-resize"]');
        if (!handle || !this.overlaySession) return;
        event.preventDefault();
        event.stopPropagation();

        const startX = event.clientX;
        const startWidth = this.state.stickyWidthPx;
        const panel = handle.closest<HTMLElement>('.reader-sticky-panel');

        const onMove = (moveEvent: PointerEvent) => {
            const nextWidth = this.clampStickyWidth(startWidth + moveEvent.clientX - startX);
            this.state.stickyWidthPx = nextWidth;
            panel?.style.setProperty('--_reader-sticky-width', `${nextWidth}px`);
        };
        const onUp = () => {
            this.host.document.removeEventListener('pointermove', onMove);
            this.host.document.removeEventListener('pointerup', onUp);
            this.stickyResizeCleanup = null;
            this.render();
        };

        this.stickyResizeCleanup?.();
        this.stickyResizeCleanup = onUp;
        this.host.document.addEventListener('pointermove', onMove);
        this.host.document.addEventListener('pointerup', onUp, { once: true });
    }

    private startPanelResize(event: PointerEvent, handle: HTMLElement): void {
        if (!this.overlaySession || this.state.fullscreen) return;
        event.preventDefault();
        event.stopPropagation();

        const panel = handle.closest<HTMLElement>('.panel-window--reader');
        if (!panel) return;

        const rect = panel.getBoundingClientRect();
        const startX = event.clientX;
        const startY = event.clientY;
        const startWidth = rect.width;
        const startHeight = rect.height;
        const previousRatio = normalizeReaderPanelSizeRatio(this.state.panelSizeRatio);
        const restorePosition = this.captureLayoutPosition();
        let nextRatio = previousRatio;

        const onMove = (moveEvent: PointerEvent) => {
            moveEvent.preventDefault();
            const nextWidthPx = startWidth + ((moveEvent.clientX - startX) * 2);
            const nextHeightPx = startHeight + ((moveEvent.clientY - startY) * 2);
            nextRatio = this.clampPanelSizeRatio({
                widthRatio: nextWidthPx / Math.max(1, this.host.window.innerWidth),
                heightRatio: nextHeightPx / Math.max(1, this.host.window.innerHeight),
            });
            this.state.panelSizeRatio = nextRatio;
            panel.style.setProperty('--_reader-panel-width-ratio', String(nextRatio.widthRatio));
            panel.style.setProperty('--_reader-panel-height-ratio', String(nextRatio.heightRatio));
        };
        const onUp = () => {
            this.host.document.removeEventListener('pointermove', onMove);
            this.host.document.removeEventListener('pointerup', onUp);
            this.panelResizeCleanup = null;
            this.state.panelSizeRatio = nextRatio;
            this.settingsPopover.updateSettings(this.getReaderSettingsSnapshot());
            this.syncReadingLayout(restorePosition);
            void (async () => {
                try {
                    await this.settingsController?.onChange({ panelSizeRatio: nextRatio });
                } catch (error) {
                    if (this.state.panelSizeRatio === nextRatio) {
                        this.state.panelSizeRatio = previousRatio;
                        this.settingsPopover.updateSettings(this.getReaderSettingsSnapshot());
                        this.syncReadingLayout();
                    }
                    this.reportReaderSettingsWriteError(error);
                }
            })();
        };

        this.panelResizeCleanup?.();
        this.panelResizeCleanup = onUp;
        this.host.document.addEventListener('pointermove', onMove);
        this.host.document.addEventListener('pointerup', onUp, { once: true });
    }

    private clampPanelSizeRatio(ratio: AppSettings['reader']['panelSizeRatio']): AppSettings['reader']['panelSizeRatio'] {
        return {
            widthRatio: Math.min(MAX_READER_PANEL_WIDTH_RATIO, Math.max(MIN_READER_PANEL_WIDTH_RATIO, ratio.widthRatio)),
            heightRatio: Math.min(MAX_READER_PANEL_HEIGHT_RATIO, Math.max(MIN_READER_PANEL_HEIGHT_RATIO, ratio.heightRatio)),
        };
    }

    private startStickyPointerDrag(event: PointerEvent, sourceId: string): void {
        if (!sourceId || !this.overlaySession) return;
        event.preventDefault();
        event.stopPropagation();

        this.stickyDragCleanup?.();
        this.stickyDragBlockId = sourceId;
        this.setStickyDragState(sourceId, true);

        const onMove = (moveEvent: PointerEvent) => {
            if (!this.stickyDragBlockId) return;
            moveEvent.preventDefault();
            const target = this.findStickyBlockAtPointer(moveEvent.clientY);
            const targetId = target?.dataset.stickyId ?? '';
            if (!targetId || targetId === this.stickyDragBlockId) return;
            this.reorderStickyBlock(this.stickyDragBlockId, targetId);
            this.setStickyDragState(this.stickyDragBlockId, true);
        };
        const onEnd = () => {
            const draggedId = this.stickyDragBlockId;
            this.host.document.removeEventListener('pointermove', onMove);
            this.host.document.removeEventListener('pointerup', onEnd);
            this.host.document.removeEventListener('pointercancel', onEnd);
            this.stickyDragCleanup = null;
            this.stickyDragBlockId = null;
            if (draggedId) this.setStickyDragState(draggedId, false);
        };

        this.stickyDragCleanup = onEnd;
        this.host.document.addEventListener('pointermove', onMove);
        this.host.document.addEventListener('pointerup', onEnd, { once: true });
        this.host.document.addEventListener('pointercancel', onEnd, { once: true });
    }

    private findStickyBlockAtPointer(clientY: number): HTMLElement | null {
        const blocks = Array.from(this.overlaySession?.surfaceRoot.querySelectorAll<HTMLElement>('[data-role="reader-sticky-block"]') ?? []);
        return blocks.find((block) => {
            const rect = block.getBoundingClientRect();
            return clientY >= rect.top && clientY <= rect.bottom;
        }) ?? null;
    }

    private setStickyDragState(id: string, dragging: boolean): void {
        const block = Array.from(this.overlaySession?.surfaceRoot.querySelectorAll<HTMLElement>('[data-role="reader-sticky-block"]') ?? [])
            .find((candidate) => candidate.dataset.stickyId === id);
        if (!block) return;
        if (dragging) {
            block.dataset.dragging = '1';
            return;
        }
        delete block.dataset.dragging;
    }

    private handleSurfaceDragStart(event: DragEvent): void {
        const target = event.target as HTMLElement | null;
        const handle = target?.closest<HTMLElement>('[data-action="reader-sticky-drag"]');
        if (!handle) return;
        const id = handle.dataset.stickyId ?? '';
        if (!id) return;
        this.stickyDragBlockId = id;
        event.dataTransfer?.setData('text/plain', id);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    }

    private handleSurfaceDragOver(event: DragEvent): void {
        if (!this.stickyDragBlockId) return;
        const target = event.target as HTMLElement | null;
        if (!target?.closest('[data-role="reader-sticky-block"]')) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    }

    private handleSurfaceDrop(event: DragEvent): void {
        if (!this.stickyDragBlockId) return;
        const target = event.target as HTMLElement | null;
        const block = target?.closest<HTMLElement>('[data-role="reader-sticky-block"]');
        const targetId = block?.dataset.stickyId ?? '';
        const sourceId = event.dataTransfer?.getData('text/plain') || this.stickyDragBlockId;
        this.stickyDragBlockId = null;
        if (!sourceId || !targetId || sourceId === targetId) return;
        event.preventDefault();
        this.reorderStickyBlock(sourceId, targetId);
    }

    private async go(delta: number): Promise<void> {
        this.saveCurrentReaderScrollPosition();
        this.cancelPendingReaderScrollRestore();
        if (!this.workflow.move(delta)) return;
        this.state.renderedHtml = '';
        this.state.outlineItems = [];
        this.state.activeOutlineId = '';
        this.render(false);
        await this.renderCurrentContent();
    }

    private async jumpTo(index: number, focusPageInput = false): Promise<void> {
        this.saveCurrentReaderScrollPosition();
        this.cancelPendingReaderScrollRestore();
        if (!this.workflow.jump(index)) return;
        this.state.renderedHtml = '';
        this.state.outlineItems = [];
        this.state.activeOutlineId = '';
        this.render(false);
        await this.renderCurrentContent();
        if (focusPageInput && this.workflow.index === index) {
            const input = this.overlaySession?.surfaceRoot.querySelector<HTMLInputElement>('[data-role="reader-page-input"]');
            input?.focus();
            input?.select();
        }
    }

    private async renderCurrentContent(options: { restoreScrollPosition?: boolean } = {}): Promise<void> {
        this.clearRichContentAssets();
        const item = this.workflow.currentItem;
        if (!item) {
            const empty = createEmptyReaderRenderResult();
            this.state.renderedHtml = empty.html;
            this.state.renderedMarkdownSource = empty.markdownSource;
            this.state.renderedAtomicUnits = empty.atomicUnits;
            this.state.outlineItems = empty.outlineItems;
            this.state.activeOutlineId = empty.activeOutlineId;
            this.state.selectedAtomicUnitIds = [];
            this.state.selectionSourceText = '';
            this.state.selectionExport = '';
            this.commentSelectionSnapshot = null;
            this.state.userPromptDisplay = empty.userPromptDisplay;
            this.render(false);
            this.cancelPendingReaderScrollRestore();
            return;
        }

        const token = ++this.contentRenderToken;
        const rendered = await renderReaderItem(item, {
            highlightCode: this.renderCodeInReader,
            includeImages: this.showImagesInReader,
            contentCleanup: this.contentCleanup,
            labels: {
                copyCode: this.getLabel('btnCopyText', 'Copy code'),
                enableCodeWrap: this.getLabel('readerCodeWrapEnable', 'Enable word wrap'),
                disableCodeWrap: this.getLabel('readerCodeWrapDisable', 'Disable word wrap'),
            },
        });
        if (token !== this.contentRenderToken) return;

        this.state.renderedMarkdownSource = rendered.markdownSource;
        this.state.renderedAtomicUnits = rendered.atomicUnits;
        this.state.outlineItems = rendered.outlineItems;
        this.state.activeOutlineId = rendered.activeOutlineId;
        this.state.renderedHtml = rendered.html;
        this.state.userPromptDisplay = rendered.userPromptDisplay;
        this.render(false);
        void this.ensureKatexStylesForHtml(this.state.renderedHtml, token);
        this.syncAtomicSelection(false);

        if (options.restoreScrollPosition === false) {
            this.cancelPendingReaderScrollRestore();
        } else {
            this.restoreCurrentReaderScrollPosition(item, token);
        }
        this.syncOutlineActiveState();
        if (this.showImagesInReader && item.richBlocks?.length) void this.hydrateCurrentRichContent(item, token);
    }

    private clearRichContentAssets(): void {
        this.richContentController?.abort();
        this.richContentController = null;
        const lease = this.richContentLease;
        this.richContentLease = null;
        if (lease) void Promise.resolve(lease.release()).catch(() => undefined);
        // No future render may reuse URLs after their lease is released.
        this.state.renderedHtml = '';
    }

    private async hydrateCurrentRichContent(item: ReaderItem, token: number): Promise<void> {
        const controller = new AbortController();
        this.richContentController = controller;
        let lease: ReaderRichContentLease | null = null;
        const current = () => !controller.signal.aborted && this.state.visible
            && token === this.contentRenderToken && this.workflow.currentItem === item;
        try {
            lease = await this.resolveRichContent(item, controller.signal);
            if (!current()) { await lease.release(); return; }
            const rendered = await renderReaderItem(item, {
                highlightCode: this.renderCodeInReader, contentCleanup: this.contentCleanup, richAssets: lease.assets,
                labels: { copyCode: this.getLabel('btnCopyText', 'Copy code'), enableCodeWrap: this.getLabel('readerCodeWrapEnable', 'Enable word wrap'), disableCodeWrap: this.getLabel('readerCodeWrapDisable', 'Disable word wrap') },
            });
            if (!current()) { await lease.release(); return; }
            this.richContentLease = lease;
            this.state.renderedHtml = rendered.html;
            const root = this.getMarkdownRoot();
            if (root) hydrateReaderRichSlots(root, rendered.html);
            this.bindRichContentImages();
            this.syncCommentUi();
        } catch {
            if (lease && this.richContentLease !== lease) await lease.release();
            // Base text and descriptive placeholders remain usable on failure.
        }
    }

    private bindRichContentImages(): void {
        const item = this.workflow.currentItem;
        const lease = this.richContentLease;
        const controller = this.richContentController;
        const root = this.getMarkdownRoot();
        const token = this.contentRenderToken;
        if (!item || !lease || !controller || !root) return;
        const current = () => !controller.signal.aborted && this.workflow.currentItem === item && token === this.contentRenderToken;
        for (const image of root.querySelectorAll<HTMLImageElement>('img[data-aimd-rich-block]')) {
            if (this.richImageListeners.has(image)) continue;
            const block = item.richBlocks?.find(candidate => candidate.id === image.dataset.aimdRichBlock);
            const source = image.getAttribute('src');
            const asset = lease.assets.find(asset => asset.blockId === block?.id && (asset.url === source || asset.pngFallbackUrl === source));
            if (!block || !asset) continue;
            this.richImageListeners.add(image);
            image.addEventListener('load', () => { if (current()) this.syncCommentUi(); }, { once: true, signal: controller.signal });
            image.addEventListener('error', () => {
                if (!current() || !root.contains(image)) return;
                const png = image.getAttribute('src') === asset.url ? asset.pngFallbackUrl : undefined;
                fallbackReaderRichSlot(root, block, png);
                const markup = this.host.document.createElement('div');
                markup.innerHTML = this.state.renderedHtml;
                fallbackReaderRichSlot(markup, block, png);
                this.state.renderedHtml = markup.innerHTML;
                this.syncCommentUi();
            }, { signal: controller.signal });
        }
    }

    private async copyCurrent(): Promise<void> {
        const item = this.workflow.currentItem;
        if (!item) return;

        const button = this.overlaySession?.surfaceRoot.querySelector<HTMLButtonElement>('[data-action="reader-copy"]');
        if (!button) return;

        try {
            button.disabled = true;
            const ok = await copyReaderItemMarkdownToClipboard(item, this.contentCleanup);
            showEphemeralTooltip({
                root: this.overlaySession?.shadow ?? this.host.document,
                anchor: button,
                text: ok ? t('btnCopied') : t('copyFailed'),
            });
        } finally {
            button.disabled = false;
        }
    }

    private scrollReaderBodyByKeyboard(event: KeyboardEvent): void {
        if (this.isEditableKeyboardTarget(event)) return;
        const body = this.overlaySession?.surfaceRoot.querySelector<HTMLElement>('.reader-body');
        if (!body || body.scrollHeight <= body.clientHeight) return;

        const direction = event.key === 'ArrowUp' ? -1 : 1;
        const distance = Math.max(48, Math.round(body.clientHeight * 0.12));
        event.preventDefault();
        if (typeof body.scrollBy === 'function') {
            body.scrollBy({ top: direction * distance, behavior: 'auto' });
            return;
        }
        body.scrollTop += direction * distance;
    }

    private isEditableKeyboardTarget(event: KeyboardEvent): boolean {
        const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
        const target = (path.find((node) => node instanceof HTMLElement) ?? event.target) as HTMLElement | null;
        if (!(target instanceof HTMLElement)) return false;
        if (target.isContentEditable) return true;
        return !!target.closest('input, textarea, select, [contenteditable="true"]');
    }

    private async copyCodeBlock(button: HTMLElement): Promise<void> {
        const code = button.closest('.reader-code-block')?.querySelector<HTMLElement>('pre code');
        if (!code) return;

        const copyButton = button as HTMLButtonElement;
        try {
            copyButton.disabled = true;
            const codeText = (code.textContent ?? '').replace(/\s+$/, '');
            const ok = await copyTextToClipboard(codeText);
            showEphemeralTooltip({
                root: this.overlaySession?.shadow ?? this.host.document,
                anchor: copyButton,
                text: ok ? t('btnCopied') : t('copyFailed'),
            });
        } finally {
            copyButton.disabled = false;
        }
    }

    private openConversation(): void {
        const ctx = this.getActionContext();
        if (ctx && this.workflow.options.onOpenConversation) {
            void this.workflow.options.onOpenConversation(ctx);
            return;
        }

        const item = this.workflow.currentItem;
        const url = item?.meta?.url?.trim();
        if (!url) {
            this.notify(this.getLabel('openConversationLabel', 'Conversation link unavailable'));
            return;
        }
        this.host.openExternal(url);
    }

    private openReaderSettingsPopover(opener?: HTMLElement): void {
        if (!this.overlaySession) return;
        this.settingsPopover.open({
            parent: this.overlaySession.surfaceRoot,
            opener,
            modalHost: this.overlaySession.modalHost,
            settings: this.getReaderSettingsSnapshot(),
            onPreview: (patch) => this.applyReaderSettingsPatch(patch),
            onChange: async (patch) => {
                await this.settingsController?.onChange(patch);
            },
            onError: (error) => this.reportReaderSettingsWriteError(error),
            onOpenPromptManager: this.promptManagerController
                ? (anchor) => this.promptManagerController?.onOpenManager(anchor)
                : undefined,
        });
    }

    private reportReaderSettingsWriteError(error: unknown): void {
        if (error instanceof RuntimeClientRequestError) {
            const presentation = getRuntimeFailurePresentation(
                error.failure,
                (key, fallback) => this.getLabel(key, fallback),
            );
            this.notify(presentation.message, 4000);
            return;
        }
        this.notify(error instanceof Error
            ? error.message
            : this.getLabel('runtimeRequestFailedTitle', 'AI-MarkDone could not save this setting'));
    }

    private captureLayoutPosition(): (() => void) | undefined {
        const body = this.getReaderBody();
        const root = this.getMarkdownRoot();
        return body && root ? captureReaderReflow(body, root) : undefined;
    }

    /** Typography and window geometry do not change the content or its action owners. */
    private syncReadingLayout(restore = this.captureLayoutPosition()): void {
        const panel = this.overlaySession?.surfaceRoot.querySelector<HTMLElement>('.panel-window--reader');
        if (!panel || !this.state.visible || this.closing) return;
        this.cancelPendingReaderScrollRestore();
        panel.dataset.readingStyle = this.readingStyle;
        updateReaderLayout(panel, this.state, (key, fallback) => this.getLabel(key, fallback));
        restore?.();
        this.saveCurrentReaderScrollPosition();
        this.settingsPopover.reposition();
        this.syncActiveOutlineFromScroll();
        this.syncCommentUi();
    }

    private applyReaderSettingsPatch(patch: ReaderSettingsPatch): void {
        if (patch.readingStyle !== undefined) {
            this.readingStyle = normalizeReaderReadingStyle(patch.readingStyle);
        }
        if (typeof patch.renderCodeInReader !== 'undefined') {
            this.renderCodeInReader = Boolean(patch.renderCodeInReader);
        }
        if (typeof patch.showImagesInReader !== 'undefined') {
            this.showImagesInReader = Boolean(patch.showImagesInReader);
        }
        if (typeof patch.showOutlineInReader !== 'undefined') {
            this.state.showOutlineInReader = Boolean(patch.showOutlineInReader);
        }
        if (typeof patch.defaultOpenMode !== 'undefined') {
            this.state.defaultOpenMode = normalizeReaderOpenMode(patch.defaultOpenMode);
            this.state.fullscreen = this.state.defaultOpenMode === 'fullscreen';
        }
        if (typeof patch.panelSizeRatio !== 'undefined') {
            this.state.panelSizeRatio = normalizeReaderPanelSizeRatio(patch.panelSizeRatio);
        }
        if (typeof patch.bodyFontSizePx !== 'undefined') {
            this.state.bodyFontSizePx = normalizeReaderBodyFontSizePx(patch.bodyFontSizePx);
        }
        if (typeof patch.detachedNoticeConfirmed !== 'undefined') {
            this.state.detachedNoticeConfirmed = Boolean(patch.detachedNoticeConfirmed);
        }
        if (typeof patch.contentMaxWidthPx !== 'undefined') {
            this.state.contentMaxWidthPx = normalizeReaderContentMaxWidthPx(patch.contentMaxWidthPx);
        }
        if (typeof patch.commentExport !== 'undefined') {
            this.commentExportSettings = normalizeReaderCommentExportSettings({ ...this.commentExportSettings, ...patch.commentExport });
        }
        if (patch.renderCodeInReader !== undefined || patch.showImagesInReader !== undefined) {
            void this.renderCurrentContent();
        } else if (patch.showOutlineInReader !== undefined) {
            this.render();
        } else {
            this.syncReadingLayout();
        }
    }

    private syncReaderSettingsSurfaces(): void {
        this.settingsPopover.updateSettings(this.getReaderSettingsSnapshot());
        if (this.commentListPopover.isOpen()) {
            this.commentListPopover.update({
                comments: this.getCurrentComments(),
                sortMode: this.commentExportSettings.sortMode,
            });
        }
    }

    private getReaderSettingsSnapshot(): AppSettings['reader'] {
        return this.normalizeReaderSettings({
            selectionToolbar: this.selectionToolbarActions,
            renderCodeInReader: this.renderCodeInReader,
            showImagesInReader: this.showImagesInReader,
            readingStyle: this.readingStyle,
            showOutlineInReader: this.state.showOutlineInReader,
            persistAnnotations: this.persistAnnotations,
            defaultOpenMode: this.state.defaultOpenMode,
            panelSizeRatio: this.state.panelSizeRatio,
            bodyFontSizePx: this.state.bodyFontSizePx,
            detachedNoticeConfirmed: this.state.detachedNoticeConfirmed,
            contentMaxWidthPx: this.state.contentMaxWidthPx,
            commentExport: this.commentExportSettings,
        });
    }

    private normalizeReaderSettings(settings: AppSettings['reader']): AppSettings['reader'] {
        return {
            selectionToolbar: normalizeSelectionToolbarActions(settings.selectionToolbar),
            renderCodeInReader: Boolean(settings.renderCodeInReader),
            showImagesInReader: settings.showImagesInReader !== false,
            readingStyle: normalizeReaderReadingStyle(settings.readingStyle),
            showOutlineInReader: Boolean(settings.showOutlineInReader),
            persistAnnotations: true,
            defaultOpenMode: normalizeReaderOpenMode(settings.defaultOpenMode),
            panelSizeRatio: normalizeReaderPanelSizeRatio(settings.panelSizeRatio),
            bodyFontSizePx: normalizeReaderBodyFontSizePx(settings.bodyFontSizePx),
            detachedNoticeConfirmed: Boolean(settings.detachedNoticeConfirmed),
            contentMaxWidthPx: normalizeReaderContentMaxWidthPx(settings.contentMaxWidthPx),
            commentExport: normalizeReaderCommentExportSettings(settings.commentExport),
        };
    }

    private setStatus(text: string): void {
        this.state.statusText = text;
        const status = this.overlaySession?.surfaceRoot.querySelector<HTMLElement>('[data-field="status"]');
        if (status) status.textContent = text;
    }

    private render(preserveScrollTop: boolean = true): void {
        if (!this.overlaySession || this.closing) return;

        const currentBody = this.overlaySession.surfaceRoot.querySelector<HTMLElement>('.reader-body');
        const scrollTop = preserveScrollTop ? currentBody?.scrollTop ?? 0 : 0;
        this.state.stickyWidthPx = this.clampStickyWidth(this.state.stickyWidthPx);
        const viewModel = createReaderPanelViewModel({
            options: this.workflow.options,
            display: {
                fullscreen: this.state.fullscreen,
                panelSizeRatio: this.state.panelSizeRatio,
                contentMaxWidthPx: this.state.contentMaxWidthPx,
                bodyFontSizePx: this.state.bodyFontSizePx,
                stickyOpen: this.state.stickyOpen,
                stickyWidthPx: this.state.stickyWidthPx,
                stickyBlocks: this.state.stickyBlocks,
                renderedHtml: this.state.renderedHtml,
                outlineItems: this.state.outlineItems,
                activeOutlineId: this.state.activeOutlineId,
                showOutlineInReader: this.state.showOutlineInReader,
                userPromptDisplay: this.state.userPromptDisplay,
                statusText: this.state.statusText,
            },
            stickyEnabled: this.isStickyAvailable(),
            canOpenConversation: this.canOpenConversation(),
        });

        const restoreCommentEditor = this.commentPopover.preserveForRender();
        const { element: backdrop, isNew: isNewBackdrop } = ensureBackdropElement(this.overlaySession.backdropRoot, 'panel-stage__overlay');
        const { element: panel, isNew: isNewPanel } = ensureStableElementFromHtml<HTMLElement>(
            this.overlaySession.surfaceRoot,
            '.panel-window--reader',
            renderReaderSurface(
                viewModel,
                (key, fallback, substitutions) => this.getLabel(key, fallback, substitutions),
            ),
        );
        panel.dataset.readingStyle = this.readingStyle;
        this.settingsPopover.reposition();
        // A refresh of the same panel must not jump ahead of an open child dialog.
        if (isNewPanel) {
            this.overlaySession.syncKeyboardScope({
                root: this.overlaySession.host,
                onEscape: () => this.handleEscape(),
                trapTabWithin: panel,
            });
        }
        restoreCommentEditor(panel);
        if (this.motionNeedsOpen && (isNewBackdrop || isNewPanel)) {
            this.overlaySession.openSurface({ surface: panel, backdrop });
            this.focusLifecycle.scheduleInitialFocus({
                surface: panel,
                // Announce the document before its actions, without preselecting Copy or Open.
                selectors: [
                    '.panel-header__meta--reader',
                    '[data-action="reader-open-conversation"]',
                    '[data-action="reader-copy"]',
                    '[data-action="reader-fullscreen"]',
                    '[data-action="close-panel"]',
                ],
            });
            this.motionNeedsOpen = false;
        }

        this.renderActions();
        this.syncPagination();
        this.tooltipDelegate?.refresh(this.overlaySession.shadow);
        this.syncAtomicMarkup();
        this.captureOutlineReferences();
        this.syncOutlineActiveState();
        this.applyAtomicSelectionState();
        this.syncCommentUi();
        this.syncCommentControls();

        this.bindRichContentImages();

        const nextBody = panel.querySelector<HTMLElement>('.reader-body');
        this.syncReaderBodyScrollListener(nextBody);
        if (nextBody && preserveScrollTop) {
            nextBody.scrollTop = scrollTop;
        }
    }

    private renderActions(scope: 'all' | 'header' = 'all'): void {
        if (!this.overlaySession) return;

        const headerSlot = this.overlaySession.surfaceRoot.querySelector<HTMLElement>('[data-role="header-custom-actions"]');
        const footerSlot = this.overlaySession.surfaceRoot.querySelector<HTMLElement>('[data-role="footer-left-actions"]');
        if (!headerSlot || !footerSlot) return;

        headerSlot.replaceChildren();
        if (scope === 'all') footerSlot.replaceChildren();

        const ctx = this.getActionContext();
        for (const action of this.workflow.options.actions) {
            if (scope === 'header' && action.placement === 'footer_left') continue;
            const active = ctx ? Boolean(action.isActive?.(ctx)) : false;
            const enabled = ctx ? action.isEnabled?.(ctx) !== false : true;
            const button = this.host.document.createElement('button');
            button.type = 'button';
            button.disabled = !enabled;
            if (action.icon) {
                button.className = `icon-btn ${active && action.toggle ? 'icon-btn--active' : ''} ${action.kind === 'danger' ? 'icon-btn--danger' : ''}`.trim();
                button.appendChild(createIcon(action.icon));
            } else {
                button.className = `secondary-btn secondary-btn--compact ${action.kind === 'primary' ? 'secondary-btn--primary' : ''} ${action.kind === 'danger' ? 'secondary-btn--danger' : ''}`.trim();
                button.textContent = action.label;
            }
            button.setAttribute('aria-label', action.label);
            button.dataset.tooltip = action.tooltip || action.label;
            button.dataset.active = active ? '1' : '0';
            button.addEventListener('click', async () => {
                const nextCtx = this.getActionContext();
                if (!nextCtx) return;
                try {
                    button.disabled = true;
                    await action.onClick({ ...nextCtx, anchorEl: button, shadow: this.overlaySession?.shadow || undefined });
                } finally {
                    button.disabled = false;
                    if (action.rerenderOnClick !== false) {
                        this.render();
                    }
                }
            });

            if ((action.placement || 'header') === 'footer_left') {
                footerSlot.appendChild(button);
            } else {
                headerSlot.appendChild(button);
            }
        }
    }

    private syncPagination(): void {
        this.clearPagerInteraction();
        const root = this.overlaySession?.surfaceRoot;
        if (!root) return;
        const total = this.workflow.items.length;
        const activeIndex = this.workflow.index;
        const page = total > 0 ? activeIndex + 1 : 0;
        const counter = root.querySelector('.reader-header-page');
        const jumpTotal = root.querySelector('.reader-page-jump span');
        const input = root.querySelector<HTMLInputElement>('[data-role="reader-page-input"]');
        const previous = root.querySelector<HTMLButtonElement>('[data-action="reader-prev"]');
        const next = root.querySelector<HTMLButtonElement>('[data-action="reader-next"]');
        if (counter) counter.textContent = `${page}/${total}`;
        if (jumpTotal) jumpTotal.textContent = `/ ${total}`;
        if (input) {
            input.defaultValue = String(page);
            input.disabled = total === 0;
        }
        if (previous) previous.disabled = activeIndex <= 0;
        if (next) next.disabled = activeIndex >= total - 1;

        const dots = root.querySelector<HTMLElement>('.reader-dots');
        const footerCenter = root.querySelector<HTMLElement>('.reader-footer__center');
        if (!dots || !footerCenter) return;
        const showNav = this.workflow.options.showNav && total > 0;
        footerCenter.style.display = showNav ? '' : 'none';
        dots.replaceChildren();
        root.querySelector('.reader-pages')?.remove();
        if (!showNav) return;

        dots.style.setProperty('--_reader-dot-size', 'calc(var(--aimd-space-5) / 2)');
        dots.style.setProperty('--_reader-dot-gap', 'calc(var(--aimd-space-5) / 2)');

        const maxPageDots = 10;
        if (total <= maxPageDots) {
            for (let index = 0; index < total; index += 1) {
                dots.appendChild(this.createDot(index, index === activeIndex));
            }
            this.scrollActiveDotIntoView();
            return;
        }

        const edgeDots = 3;
        const middleDots = 4;
        const appendDotRange = (start: number, end: number) => {
            for (let index = start; index <= end; index += 1) {
                dots.appendChild(this.createDot(index, index === activeIndex));
            }
        };
        const appendGap = (leftEnd: number, rightStart: number) => {
            if (leftEnd + 1 < rightStart) dots.appendChild(this.createEllipsis());
        };
        const middleStart = Math.max(0, Math.min(activeIndex - 1, total - middleDots));
        const ranges = [
            [0, edgeDots - 1],
            [middleStart, middleStart + middleDots - 1],
            [total - edgeDots, total - 1],
        ]
            .map(([start, end]) => [Math.max(0, start), Math.min(total - 1, end)] as [number, number])
            .sort(([a], [b]) => a - b)
            .reduce<Array<[number, number]>>((merged, range) => {
                const previous = merged[merged.length - 1];
                if (previous && range[0] <= previous[1] + 1) {
                    previous[1] = Math.max(previous[1], range[1]);
                } else {
                    merged.push([...range]);
                }
                return merged;
            }, []);

        ranges.forEach(([start, end], index) => {
            if (index > 0) appendGap(ranges[index - 1][1], start);
            appendDotRange(start, end);
        });

        if (dots.querySelector('.reader-ellipsis')) {
            const pages = this.host.document.createElement('div');
            pages.className = 'reader-pages';
            pages.hidden = true;
            pages.setAttribute('role', 'group');
            pages.setAttribute('aria-label', this.getLabel('paginationLabel', 'Pagination'));
            footerCenter.appendChild(pages);
            const open = () => {
                this.clearPagerCloseTimer();
                const wasHidden = pages.hidden;
                if (!pages.childElementCount) {
                    const heading = this.host.document.createElement('div');
                    heading.className = 'reader-pages__header';
                    const title = this.host.document.createElement('strong');
                    title.textContent = this.getLabel('readerAllMessages', 'All messages');
                    const help = this.host.document.createElement('span');
                    help.className = 'reader-pages__hint';
                    help.textContent = this.getLabel('readerPagerHelp', 'Hover to preview · Click to jump');
                    const count = this.host.document.createElement('span');
                    count.className = 'reader-pages__count';
                    count.textContent = `${activeIndex + 1} / ${total}`;
                    heading.append(title, help, count);
                    const grid = this.host.document.createElement('div');
                    grid.className = 'reader-pages__grid';
                    pages.append(heading, grid);
                    for (let index = 0; index < total; index += 1) {
                        const button = this.createDot(index, index === activeIndex);
                        button.textContent = String(index + 1);
                        grid.appendChild(button);
                    }
                    this.tooltipDelegate?.refresh(this.overlaySession!.shadow);
                }
                pages.hidden = false;
                const header = this.overlaySession?.surfaceRoot.querySelector('.panel-header');
                // The pager is positioned against the entire footer, even when the controls wrap.
                const footer = footerCenter.closest('.reader-footer') ?? footerCenter;
                const availableHeight = footer.getBoundingClientRect().top - (header?.getBoundingClientRect().bottom ?? 0);
                if (availableHeight > 0) pages.style.setProperty('--_reader-pages-max-height', `${availableHeight}px`);
                if (wasHidden) pages.querySelector<HTMLElement>('.reader-dot--active')?.scrollIntoView?.({ block: 'nearest' });
            };
            this.pagerEvents = new AbortController();
            const signal = this.pagerEvents.signal;
            footerCenter.addEventListener('pointerenter', open, { signal });
            footerCenter.addEventListener('focusin', open, { signal });
            footerCenter.addEventListener('pointerleave', () => {
                this.clearPagerCloseTimer();
                this.pagerCloseTimer = this.host.window.setTimeout(() => {
                    this.pagerCloseTimer = null;
                    if (!pages.contains(this.overlaySession?.shadow.activeElement ?? null)) pages.hidden = true;
                }, 400);
            }, { signal });
            footerCenter.addEventListener('focusout', (event) => {
                if (!footerCenter.contains(event.relatedTarget as Node | null)) pages.hidden = true;
            }, { signal });
        }
        this.scrollActiveDotIntoView();
    }

    private clearPagerCloseTimer(): void {
        if (this.pagerCloseTimer !== null) this.host.window.clearTimeout(this.pagerCloseTimer);
        this.pagerCloseTimer = null;
    }

    private clearPagerInteraction(): void {
        this.clearPagerCloseTimer();
        this.pagerEvents?.abort();
        this.pagerEvents = null;
    }

    private createDot(index: number, active: boolean): HTMLButtonElement {
        const button = this.host.document.createElement('button');
        const item = this.workflow.items[index];
        const bookmarked = this.workflow.options.dotStyle === 'meta' && Boolean(item?.meta?.bookmarked);
        button.type = 'button';
        button.className = `reader-dot ${active ? 'reader-dot--active' : ''} ${bookmarked ? 'reader-dot--bookmarked' : ''}`.trim();
        button.dataset.action = 'reader-jump';
        button.dataset.index = String(index);
        if (active) button.setAttribute('aria-current', 'page');
        button.dataset.tooltipTitle = String(index + 1);
        button.dataset.tooltip = item?.userPrompt || this.getLabel('goToPage', `Go to page ${index + 1}`, String(index + 1));
        button.dataset.tooltipVariant = 'preview';
        button.setAttribute('aria-label', this.getLabel('goToPage', `Go to page ${index + 1}`, String(index + 1)));
        return button;
    }

    private createEllipsis(): HTMLElement {
        const span = this.host.document.createElement('span');
        span.className = 'reader-ellipsis';
        span.setAttribute('aria-hidden', 'true');
        for (let index = 0; index < 3; index += 1) {
            const dot = this.host.document.createElement('span');
            dot.className = 'reader-ellipsis__dot';
            span.appendChild(dot);
        }
        return span;
    }

    private scrollActiveDotIntoView(): void {
        const activeDot = this.overlaySession?.surfaceRoot.querySelector<HTMLElement>('.reader-dots .reader-dot--active');
        activeDot?.scrollIntoView?.({ inline: 'nearest', block: 'nearest', behavior: 'auto' });
    }

    private toggleFullscreen(): void {
        this.state.fullscreen = !this.state.fullscreen;
        this.syncReadingLayout();
    }

    private getActionContext(): ReaderPanelActionContext | null {
        const item = this.workflow.currentItem;
        if (!item) return null;
        return {
            item,
            index: this.workflow.index,
            items: this.workflow.getItemsSnapshot(),
            notify: (text, timeoutMs) => this.notify(text, timeoutMs),
            rerender: () => this.render(),
        };
    }

    private canOpenConversation(): boolean {
        if (this.workflow.options.onOpenConversation) return true;
        const item = this.workflow.currentItem;
        return Boolean(item?.meta?.url?.trim());
    }

    private isStickyAvailable(): boolean {
        return this.workflow.options.profile === 'conversation-reader';
    }

    private clampStickyWidth(value: number): number {
        return Math.max(STICKY_WIDTH_MIN_PX, Math.min(this.getStickyWidthMaxPx(), Math.round(value)));
    }

    private getStickyWidthMaxPx(): number {
        const root = this.overlaySession?.surfaceRoot;
        const bodyWrap = root?.querySelector<HTMLElement>('.reader-body-wrap');
        const panel = root?.querySelector<HTMLElement>('.panel-window--reader');
        const layoutWidth = bodyWrap?.getBoundingClientRect().width || panel?.getBoundingClientRect().width || 0;
        if (layoutWidth > 0) {
            return Math.max(STICKY_WIDTH_MIN_PX, Math.floor(layoutWidth * STICKY_WIDTH_MAX_RATIO));
        }
        return STICKY_WIDTH_FALLBACK_MAX_PX;
    }

    private toggleStickyWorkspace(): void {
        if (!this.isStickyAvailable()) return;
        this.state.stickyOpen = !this.state.stickyOpen;
        this.render();
    }

    private addStickyBlock(sourceMarkdown: string): void {
        const trimmed = sourceMarkdown.trim();
        if (!this.isStickyAvailable() || !trimmed) return;
        const renderedHtml = renderReaderStickyBlock(trimmed, {
            highlightCode: this.renderCodeInReader,
        });
        this.state.stickyBlocks = [
            ...this.state.stickyBlocks,
            {
                id: `sticky-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                sourceMarkdown: trimmed,
                renderedHtml,
                createdAt: Date.now(),
            },
        ];
        this.state.stickyOpen = true;
        this.clearSelectionSnapshot();
        this.render();
    }

    private deleteStickyBlock(id: string): void {
        if (!id) return;
        this.state.stickyBlocks = this.state.stickyBlocks.filter((block) => block.id !== id);
        this.render();
    }

    private reorderStickyBlock(sourceId: string, targetId: string): void {
        const sourceIndex = this.state.stickyBlocks.findIndex((block) => block.id === sourceId);
        const targetIndex = this.state.stickyBlocks.findIndex((block) => block.id === targetId);
        if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return;
        const next = [...this.state.stickyBlocks];
        const [block] = next.splice(sourceIndex, 1);
        next.splice(targetIndex, 0, block!);
        this.state.stickyBlocks = next;
        this.render();
    }

    private clearSelectionSnapshot(): void {
        this.state.selectionSourceText = '';
        this.state.selectionExport = '';
        this.state.selectedAtomicUnitIds = [];
        this.commentSelectionSnapshot = null;
        const markdownRoot = this.getMarkdownRoot();
        if (markdownRoot) clearRenderedAtomicSelection(markdownRoot);
        try {
            this.host.window.getSelection()?.removeAllRanges();
        } catch {
            // ignore host selection cleanup failures
        }
    }

    private getLabel(key: string, fallback: string, substitutions?: string | string[]): string {
        const translated = t(key, substitutions as any);
        if (!translated || translated === key) return fallback;
        return translated;
    }

    private getKatexUrl(): string {
        try {
            return this.host.resolveAssetUrl('vendor/katex/katex.min.css');
        } catch {
            return '';
        }
    }

    private async ensureKatexStylesForHtml(html: string, renderToken: number): Promise<void> {
        const shadow = this.overlaySession?.shadow;
        if (!shadow || !hasKatexMarkup(html)) return;

        const cssToken = ++this.katexCssToken;
        try {
            const [result, fontFaceCss] = await Promise.all([
                getKatexCssWithRuntimeFontUrls(html),
                getKatexRuntimeFontFaceCss(),
            ]);
            if (renderToken !== this.contentRenderToken || cssToken !== this.katexCssToken) return;
            if (result.mode !== 'runtime-url' || !result.css) return;

            const existing = shadow.querySelector<HTMLStyleElement>('style[data-aimd-style-link="aimd-reader-panel-katex-embedded"]');
            const style = existing ?? this.host.document.createElement('style');
            style.setAttribute('data-aimd-style-link', 'aimd-reader-panel-katex-embedded');
            style.textContent = result.css;
            if (!existing) shadow.appendChild(style);
            this.ensureGlobalKatexFontFaces(fontFaceCss);
        } catch {
            // The local stylesheet link mounted during panel setup remains as a fallback.
        }
    }

    private ensureGlobalKatexFontFaces(css: string): void {
        if (!css) return;
        const root = this.host.document.head || this.host.document.documentElement;
        const existing = root.querySelector<HTMLStyleElement>('style[data-aimd-style-link="aimd-reader-katex-font-faces"]');
        const style = existing ?? this.host.document.createElement('style');
        style.setAttribute('data-aimd-style-link', 'aimd-reader-katex-font-faces');
        style.textContent = css;
        if (!existing) root.appendChild(style);
    }

    private getMarkdownRoot(): HTMLElement | null {
        return this.overlaySession?.surfaceRoot.querySelector<HTMLElement>('.reader-markdown') ?? null;
    }

    private getReaderBody(): HTMLElement | null {
        return this.overlaySession?.surfaceRoot.querySelector<HTMLElement>('.reader-body') ?? null;
    }

    private saveCurrentReaderScrollPosition(): void {
        this.saveReaderBodyScrollPosition(this.getReaderBody(), this.workflow.currentItem);
    }

    private saveReaderBodyScrollPosition(body: HTMLElement | null, item: ReaderItem | null): void {
        if (!body || !item) return;
        const key = getReaderScrollPositionKey(item, this.workflow.options.profile);
        this.readerScrollProgress.set(key, readReaderScrollProgress(body));
    }

    private restoreCurrentReaderScrollPosition(item: ReaderItem, renderToken: number): void {
        this.cancelPendingReaderScrollRestore();
        const body = this.getReaderBody();
        if (!body) return;

        const key = getReaderScrollPositionKey(item, this.workflow.options.profile);
        const progress = this.readerScrollProgress.get(key) ?? 0;
        const apply = (): void => {
            if (
                renderToken !== this.contentRenderToken
                || !this.state.visible
                || this.workflow.currentItem !== item
                || this.getReaderBody() !== body
            ) return;

            this.restoringReaderScrollPosition = true;
            const hasLayout = restoreReaderScrollProgress(body, progress);
            this.restoringReaderScrollPosition = false;
            if (!hasLayout) return;
            this.syncOutlineActiveState();
        };

        apply();
        if (progress <= 0) return;
        this.readerScrollRestoreFrame = this.host.window.requestAnimationFrame(() => {
            this.readerScrollRestoreFrame = null;
            apply();
        });
    }

    private cancelPendingReaderScrollRestore(): void {
        if (this.readerScrollRestoreFrame === null) return;
        this.host.window.cancelAnimationFrame(this.readerScrollRestoreFrame);
        this.readerScrollRestoreFrame = null;
    }

    private syncReaderBodyScrollListener(nextBody: HTMLElement | null): void {
        if (this.readerBodyEl === nextBody) return;
        this.clearReaderBodyScrollListener();
        if (!nextBody) return;

        this.readerBodyEl = nextBody;
        this.onReaderBodyScroll = () => {
            if (!this.restoringReaderScrollPosition) this.cancelPendingReaderScrollRestore();
            this.saveReaderBodyScrollPosition(nextBody, this.workflow.currentItem);
            this.scheduleOutlineActiveSync();
        };
        nextBody.addEventListener('scroll', this.onReaderBodyScroll, { passive: true });
    }

    private clearReaderBodyScrollListener(): void {
        if (this.readerBodyEl && this.onReaderBodyScroll) {
            this.readerBodyEl.removeEventListener('scroll', this.onReaderBodyScroll);
        }
        this.readerBodyEl = null;
        this.onReaderBodyScroll = null;
        if (this.outlineScrollFrame !== null) {
            this.host.window.cancelAnimationFrame(this.outlineScrollFrame);
            this.outlineScrollFrame = null;
        }
    }

    private scheduleOutlineActiveSync(): void {
        if (this.outlineScrollFrame !== null) return;
        this.outlineScrollFrame = this.host.window.requestAnimationFrame(() => {
            this.outlineScrollFrame = null;
            this.syncActiveOutlineFromScroll();
        });
    }

    private jumpToOutline(outlineId: string): void {
        const body = this.getReaderBody();
        const markdownRoot = this.getMarkdownRoot();
        if (!body || !markdownRoot) return;

        const target = this.readOutlineHeading(markdownRoot, outlineId);
        if (!target) return;

        const bodyRect = body.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const top = Math.max(0, body.scrollTop + targetRect.top - bodyRect.top - this.getTokenSize('--aimd-space-4', 16));
        this.setActiveOutlineId(outlineId);
        if (typeof body.scrollTo === 'function') {
            body.scrollTo({ top, behavior: 'smooth' });
            return;
        }
        body.scrollTop = top;
    }

    private syncActiveOutlineFromScroll(): void {
        if (this.state.outlineItems.length < 2) return;
        const body = this.getReaderBody();
        const markdownRoot = this.getMarkdownRoot();
        if (!body || !markdownRoot) return;

        const bodyTop = body.getBoundingClientRect().top;
        const threshold = bodyTop + this.getTokenSize('--aimd-space-6', 24);
        let activeId = this.state.outlineItems[0]?.id ?? '';

        // Headings follow document order. Their coordinates can change after reflow,
        // so probe the live nodes and skip missing headings without caching offsets.
        const items = this.state.outlineItems;
        let low = 0, high = items.length;
        while (low < high) {
            const mid = (low + high) >>> 1;
            let index = mid;
            let heading = this.readOutlineHeading(markdownRoot, items[index]!.id);
            while (!heading && index > low) heading = this.readOutlineHeading(markdownRoot, items[--index]!.id);
            if (heading && heading.getBoundingClientRect().top > threshold) {
                high = index;
            } else {
                if (heading) activeId = items[index]!.id;
                low = mid + 1;
            }
        }

        this.setActiveOutlineId(activeId);
    }

    private setActiveOutlineId(outlineId: string): void {
        if (this.state.activeOutlineId === outlineId) {
            this.syncOutlineActiveState();
            return;
        }
        this.state.activeOutlineId = outlineId;
        this.syncOutlineActiveState();
    }

    private syncOutlineActiveState(): void {
        const root = this.overlaySession?.surfaceRoot;
        if (!root) return;
        if (this.activeOutlineButton && !this.activeOutlineButton.isConnected) this.captureOutlineReferences();
        const active = this.outlineButtons.get(this.state.activeOutlineId) ?? null;
        if (active === this.activeOutlineButton) return;
        if (this.activeOutlineButton) this.activeOutlineButton.dataset.active = '0';
        if (active) active.dataset.active = '1';
        this.activeOutlineButton = active;
    }

    private captureOutlineReferences(): void {
        const root = this.overlaySession?.surfaceRoot;
        const markdownRoot = this.getMarkdownRoot();
        this.outlineMarkdownRoot = markdownRoot;
        this.outlineHeadings.clear();
        this.outlineButtons.clear();
        this.activeOutlineButton = null;
        if (!root || !markdownRoot) return;
        // A Reader render replaces the owned subtree even when its outer panel
        // stays mounted. Resolve headings on demand within that render so the
        // cache does not move all heading lookups into first-open work.
        for (const button of root.querySelectorAll<HTMLElement>('.reader-outline-rail__item')) {
            this.outlineButtons.set(button.dataset.outlineId ?? '', button);
            if (button.dataset.active === '1') this.activeOutlineButton = button;
        }
    }

    private readOutlineHeading(markdownRoot: HTMLElement, id: string): HTMLElement | null {
        if (this.outlineMarkdownRoot !== markdownRoot) this.captureOutlineReferences();
        const heading = this.outlineHeadings.get(id);
        if (heading?.isConnected && markdownRoot.contains(heading) && heading.dataset.aimdUnitId === id) return heading;
        const replacement = markdownRoot.querySelector<HTMLElement>(`[data-aimd-unit-id="${id}"]`);
        this.outlineHeadings.set(id, replacement);
        return replacement;
    }

    private getCommentOverlay(): HTMLElement | null {
        return this.overlaySession?.surfaceRoot.querySelector<HTMLElement>('[data-role="comment-overlay"]') ?? null;
    }

    private toViewportRect(rect: ReaderCommentRect): DOMRect | null {
        const overlay = this.getCommentOverlay();
        if (!overlay) return null;
        const overlayRect = overlay.getBoundingClientRect();
        return new DOMRect(
            overlayRect.left + rect.left,
            overlayRect.top + rect.top,
            rect.width,
            rect.height,
        );
    }

    private getCurrentItem(): ReaderItem | null {
        return this.workflow.currentItem;
    }

    private async loadPersistentComments(document: ReaderAnnotationDocument): Promise<boolean> {
        const result = await this.persistentComments.load(document);
        if (result === 'stale') return false;
        this.persistentCommentsLoaded = true;
        if (result === 'ready') return true;
        this.notify(this.getLabel('readerCommentPersistenceUnavailable', 'Annotations could not be loaded.'));
        return false;
    }

    private getAnnotationTarget(item: ReaderItem): ReaderAnnotationTarget | null {
        const assistantMessageId = item.meta?.assistantMessageId;
        if (!assistantMessageId) return null;
        return {
            assistantMessageId,
            roundId: item.meta?.roundId ?? null,
            userMessageId: item.meta?.userMessageId ?? null,
            position: typeof item.meta?.position === 'number' ? item.meta.position : null,
        };
    }

    private async persistNewComment(record: ReaderCommentRecord, document = this.annotationDocument): Promise<void> {
        const item = this.getCurrentItem();
        const target = record.target ?? (item ? this.getAnnotationTarget(item) : null);
        if (!this.persistAnnotations || !document || !target) {
            saveReaderComment(READER_COMMENT_SCOPE_ID, record);
            this.activeCommentId = record.id;
            this.syncCommentUi();
            this.syncCommentControls();
            return;
        }
        const saved = await this.persistentComments.save(readMarkDocumentTitle(document), record, target, 'create');
        if (!saved.applied) return;
        this.activeCommentId = saved.record.id;
        this.syncCommentUi();
        this.syncCommentControls();
    }

    private async persistUpdatedComment(record: ReaderCommentRecord, document = this.annotationDocument): Promise<void> {
        const item = this.getCurrentItem();
        const target = record.target ?? (item ? this.getAnnotationTarget(item) : null);
        if (!document || !target || record.revision === undefined) {
            saveReaderComment(READER_COMMENT_SCOPE_ID, record);
            return;
        }
        await this.persistentComments.save(readMarkDocumentTitle(document), record, target, 'update');
    }

    private async persistRemovedComment(
        record: ReaderCommentRecord,
        document = this.annotationDocument,
        options: { allowMissing?: boolean } = {},
    ): Promise<void> {
        if (!document || record.revision === undefined) {
            removeReaderComment(READER_COMMENT_SCOPE_ID, record.itemId, record.id);
            return;
        }
        await this.persistentComments.remove(document, record, options);
    }

    private markAnchorState(record: ReaderCommentRecord, state: 'anchored' | 'unanchored'): void {
        // Anchor availability belongs to this rendered view, not shared storage.
        record.lastKnownAnchorState = state;
    }

    private getCommentsForItem(itemId: string, sortMode: ReaderCommentSortMode): ReaderCommentRecord[] {
        const merged = new Map<string, ReaderCommentRecord>();
        listReaderComments(READER_COMMENT_SCOPE_ID, itemId, 'created')
            .forEach((record) => merged.set(record.id, record));
        this.persistentComments.forItem(itemId)
            .forEach((record) => merged.set(record.id, record));
        return sortReaderComments([...merged.values()], sortMode);
    }

    private getCurrentComments(sortMode: ReaderCommentSortMode = this.commentExportSettings.sortMode): ReaderCommentRecord[] {
        const item = this.getCurrentItem();
        if (!item) return [];
        return this.getCommentsForItem(item.id, sortMode);
    }

    private syncCommentControls(): void {
        const commentCount = this.getCurrentComments().length;
        const disabled = commentCount < 1;
        this.overlaySession?.surfaceRoot
            .querySelectorAll<HTMLButtonElement>('[data-action="reader-copy-comments"]')
            .forEach((button) => { button.disabled = disabled; });
        this.overlaySession?.surfaceRoot
            .querySelectorAll<HTMLButtonElement>('[data-action="reader-comment-list"]')
            .forEach((button) => { button.disabled = !this.annotationDocument && disabled; });
    }

    private syncCommentUi(): void {
        const overlayRoot = this.getCommentOverlay();
        const markdownRoot = this.getMarkdownRoot();
        if (!overlayRoot || !markdownRoot) return;
        overlayRoot.replaceChildren();
        const persistentLayer = this.host.document.createElement('div');
        persistentLayer.className = 'reader-comment-persistent-layer';
        const transientLayer = this.host.document.createElement('div');
        transientLayer.className = 'reader-comment-transient-layer';
        overlayRoot.append(persistentLayer, transientLayer);
        this.commentPersistentLayer = persistentLayer;
        this.commentTransientLayer = transientLayer;

        const comments = this.getCurrentComments();
        const occupiedAnchorTops: number[] = [];
        for (const record of comments) {
            const resolved = resolveReaderCommentAnchor(markdownRoot, record);
            this.markAnchorState(record, resolved.unionRect ? 'anchored' : 'unanchored');
            const active = record.id === this.activeCommentId;
            resolved.rects.forEach((rect) => persistentLayer.appendChild(this.createCommentHighlight(rect, active)));
            if (resolved.unionRect) {
                persistentLayer.appendChild(this.createCommentAnchor(record, resolved.unionRect, resolved.rects, occupiedAnchorTops));
            }
        }

        const item = this.getCurrentItem();
        const target = item ? this.getAnnotationTarget(item) : null;
        const highlightLayer = this.host.document.createElement('div');
        highlightLayer.className = 'reader-text-highlights';
        persistentLayer.append(highlightLayer);
        for (const record of this.highlights.list()) {
            if (record.target.assistantMessageId !== target?.assistantMessageId) continue;
            const resolved = resolveReaderCommentAnchor(markdownRoot, highlightAnchor(record));
            for (const rect of resolved.rects) {
                const element = this.createCommentHighlight(rect, false);
                element.dataset.color = record.color;
                highlightLayer.append(element);
            }
        }

        this.syncTransientCommentUi();
    }

    /** Update only the transient selection action; persistent anchors remain keyed in place. */
    private syncTransientCommentUi(): void {
        const overlayRoot = this.getCommentOverlay();
        const markdownRoot = this.getMarkdownRoot();
        if (!overlayRoot || !markdownRoot) return;
        // `isConnected` is false for a shadow-root descendant while the panel
        // is still being assembled in jsdom (and in some detached-reader
        // lifecycles). The layer was just created by syncCommentUi, so only a
        // missing reference means that the persistent pass has not happened.
        if (!this.commentPersistentLayer) {
            this.syncCommentUi();
            return;
        }
        const transientLayer = this.commentTransientLayer
            ?? (() => {
                const layer = this.host.document.createElement('div');
                layer.className = 'reader-comment-transient-layer';
                overlayRoot.appendChild(layer);
                this.commentTransientLayer = layer;
                return layer;
            })();
        transientLayer.replaceChildren();

        if (this.commentPopover.isOpen() || this.commentExportPopover.isOpen() || this.commentPromptPicker.isOpen()) return;
        const selection = this.commentSelectionSnapshot;
        if (!selection) return;
        if (!selection.hasSelection && selection.selectedUnits.length < 1) return;

        const resolved = resolveSelectionLayout({
            root: markdownRoot,
            range: selection.range,
            selectedUnits: selection.selectedUnits,
        });
        if (resolved.unionRect) {
            transientLayer.appendChild(this.createCommentAction(resolved.unionRect, selection));
        }
    }

    private createCommentHighlight(rect: ReaderCommentRect, active: boolean): HTMLElement {
        const element = this.host.document.createElement('div');
        element.className = `reader-comment-highlight${active ? ' reader-comment-highlight--active' : ''}`;
        element.style.left = `${rect.left}px`;
        element.style.top = `${rect.top}px`;
        element.style.width = `${rect.width}px`;
        element.style.height = `${rect.height}px`;
        return element;
    }

    private createCommentAction(unionRect: ReaderCommentRect, selection: ReaderCommentSelectionSnapshot): HTMLElement {
        const group = this.host.document.createElement('div');
        group.className = 'reader-comment-action';
        const overlay = this.getCommentOverlay();
        const spacing = this.getTokenSize('--aimd-space-1', 4);
        const buttonSize = Math.max(1, this.getTokenSize('--aimd-size-control-compact', 30) - spacing / 2);
        const showStickyAction = this.isStickyAvailable();
        const item = this.getCurrentItem();
        const target = item ? this.getAnnotationTarget(item) : null;
        const markdownRoot = this.getMarkdownRoot();
        const showHighlights = this.selectionToolbarActions.highlight && !!this.annotationDocument && !!target && !!markdownRoot
            && isHighlightableTextSelection(selection.range, markdownRoot);
        const actionCount = Number(this.selectionToolbarActions.copy) + Number(this.selectionToolbarActions.annotation) + Number(showStickyAction) + (showHighlights ? 3 : 0);
        group.hidden = actionCount === 0;
        const size = getSelectionToolbarSize(actionCount, buttonSize, spacing);
        const actionWidth = size.width;
        const clampPadding = this.getTokenSize('--aimd-space-3', 12);
        const verticalGap = this.getTokenSize('--aimd-space-2', 8);
        const left = Math.max(0, Math.min(
            Math.max(0, (overlay?.clientWidth ?? 0) - actionWidth - clampPadding),
            unionRect.left + unionRect.width / 2 - actionWidth / 2,
        ));
        const preferredTop = unionRect.top - size.height - verticalGap;
        const fallbackTop = unionRect.top + unionRect.height + verticalGap;
        const top = preferredTop >= -(size.height + verticalGap) ? preferredTop : fallbackTop;

        group.style.left = `${left}px`;
        group.style.top = `${top}px`;
        this.installTransientButtonBoundary(group);

        const copyButton = this.host.document.createElement('button');
        copyButton.className = 'icon-btn reader-comment-action__button';
        copyButton.type = 'button';
        copyButton.dataset.action = 'reader-selection-copy';
        copyButton.setAttribute('aria-label', this.getLabel('btnCopyText', 'Copy markdown'));
        copyButton.setAttribute('title', this.getLabel('btnCopyText', 'Copy markdown'));
        copyButton.innerHTML = createIcon(copyIcon).outerHTML;
        copyButton.addEventListener('click', () => { void this.copySelection(selection, copyButton); });

        const commentButton = this.host.document.createElement('button');
        commentButton.className = 'icon-btn reader-comment-action__button';
        commentButton.type = 'button';
        commentButton.dataset.action = 'reader-comment-add';
        commentButton.setAttribute('aria-label', this.getLabel('readerCommentAction', 'Annotate'));
        commentButton.setAttribute('title', this.getLabel('readerCommentAction', 'Annotate'));
        commentButton.innerHTML = createIcon(messageSquareTextIcon).outerHTML;
        commentButton.addEventListener('click', () => { this.annotateSelection(selection, commentButton.getBoundingClientRect()); });
        if (this.selectionToolbarActions.copy) group.append(copyButton);
        if (this.selectionToolbarActions.annotation) group.append(commentButton);
        if (showHighlights && item && target) {
            group.append(createHighlightSwatches({ document: this.host.document, onSelect: color => this.highlightSelection(selection, color, group) }));
        }
        if (showStickyAction) {
            const stickButton = this.host.document.createElement('button');
            stickButton.className = 'icon-btn reader-comment-action__button';
            stickButton.type = 'button';
            stickButton.dataset.action = 'reader-selection-stick';
            stickButton.setAttribute('aria-label', this.getLabel('readerStickyAction', 'Keep excerpt'));
            stickButton.setAttribute('title', this.getLabel('readerStickyAction', 'Keep excerpt'));
            stickButton.innerHTML = createIcon(pinIcon).outerHTML;
            stickButton.addEventListener('click', () => {
                this.addStickyBlock(this.materializeSelectionExport(selection));
            });
            group.append(stickButton);
            return group;
        }

        return group;
    }

    private async copySelection(selection: ReaderCommentSelectionSnapshot, anchor: HTMLElement): Promise<void> {
        const sourceMarkdown = this.materializeSelectionExport(selection);
        if (!sourceMarkdown.trim()) return;
        const ok = await copyCanonicalMarkdownToClipboard(sourceMarkdown);
        showEphemeralTooltip({
            root: this.overlaySession?.shadow ?? this.host.document,
            anchor,
            text: this.getLabel(ok ? 'btnCopied' : 'copyFailed', ok ? 'Copied!' : 'Copy failed'),
        });
    }

    private annotateSelection(selection: ReaderCommentSelectionSnapshot, anchorRect: DOMRect): boolean {
        const sourceMarkdown = this.materializeSelectionExport(selection);
        const markdownRoot = this.getMarkdownRoot();
        const item = this.getCurrentItem();
        if (!sourceMarkdown.trim() || !markdownRoot || !item || !this.overlaySession) return false;
        const target = this.getAnnotationTarget(item);
        const document = this.annotationDocument;
        const frozenSelection: ReaderCommentSelectionSnapshot = {
            ...selection, range: selection.range.cloneRange(), selectedUnits: [...selection.selectedUnits], sourceMarkdown,
        };
        const record = createReaderCommentRecord({
            id: `comment-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            itemId: item.id, comment: '', range: frozenSelection.range, root: markdownRoot, selectedUnits: frozenSelection.selectedUnits,
        });
        record.target = target ?? undefined;
        this.openCommentPopover({
            mode: 'create', anchorRect, initialText: '', selectedSource: sourceMarkdown,
            sessionOnly: !document || !this.persistAnnotations || !target,
            onSave: (value) => {
                if (readerAnnotationDocumentKeyOrNull(document) !== readerAnnotationDocumentKeyOrNull(this.annotationDocument)) {
                    throw new Error(this.getLabel('pageAnnotationSelectionUnavailable', 'Selection unavailable. Select text again and try.'));
                }
                const next = { ...record, comment: value };
                if (!document || !this.persistAnnotations) {
                    saveReaderComment(READER_COMMENT_SCOPE_ID, next);
                    this.activeCommentId = record.id;
                    this.syncCommentUi();
                    this.syncCommentControls();
                    return;
                }
                return this.persistNewComment(next, document).catch((error) => {
                    this.notify(error instanceof Error ? error.message : this.getLabel('readerCommentPersistenceUnavailable', 'Annotation could not be saved.'));
                    throw error;
                });
            },
            onCancel: () => { this.activeCommentId = null; this.syncCommentUi(); },
        });
        return true;
    }

    private async highlightSelection(selection: ReaderCommentSelectionSnapshot, color: HighlightColor, group?: HTMLElement): Promise<void> {
        if (this.highlightSaving) return;
        const root = this.getMarkdownRoot();
        const item = this.getCurrentItem();
        const target = item ? this.getAnnotationTarget(item) : null;
        const documentKey = readerAnnotationDocumentKeyOrNull(this.annotationDocument);
        if (!root || !item || !target || !documentKey || !isHighlightableTextSelection(selection.range, root)) {
            this.notify(t('pageAnnotationSelectionUnavailable'));
            return;
        }
        this.highlightSaving = true;
        group?.querySelectorAll<HTMLButtonElement>('button').forEach(button => { button.disabled = true; });
        try {
            const id = `highlight-${crypto.randomUUID()}`;
            const captured = createSelectionHighlightRecord({
                id, itemId: item.id, range: selection.range, root,
                legacyRecord: () => createReaderCommentRecord({ id, itemId: item.id, comment: '', range: selection.range, root, selectedUnits: selection.selectedUnits }),
            });
            if (!captured) { this.notify(t('highlightSelectionUnavailable')); return; }
            await this.highlights.create(createHighlightRecord(captured.record, target, color, captured.fragments));
            if (this.getCurrentItem()?.id === item.id && readerAnnotationDocumentKeyOrNull(this.annotationDocument) === documentKey) {
                this.commentSelectionSnapshot = null;
                this.syncTransientCommentUi();
            }
        } catch { this.notify(t('highlightSaveFailed')); }
        finally {
            this.highlightSaving = false;
            group?.querySelectorAll<HTMLButtonElement>('button').forEach(button => { button.disabled = false; });
        }
    }

    private createCommentAnchor(
        record: ReaderCommentRecord,
        unionRect: ReaderCommentRect,
        _rects: ReaderCommentRect[],
        occupiedAnchorTops: number[],
    ): HTMLElement {
        const button = this.host.document.createElement('button');
        button.className = 'icon-btn reader-comment-anchor';
        button.type = 'button';
        button.dataset.action = 'reader-comment-open';
        button.innerHTML = createIcon(messageSquareTextIcon).outerHTML;

        const buttonSize = this.getTokenSize('--aimd-size-control-icon-panel', 32);
        const stackStep = buttonSize - this.getTokenSize('--aimd-space-1', 4);
        let top = unionRect.top + unionRect.height / 2 - buttonSize / 2;
        while (occupiedAnchorTops.some((value) => Math.abs(value - top) < buttonSize + this.getTokenSize('--aimd-space-1', 4))) {
            top += stackStep;
        }
        occupiedAnchorTops.push(top);

        const overlayRect = this.getCommentOverlay()!.getBoundingClientRect();
        const markdownRect = this.getMarkdownRoot()!.getBoundingClientRect();
        const gutterLeft = markdownRect.right - overlayRect.left + this.getTokenSize('--aimd-space-4', 16);
        const anchorLeft = Math.max(
            0,
            Math.min(this.getCommentOverlay()!.clientWidth - buttonSize, gutterLeft),
        );

        button.style.left = `${anchorLeft}px`;
        button.style.top = `${Math.max(0, top)}px`;
        this.installTransientButtonBoundary(button);
        button.addEventListener('click', () => {
            this.openExistingComment(record, button.getBoundingClientRect());
        });
        return button;
    }

    private openExistingComment(record: ReaderCommentRecord, fallbackRect: DOMRect, options?: { scrollIntoView?: boolean }): void {
        this.activeCommentId = record.id;
        this.syncCommentUi();
        const item = this.getCurrentItem();
        const target = item ? this.getAnnotationTarget(item) : null;
        const markdownRoot = this.getMarkdownRoot();
        const resolved = markdownRoot ? resolveReaderCommentAnchor(markdownRoot, record) : null;
        if (options?.scrollIntoView && resolved?.unionRect) {
            this.scrollCommentRectIntoView(resolved.unionRect);
        }
        const contentAnchorRect = resolved?.unionRect ? this.toViewportRect(resolved.unionRect) : null;
        const document = this.annotationDocument;
        this.openCommentPopover({
            mode: 'edit',
            anchorRect: contentAnchorRect ?? fallbackRect,
            initialText: record.comment,
            selectedSource: record.sourceMarkdown,
            sessionOnly: !this.annotationDocument || !target || record.revision === undefined,
            onSave: async (value) => {
                if (readerAnnotationDocumentKeyOrNull(document) !== readerAnnotationDocumentKeyOrNull(this.annotationDocument)) throw new Error(this.getLabel('pageAnnotationSelectionUnavailable', 'Selection unavailable. Select text again and try.'));
                await this.persistUpdatedComment({
                    ...record,
                    comment: value,
                    updatedAt: Date.now(),
                }, document).catch((error) => {
                    this.notify(error instanceof Error ? error.message : this.getLabel('readerCommentPersistenceUnavailable', 'Annotation could not be saved.'));
                    throw error;
                });
                this.activeCommentId = record.id;
                this.syncCommentUi();
            },
            onDelete: async () => {
                try {
                    if (readerAnnotationDocumentKeyOrNull(document) !== readerAnnotationDocumentKeyOrNull(this.annotationDocument)) throw new Error(this.getLabel('pageAnnotationSelectionUnavailable', 'Selection unavailable. Select text again and try.'));
                    await this.persistRemovedComment(record, document);
                } catch (error) {
                    this.notify(String(error));
                    throw error;
                }
                this.activeCommentId = null;
                this.syncCommentUi();
                this.syncCommentControls();
                this.notify(this.getLabel('readerCommentDeleted', 'Annotation deleted'));
            },
            onCancel: () => this.syncCommentUi(),
        });
    }

    private scrollCommentRectIntoView(rect: ReaderCommentRect): void {
        const body = this.getReaderBody();
        const markdownRoot = this.getMarkdownRoot();
        if (!body || !markdownRoot) return;
        const bodyRect = body.getBoundingClientRect();
        const markdownRect = markdownRoot.getBoundingClientRect();
        const top = Math.max(0, body.scrollTop + markdownRect.top + rect.top - bodyRect.top - this.getTokenSize('--aimd-space-4', 16));
        if (typeof body.scrollTo === 'function') {
            body.scrollTo({ top, behavior: 'smooth' });
            return;
        }
        body.scrollTop = top;
    }

    private openCommentPopover(params: {
        mode: 'create' | 'edit';
        anchorRect: DOMRect;
        initialText: string;
        selectedSource: string;
        sessionOnly: boolean;
        onSave: (value: string) => void | Promise<void>;
        onDelete?: () => void;
        onCancel?: () => void;
    }): void {
        if (!this.overlaySession) return;
        const container = this.overlaySession.surfaceRoot.querySelector<HTMLElement>('.panel-window--reader');
        if (!container) return;
        this.commentPopover.open({
            shadow: this.overlaySession.shadow,
            container,
            appearance: this.appearance,
            selectedSource: params.selectedSource,
            anchorRect: params.anchorRect,
            initialText: params.initialText,
            mode: params.mode,
            labels: {
                ...getAnnotationEditorLabels((key, fallback) => this.getLabel(key, fallback)),
                addTitle: this.getLabel('readerCommentAddTitle', 'Add annotation'),
                editTitle: this.getLabel('readerCommentEditTitle', 'Edit annotation'),
                close: this.getLabel('btnClose', 'Close'),
                selectedSource: this.getLabel('readerCommentSelectedSource', 'Selected content'),
                placeholder: this.getLabel('readerCommentPlaceholder', 'Write your annotation...'),
                cancel: this.getLabel('btnCancel', 'Cancel'),
                delete: this.getLabel('btnDelete', 'Delete'),
                save: this.getLabel('readerCommentSave', 'Save annotation'),
                saveShortcut: this.getLabel('readerCommentSaveShortcut', 'Ctrl/Cmd + Enter to save'),
            },
            onSave: (value) => {
                const result = params.onSave(value);
                if (result && typeof (result as Promise<void>).then === 'function') {
                    return result.then(() => {
                        this.notify(this.getLabel(
                            params.sessionOnly ? 'readerCommentSessionOnly' : 'readerCommentSaved',
                            params.sessionOnly ? 'Only kept in this session.' : 'Annotation saved',
                        ));
                    });
                }
                this.notify(this.getLabel(
                    params.sessionOnly ? 'readerCommentSessionOnly' : 'readerCommentSaved',
                    params.sessionOnly ? 'Only kept in this session.' : 'Annotation saved',
                ));
                return result;
            },
            onDelete: () => params.onDelete?.(),
            onCancel: () => {
                params.onCancel?.();
                this.syncCommentUi();
            },
        });
    }

    private getCurrentAnnotationEntries(): ReaderAnnotationListEntry[] {
        const document = this.annotationDocument;
        if (!document) return [];
        const entries: ReaderAnnotationListEntry[] = [];
        for (const item of this.workflow.items) {
            for (const record of this.getCommentsForItem(item.id, 'created')) {
                const target = record.target ?? this.getAnnotationTarget(item);
                if (!target) continue;
                entries.push({ document, annotation: toReaderAnnotationRecord(record, target) });
            }
        }
        return entries;
    }

    getLibraryAnnotations(): ReaderCommentRecord[] {
        if (!this.annotationDocument) return [];
        return this.workflow.items.flatMap(item => this.getCommentsForItem(item.id, 'created').map(record => ({...record, document: this.annotationDocument!, target: record.target ?? this.getAnnotationTarget(item) ?? undefined})));
    }
    updateLibraryAnnotation(record: ReaderCommentRecord): void {
        saveReaderComment(READER_COMMENT_SCOPE_ID, record); this.syncCommentUi(); this.syncCommentControls();
    }
    removeLibraryAnnotation(record: ReaderCommentRecord): void {
        removeReaderComment(READER_COMMENT_SCOPE_ID, record.itemId, record.id); this.syncCommentUi(); this.syncCommentControls();
    }

    private isPersistedAnnotationEntry(entry: ReaderAnnotationListEntry): boolean {
        const currentDocument = this.annotationDocument;
        if (!currentDocument) return true;
        if (readerAnnotationDocumentKey(entry.document) !== readerAnnotationDocumentKey(currentDocument)) return true;
        return this.persistentComments.forItem(entry.annotation.itemId)
            .some((record) => record.id === entry.annotation.id);
    }

    private async removeAnnotationEntry(entry: ReaderAnnotationListEntry): Promise<boolean> {
        const confirmed = await this.overlaySession?.modalHost.confirm({
            kind: 'warning',
            title: this.getLabel('readerCommentDeleteTitle', 'Delete annotation?'),
            message: this.getLabel('readerCommentDeleteMessage', 'This annotation will be deleted from this browser profile.'),
            confirmText: this.getLabel('btnDelete', 'Delete'),
            cancelText: this.getLabel('btnCancel', 'Cancel'),
            danger: true,
        });
        if (!confirmed) return false;
        if (!this.isPersistedAnnotationEntry(entry)) {
            removeReaderComment(READER_COMMENT_SCOPE_ID, entry.annotation.itemId, entry.annotation.id);
            this.syncCommentUi();
            this.syncCommentControls();
            return true;
        }
        if (!await this.removeDurableAnnotationEntry(entry)) return false;
        if (readerAnnotationDocumentKey(entry.document) === readerAnnotationDocumentKeyOrNull(this.annotationDocument)) {
            this.syncCommentUi();
            this.syncCommentControls();
        }
        return true;
    }

    private async removeAnnotationEntries(entries: ReaderAnnotationListEntry[]): Promise<boolean> {
        if (entries.length < 1) return false;
        const confirmed = await this.overlaySession?.modalHost.confirm({
            kind: 'warning',
            title: this.getLabel('readerCommentDeleteTitle', 'Delete annotation?'),
            message: this.getLabel('readerCommentDeleteMessage', 'This annotation will be deleted from this browser profile.'),
            confirmText: this.getLabel('btnDelete', 'Delete'),
            cancelText: this.getLabel('btnCancel', 'Cancel'),
            danger: true,
        });
        if (!confirmed) return false;
        const persistentEntries = entries.filter((entry) => this.isPersistedAnnotationEntry(entry));
        const runtimeEntries = entries.filter((entry) => !this.isPersistedAnnotationEntry(entry));
        for (const entry of persistentEntries) {
            if (!await this.removeDurableAnnotationEntry(entry)) return false;
        }
        runtimeEntries.forEach((entry) => {
            removeReaderComment(READER_COMMENT_SCOPE_ID, entry.annotation.itemId, entry.annotation.id);
        });
        this.syncCommentUi();
        this.syncCommentControls();
        return true;
    }

    private async removeDurableAnnotationEntry(entry: ReaderAnnotationListEntry): Promise<boolean> {
        try {
            await this.persistentComments.remove(entry.document, fromReaderAnnotationRecord(entry.annotation, entry.document));
            return true;
        } catch (error) {
            this.notify(error instanceof Error ? error.message : this.getLabel('operationFailed', 'Operation failed.'));
            return false;
        }
    }

    private async openAnnotationManager(): Promise<void> {
        const document = this.annotationDocument;
        if (!document || !this.overlaySession) return;
        this.annotationManagerPopover.open({
            shadow: this.overlaySession.shadow,
            modalHost: this.overlaySession.modalHost,
            appearance: this.appearance,
            currentDocument: document,
            currentEntries: this.getCurrentAnnotationEntries(),
            loadAll: async () => {
                const result = await readerAnnotationsClient.list();
                if (!result.ok) throw new Error(result.message);
                const entries = new Map<string, ReaderAnnotationListEntry>();
                this.getCurrentAnnotationEntries().forEach((entry) => {
                    entries.set(`${readerAnnotationDocumentKey(entry.document)}:${entry.annotation.id}`, entry);
                });
                (result.data?.entries ?? []).forEach((entry) => {
                    entries.set(`${readerAnnotationDocumentKey(entry.document)}:${entry.annotation.id}`, entry);
                });
                return [...entries.values()];
            },
            labels: {
                title: this.getLabel('readerCommentListTitle', 'Annotations'),
                close: this.getLabel('btnClose', 'Close'),
                current: this.getLabel('readerCommentCurrentConversation', 'Current conversation'),
                all: this.getLabel('readerCommentAllAnnotations', 'All annotations'),
                search: this.getLabel('readerCommentSearch', 'Search annotations'),
                empty: this.getLabel('readerCommentListEmpty', 'No annotations yet.'),
                loading: this.getLabel('readerCommentListLoading', 'Loading annotations…'),
                error: this.getLabel('readerCommentListError', 'Could not load annotations.'),
                quote: this.getLabel('readerCommentSelectedSource', 'Selected content'),
                comment: this.getLabel('readerCommentUserComment', 'Annotation'),
                updated: this.getLabel('readerCommentUpdatedAt', 'Updated'),
                reply: this.getLabel('readerCommentReply', 'Reply'),
                unanchored: this.getLabel('readerCommentUnanchored', 'Not located'),
                delete: this.getLabel('btnDelete', 'Delete'),
                bulkEdit: this.getLabel('readerCommentBulkEdit', 'Bulk edit'),
                bulkCancel: this.getLabel('readerCommentBulkCancel', 'Cancel bulk edit'),
                selectAll: this.getLabel('readerCommentSelectAll', 'Select all'),
                invertSelection: this.getLabel('invertSelection', 'Invert selection'),
                deleteSelected: this.getLabel('readerCommentDeleteSelected', 'Delete selected'),
            },
            onDelete: (entry) => this.removeAnnotationEntry(entry),
            onDeleteMany: (entries) => this.removeAnnotationEntries(entries),
            onSelect: async (entry) => {
                if (readerAnnotationDocumentKey(entry.document) !== readerAnnotationDocumentKey(document)) {
                    const result = await readerAnnotationsClient.navigate(entry.document, entry.annotation.id);
                    this.notify(result.ok
                        ? this.getLabel('readerCommentOpenOtherConversation', 'Opening the conversation…')
                        : result.message);
                    return;
                }
                const index = this.workflow.items.findIndex((item) => item.id === entry.annotation.itemId || item.meta?.assistantMessageId === entry.annotation.target.assistantMessageId);
                if (index < 0) {
                    this.notify(this.getLabel('readerCommentSourceUnavailable', 'The source reply is not available in this Reader.'));
                    return;
                }
                if (index !== this.workflow.index) {
                    this.workflow.jump(index);
                    await this.renderCurrentContent();
                }
                const record = this.getCurrentComments('created').find((candidate) => candidate.id === entry.annotation.id);
                if (record) {
                    const panel = this.overlaySession?.surfaceRoot.querySelector<HTMLElement>('.panel-window--reader');
                    if (panel) this.openExistingComment(record, panel.getBoundingClientRect(), { scrollIntoView: true });
                }
            },
        });
    }

    private openCommentListPopover(): void {
        if (!this.overlaySession) return;
        const comments = this.getCurrentComments();
        if (comments.length < 1) {
            this.notify(this.getLabel('readerCommentCopyEmpty', 'No annotations to copy yet.'));
            return;
        }

        this.commentListPopover.open({
            shadow: this.overlaySession.shadow,
            modalHost: this.overlaySession.modalHost,
            comments,
            sortMode: this.commentExportSettings.sortMode,
            labels: {
                title: this.getLabel('readerCommentListTitle', 'Annotations'),
                close: this.getLabel('btnClose', 'Close'),
                empty: this.getLabel('readerCommentListEmpty', 'No annotations yet.'),
                error: this.getLabel('runtimeRequestFailedTitle', 'AI-MarkDone could not save this setting'),
                sortByCreated: this.getLabel('readerCommentSortCreated', 'Sort by creation time'),
                sortByPosition: this.getLabel('readerCommentSortPosition', 'Sort by text position'),
                selectedSource: this.getLabel('readerCommentSelectedSource', 'Selected content'),
                userComment: this.getLabel('readerCommentUserComment', 'Annotation'),
                createdAt: this.getLabel('readerCommentCreatedAt', 'Created'),
                textPosition: this.getLabel('readerCommentTextPosition', 'Position'),
                delete: this.getLabel('btnDelete', 'Delete'),
            },
            onSortChange: (sortMode) => this.updateCommentSortMode(sortMode),
            onSelect: (selected) => {
                const current = this.getCurrentComments('created').find((record) => record.id === selected.id);
                if (!current) {
                    this.syncCommentControls();
                    this.notify(this.getLabel('readerCommentDeleted', 'Annotation deleted'));
                    return;
                }
                const panel = this.overlaySession?.surfaceRoot.querySelector<HTMLElement>('.panel-window--reader');
                if (!panel) return;
                this.openExistingComment(current, panel.getBoundingClientRect(), { scrollIntoView: true });
            },
            onDelete: async (selected) => {
                try {
                    await this.persistRemovedComment(selected);
                } catch (error) {
                    this.notify(error instanceof Error ? error.message : this.getLabel('readerCommentPersistenceUnavailable', 'Annotation could not be deleted.'));
                    return;
                }
                if (this.activeCommentId === selected.id) this.activeCommentId = null;
                this.syncCommentUi();
                this.syncCommentControls();
                this.commentListPopover.update({
                    comments: this.getCurrentComments(),
                    sortMode: this.commentExportSettings.sortMode,
                });
                this.notify(this.getLabel('readerCommentDeleted', 'Annotation deleted'));
            },
            onClose: () => this.syncCommentUi(),
        });
    }

    private async updateCommentSortMode(sortMode: ReaderCommentSortMode): Promise<void> {
        const previous = this.commentExportSettings;
        const next = normalizeReaderCommentExportSettings({
            ...this.commentExportSettings,
            sortMode,
        });
        this.commentExportSettings = next;
        this.settingsPopover.updateSettings(this.getReaderSettingsSnapshot());
        this.commentListPopover.update({
            comments: this.getCurrentComments(),
            sortMode: next.sortMode,
        });
        try {
            await this.settingsController?.onChange({ commentExport: { sortMode } });
        } catch (error) {
            if (this.commentExportSettings !== next) throw error;
            this.commentExportSettings = previous;
            this.settingsPopover.updateSettings(this.getReaderSettingsSnapshot());
            this.commentListPopover.update({
                comments: this.getCurrentComments(),
                sortMode: previous.sortMode,
            });
            throw error;
        }
    }

    private async openCommentExportPopover(): Promise<void> {
        const session = this.overlaySession;
        const itemId = this.getCurrentItem()?.id;
        const document = this.annotationDocument;
        const documentKey = readerAnnotationDocumentKeyOrNull(document);
        if (!session || !itemId) return;
        const isCurrent = () => this.overlaySession === session
            && this.getCurrentItem()?.id === itemId
            && readerAnnotationDocumentKeyOrNull(this.annotationDocument) === documentKey;
        if (this.getCurrentComments().length < 1) {
            this.notify(this.getLabel('readerCommentCopyEmpty', 'No annotations to copy yet.'));
            return;
        }

        const prompts = await this.listReaderPrompts();
        if (!isCurrent()) return;
        const container = session.surfaceRoot.querySelector<HTMLElement>('.panel-window--reader');
        const shadow = session.shadow;
        if (!container) return;
        let selectedIds = new Set<string>();
        let selectedPromptId = '';
        let displayedComments = this.getCurrentComments().map((record) => ({ ...record }));
        const annotationOptions = () => displayedComments.map((record) => ({
            id: record.id,
            comment: record.comment,
            source: record.quoteText || record.sourceMarkdown,
        }));
        const compileSelection = () => {
            if (!isCurrent()) {
                this.commentExportPopover.close(shadow);
                return '';
            }
            const selected = this.getCurrentComments().filter((record) => selectedIds.has(record.id));
            if (selected.length < 1) return '';
            return buildCommentsExport(selected, {
                userPrompt: prompts.find((prompt) => prompt.id === selectedPromptId)?.content ?? '',
                commentTemplate: this.commentExportSettings.template,
                promptPosition: this.commentExportSettings.promptPosition,
                sortMode: this.commentExportSettings.sortMode,
            });
        };
        const refreshPreview = () => {
            const preview = compileSelection();
            this.commentExportPopover.update({ preview, canCopy: Boolean(preview.trim()) });
        };
        const refreshAnnotations = () => {
            displayedComments = this.getCurrentComments().map((record) => ({ ...record }));
            const preview = compileSelection();
            this.commentExportPopover.update({
                preview, canCopy: Boolean(preview.trim()), annotations: annotationOptions(),
            });
        };
        const sameAnnotation = (left: ReaderCommentRecord, right: ReaderCommentRecord) => left.itemId === right.itemId
            && left.revision === right.revision && left.updatedAt === right.updatedAt
            && left.comment === right.comment && left.sourceMarkdown === right.sourceMarkdown
            && left.quoteText === right.quoteText
            && left.target?.assistantMessageId === right.target?.assistantMessageId;
        this.commentExportPopover.open({
            shadow,
            container,
            theme: this.appearance.theme,
            preview: '',
            canCopy: false,
            annotationSelection: {
                options: annotationOptions(),
                label: this.getLabel('readerCommentCopySelect', 'Choose annotations to copy'),
                selectAllLabel: this.getLabel('readerCommentSelectAll', 'Select all'),
                copyLabel: (count) => this.getLabel('readerCommentCopySelectedCount', `Copy selected (${count})`, String(count)),
                deleteLabel: (count) => this.getLabel('readerCommentDeleteSelectedCount', `Delete selected (${count})`, String(count)),
                countLabel: (selected, total) => this.getLabel(
                    'readerCommentCopySelectionCount', `${selected} of ${total} selected`, [String(selected), String(total)],
                ),
                onChange: (ids) => {
                    selectedIds = new Set(ids);
                    refreshPreview();
                },
            },
            promptSelection: {
                options: prompts,
                label: this.getLabel('readerCommentCopyOptionalPrompt', 'Add a Prompt (optional)'),
                emptyLabel: this.getLabel('readerCommentCopyNoPrompt', 'No Prompt'),
                onSelect: (promptId) => {
                    selectedPromptId = promptId;
                    refreshPreview();
                },
            },
            labels: {
                title: this.getLabel('readerCommentCopyComments', 'Copy annotations'),
                close: this.getLabel('btnClose', 'Close'),
                copy: this.getLabel('readerCommentCopySelected', 'Copy selected'),
                copied: this.getLabel('btnCopied', 'Copied!'),
                empty: this.getLabel('readerCommentCopySelect', 'Choose annotations to copy'),
                preview: this.getLabel('readerCommentTemplatePreviewLabel', 'Preview'),
            },
            onCopy: async () => {
                const compiledExport = compileSelection();
                if (!compiledExport.trim()) {
                    refreshPreview();
                    return false;
                }
                this.commentExportPopover.update({ preview: compiledExport, canCopy: true });
                const ok = await copyTextToClipboard(compiledExport);
                this.notify(this.getLabel(ok ? 'btnCopied' : 'copyFailed', ok ? 'Copied!' : 'Copy failed'));
                return ok;
            },
            onDelete: async (ids) => {
                if (!isCurrent()) return [];
                const requestedIds = new Set(ids);
                const currentById = new Map(this.getCurrentComments().map((record) => [record.id, record]));
                const targets = displayedComments
                    .filter((record) => requestedIds.has(record.id) && currentById.has(record.id))
                    .map((record) => ({ ...record }));
                const removedIds = new Set(ids.filter((id) => !currentById.has(id)));
                if (targets.some((record) => {
                    const current = currentById.get(record.id);
                    return current && !sameAnnotation(current, record);
                })) {
                    refreshAnnotations();
                    this.notify(this.getLabel('readerCommentDeleteSelectionChanged', 'Some annotations changed. Review them before deleting again.'));
                    return [...removedIds];
                }
                if (targets.length < 1) return [...removedIds];
                const confirmed = await session.modalHost.confirm({
                    kind: 'warning',
                    title: this.getLabel('readerCommentDeleteSelectionTitle', `Delete ${targets.length} annotations?`, String(targets.length)),
                    message: this.getLabel('readerCommentDeleteSelectionMessage', 'Only the selected annotations will be deleted. Source messages will be kept.'),
                    confirmText: this.getLabel('btnDelete', 'Delete'),
                    cancelText: this.getLabel('btnCancel', 'Cancel'),
                    danger: true,
                });
                if (!confirmed || !isCurrent()) return [];
                if (document && targets.some((record) => record.revision !== undefined)) {
                    const loaded = await this.loadPersistentComments(document);
                    if (!loaded || !isCurrent()) return [];
                }
                let failure = '';
                for (const target of targets) {
                    if (!isCurrent()) break;
                    const current = this.getCurrentComments().find((record) => record.id === target.id);
                    if (!current) {
                        removedIds.add(target.id);
                        continue;
                    }
                    if (!sameAnnotation(current, target)) {
                        failure = this.getLabel('readerCommentDeleteSelectionChanged', 'Some annotations changed. Review them before deleting again.');
                        continue;
                    }
                    try {
                        await this.persistRemovedComment(target, document, { allowMissing: true });
                        removedIds.add(target.id);
                    } catch {
                        failure = this.getLabel('readerCommentDeleteSelectionFailed', 'Some annotations could not be deleted. Try again.');
                    }
                }
                if (failure && document && isCurrent()) {
                    try {
                        await this.loadPersistentComments(document);
                    } catch {
                        failure = this.getLabel('readerCommentDeleteSelectionFailed', 'Some annotations could not be deleted. Try again.');
                    }
                }
                if (isCurrent()) {
                    this.syncCommentUi();
                    this.syncCommentControls();
                    refreshAnnotations();
                    this.notify(failure || this.getLabel('readerCommentDeleted', 'Annotation deleted'));
                }
                return [...removedIds];
            },
            onClose: () => this.syncCommentUi(),
        });
    }

    private async listReaderPrompts(): Promise<ReaderCommentExportSettings['prompts']> {
        const provider = this.promptManagerController?.listReaderPrompts;
        if (!provider) return [];
        try {
            const prompts = await provider();
            return Array.isArray(prompts)
                ? prompts.map((prompt) => ({ ...prompt }))
                : [];
        } catch {
            return [];
        }
    }

    private installTransientButtonBoundary(button: HTMLElement): void {
        const swallow = (event: Event) => {
            event.preventDefault();
            event.stopPropagation();
        };
        button.addEventListener('pointerdown', swallow);
        button.addEventListener('pointerup', swallow);
        button.addEventListener('mouseup', swallow);
    }

    private getTokenSize(token: string, fallback: number): number {
        const host = this.overlaySession?.host;
        if (!host) return fallback;
        const value = getComputedStyle(host).getPropertyValue(token).trim();
        const parsed = Number.parseFloat(value);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
    }

    private syncAtomicMarkup(): void {
        const markdownRoot = this.getMarkdownRoot();
        if (!markdownRoot) {
            this.renderedAtomicElements = [];
            return;
        }

        if (this.state.renderedAtomicUnits.length < 1) {
            this.renderedAtomicElements = [];
            clearRenderedAtomicSelection(markdownRoot);
            return;
        }

        this.renderedAtomicElements = annotateRenderedAtomicUnits(markdownRoot, this.state.renderedAtomicUnits);
    }

    private applyAtomicSelectionState(): void {
        const markdownRoot = this.getMarkdownRoot();
        if (!markdownRoot) return;
        applyRenderedAtomicSelection(markdownRoot, this.state.selectedAtomicUnitIds);
    }

    private scheduleAtomicSelectionSync(): void {
        if (this.selectionRafId !== null) return;
        this.selectionRafId = this.host.window.requestAnimationFrame(() => {
            this.selectionRafId = null;
            this.syncAtomicSelection(false);
        });
    }

    private syncAtomicSelection(materializeExport = false): void {
        const markdownRoot = this.getMarkdownRoot();
        if (!markdownRoot || !this.overlaySession) return;

        const selection = this.host.window.getSelection();
        const range = resolveReaderSelectionRange(selection, this.overlaySession.shadow, markdownRoot);
        if (!range) {
            this.state.selectionSourceText = '';
            this.state.selectionExport = '';
            this.state.selectedAtomicUnitIds = [];
            this.commentSelectionSnapshot = null;
            clearRenderedAtomicSelection(markdownRoot);
            this.syncTransientCommentUi();
            this.syncCommentControls();
            return;
        }

        const selectedText = materializeExport ? range.toString().trim() : '';
        const selectedUnits = resolveSelectedAtomicUnitsFromRendered(range, this.renderedAtomicElements).map((selected) => {
            const rendered = this.renderedAtomicElements.find((unit) => unit.id === selected.id);
            return rendered ?? selected;
        });

        this.state.selectionSourceText = selectedText;
        const selectedUnitIds = selectedUnits.map((unit) => unit.id);
        if (materializeExport) {
            this.state.selectionExport = buildAtomicSelectionExport({
                range,
                root: markdownRoot,
                selectedUnits,
            });
        } else {
            this.state.selectionExport = '';
        }
        this.commentSelectionSnapshot = {
            range: range.cloneRange(),
            selectedUnits: [...selectedUnits],
            selectedText,
            sourceMarkdown: this.state.selectionExport,
            hasSelection: !range.collapsed,
        };
        this.applyAtomicSelectionDiff(selectedUnitIds);
        this.syncTransientCommentUi();
        this.syncCommentControls();
    }

    private materializeSelectionExport(selection: ReaderCommentSelectionSnapshot): string {
        if (selection.sourceMarkdown) return selection.sourceMarkdown;
        const markdownRoot = this.getMarkdownRoot();
        if (!markdownRoot) return '';
        const sourceMarkdown = buildAtomicSelectionExport({
            range: selection.range,
            root: markdownRoot,
            selectedUnits: selection.selectedUnits,
        });
        if (!selection.selectedText) selection.selectedText = selection.range.toString().trim();
        selection.sourceMarkdown = sourceMarkdown;
        this.state.selectionExport = sourceMarkdown;
        return sourceMarkdown;
    }

    private applyAtomicSelectionDiff(nextIds: string[]): void {
        const previous = new Set(this.state.selectedAtomicUnitIds);
        const next = new Set(nextIds);
        for (const unit of this.renderedAtomicElements) {
            if (previous.has(unit.id) && !next.has(unit.id)) {
                unit.element.removeAttribute('data-aimd-unit-state');
            }
            if (next.has(unit.id) && !previous.has(unit.id)) {
                unit.element.setAttribute('data-aimd-unit-state', 'selected');
            }
        }
        this.state.selectedAtomicUnitIds = nextIds;
    }

    private handleAtomicCopy(event: ClipboardEvent): void {
        const markdownRoot = this.getMarkdownRoot();
        if (!markdownRoot || !this.overlaySession) return;

        this.syncAtomicSelection(false);
        const selection = this.host.window.getSelection();
        const range = resolveReaderSelectionRange(selection, this.overlaySession.shadow, markdownRoot);
        const snapshot = this.commentSelectionSnapshot;
        if (!range || !snapshot) return;
        const selectionExport = this.materializeSelectionExport(snapshot);
        if (!selectionExport) return;

        const hasSelection = snapshot.hasSelection || this.state.selectedAtomicUnitIds.length > 0;
        if (!hasSelection) return;

        event.preventDefault();
        event.stopPropagation();
        event.clipboardData?.setData(
            'text/plain',
            formatCanonicalMarkdownForCopy(selectionExport),
        );

        const anchor = this.overlaySession.surfaceRoot.querySelector<HTMLElement>('[data-action="reader-copy"]') ?? markdownRoot;
        showEphemeralTooltip({
            root: this.overlaySession.shadow,
            anchor,
            text: t('btnCopied'),
        });
    }
}
