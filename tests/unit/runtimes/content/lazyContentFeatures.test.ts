import { describe, expect, it, vi } from 'vitest';

import {
    ContentFeatureModuleLoader,
    createLazyBookmarkSaveDialog,
    createLazyBookmarksPanel,
    createLazyCopyMessagePng,
    createLazyRenderFormulaSvgAsset,
    createLazyReaderPanel,
    createLazyRunFormulaAssetAction,
    createLazySaveMessagesDialog,
    createLazyReaderRichAssetSessions,
    createLazyAnnotationPanelRendererLoader,
} from '@/runtimes/content/lazyContentFeatures';
import { createAppearanceSnapshot } from '@/style/appearance';

describe('lazy content features', () => {
    it('opens cold Reader and save dialogs with the appearance received during module loading', async () => {
        let finish!: (module: unknown) => void;
        const loader = new ContentFeatureModuleLoader(() => new Promise(resolve => { finish = resolve; }) as any);
        const reader = createLazyReaderPanel(loader);
        const messages = createLazySaveMessagesDialog(loader);
        const bookmark = createLazyBookmarkSaveDialog(loader);
        const panel = {
            setAppearance: vi.fn(), setReaderSettingsController: vi.fn(), setPromptManagerController: vi.fn(), show: vi.fn(),
        };
        const exportDialog = { setAppearance: vi.fn(), open: vi.fn() };
        const saveDialog = { setAppearance: vi.fn(), open: vi.fn() };
        const pending = [
            reader.show([], 0, 'light'),
            messages.open({} as any, 'light'),
            bookmark.open({ theme: 'light', userPrompt: 'Question' }),
        ];
        const latest = createAppearanceSnapshot('dark', { accentColor: '#cc3399', baseFontScale: 1.25 });
        for (const surface of [reader, messages, bookmark]) surface.setAppearance(latest);
        finish({
            setContentFeatureLocale: vi.fn(), createReaderPanel: () => panel,
            getSaveMessagesDialog: () => exportDialog, getBookmarkSaveDialog: () => saveDialog,
        });
        await Promise.all(pending);
        for (const surface of [panel, exportDialog, saveDialog]) expect(surface.setAppearance).toHaveBeenLastCalledWith(latest);
        expect.soft(panel.show).toHaveBeenCalledWith([], 0, 'dark', undefined);
        expect.soft(exportDialog.open).toHaveBeenCalledWith({}, 'dark');
        expect.soft(saveDialog.open).toHaveBeenCalledWith(expect.objectContaining({ theme: 'dark', userPrompt: 'Question' }));
    });
    it('keeps the latest Reader open intent after a close during feature loading', async () => {
        let finish!: (module: unknown) => void;
        const readerInstance = {
            setAppearance: vi.fn(), setReaderSettingsController: vi.fn(), setPromptManagerController: vi.fn(),
            show: vi.fn(async () => undefined), hide: vi.fn(),
        };
        const loader = new ContentFeatureModuleLoader(() => new Promise(resolve => { finish = resolve; }) as any);
        const reader = createLazyReaderPanel(loader);
        const oldOpen = reader.show([{ id: 'old', content: 'Old', userPrompt: '' }], 0, 'light');
        reader.hide();
        const newItems = [{ id: 'current', content: 'Current', userPrompt: '' }];
        const newOpen = reader.show(newItems, 0, 'light');
        finish({ setContentFeatureLocale: vi.fn(), createReaderPanel: async () => readerInstance });
        await Promise.all([oldOpen, newOpen]);
        expect(readerInstance.show.mock.calls).toEqual([[newItems, 0, 'light', undefined]]);
    });

    it('cancels a second Bookmarks toggle while the first is still loading', async () => {
        let finish!: (module: unknown) => void;
        const instance = { toggle: vi.fn(async () => undefined), hide: vi.fn() };
        const loader = new ContentFeatureModuleLoader(() => new Promise(resolve => { finish = resolve; }) as any);
        const panel = createLazyBookmarksPanel({} as any, {} as any, {}, loader);
        const first = panel.toggle();
        const second = panel.toggle();
        finish({ setContentFeatureLocale: vi.fn(), createBookmarksPanel: async () => instance });
        await Promise.all([first, second]);
        expect(instance.toggle).not.toHaveBeenCalled();
        await panel.toggle();
        expect(instance.toggle).toHaveBeenCalledOnce();
    });

    it('closes a pending export and can open again with the same imported module', async () => {
        let finish!: (module: unknown) => void;
        const instance = { open: vi.fn(async () => true), close: vi.fn(), isOpen: () => false, setAppearance: vi.fn() };
        const importer = vi.fn(() => new Promise(resolve => { finish = resolve; }));
        const dialog = createLazySaveMessagesDialog(new ContentFeatureModuleLoader(importer as any));
        const opening = dialog.open({} as any, 'light');
        expect(dialog.isOpen()).toBe(true);
        dialog.close();
        finish({ setContentFeatureLocale: vi.fn(), getSaveMessagesDialog: async () => instance });
        await expect(opening).resolves.toBe(false);
        expect(instance.open).not.toHaveBeenCalled();
        await expect(dialog.open({} as any, 'light')).resolves.toBe(true);
        expect(importer).toHaveBeenCalledOnce();
    });

    it('renders SVG without waiting for UI locale and checks cancellation after a cold import', async () => {
        let finish!: (module: unknown) => void;
        const loader = new ContentFeatureModuleLoader(() => new Promise(resolve => { finish = resolve; }) as any);
        const renderSvg = vi.fn(async () => ({ svg: '<svg/>' }));
        const locale = vi.fn(() => new Promise<void>(() => undefined));
        const abort = new AbortController();
        const render = createLazyRenderFormulaSvgAsset(loader);
        const cancelled = render({ source: 'old', displayMode: false, signal: abort.signal });
        const cancellation = expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });
        abort.abort();
        finish({ setContentFeatureLocale: locale, renderFormulaSvgAsset: renderSvg });
        await cancellation;
        await expect(render({ source: 'new', displayMode: true })).resolves.toMatchObject({ svg: '<svg/>' });
        expect(locale).not.toHaveBeenCalled();
        expect(renderSvg.mock.calls).toEqual([[{ source: 'new', displayMode: true }]]);
    });

    it('shares the annotation renderer import only after a rich panel requests it', async () => {
        const render = vi.fn((markdown: string) => markdown);
        const loadAnnotationPanelRenderer = vi.fn(async () => render);
        const importer = vi.fn(async () => ({ setContentFeatureLocale: vi.fn(), loadAnnotationPanelRenderer }));
        const load = createLazyAnnotationPanelRendererLoader(new ContentFeatureModuleLoader(importer as any));
        expect(importer).not.toHaveBeenCalled();
        const [first, second] = await Promise.all([load(), load()]);
        expect(first).toBe(render); expect(second).toBe(render);
        expect(importer).toHaveBeenCalledOnce(); expect(loadAnnotationPanelRenderer).toHaveBeenCalledOnce();
    });

    it('allows annotation rendering to retry after an import failure', async () => {
        const render = (markdown: string) => markdown;
        const loadAnnotationPanelRenderer = vi.fn().mockRejectedValueOnce(new Error('failed')).mockResolvedValueOnce(render);
        const load = createLazyAnnotationPanelRendererLoader(new ContentFeatureModuleLoader(vi.fn(async () => ({ setContentFeatureLocale: vi.fn(), loadAnnotationPanelRenderer })) as any));
        await expect(load()).rejects.toThrow('failed');
        await expect(load()).resolves.toBe(render);
        expect(loadAnnotationPanelRenderer).toHaveBeenCalledTimes(2);
    });

    it('loads source asset ownership only on prepare and never for startup or unloaded teardown', async () => {
        const manager = { prepare: vi.fn(async () => ({ version: 1 as const, leaseId: null, refs: [] })), release: vi.fn(async () => undefined), dispose: vi.fn(async () => undefined) };
        const createReaderRichAssetSessions = vi.fn(async () => manager);
        const disposeRichContentResources = vi.fn();
        const importer = vi.fn(async () => ({ setContentFeatureLocale: vi.fn(), createReaderRichAssetSessions, disposeRichContentResources }));
        const proxy = createLazyReaderRichAssetSessions(new ContentFeatureModuleLoader(importer as any));
        await proxy.release('session-1', 'lease-1');
        await proxy.dispose();
        expect(importer).not.toHaveBeenCalled();
        const item = { id: 'item', userPrompt: '', content: 'Body' };
        await proxy.prepare('session-1', item, 'https://chatgpt.com/c/1', 'lease-1');
        expect(importer).toHaveBeenCalledTimes(1);
        expect(createReaderRichAssetSessions).toHaveBeenCalledTimes(1);
        expect(manager.prepare).toHaveBeenCalledWith('session-1', item, 'https://chatgpt.com/c/1', 'lease-1');
        await proxy.release('session-1', 'lease-1');
        await proxy.dispose();
        expect(manager.release).toHaveBeenCalledWith('session-1', 'lease-1');
        expect(manager.dispose).toHaveBeenCalledTimes(1);
        expect(disposeRichContentResources).toHaveBeenCalledTimes(1);
        expect(importer).toHaveBeenCalledTimes(1);
    });

    it.each(['release', 'dispose'] as const)('fences a queued asset prepare when %s happens during the feature import', async (action) => {
        let finish!: (value: unknown) => void;
        const manager = { prepare: vi.fn(), release: vi.fn(), dispose: vi.fn() };
        const createReaderRichAssetSessions = vi.fn(async () => manager);
        const importer = vi.fn(() => new Promise(resolve => { finish = resolve; }));
        const proxy = createLazyReaderRichAssetSessions(new ContentFeatureModuleLoader(importer as any));
        const result = proxy.prepare('session-1', { id: 'item', userPrompt: '', content: 'Body' }, 'https://chatgpt.com/c/1', 'lease-1');
        if (action === 'release') await proxy.release('session-1', 'lease-1');
        else await proxy.dispose();
        finish({ setContentFeatureLocale: vi.fn(), createReaderRichAssetSessions, disposeRichContentResources: vi.fn() });
        await expect(result).rejects.toMatchObject({ name: 'AbortError' });
        expect(manager.prepare).not.toHaveBeenCalled();
        expect(importer).toHaveBeenCalledTimes(1);
    });

    it('forwards the settings destination through the real lazy panel entry', async () => {
        const show = vi.fn(async () => undefined);
        const loader = new ContentFeatureModuleLoader(vi.fn(async () => ({setContentFeatureLocale:vi.fn(),createBookmarksPanel:()=>({show,isVisible:()=>true,toggle:vi.fn(),hide:vi.fn()})})) as any);
        const panel = createLazyBookmarksPanel({} as any, {} as any, {}, loader);
        await panel.show({tab:'settings'});
        expect(show).toHaveBeenCalledWith({tab:'settings'});
    });
    it('prewarms Reader and export chunks once without instantiating either surface', async () => {
        const preloadReaderPanel = vi.fn(async () => undefined);
        const preloadSaveMessagesDialog = vi.fn(async () => undefined);
        const importer = vi.fn(async () => ({
            setContentFeatureLocale: vi.fn(async () => undefined),
            preloadReaderPanel,
            preloadSaveMessagesDialog,
            createReaderPanel: vi.fn(),
            createBookmarksPanel: vi.fn(),
        }));
        const loader = new ContentFeatureModuleLoader(importer as any);

        await Promise.all([
            loader.prewarmReaderAndExport(),
            loader.prewarmReaderAndExport(),
        ]);

        expect(importer).toHaveBeenCalledOnce();
        expect(preloadReaderPanel).toHaveBeenCalledOnce();
        expect(preloadSaveMessagesDialog).toHaveBeenCalledOnce();
    });

    it('keeps Reader code unloaded until show and replays current configuration before rendering', async () => {
        const actualReader = {
            setAppearance: vi.fn(),
            setReaderSettings: vi.fn(),
            setReaderSettingsController: vi.fn(),
            setPromptManagerController: vi.fn(),
            show: vi.fn(async () => undefined),
            hide: vi.fn(),
            isShowingConversationReader: vi.fn(() => true),
            getItemsSnapshot: vi.fn(() => []),
            appendItem: vi.fn(async () => undefined),
            appendItems: vi.fn(),
            replaceItems: vi.fn(async () => undefined),
            getCommentExportContext: vi.fn(() => null),
        };
        const createReaderPanel = vi.fn(() => actualReader);
        const setContentFeatureLocale = vi.fn(async () => undefined);
        const importer = vi.fn(async () => ({
            setContentFeatureLocale,
            createReaderPanel,
            createBookmarksPanel: vi.fn(),
        }));
        const loader = new ContentFeatureModuleLoader(importer as any);
        const reader = createLazyReaderPanel(loader);
        const settingsController = { onChange: vi.fn() };
        const promptController = { onOpenManager: vi.fn(), listReaderPrompts: vi.fn(async () => []) };

        reader.setAppearance(createAppearanceSnapshot('dark', { accentColor: '#2563eb' }));
        reader.setReaderSettings({ contentMaxWidthPx: 900 } as any);
        reader.setReaderSettingsController(settingsController as any);
        reader.setPromptManagerController(promptController as any);

        const suffix = [{ id: 'tail', userPrompt: 'Tail', content: 'New answer' }];
        reader.appendItems(suffix);
        expect(importer).not.toHaveBeenCalled();
        expect(actualReader.appendItems).not.toHaveBeenCalled();

        await reader.show([], 0, 'dark');

        expect(importer).toHaveBeenCalledTimes(1);
        expect(createReaderPanel).toHaveBeenCalledTimes(1);
        expect(actualReader.setAppearance).toHaveBeenCalledWith(expect.objectContaining({
            theme: 'dark',
            overrides: { accentColor: '#2563eb' },
        }));
        expect(actualReader.setReaderSettings).toHaveBeenCalledWith({ contentMaxWidthPx: 900 });
        expect(actualReader.setReaderSettingsController).toHaveBeenCalledWith(settingsController);
        expect(actualReader.setPromptManagerController).toHaveBeenCalledWith(promptController);
        expect(actualReader.show).toHaveBeenCalledWith([], 0, 'dark', undefined);

        reader.appendItems(suffix);
        expect(actualReader.appendItems).toHaveBeenCalledExactlyOnceWith(suffix);

        const replacement = [{ id: 'branch-b', userPrompt: 'B', content: 'new' }];
        await reader.replaceItems(replacement, { preserveCurrentIdentity: true });
        expect(actualReader.replaceItems).toHaveBeenCalledWith(replacement, { preserveCurrentIdentity: true });
    });

    it('shares the imported feature module between Reader and Bookmarks triggers', async () => {
        const actualReader = {
            setAppearance: vi.fn(),
            setReaderSettings: vi.fn(),
            setReaderSettingsController: vi.fn(),
            setPromptManagerController: vi.fn(),
            show: vi.fn(async () => undefined),
            hide: vi.fn(),
            isShowingConversationReader: vi.fn(() => false),
            getItemsSnapshot: vi.fn(() => []),
            appendItem: vi.fn(async () => undefined),
            appendItems: vi.fn(),
            replaceItems: vi.fn(async () => undefined),
            getCommentExportContext: vi.fn(() => null),
        };
        const actualBookmarks = {
            toggle: vi.fn(async () => undefined),
            show: vi.fn(async () => undefined),
            hide: vi.fn(),
            isVisible: vi.fn(() => true),
        };
        const createReaderPanel = vi.fn(() => actualReader);
        const createBookmarksPanel = vi.fn(() => actualBookmarks);
        const setContentFeatureLocale = vi.fn(async () => undefined);
        const importer = vi.fn(async () => ({
            setContentFeatureLocale,
            createReaderPanel,
            createBookmarksPanel,
        }));
        const loader = new ContentFeatureModuleLoader(importer as any);
        const reader = createLazyReaderPanel(loader);
        const bookmarks = createLazyBookmarksPanel({} as any, reader, {}, loader);

        expect(importer).not.toHaveBeenCalled();

        await reader.show([], 0, 'light');
        await bookmarks.toggle();

        expect(importer).toHaveBeenCalledTimes(1);
        expect(createReaderPanel).toHaveBeenCalledTimes(1);
        expect(createBookmarksPanel).toHaveBeenCalledWith({}, reader, {});
        expect(actualBookmarks.toggle).toHaveBeenCalledTimes(1);
    });

    it('applies the saved locale inside the lazy module graph before opening Bookmarks', async () => {
        const actualBookmarks = {
            toggle: vi.fn(async () => undefined),
            show: vi.fn(async () => undefined),
            hide: vi.fn(),
            isVisible: vi.fn(() => true),
        };
        const setContentFeatureLocale = vi.fn(async () => undefined);
        const createBookmarksPanel = vi.fn(() => actualBookmarks);
        const importer = vi.fn(async () => ({
            setContentFeatureLocale,
            createReaderPanel: vi.fn(),
            createBookmarksPanel,
        }));
        const loader = new ContentFeatureModuleLoader(importer as any);
        const reader = createLazyReaderPanel(loader);
        const bookmarks = createLazyBookmarksPanel({} as any, reader, {}, loader);

        loader.setLocale('zh_CN');
        await bookmarks.toggle();

        expect(setContentFeatureLocale).toHaveBeenCalledWith('zh_CN');
        expect(setContentFeatureLocale.mock.invocationCallOrder[0]).toBeLessThan(
            createBookmarksPanel.mock.invocationCallOrder[0]!,
        );
        expect(actualBookmarks.toggle).toHaveBeenCalledTimes(1);
    });

    it('waits for an in-flight locale update before creating another lazy surface', async () => {
        let finishChineseLocale: (() => void) | null = null;
        const setContentFeatureLocale = vi.fn((locale: string) => {
            if (locale !== 'zh_CN') return Promise.resolve();
            return new Promise<void>((resolve) => {
                finishChineseLocale = resolve;
            });
        });
        const actualReader = {
            setAppearance: vi.fn(),
            setReaderSettings: vi.fn(),
            setReaderSettingsController: vi.fn(),
            setPromptManagerController: vi.fn(),
            show: vi.fn(async () => undefined),
            hide: vi.fn(),
            isShowingConversationReader: vi.fn(() => false),
            getItemsSnapshot: vi.fn(() => []),
            appendItem: vi.fn(async () => undefined),
            appendItems: vi.fn(),
            replaceItems: vi.fn(async () => undefined),
            getCommentExportContext: vi.fn(() => null),
        };
        const actualBookmarks = {
            toggle: vi.fn(async () => undefined),
            show: vi.fn(async () => undefined),
            hide: vi.fn(),
            isVisible: vi.fn(() => true),
        };
        const createReaderPanel = vi.fn(() => actualReader);
        const createBookmarksPanel = vi.fn(() => actualBookmarks);
        const importer = vi.fn(async () => ({
            setContentFeatureLocale,
            createReaderPanel,
            createBookmarksPanel,
        }));
        const loader = new ContentFeatureModuleLoader(importer as any);
        const reader = createLazyReaderPanel(loader);
        const bookmarks = createLazyBookmarksPanel({} as any, reader, {}, loader);

        loader.setLocale('en');
        await reader.show([], 0, 'light');

        loader.setLocale('zh_CN');
        const opening = bookmarks.toggle();
        await Promise.resolve();
        await Promise.resolve();

        expect(setContentFeatureLocale).toHaveBeenLastCalledWith('zh_CN');
        expect(createBookmarksPanel).not.toHaveBeenCalled();

        finishChineseLocale?.();
        await opening;

        expect(createBookmarksPanel).toHaveBeenCalledTimes(1);
        expect(actualBookmarks.toggle).toHaveBeenCalledTimes(1);
    });

    it('defers export and bookmark dialogs while replaying their latest configuration on first use', async () => {
        const actualSaveMessages = {
            setAppearance: vi.fn(),
            setExportSettings: vi.fn(),
            setMarkdownFormulaFormat: vi.fn(),
            open: vi.fn(async () => undefined),
        };
        const actualBookmarkSave = {
            setAppearance: vi.fn(),
            open: vi.fn(async () => ({ ok: false as const })),
        };
        const copyMessagePng = vi.fn(async () => ({ ok: true as const, noop: false }));
        const runFormulaAssetAction = vi.fn(async () => ({ ok: true as const, status: 'copied' as const }));
        const renderFormulaSvgAsset = vi.fn(async () => ({
            source: 'x',
            displayMode: false,
            fontSizePx: 36,
            width: 10,
            height: 5,
            viewBox: '0 0 10 5',
            svg: '<svg/>',
        }));
        const importer = vi.fn(async () => ({
            setContentFeatureLocale: vi.fn(async () => undefined),
            createReaderPanel: vi.fn(),
            createBookmarksPanel: vi.fn(),
            getSaveMessagesDialog: () => actualSaveMessages,
            getBookmarkSaveDialog: () => actualBookmarkSave,
            copyMessagePng,
            runFormulaAssetAction,
            renderFormulaSvgAsset,
        }));
        const loader = new ContentFeatureModuleLoader(importer as any);
        const saveMessages = createLazySaveMessagesDialog(loader);
        const bookmarkSave = createLazyBookmarkSaveDialog(loader);
        const lazyCopyMessagePng = createLazyCopyMessagePng(loader);
        const lazyRunFormulaAssetAction = createLazyRunFormulaAssetAction(loader);
        const lazyRenderFormulaSvgAsset = createLazyRenderFormulaSvgAsset(loader);

        const appearance = createAppearanceSnapshot('dark', { accentColor: '#2563eb' });
        saveMessages.setAppearance(appearance);
        saveMessages.setExportSettings({ pngWidthPreset: 'desktop' } as any);
        saveMessages.setMarkdownFormulaFormat('raw');
        bookmarkSave.setAppearance(appearance);
        expect(importer).not.toHaveBeenCalled();

        await saveMessages.open({} as any, 'dark');
        await bookmarkSave.open({
            theme: 'dark',
            userPrompt: 'Prompt',
            existingTitle: 'Prompt',
            currentFolderPath: 'Root',
            mode: 'create',
        });
        await lazyCopyMessagePng({ user: '', assistant: '', index: 0 }, {} as any, { t: (key: string) => key });
        await lazyRunFormulaAssetAction({
            action: 'copy_svg',
            source: { kind: 'tex', value: 'x', confidence: 'authoritative' },
            displayMode: false,
        });
        await lazyRenderFormulaSvgAsset({ source: 'x', displayMode: false });

        expect(importer).toHaveBeenCalledTimes(1);
        expect(actualSaveMessages.setAppearance).toHaveBeenCalledWith(appearance);
        expect(actualSaveMessages.setExportSettings).toHaveBeenCalledWith({ pngWidthPreset: 'desktop' });
        expect(actualSaveMessages.setMarkdownFormulaFormat).toHaveBeenCalledWith('raw');
        expect(actualSaveMessages.open).toHaveBeenCalledWith({}, 'dark');
        expect(actualBookmarkSave.setAppearance).toHaveBeenCalledWith(appearance);
        expect(copyMessagePng).toHaveBeenCalledTimes(1);
        expect(runFormulaAssetAction).toHaveBeenCalledTimes(1);
        expect(renderFormulaSvgAsset).toHaveBeenCalledTimes(1);
    });
});
