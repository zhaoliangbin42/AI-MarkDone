import { messageExportBasename, type ExportNumberSources } from './messageExportFilename';

export type MessagePngFilenamePlan = {
    artifactFilenames: string[];
    zipFilename: string;
    packagedAsZip: boolean;
};

export function planMessagePngFilenames(
    title: string,
    sections: ExportNumberSources,
    partCount: number,
): MessagePngFilenamePlan {
    const baseName = messageExportBasename(title, sections);
    let artifactFilenames: string[];

    if (partCount > 1) {
        artifactFilenames = Array.from({ length: partCount }, (_, index) => (
            `${baseName}-part-${String(index + 1).padStart(3, '0')}-of-${partCount}.png`
        ));
    } else {
        artifactFilenames = [`${baseName}.png`];
    }

    return {
        artifactFilenames,
        zipFilename: `${baseName}-png.zip`,
        packagedAsZip: partCount > 1,
    };
}
