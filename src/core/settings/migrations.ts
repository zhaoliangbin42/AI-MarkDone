import { normalizeReaderReadingStyle } from './readerStyle';
import { normalizeAccentHex } from './appearance';
import { normalizeSelectionToolbarActions } from './selectionToolbar';
import {
    CHATGPT_DIRECTORY_MODES,
    DEFAULT_CHATGPT_DIRECTORY_PREVIEW_FONT_SIZE_PX,
    MIN_CHATGPT_DIRECTORY_PREVIEW_FONT_SIZE_PX,
    MAX_CHATGPT_DIRECTORY_PREVIEW_FONT_SIZE_PX,
    CHATGPT_DIRECTORY_PREVIEW_FONT_SIZE_PX_STEP,
    PAGE_CONTROL_ACTIONS,
    MESSAGE_CONTROL_ACTIONS,
    DEFAULT_MESSAGE_CONTROL_VISIBILITY,
    type MessageControlVisibility,
    type MessageControlAction,
    type PageControlAction,
    CHATGPT_DIRECTORY_RIGHT_INSET_STEP_PX,
    CHATGPT_NAVIGATION_SEEK_STEP_PX_STEP,
    DEFAULT_CHATGPT_DIRECTORY_RIGHT_INSET_PX,
    DEFAULT_CHATGPT_DIRECTORY_PREVIEW_MAX_CHARS,
    CHATGPT_DIRECTORY_PREVIEW_MAX_CHARS_STEP,
    DEFAULT_CHATGPT_NAVIGATION_SEEK_STEP_PX,
    CHATGPT_PAGE_WIDTH_SCALE_STEP,
    DEFAULT_GLOBAL_FONT_SIZE_PX,
    DEFAULT_CHATGPT_PAGE_WIDTH_SCALE,
    DEFAULT_READER_BODY_FONT_SIZE_PX,
    DEFAULT_READER_CONTENT_MAX_WIDTH_PX,
    DEFAULT_READER_OPEN_MODE,
    DEFAULT_READER_PANEL_SIZE_RATIO,
    GLOBAL_FONT_SIZE_STEP_PX,
    MAX_CHATGPT_DIRECTORY_RIGHT_INSET_PX,
    MAX_CHATGPT_DIRECTORY_PREVIEW_MAX_CHARS,
    MAX_CHATGPT_PAGE_WIDTH_SCALE,
    MAX_CHATGPT_NAVIGATION_SEEK_STEP_PX,
    MAX_GLOBAL_FONT_SIZE_PX,
    MAX_READER_BODY_FONT_SIZE_PX,
    MAX_READER_CONTENT_MAX_WIDTH_PX,
    MAX_READER_PANEL_HEIGHT_RATIO,
    MAX_READER_PANEL_WIDTH_RATIO,
    MIN_CHATGPT_DIRECTORY_RIGHT_INSET_PX,
    MIN_CHATGPT_DIRECTORY_PREVIEW_MAX_CHARS,
    MIN_CHATGPT_PAGE_WIDTH_SCALE,
    MIN_CHATGPT_NAVIGATION_SEEK_STEP_PX,
    MIN_READER_BODY_FONT_SIZE_PX,
    MIN_GLOBAL_FONT_SIZE_PX,
    MIN_READER_CONTENT_MAX_WIDTH_PX,
    MIN_READER_PANEL_HEIGHT_RATIO,
    MIN_READER_PANEL_WIDTH_RATIO,
    READER_BODY_FONT_SIZE_STEP_PX,
    READER_CONTENT_MAX_WIDTH_STEP_PX,
    DEFAULT_SETTINGS,
    DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS,
    type AppSettings,
    type ChatGPTDirectoryMode,
    type ChatGPTInputEnhancementSettings,
    type ThemeAccentColor,
} from './types';
import { normalizeExportSettings } from './export';
import { normalizeContentCleanupSettings } from './content';
import {
    DEFAULT_FORMULA_SETTINGS,
    normalizeFormulaAssetFontSizePx,
    normalizeLegacyClickCopyFormulaFormat,
    type FormulaSettings,
} from './formula';
import { normalizeFormulaSourceFormat } from '../math/formulaSourceFormat';
import { normalizeReaderCommentExportSettings } from './readerCommentExport';
import { normalizeShortcutSettings } from '../shortcuts';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

