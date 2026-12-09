import { unified } from 'unified';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';

export const FORMULA_SOURCE_FORMATS = [
    'markdown-dollar',
    'latex-brackets',
    'raw',
    'equation',
    'equation-star',
] as const;

export type FormulaSourceFormat = typeof FORMULA_SOURCE_FORMATS[number];

export const DEFAULT_FORMULA_SOURCE_FORMAT: FormulaSourceFormat = 'markdown-dollar';

type MarkdownAstNode = {
    type?: string;
    value?: string;
    position?: {
        start?: { offset?: number };
        end?: { offset?: number };
    };
    children?: MarkdownAstNode[];
};

type FormulaFormatOptions = {
    forceInline?: boolean;
};

export function normalizeFormulaSourceFormat(value: unknown): FormulaSourceFormat {
    return FORMULA_SOURCE_FORMATS.includes(value as FormulaSourceFormat)
        ? value as FormulaSourceFormat
        : DEFAULT_FORMULA_SOURCE_FORMAT;
}

function normalizeInlineMathContent(value: string): string {
    return value.replace(/\r\n?/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeDisplayMathContent(value: string): string {
    return value.replace(/\r\n?/g, '\n').replace(/\n\s*\n/g, '\n').trim();
}

export function formatFormulaSource(
    source: string,
    displayMode: boolean,
    format: FormulaSourceFormat,
    options: FormulaFormatOptions = {},
): string {
    const normalizedFormat = normalizeFormulaSourceFormat(format);
    const shouldUseInline = options.forceInline || !displayMode;
    const content = shouldUseInline
        ? normalizeInlineMathContent(source)
        : normalizeDisplayMathContent(source);

    if (!content) return '';

    if (shouldUseInline) {
        if (normalizedFormat === 'raw') return content;
        if (normalizedFormat === 'markdown-dollar') return `$${content}$`;
        return `\\(${content}\\)`;
    }

    switch (normalizedFormat) {
        case 'latex-brackets':
            return `\\[\n${content}\n\\]`;
        case 'raw':
            return content;
        case 'equation':
            return `\\begin{equation}\n${content}\n\\end{equation}`;
        case 'equation-star':
            return `\\begin{equation*}\n${content}\n\\end{equation*}`;
        case 'markdown-dollar':
        default:
            return `$$\n${content}\n$$`;
    }
}

function visitMarkdownAst(
    node: MarkdownAstNode,
    ancestors: MarkdownAstNode[],
    visitor: (node: MarkdownAstNode, ancestors: MarkdownAstNode[]) => void,
): void {
    visitor(node, ancestors);
    if (!node.children?.length) return;
    ancestors.push(node);
    for (const child of node.children) visitMarkdownAst(child, ancestors, visitor);
    ancestors.pop();
}

function isInsideTable(ancestors: MarkdownAstNode[]): boolean {
    return ancestors.some((ancestor) => (
        ancestor.type === 'table'
        || ancestor.type === 'tableRow'
        || ancestor.type === 'tableCell'
    ));
}

function continueDisplayFormula(source: string, formatted: string): string | null {
    const lastLineStart = source.lastIndexOf('\n');
    if (lastLineStart < 0) return null;
    const opening = /^\${2,}/.exec(source)?.[0];
    const closing = /^([ \t>]*)(\${2,})[ \t\r]*$/.exec(source.slice(lastLineStart + 1));
    if (!opening || !closing || closing[2].length < opening.length) return null;
    // The closing fence proves the actual continuation of the quote/list.
    return formatted.replace(/\n/g, `\n${closing[1]}`);
}

export function rewriteMarkdownFormulaSources(markdown: string, format: FormulaSourceFormat): string {
    if (!markdown || !markdown.includes('$')) return markdown;
    try {
        const normalizedFormat = normalizeFormulaSourceFormat(format);
        const tree = unified().use(remarkParse).use(remarkGfm).use(remarkMath).parse(markdown || '') as MarkdownAstNode;
        const replacements: Array<{ start: number; end: number; value: string }> = [];

        visitMarkdownAst(tree, [], (node, ancestors) => {
            const start = node.position?.start?.offset;
            const end = node.position?.end?.offset;
            if (typeof start !== 'number' || typeof end !== 'number' || end <= start) return;
            if (typeof node.value !== 'string' || (node.type !== 'math' && node.type !== 'inlineMath')) return;
            const display = node.type === 'math';
            const formatted = formatFormulaSource(node.value, display, normalizedFormat, { forceInline: isInsideTable(ancestors) });
            if (!formatted) return;
            const inContainer = display && ancestors.some(ancestor => ancestor.type === 'blockquote' || ancestor.type === 'listItem');
            const value = inContainer ? continueDisplayFormula(markdown.slice(start, end), formatted) : formatted;
            if (value !== null) replacements.push({ start, end, value });
        });

        let result = markdown;
        replacements
            .sort((a, b) => b.start - a.start)
            .forEach((replacement) => {
                result = result.slice(0, replacement.start) + replacement.value + result.slice(replacement.end);
            });
        return result;
    } catch {
        return markdown;
    }
}
