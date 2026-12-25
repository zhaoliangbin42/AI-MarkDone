import { describe, expect, it } from 'vitest';
import {
    MAX_PNG_EXPORT_PIXEL_RATIO,
    MAX_PNG_EXPORT_WIDTH,
    MIN_PNG_EXPORT_PIXEL_RATIO,
    MIN_PNG_EXPORT_WIDTH,
    resolvePngExportPixelRatio,
    resolvePngExportWidth,
} from '@/core/settings/export';
import { DEFAULT_SETTINGS } from '@/core/settings/types';
import { loadAndNormalize, planGetCategory, planReset, planSetCategory } from '@/services/settings/settingsService';
import type { CommentTemplateSegment } from '@/services/reader/commentExport';
import { getConfiguredBinding, getDefaultShortcutBindings, getEffectiveBinding, withShortcutBinding } from '@/core/shortcuts';

describe('settingsService', () => {
    it('merges field-level input enhancement writes without resetting other preferences', () => {
        const initial = planSetCategory(DEFAULT_SETTINGS, 'chatgptBehavior', {
            inputEnhancement: {
                ...DEFAULT_SETTINGS.chatgptBehavior.inputEnhancement,
                enterKeyNewline: true,
                formulaPreview: false,
                lists: { enabled: true, ordered: false, unordered: true },
            },
        }).next;
        const next = planSetCategory(initial, 'chatgptBehavior', {
            inputEnhancement: { lists: { unordered: false } },
        }).next;
        expect(next.chatgptBehavior.inputEnhancement).toEqual({
            ...initial.chatgptBehavior.inputEnhancement,
            lists: { enabled: true, ordered: false, unordered: false },
        });
    });

    it('persists shortcut overrides and resets to preset and empty defaults using a complete override map', () => {
        const custom = { code: 'KeyM', primary: true, shift: true, alt: false };
        const changed = planSetCategory(DEFAULT_SETTINGS, 'shortcuts', withShortcutBinding(DEFAULT_SETTINGS.shortcuts, 'selection.annotate', custom)).next;
        expect(getEffectiveBinding(changed.shortcuts, 'selection.annotate')).toEqual(custom);
        const reset = planSetCategory(changed, 'shortcuts', { overrides: {} }).next;
        expect(getConfiguredBinding(reset.shortcuts, 'selection.annotate')).toEqual(getDefaultShortcutBindings()['selection.annotate']);
        expect(getConfiguredBinding(reset.shortcuts, 'prompts.openLibrary')).toBeNull();
        expect(reset.shortcuts.overrides).toEqual({});
        expect(reset.shortcuts.enabled).toBe(true);
    });
    it('preserves unrelated shortcuts when old copy and navigation controls are written', () => {
        const custom = { code: 'KeyM', primary: true, shift: true, alt: false };
        const current = planSetCategory(DEFAULT_SETTINGS, 'shortcuts', withShortcutBinding(DEFAULT_SETTINGS.shortcuts, 'selection.annotate', custom)).next;
        const legacy = planSetCategory(current, 'chatgptBehavior', { atomicMarkdownCopyShortcut: 'mod-c', enableArrowKeyMessageNavigation: false }).next;
        expect(getEffectiveBinding(legacy.shortcuts, 'selection.copyMarkdown')).toEqual({ code: 'KeyC', primary: true, shift: false, alt: false });
        expect(getEffectiveBinding(legacy.shortcuts, 'navigation.previous')).toBeNull();
        expect(getEffectiveBinding(legacy.shortcuts, 'selection.annotate')).toEqual(custom);
        expect(getEffectiveBinding(planSetCategory(legacy, 'chatgptBehavior', { enableArrowKeyMessageNavigation: true }).next.shortcuts, 'navigation.previous')?.code).toBe('ArrowLeft');
    });
    it('rejects conflicting and unbounded shortcut category writes without changing the current configuration', () => {
        const current = structuredClone(DEFAULT_SETTINGS);
        const binding = getDefaultShortcutBindings()['selection.annotate'];
        expect(() => planSetCategory(current, 'shortcuts', { overrides: { 'selection.highlight': binding } })).toThrow('SHORTCUT_INVALID');
        expect(() => planSetCategory(current, 'shortcuts', { overrides: { 'unknown.command': binding } })).toThrow('SHORTCUT_INVALID');
        expect(current).toEqual(DEFAULT_SETTINGS);
    });
    it('synchronizes dormant legacy copy flags and returns isolated reset snapshots', () => {
        const off = planSetCategory(DEFAULT_SETTINGS, 'shortcuts', { enabled: false }).next;
        expect(off.chatgptBehavior.atomicMarkdownCopyShortcut).toBe('none');
        expect(off.chatgptBehavior.enableArrowKeyMessageNavigation).toBe(false);
        const on = planSetCategory(off, 'shortcuts', { enabled: true }).next;
        expect(on.chatgptBehavior.atomicMarkdownCopyShortcut).toBe('mod-shift-c');
        const reset = planReset().next;
        reset.shortcuts.disabled.push('selection.annotate');
        expect(DEFAULT_SETTINGS.shortcuts.disabled).toEqual([]);
    });
    it('keeps copy and custom navigation bindings when a full behavior snapshot is saved while shortcuts are off', () => {
        const initial = loadAndNormalize({ version: 5, chatgptBehavior: { atomicMarkdownCopyShortcut: 'mod-c' } });
        let configured = withShortcutBinding(initial.shortcuts, 'navigation.previous', { code: 'KeyM', primary: true, shift: true, alt: false });
        configured = withShortcutBinding(configured, 'navigation.next', { code: 'KeyU', primary: true, shift: true, alt: false });
        const current = planSetCategory(initial, 'shortcuts', configured).next;
        const off = planSetCategory(current, 'shortcuts', { enabled: false }).next;
        const edited = planSetCategory(off, 'chatgptBehavior', { ...off.chatgptBehavior, promptAutocomplete: false }).next;
        expect(edited.shortcuts).toEqual(off.shortcuts);
        const on = planSetCategory(edited, 'shortcuts', { enabled: true }).next;
        expect(getEffectiveBinding(on.shortcuts, 'selection.copyMarkdown')).toEqual({ code: 'KeyC', primary: true, shift: false, alt: false });
        expect(getEffectiveBinding(on.shortcuts, 'navigation.previous')?.code).toBe('KeyM');
        expect(getEffectiveBinding(on.shortcuts, 'navigation.next')?.code).toBe('KeyU');
        expect(on.chatgptBehavior.promptAutocomplete).toBe(false);
    });
    it('adds shared content defaults and preserves sibling choices on writes', () => {
        const old = loadAndNormalize({ version: 5, reader: { renderCodeInReader: false } });
        expect(old.content).toEqual({ preserveLinks: false, includeCodeBlocks: true });
        const links = planSetCategory(old, 'content', { preserveLinks: true }).next;
        const noCode = planSetCategory(links, 'content', { includeCodeBlocks: false }).next;
        expect(noCode.content).toEqual({ preserveLinks: true, includeCodeBlocks: false });
        expect(noCode.reader.renderCodeInReader).toBe(false);
    });
    it('preserves shared selection siblings and accepts only known unique pin actions', () => {
        const old = loadAndNormalize({ version: 5, reader: { persistAnnotations: true } });
        expect(old.reader.selectionToolbar).toEqual({ copy: true, annotation: true, highlight: true });
        const first = planSetCategory(old, 'reader', { selectionToolbar: { copy: false } }).next;
        const next = planSetCategory(first, 'reader', { selectionToolbar: { highlight: false } }).next;
        expect(next.reader.selectionToolbar).toEqual({ copy: false, annotation: true, highlight: false });
        expect(next.reader.persistAnnotations).toBe(true);
        expect(planSetCategory(next, 'chatgptBehavior', { pinnedPageControls: ['open-prompts', 'unknown', 'open-prompts'] }).next.chatgptBehavior.pinnedPageControls).toEqual(['open-prompts']);
    });
    it('uses v4 defaults with PNG formula asset actions enabled', () => {
        const next = loadAndNormalize(null);

        expect(next.version).toBe(6);
        expect(next.formula.clickCopyFormulaFormat).toBe('markdown-dollar');
        expect(next.formula.markdownCopyFormulaFormat).toBe('markdown-dollar');
        expect(next.formula.assetFontSizePx).toBe(36);
        expect(next.formula.assetActions).toEqual({
            copyPng: true,
            copySvg: false,
            copyMathml: false,
            savePng: true,
            saveSvg: false,
        });
    });

    it('rejects legacy performance category writes', () => {
        expect(() => planSetCategory(DEFAULT_SETTINGS, 'performance' as any, { chatgptFoldingMode: 'all' })).toThrow(
            'Invalid category: performance',
        );
    });

    it('rejects legacy performance category reads', () => {
        expect(() => planGetCategory(DEFAULT_SETTINGS as any, 'performance')).toThrow('Invalid category: performance');
    });

    it('persists ChatGPT full runtime and formula-only platform toggles separately', () => {
        const next = planSetCategory(DEFAULT_SETTINGS, 'platforms', {
            chatgpt: false,
            gemini: false,
            claude: true,
            deepseek: false,
        }).next;

        expect(next.platforms).toEqual({
            chatgpt: false,
            gemini: false,
            claude: true,
            deepseek: false,
        });
    });

    it('merges reader comment export settings while preserving renderCodeInReader', () => {
        const template: CommentTemplateSegment[] = [
            { type: 'text', value: 'Prefix\n' },
            { type: 'token', key: 'selected_source' },
            { type: 'text', value: '\nComment\n' },
            { type: 'token', key: 'user_comment' },
        ];
        const next = planSetCategory(DEFAULT_SETTINGS, 'reader', {
            commentExport: {
                prompts: [
                    { id: 'prompt-1', title: 'Prompt A', content: 'Please review the following comments:' },
                    { id: 'prompt-2', title: 'Research review', content: 'Summarize these findings:' },
                ],
                template,
            },
        }).next;

        expect(next.reader.renderCodeInReader).toBe(DEFAULT_SETTINGS.reader.renderCodeInReader);
        expect(next.reader.commentExport.prompts).toHaveLength(2);
        expect(next.reader.commentExport.prompts[0]?.id).toBe('prompt-1');
        expect(next.reader.commentExport.template).toEqual(template);
        expect(next.reader.commentExport.promptPosition).toBe('top');
        expect(next.reader.commentExport.sortMode).toBe('created');
    });

    it('merges independent Reader panel dimensions from different windows', () => {
        const first = planSetCategory(DEFAULT_SETTINGS, 'reader', { panelSizeRatio: { widthRatio: 0.8 } }).next;
        const saved = planSetCategory(first, 'reader', { panelSizeRatio: { heightRatio: 0.7 } }).next;
        expect(saved.reader.panelSizeRatio).toEqual({ widthRatio: 0.8, heightRatio: 0.7 });
    });

    it('merges reader content width settings while preserving other reader settings', () => {
        const next = planSetCategory(DEFAULT_SETTINGS, 'reader', {
            contentMaxWidthPx: 1647,
        }).next;

        expect(next.reader.renderCodeInReader).toBe(DEFAULT_SETTINGS.reader.renderCodeInReader);
        expect(next.reader.showOutlineInReader).toBe(DEFAULT_SETTINGS.reader.showOutlineInReader);
        expect(next.reader.commentExport).toEqual(DEFAULT_SETTINGS.reader.commentExport);
        expect(next.reader.contentMaxWidthPx).toBe(1600);
    });

    it('normalizes reader display settings while preserving other reader settings', () => {
        const next = planSetCategory(DEFAULT_SETTINGS, 'reader', {
            defaultOpenMode: 'panel',
            panelSizeRatio: { widthRatio: 2, heightRatio: 0.1 },
            bodyFontSizePx: 99,
            detachedNoticeConfirmed: true,
        }).next;

        expect(next.reader.defaultOpenMode).toBe('panel');
        expect(next.reader.panelSizeRatio).toEqual({ widthRatio: 0.96, heightRatio: 0.46 });
        expect(next.reader.bodyFontSizePx).toBe(22);
        expect(next.reader.detachedNoticeConfirmed).toBe(true);
        expect(next.reader.renderCodeInReader).toBe(DEFAULT_SETTINGS.reader.renderCodeInReader);
        expect(next.reader.commentExport).toEqual(DEFAULT_SETTINGS.reader.commentExport);
    });

    it('normalizes reader outline visibility settings', () => {
        const off = planSetCategory(DEFAULT_SETTINGS, 'reader', { showOutlineInReader: false }).next;
        const inherited = planSetCategory(off, 'reader', { contentMaxWidthPx: 980 }).next;
        const restored = loadAndNormalize({
            ...DEFAULT_SETTINGS,
            reader: { renderCodeInReader: false },
        } as any);

        expect(off.reader.showOutlineInReader).toBe(false);
        expect(inherited.reader.showOutlineInReader).toBe(false);
        expect(restored.reader.showOutlineInReader).toBe(true);
    });

    it('normalizes global appearance font size settings', () => {
        const high = planSetCategory(DEFAULT_SETTINGS, 'appearance', { fontSizePx: 99 }).next;
        const low = planSetCategory(DEFAULT_SETTINGS, 'appearance', { fontSizePx: 4 }).next;
        const invalid = planSetCategory(DEFAULT_SETTINGS, 'appearance', { fontSizePx: 'bad' }).next;

        expect(high.appearance.fontSizePx).toBe(20);
        expect(low.appearance.fontSizePx).toBe(12);
        expect(invalid.appearance.fontSizePx).toBe(DEFAULT_SETTINGS.appearance.fontSizePx);
    });

    it('normalizes appearance accent color to valid six-digit preset or custom HEX values', () => {
        const emerald = planSetCategory(DEFAULT_SETTINGS, 'appearance', { accentColor: '#059669' }).next;
        const shorthand = planSetCategory(DEFAULT_SETTINGS, 'appearance', { accentColor: '#0a7' }).next;
        const custom = planSetCategory(DEFAULT_SETTINGS, 'appearance', { accentColor: '#123456' }).next;
        const invalid = planSetCategory(DEFAULT_SETTINGS, 'appearance', { accentColor: '#12zz56' }).next;
        const reset = planSetCategory(emerald, 'appearance', { accentColor: null }).next;

        expect(emerald.appearance.accentColor).toBe('#059669');
        expect(shorthand.appearance.accentColor).toBeNull();
        expect(custom.appearance.accentColor).toBe('#123456');
        expect(invalid.appearance.accentColor).toBeNull();
        expect(reset.appearance.accentColor).toBeNull();
    });

    it('drops retired ChatGPT-specific settings when normalizing stored settings', () => {
        const next = loadAndNormalize({
            ...DEFAULT_SETTINGS,
            chatgpt: {
                showConversationDirectory: false,
                showFoldDock: false,
                foldingMode: 'all',
                defaultExpandedCount: 8,
                enableVirtualization: false,
            },
        } as any);

        expect(next).not.toHaveProperty('chatgpt');
    });

    it('rejects retired ChatGPT settings category writes', () => {
        expect(() => planSetCategory(DEFAULT_SETTINGS, 'chatgpt' as any, { showConversationDirectory: false })).toThrow(
            'Invalid category: chatgpt',
        );
    });

    it('preserves scoped ChatGPT directory settings without restoring the retired ChatGPT category', () => {
        const next = planSetCategory(DEFAULT_SETTINGS, 'chatgptDirectory', {
            enabled: true,
            mode: 'expanded',
            promptLabelMode: 'headTail',
            hideOfficialNavigation: false,
            showFoldDock: true,
        }).next;

        expect(next.chatgptDirectory).toEqual({
            enabled: true,
            mode: 'expanded',
            promptLabelMode: 'headTail',
            hideOfficialNavigation: false,
            rightInsetPx: 0,
            railScale: 100,
            outlineEnabled: true,
            outlineScale: 100,
            outlinePosition: 'page',
            outlineTrigger: 'hover',
            outlineCollapsed: false,
            outlineLevels: 'all',
            previewFontSizePx: 13,
            previewMaxChars: 600,
            previewAssistant: true,
        });
        expect(next).not.toHaveProperty('chatgpt');

        const invalid = planSetCategory(next, 'chatgptDirectory', { mode: 'dense', promptLabelMode: 'tail', rightInsetPx: 147 }).next;
        expect(invalid.chatgptDirectory).toEqual({
            enabled: true,
            mode: 'grouped',
            promptLabelMode: 'head',
            hideOfficialNavigation: false,
            rightInsetPx: 40,
            railScale: 100,
            outlineEnabled: true,
            outlineScale: 100,
            outlinePosition: 'page',
            outlineTrigger: 'hover',
            outlineCollapsed: false,
            outlineLevels: 'all',
            previewFontSizePx: 13,
            previewMaxChars: 600,
            previewAssistant: true,
        });
    });

    it('writes scoped ChatGPT behavior settings without restoring retired ChatGPT category', () => {
        const inputEnhancement = {
            ...DEFAULT_SETTINGS.chatgptBehavior.inputEnhancement,
            lists: {
                ...DEFAULT_SETTINGS.chatgptBehavior.inputEnhancement.lists,
                ordered: false,
            },
            formulaPreview: false,
        };
        const next = planSetCategory(DEFAULT_SETTINGS, 'chatgptBehavior', {
            restorePositionAfterSend: true,
            atomicMarkdownCopyShortcut: 'none',
            inputEnhancement,
            showMessageStepper: false,
            showPageBookmarkControl: false,
            showDetachedReaderControl: false,
            showPromptControl: false,
            showInputEnhancementControl: true,
            showRefreshNavigationControl: true,
            showComposerInputEnhancementControl: true,
            showComposerAnnotationControl: true,
            pinnedPageControls: [],
            promptAutocomplete: false,
            enableArrowKeyMessageNavigation: false,
            pageWidthScale: 147,
            unrelated: true,
        }).next;

        expect(next.chatgptBehavior).toEqual({
            restorePositionAfterSend: true,
            atomicMarkdownCopyShortcut: 'none',
            inputEnhancement,
            showMessageStepper: false,
            showAnnotationPanelControl: true,
            showPageBookmarkControl: false,
            showDetachedReaderControl: false,
            showPromptControl: false,
            showInputEnhancementControl: true,
            showRefreshNavigationControl: true,
            showComposerInputEnhancementControl: true,
            showComposerAnnotationControl: true,
            pinnedPageControls: [],
            promptAutocomplete: false,
            enableArrowKeyMessageNavigation: false,
            pageWidthScale: 150,
            pageAnnotationsEnabled: true,
            showPageSelectionToolbar: true,
            navigationSeekStepPx: 3_000,
        });
        expect(next).not.toHaveProperty('chatgpt');

        const normalized = loadAndNormalize({
            ...DEFAULT_SETTINGS,
            chatgptBehavior: undefined,
        } as any);
        const clamped = planSetCategory(DEFAULT_SETTINGS, 'chatgptBehavior', {
            pageWidthScale: 537,
        }).next;
        expect(normalized.chatgptBehavior).toEqual({
            restorePositionAfterSend: true,
            atomicMarkdownCopyShortcut: 'mod-shift-c',
            inputEnhancement: {
                available: true,
                enabled: false,
                enterKeyNewline: false,
                boldShortcut: false,
                lists: {
                    enabled: false,
                    ordered: false,
                    unordered: false,
                },
                formulaSuggestions: false,
                formulaPreview: false,
            },
            showMessageStepper: true,
            showAnnotationPanelControl: true,
            showPageBookmarkControl: true,
            showDetachedReaderControl: true,
            showPromptControl: true,
            showInputEnhancementControl: true,
            showRefreshNavigationControl: true,
            showComposerInputEnhancementControl: true,
            showComposerAnnotationControl: true,
            pinnedPageControls: [],
            promptAutocomplete: true,
            enableArrowKeyMessageNavigation: true,
            pageWidthScale: 100,
            pageAnnotationsEnabled: true,
            showPageSelectionToolbar: true,
            navigationSeekStepPx: 3_000,
        });
        expect(clamped.chatgptBehavior.pageWidthScale).toBe(500);
        expect(planSetCategory(DEFAULT_SETTINGS, 'chatgptBehavior', { pageWidthScale: 25 }).next.chatgptBehavior.pageWidthScale).toBe(50);
    });

    it('adds default reader comment export settings when normalizing stored settings', () => {
        const next = loadAndNormalize({
            ...DEFAULT_SETTINGS,
            reader: { renderCodeInReader: false },
        } as any);

        expect(next.reader.renderCodeInReader).toBe(false);
        expect(next.reader.contentMaxWidthPx).toBe(1000);
        expect(next.reader.commentExport.prompts).toEqual([
            expect.objectContaining({ id: 'prompt-1', title: 'Precise Revision' }),
            expect.objectContaining({ id: 'prompt-2', title: 'Point-by-Point Revision' }),
            expect.objectContaining({ id: 'prompt-3', title: 'Polished Final Draft' }),
        ]);
        expect(next.reader.commentExport.template).toEqual([
            { type: 'text', value: 'Regarding the following text:\n<selected_text>\n' },
            { type: 'token', key: 'selected_source' },
            { type: 'text', value: '\n</selected_text>\n\nMy annotation:\n<annotation>\n' },
            { type: 'token', key: 'user_comment' },
            { type: 'text', value: '\n</annotation>' },
        ]);
        expect(next.reader.commentExport.promptPosition).toBe('top');
        expect(next.reader.commentExport.sortMode).toBe('created');
    });

    it('normalizes and preserves reader comment prompt position and sort settings', () => {
        const bottom = planSetCategory(DEFAULT_SETTINGS, 'reader', {
            commentExport: {
                promptPosition: 'bottom',
                sortMode: 'position',
            },
        }).next;

        expect(bottom.reader.commentExport.promptPosition).toBe('bottom');
        expect(bottom.reader.commentExport.sortMode).toBe('position');

        const invalid = planSetCategory(bottom, 'reader', {
            commentExport: {
                promptPosition: 'side',
                sortMode: 'nearby',
            },
        }).next;

        expect(invalid.reader.commentExport.promptPosition).toBe('top');
        expect(invalid.reader.commentExport.sortMode).toBe('created');
    });

    it('adds default export settings when normalizing stored settings', () => {
        const next = loadAndNormalize({
            ...DEFAULT_SETTINGS,
            export: undefined,
        } as any);

        expect(next.export).toEqual(DEFAULT_SETTINGS.export);
        expect(resolvePngExportWidth(next.export)).toBe(800);
    });

    it('normalizes export settings and resolves preset widths', () => {
        const next = planSetCategory(DEFAULT_SETTINGS, 'export', {
            pngWidthPreset: 'mobile',
            pngCustomWidth: MIN_PNG_EXPORT_WIDTH - 100,
        }).next;

        expect(next.export.pngWidthPreset).toBe('mobile');
        expect(next.export.pngCustomWidth).toBe(MIN_PNG_EXPORT_WIDTH);
        expect(next.export.pngPixelRatio).toBe(1);
        expect(resolvePngExportWidth(next.export)).toBe(390);
        expect(resolvePngExportPixelRatio(next.export)).toBe(1);
    });

    it('preserves a normalized custom PNG width when writing export settings', () => {
        const next = planSetCategory(DEFAULT_SETTINGS, 'export', {
            pngWidthPreset: 'custom',
            pngCustomWidth: MAX_PNG_EXPORT_WIDTH + 37,
            pngPixelRatio: MAX_PNG_EXPORT_PIXEL_RATIO + 1,
        }).next;

        expect(next.export.pngWidthPreset).toBe('custom');
        expect(next.export.pngCustomWidth).toBe(MAX_PNG_EXPORT_WIDTH);
        expect(next.export.pngPixelRatio).toBe(MAX_PNG_EXPORT_PIXEL_RATIO);
        expect(resolvePngExportWidth(next.export)).toBe(MAX_PNG_EXPORT_WIDTH);
        expect(resolvePngExportPixelRatio(next.export)).toBe(MAX_PNG_EXPORT_PIXEL_RATIO);
    });

    it('rounds PNG pixel ratio to the configured step and lower bound', () => {
        const next = planSetCategory(DEFAULT_SETTINGS, 'export', {
            pngPixelRatio: MIN_PNG_EXPORT_PIXEL_RATIO - 0.3,
        }).next;

        expect(next.export.pngPixelRatio).toBe(MIN_PNG_EXPORT_PIXEL_RATIO);
    });

    it('drops the retired source panel behavior flag when normalizing stored settings', () => {
        const next = loadAndNormalize({
            ...DEFAULT_SETTINGS,
            behavior: {
                ...DEFAULT_SETTINGS.behavior,
                showViewSource: true,
            },
        } as any);

        expect(next.behavior).not.toHaveProperty('showViewSource');
    });

    it('writes scoped formula settings without changing behavior flags', () => {
        const next = planSetCategory(DEFAULT_SETTINGS, 'formula', {
            clickCopyMarkdown: false,
            assetActions: {
                copyPng: false,
                copySvg: true,
                copyMathml: false,
                savePng: false,
                saveSvg: true,
                retiredAction: true,
            },
        }).next;

        expect(next.formula).toEqual({
            composerAssetActions: { copyPng: true, copySvg: false, copyMathml: false, savePng: true, saveSvg: false },
            clickCopyMarkdown: false,
            clickCopyFormulaFormat: 'markdown-dollar',
            markdownCopyFormulaFormat: 'markdown-dollar',
            assetFontSizePx: 36,
            assetActions: {
                copyPng: false,
                copySvg: true,
                copyMathml: false,
                savePng: false,
                saveSvg: true,
            },
        });
        expect(next.behavior).toEqual(DEFAULT_SETTINGS.behavior);
    });

    it('preserves stored formula asset actions when writing unrelated settings', () => {
        const current = loadAndNormalize({
            ...DEFAULT_SETTINGS,
            version: 4,
            formula: {
                clickCopyMarkdown: true,
                clickCopyFormulaFormat: 'raw',
                markdownCopyFormulaFormat: 'latex-brackets',
                assetFontSizePx: 44,
                assetActions: {
                    copyPng: true,
                    copySvg: false,
                    copyMathml: true,
                    savePng: false,
                    saveSvg: false,
                },
            },
        } as any);

        const next = planSetCategory(current, 'appearance', { fontSizePx: 18 }).next;

        expect(next.appearance.fontSizePx).toBe(18);
        expect(next.formula.clickCopyFormulaFormat).toBe('raw');
        expect(next.formula.markdownCopyFormulaFormat).toBe('latex-brackets');
        expect(next.formula.assetFontSizePx).toBe(44);
        expect(next.formula.assetActions).toEqual({
            copyPng: true,
            copySvg: false,
            copyMathml: true,
            savePng: false,
            saveSvg: false,
        });
    });

    it('resets to v4 defaults with PNG formula asset actions enabled', () => {
        const next = planReset().next;

        expect(next.version).toBe(6);
        expect(next.formula.clickCopyFormulaFormat).toBe('markdown-dollar');
        expect(next.formula.markdownCopyFormulaFormat).toBe('markdown-dollar');
        expect(next.formula.assetFontSizePx).toBe(36);
        expect(next.formula.assetActions).toEqual({
            copyPng: true,
            copySvg: false,
            copyMathml: false,
            savePng: true,
            saveSvg: false,
        });
    });
});
