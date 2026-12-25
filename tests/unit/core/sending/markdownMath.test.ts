import { describe, expect, it } from 'vitest';
import {
    findLatexCommandToken,
    findMarkdownMathAt,
    scanMarkdownMath,
} from '@/core/sending/markdownMath';

describe('Markdown math authoring contexts', () => {
    it('finds closed inline and display formula ranges', () => {
        expect(scanMarkdownMath('Before $x + y$ and $$\\frac{a}{b}$$.')).toEqual([
            expect.objectContaining({
                kind: 'inline',
                source: 'x + y',
                closed: true,
            }),
            expect.objectContaining({
                kind: 'display',
                source: '\\frac{a}{b}',
                closed: true,
            }),
        ]);
    });

    it('allows multiline display formulas but not multiline inline formulas', () => {
        const ranges = scanMarkdownMath('$$a +\nb$$\n$x\ny$');
        expect(ranges).toHaveLength(1);
        expect(ranges[0]).toMatchObject({ kind: 'display', source: 'a +\nb', closed: true });
    });

    it('ignores escaped dollars, inline code, and fenced code blocks', () => {
        const text = '\\$cash$ `$code$`\n```md\n$fenced$\n```\n$real$';
        expect(scanMarkdownMath(text)).toEqual([
            expect.objectContaining({ kind: 'inline', source: 'real', closed: true }),
        ]);
    });

    it('returns an open formula only when authoring lookup permits it', () => {
        const text = String.raw`Type $\alp`;
        expect(scanMarkdownMath(text)).toEqual([]);
        expect(findMarkdownMathAt(text, text.length, { includeOpen: true })).toMatchObject({
            kind: 'inline',
            source: '\\alp',
            closed: false,
        });
    });

    it('finds a backslash command token only inside a formula environment', () => {
        const inline = String.raw`Outside \alpha and $x + \alp`;
        expect(findLatexCommandToken(inline, inline.length)).toEqual({
            start: inline.lastIndexOf('\\'),
            end: inline.length,
            query: 'alp',
            math: expect.objectContaining({ kind: 'inline', closed: false }),
        });
        expect(findLatexCommandToken(String.raw`Outside \alpha`, 14)).toBeNull();
    });

    it('does not treat a LaTeX line break or @ text as a command trigger', () => {
        expect(findLatexCommandToken(String.raw`$x \\`, 5)).toBeNull();
        expect(findLatexCommandToken('$@fra', 5)).toBeNull();
    });

    it.each(['It costs $12.50 today', 'The price is $5', '价格为$30', 'Cost: $10 and $20', '实付 $1,299.00 美元'])(
        'does not preview a price in ordinary prose: %s', text => {
            expect(findMarkdownMathAt(text, text.length, { includeOpen: true })).toBeNull();
        },
    );

    it.each(['$5', '$2x', '$2 + 3', '$2 y', '$2 dx', '$2 xyz', '$2 sin(x)', '$2 xy + 3', '$2 xy \\alpha',
        '$5$', '$2 \\times 3', '$2 \\text{中文}', '$x + 2$', '结果是 $3.14'])(
        'keeps numeric math available during entry: %s', text => {
            expect(findMarkdownMathAt(text, text.length, { includeOpen: true, includeClosingBoundary: true }))
                .toMatchObject({ kind: 'inline', source: text.slice(text.indexOf('$') + 1).replace(/\$$/, '') });
        },
    );

    it.each(['$x$$y$', 'It costs $12.50, now $y$', '价格 $30，求 $y$', '价格为$30，求$y$', 'unfinished $x + $y$'])(
        'keeps later formulas independent of earlier dollar signs: %s', text => {
            expect(scanMarkdownMath(text).at(-1)?.source).toBe('y');
            expect(findMarkdownMathAt(text, text.length, { includeOpen: true, includeClosingBoundary: true }))
                .toMatchObject({ source: 'y', start: text.lastIndexOf('$y$'), closed: true });
        },
    );

    it('does not scan past a display delimiter or claim a following command outside math', () => {
        const text = 'It costs $12, then $$x+y$$';
        expect(findMarkdownMathAt(text, text.length, { includeOpen: true, includeClosingBoundary: true }))
            .toMatchObject({ source: 'x+y', kind: 'display' });
        const command = '$x + \\alp$';
        const math = findMarkdownMathAt(command, command.length - 1)!;
        expect(findLatexCommandToken(command, command.length - 1, math)?.math).toBe(math);
        expect(findLatexCommandToken(command, command.length, math)).toBeNull();
    });
});
