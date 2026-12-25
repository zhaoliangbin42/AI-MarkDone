import { describe, expect, it } from 'vitest';
import { planMessagePngFilenames } from '../../../../src/services/export/messagePngFilenames';

const sections = (...indices: number[]) => indices.map(sourceIndex => ({ sourceIndex }));

describe('planMessagePngFilenames', () => {
    it('uses the original message numbers in both long images and archive parts', () => {
        expect(planMessagePngFilenames('A/B:C* D?', sections(6), 1)).toEqual({
            artifactFilenames: ['A_B_C__D_7.png'],
            zipFilename: 'A_B_C__D_7-png.zip',
            packagedAsZip: false,
        });
        expect(planMessagePngFilenames('Title', sections(1, 2, 3, 6, 9, 10, 11), 1).artifactFilenames)
            .toEqual(['Title_2-4,7,10-12.png']);
        expect(planMessagePngFilenames('Title', sections(2, 6, 7), 2)).toEqual({
            artifactFilenames: [
                'Title_3,7-8-part-001-of-2.png',
                'Title_3,7-8-part-002-of-2.png',
            ],
            zipFilename: 'Title_3,7-8-png.zip',
            packagedAsZip: true,
        });
    });

    it('does not invent a number for an isolated reply with no known position', () => {
        expect(planMessagePngFilenames('Title', sections(-1), 1).artifactFilenames).toEqual(['Title.png']);
    });

    it('preserves the batch suffix when shortening a non-ASCII title', () => {
        const name = planMessagePngFilenames('研究🔎'.repeat(100), sections(119, 120, 122), 2).artifactFilenames[0]!;
        expect(name).toMatch(/_120-121,123-part-001-of-2\.png$/);
        expect(new TextEncoder().encode(name).length).toBeLessThan(256);
        expect(decodeURIComponent(encodeURIComponent(name))).toBe(name);
    });

    it('keeps long sparse batches with the same endpoints and count distinct', () => {
        const indices = Array.from({ length: 100 }, (_, i) => i * 2);
        const name = () => planMessagePngFilenames('Title', sections(...indices), 1).artifactFilenames[0]!;
        const first = name();
        expect(name()).toBe(first);
        expect(first).toContain('1,…,199');
        expect(first.length).toBeLessThanOrEqual(104);
        indices[30] = 61;
        expect(name()).not.toBe(first);
    });
});
