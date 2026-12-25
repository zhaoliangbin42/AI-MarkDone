import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../../../src/core/settings/types';
import { loadAndNormalize } from '../../../../src/services/settings/settingsService';

describe('settings migrations', () => {
    it.each([true, false])('drops the former automatic directory setting (%s)', autoLoadDirectoryOnOpen => {
        expect(loadAndNormalize(null).chatgptBehavior).not.toHaveProperty('autoLoadDirectoryOnOpen');
        expect(loadAndNormalize({ version: 6, chatgptBehavior: { autoLoadDirectoryOnOpen } })
            .chatgptBehavior).not.toHaveProperty('autoLoadDirectoryOnOpen');
    });

    it('defaults ChatGPT atomic Markdown copy to the shifted primary shortcut', () => {
        expect(loadAndNormalize(null).chatgptBehavior.atomicMarkdownCopyShortcut).toBe('mod-shift-c');
    });

    it('drops the retired fast-top setting and normalizes the monotonic seek stride', () => {
        const defaults = loadAndNormalize(null);
        expect(defaults.chatgptBehavior.navigationSeekStepPx).toBe(3_000);

        const next = loadAndNormalize({
            version: 4,
            chatgptBehavior: {
                navigationSeekStepPx: 1_299,
            },
        } as any);

        expect(next.chatgptBehavior.navigationSeekStepPx).toBe(1_400);
        expect(next.chatgptBehavior).not.toHaveProperty('autoTopTimeoutMs');
        expect(loadAndNormalize({
            version: 4,
            chatgptBehavior: {
                navigationSeekStepPx: 700,
            },
        } as any).chatgptBehavior).toMatchObject({
            navigationSeekStepPx: 1_000,
        });
    });

    it('migrates the legacy ChatGPT atomic Markdown copy toggle', () => {
        expect(loadAndNormalize({
            ...DEFAULT_SETTINGS,
            chatgptBehavior: {
                ...DEFAULT_SETTINGS.chatgptBehavior,
                atomicMarkdownCopyShortcut: undefined,
                atomicMarkdownCopy: true,
            },
        } as any).chatgptBehavior.atomicMarkdownCopyShortcut).toBe('mod-c');
        expect(loadAndNormalize({
            ...DEFAULT_SETTINGS,
            chatgptBehavior: {
                ...DEFAULT_SETTINGS.chatgptBehavior,
                atomicMarkdownCopyShortcut: undefined,
                atomicMarkdownCopy: false,
            },
        } as any).chatgptBehavior.atomicMarkdownCopyShortcut).toBe('none');
    });

    it('falls back from an invalid ChatGPT atomic Markdown shortcut', () => {
        expect(loadAndNormalize({
            version: 4,
            chatgptBehavior: { atomicMarkdownCopyShortcut: 'alt-c' },
        } as any).chatgptBehavior.atomicMarkdownCopyShortcut).toBe('mod-shift-c');
    });

    it('defaults the ChatGPT page selection toolbar on while preserving an explicit opt-out', () => {
        expect(loadAndNormalize({ version: 4, chatgptBehavior: {} } as any).chatgptBehavior.showPageSelectionToolbar).toBe(true);
        expect(loadAndNormalize({
            version: 5,
            chatgptBehavior: { showPageSelectionToolbar: false },
        } as any).chatgptBehavior.showPageSelectionToolbar).toBe(false);
    });

    it('enables input assistance without replacing Enter for a fresh install', () => {
        const next = loadAndNormalize(null);

        expect(next.chatgptBehavior.inputEnhancement).toEqual({
            available: true,
            enabled: true,
            enterKeyNewline: false,
            boldShortcut: true,
            lists: {
                enabled: true,
                ordered: true,
                unordered: true,
            },
            formulaSuggestions: true,
            formulaPreview: true,
        });
    });

    it.each([
        { markdown: false, enter: false, enabled: false, enterEnabled: false, markdownFeatures: false },
        { markdown: true, enter: false, enabled: true, enterEnabled: false, markdownFeatures: true },
        { markdown: false, enter: true, enabled: true, enterEnabled: true, markdownFeatures: false },
        { markdown: true, enter: true, enabled: true, enterEnabled: true, markdownFeatures: true },
    ])('preserves legacy Markdown=$markdown and Enter=$enter behavior in the unified input enhancement settings', ({
        markdown,
        enter,
        enabled,
        enterEnabled,
        markdownFeatures,
    }) => {
        const next = loadAndNormalize({
            version: 4,
            chatgptBehavior: {
                markdownComposerEnabled: markdown,
                enterKeyNewline: enter,
            },
        } as any);

        expect(next.chatgptBehavior.inputEnhancement).toEqual({
            available: true,
            enabled,
            enterKeyNewline: enterEnabled,
            boldShortcut: markdownFeatures,
            lists: {
                enabled: markdownFeatures,
                ordered: markdownFeatures,
                unordered: markdownFeatures,
            },
            formulaSuggestions: markdownFeatures,
            formulaPreview: markdownFeatures,
        });
        expect(next.chatgptBehavior).not.toHaveProperty('enterKeyNewline');
        expect(next.chatgptBehavior).not.toHaveProperty('markdownComposerEnabled');
    });

    it('returns defaults when stored is missing or invalid', () => {
        expect(loadAndNormalize(null)).toEqual(DEFAULT_SETTINGS);
        expect(loadAndNormalize(undefined)).toEqual(DEFAULT_SETTINGS);
        expect(loadAndNormalize('bad')).toEqual(DEFAULT_SETTINGS);
        expect(loadAndNormalize(null).reader.persistAnnotations).toBe(true);
    });

    it('preserves the explicit Reader annotation persistence preference', () => {
        expect(loadAndNormalize({ version: 4, reader: { persistAnnotations: true } } as any).reader.persistAnnotations).toBe(true);
    });

    it('merges v3 stored settings with defaults, defaults missing formula PNG actions on, and preserves platform runtime fields', () => {
        const stored: any = {
            version: 3,
            platforms: { chatgpt: false, gemini: true, claude: false, deepseek: true },
            chatgpt: { showConversationDirectory: false, foldingMode: 'all', enableVirtualization: false },
            behavior: { enableClickToCopy: false },
            reader: { renderCodeInReader: false, markdownTheme: 'github-light-colorblind' },
            bookmarks: { sortMode: 'alphabetical' },
            language: 'zh_CN',
        };

        const next = loadAndNormalize(stored);
        expect(next.version).toBe(6);
        expect(next.platforms).toEqual({ chatgpt: false, gemini: true, claude: false, deepseek: true });
        expect(next.chatgptDirectory).toEqual(DEFAULT_SETTINGS.chatgptDirectory);
        expect(next.chatgptBehavior.showMessageStepper).toBe(true);
        expect(next.chatgptBehavior.showPageBookmarkControl).toBe(true);
        expect(next.chatgptBehavior.showDetachedReaderControl).toBe(true);
        expect(next.chatgptBehavior.showPromptControl).toBe(true);
        expect(next.chatgptBehavior.promptAutocomplete).toBe(true);
        expect(next.chatgptBehavior.inputEnhancement.enabled).toBe(false);
        expect(next.chatgptBehavior.inputEnhancement.enterKeyNewline).toBe(false);
        expect(next.chatgptBehavior.enableArrowKeyMessageNavigation).toBe(true);
        expect(next.chatgptBehavior.pageWidthScale).toBe(100);
        expect(next).not.toHaveProperty('chatgpt');
        expect(next.behavior.showMessageToolbar).toBe(true);
        expect(next.behavior.enableClickToCopy).toBe(false);
        expect(next.formula.clickCopyMarkdown).toBe(false);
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
        expect(next.reader.renderCodeInReader).toBe(false);
        expect(next.reader).not.toHaveProperty('markdownTheme');
        expect(next.reader.defaultOpenMode).toBe('fullscreen');
        expect(next.reader.panelSizeRatio).toEqual(DEFAULT_SETTINGS.reader.panelSizeRatio);
        expect(next.reader.bodyFontSizePx).toBe(DEFAULT_SETTINGS.reader.bodyFontSizePx);
        expect(next.reader.detachedNoticeConfirmed).toBe(false);
        expect(next.appearance.fontSizePx).toBe(DEFAULT_SETTINGS.appearance.fontSizePx);
        expect(next.bookmarks.sortMode).toBe('alpha-asc');
        expect(next.language).toBe('zh_CN');
    });

    it('defaults missing formula-only platform settings on while preserving stored values', () => {
        const next = loadAndNormalize({
            version: 4,
            platforms: { chatgpt: true, gemini: false, deepseek: false },
        } as any);

        expect(next.platforms).toEqual({ chatgpt: true, gemini: false, claude: true, deepseek: false });
    });

    it('drops the retired rich-copy formula format from normalized settings', () => {
        const next = loadAndNormalize({
            version: 4,
            formula: {
                ...DEFAULT_SETTINGS.formula,
                richCopyFormulaFormat: 'word-office-math',
            },
        } as any);

        expect(next.formula).not.toHaveProperty('richCopyFormulaFormat');
    });

    it('normalizes v3 appearance font size settings', () => {
        const next = loadAndNormalize({
            version: 3,
            appearance: { fontSizePx: 19.7 },
        } as any);

        expect(next.appearance.fontSizePx).toBe(20);
    });

    it('normalizes v3 reader display settings', () => {
        const next = loadAndNormalize({
            version: 3,
            reader: {
                defaultOpenMode: 'panel',
                panelSizeRatio: { widthRatio: 0.2, heightRatio: 3 },
                bodyFontSizePx: 11,
                detachedNoticeConfirmed: true,
            },
        } as any);

        expect(next.reader.defaultOpenMode).toBe('panel');
        expect(next.reader.panelSizeRatio).toEqual({ widthRatio: 0.42, heightRatio: 0.96 });
        expect(next.reader.bodyFontSizePx).toBe(12);
        expect(next.reader.detachedNoticeConfirmed).toBe(true);
    });

    it('normalizes v3 appearance accent color settings', () => {
        const accepted = loadAndNormalize({
            version: 3,
            appearance: { accentColor: '#7c3aed' },
        } as any);
        const rejected = loadAndNormalize({
            version: 3,
            appearance: { accentColor: '#123456' },
        } as any);

        expect(accepted.appearance.accentColor).toBe('#7c3aed');
        expect(rejected.appearance.accentColor).toBe('#123456');
    });

    it('normalizes ChatGPT directory settings while preserving retired ChatGPT settings cleanup', () => {
        const next = loadAndNormalize({
            version: 3,
            chatgptDirectory: { enabled: false, mode: 'dense', promptLabelMode: 'tail', hideOfficialNavigation: false, rightInsetPx: 147 },
            chatgpt: { showConversationDirectory: false },
        } as any);

        expect(next.chatgptDirectory).toEqual({
            enabled: false,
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
        expect(next).not.toHaveProperty('chatgpt');
    });

    it('retains ChatGPT directory preferences', () => {
        const next = loadAndNormalize({
            version: 3,
            chatgptDirectory: { enabled: true, mode: 'expanded', promptLabelMode: 'headTail' },
        } as any);

        expect(next.chatgptDirectory).toEqual({
            enabled: true,
            mode: 'expanded',
            promptLabelMode: 'headTail',
            hideOfficialNavigation: true,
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
    });

    it.each(['expanded', 'grouped'] as const)('retains the %s directory mode', mode => {
        expect(loadAndNormalize({ version: 6, chatgptDirectory: { mode } }).chatgptDirectory.mode).toBe(mode);
    });

    it('defaults the directory to Grouped and upgrades the former Accordion selection', () => {
        expect(loadAndNormalize({}).chatgptDirectory.mode).toBe('grouped');
        expect(loadAndNormalize({ version: 6, chatgptDirectory: { enabled: false, mode: 'preview' } }).chatgptDirectory)
            .toMatchObject({ enabled: false, mode: 'grouped' });
    });

    it('normalizes ChatGPT directory preview length to the configured slider steps', () => {
        expect(loadAndNormalize({ version: 5, chatgptDirectory: { previewMaxChars: 200 } } as any).chatgptDirectory.previewMaxChars).toBe(200);
        expect(loadAndNormalize({ version: 5, chatgptDirectory: { previewMaxChars: 2000 } } as any).chatgptDirectory.previewMaxChars).toBe(2000);
        expect(loadAndNormalize({ version: 5, chatgptDirectory: { previewMaxChars: 201 } } as any).chatgptDirectory.previewMaxChars).toBe(200);
        expect(loadAndNormalize({ version: 5, chatgptDirectory: { previewMaxChars: 1999 } } as any).chatgptDirectory.previewMaxChars).toBe(2000);
        expect(loadAndNormalize({ version: 5, chatgptDirectory: { previewMaxChars: 0 } } as any).chatgptDirectory.previewMaxChars).toBe(200);
        expect(loadAndNormalize({ version: 5, chatgptDirectory: { previewMaxChars: 2200 } } as any).chatgptDirectory.previewMaxChars).toBe(2000);
        expect(loadAndNormalize({ version: 5, chatgptDirectory: { previewMaxChars: 'bad' } } as any).chatgptDirectory.previewMaxChars).toBe(600);
    });

    it('defaults the ChatGPT directory to on without overriding an explicit preference', () => {
        expect(loadAndNormalize({}).chatgptDirectory.enabled).toBe(true);
        expect(loadAndNormalize({ version: 4, chatgptDirectory: { enabled: true } } as any).chatgptDirectory.enabled).toBe(true);
    });

    it('normalizes ChatGPT message navigation behavior with default-on controls', () => {
        const defaulted = loadAndNormalize({
            version: 4,
            chatgptBehavior: { restorePositionAfterSend: true },
        } as any);
        const disabled = loadAndNormalize({
            version: 4,
            chatgptBehavior: {
                restorePositionAfterSend: false,
                enterKeyNewline: true,
                showMessageStepper: false,
                showPageBookmarkControl: false,
                showDetachedReaderControl: false,
                showPromptControl: false,
                promptAutocomplete: false,
                enableArrowKeyMessageNavigation: false,
                pageWidthScale: 147,
            },
        } as any);
        const clamped = loadAndNormalize({
            version: 4,
            chatgptBehavior: {
                pageWidthScale: 537,
            },
        } as any);

        expect(defaulted.chatgptBehavior).toEqual({
            restorePositionAfterSend: true,
            atomicMarkdownCopyShortcut: 'mod-shift-c',
            inputEnhancement: {
                available: true,
                enabled: false,
                enterKeyNewline: false,
                boldShortcut: false,
                lists: { enabled: false, ordered: false, unordered: false },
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
        expect(disabled.chatgptBehavior).toEqual({
            restorePositionAfterSend: false,
            atomicMarkdownCopyShortcut: 'mod-shift-c',
            inputEnhancement: {
                available: true,
                enabled: true,
                enterKeyNewline: true,
                boldShortcut: false,
                lists: { enabled: false, ordered: false, unordered: false },
                formulaSuggestions: false,
                formulaPreview: false,
            },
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
        expect(clamped.chatgptBehavior.pageWidthScale).toBe(500);
        expect(loadAndNormalize({ version: 4, chatgptBehavior: { pageWidthScale: 25 } }).chatgptBehavior.pageWidthScale).toBe(50);
        expect(loadAndNormalize({ version: 4, chatgptBehavior: { pageWidthScale: 237 } }).chatgptBehavior.pageWidthScale).toBe(225);
    });

    it('normalizes persisted input enhancement fields independently', () => {
        const next = loadAndNormalize({
            version: 4,
            chatgptBehavior: {
                inputEnhancement: {
                    available: false,
                    enabled: true,
                    enterKeyNewline: false,
                    boldShortcut: true,
                    lists: { enabled: true, ordered: false, unordered: true },
                    formulaSuggestions: false,
                    formulaPreview: true,
                },
            },
        } as any);

        expect(next.chatgptBehavior.inputEnhancement).toEqual({
            available: false,
            enabled: true,
            enterKeyNewline: false,
            boldShortcut: true,
            lists: { enabled: true, ordered: false, unordered: true },
            formulaSuggestions: false,
            formulaPreview: true,
        });
    });

    it('migrates v2 settings without carrying retired ChatGPT folding settings forward', () => {
        const stored: any = {
            version: 2,
            chatgpt: { showFoldDock: false, foldingMode: 'keep_last_n', defaultExpandedCount: 6 },
            behavior: { showMessageToolbar: false, showWordCount: false },
            bookmarks: { sortMode: 'time' },
        };

        const next = loadAndNormalize(stored);
        expect(next.version).toBe(6);
        expect(next).not.toHaveProperty('chatgpt');
        expect(next.behavior.showMessageToolbar).toBe(false);
        expect(next.behavior.showWordCount).toBe(false);
        expect(next.bookmarks.sortMode).toBe('time-desc');
        expect('performance' in next).toBe(false);
    });

    it('migrates v1 storage.saveContextOnly into behavior.saveContextOnly', () => {
        const stored: any = {
            version: 1,
            behavior: { enableClickToCopy: true, renderCodeInReader: false },
            storage: { saveContextOnly: true, _contextOnlyConfirmed: true },
            chatgpt: { showFoldDock: false },
        };

        const next = loadAndNormalize(stored);
        expect(next.version).toBe(6);
        expect(next.behavior.saveContextOnly).toBe(true);
        expect(next.behavior._contextOnlyConfirmed).toBe(true);
        expect(next.formula.clickCopyMarkdown).toBe(true);
        expect(next.reader.renderCodeInReader).toBe(false);
        expect(next).not.toHaveProperty('chatgpt');
    });

    it('normalizes v3 formula settings while preserving any stored formula asset action choices', () => {
        const explicit = loadAndNormalize({
            version: 3,
            behavior: { enableClickToCopy: true },
            formula: {
                clickCopyMarkdown: false,
                copyMarkdownDelimiters: false,
                assetFontSizePx: 90,
                assetActions: { copyPng: false, copySvg: true, copyMathml: false, savePng: false, saveSvg: true, extra: true },
            },
        } as any);
        expect(explicit.formula).toEqual({
            composerAssetActions: { copyPng: true, copySvg: false, copyMathml: false, savePng: true, saveSvg: false },
            clickCopyMarkdown: false,
            clickCopyFormulaFormat: 'raw',
            markdownCopyFormulaFormat: 'markdown-dollar',
            assetFontSizePx: 72,
            assetActions: { copyPng: false, copySvg: true, copyMathml: false, savePng: false, saveSvg: true },
        });

        const allOn = loadAndNormalize({
            version: 3,
            formula: {
                assetActions: { copyPng: true, copySvg: true, copyMathml: true, savePng: true, saveSvg: true },
            },
        } as any);
        expect(allOn.formula.assetActions).toEqual({
            copyPng: true,
            copySvg: true,
            copyMathml: true,
            savePng: true,
            saveSvg: true,
        });
    });

    it('does not re-run the formula asset default-off migration for v4 settings', () => {
        const next = loadAndNormalize({
            version: 4,
            behavior: { enableClickToCopy: false },
            formula: {
                clickCopyMarkdown: true,
                copyMarkdownDelimiters: false,
                assetActions: { copyPng: true, copySvg: false, copyMathml: true, savePng: false, saveSvg: true },
            },
        } as any);

        expect(next.version).toBe(6);
        expect(next.formula.clickCopyMarkdown).toBe(true);
        expect(next.formula.clickCopyFormulaFormat).toBe('raw');
        expect(next.formula.markdownCopyFormulaFormat).toBe('markdown-dollar');
        expect(next.formula.assetFontSizePx).toBe(36);
        expect(next.formula.assetActions).toEqual({
            copyPng: true,
            copySvg: false,
            copyMathml: true,
            savePng: false,
            saveSvg: true,
        });
    });
});

it('uses the agreed defaults while preserving explicit choices and retiring annotation opt-out', () => {
    const fresh = loadAndNormalize(null);
    expect(fresh.chatgptDirectory).toMatchObject({ enabled: true, previewAssistant: true });
    expect(fresh.chatgptBehavior.inputEnhancement.enterKeyNewline).toBe(false);
    const actions = { copyPng: true, savePng: true, copySvg: false, saveSvg: false, copyMathml: false };
    expect(fresh.formula.assetActions).toEqual(actions);
    expect(fresh.formula.composerAssetActions).toEqual(actions);
    const stored = loadAndNormalize({ ...fresh, reader: { ...fresh.reader, persistAnnotations: false }, chatgptDirectory: { enabled: false, previewAssistant: false }, formula: { assetActions: { copyPng: false }, composerAssetActions: { copySvg: true } } } as any);
    expect(stored.reader.persistAnnotations).toBe(true);
    expect(stored.chatgptDirectory).toMatchObject({ enabled: false, previewAssistant: false });
    expect(stored.formula.assetActions.copyPng).toBe(false);
    expect(stored.formula.composerAssetActions?.copySvg).toBe(true);
});

it('normalizes directory preview font size independently of existing preferences', () => {
    const read = (value: unknown) => loadAndNormalize({ version: 6, chatgptDirectory: { previewFontSizePx: value } } as any).chatgptDirectory.previewFontSizePx;
    expect(read(undefined)).toBe(13); expect(read('bad')).toBe(13);
    expect(read(0)).toBe(10); expect(read(17.6)).toBe(18); expect(read(999)).toBe(24);
    expect(read(20)).toBe(20);
    expect(loadAndNormalize({ version: 6, chatgptDirectory: { previewFontScale: 140 } } as any).chatgptDirectory.previewFontSizePx).toBe(18);
});

it('keeps both navigation scales bounded and preserves an outline opt-out', () => {
    const read = (railScale: unknown, outlineScale: unknown) => loadAndNormalize({version:6,chatgptDirectory:{railScale,outlineScale,outlineEnabled:false}} as any).chatgptDirectory;
    expect(read(10,999)).toMatchObject({railScale:50,outlineScale:200,outlineEnabled:false});
    expect(read(146,'bad')).toMatchObject({railScale:150,outlineScale:100});
});
