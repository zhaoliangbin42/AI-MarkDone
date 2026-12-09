// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import devConfig from '../../../vite.config';
import { createExtensionBuildConfigs, createProductionBuildConfig } from '../../../config/extension/productionBuild';
import { extensionTargets } from '../../../config/extension/targets';
import { escapeJavaScriptUnicodeNoncharacters } from '../../../config/extension/utf8JavaScript';

describe('production build minification', () => {
    it('keeps every extension runtime build on the same explicit esbuild minifier', () => {
        for (const target of ['chrome', 'firefox'] as const) {
            const configs = createExtensionBuildConfigs(target);
            expect(configs.map(config => config.build?.emptyOutDir)).toEqual([true, false]);
            for (const config of configs) {
                expect(config.publicDir).toBe(false);
                expect(config.build).toMatchObject({ minify: 'esbuild', outDir: extensionTargets[target].distDir });
            }
            expect(configs[0]?.build?.modulePreload).toEqual({ polyfill: false });
            expect(configs[1]?.build?.modulePreload).toBe(false);
        }
        expect(createProductionBuildConfig('renderer').build?.minify).toBe('esbuild');
        expect(devConfig.build?.minify).toBe('esbuild');
    });

    it('uses UTF-8 for the shared module graph while keeping the classic background and renderer builds ASCII', () => {
        for (const target of ['chrome', 'firefox'] as const) {
            const [content, background] = createExtensionBuildConfigs(target);
            expect(content.esbuild).toEqual({ charset: 'utf8' });
            expect(content.plugins).toContainEqual(expect.objectContaining({ name: 'aimd-escape-utf8-javascript-noncharacters' }));
            expect(background.esbuild).toEqual({ charset: 'ascii' });
        }
        expect(createProductionBuildConfig('renderer').esbuild).toEqual({ charset: 'ascii' });
        expect(devConfig.esbuild).toEqual({ charset: 'ascii' });
    });

    it('preserves ordinary UTF-8 while escaping JavaScript Unicode noncharacters', () => {
        const source = `const text = "中文${String.fromCodePoint(0xFDD0, 0xFFFF, 0x1FFFE, 0x10FFFF)}";`;
        const escaped = escapeJavaScriptUnicodeNoncharacters(source);

        expect(escaped).toContain('中文');
        expect(escaped).toContain('\\uFDD0');
        expect(escaped).toContain('\\uFFFF');
        expect(escaped).toContain('\\uD83F\\uDFFE');
        expect(escaped).toContain('\\uDBFF\\uDFFF');
        for (const character of escaped) {
            const codePoint = character.codePointAt(0)!;
            expect(codePoint < 0xFDD0 || codePoint > 0xFDEF).toBe(true);
            expect((codePoint & 0xFFFF) !== 0xFFFE && (codePoint & 0xFFFF) !== 0xFFFF).toBe(true);
        }
    });

    it('keeps historical bundle measurement separate from the browser build', () => {
        const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as {
            scripts: Record<string, string>;
        };

        expect(pkg.scripts.build).not.toContain('npm run verify:bundle-size');
        expect(pkg.scripts['verify:bundle-size']).toBe('tsx scripts/verify-extension-bundle-size.ts chrome firefox');
    });

    it('builds the content runtime, Reader and lazy facade in one graph', () => {
        for (const target of ['chrome', 'firefox'] as const) {
            const [content, background] = createExtensionBuildConfigs(target);
            expect(background.build?.rollupOptions?.input).toEqual({ background: resolve('src/runtimes/background/entry.ts') });
            expect(background.build?.rollupOptions?.output).toMatchObject({ format: 'amd', chunkFileNames: 'background-features.js' });
            expect(content.base).toBe('./');
            expect(content.build?.rollupOptions).toMatchObject({
                input: {
                    'content-runtime': resolve('src/runtimes/content/entry.ts'),
                    reader: resolve('src/runtimes/reader/entry.ts'),
                    'content-features': resolve('src/runtimes/content/contentFeatures.ts'),
                },
                output: { entryFileNames: '[name].js', chunkFileNames: 'content-feature-chunks/[name]-[hash].js' },
                preserveEntrySignatures: 'exports-only',
            });
            expect(content.build?.rollupOptions?.output).not.toHaveProperty('inlineDynamicImports', true);
        }
    });
});
