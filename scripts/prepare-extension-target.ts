import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extensionTargets, isExtensionTarget, type ExtensionTarget } from '../config/extension/targets';
import { writeManifest } from './generate-manifest';
import { getPageTokenCss } from '../src/style/tokens';
import { getSurfaceMaterialCss } from '../src/ui/content/components/styles/surfaceMaterialCss';

export function prepareExtensionTarget(target: ExtensionTarget): void {
    const distDir = resolve(process.cwd(), extensionTargets[target].distDir);

    cpSync(resolve('public'), distDir, { recursive: true, filter: source => basename(source) !== '.DS_Store' });
    writeManifest(target, join(distDir, 'manifest.json'));
    mkdirSync(join(distDir, 'src/popup'), { recursive: true });
    cpSync(resolve(process.cwd(), 'src/popup/popup.html'), join(distDir, 'src/popup/popup.html'));
    cpSync(resolve(process.cwd(), 'src/popup/popup.js'), join(distDir, 'src/popup/popup.js'));
    writeFileSync(join(distDir, 'src/popup/popup-tokens.css'), `${getPageTokenCss()}\n${getSurfaceMaterialCss()}`);
    mkdirSync(join(distDir, 'vendor/katex'), { recursive: true });
    cpSync(resolve(process.cwd(), 'node_modules/katex/dist/katex.min.css'), join(distDir, 'vendor/katex/katex.min.css'));
    cpSync(resolve(process.cwd(), 'node_modules/katex/dist/fonts'), join(distDir, 'vendor/katex/fonts'), { recursive: true });
}

function runCli(): void {
    const target = process.argv[2] ?? '';
    if (!isExtensionTarget(target)) {
        console.error('Usage: tsx scripts/prepare-extension-target.ts <chrome|firefox>');
        process.exit(1);
    }
    prepareExtensionTarget(target);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
    runCli();
}