export function normalizeBehaviorSettings(behavior: unknown): AppSettings['behavior'] {
    const record = isRecord(behavior) ? behavior : {};
    const controls = isRecord(record.messageControls) ? record.messageControls : {};

    return {
        showMessageToolbar: Boolean((record as any).showMessageToolbar ?? DEFAULT_SETTINGS.behavior.showMessageToolbar),
        showSaveMessages: Boolean((record as any).showSaveMessages ?? DEFAULT_SETTINGS.behavior.showSaveMessages),
        showWordCount: Boolean((record as any).showWordCount ?? DEFAULT_SETTINGS.behavior.showWordCount),
        showMessageTimestamp: Boolean(record.showMessageTimestamp ?? true),
        showCopyPng: Boolean(record.showCopyPng ?? true),
        messageControls: Object.fromEntries(MESSAGE_CONTROL_ACTIONS.map(action => [action, Boolean(controls[action] ?? DEFAULT_MESSAGE_CONTROL_VISIBILITY[action])])) as MessageControlVisibility,
        pinnedMessageControls: Array.isArray(record.pinnedMessageControls)
            ? [...new Set(record.pinnedMessageControls.filter((value): value is MessageControlAction => MESSAGE_CONTROL_ACTIONS.includes(value as MessageControlAction)))] : [],
        enableClickToCopy: Boolean((record as any).enableClickToCopy ?? DEFAULT_SETTINGS.behavior.enableClickToCopy),
        saveContextOnly: Boolean((record as any).saveContextOnly ?? DEFAULT_SETTINGS.behavior.saveContextOnly),
        _contextOnlyConfirmed: Boolean((record as any)._contextOnlyConfirmed ?? DEFAULT_SETTINGS.behavior._contextOnlyConfirmed),
    };
}

export function normalizePlatformSettings(platforms: unknown): AppSettings['platforms'] {
    const record = isRecord(platforms) ? platforms : {};
    return {
        chatgpt: Boolean((record as any).chatgpt ?? DEFAULT_SETTINGS.platforms.chatgpt),
        gemini: Boolean((record as any).gemini ?? DEFAULT_SETTINGS.platforms.gemini),
        claude: Boolean((record as any).claude ?? DEFAULT_SETTINGS.platforms.claude),
        deepseek: Boolean((record as any).deepseek ?? DEFAULT_SETTINGS.platforms.deepseek),
    };
}

export function normalizeFormulaSettings(formula: unknown, legacyBehavior?: unknown): FormulaSettings {
    const record = isRecord(formula) ? formula : {};
    const legacyRecord = isRecord(legacyBehavior) ? legacyBehavior : {};
    const composerAssetActions = isRecord(record.composerAssetActions) ? record.composerAssetActions : {};
    const assetActions = isRecord((record as any).assetActions) ? (record as any).assetActions : {};
    const fallbackClickCopyMarkdown = (legacyRecord as any).enableClickToCopy ?? DEFAULT_FORMULA_SETTINGS.clickCopyMarkdown;

    return {
        clickCopyMarkdown: Boolean((record as any).clickCopyMarkdown ?? fallbackClickCopyMarkdown),
        clickCopyFormulaFormat: normalizeLegacyClickCopyFormulaFormat(record),
        markdownCopyFormulaFormat: normalizeFormulaSourceFormat((record as any).markdownCopyFormulaFormat),
        composerAssetActions: { copyPng: Boolean(composerAssetActions.copyPng ?? DEFAULT_FORMULA_SETTINGS.composerAssetActions!.copyPng), copySvg: Boolean(composerAssetActions.copySvg ?? DEFAULT_FORMULA_SETTINGS.composerAssetActions!.copySvg), copyMathml: Boolean(composerAssetActions.copyMathml ?? DEFAULT_FORMULA_SETTINGS.composerAssetActions!.copyMathml), savePng: Boolean(composerAssetActions.savePng ?? DEFAULT_FORMULA_SETTINGS.composerAssetActions!.savePng), saveSvg: Boolean(composerAssetActions.saveSvg ?? DEFAULT_FORMULA_SETTINGS.composerAssetActions!.saveSvg) },
        assetActions: {
            copyPng: Boolean((assetActions as any).copyPng ?? DEFAULT_FORMULA_SETTINGS.assetActions.copyPng),
            copySvg: Boolean((assetActions as any).copySvg ?? DEFAULT_FORMULA_SETTINGS.assetActions.copySvg),
            copyMathml: Boolean((assetActions as any).copyMathml ?? DEFAULT_FORMULA_SETTINGS.assetActions.copyMathml),
            savePng: Boolean((assetActions as any).savePng ?? DEFAULT_FORMULA_SETTINGS.assetActions.savePng),
            saveSvg: Boolean((assetActions as any).saveSvg ?? DEFAULT_FORMULA_SETTINGS.assetActions.saveSvg),
        },
        assetFontSizePx: normalizeFormulaAssetFontSizePx((record as any).assetFontSizePx),
    };
}

