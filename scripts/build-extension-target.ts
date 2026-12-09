import { build } from 'vite';
import { createExtensionBuildConfigs } from '../config/extension/productionBuild';
import { extensionTargets, isExtensionTarget, type ExtensionTarget } from '../config/extension/targets';
import { buildRendererHost } from './build-export-renderer';
import { prepareExtensionTarget } from './prepare-extension-target';
import { verifyChatGPTContentDiscoveryBoundary } from './verify-chatgpt-content-discovery-boundary';
import { verifyExtensionEntryFormat } from './verify-extension-entry-format';

async function buildExtensionTarget(target: ExtensionTarget): Promise<void> {
    for (const config of createExtensionBuildConfigs(target)) await build(config);
    await buildRendererHost(extensionTargets[target].distDir);
    prepareExtensionTarget(target);
    await verifyExtensionEntryFormat(target);
    verifyChatGPTContentDiscoveryBoundary(target);
}

const targets = process.argv.slice(2);
if (targets.length === 0 || !targets.every(isExtensionTarget)) {
    throw new Error('Usage: tsx scripts/build-extension-target.ts <chrome|firefox> [chrome|firefox]');
}
for (const target of new Set(targets)) await buildExtensionTarget(target);
