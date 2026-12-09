import { FormulaPreviewPipeline } from '../../../services/math/formulaPreviewPipeline';
import type { SiteAdapter } from '../../../drivers/content/adapters/base';
import { armChatGPTSendPositionRestore } from '../../../drivers/content/chatgpt/sendPositionRestoreEvents';
import { applyComposerNativeTextEdit, readComposer } from '../../../drivers/content/sending/composerPort';
import {
    getContenteditableCaretClientRect,
    getContenteditablePlainTextSelection,
    setContenteditablePlainTextSelection,
} from '../../../core/sending/contenteditable';
import { resolveChatGPTInputEnhancement } from '../../../core/settings/inputEnhancement';
import {
    DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS,
    type ChatGPTInputEnhancementSettings,
} from '../../../core/settings/types';
import {
    compileLatexSnippet,
    searchLatexSnippets,
    type LatexSnippetCatalog,
    type LatexSnippetItem,
} from '../../../core/math/latexSnippets';
import {
    findLatexCommandToken,
    findMarkdownMathAt,
    type LatexCommandToken,
    type MarkdownMathRange,
} from '../../../core/sending/markdownMath';
import {
    detectMarkdownListTypeAt,
    planMarkdownBackspaceEdit,
    planMarkdownBoldEdit,
    planMarkdownEnterEdit,
    planMarkdownOrderedListDeletionEdit,
    type MarkdownTextSelection,
    type MarkdownListCapabilities,
} from '../../../core/sending/markdownAuthoring';
import type {
    FormulaRenderOptions,
    FormulaSvgAsset,
} from '../../../services/math/formulaAssetRenderer';
import { loadLatexSnippetCatalog } from '../../../services/math/latexSnippetCatalog';
import {
    areAppearanceSnapshotsEqual,
    createAppearanceSnapshot,
    type AppearanceSnapshot,
} from '../../../style/appearance';
import { FormulaComposerAssistantPopover } from '../components/FormulaComposerAssistantPopover';
import { ChatGPTComposerBindingSource, type ChatGPTComposerInput } from './ChatGPTComposerBindingSource';
import type { runFormulaAssetAction } from '../../../services/math/formulaAssetActions';
import { DEFAULT_FORMULA_ASSET_FONT_SIZE_PX, type FormulaAssetActionSettings } from '../../../core/settings/formula';
import { showToast } from '../../../utils/toast';
import { t } from '../components/i18n';

type ComposerInput = ChatGPTComposerInput;
const FORMULA_REFRESH_DELAY_MS = 120;
const OPEN_FORMULA_REFRESH_DELAY_MS = 16;
const FORMULA_PREVIEW_MAX_SOURCE_LENGTH = 4000;

export type ChatGPTComposerEditingControllerOptions = {
    loadFormulaSnippets?: () => Promise<LatexSnippetCatalog>;
    renderFormula?: (options: FormulaRenderOptions) => Promise<FormulaSvgAsset>;
    prewarmFormula?: () => void;
    bindingSource?: ChatGPTComposerBindingSource;
    runFormulaAssetAction?: typeof runFormulaAssetAction;
};

type FormulaSnippetSession = {
    stops: Array<{ start: number; end: number }>;
    finalCursor: number;
    current: number;
};

export class ChatGPTComposerEditingController {
    private inputEnhancementSettings: ChatGPTInputEnhancementSettings = {
        ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS,
        lists: { ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS.lists },
    };
    private initialized = false;
    private composer: ComposerInput | null = null;
    private readonly bindingSource: ChatGPTComposerBindingSource;
    private unsubscribeBinding: (() => void) | null = null;
    private isInsertingNewline = false;
    private isTriggeringSend = false;
    private composing = false;
    private formulaRefreshTimer: { id: number; delayMs: number } | null = null;
    private formulaRequestId = 0;
    private formulaKey = '';
    private formulaTokenQuery = '';
    private snippetsRequestId = 0;
    private snippetsCatalog: Promise<LatexSnippetCatalog> | null = null;
    private readonly formulaPipeline = new FormulaPreviewPipeline(options => {if(!this.options.renderFormula)return Promise.reject(new Error('Formula renderer unavailable'));return this.options.renderFormula(options);});
    private formulaExportAbort:AbortController|null=null;
    private formulaAssetActionSettings: FormulaAssetActionSettings | undefined;
    private formulaAssetFontSizePx = DEFAULT_FORMULA_ASSET_FONT_SIZE_PX;
    private formulaAssistant: FormulaComposerAssistantPopover | null = null;
    private formulaSuggestions: LatexSnippetItem[] = [];
    private formulaSelectedIndex = 0;
    private formulaToken: LatexCommandToken | null = null;
    private formulaSnippetSession: FormulaSnippetSession | null = null;
    private applyingFormulaSnippet = false;
    private appearance: AppearanceSnapshot = createAppearanceSnapshot('light');