export function migrateSortMode(oldMode: unknown): AppSettings['bookmarks']['sortMode'] {
    if (oldMode === 'alphabetical') return 'alpha-asc';
    if (oldMode === 'time') return 'time-desc';

    if (oldMode === 'time-desc' || oldMode === 'time-asc' || oldMode === 'alpha-asc' || oldMode === 'alpha-desc') {
        return oldMode;
    }

    return DEFAULT_SETTINGS.bookmarks.sortMode;
}

export function normalizeNavigationScale(value: unknown): number {
    const n = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
    return Number.isFinite(n) ? Math.round(Math.min(200, Math.max(50, n)) / 10) * 10 : 100;
}

export function normalizeChatGPTDirectoryMode(value: unknown): ChatGPTDirectoryMode {
    return CHATGPT_DIRECTORY_MODES.find(mode => mode === value) ?? DEFAULT_SETTINGS.chatgptDirectory.mode;
}

export function normalizeChatGPTDirectorySettings(value: unknown): AppSettings['chatgptDirectory'] {
    const record = isRecord(value) ? value : {};
    const promptLabelMode = (record as any).promptLabelMode === 'headTail'
        ? 'headTail'
        : DEFAULT_SETTINGS.chatgptDirectory.promptLabelMode;

    return {
        enabled: Boolean((record as any).enabled ?? DEFAULT_SETTINGS.chatgptDirectory.enabled),
        mode: normalizeChatGPTDirectoryMode(record.mode),
        promptLabelMode,
        hideOfficialNavigation: Boolean((record as any).hideOfficialNavigation ?? DEFAULT_SETTINGS.chatgptDirectory.hideOfficialNavigation),
        rightInsetPx: normalizeChatGPTDirectoryRightInsetPx((record as any).rightInsetPx),
        railScale: normalizeNavigationScale(record.railScale),
        outlineEnabled: record.outlineEnabled !== false,
        outlineScale: normalizeNavigationScale(record.outlineScale),
        outlinePosition: record.outlinePosition === 'reply' ? 'reply' : DEFAULT_SETTINGS.chatgptDirectory.outlinePosition,
        outlineCollapsed: record.outlineCollapsed === true,
        outlineLevels: record.outlineLevels === 'one' || record.outlineLevels === 'two'
            ? record.outlineLevels : DEFAULT_SETTINGS.chatgptDirectory.outlineLevels,
        outlineTrigger: record.outlineTrigger === 'click' ? 'click' : DEFAULT_SETTINGS.chatgptDirectory.outlineTrigger,
        previewFontSizePx: normalizeChatGPTDirectoryPreviewFontSizePx(record.previewFontSizePx ?? (typeof record.previewFontScale === 'number' ? 13 * record.previewFontScale / 100 : undefined)),
        previewMaxChars: normalizeChatGPTDirectoryPreviewMaxChars((record as any).previewMaxChars),
        previewAssistant: typeof record.previewAssistant === 'boolean' ? record.previewAssistant : DEFAULT_SETTINGS.chatgptDirectory.previewAssistant,
    };
}

