import type { Rule, RuleContext } from '../../core/Rule';
import { readMarkdownSourceRanges } from '../../../../core/content/markdownCodeProtection';

const mathRanges = new Set(['inlineMath', 'math']);

function escapeFormulaPipes(formula: string): string {
    let depth = 0;
    let textDepth = 0;
    const tokens = /(\\verb\*?([^A-Za-z\s])[^\r\n]*?\2)|(\\(?:text(?:normal|rm|md|sf|bf|up|it|tt)?|mbox)\s*\{)|\\[\s\S]|[{}|]/g;
    return formula.replace(tokens, (token, verbatim: string | undefined, _delimiter: string, text: string | undefined) => {
        if (verbatim) return token.replace(/\|/g, '\\|');
        if (token === '{' || text) {
            depth++;
            if (text && !textDepth) textDepth = depth;
        } else if (token === '}') {
            if (depth === textDepth) textDepth = 0;
            depth--;
        } else if (token === '|') {
            return textDepth ? '\\textbar{}' : '\\vert ';
        }
        return token;
    });
}

function escapeTablePipes(cell: string): string {
    if (!cell.includes('|')) return cell;
    const formulas = cell.includes('$') ? readMarkdownSourceRanges(cell, mathRanges) : [];
    const parts: string[] = [];
    let cursor = 0;
    for (const { start, end } of formulas) {
        parts.push(cell.slice(cursor, start).replace(/\|/g, '\\|'));
        // GFM keeps an existing TeX \| in math. Doubling its backslash splits
        // the cell, while adding one to a bare bar changes it into a norm.
        parts.push(escapeFormulaPipes(cell.slice(start, end)));
        cursor = end;
    }
    parts.push(cell.slice(cursor).replace(/\|/g, '\\|'));
    return parts.join('');
}

export function createTableRule(): Rule {
    return {
        name: 'table',
        filter: ['table'],
        priority: 4,
        replacement: (_content, node, context) => {
            const table = node as HTMLTableElement;
            const rows = extractTableRows(table, context);
            if (rows.length === 0) return '';

            const hasHeader = detectHeader(table);
            const headerRow = hasHeader ? rows[0] : null;
            const dataRows = hasHeader ? rows.slice(1) : rows;
            const columnCount = rows[0].length;
            const alignments = detectAlignments(table, columnCount);

            let markdown = '';
            if (headerRow) {
                markdown += '| ' + headerRow.map((cell) => cell.trim()).join(' | ') + ' |\n';
            } else if (dataRows.length > 0) {
                markdown += '| ' + Array(columnCount).fill('').join(' | ') + ' |\n';
            }

            markdown +=
                '| ' +
                alignments
                    .map((align) => {
                        switch (align) {
                            case 'left':
                                return ':---';
                            case 'center':
                                return ':---:';
                            case 'right':
                                return '---:';
                            default:
                                return '---';
                        }
                    })
                    .join(' | ') +
                ' |\n';

            dataRows.forEach((row) => {
                while (row.length < columnCount) row.push('');
                markdown += '| ' + row.map((cell) => cell.trim()).join(' | ') + ' |\n';
            });

            return markdown + '\n';
        },
    };
}

function extractTableRows(table: HTMLTableElement, context: RuleContext): string[][] {
    const rows: string[][] = [];
    const allRows = table.querySelectorAll('tr');
    allRows.forEach((tr) => {
        const cells: string[] = [];
        tr.querySelectorAll('th, td').forEach((cell) => {
            let cellText = renderTableCell(cell as HTMLElement, context);
            cellText = escapeTablePipes(cellText);
            cellText = cellText.replace(/\s*\n+\s*/g, ' ');
            cells.push(cellText);
        });
        if (cells.length > 0) rows.push(cells);
    });
    return rows;
}

function renderTableCell(cell: HTMLElement, context: RuleContext): string {
    const parts = Array.from(cell.childNodes).map((child) => renderTableCellNode(child, context));
    return parts.join('').trim();
}

function renderTableCellNode(node: Node, context: RuleContext): string {
    if (node.nodeType === Node.ELEMENT_NODE) {
        const element = node as HTMLElement;
        if (context.adapter.isMathNode(element)) {
            const result = context.adapter.extractLatex(element);
            if (result?.latex) return `$${result.latex}$`;
        }
    }
    return context.processChildren(node);
}

function detectHeader(table: HTMLTableElement): boolean {
    if (table.querySelector('thead')) return true;
    const firstRow = table.querySelector('tr');
    return Boolean(firstRow && firstRow.querySelector('th'));
}

function detectAlignments(
    table: HTMLTableElement,
    columnCount: number
): Array<'left' | 'center' | 'right' | 'default'> {
    const firstRow = table.querySelector('tr');
    if (!firstRow) return Array(columnCount).fill('default');
    const cells = firstRow.querySelectorAll('th, td');
    const alignments: Array<'left' | 'center' | 'right' | 'default'> = [];
    for (let i = 0; i < columnCount; i++) {
        if (i < cells.length) alignments.push(detectCellAlignment(cells[i] as HTMLElement));
        else alignments.push('default');
    }
    return alignments;
}

function detectCellAlignment(cell: HTMLElement): 'left' | 'center' | 'right' | 'default' {
    const textAlign = cell.style.textAlign;
    if (textAlign === 'center') return 'center';
    if (textAlign === 'right') return 'right';
    if (textAlign === 'left') return 'left';

    const computedStyle = window.getComputedStyle(cell);
    const computedAlign = computedStyle.textAlign;
    if (computedAlign === 'center') return 'center';
    if (computedAlign === 'right') return 'right';

    const alignAttr = cell.getAttribute('align');
    if (alignAttr === 'center') return 'center';
    if (alignAttr === 'right') return 'right';
    if (alignAttr === 'left') return 'left';

    return 'default';
}
