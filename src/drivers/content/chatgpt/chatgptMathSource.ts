import { extractAuthoritativeLatexSource, normalizeExtractedLatexSource } from '../../../core/latex/extractLatexSource';

const KATEX = '.katex,.katex-display';
const FORMULA = `${KATEX},[data-math-source],[data-math],math,mjx-container`;
const DISPLAY = '[data-math-display="true"],.katex-display,.math-block,math[display="block"],mjx-container[display="true"],mjx-container[display="block"]';
const CODE = 'pre,code,[data-markdown-copy="code-block"],[data-markdown-copy="inline-code"]';

export function readChatGPTMathSource(element: Element): string | null {
    const carrier = element.closest('[data-math-source]');
    let source = carrier?.getAttribute('data-math-source')?.trim() || extractAuthoritativeLatexSource(element);
    // A boolean data-math flag is a host marker, not authoritative TeX.
    if (source && !carrier && /^(true|false)$/i.test(source)
        && element.closest('[data-math]')?.getAttribute('data-math')?.trim() === source) {
        source = element.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim() ?? null;
    }
    if (!source && element.matches('.katex-display')) {
        // Hosts can keep the only TeX attribute on the child of the display
        // wrapper. Borrow it only when the wrapper owns exactly one formula.
        const children = element.querySelectorAll(`:scope > :is(${FORMULA})`);
        if (children.length === 1) source = extractAuthoritativeLatexSource(children[0]!);
    }
    if (!source) return null;
    const latex = normalizeExtractedLatexSource(source);
    if (!latex || latex.length > 10_000 || latex.includes('<script>')) return null;
    return latex;
}

export function isChatGPTMathNode(element: Element): boolean {
    if (!element.matches(FORMULA) || element.closest(CODE)) return false;
    const parent = element.parentElement?.closest(FORMULA);
    if (parent && (parent.matches(KATEX) || readChatGPTMathSource(parent))) return false;
    return element.matches(KATEX) || readChatGPTMathSource(element) !== null;
}

export function isChatGPTDisplayMath(element: Element): boolean {
    if (element.closest(DISPLAY) || element.firstElementChild?.matches('.katex-display')) return true;
    const source = element.closest('[data-math-source],[data-math]');
    const raw = (source?.getAttribute('data-math-source') ?? source?.getAttribute('data-math'))?.trim();
    return Boolean((raw?.startsWith('\\[') && raw.endsWith('\\]')) || (raw?.startsWith('$$') && raw.endsWith('$$')));
}

export function isChatGPTMathOnlyBlock(element: Element): boolean {
    const formula = element.firstElementChild;
    return !!formula && element.childElementCount === 1
        && !Array.from(element.childNodes).some(node => node.nodeType === 3 && node.textContent?.trim())
        && isChatGPTMathNode(formula) && readChatGPTMathSource(formula) !== null;
}