export function normalizeChatGPTDirectoryPreviewFontSizePx(value: unknown): number {
    const numeric = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
    if (!Number.isFinite(numeric)) return DEFAULT_CHATGPT_DIRECTORY_PREVIEW_FONT_SIZE_PX;
    const clamped = Math.min(MAX_CHATGPT_DIRECTORY_PREVIEW_FONT_SIZE_PX, Math.max(MIN_CHATGPT_DIRECTORY_PREVIEW_FONT_SIZE_PX, numeric));
    return Math.round(clamped / CHATGPT_DIRECTORY_PREVIEW_FONT_SIZE_PX_STEP) * CHATGPT_DIRECTORY_PREVIEW_FONT_SIZE_PX_STEP;
}

export function normalizeChatGPTDirectoryPreviewMaxChars(value: unknown): number {
    const numeric = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
    if (!Number.isFinite(numeric)) return DEFAULT_CHATGPT_DIRECTORY_PREVIEW_MAX_CHARS;
    const clamped = Math.min(
        MAX_CHATGPT_DIRECTORY_PREVIEW_MAX_CHARS,
        Math.max(MIN_CHATGPT_DIRECTORY_PREVIEW_MAX_CHARS, numeric),
    );
    return Math.round(clamped / CHATGPT_DIRECTORY_PREVIEW_MAX_CHARS_STEP)
        * CHATGPT_DIRECTORY_PREVIEW_MAX_CHARS_STEP;
}

export function normalizeChatGPTDirectoryRightInsetPx(value: unknown): number {
    const numeric = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
    if (!Number.isFinite(numeric)) return DEFAULT_CHATGPT_DIRECTORY_RIGHT_INSET_PX;
    const clamped = Math.min(MAX_CHATGPT_DIRECTORY_RIGHT_INSET_PX, Math.max(MIN_CHATGPT_DIRECTORY_RIGHT_INSET_PX, numeric));
    return Math.round(clamped / CHATGPT_DIRECTORY_RIGHT_INSET_STEP_PX) * CHATGPT_DIRECTORY_RIGHT_INSET_STEP_PX;
}

export function normalizeChatGPTInputEnhancementSettings(
    value: unknown,
    legacyBehavior: unknown,
): ChatGPTInputEnhancementSettings {
    const record = isRecord(value) ? value : null;
    if (record) {
        const lists = isRecord(record.lists) ? record.lists : {};
        return {
            available: Boolean(record.available ?? DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS.available),
            enabled: Boolean(record.enabled ?? DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS.enabled),
            enterKeyNewline: Boolean(record.enterKeyNewline ?? DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS.enterKeyNewline),
            boldShortcut: Boolean(record.boldShortcut ?? DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS.boldShortcut),
            lists: {
                enabled: Boolean(lists.enabled ?? DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS.lists.enabled),
                ordered: Boolean(lists.ordered ?? DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS.lists.ordered),
                unordered: Boolean(lists.unordered ?? DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS.lists.unordered),
            },
            formulaSuggestions: Boolean(record.formulaSuggestions ?? DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS.formulaSuggestions),
            formulaPreview: Boolean(record.formulaPreview ?? DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS.formulaPreview),
        };
    }

    const legacy = isRecord(legacyBehavior) ? legacyBehavior : {};
    const markdownEnabled = Boolean(legacy.markdownComposerEnabled);
    const enterKeyNewline = Boolean(legacy.enterKeyNewline);
    return {
        available: true,
        enabled: markdownEnabled || enterKeyNewline,
        enterKeyNewline,
        boldShortcut: markdownEnabled,
        lists: {
            enabled: markdownEnabled,
            ordered: markdownEnabled,
            unordered: markdownEnabled,
        },
        formulaSuggestions: markdownEnabled,
        formulaPreview: markdownEnabled,
    };
}

