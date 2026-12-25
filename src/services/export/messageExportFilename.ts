import type { ExportDocumentV1 } from './imageExportContracts';

export type ExportNumberSources = readonly Pick<ExportDocumentV1['sections'][number], 'sourceIndex'>[];

// A very sparse selection can exceed a filesystem component limit. Distinguish
// batches with the same endpoints and count without writing the whole list.
function compactSelection(label: string, numbers: number[]): string {
    let hash = 2166136261;
    for (let i = 0; i < label.length; i++) {
        hash = Math.imul(hash ^ label.charCodeAt(i), 16777619);
    }
    return `${numbers[0]},…,${numbers[numbers.length - 1]}_n${numbers.length}_${(hash >>> 0).toString(36)}`;
}

function messageNumbers(sections: ExportNumberSources): string {
    // The document builder has already validated, ordered and deduplicated the
    // selection. A DOM-only message may have no known conversation ordinal.
    const numbers = sections.map(section => section.sourceIndex + 1);
    if (numbers.some(n => !Number.isSafeInteger(n) || n < 1)) return '';
    const ranges: string[] = [];
    for (let i = 0; i < numbers.length; i++) {
        const start = numbers[i]!;
        while (numbers[i + 1] === numbers[i]! + 1) i++;
        ranges.push(start === numbers[i] ? String(start) : `${start}-${numbers[i]}`);
    }
    const label = ranges.join(',');
    return label.length > 60 ? compactSelection(label, numbers) : label;
}

export function messageExportBasename(title: string, sections: ExportNumberSources): string {
    const selection = messageNumbers(sections);
    const suffix = selection ? `_${selection}` : '';
    const clean = title.trim().replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_').replace(/\s+/g, '_')
        .replace(/^[.]+|[._]+$/g, '');
    // Keep the existing 100-character cap and leave byte room for extensions
    // and multipart suffixes, even for long CJK titles and emoji.
    const encoder = new TextEncoder();
    let remaining = 220 - encoder.encode(suffix).length;
    let prefix = '';
    for (const char of clean) {
        remaining -= encoder.encode(char).length;
        if (remaining < 0 || prefix.length + char.length + suffix.length > 100) break;
        prefix += char;
    }
    return (prefix.replace(/[._]+$/g, '') || 'Conversation') + suffix;
}