    constructor(
        private readonly adapter: SiteAdapter,
        private readonly options: ChatGPTComposerEditingControllerOptions = {},
    ) {
        this.bindingSource = options.bindingSource
            ?? new ChatGPTComposerBindingSource(() => this.adapter.getComposerInputElement?.() ?? null);
    }

    init(): void {
        if (this.initialized) return;
        this.initialized = true;
        document.addEventListener('keydown', this.onDocumentEnterCapture, { capture: true });
        this.bindComposer();
        this.unsubscribeBinding = this.bindingSource.subscribe(() => this.bindComposer());
    }

    dispose(): void {
        if (!this.initialized) return;
        this.initialized = false;
        document.removeEventListener('keydown', this.onDocumentEnterCapture, { capture: true } as any);
        this.detachComposer();
        this.unsubscribeBinding?.();
        this.unsubscribeBinding = null;
        this.formulaAssistant?.dispose();
        this.formulaAssistant = null;
        this.formulaPipeline.clear();
        this.formulaExportAbort?.abort();
    }

    setInputEnhancementSettings(settings: ChatGPTInputEnhancementSettings): void {
        this.applyInputEnhancementSettings(settings);
        if (this.initialized) this.bindComposer();
    }

    setAppearance(snapshot: AppearanceSnapshot): void {
        if (areAppearanceSnapshotsEqual(this.appearance, snapshot)) return;
        this.appearance = snapshot;
        this.formulaAssistant?.setAppearance(snapshot);
    }

    setFormulaAssetActions(settings: FormulaAssetActionSettings | undefined): void { this.formulaAssetActionSettings = settings; this.formulaAssistant?.setAssetActionSettings(settings); }

    setFormulaAssetFontSize(fontSizePx: number): void {
        if(this.formulaAssetFontSizePx===fontSizePx)return;
        this.formulaAssetFontSizePx = fontSizePx;
        this.formulaRequestId++;
        this.formulaPipeline.cancel();
        this.formulaKey='';this.formulaAssistant?.setExportAvailable(false);
        if(this.initialized)this.scheduleFormulaRefresh(0);
    }

    private bindComposer(): void {
        const next = this.adapter.getComposerInputElement?.() ?? null;
        if (next !== this.composer) {
            this.detachComposer();
            if (!next) return;

            this.composer = next;
            next.addEventListener('keydown', this.onKeyDownCapture as EventListener, { capture: true });
            next.addEventListener('beforeinput', this.onBeforeInputCapture as EventListener, { capture: true });
            next.addEventListener('input', this.onComposerInput as EventListener);
            next.addEventListener('keyup', this.onComposerCaretChange as EventListener);
            next.addEventListener('click', this.onComposerCaretChange as EventListener);
            next.addEventListener('focus', this.onComposerCaretChange as EventListener);
            next.addEventListener('compositionstart', this.onCompositionStart as EventListener);
            next.addEventListener('compositionend', this.onCompositionEnd as EventListener);
            if (document.activeElement === next && this.hasFormulaEnhancement()) this.scheduleFormulaRefresh(0);
        }
    }

