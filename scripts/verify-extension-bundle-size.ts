import { readFile, readdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { measureContentGraphFiles } from '../config/extension/contentGraph';
import { extensionAssets } from '../config/extension/assets';
import { extensionTargets, isExtensionTarget, type ExtensionTarget } from '../config/extension/targets';

type BundleBudget = {
    file: string;
    maxRawBytes: number;
    maxGzipBytes: number;
};

const BUDGETS: BundleBudget[] = [
    { file: 'reader.js', maxRawBytes: 600_000, maxGzipBytes: 150_000 },
    { file: extensionAssets.contentFeaturesEntry, maxRawBytes: 150_000, maxGzipBytes: 50_000 },
    { file: extensionAssets.backgroundEntry, maxRawBytes: 150_000, maxGzipBytes: 40_000 },
    { file: 'export-renderer.js', maxRawBytes: 80_000, maxGzipBytes: 30_000 },
];

const STARTUP_BUDGET = { maxRawBytes: 1_300_000, maxGzipBytes: 350_000 };
const DEFERRED_BUDGET = { maxRawBytes: 1_720_000, maxGzipBytes: 465_000 };

function parseTargets(args: string[]): ExtensionTarget[] {
    if (args.length === 0) {
        throw new Error('Usage: verify-extension-bundle-size.ts <chrome|firefox> [...]');
    }
    return args.map((arg) => {
        if (isExtensionTarget(arg)) return arg;
        throw new Error(`Unknown extension target: ${arg}`);
    });
}

function formatBytes(bytes: number): string {
    return `${(bytes / 1_000).toFixed(2)} kB`;
}

async function verifyTarget(target: ExtensionTarget): Promise<string[]> {
    const failures: string[] = [];
    const rows: string[] = [];
    const distDir = extensionTargets[target].distDir;
    const measurements = new Map<string, { rawBytes: number; gzipBytes: number }>();
    const measureFiles = async (files: string[]) => {
        const parts = await Promise.all(files.map(async file => {
            const existing = measurements.get(file);
            if (existing) return existing;
            const buffer = await readFile(resolve(distDir, file));
            const value = { rawBytes: buffer.byteLength, gzipBytes: gzipSync(buffer).byteLength };
            measurements.set(file, value);
            return value;
        }));
        return {
            rawBytes: parts.reduce((total, item) => total + item.rawBytes, 0),
            gzipBytes: parts.reduce((total, item) => total + item.gzipBytes, 0),
        };
    };
    const reportFiles = async (name: string, files: string[]) => {
        const { rawBytes, gzipBytes } = await measureFiles(files);
        rows.push(`${target}/${name}: raw ${formatBytes(rawBytes)}, gzip ${formatBytes(gzipBytes)}`);
    };
    const check = async (name: string, files: string[], budget: Omit<BundleBudget, 'file'>) => {
        const { rawBytes, gzipBytes } = await measureFiles(files);
        rows.push(
            `${target}/${name}: raw ${formatBytes(rawBytes)} / ${formatBytes(budget.maxRawBytes)}, gzip ${formatBytes(gzipBytes)} / ${formatBytes(budget.maxGzipBytes)}`,
        );
        if (rawBytes > budget.maxRawBytes || gzipBytes > budget.maxGzipBytes) {
            failures.push(
                `${target}/${name} exceeded its bundle budget (raw ${rawBytes}/${budget.maxRawBytes}, gzip ${gzipBytes}/${budget.maxGzipBytes})`,
            );
        }
    };
    for (const budget of BUDGETS) {
        await check(budget.file, [budget.file], budget);
    }

    const graph = measureContentGraphFiles(distDir);
    const deferred = [...graph.features, extensionAssets.backgroundFeaturesEntry];
    await check('content startup graph', graph.startup, STARTUP_BUDGET);
    // Keep the total allowance fixed by charging cold background code to the
    // same incremental budget as feature-only content modules.
    await check('deferred feature graph', deferred, DEFERRED_BUDGET);
    await reportFiles('content feature-only graph', graph.features);
    await reportFiles('content union', [...graph.startup, ...graph.features]);
    await reportFiles('background union', [extensionAssets.backgroundEntry, extensionAssets.backgroundFeaturesEntry]);
    await reportFiles('content and background union', [...graph.startup, ...deferred, extensionAssets.backgroundEntry]);

    const rendererChunkDir = resolve(distDir, 'export-renderer-chunks');
    const rendererChunkFiles = (await readdir(rendererChunkDir))
        .filter((file) => file.endsWith('.js'))
        .sort();
    if (!rendererChunkFiles.some((file) => file.startsWith('formulaAssetCapability-'))) {
        failures.push(`${target} did not emit a formula renderer chunk`);
    } else {
        await check('export renderer graph', [
            'export-renderer.js', 'rich-asset-relay.js', ...rendererChunkFiles.map(file => `export-renderer-chunks/${file}`),
        ], { maxRawBytes: 3_500_000, maxGzipBytes: 1_200_000 });
    }

    const unmeasured = (await readdir(distDir)).filter(file => file.endsWith('.js') && !measurements.has(file));
    if (unmeasured.length) failures.push(`${target} has unmeasured runtime entries: ${unmeasured.join(', ')}`);

    for (const row of rows) console.log(row);
    return failures;
}

async function main(): Promise<void> {
    const targets = parseTargets(process.argv.slice(2));
    const failures = (await Promise.all(targets.map(verifyTarget))).flat();
    if (failures.length > 0) {
        throw new Error(`Bundle size verification failed:\n${failures.join('\n')}`);
    }
    console.log(`Bundle size verification passed for ${targets.join(', ')}.`);
}

main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
