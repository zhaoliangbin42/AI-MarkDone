import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Script } from 'node:vm';
import ts from 'typescript';
import { extensionAssets } from '../config/extension/assets';
import { classicContentBootstrap } from '../config/extension/contentScriptBootstrap';
import { measureContentGraphFiles } from '../config/extension/contentGraph';
import { extensionTargets, isExtensionTarget, type ExtensionTarget } from '../config/extension/targets';
import { isUnicodeNoncharacter } from '../config/extension/utf8JavaScript';

const requiredFeatureExports = [
    'loadAnnotationPanelRenderer',
    'createReaderPanel',
    'createBookmarksPanel',
    'getSaveMessagesDialog',
    'getBookmarkSaveDialog',
    'copyMessagePng',
    'runFormulaAssetAction',
    'renderFormulaSvgAsset',
];
const forbiddenClassicImports = /__vitePreload\(|\bawait\s+import\s*\(|\bimport\s*\(\s*['"]\.\.?\//;

function javascriptFiles(directory: string): string[] {
    if (!existsSync(directory)) return [];
    return readdirSync(directory).filter(file => file.endsWith('.js')).sort();
}

function readJavaScript(path: string): string {
    const bytes = readFileSync(path);
    let source: string;
    try {
        source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (error) {
        throw new Error(`Invalid UTF-8 in extension script: ${path}`, { cause: error });
    }
    for (const character of source) {
        const codePoint = character.codePointAt(0)!;
        if (isUnicodeNoncharacter(codePoint)) {
            throw new Error(`Unicode noncharacter U+${codePoint.toString(16).toUpperCase()} in ${path}`);
        }
    }
    return source;
}

function verifyBackgroundFactory(path: string, id: string, dependencies: string[]): void {
    const source = readJavaScript(path);
    new Script(source, { filename: path });
    const file = ts.createSourceFile(path, source, ts.ScriptTarget.ESNext);
    const registrations = file.statements.flatMap(statement => {
        if (!ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression)) return [];
        const call = statement.expression;
        return ts.isIdentifier(call.expression) && call.expression.text === 'registerAimdBackground' ? [call] : [];
    });
    const [name, imports, factory] = registrations[0]?.arguments ?? [];
    if (registrations.length !== 1 || !name || !ts.isStringLiteral(name) || name.text !== id
        || !imports || !ts.isArrayLiteralExpression(imports) || imports.elements.length !== dependencies.length
        || !imports.elements.every((entry, index) => ts.isStringLiteral(entry) && entry.text === dependencies[index])
        || !factory || !ts.isFunctionExpression(factory)) {
        throw new Error(`Unexpected packaged background factory: ${path}`);
    }
}

export async function verifyExtensionEntryFormat(target: ExtensionTarget, root = process.cwd()): Promise<void> {
    const distDir = resolve(root, extensionTargets[target].distDir);
    const contentChunksDir = join(distDir, 'content-feature-chunks');
    const rendererChunksDir = join(distDir, 'export-renderer-chunks');
    const contentChunks = javascriptFiles(contentChunksDir);
    const rendererChunks = javascriptFiles(rendererChunksDir);
    if (existsSync(join(distDir, 'png-encoder-worker.js'))
        || rendererChunks.some(file => file.startsWith('messagePngCapability-'))) {
        throw new Error(`Image export benchmark code must not ship in ${distDir}`);
    }
    if (contentChunks.length === 0 || rendererChunks.filter(file => file.startsWith('formulaAssetCapability-')).length !== 1) {
        throw new Error(`Missing or ambiguous lazy content or export renderer module graph in ${distDir}`);
    }

    for (const file of [extensionAssets.backgroundEntry, extensionAssets.contentEntry]) {
        const path = join(distDir, file);
        const source = readJavaScript(path);
        // Only the fixed extension-origin startup module is allowed from content.js.
        if (forbiddenClassicImports.test(source)) throw new Error(`Unsafe dynamic import in classic extension script: ${path}`);
        new Script(source, { filename: path });
        if (file === extensionAssets.contentEntry && source !== classicContentBootstrap) {
            throw new Error(`Unexpected content bootstrap source: ${path}`);
        }
    }

    measureContentGraphFiles(distDir);
    verifyBackgroundFactory(join(distDir, extensionAssets.backgroundEntry), 'background', ['require', 'exports']);
    verifyBackgroundFactory(join(distDir, extensionAssets.backgroundFeaturesEntry), 'background-features', ['exports', './background']);

    const featurePath = join(distDir, extensionAssets.contentFeaturesEntry);
    for (const path of [
        join(distDir, extensionAssets.contentRuntimeEntry), join(distDir, 'reader.js'), featurePath,
        join(distDir, 'export-renderer.js'), join(distDir, 'rich-asset-relay.js'),
        ...contentChunks.map(file => join(contentChunksDir, file)),
        ...rendererChunks.map(file => join(rendererChunksDir, file)),
    ]) {
        const result = spawnSync(process.execPath, ['--input-type=module', '--check'], {
            input: readJavaScript(path), encoding: 'utf8',
        });
        if (result.status !== 0) {
            throw new Error(`Invalid extension ES module ${path}: ${result.error?.message ?? result.stderr.trim()}`);
        }
    }

    const featureModule = await import(pathToFileURL(featurePath).href);
    for (const name of requiredFeatureExports) {
        if (typeof featureModule[name] !== 'function') throw new Error(`Missing callable content feature export: ${name}`);
    }
    console.log(`Entry format verification passed for ${target}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
    const target = process.argv[2] ?? '';
    if (!isExtensionTarget(target)) throw new Error('Usage: tsx scripts/verify-extension-entry-format.ts <chrome|firefox>');
    await verifyExtensionEntryFormat(target);
}
