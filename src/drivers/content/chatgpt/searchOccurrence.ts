type SearchOccurrence = Readonly<{ sourceText: string; start: number; end: number }>;
type TextChunk = Readonly<{ start: number; end: number; node: Text }>;
type TextIndex = { text: string; starts: number[]; ends: number[] };

const MAX_TEXT_LENGTH = 1_000_000;
const MAX_NODES = 20_000;
const CONTEXT_LENGTH = 32;
const EXCLUDED = 'script,style,noscript,template,button,input,textarea,select,option,svg,canvas,iframe,math,.katex,.katex-display,.MathJax,.sr-only,[hidden],[aria-hidden="true"],[role="button"],[role="img"],[data-aimd-role],[data-aimd-unit-kind="inline-math"],[data-aimd-unit-kind="display-math"]';
const BLOCK = 'address,article,aside,blockquote,dd,div,dl,dt,figcaption,figure,footer,h1,h2,h3,h4,h5,h6,header,li,main,nav,ol,p,pre,section,table,tbody,td,tfoot,th,thead,tr,ul';

function isUtf16Boundary(text: string, offset: number): boolean {
    if (offset <= 0 || offset >= text.length) return true;
    const previous = text.charCodeAt(offset - 1), next = text.charCodeAt(offset);
    return !(previous >= 0xd800 && previous <= 0xdbff && next >= 0xdc00 && next <= 0xdfff);
}

/** Keep an offset map because lowercase and whitespace normalization can change length. */
function indexText(raw: string): TextIndex {
    const chars: string[] = [], starts: number[] = [], ends: number[] = [];
    for (let offset = 0; offset < raw.length;) {
        const cp = raw.codePointAt(offset)!;
        const value = String.fromCodePoint(cp);
        const end = offset + value.length;
        if (/\s/u.test(value)) {
            if (chars.length && chars[chars.length - 1] !== ' ') {
                chars.push(' '); starts.push(offset); ends.push(end);
            } else if (chars[chars.length - 1] === ' ') {
                ends[ends.length - 1] = end;
            }
        } else {
            const folded = value.toLocaleLowerCase();
            for (let index = 0; index < folded.length; index++) {
                chars.push(folded[index]!); starts.push(offset); ends.push(end);
            }
        }
        offset = end;
    }
    if (chars[chars.length - 1] === ' ') { chars.pop(); starts.pop(); ends.pop(); }
    return { text: chars.join(''), starts, ends };
}

function readVisibleText(root: HTMLElement): { text: string; chunks: TextChunk[] } | null {
    const chunks: TextChunk[] = [];
    const pieces: string[] = [];
    let length = 0, visited = 0;
    const appendGap = () => { if (length > 0) { pieces.push(' '); length++; } };
    const stack: Array<{ node: Node; exit: boolean }> = [{ node: root, exit: false }];
    while (stack.length) {
        const { node, exit } = stack.pop()!;
        if (exit) { appendGap(); continue; }
        if (++visited > MAX_NODES || length > MAX_TEXT_LENGTH) return null;
        if (node.nodeType === Node.TEXT_NODE) {
            const text = node as Text;
            if (text.data) { chunks.push({ start: length, end: length + text.length, node: text }); pieces.push(text.data); length += text.length; }
            continue;
        }
        if (!(node instanceof Element)) continue;
        if (node.matches(EXCLUDED)) continue;
        const view = node.ownerDocument.defaultView;
        if (view) {
            const style = view.getComputedStyle(node);
            if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse' || style.contentVisibility === 'hidden' || style.opacity === '0') continue;
        }
        if (node.tagName === 'BR') { appendGap(); continue; }
        const block = node !== root && node.matches(BLOCK);
        if (block) { appendGap(); stack.push({ node, exit: true }); }
        for (let index = node.childNodes.length - 1; index >= 0; index--) stack.push({ node: node.childNodes[index]!, exit: false });
    }
    return length <= MAX_TEXT_LENGTH ? { text: pieces.join(''), chunks } : null;
}

function findChunk(chunks: readonly TextChunk[], offset: number): TextChunk | null {
    let low = 0, high = chunks.length - 1;
    while (low <= high) {
        const middle = (low + high) >>> 1;
        const chunk = chunks[middle]!;
        if (offset < chunk.start) high = middle - 1;
        else if (offset >= chunk.end) low = middle + 1;
        else return chunk;
    }
    return null;
}

/**
 * Resolve only when the mounted message proves the specific source occurrence.
 * Source offsets are UTF-16 code-unit offsets, not rendered DOM offsets.
 */
export function resolveChatGPTSearchOccurrence(root: HTMLElement, input: SearchOccurrence): Range | null {
    const { sourceText, start, end } = input;
    if (typeof sourceText !== 'string' || sourceText.length > MAX_TEXT_LENGTH || !Number.isInteger(start) || !Number.isInteger(end)
        || start < 0 || end <= start || end > sourceText.length || !isUtf16Boundary(sourceText, start) || !isUtf16Boundary(sourceText, end)) return null;
    const visible = readVisibleText(root);
    if (!visible) return null;
    const source = indexText(sourceText), rendered = indexText(visible.text);
    const sourceStart = source.ends.findIndex(value => value > start);
    if (sourceStart < 0 || source.starts[sourceStart] !== start) return null;
    let sourceEnd = sourceStart;
    while (sourceEnd < source.text.length && source.starts[sourceEnd]! < end) sourceEnd++;
    if (sourceEnd <= sourceStart || source.ends[sourceEnd - 1] !== end) return null;
    const needle = source.text.slice(sourceStart, sourceEnd);
    if (!needle.trim()) return null;
    let renderedStart = -1;
    if (source.text === rendered.text) {
        renderedStart = sourceStart;
    } else {
        const prefix = source.text.slice(Math.max(0, sourceStart - CONTEXT_LENGTH), sourceStart);
        const suffix = source.text.slice(sourceEnd, sourceEnd + CONTEXT_LENGTH);
        if ((prefix + suffix).replace(/\s/gu, '').length < 4) return null;
        const findUniqueContext = (text: string): number | null => {
            let from = 0, found: number | null = null;
            while (from <= text.length) {
                const candidate = text.indexOf(needle, from);
                if (candidate < 0) break;
                if ((!prefix || text.slice(Math.max(0, candidate - prefix.length), candidate) === prefix)
                    && (!suffix || text.slice(candidate + needle.length, candidate + needle.length + suffix.length) === suffix)) {
                    if (found !== null) return null;
                    found = candidate;
                }
                from = candidate + 1;
            }
            return found;
        };
        // The same context must identify this occurrence in both versions.
        // Otherwise an omitted duplicate could be mistaken for the surviving one.
        if (findUniqueContext(source.text) !== sourceStart) return null;
        const match = findUniqueContext(rendered.text);
        if (match === null) return null;
        renderedStart = match;
    }
    const rawStart = rendered.starts[renderedStart], rawEnd = rendered.ends[renderedStart + needle.length - 1];
    if (rawStart === undefined || rawEnd === undefined || rawEnd <= rawStart) return null;
    const first = findChunk(visible.chunks, rawStart), last = findChunk(visible.chunks, rawEnd - 1);
    if (!first || !last) return null;
    try {
        const range = root.ownerDocument.createRange();
        range.setStart(first.node, rawStart - first.start);
        range.setEnd(last.node, rawEnd - last.start);
        return indexText(range.toString()).text === needle ? range : null;
    } catch {
        return null;
    }
}
