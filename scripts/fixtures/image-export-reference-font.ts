import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

/** The golden uses a document face whose advances differ from macOS's current UI face. */
export async function readImageExportReferenceFont(
    path = process.env.AIMD_PNG_REFERENCE_CJK_FONT ?? resolve('output/image-export/reference-cjk.otf'),
): Promise<string> {
    try {
        const [font, manifest] = await Promise.all([readFile(path), readFile(`${path}.json`, 'utf8')]);
        const metadata = JSON.parse(manifest);
        const sha256 = createHash('sha256').update(font).digest('hex');
        if (font.toString('ascii', 0, 4) !== 'OTTO' || font.byteLength > 2 * 1024 * 1024
            || metadata?.face !== 'PingFangSC-Regular' || metadata.version !== '21.0d1e1' || metadata.sha256 !== sha256) {
            throw new Error('The cached OpenType font failed its reference face or integrity check.');
        }
        return `data:font/otf;base64,${font.toString('base64')}`;
    } catch (cause) {
        throw new Error(`PNG golden font unavailable at ${path}. Run scripts/prepare-image-export-reference-font.py with the local PingFang document collection.`, { cause });
    }
}
