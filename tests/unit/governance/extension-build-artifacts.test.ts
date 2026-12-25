// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { extensionAssets } from '../../../config/extension/assets';
import { measureContentGraphFiles } from '../../../config/extension/contentGraph';
import { classicContentBootstrap } from '../../../config/extension/contentScriptBootstrap';
import { extensionTargets, type ExtensionTarget } from '../../../config/extension/targets';
import { buildManifest } from '../../../scripts/generate-manifest';
import { verifyPackagedChatGPTBridge } from '../../../scripts/verify-chatgpt-content-discovery-boundary';
import { verifyExtensionEntryFormat } from '../../../scripts/verify-extension-entry-format';

let root: string;

function write(relativePath: string, content: string | Buffer): void {
    const path = join(root, relativePath);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
}

function packaged(target: ExtensionTarget, relativePath: string): string {
    return join(extensionTargets[target].distDir, relativePath);
}

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'aimd-extension-artifacts-'));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('packaged ChatGPT seed bridge', () => {
    function writeBridge(target: ExtensionTarget): void {
        for (const path of [extensionAssets.chatgptConversationBootstrap, extensionAssets.chatgptConversationBridge]) {
            write(join('public', path), `// ${path}`);
            write(packaged(target, path), `// ${path}`);
        }
        write(packaged(target, 'manifest.json'), JSON.stringify(buildManifest(target)));
    }

    it.each(['chrome', 'firefox'] as const)('accepts the current production manifest shape and assets for %s', target => {
        writeBridge(target);
        expect(() => verifyPackagedChatGPTBridge(target, root)).not.toThrow();
    });

    it('fails when only the obsolete dist/browser path or the checked-in manifest exists', () => {
        const manifest = JSON.stringify(buildManifest('chrome'));
        write('manifest.chrome.json', manifest);
        write('dist/chrome/manifest.json', manifest);
        expect(() => verifyPackagedChatGPTBridge('chrome', root)).toThrow(/dist-chrome\/manifest\.json/);
    });

    it('rejects a corrupt packaged manifest even when the checked-in manifest is valid', () => {
        writeBridge('chrome');
        write('manifest.chrome.json', JSON.stringify(buildManifest('chrome')));
        write(packaged('chrome', 'manifest.json'), JSON.stringify({ ...buildManifest('chrome'), content_scripts: [] }));
        expect(() => verifyPackagedChatGPTBridge('chrome', root)).toThrow(/document_start bootstrap/);
    });

    it.each(['chrome', 'firefox'] as const)('rejects an undeclared or stale bridge for %s', target => {
        writeBridge(target);
        write(packaged(target, 'manifest.json'), JSON.stringify({ ...buildManifest(target), web_accessible_resources: [] }));
        expect(() => verifyPackagedChatGPTBridge(target, root)).toThrow(/web-accessible ChatGPT bridge/);

        write(packaged(target, 'manifest.json'), JSON.stringify(buildManifest(target)));
        write(packaged(target, extensionAssets.chatgptConversationBridge), 'stale source');
        expect(() => verifyPackagedChatGPTBridge(target, root)).toThrow(/does not match its source/);
    });
});