export function normalizeChatGPTBehaviorSettings(value: unknown): AppSettings['chatgptBehavior'] {
    const record = isRecord(value) ? value : {};
    return {
        restorePositionAfterSend: Boolean((record as any).restorePositionAfterSend ?? DEFAULT_SETTINGS.chatgptBehavior.restorePositionAfterSend),
        atomicMarkdownCopyShortcut: normalizeChatGPTAtomicMarkdownCopyShortcut(
            (record as any).atomicMarkdownCopyShortcut,
            (record as any).atomicMarkdownCopy,
        ),
        inputEnhancement: normalizeChatGPTInputEnhancementSettings(record.inputEnhancement, record),
        showMessageStepper: Boolean((record as any).showMessageStepper ?? DEFAULT_SETTINGS.chatgptBehavior.showMessageStepper),
        showAnnotationPanelControl: Boolean(record.showAnnotationPanelControl ?? true),
        showPageBookmarkControl: Boolean((record as any).showPageBookmarkControl ?? DEFAULT_SETTINGS.chatgptBehavior.showPageBookmarkControl),
        showDetachedReaderControl: Boolean((record as any).showDetachedReaderControl ?? DEFAULT_SETTINGS.chatgptBehavior.showDetachedReaderControl),
        showPromptControl: Boolean((record as any).showPromptControl ?? DEFAULT_SETTINGS.chatgptBehavior.showPromptControl),
        showComposerInputEnhancementControl: Boolean(record.showComposerInputEnhancementControl ?? true),
        showComposerAnnotationControl: Boolean(record.showComposerAnnotationControl ?? true),
        showInputEnhancementControl: Boolean(record.showInputEnhancementControl ?? true),
        showRefreshNavigationControl: Boolean(record.showRefreshNavigationControl ?? true),
        pinnedPageControls: Array.isArray(record.pinnedPageControls)
            ? [...new Set(record.pinnedPageControls.filter((value): value is PageControlAction => PAGE_CONTROL_ACTIONS.includes(value as PageControlAction)))] : [],
        promptAutocomplete: Boolean((record as any).promptAutocomplete ?? DEFAULT_SETTINGS.chatgptBehavior.promptAutocomplete),
        enableArrowKeyMessageNavigation: Boolean((record as any).enableArrowKeyMessageNavigation ?? DEFAULT_SETTINGS.chatgptBehavior.enableArrowKeyMessageNavigation),
        pageWidthScale: normalizeChatGPTPageWidthScale((record as any).pageWidthScale),
        pageAnnotationsEnabled: Boolean((record as any).pageAnnotationsEnabled ?? DEFAULT_SETTINGS.chatgptBehavior.pageAnnotationsEnabled),
        showPageSelectionToolbar: Boolean((record as any).showPageSelectionToolbar ?? DEFAULT_SETTINGS.chatgptBehavior.showPageSelectionToolbar),
        navigationSeekStepPx: normalizeChatGPTNavigationSeekStepPx((record as any).navigationSeekStepPx),
    };
}

export function normalizeChatGPTAtomicMarkdownCopyShortcut(
    value: unknown,
    legacyValue?: unknown,
): AppSettings['chatgptBehavior']['atomicMarkdownCopyShortcut'] {
    if (value === 'none' || value === 'mod-c' || value === 'mod-shift-c') return value;
    if (legacyValue === true) return 'mod-c';
    if (legacyValue === false) return 'none';
    return DEFAULT_SETTINGS.chatgptBehavior.atomicMarkdownCopyShortcut;
}

export function normalizeChatGPTPageWidthScale(value: unknown): number {
    const numeric = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
    if (!Number.isFinite(numeric)) return DEFAULT_CHATGPT_PAGE_WIDTH_SCALE;
    const clamped = Math.min(MAX_CHATGPT_PAGE_WIDTH_SCALE, Math.max(MIN_CHATGPT_PAGE_WIDTH_SCALE, numeric));
    return Math.round(clamped / CHATGPT_PAGE_WIDTH_SCALE_STEP) * CHATGPT_PAGE_WIDTH_SCALE_STEP;
}

export function normalizeChatGPTNavigationSeekStepPx(value: unknown): number {
    const numeric = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
    if (!Number.isFinite(numeric)) return DEFAULT_CHATGPT_NAVIGATION_SEEK_STEP_PX;
    const clamped = Math.min(MAX_CHATGPT_NAVIGATION_SEEK_STEP_PX, Math.max(MIN_CHATGPT_NAVIGATION_SEEK_STEP_PX, numeric));
    const stepped = Math.round((clamped - MIN_CHATGPT_NAVIGATION_SEEK_STEP_PX) / CHATGPT_NAVIGATION_SEEK_STEP_PX_STEP)
        * CHATGPT_NAVIGATION_SEEK_STEP_PX_STEP
        + MIN_CHATGPT_NAVIGATION_SEEK_STEP_PX;
    return Math.min(MAX_CHATGPT_NAVIGATION_SEEK_STEP_PX, Math.max(MIN_CHATGPT_NAVIGATION_SEEK_STEP_PX, stepped));
}

