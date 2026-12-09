import { applyInputEnhancementPatch } from '../../core/settings/inputEnhancement';
import { normalizeReaderReadingStyle } from '../../core/settings/readerStyle';
import { DEFAULT_SETTINGS, isSettingsCategory, type AppSettings, type SettingsCategory } from '../../core/settings/types';
import { normalizeExportSettings } from '../../core/settings/export';
import { normalizeContentCleanupSettings } from '../../core/settings/content';
import { normalizeSelectionToolbarActions } from '../../core/settings/selectionToolbar';
import {
    migrateSortMode,
    loadAndNormalize,
    normalizeAppearanceSettings,
    normalizeBehaviorSettings,
    normalizeChatGPTBehaviorSettings,
    normalizeChatGPTDirectorySettings,
    normalizeFormulaSettings,
    normalizePlatformSettings,
    normalizeReaderBodyFontSizePx,
    normalizeReaderContentMaxWidthPx,
    normalizeReaderOpenMode,
    normalizeReaderPanelSizeRatio,
} from '../../core/settings/migrations';
import { normalizeReaderCommentExportSettings } from '../../core/settings/readerCommentExport';
import { applyLegacyShortcutPreferences, getEffectiveBinding, isShortcutSettings, normalizeShortcutSettings } from '../../core/shortcuts';

export { loadAndNormalize } from '../../core/settings/migrations';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

type PlanResult = { next: AppSettings };

function withLegacyShortcutFields(settings: AppSettings): AppSettings {
    const copy = getEffectiveBinding(settings.shortcuts, 'selection.copyMarkdown');
    const legacyCopy = copy?.code === 'KeyC' && copy.primary && !copy.alt && !copy.control
        ? copy.shift ? 'mod-shift-c' : 'mod-c'
        : 'none';
    return { ...settings, chatgptBehavior: { ...settings.chatgptBehavior,
        atomicMarkdownCopyShortcut: legacyCopy,
        enableArrowKeyMessageNavigation: Boolean(getEffectiveBinding(settings.shortcuts, 'navigation.previous') && getEffectiveBinding(settings.shortcuts, 'navigation.next')),
    } };
}

function normalizeLanguage(value: unknown): AppSettings['language'] {
    return value === 'auto' || value === 'en' || value === 'zh_CN' ? value : DEFAULT_SETTINGS.language;
}

function mergeObject<T extends Record<string, any>>(base: T, patch: unknown): T {
    if (!isRecord(patch)) return base;
    return { ...base, ...patch } as T;
}