    private detachComposer(): void {
        this.composer?.removeEventListener('keydown', this.onKeyDownCapture as EventListener, { capture: true } as any);
        this.composer?.removeEventListener('beforeinput', this.onBeforeInputCapture as EventListener, { capture: true } as any);
        this.composer?.removeEventListener('input', this.onComposerInput as EventListener);
        this.composer?.removeEventListener('keyup', this.onComposerCaretChange as EventListener);
        this.composer?.removeEventListener('click', this.onComposerCaretChange as EventListener);
        this.composer?.removeEventListener('focus', this.onComposerCaretChange as EventListener);
        this.composer?.removeEventListener('compositionstart', this.onCompositionStart as EventListener);
        this.composer?.removeEventListener('compositionend', this.onCompositionEnd as EventListener);
        this.composer = null;
        this.formulaSnippetSession = null;
        this.closeFormulaAssistant();
    }

    private applyInputEnhancementSettings(settings: ChatGPTInputEnhancementSettings): void {
        const previous = resolveChatGPTInputEnhancement(this.inputEnhancementSettings);
        this.inputEnhancementSettings = this.cloneInputEnhancementSettings(settings);
        const effective = resolveChatGPTInputEnhancement(this.inputEnhancementSettings);
        if (!effective.formulaSuggestions) {
            this.formulaSnippetSession = null;
            this.formulaSuggestions = [];
            this.formulaToken = null;
        }
        if (!effective.formulaSuggestions && !effective.formulaPreview) {
            this.closeFormulaAssistant();
        } else if (
            previous.formulaSuggestions !== effective.formulaSuggestions
            || previous.formulaPreview !== effective.formulaPreview
        ) {
            this.closeFormulaAssistant();
            this.scheduleFormulaRefresh(0);
        }
    }

    private cloneInputEnhancementSettings(
        settings: ChatGPTInputEnhancementSettings,
    ): ChatGPTInputEnhancementSettings {
        return { ...settings, lists: { ...settings.lists } };
    }

    private onDocumentEnterCapture = (event: KeyboardEvent): void => {
        if (this.shouldConvertEnter(event)) this.onKeyDownCapture(event);
    };

    private onKeyDownCapture = (event: KeyboardEvent): void => {
        const target = this.composer;
        const enhancement = resolveChatGPTInputEnhancement(this.inputEnhancementSettings);
        if (!enhancement.enabled || this.isInsertingNewline || this.isTriggeringSend || event.defaultPrevented) return;
        if (!(target instanceof HTMLElement) || !event.composedPath().includes(target)) return;
        if ((enhancement.formulaSuggestions || enhancement.formulaPreview) && this.handleFormulaKeydown(event, target)) return;
        if (enhancement.lists.enabled && this.handleMarkdownDeletion(event, target, enhancement.lists)) return;
        if (enhancement.boldShortcut && this.shouldToggleBold(event)) {
            event.preventDefault();
            event.stopPropagation();
            this.applyMarkdownBold(target);
            return;
        }
        if (this.shouldSend(event)) {
            event.preventDefault();
            event.stopPropagation();
            this.triggerSend(target);
            return;
        }
        if (!this.shouldConvertEnter(event)) return;

        const listContextEnabled = this.isEnabledListContext(target, enhancement.lists);
        if (!enhancement.enterKeyNewline && !listContextEnabled) return;

        event.preventDefault();
        event.stopPropagation();
        if (listContextEnabled && this.applyMarkdownEnter(target, enhancement.lists)) return;
        this.insertNewline(target);
    };

    private onBeforeInputCapture = (event: InputEvent): void => {
        const enhancement = resolveChatGPTInputEnhancement(this.inputEnhancementSettings);
        if (!enhancement.lists.ordered || event.defaultPrevented || event.isComposing || this.composing) return;
        if (event.inputType !== 'deleteByCut') return;
        const input = event.currentTarget;
        if (!(input instanceof HTMLElement)) return;
        const snapshot = readComposer(this.adapter);
        const selection = this.getSelection(input);
        if (!snapshot.ok || !selection || selection.start === selection.end) return;
        const edit = planMarkdownOrderedListDeletionEdit(snapshot.text, selection);
        if (!edit) return;
        const result = applyComposerNativeTextEdit(this.adapter, edit);
        if (!result.ok && !result.changed) return;
        event.preventDefault();
        event.stopPropagation();
    };

