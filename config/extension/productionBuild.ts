import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { transformWithEsbuild, type InlineConfig } from 'vite';
import { extensionAssets } from './assets';
import { classicContentBootstrap } from './contentScriptBootstrap';
import { extensionTargets, type ExtensionTarget } from './targets';
import { escapeUtf8JavaScriptNoncharacters } from './utf8JavaScript';

const lazyContentModules = [
    'src/runtimes/content/contentFeatures.ts',
    'src/runtimes/reader/entry.ts',
    'src/ui/content/reader/ReaderPanel.ts',
    'src/ui/content/bookmarks/BookmarksPanel.ts',
    'src/ui/content/export/SaveMessagesDialog.ts',
    'src/ui/content/bookmarks/save/bookmarkSaveDialogSingleton.ts',
    'src/services/copy/copy-turn-png.ts',
    'src/services/math/formulaAssetActions.ts',
    'src/services/renderer/renderMarkdown.ts',
];

export function createProductionBuildConfig(outDir: string, root = process.cwd()): InlineConfig {
    return {
        root,
        configFile: false,
        publicDir: false,
        esbuild: { charset: 'ascii' },
        build: {
            modulePreload: { polyfill: false },
            outDir,
            emptyOutDir: false,
            minify: 'esbuild',
            sourcemap: false,
            target: 'esnext',
        },
        resolve: {
            alias: {
                '@': resolve(root, 'src'),
                'vfile-location': resolve(root, 'src/utils/markdown/vfile-location-shim.ts'),
            },
        },
    };
}

export function createExtensionBuildConfigs(target: ExtensionTarget, root = process.cwd()): InlineConfig[] {
    const base = createProductionBuildConfig(extensionTargets[target].distDir, root);
    return [
        {
            ...base,
            base: './',
            esbuild: { charset: 'utf8' },
            plugins: [escapeUtf8JavaScriptNoncharacters(), {
                name: 'aimd-changelog-archive',
                enforce: 'pre',
                async load(id) {
                    // The notice needs only the latest release. Keep the Markdown
                    // sources authoritative and package older entries as local data.
                    const match = /\/bookmarks\/content\/changelog\.(en|zh)\.md\?raw$/.exec(id);
                    if (!match) return;
                    const source = await readFile(id.split('?')[0]!, 'utf8');
                    const entries = [...source.matchAll(/^# \d+\.\d+\.\d+\s*$/gm)];
                    if (entries.length < 2) throw new Error('Expected a current and previous changelog entry');
                    const boundary = entries[1]!.index!;
                    this.emitFile({
                        type: 'asset', fileName: `history/changelog.${match[1]}.md`,
                        source: source.slice(0, entries[0]!.index) + source.slice(boundary),
                    });
                    return 'export default ' + JSON.stringify(source.slice(0, boundary));
                },
            }, {
                name: 'aimd-classic-content-bootstrap',
                generateBundle(_options, bundle) {
                    const visited = new Set<string>();
                    const lazyModuleIds = new Set(lazyContentModules.map(file => resolve(root, file).replace(/\\/g, '/')));
                    const verifyStartup = (file: string) => {
                        if (visited.has(file)) return;
                        visited.add(file);
                        const chunk = bundle[file];
                        if (chunk?.type !== 'chunk') throw new Error(`Missing content startup chunk: ${file}`);
                        const eagerModule = chunk.moduleIds.find(id => lazyModuleIds.has(id));
                        if (eagerModule) throw new Error(`Lazy content module was bundled into startup: ${eagerModule}`);
                        chunk.imports.forEach(verifyStartup);
                    };
                    verifyStartup(extensionAssets.contentRuntimeEntry);
                    this.emitFile({ type: 'asset', fileName: extensionAssets.contentEntry, source: classicContentBootstrap });
                },
            }],
            build: {
                ...base.build,
                emptyOutDir: true,
                rollupOptions: {
                    preserveEntrySignatures: 'exports-only',
                    input: {
                        'content-runtime': resolve(root, 'src/runtimes/content/entry.ts'),
                        reader: resolve(root, 'src/runtimes/reader/entry.ts'),
                        'content-features': resolve(root, 'src/runtimes/content/contentFeatures.ts'),
                    },
                    output: {
                        entryFileNames: '[name].js',
                        chunkFileNames: 'content-feature-chunks/[name]-[hash].js',
                        // Keep Rollup's dependency partitions so modules used only after
                        // an explicit UI action are not coalesced into startup imports.
                        format: 'es',
                    },
                },
            },
        },
        {
            // Keep the background worker/page classic and independently loadable.
            ...base,
            // The background adapters already own Chrome callback/lastError and
            // Firefox Promise dispatch. They do not need the general UI polyfill.
            resolve: {
                alias: {
                    ...base.resolve?.alias,
                    'webextension-polyfill': resolve(root, 'src/drivers/background/nativeWebExtension.ts'),
                },
            },
            build: {
                ...base.build,
                modulePreload: false,
                rollupOptions: {
                    input: { background: resolve(root, 'src/runtimes/background/entry.ts') },
                    output: {
                        entryFileNames: '[name].js',
                        chunkFileNames: extensionAssets.backgroundFeaturesEntry,
                        format: 'amd',
                        amd: { autoId: true, define: 'registerAimdBackground' },
                        async banner(chunk) {
                            if (!chunk.isEntry) return '';
                            const path = resolve(root, 'src/runtimes/background/classicFeatureBridge.ts');
                            const { code } = await transformWithEsbuild(await readFile(path, 'utf8'), path, {
                                loader: 'ts', format: 'iife', minify: true, charset: 'ascii', globalName: 'bridge',
                            });
                            return `(() => { ${code}bridge.installBackgroundFeatureBridge(${JSON.stringify(extensionAssets.backgroundFeaturesEntry)}); })();`;
                        },
                    },
                },
            },
        },
    ];
}