export function normalizeReaderContentMaxWidthPx(value: unknown): number {
    const numeric = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
    if (!Number.isFinite(numeric)) return DEFAULT_READER_CONTENT_MAX_WIDTH_PX;
    const clamped = Math.min(MAX_READER_CONTENT_MAX_WIDTH_PX, Math.max(MIN_READER_CONTENT_MAX_WIDTH_PX, numeric));
    return Math.round(clamped / READER_CONTENT_MAX_WIDTH_STEP_PX) * READER_CONTENT_MAX_WIDTH_STEP_PX;
}

export function normalizeReaderOpenMode(value: unknown): AppSettings['reader']['defaultOpenMode'] {
    return value === 'panel' || value === 'fullscreen' ? value : DEFAULT_READER_OPEN_MODE;
}

function normalizeRatio(value: unknown, min: number, max: number, fallback: number): number {
    const numeric = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
    if (!Number.isFinite(numeric)) return fallback;
    return Math.min(max, Math.max(min, numeric));
}

export function normalizeReaderPanelSizeRatio(value: unknown): AppSettings['reader']['panelSizeRatio'] {
    const record = isRecord(value) ? value : {};
    return {
        widthRatio: normalizeRatio((record as any).widthRatio, MIN_READER_PANEL_WIDTH_RATIO, MAX_READER_PANEL_WIDTH_RATIO, DEFAULT_READER_PANEL_SIZE_RATIO.widthRatio),
        heightRatio: normalizeRatio((record as any).heightRatio, MIN_READER_PANEL_HEIGHT_RATIO, MAX_READER_PANEL_HEIGHT_RATIO, DEFAULT_READER_PANEL_SIZE_RATIO.heightRatio),
    };
}

export function normalizeReaderBodyFontSizePx(value: unknown): number {
    const numeric = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
    if (!Number.isFinite(numeric)) return DEFAULT_READER_BODY_FONT_SIZE_PX;
    const clamped = Math.min(MAX_READER_BODY_FONT_SIZE_PX, Math.max(MIN_READER_BODY_FONT_SIZE_PX, numeric));
    return Math.round(clamped / READER_BODY_FONT_SIZE_STEP_PX) * READER_BODY_FONT_SIZE_STEP_PX;
}

export function normalizeGlobalFontSizePx(value: unknown): number {
    const numeric = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
    if (!Number.isFinite(numeric)) return DEFAULT_GLOBAL_FONT_SIZE_PX;
    const clamped = Math.min(MAX_GLOBAL_FONT_SIZE_PX, Math.max(MIN_GLOBAL_FONT_SIZE_PX, numeric));
    return Math.round(clamped / GLOBAL_FONT_SIZE_STEP_PX) * GLOBAL_FONT_SIZE_STEP_PX;
}

export function normalizeThemeAccentColor(value: unknown): ThemeAccentColor | null {
    return normalizeAccentHex(value);
}

export function normalizeAppearanceSettings(value: unknown): AppSettings['appearance'] {
    const record = isRecord(value) ? value : {};
    return {
        themeMode: record.themeMode === 'light' || record.themeMode === 'dark' ? record.themeMode : 'auto',
        fontSizePx: normalizeGlobalFontSizePx((record as any).fontSizePx),
        accentColor: normalizeThemeAccentColor((record as any).accentColor),
    };
}

export function loadAndNormalize(stored: unknown): AppSettings {
    if (!stored) return { ...DEFAULT_SETTINGS };
    if (!isRecord(stored)) return { ...DEFAULT_SETTINGS };

    const version = (stored as any).version;
    if (version === 6 || version === 5 || version === 4 || version === 3) return mergeWithDefaults(stored as AppSettings);
    if (version === 2) return migrateFromV2(stored);
    if (version === 1) return migrateFromV1(stored);

    return { ...DEFAULT_SETTINGS };
}

/**
 * Merge stored settings with defaults (keeps v6 and tolerates older fields).
 */