    private onComposerInput = (): void => {
        // Invalidate before the debounce so an older render cannot re-enable exports.
        this.formulaRequestId++;
        this.formulaKey = '';
        this.formulaPipeline.cancel();
        this.formulaAssistant?.setExportAvailable(false);
        if (!this.hasFormulaEnhancement() || this.composing || this.applyingFormulaSnippet) return;
        this.formulaSnippetSession = null;
        this.scheduleFormulaInteractionRefresh();
    };

    private onComposerCaretChange = (event: Event): void => {
        if (!this.hasFormulaEnhancement() || this.composing) return;
        if (event instanceof KeyboardEvent && event.key === 'Escape') return;
        if (
            this.formulaAssistant?.isOpen() && this.isFormulaPreviewEnabled()
            && event instanceof KeyboardEvent && !event.metaKey && !event.ctrlKey && !event.altKey
            && (event.key.length === 1 || event.key === 'Backspace' || event.key === 'Delete' || event.key === 'Enter')
        ) {
            // Editing keys already refresh through input, which may run a full frame before keyup.
            return;
        }
        this.formulaAssistant?.setExportAvailable(false);
        this.scheduleFormulaInteractionRefresh();
    };

    private onCompositionStart = (): void => {
        this.composing = true;
        this.closeFormulaAssistant();
    };

    private onCompositionEnd = (): void => {
        this.composing = false;
        if (this.hasFormulaEnhancement()) this.scheduleFormulaRefresh(FORMULA_REFRESH_DELAY_MS);
    };

    private handleMarkdownDeletion(
        event: KeyboardEvent,
        input: ComposerInput,
        capabilities: MarkdownListCapabilities,
    ): boolean {
        if (
            (event.key !== 'Backspace' && event.key !== 'Delete')
            || event.metaKey
            || event.ctrlKey
            || event.altKey
            || event.isComposing
            || event.keyCode === 229
        ) return false;
        const snapshot = readComposer(this.adapter);
        const selection = this.getSelection(input);
        if (!snapshot.ok || !selection) return false;
        const edit = selection.start === selection.end && event.key === 'Backspace'
            ? planMarkdownBackspaceEdit(snapshot.text, selection, capabilities)
            : capabilities.ordered
                ? planMarkdownOrderedListDeletionEdit(snapshot.text, selection)
                : null;
        if (!edit) return false;
        const result = applyComposerNativeTextEdit(this.adapter, edit);
        if (!result.ok && !result.changed) return false;
        event.preventDefault();
        event.stopPropagation();
        if (result.ok) this.scheduleFormulaInteractionRefresh();
        return result.ok || result.changed;
    }

