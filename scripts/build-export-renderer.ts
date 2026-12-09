import { cp, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { createProductionBuildConfig } from '../config/extension/productionBuild';

export async function buildRendererHost(outDir: string, referenceCjkFont?: string): Promise<void> {
    const config = createProductionBuildConfig(outDir);
    const forHarness = referenceCjkFont !== undefined;
    await build({
        ...config,
        logLevel: forHarness ? 'silent' : 'info',
        define: {
            __AIMD_IMAGE_EXPORT_HARNESS__: JSON.stringify(forHarness),
            __AIMD_IMAGE_EXPORT_REFERENCE_CJK_FONT__: JSON.stringify(referenceCjkFont ?? null),
        },
        build: {
            ...config.build,
            rollupOptions: {
                input: {
                    'export-renderer': resolve(process.cwd(), 'src/runtimes/export-renderer/entry.ts'),
                    'rich-asset-relay': resolve(process.cwd(), 'src/runtimes/rich-asset-relay/entry.ts'),
                },
                output: {
                    entryFileNames: '[name].js',
                    chunkFileNames: 'export-renderer-chunks/[name]-[hash].js',
                    assetFileNames: 'export-renderer-assets/[name]-[hash][extname]',
                    format: 'es',
                },
            },
        },
    });
}

export async function buildImageExportHarness(outDir: string, referenceCjkFont: string): Promise<void> {
    await buildRendererHost(outDir, referenceCjkFont);
    const config = createProductionBuildConfig(outDir);
    await build({
        ...config,
        logLevel: 'silent',
        build: {
            ...config.build,
            rollupOptions: {
                input: {
                    'png-encoder-worker': resolve(process.cwd(), 'src/runtimes/export-renderer/pngEncoderWorker.ts'),
                },
                output: {
                    entryFileNames: '[name].js',
                    format: 'iife',
                    inlineDynamicImports: true,
                },
            },
        },
    });
    const katexDir = join(outDir, 'vendor', 'katex');
    await mkdir(katexDir, { recursive: true });
    await Promise.all([
        cp('public/export-renderer.html', join(outDir, 'export-renderer.html')),
        cp('node_modules/katex/dist/katex.min.css', join(katexDir, 'katex.min.css')),
        cp('node_modules/katex/dist/fonts', join(katexDir, 'fonts'), { recursive: true }),
    ]);
}
