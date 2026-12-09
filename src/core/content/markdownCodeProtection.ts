import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';

type MarkdownNode = {
    type?: string;
    position?: { start?: { offset?: number }; end?: { offset?: number } };
    children?: MarkdownNode[];
};

const processor = unified().use(remarkParse).use(remarkGfm).use(remarkMath);

type MarkdownSourceRange = { type: string; start: number; end: number };

export function readMarkdownSourceRanges(markdown: string, types: ReadonlySet<string>): MarkdownSourceRange[] {
    const ranges: MarkdownSourceRange[] = [];
    const visit = (node: MarkdownNode): void => {
        const type = node.type;
        const start = node.position?.start?.offset;
        const end = node.position?.end?.offset;
        if (type && types.has(type) && start !== undefined && end !== undefined && end > start) {
            // A link label is normal Markdown. Only its destination and title are literal.
            const labelEnd = type === 'link' ? node.children?.[node.children.length - 1]?.position?.end?.offset : undefined;
            ranges.push({ type, start: labelEnd ?? start, end });
        }
        node.children?.forEach(visit);
    };
    visit(processor.parse(markdown) as MarkdownNode);
    return ranges;
}

const codeNodeTypes = new Set(['code', 'inlineCode']);

/** Source spans protect code delimiters and whitespace without interpreting its contents. */
export function protectMarkdownCode(markdown: string): { masked: string; withoutCode: string; codeBlockCount: number; restore: (value: string) => string } {
    const ranges = readMarkdownSourceRanges(markdown, codeNodeTypes);
    const codeBlockCount = ranges.filter(range => range.type === 'code').length;
    let prefix = '\uE000AIMD_CODE_';
    while (markdown.includes(prefix)) prefix += '_';
    const suffix = '\uE001';
    const protectedCode: string[] = [];
    let masked = markdown;
    for (const { start, end } of ranges.sort((left, right) => right.start - left.start)) {
        const index = protectedCode.push(markdown.slice(start, end)) - 1;
        masked = `${masked.slice(0, start)}${prefix}${index}${suffix}${masked.slice(end)}`;
    }
    return {
        masked,
        withoutCode: masked.replace(new RegExp(`${prefix}\\d+${suffix}`, 'g'), ''),
        codeBlockCount,
        restore: (value) => value.replace(new RegExp(`${prefix}(\\d+)${suffix}`, 'g'),
            (_match, index: string) => protectedCode[Number(index)]!),
    };
}

export function normalizeMarkdownWhitespace(markdown: string): string {
    const code = protectMarkdownCode(markdown);
    return code.restore(code.masked.replace(/\n{3,}/g, '\n\n').trim());
}
