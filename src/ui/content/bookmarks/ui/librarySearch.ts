import type { Bookmark } from '../../../../core/bookmarks/types';

// The bookmark and mark filters use different case rules. Keep their respective
// semantics, including expansions such as U+0130, when mapping back to saved text.
const foldBookmark = (s: string) => s.toLowerCase();
const foldMark = (s: string) => s.toLocaleLowerCase();

/** Hold only explicit composition sessions. Some IMEs send a lone composing input. */
export function bindLibrarySearch(input: HTMLInputElement, commit: (query: string) => void, guarded: readonly HTMLElement[]): () => void {
    let composing = false;
    let previous = '';
    let committed: string | undefined;
    const block = (event: Event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
    };
    const reset = () => {
        if (composing) for (const root of guarded) root.removeEventListener('click', block, true);
        composing = false;
        committed = undefined;
    };
    const finish = () => {
        if (!composing) return;
        reset();
        committed = input.value;
        if (committed !== previous) commit(committed);
    };
    input.addEventListener('compositionstart', () => {
        if (composing) return;
        previous = input.value;
        composing = true;
        // The displayed rows still belong to the previous filter.
        for (const root of guarded) root.addEventListener('click', block, true);
    });
    input.addEventListener('compositionend', finish);
    input.addEventListener('blur', () => { finish(); reset(); });
    input.addEventListener('input', event => {
        event.stopPropagation();
        if (composing) return;
        const duplicate = committed === input.value;
        committed = undefined;
        if (!duplicate) commit(input.value);
    });
    return reset;
}

function originalOffsets(text: string, start: number, end: number, fold: (value: string) => string) {
    let original = 0, folded = 0, from = 0;
    for (const point of text) {
        if (folded <= start) from = original;
        original += point.length;
        folded += fold(point).length;
        if (folded >= end) break;
    }
    return [from, original] as const;
}

function boundary(text: string, offset: number): number {
    return /[\uDC00-\uDFFF]/.test(text.charAt(offset)) ? offset - 1 : offset;
}

/** Only excerpt visible rows. Keep the actual bookmark, comment and quote intact. */
function showMatch(target: HTMLElement, text: string, needle: string, fold: (value: string) => string): boolean {
    if (!needle) return false;
    const folded = fold(text);
    const index = folded.indexOf(needle);
    if (index < 0) return false;
    const [start, end] = folded.length === text.length
        ? [index, index + needle.length]
        : originalOffsets(text, index, index + needle.length, fold);
    // Leave room for the hit beside the disclosure and count on narrow screens.
    const left = boundary(text, Math.max(0, start - 5));
    const right = boundary(text, Math.min(text.length, end + 120));
    const mark = target.ownerDocument.createElement('mark');
    mark.textContent = text.slice(start, end);
    target.classList.add('library-match');
    target.replaceChildren(
        (left ? '…' : '') + text.slice(left, start),
        mark,
        text.slice(end, right) + (right < text.length ? '…' : ''),
    );
    return true;
}

export function renderLibraryMatch(target: HTMLElement, text: string, query: string): void {
    if (showMatch(target, text, foldMark(query.trim()), foldMark)) return;
    target.classList.remove('library-match');
    target.textContent = text;
}

export function renderBookmarkMatch(title: HTMLElement, excerpt: HTMLElement, record: Bookmark, query: string): void {
    const needle = foldBookmark(query.trim());
    if (!showMatch(title, record.title, needle, foldBookmark)) title.textContent = record.title;
    if (needle) {
        for (const text of [record.aiResponse, record.userMessage, record.url]) {
            if (text && showMatch(excerpt, text, needle, foldBookmark)) return;
        }
    }
    const text = record.aiResponse || record.userMessage || record.url;
    excerpt.textContent = text.slice(0, boundary(text, 240));
}
