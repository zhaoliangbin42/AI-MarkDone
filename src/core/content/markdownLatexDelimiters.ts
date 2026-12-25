import { readMarkdownSourceRanges } from './markdownCodeProtection';

const syntaxNodes = new Set(['code', 'inlineCode', 'math', 'inlineMath', 'html', 'image', 'imageReference', 'link', 'definition', 'tableCell']);

const texCommand = /(?<!\\)\\(?:alpha|beta|gamma|delta|varepsilon|epsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|varpi|rho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|frac|dfrac|tfrac|sqrt|sum|prod|int|iint|oint|lim|sin|cos|tan|log|exp|max|min|cdot|times|pm|leq?|geq?|neq|approx|sim|equiv|in|notin|subseteq|cup|cap|to|mapsto|rightarrow|leftarrow|infty|partial|nabla|ell|ldots|cdots|dots|left|right|middle|begin|end|tag|boxed|quad|qquad|displaystyle|text|operatorname|math(?:bf|bb|rm|it|cal|sf|tt|scr|frak)|mathbf|overline|underline|widehat|widetilde|hat|bar|vec|dot|star)(?![A-Za-z])/i;

type MathEdit = { start: number; end: number; value: string };

function textOutsideTex(source: string): string {
    return source.replace(/\\(?:text|operatorname|math[A-Za-z]+)\{[^{}]*\}/g, '').replace(/\\[A-Za-z]+/g, '');
}