export function planSetCategory(current: AppSettings, category: SettingsCategory, value: unknown): PlanResult {
    const cur = loadAndNormalize(current);

    if (!isSettingsCategory(category)) {
        throw new Error(`Invalid category: ${String(category)}`);
    }

    switch (category) {
        case 'shortcuts': {
            const patch = isRecord(value) ? value : {};
            // Overrides are a complete map when present, so deleting a key can
            // restore its default instead of resurrecting a previous override.
            const shortcuts = { ...cur.shortcuts, ...patch };
            if (!isShortcutSettings(shortcuts)) throw new Error('SHORTCUT_INVALID');
            return { next: withLegacyShortcutFields({ ...cur, shortcuts: normalizeShortcutSettings(shortcuts) }) };
        }
        case 'platforms': {
            const next: AppSettings = {
                ...cur,
                platforms: normalizePlatformSettings(mergeObject({ ...cur.platforms }, value)),
            };
            return { next };
        }
        case 'behavior': {
            const patch = isRecord(value) ? value : {};
            const next: AppSettings = {
                ...cur,
                behavior: normalizeBehaviorSettings({ ...cur.behavior, ...patch,
                    messageControls: mergeObject(cur.behavior.messageControls, patch.messageControls),
                }),
            };
            return { next };
        }
        case 'reader': {
            const patch = isRecord(value) ? value : {};
            const next: AppSettings = {
                ...cur,
                reader: {
                    selectionToolbar: normalizeSelectionToolbarActions(mergeObject(cur.reader.selectionToolbar, patch.selectionToolbar)),
                    renderCodeInReader: Boolean(
                        patch.renderCodeInReader
                        ?? cur.reader.renderCodeInReader
                        ?? DEFAULT_SETTINGS.reader.renderCodeInReader
                    ),
                    readingStyle: normalizeReaderReadingStyle(patch.readingStyle ?? cur.reader.readingStyle),
                    showImagesInReader: Boolean(patch.showImagesInReader ?? cur.reader.showImagesInReader ?? DEFAULT_SETTINGS.reader.showImagesInReader),
                    showOutlineInReader: Boolean(
                        patch.showOutlineInReader
                        ?? cur.reader.showOutlineInReader
                        ?? DEFAULT_SETTINGS.reader.showOutlineInReader
                    ),
                    persistAnnotations: true,
                    defaultOpenMode: normalizeReaderOpenMode(
                        patch.defaultOpenMode
                        ?? cur.reader.defaultOpenMode
                        ?? DEFAULT_SETTINGS.reader.defaultOpenMode
                    ),
                    panelSizeRatio: normalizeReaderPanelSizeRatio(
                        patch.panelSizeRatio
                        ?? cur.reader.panelSizeRatio
                        ?? DEFAULT_SETTINGS.reader.panelSizeRatio
                    ),
                    bodyFontSizePx: normalizeReaderBodyFontSizePx(
                        patch.bodyFontSizePx
                        ?? cur.reader.bodyFontSizePx
                        ?? DEFAULT_SETTINGS.reader.bodyFontSizePx
                    ),
                    detachedNoticeConfirmed: Boolean(
                        patch.detachedNoticeConfirmed
                        ?? cur.reader.detachedNoticeConfirmed
                        ?? DEFAULT_SETTINGS.reader.detachedNoticeConfirmed
                    ),
                    contentMaxWidthPx: normalizeReaderContentMaxWidthPx(
                        patch.contentMaxWidthPx
                        ?? cur.reader.contentMaxWidthPx
                        ?? DEFAULT_SETTINGS.reader.contentMaxWidthPx
                    ),
                    commentExport: normalizeReaderCommentExportSettings({
                        ...cur.reader.commentExport,
                        ...(isRecord(patch.commentExport) ? patch.commentExport : {}),
                    }),
                },
            };
            return { next };
        }
        case 'content': {
            return { next: { ...cur, content: normalizeContentCleanupSettings(mergeObject(cur.content, value)) } };
        }
        case 'formula': {
            const next: AppSettings = {
                ...cur,
                formula: normalizeFormulaSettings({
                    ...cur.formula,
                    ...(isRecord(value) ? value : {}),
                    composerAssetActions: { ...cur.formula.composerAssetActions, ...(isRecord((value as any)?.composerAssetActions) ? (value as any).composerAssetActions : {}) },
                    assetActions: {
                        ...cur.formula.assetActions,
                        ...(isRecord((value as any)?.assetActions) ? (value as any).assetActions : {}),
                    },
                }, cur.behavior),
            };
            return { next };
        }
        case 'export': {
            const next: AppSettings = {
                ...cur,
                export: normalizeExportSettings({
                    ...cur.export,
                    ...(isRecord(value) ? value : {}),
                }),
            };
            return { next };
        }
        case 'chatgptDirectory': {
            const next: AppSettings = {
                ...cur,
                chatgptDirectory: normalizeChatGPTDirectorySettings({
                    ...cur.chatgptDirectory,
                    ...(isRecord(value) ? value : {}),
                }),
            };
            return { next };
        }
        case 'chatgptBehavior': {
            const patch = isRecord(value) ? value : {};
            const inputPatch = isRecord(patch.inputEnhancement) ? patch.inputEnhancement : {};
            const next: AppSettings = {
                ...cur,
                shortcuts: applyLegacyShortcutPreferences(cur.shortcuts, patch, cur.chatgptBehavior),
                chatgptBehavior: normalizeChatGPTBehaviorSettings({
                    ...cur.chatgptBehavior,
                    ...patch,
                    inputEnhancement: applyInputEnhancementPatch(cur.chatgptBehavior.inputEnhancement, inputPatch),
                }),
            };
            return { next };
        }
        case 'appearance': {
            const next: AppSettings = {
                ...cur,
                appearance: normalizeAppearanceSettings({
                    ...cur.appearance,
                    ...(isRecord(value) ? value : {}),
                }),
            };
            return { next };
        }
        case 'bookmarks': {
            const merged = mergeObject({ ...DEFAULT_SETTINGS.bookmarks, ...cur.bookmarks }, value);
            const next: AppSettings = {
                ...cur,
                bookmarks: { ...merged, sortMode: migrateSortMode(merged.sortMode) },
            };
            return { next };
        }
        case 'language': {
            const next: AppSettings = { ...cur, language: normalizeLanguage(value) };
            return { next };
        }
        default:
            return { next: cur };
    }
}

export function planReset(): PlanResult {
    return { next: structuredClone(DEFAULT_SETTINGS) };
}

export function planGetCategory(settings: AppSettings, category: unknown): { category: SettingsCategory; value: unknown } {
    const normalized = loadAndNormalize(settings);
    if (!isSettingsCategory(category)) {
        throw new Error(`Invalid category: ${String(category)}`);
    }
    return { category, value: normalized[category] };
}

export function planGetAll(settings: AppSettings): { settings: AppSettings } {
    return { settings: loadAndNormalize(settings) };
}
