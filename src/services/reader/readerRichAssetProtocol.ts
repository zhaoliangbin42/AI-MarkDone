import type { ReaderSessionAssetsResultV1 } from '../../contracts/protocol';
import type { RichBlockV1 } from '../../contracts/richContent';
import { cloneRichAssetRelayRef, type RichAssetRelayRef } from '../../contracts/richContentAssets';
import { isRichAssetRelayRef, RICH_ASSET_RELAY_LIMITS } from '../export/richAssetRelayProtocol';

export function readReaderSessionAssetResult(
    value: unknown, blocks: readonly RichBlockV1[], extensionBaseUrl: string, expectedLeaseId?: string,
): ReaderSessionAssetsResultV1 | null {
    if (!value || typeof value !== 'object') return null;
    const result = value as Record<string, unknown>;
    if (result.version !== 1 || !Array.isArray(result.refs) || result.refs.length > RICH_ASSET_RELAY_LIMITS.maxAssetsPerLease) return null;
    if (result.leaseId === null) return result.refs.length === 0 ? { version: 1, leaseId: null, refs: [] } : null;
    if (typeof result.leaseId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,511}$/.test(result.leaseId)
        || (expectedLeaseId !== undefined && result.leaseId !== expectedLeaseId)) return null;
    const ids = new Set(blocks.map(block => block.id));
    const assets = new Set<string>();
    const urls = new Set<string>();
    const refs: ReaderSessionAssetsResultV1['refs'][number][] = [];
    let bytes = 0;
    const accept = (value: unknown): value is RichAssetRelayRef => {
        if (!isRichAssetRelayRef(value, extensionBaseUrl) || assets.has(value.assetId) || urls.has(value.objectUrl)) return false;
        assets.add(value.assetId);
        urls.add(value.objectUrl);
        bytes += value.byteLength;
        return assets.size <= RICH_ASSET_RELAY_LIMITS.maxAssetsPerLease && bytes <= RICH_ASSET_RELAY_LIMITS.maxLeaseBytes;
    };
    for (const ref of result.refs as unknown[]) {
        if (!accept(ref) || !ids.delete(ref.blockId)) return null;
        const primary = cloneRichAssetRelayRef(ref);
        const fallback = 'pngFallback' in ref ? ref.pngFallback : undefined;
        if (fallback === undefined) {
            refs.push(primary);
        } else {
            if (ref.mimeType !== 'image/svg+xml' || !accept(fallback)
                || fallback.mimeType !== 'image/png' || fallback.blockId !== ref.blockId) return null;
            refs.push(Object.freeze({ ...primary, pngFallback: cloneRichAssetRelayRef(fallback) }));
        }
    }
    return { version: 1, leaseId: result.leaseId, refs: Object.freeze(refs) };
}

export function matchesReaderRichBlockVersions(blocks: readonly RichBlockV1[], versions: readonly { blockId: string; visualDigest: string }[]): boolean {
    return Array.isArray(versions) && versions.length === blocks.length
        && new Set(versions.map(version => version.blockId)).size === versions.length
        && versions.every(version => blocks.some(block => block.id === version.blockId && block.visualDigest === version.visualDigest));
}
