import { describe, expect, it } from 'vitest';
import { normalizeChatGPTReaderMarkdown } from '@/core/content/chatgptMarkdownCleanup';
import { renderMarkdownForReader } from '@/services/renderer/renderMarkdown';

describe('ChatGPT formulas with plain-text delimiters', () => {
    it('restores standalone bracket lines and math-only parentheses in a reply and table', () => {
        const source = String.raw`### Derivation

Use (\theta) to estimate the angle.

[
\mathbf{x} = \left(\frac{1}{2}\right) \tag{1}
]

| Term | Definition |
| --- | --- |
| (\beta) | ratio (\frac{1}{2}) |

The visual has coefficient (\sin(x) + \alpha).`;
        const markdown = normalizeChatGPTReaderMarkdown(source);
        expect(markdown).toContain('Use $\\theta$ to estimate');
        expect(markdown).toContain(String.raw`| $\beta$ | ratio $\frac{1}{2}$ |`);
        expect(markdown).toContain(String.raw`$\sin(x) + \alpha$`);
        expect(normalizeChatGPTReaderMarkdown(markdown)).toBe(markdown);
        const rendered = renderMarkdownForReader(markdown);
        expect(rendered.atomicUnits.filter(unit => unit.kind === 'display-math')).toHaveLength(1);
        expect(rendered.html).toContain('katex-display');
        expect(rendered.html).toContain('<table');
        expect(rendered.html).not.toContain('katex-error');
    });

    it('keeps literal code, paths, ordinary Markdown and incomplete delimiters', () => {
        const source = [
            'Plain (a+b), note (use \\frac here), and (C:\\theta).',
            'The example is `(\\alpha)` and [label](https://example.com/(\\beta)).',
            '',
            '```tex', '[', '\\frac{1}{2}', ']', '(\\beta)', '```',
            '',
            '[', 'see the appendix', ']',
            '',
            '[', 'Use \\frac in this example.', ']',
            '',
            '[', '\\theta',
        ].join('\n');
        expect(normalizeChatGPTReaderMarkdown(source, { stripMarkdownLinks: false, stripBareUrls: false })).toBe(source);
    });

    it('recovers a bounded equation with only a closing bracket and leaves prose alone', () => {
        const source = [
            '第一个推导。', '',
            '\\eta_{ij} = \\frac{1}{2} \\tag{2}', ']', '',
            'See \\frac in the manual.', ']', '',
            '继续阅读。',
        ].join('\n');
        const markdown = normalizeChatGPTReaderMarkdown(source);
        expect(markdown).toContain('$$\n\\eta_{ij} = \\frac{1}{2} \\tag{2}\n$$');
        expect(markdown).toContain('See \\frac in the manual.\n]');
        const { html } = renderMarkdownForReader(markdown);
        expect(html).toContain('katex-display');
        expect(html).not.toContain('katex-error');
    });

    it('keeps explicit multiline formulas and headings inside their Markdown containers', () => {
        const source = ['> - \\[', '>   \\frac{1}{2}', '>   \\]', '', '## Next section'].join('\n');
        const markdown = normalizeChatGPTReaderMarkdown(source);
        expect(markdown).toContain('> - $$\n>   \\frac{1}{2}\n>   $$');
        const { html } = renderMarkdownForReader(markdown);
        expect(html).toMatch(/<blockquote>[\s\S]*<li class="[^"]*"[\s\S]*katex-display|<blockquote>[\s\S]*<li>[\s\S]*katex-display/);
        expect(html).toContain('Next section');
    });
});
