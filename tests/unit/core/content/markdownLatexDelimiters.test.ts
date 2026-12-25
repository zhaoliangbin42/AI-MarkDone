import { describe, expect, it } from 'vitest';

import { normalizeMarkdownLatexDelimiters } from '@/core/content/markdownLatexDelimiters';

describe('normalizeMarkdownLatexDelimiters', () => {
    it('keeps quoted display math in its block quote and keeps a formula inside a GFM cell', () => {
        const quote = [String.raw`> \[`, String.raw`> \frac{a}{b}`, String.raw`> \]`].join('\n');
        const table = ['| Formula | Text |', '| --- | --- |', String.raw`| \[x+1\] | Example |`].join('\n');
        expect(normalizeMarkdownLatexDelimiters(`${quote}\n\n${table}`)).toBe([
            '> $$', String.raw`> \frac{a}{b}`, '> $$', '',
            '| Formula | Text |', '| --- | --- |', '| $x+1$ | Example |',
        ].join('\n'));
    });

    it('leaves existing math, escaped examples and link destinations intact', () => {
        const canonical = String.raw`$\text{\(already math\)}$`;
        const escaped = String.raw`\\(literal\\)`;
        const link = String.raw`[Given \(x\)](https://example.test/\(name\))`;
        expect(normalizeMarkdownLatexDelimiters(`${canonical} ${escaped} ${link}`))
            .toBe(`${canonical} ${escaped} ` + String.raw`[Given $x$](https://example.test/\(name\))`);
    });

    it('recovers after an unfinished opener without consuming intervening code or a later formula', () => {
        const unfinished = String.raw`An unfinished display \[`;
        const code = ['~~~latex', String.raw`\[keep\]`, '~~~'].join('\n');
        const after = String.raw`An unmatched \] and proper \(\beta\).`;
        expect(normalizeMarkdownLatexDelimiters(`${unfinished}\n\n${code}\n\n${after}`))
            .toBe(`${unfinished}\n\n${code}\n\n` + String.raw`An unmatched \] and proper $\beta$.`);
        expect(normalizeMarkdownLatexDelimiters(String.raw`Unfinished \[ followed by \(\alpha\).`))
            .toBe(String.raw`Unfinished \[ followed by $\alpha$.`);
    });
});