function readEquationBeforeClosingBracket(markdown: string, marker: number): MathEdit | null {
    const offset = Math.max(0, marker - 8192);
    const prefix = markdown.slice(offset, marker);
    let start = -1;
    for (const boundary of prefix.matchAll(/\r?\n[ \t]*\r?\n/g)) {
        start = offset + boundary.index + boundary[0].length;
    }
    if (start < 0) return null;
    const source = markdown.slice(start, marker).trim();
    if (!texCommand.test(source) || !/[=^_]|\\(?:left|tag)\b/.test(source)
        || /^[ \t]*(?:[\[\]>#]|[-*+] |\d+[.)] |[A-Za-z]{2,}[ \t])/m.test(source)
        || /\$|https?:|[A-Za-z]:\\/.test(source)) return null;
    const text = textOutsideTex(source);
    if (/\p{Script=Han}/u.test(text) || (text.match(/[A-Za-z]{2,}/g) ?? []).length > 1) return null;
    return { start, end: marker + 1, value: `$$\n${source}\n$$` };
}

/** Recover ChatGPT plaintext math only when punctuation and TeX both provide evidence. */
export function recoverChatGPTBareMath(markdown: string): string {
    if (!texCommand.test(markdown)) return markdown;
    const edits: MathEdit[] = [];
    let bracket: { start: number; indent: string } | undefined;
    for (const match of markdown.matchAll(/^([ \t]{0,3})([\[\]])[ \t]*\r?$/gm)) {
        const indent = match[1]!;
        const marker = match.index + indent.length;
        if (match[2] === '[') {
            bracket = { start: marker, indent };
        } else if (bracket) {
            const { start, indent: openingIndent } = bracket;
            bracket = undefined;
            if (indent !== openingIndent || marker - start > 8192) continue;
            const body = markdown.slice(start + 1, marker);
            const mathStart = /^(?:\\[A-Za-z]+|[\s\S]{0,38}[=^_+*/<>])/.test(body.trimStart());
            if (mathStart && texCommand.test(body) && !/^\s*(?:#{1,6} |\| |[-*+] )/m.test(body)) {
                edits.push({ start, end: marker + 1, value: `$$${body}$$` });
            }
        } else if (!indent) {
            const equation = readEquationBeforeClosingBracket(markdown, marker);
            if (equation) edits.push(equation);
        }
    }

    const parentheses: number[] = [];
    for (const match of markdown.matchAll(/[()\n]/g)) {
        if (match[0] === '\n') {
            parentheses.length = 0;
        } else if (match[0] === '(') {
            parentheses.push(match.index);
        } else {
            const start = parentheses.pop();
            const end = match.index + 1;
            if (start === undefined || end - start > 512 || /[A-Za-z0-9_\\]/.test(markdown[start - 1] ?? '')) continue;
            const source = markdown.slice(start + 1, end - 1).trim();
            if (!texCommand.test(source) || /\$|https?:|[A-Za-z]:\\/.test(source)) continue;
            if (/[A-Za-z]{2,}|\p{Script=Han}/u.test(textOutsideTex(source))) continue;
            edits.push({ start, end, value: `$${source}$` });
        }
    }

    if (!edits.length) return markdown;
    const ranges = readMarkdownSourceRanges(markdown, syntaxNodes);
    const protectedRanges = ranges.filter(range => range.type !== 'tableCell').sort((a, b) => a.start - b.start);
    const cells = ranges.filter(range => range.type === 'tableCell');
    let protectedIndex = 0;
    let cellIndex = 0;
    let cursor = 0;
    const parts: string[] = [];
    for (const edit of edits.sort((a, b) => a.start - b.start)) {
        if (edit.start < cursor) continue;
        while (protectedIndex < protectedRanges.length && protectedRanges[protectedIndex]!.end <= edit.start) protectedIndex++;
        if (protectedRanges[protectedIndex] && protectedRanges[protectedIndex]!.start < edit.end) continue;
        while (cellIndex < cells.length && cells[cellIndex]!.end <= edit.start) cellIndex++;
        const cell = cells[cellIndex];
        if (cell && cell.start < edit.end && (edit.start < cell.start || cell.end < edit.end)) continue;
        parts.push(markdown.slice(cursor, edit.start), edit.value);
        cursor = edit.end;
    }
    return parts.length ? parts.join('') + markdown.slice(cursor) : markdown;
}

function displayMarkdown(markdown: string, start: number, end: number, source: string): string {
    const prefix = markdown.slice(markdown.lastIndexOf('\n', start - 1) + 1, start);
    const newline = markdown.indexOf('\n', end);
    const suffix = markdown.slice(end, newline === -1 ? markdown.length : newline);
    const container = /^([ \t>]*)(?:(?:[-+*]|\d{1,9}[.)])[ \t]+)?$/.exec(prefix);
    if (container && prefix.trim() && !suffix.trim()) {
        // Keep the Markdown container prefix when only the delimiters change.
        if (/^[ \t]*\r?\n/.test(source) && /\r?\n[ \t>]*$/.test(source)) return `$$${source}$$`;
        if (!source.trim().includes('\n')) {
            const indent = container[1]!.padEnd(prefix.length);
            return `$$\n${indent}${source.trim()}\n${indent}$$`;
        }
    }
    return `\n\n$$\n${source.trim()}\n$$\n\n`;
}

/** Convert explicit TeX brackets without touching code, existing math or Markdown assets. */
export function normalizeMarkdownLatexDelimiters(markdown: string): string {
    if (!markdown.includes('\\(') && !markdown.includes('\\[')) return markdown;

    const ranges = readMarkdownSourceRanges(markdown, syntaxNodes);
    const cells = ranges.filter(range => range.type === 'tableCell');
    const protectedRanges = ranges.filter(range => range.type !== 'tableCell').sort((a, b) => a.start - b.start);
    let cellIndex = 0;
    let protectedIndex = 0;
    let open: { start: number; closer: ')' | ']' } | undefined;
    let cursor = 0;
    const parts: string[] = [];

    for (const marker of markdown.matchAll(/(\\+)([()[\]])/g)) {
        const [token, slashes, character] = marker;
        if (slashes.length % 2 === 0) continue;
        const end = marker.index + token.length;
        const start = end - 2;
        while (protectedIndex < protectedRanges.length && protectedRanges[protectedIndex]!.end <= start) {
            if (open && open.start < protectedRanges[protectedIndex].end) open = undefined;
            protectedIndex++;
        }
        const protectedRange = protectedRanges[protectedIndex];
        if (protectedRange && protectedRange.start < end) continue;

        if (character === '(' || character === '[') {
            open = { start, closer: character === '(' ? ')' : ']' };
            continue;
        }
        if (!open || open.closer !== character) continue;
        const opening = open.start;
        open = undefined;
        const source = markdown.slice(opening + 2, start);
        if (!source.trim() || (character === ')' && /\n[ \t\r]*\n/.test(source))) continue;

        while (cellIndex < cells.length && cells[cellIndex]!.end <= opening) cellIndex++;
        const cell = cells[cellIndex];
        if (cell && cell.start < end && (opening < cell.start || cell.end < end)) continue;
        const inline = character === ')' || Boolean(cell && cell.start <= opening && end <= cell.end);
        parts.push(markdown.slice(cursor, opening), inline
            ? `$${source.replace(/\s+/g, ' ').trim()}$`
            : displayMarkdown(markdown, opening, end, source));
        cursor = end;
    }

    return parts.length ? parts.join('') + markdown.slice(cursor) : markdown;
}