export function mergeWithDefaults(stored: AppSettings): AppSettings {
    return {
        version: DEFAULT_SETTINGS.version,
        shortcuts: normalizeShortcutSettings(stored.shortcuts, stored.chatgptBehavior),
        platforms: normalizePlatformSettings((stored as any).platforms),
        behavior: normalizeBehaviorSettings(stored.behavior),
        reader: {
            selectionToolbar: normalizeSelectionToolbarActions(stored.reader?.selectionToolbar),
            renderCodeInReader: Boolean((stored.reader as any)?.renderCodeInReader ?? DEFAULT_SETTINGS.reader.renderCodeInReader),
            showOutlineInReader: Boolean((stored.reader as any)?.showOutlineInReader ?? DEFAULT_SETTINGS.reader.showOutlineInReader),
            showImagesInReader: Boolean((stored.reader as any)?.showImagesInReader ?? DEFAULT_SETTINGS.reader.showImagesInReader),
            readingStyle: normalizeReaderReadingStyle((stored.reader as any)?.readingStyle),
            persistAnnotations: true,
            defaultOpenMode: normalizeReaderOpenMode((stored.reader as any)?.defaultOpenMode),
            panelSizeRatio: normalizeReaderPanelSizeRatio((stored.reader as any)?.panelSizeRatio),
            bodyFontSizePx: normalizeReaderBodyFontSizePx((stored.reader as any)?.bodyFontSizePx),
            detachedNoticeConfirmed: Boolean((stored.reader as any)?.detachedNoticeConfirmed ?? DEFAULT_SETTINGS.reader.detachedNoticeConfirmed),
            contentMaxWidthPx: normalizeReaderContentMaxWidthPx((stored.reader as any)?.contentMaxWidthPx),
            commentExport: normalizeReaderCommentExportSettings((stored.reader as any)?.commentExport),
        },
        content: normalizeContentCleanupSettings((stored as any).content),
        formula: normalizeFormulaSettings((stored as any).formula, stored.behavior),
        export: normalizeExportSettings((stored as any).export),
        chatgptDirectory: normalizeChatGPTDirectorySettings((stored as any).chatgptDirectory),
        chatgptBehavior: normalizeChatGPTBehaviorSettings((stored as any).chatgptBehavior),
        appearance: normalizeAppearanceSettings((stored as any).appearance),
        bookmarks: {
            ...DEFAULT_SETTINGS.bookmarks,
            ...stored.bookmarks,
            sortMode: migrateSortMode((stored.bookmarks as any)?.sortMode),
        },
        language: stored.language || 'auto',
    };
}

/**
 * Migrate v1 -> v6
 *
 * Legacy v1 layout:
 * - behavior.enableClickToCopy
 * - storage.saveContextOnly / storage._contextOnlyConfirmed
 * - behavior.renderCodeInReader
 */
export function migrateFromV1(v1: unknown): AppSettings {
    const rec = isRecord(v1) ? v1 : {};
    const platforms = isRecord(rec.platforms) ? rec.platforms : {};
    const behavior = isRecord(rec.behavior) ? rec.behavior : {};
    const storage = isRecord((rec as any).storage) ? (rec as any).storage : {};

    return {
        version: DEFAULT_SETTINGS.version,
        shortcuts: normalizeShortcutSettings(undefined),
        platforms: normalizePlatformSettings(platforms),
        behavior: normalizeBehaviorSettings({
            enableClickToCopy: Boolean((behavior as any).enableClickToCopy ?? true),
            saveContextOnly: Boolean((storage as any).saveContextOnly ?? false),
            _contextOnlyConfirmed: Boolean((storage as any)._contextOnlyConfirmed ?? false),
        }),
        reader: {
            ...DEFAULT_SETTINGS.reader,
            renderCodeInReader: Boolean((behavior as any).renderCodeInReader ?? true),
            showOutlineInReader: Boolean((behavior as any).showOutlineInReader ?? DEFAULT_SETTINGS.reader.showOutlineInReader),
            showImagesInReader: Boolean((behavior as any).showImagesInReader ?? DEFAULT_SETTINGS.reader.showImagesInReader),
            readingStyle: normalizeReaderReadingStyle((behavior as any).readingStyle),
            persistAnnotations: true,
            defaultOpenMode: normalizeReaderOpenMode((behavior as any).defaultOpenMode),
            panelSizeRatio: normalizeReaderPanelSizeRatio((behavior as any).panelSizeRatio),
            bodyFontSizePx: normalizeReaderBodyFontSizePx((behavior as any).bodyFontSizePx),
            detachedNoticeConfirmed: Boolean((behavior as any).detachedNoticeConfirmed ?? DEFAULT_SETTINGS.reader.detachedNoticeConfirmed),
            contentMaxWidthPx: normalizeReaderContentMaxWidthPx((behavior as any).contentMaxWidthPx),
            commentExport: normalizeReaderCommentExportSettings(undefined),
        },
        content: normalizeContentCleanupSettings(undefined),
        formula: normalizeFormulaSettings(undefined, behavior),
        export: normalizeExportSettings(undefined),
        chatgptDirectory: normalizeChatGPTDirectorySettings(undefined),
        chatgptBehavior: normalizeChatGPTBehaviorSettings(undefined),
        appearance: normalizeAppearanceSettings(undefined),
        bookmarks: {
            ...DEFAULT_SETTINGS.bookmarks,
        },
        language: 'auto',
    };
}