describe('packaged extension runtime scripts', () => {
    function writeEntries(): void {
        write('package.json', '{"type":"module"}');
        for (const path of [
            'content-runtime.js', 'reader.js', 'export-renderer.js', 'rich-asset-relay.js',
            'content-feature-chunks/ReaderPanel-fixture.js', 'export-renderer-chunks/formulaAssetCapability-fixture.js',
        ]) write(packaged('chrome', path), '');
        write(packaged('chrome', 'background.js'), 'registerAimdBackground("background", ["require", "exports"], function () {});');
        write(packaged('chrome', 'background-features.js'), 'registerAimdBackground("background-features", ["exports", "./background"], function () {});');
        write(packaged('chrome', 'content.js'), classicContentBootstrap);
        write(packaged('chrome', 'content-features.js'), `
            export function loadAnnotationPanelRenderer() {}
            export function createReaderPanel() {}
            export function createBookmarksPanel() {}
            export function getSaveMessagesDialog() {}
            export function getBookmarkSaveDialog() {}
            export function copyMessagePng() {}
            export function runFormulaAssetAction() {}
            export function renderFormulaSvgAsset() {}
        `);
    }

    it('imports the facade and accepts the fixed extension-origin content bootstrap', async () => {
        writeEntries();
        await expect(verifyExtensionEntryFormat('chrome', root)).resolves.toBeUndefined();
    });

    it('rejects a classic script which imports a different extension module', async () => {
        writeEntries();
        write(packaged('chrome', 'content.js'), classicContentBootstrap.replace('content-runtime.js', 'content-features.js'));
        await expect(verifyExtensionEntryFormat('chrome', root)).rejects.toThrow(/Unexpected content bootstrap/);
    });

    it('rejects a deferred background factory that depends on an uncontracted script', async () => {
        writeEntries();
        write(packaged('chrome', 'background-features.js'), 'registerAimdBackground("background-features", ["exports", "./extra"], function () {});');
        await expect(verifyExtensionEntryFormat('chrome', root)).rejects.toThrow(/Unexpected packaged background factory/);
    });

    it('charges startup imports and re-exports once, and charges every remaining chunk to the feature budget', () => {
        writeEntries();
        const dir = join(root, extensionTargets.chrome.distDir);
        write(packaged('chrome', 'content-runtime.js'), 'import "./content-feature-chunks/start.js";');
        write(packaged('chrome', 'content-feature-chunks/start.js'), 'export { value } from "./shared.js";');
        write(packaged('chrome', 'reader.js'), 'import "./content-feature-chunks/shared.js";');
        write(packaged('chrome', 'content-feature-chunks/shared.js'), 'export const value = 1;');
        write(packaged('chrome', 'content-feature-chunks/orphan.js'), '');
        write(packaged('chrome', 'content-feature-chunks/nested/orphan.js'), '');
        expect(measureContentGraphFiles(dir)).toEqual({
            startup: ['content.js', 'content-runtime.js', 'content-feature-chunks/start.js', 'content-feature-chunks/shared.js'],
            features: [
                'content-features.js', 'reader.js', 'content-feature-chunks/ReaderPanel-fixture.js',
                'content-feature-chunks/nested/orphan.js', 'content-feature-chunks/orphan.js',
            ],
        });
    });

    it('rejects both a missing module and an eager feature facade', () => {
        writeEntries();
        const dir = join(root, extensionTargets.chrome.distDir);
        write(packaged('chrome', 'content-runtime.js'), 'import "./unmeasured.js";');
        expect(() => measureContentGraphFiles(dir)).toThrow(/Unexpected content module import/);
        write(packaged('chrome', 'content-runtime.js'), 'const load = () => import("./unmeasured.js");');
        expect(() => measureContentGraphFiles(dir)).toThrow(/Unexpected content module import/);
        write(packaged('chrome', 'content-runtime.js'), 'import "./content-features.js";');
        expect(() => measureContentGraphFiles(dir)).toThrow(/lazy content entry is loaded at startup/);
    });

    it('rejects a relative dynamic import from a classic script', async () => {
        writeEntries();
        write(packaged('chrome', 'content.js'), 'import("./content-feature-chunks/ReaderPanel-fixture.js");');
        await expect(verifyExtensionEntryFormat('chrome', root)).rejects.toThrow(/Unsafe dynamic import/);
    });

    it('rejects a facade with no lazy content chunks even when the formula graph is present', async () => {
        writeEntries();
        rmSync(join(root, packaged('chrome', 'content-feature-chunks/ReaderPanel-fixture.js')));
        await expect(verifyExtensionEntryFormat('chrome', root)).rejects.toThrow(/lazy content or export renderer module graph/);
    });

    it('rejects benchmark-only resources from the normal runtime package', async () => {
        writeEntries();
        write(packaged('chrome', 'png-encoder-worker.js'), '');
        await expect(verifyExtensionEntryFormat('chrome', root)).rejects.toThrow(/benchmark code must not ship/);
    });

    it('rejects malformed UTF-8 and Chromium-rejected Unicode noncharacters', async () => {
        writeEntries();
        write(packaged('chrome', 'content.js'), Buffer.from([0xc0, 0xa0]));
        await expect(verifyExtensionEntryFormat('chrome', root)).rejects.toThrow(/Invalid UTF-8/);
        write(packaged('chrome', 'content.js'), `const value = "${String.fromCodePoint(0x1fffe)}";`);
        await expect(verifyExtensionEntryFormat('chrome', root)).rejects.toThrow(/Unicode noncharacter U\+1FFFE/);
    });

    it('requires the executed facade to provide all callable exports', async () => {
        writeEntries();
        write(packaged('chrome', 'content-features.js'), 'export const loadAnnotationPanelRenderer = null;');
        await expect(verifyExtensionEntryFormat('chrome', root)).rejects.toThrow(/Missing callable content feature export/);
    });
});
