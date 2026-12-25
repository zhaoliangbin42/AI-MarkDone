import type { RichBlockV1 } from '../../contracts/richContent';
import type { RichContentPreparedAsset } from '../../drivers/content/export/richContentAssets';

export function selectReaderRichAssetVariants(
    blocks: readonly RichBlockV1[],
    assets: readonly RichContentPreparedAsset[],
): { primary: RichContentPreparedAsset; pngFallback?: RichContentPreparedAsset }[] {
    return blocks.flatMap(block => {
        const variants = assets.filter(asset => asset.blockId === block.id && asset.visualDigest === block.visualDigest);
        const png = variants.find(asset => asset.mimeType === 'image/png');
        const svg = block.source.kind === 'svg' && variants.find(asset => asset.mimeType === 'image/svg+xml');
        if (svg) return [{ primary: svg, pngFallback: png }];
        return png ? [{ primary: png }] : [];
    });
}
