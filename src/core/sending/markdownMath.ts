export type MarkdownMathKind = 'inline' | 'display';

export type MarkdownMathRange = {
    kind: MarkdownMathKind;
    delimiter: '$' | '$$';
    start: number;
    end: number;
    contentStart: number;
    contentEnd: number;
    source: string;
    closed: boolean;
};

export type LatexCommandToken = {
    start: number;
    end: number;
    query: string;
    math: MarkdownMathRange;
};

function isEscaped(text: string, index: number): boolean {
    let slashes = 0;
    for (let cursor = index - 1; cursor >= 0 && text[cursor] === '\\'; cursor -= 1) slashes += 1;
    return slashes % 2 === 1;
}

function markRange(mask: Uint8Array, start: number, end: number): void {
    mask.fill(1, Math.max(0, start), Math.min(mask.length, end));
}

function createCodeMask(text: string): Uint8Array {
    const mask = new Uint8Array(text.length);
    let lineStart = 0;
    let fence: { marker: '`' | '~'; length: number } | null = null;

    while (lineStart <= text.length) {
        const newline = text.indexOf('\n', lineStart);
        const lineEnd = newline === -1 ? text.length : newline;
        const line = text.slice(lineStart, lineEnd);
        const fenceMatch = /^[\t ]{0,3}(`{3,}|~{3,})/.exec(line);
        if (fence) {
            markRange(mask, lineStart, newline === -1 ? lineEnd : lineEnd + 1);
            if (
                fenceMatch
                && fenceMatch[1][0] === fence.marker
                && fenceMatch[1].length >= fence.length
            ) fence = null;
        } else if (fenceMatch) {
            fence = {
                marker: fenceMatch[1][0] as '`' | '~',
                length: fenceMatch[1].length,
            };
            markRange(mask, lineStart, newline === -1 ? lineEnd : lineEnd + 1);
        } else {
            let cursor = lineStart;
            while (cursor < lineEnd) {
                if (text[cursor] !== '`' || isEscaped(text, cursor)) {
                    cursor += 1;
                    continue;
                }
                let runEnd = cursor + 1;
                while (runEnd < lineEnd && text[runEnd] === '`') runEnd += 1;
                const marker = text.slice(cursor, runEnd);
                const close = text.indexOf(marker, runEnd);
                const closeInLine = close >= runEnd && close < lineEnd;
                const maskedEnd = closeInLine ? close + marker.length : lineEnd;
                markRange(mask, cursor, maskedEnd);
                cursor = maskedEnd;
            }
        }
        if (newline === -1) break;
        lineStart = newline + 1;
    }
    return mask;
}

function canOpenInline(text: string, index: number): boolean {
    const next = text[index + 1] ?? '';
    return Boolean(next) && next !== '$' && !/\s/.test(next);
}

function canCloseInline(text: string, index: number): boolean {
    const previous = text[index - 1] ?? '';
    return Boolean(previous) && previous !== '$' && !/\s/.test(previous);
}

/** A second inline opener also ends the previous unfinished edit. Otherwise
 * an earlier price or typo can capture every later formula on the same line. */
function findMathBoundary(
    text: string,
    mask: Uint8Array,
    from: number,
    kind: MarkdownMathKind,
): number {
    for (let cursor = from; cursor < text.length; cursor += 1) {
        if (kind === 'inline' && text[cursor] === '\n') return cursor;
        if (mask[cursor] || text[cursor] !== '$' || isEscaped(text, cursor)) continue;
        if (kind === 'display') {
            if (text[cursor + 1] === '$' && !mask[cursor + 1]) return cursor;
            continue;
        }
        return cursor;
    }
    return text.length;
}

function looksLikePrice(text: string, start: number, source: string, closed: boolean): boolean {
    // A number alone may be a formula under construction. Only suppress it
    // when there is evidence of a price, and preserve explicit $5$ math.
    const amount = /^\d+(?:,\d{3})*(?:\.\d+)?/.exec(source);
    if (!amount) return false;
    const tail = source.slice(amount[0].length);
    if (!closed && (/^\s+[a-z]{4,}[a-z\s,.!?]*$/i.test(tail) || /^\s*(?:美元|美金)/.test(tail))) return true;
    // Chinese prose may have no space before the next opening dollar.
    const nextOpener = /^[，。！？]\p{Script=Han}+$/u.test(tail) && canOpenInline(text, start + source.length + 1);
    if (!nextOpener && (closed || !/^[\s.,，。!?！？]*$/.test(tail))) return false;
    const preceding = text.slice(Math.max(0, start - 40), start);
    return /(?:\b(?:usd|costs?|price|paid|pay)(?: is)?|(?:价格|售价|费用|实付|支付|花费)(?:为|是)?|\$\d[\d,.]*\s*(?:and|or|to|至|和|到|[-–—]))[ \t:：]*$/i.test(preceding);
}

function collectMarkdownMath(text: string, includeOpen: boolean, until = text.length): MarkdownMathRange[] {
    const mask = createCodeMask(text);
    const ranges: MarkdownMathRange[] = [];
    for (let cursor = 0; cursor < until; cursor += 1) {
        if (mask[cursor] || text[cursor] !== '$' || isEscaped(text, cursor)) continue;
        const display = text[cursor + 1] === '$' && !mask[cursor + 1];
        if (!display && !canOpenInline(text, cursor)) continue;
        const kind: MarkdownMathKind = display ? 'display' : 'inline';
        const delimiter = display ? '$$' : '$';
        const contentStart = cursor + delimiter.length;
        const boundary = findMathBoundary(text, mask, contentStart, kind);
        const closed = text[boundary] === '$' && (display || canCloseInline(text, boundary));
        if (!closed && !includeOpen) continue;
        const end = closed ? boundary + delimiter.length : boundary;
        const source = text.slice(contentStart, boundary);
        if (!display && looksLikePrice(text, cursor, source, closed)) continue;
        ranges.push({
            kind,
            delimiter,
            start: cursor,
            end,
            contentStart,
            contentEnd: boundary,
            source,
            closed,
        });
        cursor = Math.max(cursor, end - 1);
    }
    return ranges;
}

export function scanMarkdownMath(text: string): MarkdownMathRange[] {
    return collectMarkdownMath(text, false);
}

export function findMarkdownMathAt(
    text: string,
    index: number,
    options: { includeOpen?: boolean; includeClosingBoundary?: boolean } = {},
): MarkdownMathRange | null {
    const position = Math.max(0, Math.min(text.length, Math.floor(index)));
    return collectMarkdownMath(text, Boolean(options.includeOpen), position).find((range) => (
        (position >= range.contentStart && position <= range.contentEnd)
        || (options.includeClosingBoundary && range.closed && position === range.end)
    )) ?? null;
}

export function findLatexCommandToken(text: string, cursor: number, range?: MarkdownMathRange): LatexCommandToken | null {
    const end = Math.max(0, Math.min(text.length, Math.floor(cursor)));
    const math = range ?? findMarkdownMathAt(text, end, { includeOpen: true });
    if (!math || end < math.contentStart || end > math.contentEnd) return null;
    const prefix = text.slice(math.contentStart, end);
    const match = /(^|[^\\])\\([A-Za-z]*)$/.exec(prefix);
    if (!match) return null;
    const start = math.contentStart + (match.index ?? 0) + match[1].length;
    if (text[start - 1] === '\\') return null;
    return {
        start,
        end,
        query: match[2],
        math,
    };
}