/**
 * Migrate v2 -> v6
 *
 * Legacy v2 layout:
 * - chatgpt folding settings under performance.chatgptFoldingMode / chatgptDefaultExpandedCount
 */
export function migrateFromV2(v2: unknown): AppSettings {
    const rec = isRecord(v2) ? v2 : {};
    const platforms = isRecord(rec.platforms) ? rec.platforms : {};
    const behavior = isRecord(rec.behavior) ? rec.behavior : {};
    const reader = isRecord(rec.reader) ? rec.reader : {};
    const bookmarks = isRecord(rec.bookmarks) ? rec.bookmarks : {};

    return {
        version: DEFAULT_SETTINGS.version,
        shortcuts: normalizeShortcutSettings((rec as any).shortcuts, rec.chatgptBehavior),
        platforms: normalizePlatformSettings(platforms),
        behavior: normalizeBehaviorSettings(behavior),
        reader: {
            selectionToolbar: normalizeSelectionToolbarActions((reader as any).selectionToolbar),
            renderCodeInReader: Boolean((reader as any).renderCodeInReader ?? DEFAULT_SETTINGS.reader.renderCodeInReader),
            showOutlineInReader: Boolean((reader as any).showOutlineInReader ?? DEFAULT_SETTINGS.reader.showOutlineInReader),
            showImagesInReader: Boolean((reader as any).showImagesInReader ?? DEFAULT_SETTINGS.reader.showImagesInReader),
            readingStyle: normalizeReaderReadingStyle((reader as any).readingStyle),
            persistAnnotations: true,
            defaultOpenMode: normalizeReaderOpenMode((reader as any).defaultOpenMode),
            panelSizeRatio: normalizeReaderPanelSizeRatio((reader as any).panelSizeRatio),
            bodyFontSizePx: normalizeReaderBodyFontSizePx((reader as any).bodyFontSizePx),
            detachedNoticeConfirmed: Boolean((reader as any).detachedNoticeConfirmed ?? DEFAULT_SETTINGS.reader.detachedNoticeConfirmed),
            contentMaxWidthPx: normalizeReaderContentMaxWidthPx((reader as any).contentMaxWidthPx),
            commentExport: normalizeReaderCommentExportSettings((reader as any).commentExport),
        } as any,
        content: normalizeContentCleanupSettings((rec as any).content),
        formula: normalizeFormulaSettings((rec as any).formula, behavior),
        export: normalizeExportSettings((rec as any).export),
        chatgptDirectory: normalizeChatGPTDirectorySettings((rec as any).chatgptDirectory),
        chatgptBehavior: normalizeChatGPTBehaviorSettings((rec as any).chatgptBehavior),
        appearance: normalizeAppearanceSettings((rec as any).appearance),
        bookmarks: {
            ...DEFAULT_SETTINGS.bookmarks,
            ...bookmarks,
            sortMode: migrateSortMode((bookmarks as any).sortMode),
        } as any,
        language: (rec as any).language || 'auto',
    };
}
