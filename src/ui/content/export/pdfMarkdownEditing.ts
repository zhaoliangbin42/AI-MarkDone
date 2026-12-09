import type { MarkdownAuthoringEdit, MarkdownTextSelection } from '../../../core/sending/markdownAuthoring';

export type PdfMarkdownLineStyle = 'paragraph' | 'bullet-list' | 'numbered-list' | 'task-list' | 'quote' | number;

const bulletMarker = /^[-+*][ \t]+/;
const taskMarker = /^[-+*][ \t]+\[[ xX]\][ \t]+/;
const numberMarker = /^\d+[.)][ \t]+/;
const quoteMarker = /^>[ \t]?/;
const headingMarker = /^#{1,6}(?:[ \t]+|$)/;

function edit(range: MarkdownTextSelection, replacement: string, from = 0, to = replacement.length): MarkdownAuthoringEdit {
    return { ...range, replacement, selectionStart: range.start + from, selectionEnd: range.start + to };
}

export function wrapPdfMarkdownText(
    value: string, range: MarkdownTextSelection, opening: string, closing = opening, placeholder = '',
): MarkdownAuthoringEdit {
    const selected = value.slice(range.start, range.end);
    if (selected.length >= opening.length + closing.length && selected.startsWith(opening) && selected.endsWith(closing)) {
        return edit(range, selected.slice(opening.length, -closing.length));
    }
    if (range.start >= opening.length && value.slice(range.start - opening.length, range.start) === opening
        && value.slice(range.end, range.end + closing.length) === closing) {
        return edit({ start: range.start - opening.length, end: range.end + closing.length }, selected);
    }
    const content = selected || placeholder;
    return edit(range, opening + content + closing, opening.length, opening.length + content.length);
}

export function planPdfMarkdownLines(
    value: string, selected: MarkdownTextSelection, style: PdfMarkdownLineStyle,
): MarkdownAuthoringEdit {
    const start = selected.start === 0 ? 0 : value.lastIndexOf('\n', selected.start - 1) + 1;
    const last = selected.end > selected.start && value[selected.end - 1] === '\n' ? selected.end - 1 : selected.end;
    const newline = value.indexOf('\n', last);
    const range = { start, end: newline === -1 ? value.length : newline };
    const lines = value.slice(range.start, range.end).split('\n');
    const marker = style === 'quote' ? quoteMarker : style === 'numbered-list' ? numberMarker
        : style === 'task-list' ? taskMarker : style === 'bullet-list' ? bulletMarker : headingMarker;
    const numbered = style === 'numbered-list';
    const plain = style === 'paragraph';
    const lineStyle = typeof style === 'number' ? '#'.repeat(style) + ' '
        : style === 'quote' ? '> ' : style === 'task-list' ? '- [ ] ' : '- ';
    const nonempty = lines.filter(line => line.trim());
    const strip = plain || (typeof style !== 'number' && nonempty.length > 0 && nonempty.every(line => {
        const text = line.trimStart();
        return marker.test(text) && (style !== 'bullet-list' || !taskMarker.test(text));
    }));
    let index = 1;
    const formatted = lines.map(line => {
        const indent = line.match(/^[ \t]*/)?.[0] ?? '';
        const text = line.slice(indent.length);
        if (!text && lines.length > 1 && style !== 'quote') return line;
        if (strip) return indent + text.replace(marker, '');
        const content = style === 'quote' ? text
            : typeof style === 'number' ? text.replace(headingMarker, '')
            : text.replace(taskMarker, '').replace(bulletMarker, '').replace(numberMarker, '');
        return indent + (numbered ? `${index++}. ` : lineStyle) + content;
    }).join('\n');
    if (selected.start !== selected.end) return edit(range, formatted);
    const caret = Math.min(formatted.length, Math.max(0, selected.start - start + formatted.length - (range.end - start)));
    return edit(range, formatted, caret, caret);
}

export function insertPdfMarkdownBlock(
    value: string, range: MarkdownTextSelection, block: string, from = 0, to = block.length,
): MarkdownAuthoringEdit {
    const before = value.slice(0, range.start);
    const after = value.slice(range.end);
    const prefix = before && !before.endsWith('\n\n') ? before.endsWith('\n') ? '\n' : '\n\n' : '';
    const suffix = after && !after.startsWith('\n\n') ? after.startsWith('\n') ? '\n' : '\n\n' : '';
    return edit(range, prefix + block + suffix, prefix.length + from, prefix.length + to);
}

export function planPdfMarkdownCode(
    value: string, range: MarkdownTextSelection, block: boolean,
): MarkdownAuthoringEdit {
    const selected = value.slice(range.start, range.end);
    const maximum = (selected.match(/`+/g) ?? []).reduce((longest, run) => Math.max(longest, run.length), 0);
    const fence = '`'.repeat(Math.max(block ? 3 : 1, maximum + 1));
    if (block) return insertPdfMarkdownBlock(value, range, `${fence}\n${selected}\n${fence}`, fence.length + 1, fence.length + 1 + selected.length);
    const gap = selected.startsWith('`') || selected.endsWith('`') ? ' ' : '';
    return wrapPdfMarkdownText(value, range, fence + gap, gap + fence);
}