    private handleFormulaKeydown(event: KeyboardEvent, input: ComposerInput): boolean {
        if (event.isComposing || event.keyCode === 229 || this.composing) return false;
        if (this.formulaSuggestions.length > 0 && this.formulaToken) {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                this.closeFormulaAssistant();
                return true;
            }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                event.stopPropagation();
                const delta = event.key === 'ArrowDown' ? 1 : -1;
                this.formulaSelectedIndex = (
                    this.formulaSelectedIndex + delta + this.formulaSuggestions.length
                ) % this.formulaSuggestions.length;
                this.formulaAssistant?.updateSelectedIndex(this.formulaSelectedIndex);
                return true;
            }
            if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey)) {
                event.preventDefault();
                event.stopPropagation();
                this.insertFormulaSuggestion(input, this.formulaSelectedIndex);
                return true;
            }
        }
        if (event.key === 'Tab' && !event.metaKey && !event.ctrlKey && !event.altKey) {
            return this.moveFormulaTabStop(event, input);
        }
        return false;
    }

    private shouldConvertEnter(event: KeyboardEvent): boolean {
        return event.key === 'Enter'
            && !event.shiftKey
            && !event.metaKey
            && !event.ctrlKey
            && !event.altKey
            && !event.isComposing
            && event.keyCode !== 229;
    }

    private shouldSend(event: KeyboardEvent): boolean {
        return event.key === 'Enter'
            && (event.metaKey || event.ctrlKey)
            && !event.shiftKey
            && !event.altKey
            && !event.isComposing
            && event.keyCode !== 229;
    }

    private shouldToggleBold(event: KeyboardEvent): boolean {
        return event.key.toLowerCase() === 'b'
            && (event.metaKey || event.ctrlKey)
            && !event.shiftKey
            && !event.altKey
            && !event.isComposing
            && event.keyCode !== 229;
    }

    private scheduleFormulaInteractionRefresh(): void {
        const previewOpen = this.formulaAssistant?.isOpen() && this.isFormulaPreviewEnabled();
        this.scheduleFormulaRefresh(previewOpen ? OPEN_FORMULA_REFRESH_DELAY_MS : FORMULA_REFRESH_DELAY_MS);
    }

    private scheduleFormulaRefresh(delayMs: number): void {
        if (!this.initialized || !this.hasFormulaEnhancement()) return;
        // Keep the first short deadline so continuous input cannot starve the visible preview.
        if (delayMs === OPEN_FORMULA_REFRESH_DELAY_MS && this.formulaRefreshTimer?.delayMs === delayMs) return;
        this.clearFormulaRefreshTimer();
        const id = window.setTimeout(() => {
            this.formulaRefreshTimer = null;
            void this.refreshFormulaAtCaret();
        }, delayMs);
        this.formulaRefreshTimer = { id, delayMs };
    }

    private async refreshFormulaAtCaret(retryRange?: MarkdownMathRange): Promise<void> {
        const input = this.composer;
        if (!input || !this.hasFormulaEnhancement() || this.composing) return;
        const snapshot = readComposer(this.adapter);
        const selection = this.getSelection(input);
        if (!snapshot.ok || !selection || selection.start !== selection.end) {
            if (!retryRange) this.closeFormulaAssistant();
            return;
        }
        const math = findMarkdownMathAt(snapshot.text, selection.start, { includeOpen: true, includeClosingBoundary: true });
        if (!math || !math.source.trim()) {
            if (!retryRange) this.closeFormulaAssistant();
            return;
        }
        if (retryRange) {
            if (math.start !== retryRange.start || math.kind !== retryRange.kind || math.source !== retryRange.source) return;
            input.focus({ preventScroll: true });
            this.clearFormulaRefreshTimer();
        }
        const token = findLatexCommandToken(snapshot.text, selection.start);
        await this.showFormulaMath(math, this.getFormulaAnchorRect(input), token);
    }

    private async showFormulaMath(
        math: MarkdownMathRange,
        anchorRect: DOMRect,
        token: LatexCommandToken | null,
    ): Promise<void> {
        const enhancement = resolveChatGPTInputEnhancement(this.inputEnhancementSettings);
        const suggestionsEnabled = enhancement.formulaSuggestions;
        const previewEnabled = enhancement.formulaPreview;
        if (!suggestionsEnabled && !previewEnabled) {
            this.closeFormulaAssistant();
            return;
        }
        const source = math.source.trim();
        const overlong = source.length > FORMULA_PREVIEW_MAX_SOURCE_LENGTH;
        if (!source || (overlong && !previewEnabled)) {
            this.closeFormulaAssistant();
            return;
        }
        const key = JSON.stringify([source, math.kind, this.formulaAssetFontSizePx, previewEnabled, suggestionsEnabled]);
        const changed = key !== this.formulaKey;
        const query = token?.query ?? '';
        const suggestionsChanged = changed || query !== this.formulaTokenQuery;
        this.formulaToken = suggestionsEnabled ? token : null;
        const assistant = this.ensureFormulaAssistant();
        if (!changed && !suggestionsChanged && assistant.isOpen()) {
            assistant.reposition(anchorRect);
            assistant.setExportAvailable(true);
            return;
        }
        if (changed) {
            this.formulaKey = key;
            this.formulaRequestId++;
            this.formulaSuggestions = [];
            this.formulaSelectedIndex = 0;
            assistant.show({
                anchorRect,
                mathKind: math.kind,
                preview: !previewEnabled ? null : overlong
                    ? { status: 'error', reason: 'too-long' }
                    : { status: 'loading' },
                suggestions: [], selectedIndex: 0,
            });
        }
        this.formulaTokenQuery = query;
        const requestId = this.formulaRequestId;
        if (suggestionsChanged) {
            const suggestionsId = ++this.snippetsRequestId;
            if (suggestionsEnabled && token) {
                this.snippetsCatalog ??= (this.options.loadFormulaSnippets ?? loadLatexSnippetCatalog)();
                void this.snippetsCatalog.then(catalog => {
                    if (suggestionsId !== this.snippetsRequestId || requestId !== this.formulaRequestId || !this.hasFormulaEnhancement()) return;
                    this.formulaSuggestions = searchLatexSnippets(catalog, token.query);
                    this.formulaSelectedIndex = 0;
                    assistant.setSuggestions(this.formulaSuggestions, 0);
                }, () => { this.snippetsCatalog = null; });
            } else {
                this.formulaSuggestions = [];
                assistant.setSuggestions([], 0);
            }
        }
        if (!changed || !previewEnabled || overlong) return;
        try {
            const asset = await this.formulaPipeline.request({
                source, displayMode: math.kind === 'display', fontSizePx: this.formulaAssetFontSizePx,
            });
            if (requestId !== this.formulaRequestId || !this.isFormulaPreviewEnabled()) return;
            assistant.show({
                anchorRect, mathKind: math.kind, preview: { status: 'ready', asset },
                suggestions: this.formulaSuggestions, selectedIndex: this.formulaSelectedIndex,
            });
        } catch (error) {
            if (requestId !== this.formulaRequestId || !this.isFormulaPreviewEnabled()) return;
            const code = error instanceof Error && 'code' in error ? error.code : undefined;
            const hostUnavailable = code === 'HOST_UNAVAILABLE';
            if (hostUnavailable) {
                // A later caret interaction can retry a transient host failure at the same formula.
                this.formulaKey = '';
            }
            assistant.show({
                anchorRect,
                mathKind: math.kind,
                preview: {
                    status: 'error',
                    reason: hostUnavailable ? 'renderer-unavailable' : code === 'PROTOCOL_ERROR' ? 'invalid-result' : undefined,
                    onRetry: hostUnavailable ? () => {
                        if (requestId !== this.formulaRequestId || !assistant.isOpen() || !this.isFormulaPreviewEnabled()) return;
                        void this.refreshFormulaAtCaret(math);
                    } : undefined,
                },
                suggestions: this.formulaSuggestions, selectedIndex: this.formulaSelectedIndex,
            });
        }
    }

    private ensureFormulaAssistant(): FormulaComposerAssistantPopover {
        if (this.formulaAssistant) return this.formulaAssistant;
        this.formulaAssistant = new FormulaComposerAssistantPopover({
            onExport: this.options.runFormulaAssetAction ? async (action, asset) => {
                const exportAbort = new AbortController();
                this.formulaExportAbort = exportAbort;
                try {
                    const result = await this.options.runFormulaAssetAction!({
                        action, source: { kind: 'tex', value: asset.source, confidence: 'authoritative' },
                        displayMode: asset.displayMode, fontSizePx: asset.fontSizePx, preparedSvg: asset, signal:exportAbort.signal,
                    });
                    if(!this.initialized||(!result.ok&&result.code==='CANCELLED'))return;
                    showToast({ text: result.ok ? t(result.status === 'saved' ? 'formulaAssetSaved' : 'btnCopied') : result.message, tone: result.ok ? 'success' : 'error' });
                } catch {
                    if (this.initialized && !exportAbort.signal.aborted) showToast({ text: t('chatgptFormulaPreviewError'), tone: 'error' });
                } finally {
                    if (this.formulaExportAbort === exportAbort) this.formulaExportAbort = null;
                }
            } : undefined,
            onSelect: (index) => {
                if (this.composer) this.insertFormulaSuggestion(this.composer, index);
            },
            onHover: (index) => {
                this.formulaSelectedIndex = index;
                this.formulaAssistant?.updateSelectedIndex(index);
            },
            onDismiss: () => this.closeFormulaAssistant(),
            getDismissRoots: () => [this.composer],
        });
        this.formulaAssistant.setAppearance(this.appearance);
        this.formulaAssistant.setAssetActionSettings(this.formulaAssetActionSettings);
        return this.formulaAssistant;
    }

    private insertFormulaSuggestion(input: ComposerInput, index: number): void {
        const snippet = this.formulaSuggestions[index];
        const token = this.formulaToken;
        if (!snippet || !token) return;
        const compiled = compileLatexSnippet(snippet.insertText);
        const firstStop = compiled.tabStops[0] ?? null;
        const edit = {
            start: token.start,
            end: token.end,
            replacement: compiled.text,
            selectionStart: token.start + (firstStop?.start ?? compiled.finalCursor),
            selectionEnd: token.start + (firstStop?.end ?? compiled.finalCursor),
        };
        this.applyingFormulaSnippet = true;
        const result = applyComposerNativeTextEdit(this.adapter, edit);
        this.applyingFormulaSnippet = false;
        if (!result.ok) return;

        const uniqueStops = new Map<number, { start: number; end: number }>();
        for (const stop of compiled.tabStops) {
            if (!uniqueStops.has(stop.index)) {
                uniqueStops.set(stop.index, {
                    start: token.start + stop.start,
                    end: token.start + stop.end,
                });
            }
        }
        const stops = [...uniqueStops.values()];
        this.formulaSnippetSession = stops.length > 0
            ? {
                stops,
                finalCursor: token.start + compiled.finalCursor,
                current: 0,
            }
            : null;
        this.closeFormulaAssistant();
        this.scheduleFormulaRefresh(FORMULA_REFRESH_DELAY_MS);
        if (document.activeElement !== input) input.focus();
    }

    private moveFormulaTabStop(event: KeyboardEvent, input: ComposerInput): boolean {
        const session = this.formulaSnippetSession;
        if (!session) return false;
        const currentSelection = this.getSelection(input);
        const currentStop = session.stops[session.current];
        if (
            !currentSelection
            || !currentStop
            || currentSelection.start !== currentStop.start
            || currentSelection.end !== currentStop.end
        ) {
            this.formulaSnippetSession = null;
            return false;
        }
        const next = event.shiftKey ? session.current - 1 : session.current + 1;
        if (next < 0) return false;
        event.preventDefault();
        event.stopPropagation();
        if (next >= session.stops.length) {
            this.setComposerSelection(input, session.finalCursor, session.finalCursor);
            this.formulaSnippetSession = null;
            return true;
        }
        session.current = next;
        const stop = session.stops[next]!;
        this.setComposerSelection(input, stop.start, stop.end);
        return true;
    }

    private setComposerSelection(input: ComposerInput, start: number, end: number): boolean {
        if (input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement) {
            input.setSelectionRange(start, end);
            return true;
        }
        return this.isContentEditable(input) && setContenteditablePlainTextSelection(input, start, end);
    }

    private getFormulaAnchorRect(input: ComposerInput): DOMRect {
        if (this.isContentEditable(input)) {
            const caret = getContenteditableCaretClientRect(input);
            if (caret) return caret;
        }
        const rect = input.getBoundingClientRect();
        if (rect.width > 0 || rect.height > 0) {
            return typeof DOMRect === 'function'
                ? new DOMRect(rect.left, rect.bottom, 0, 0)
                : ({ ...rect, left: rect.left, right: rect.left, top: rect.bottom, bottom: rect.bottom, width: 0, height: 0 } as DOMRect);
        }
        return typeof DOMRect === 'function'
            ? new DOMRect(16, 16, 0, 0)
            : ({ left: 16, right: 16, top: 16, bottom: 16, width: 0, height: 0 } as DOMRect);
    }

    private closeFormulaAssistant(): void {
        this.clearFormulaRefreshTimer();
        this.formulaRequestId += 1;
        this.snippetsRequestId++;
        this.formulaKey='';this.formulaTokenQuery='';
        this.formulaPipeline.cancel();
        this.formulaSuggestions = [];
        this.formulaSelectedIndex = 0;
        this.formulaToken = null;
        this.formulaAssistant?.close();
    }

    private hasFormulaEnhancement(): boolean {
        const enhancement = resolveChatGPTInputEnhancement(this.inputEnhancementSettings);
        return enhancement.formulaSuggestions || enhancement.formulaPreview;
    }

    private isFormulaPreviewEnabled(): boolean {
        return resolveChatGPTInputEnhancement(this.inputEnhancementSettings).formulaPreview;
    }

    private clearFormulaRefreshTimer(): void {
        if (this.formulaRefreshTimer) window.clearTimeout(this.formulaRefreshTimer.id);
        this.formulaRefreshTimer = null;
    }

    private insertNewline(input: ComposerInput): void {
        if (this.isContentEditable(input)) {
            this.dispatchNativeShiftEnter(input);
            return;
        }

        if (input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement) {
            const start = input.selectionStart ?? input.value.length;
            const end = input.selectionEnd ?? start;
            input.value = `${input.value.slice(0, start)}\n${input.value.slice(end)}`;
            const cursor = start + 1;
            input.selectionStart = cursor;
            input.selectionEnd = cursor;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }

    private applyMarkdownEnter(input: ComposerInput, capabilities: MarkdownListCapabilities): boolean {
        const snapshot = readComposer(this.adapter);
        if (!snapshot.ok) return false;
        const selection = this.getSelection(input);
        if (!selection) return false;
        const edit = planMarkdownEnterEdit(snapshot.text, selection, capabilities);
        if (!edit) return false;
        const result = applyComposerNativeTextEdit(this.adapter, edit);
        return result.ok || result.changed;
    }

    private isEnabledListContext(
        input: ComposerInput,
        capabilities: MarkdownListCapabilities,
    ): boolean {
        const snapshot = readComposer(this.adapter);
        const selection = this.getSelection(input);
        if (!snapshot.ok || !selection) return false;
        const type = detectMarkdownListTypeAt(snapshot.text, selection.start);
        return type === 'ordered' ? capabilities.ordered : type === 'unordered' && capabilities.unordered;
    }

    private applyMarkdownBold(input: ComposerInput): void {
        const snapshot = readComposer(this.adapter);
        if (!snapshot.ok) return;
        const selection = this.getSelection(input);
        if (!selection) return;
        const edit = planMarkdownBoldEdit(snapshot.text, selection);
        if (!edit) return;
        applyComposerNativeTextEdit(this.adapter, edit);
    }

    private getSelection(input: ComposerInput): MarkdownTextSelection | null {
        if (input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement) {
            const start = input.selectionStart;
            const end = input.selectionEnd;
            if (start == null || end == null) return null;
            return { start, end };
        }
        if (this.isContentEditable(input)) {
            return getContenteditablePlainTextSelection(input);
        }
        return null;
    }

    private dispatchNativeShiftEnter(input: ComposerInput): void {
        if (document.activeElement !== input) input.focus();
        this.isInsertingNewline = true;
        try {
            for (const type of ['keydown', 'keypress', 'keyup'] as const) {
                input.dispatchEvent(new KeyboardEvent(type, {
                    key: 'Enter',
                    code: 'Enter',
                    keyCode: 13,
                    which: 13,
                    shiftKey: true,
                    bubbles: true,
                    cancelable: true,
                }));
            }
        } finally {
            this.isInsertingNewline = false;
        }
    }

    private triggerSend(input: ComposerInput): void {
        armChatGPTSendPositionRestore();
        if (document.activeElement !== input) input.focus();
        this.isTriggeringSend = true;
        try {
            input.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Enter',
                code: 'Enter',
                keyCode: 13,
                which: 13,
                bubbles: true,
                cancelable: true,
            }));
        } finally {
            window.setTimeout(() => {
                this.isTriggeringSend = false;
            }, 50);
        }
    }

    private isContentEditable(input: ComposerInput): boolean {
        return input instanceof HTMLElement && (input.isContentEditable || input.hasAttribute('contenteditable'));
    }
}
