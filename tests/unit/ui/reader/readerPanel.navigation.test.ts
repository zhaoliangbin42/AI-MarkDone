import { afterEach, describe, expect, it, vi } from 'vitest';

import { ReaderPanel } from '@/ui/content/reader/ReaderPanel';

function setClipboardMock() {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
    });
    return { writeText };
}

describe('ReaderPanel navigation', () => {
    afterEach(() => {
        document.querySelector('#aimd-reader-panel-host')?.remove();
    });

    it('jumps by number, ignores IME and rejects invalid page numbers', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show(Array.from({ length: 40 }, (_, i) => ({ id: String(i), userPrompt: `Q${i}`, content: `Answer ${i}` })), 0, 'light');
            const shadow = document.querySelector('#aimd-reader-panel-host')!.shadowRoot!;
            const input = () => shadow.querySelector<HTMLInputElement>('[data-role="reader-page-input"]')!;
            expect(input()).not.toBeNull();
            input().value = '25';
            input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, isComposing: true }));
            expect(shadow.querySelector('.reader-header-page')?.textContent).toBe('1/40');
            input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
            await vi.waitFor(() => expect(shadow.querySelector('.reader-header-page')?.textContent).toBe('25/40'));
            for (const value of ['', '0', '41', '2.5', 'abc']) {
                input().value = value;
                input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
                expect(shadow.querySelector('.reader-header-page')?.textContent).toBe('25/40');
            }
        } finally { panel.hide(); }
    });

    it('expands the folded pager from its real hover trigger and jumps with the same preview nodes', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show(Array.from({ length: 40 }, (_, i) => ({ id: String(i), userPrompt: `Q${i}`, content: `Answer ${i}` })), 0, 'light');
            const shadow = document.querySelector('#aimd-reader-panel-host')!.shadowRoot!;
            shadow.querySelector('.reader-footer__center')!.dispatchEvent(new Event('pointerenter'));
            const pages = shadow.querySelectorAll<HTMLButtonElement>('.reader-pages .reader-dot');
            expect(pages).toHaveLength(40);
            expect(pages[24].dataset.tooltip).toBe('Q24');
            pages[24].dispatchEvent(new Event('pointerdown', { bubbles: true }));
            pages[24].click();
            await vi.waitFor(() => expect(shadow.querySelector('.reader-header-page')?.textContent).toBe('25/40'));
        } finally { panel.hide(); }
    });

    it('anchors the expanded grid to the whole footer when compact controls span rows', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show(Array.from({ length: 40 }, (_, i) => ({ id: String(i), userPrompt: 'Question', content: 'Answer' })), 0, 'light');
            const shadow = document.querySelector('#aimd-reader-panel-host')!.shadowRoot!;
            const pager = shadow.querySelector<HTMLElement>('.reader-footer__center')!;
            const footer = shadow.querySelector<HTMLElement>('.reader-footer')!;
            const header = shadow.querySelector<HTMLElement>('.panel-header')!;
            vi.spyOn(pager, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 224, 300, 40));
            vi.spyOn(footer, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 160, 320, 100));
            vi.spyOn(header, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 320, 52));
            pager.dispatchEvent(new Event('pointerenter'));
            const pages = pager.querySelector<HTMLElement>('.reader-pages')!;
            expect(pages.hidden).toBe(false);
            expect(pages.style.getPropertyValue('--_reader-pages-max-height')).toBe('108px');
            expect(pages.querySelector('.reader-pages__grid')).toBeTruthy();
        } finally { panel.hide(); }
    });

    it('closes the expanded pager on Escape without closing Reader, then releases pending hover cleanup', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show(Array.from({ length: 40 }, (_, i) => ({ id: String(i), userPrompt: `Q${i}`, content: `Answer ${i}` })), 0, 'light');
            const shadow = document.querySelector('#aimd-reader-panel-host')!.shadowRoot!;
            const input = shadow.querySelector<HTMLInputElement>('[data-role="reader-page-input"]')!;
            input.focus();
            const trigger = shadow.querySelector<HTMLElement>('.reader-footer__center')!;
            trigger.dispatchEvent(new Event('pointerenter'));
            expect(shadow.querySelector<HTMLElement>('.reader-pages')?.hidden).toBe(false);
            input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }));
            expect(shadow.querySelector<HTMLElement>('.reader-pages')?.hidden).toBe(true);
            expect(shadow.querySelector('.panel-window--reader')).toBeTruthy();
            trigger.dispatchEvent(new Event('pointerenter'));
            trigger.dispatchEvent(new Event('pointerleave'));
        } finally { panel.hide(); }
    });

    it('keeps the first pager dot active for large conversations', async () => {
        setClipboardMock();

        const panel = new ReaderPanel();
        const items = Array.from({ length: 750 }, (_, index) => ({
            id: `item-${index}`,
            userPrompt: `Q${index + 1}`,
            content: `md${index + 1}`,
        }));

        try {
            await panel.show(items, 0, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;

            const counter = shadow.querySelector<HTMLElement>('.reader-header-page');
            expect(counter?.textContent).toBe('1/750');

            const active = shadow.querySelector<HTMLButtonElement>('.reader-dots .reader-dot--active');
            expect(active?.dataset.tooltipTitle).toBe('1');
        } finally {
            panel.hide();
        }
    });

    it('marks the active bottom pager dot for the current page', async () => {
        setClipboardMock();

        const panel = new ReaderPanel();
        try {
            await panel.show(
                [
                    { id: 'a', userPrompt: 'Q1', content: 'md1' },
                    { id: 'b', userPrompt: 'Q2', content: 'md2' },
                    { id: 'c', userPrompt: 'Q3', content: 'md3' },
                ],
                2,
                'light'
            );

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;

            const counter = shadow.querySelector<HTMLElement>('.reader-header-page');
            expect(counter?.textContent).toBe('3/3');

            const dots = Array.from(shadow.querySelectorAll<HTMLButtonElement>('.reader-dots .reader-dot'));
            const active = dots.find((dot) => dot.classList.contains('reader-dot--active'));

            expect(dots).toHaveLength(3);
            expect(active?.dataset.tooltipTitle).toBe('3');
        } finally {
            panel.hide();
        }
    });

    it('renders bookmarked pages as square dots and keeps the active bookmarked page highlighted', async () => {
        setClipboardMock();

        const panel = new ReaderPanel();
        try {
            await panel.show(
                [
                    { id: 'a', userPrompt: 'Q1', content: 'md1', meta: { position: 1, bookmarked: false } },
                    { id: 'b', userPrompt: 'Q2', content: 'md2', meta: { position: 2, bookmarked: true } },
                    { id: 'c', userPrompt: 'Q3', content: 'md3', meta: { position: 3, bookmarked: true } },
                ],
                1,
                'light'
            );

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const dots = Array.from(shadow.querySelectorAll<HTMLButtonElement>('.reader-dots .reader-dot'));

            expect(dots[0]?.classList.contains('reader-dot--bookmarked')).toBe(false);
            expect(dots[1]?.classList.contains('reader-dot--bookmarked')).toBe(true);
            expect(dots[1]?.classList.contains('reader-dot--active')).toBe(true);
            expect(dots[2]?.classList.contains('reader-dot--bookmarked')).toBe(true);
        } finally {
            panel.hide();
        }
    });

    it('uses the bookmark-preview profile to force plain round pager dots even when items carry bookmark metadata', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show(
                [
                    { id: 'a', userPrompt: 'Q1', content: 'md1', meta: { position: 1, bookmarked: true } },
                    { id: 'b', userPrompt: 'Q2', content: 'md2', meta: { position: 2, bookmarked: true } },
                ],
                0,
                'light',
                { profile: 'bookmark-preview' }
            );

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const dots = Array.from(shadow.querySelectorAll<HTMLButtonElement>('.reader-dots .reader-dot'));

            expect(dots[0]?.classList.contains('reader-dot--bookmarked')).toBe(false);
            expect(dots[1]?.classList.contains('reader-dot--bookmarked')).toBe(false);
        } finally {
            panel.hide();
        }
    });

    it('supports ArrowLeft and ArrowRight to change pages', async () => {
        setClipboardMock();

        const panel = new ReaderPanel();
        try {
            await panel.show(
                [
                    { id: 'a', userPrompt: 'Q1', content: 'md1' },
                    { id: 'b', userPrompt: 'Q2', content: 'md2' },
                    { id: 'c', userPrompt: 'Q3', content: 'md3' },
                ],
                1,
                'light'
            );

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;

            expect(shadow.querySelector<HTMLElement>('.reader-header-page')?.textContent).toBe('2/3');

            host.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, composed: true, cancelable: true }));
            await Promise.resolve();
            await new Promise((resolve) => setTimeout(resolve, 0));
            expect(shadow.querySelector<HTMLElement>('.reader-header-page')?.textContent).toBe('3/3');

            host.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true, composed: true, cancelable: true }));
            await Promise.resolve();
            await new Promise((resolve) => setTimeout(resolve, 0));
            expect(shadow.querySelector<HTMLElement>('.reader-header-page')?.textContent).toBe('2/3');
        } finally {
            panel.hide();
        }
    });

    it('supports ArrowUp and ArrowDown to scroll the current reader body', async () => {
        setClipboardMock();

        const panel = new ReaderPanel();
        try {
            await panel.show(
                [{ id: 'a', userPrompt: 'Q1', content: Array.from({ length: 40 }, (_, index) => `Line ${index + 1}`).join('\n\n') }],
                0,
                'light'
            );

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const body = shadow.querySelector<HTMLElement>('.reader-body');
            expect(body).toBeTruthy();
            if (!body) return;

            const scrollBy = vi.fn();
            Object.defineProperty(body, 'clientHeight', { value: 1000, configurable: true });
            Object.defineProperty(body, 'scrollHeight', { value: 2400, configurable: true });
            Object.defineProperty(body, 'scrollBy', { value: scrollBy, configurable: true });

            host.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
            expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ top: expect.any(Number) }));
            expect(scrollBy.mock.calls[0]?.[0]?.top).toBeGreaterThan(0);

            host.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
            expect(scrollBy.mock.calls[1]?.[0]?.top).toBeLessThan(0);
        } finally {
            panel.hide();
        }
    });

    it('shows the current page in the footer and scrolls the active pager dot into view for long conversations', async () => {
        setClipboardMock();
        const scrollIntoView = vi.fn();
        Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
            value: scrollIntoView,
            configurable: true,
        });

        const panel = new ReaderPanel();
        const items = Array.from({ length: 50 }, (_, index) => ({
            id: `item-${index}`,
            userPrompt: `Q${index + 1}`,
            content: `md${index + 1}`,
        }));

        try {
            await panel.show(items, 30, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const footerPage = shadow.querySelector<HTMLInputElement>('[data-role="reader-page-input"]');
            const dots = shadow.querySelector<HTMLElement>('.reader-dots');
            const styleText = Array.from(shadow.querySelectorAll('style')).map((node) => node.textContent || '').join('\n');
            const dotsRule = styleText.match(/\.reader-dots\s*\{[\s\S]*?\}/)?.[0] ?? '';

            expect(footerPage?.value).toBe('31');
            expect(dots).toBeTruthy();
            expect(dotsRule).toContain('.reader-dots {');
            expect(dotsRule).toContain('flex-wrap: nowrap;');
            expect(dotsRule).toContain('justify-content: safe center;');
            expect(styleText).toMatch(/\.aimd-outline-item\s*\{[^}]*height:\s*var\(--aimd-space-5\)/);
            expect(styleText).toContain('.reader-dots > :nth-child(5)');
            expect(styleText).toContain('.reader-dot:not(.reader-dot--bookmarked) { background: var(--_reader-muted);');
            expect(dotsRule).toContain('overflow-y: hidden;');
            expect(dotsRule).toContain('overflow-x: auto;');
            expect(dotsRule).toContain('white-space: nowrap;');
            expect(styleText).toMatch(/\.reader-dots \.reader-dot::before\s*\{[^}]*inset: calc\(var\(--_reader-dot-gap\) \/ -2\)/);
            expect(scrollIntoView).toHaveBeenCalled();
        } finally {
            panel.hide();
        }
    });

    it('keeps one fixed pager dot size and gap even for very long conversations', async () => {
        const panel = new ReaderPanel();
        const items = Array.from({ length: 120 }, (_, index) => ({
            id: `item-${index}`,
            userPrompt: `Q${index + 1}`,
            content: `md${index + 1}`,
        }));

        try {
            await panel.show(items, 60, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const dots = shadow.querySelector<HTMLElement>('.reader-dots');

            expect(dots?.style.getPropertyValue('--_reader-dot-size')).toBe('calc(var(--aimd-space-5) / 2)');
            expect(dots?.style.getPropertyValue('--_reader-dot-gap')).toBe('calc(var(--aimd-space-5) / 2)');
        } finally {
            panel.hide();
        }
    });

    it('renders long-range pager gaps as a dedicated three-dot ellipsis unit instead of plain text', async () => {
        const panel = new ReaderPanel();
        const items = Array.from({ length: 80 }, (_, index) => ({
            id: `item-${index}`,
            userPrompt: `Q${index + 1}`,
            content: `md${index + 1}`,
        }));

        try {
            await panel.show(items, 40, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const ellipsis = shadow.querySelector<HTMLElement>('.reader-dots .reader-ellipsis');
            const dots = Array.from(shadow.querySelectorAll<HTMLElement>('.reader-dots .reader-ellipsis__dot'));

            expect(ellipsis).toBeTruthy();
            expect(ellipsis?.textContent).not.toContain('…');
            expect(dots).toHaveLength(6);
        } finally {
            panel.hide();
        }
    });

    it('limits middle reader pagination to first three, middle four, and last three page dots', async () => {
        const panel = new ReaderPanel();
        const items = Array.from({ length: 80 }, (_, index) => ({
            id: `item-${index}`,
            userPrompt: `Q${index + 1}`,
            content: `md${index + 1}`,
        }));

        try {
            await panel.show(items, 40, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const dots = Array.from(shadow.querySelectorAll<HTMLButtonElement>('.reader-dots .reader-dot'));
            const titles = dots.map((dot) => dot.dataset.tooltipTitle);
            const ellipses = Array.from(shadow.querySelectorAll<HTMLElement>('.reader-dots .reader-ellipsis'));

            expect(dots).toHaveLength(10);
            expect(titles).toEqual(['1', '2', '3', '40', '41', '42', '43', '78', '79', '80']);
            expect(ellipses).toHaveLength(2);
            expect(dots.find((dot) => dot.classList.contains('reader-dot--active'))?.dataset.tooltipTitle).toBe('41');
        } finally {
            panel.hide();
        }
    });

    it('keeps a compact current-page window near the start instead of expanding to seven leading page dots', async () => {
        const panel = new ReaderPanel();
        const items = Array.from({ length: 80 }, (_, index) => ({
            id: `item-${index}`,
            userPrompt: `Q${index + 1}`,
            content: `md${index + 1}`,
        }));

        try {
            await panel.show(items, 0, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const dots = Array.from(shadow.querySelectorAll<HTMLButtonElement>('.reader-dots .reader-dot'));
            const titles = dots.map((dot) => dot.dataset.tooltipTitle);

            expect(titles).toEqual(['1', '2', '3', '4', '78', '79', '80']);
            expect(titles).not.toContain('7');
            expect(dots.find((dot) => dot.classList.contains('reader-dot--active'))?.dataset.tooltipTitle).toBe('1');
        } finally {
            panel.hide();
        }
    });

    it('keeps a compact current-page window near the end instead of expanding to seven trailing page dots', async () => {
        const panel = new ReaderPanel();
        const items = Array.from({ length: 80 }, (_, index) => ({
            id: `item-${index}`,
            userPrompt: `Q${index + 1}`,
            content: `md${index + 1}`,
        }));

        try {
            await panel.show(items, 79, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const dots = Array.from(shadow.querySelectorAll<HTMLButtonElement>('.reader-dots .reader-dot'));
            const titles = dots.map((dot) => dot.dataset.tooltipTitle);

            expect(titles).toEqual(['1', '2', '3', '77', '78', '79', '80']);
            expect(titles).not.toContain('74');
            expect(dots.find((dot) => dot.classList.contains('reader-dot--active'))?.dataset.tooltipTitle).toBe('80');
        } finally {
            panel.hide();
        }
    });

    it('appends a new tail page without changing the current page selection', async () => {
        const { writeText } = setClipboardMock();
        const panel = new ReaderPanel();

        try {
            await panel.show(
                [
                    { id: 'a', userPrompt: 'Q1', content: 'md1' },
                    { id: 'b', userPrompt: 'Q2', content: 'md2' },
                ],
                1,
                'light'
            );

            await panel.appendItem({ id: 'c', userPrompt: 'Q3', content: 'md3' });

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const counter = shadow.querySelector<HTMLElement>('.reader-header-page');
            const dots = Array.from(shadow.querySelectorAll<HTMLButtonElement>('.reader-dots .reader-dot'));

            expect(counter?.textContent).toBe('2/3');
            expect(dots).toHaveLength(3);
            expect(dots[1]?.classList.contains('reader-dot--active')).toBe(true);

            shadow.querySelector<HTMLButtonElement>('[data-action="reader-copy"]')?.click();
            await Promise.resolve();
            await Promise.resolve();
            expect(writeText).toHaveBeenCalledWith('md2');
        } finally {
            panel.hide();
        }
    });

    it('updates pagination while the current page is still rendering', async () => {
        const panel = new ReaderPanel();
        let resolveContent!: (markdown: string) => void;
        const content = vi.fn(() => new Promise<string>((resolve) => { resolveContent = resolve; }));
        const opening = panel.show([{ id: 'a', userPrompt: 'Q1', content }], 0, 'light');
        try {
            await vi.waitFor(() => expect(content).toHaveBeenCalledOnce());
            const shadow = document.querySelector('#aimd-reader-panel-host')!.shadowRoot!;
            const body = shadow.querySelector('.reader-body');

            panel.appendItems([
                { id: 'b', userPrompt: 'Q2', content: 'Second answer' },
                { id: 'c', userPrompt: 'Q3', content: 'Third answer' },
            ]);

            expect(shadow.querySelector('.reader-body')).toBe(body);
            expect(shadow.querySelector('.reader-header-page')?.textContent).toBe('1/3');
            resolveContent('First answer');
            await opening;
            expect(content).toHaveBeenCalledOnce();
            expect(shadow.querySelector('.reader-markdown p')?.textContent).toBe('First answer');
            expect(shadow.querySelector('.reader-header-page')?.textContent).toBe('1/3');
        } finally {
            panel.hide();
        }
    });

    it('replaces a visible conversation branch while preserving the current stable user identity', async () => {
        const { writeText } = setClipboardMock();
        const panel = new ReaderPanel();

        try {
            await panel.show([
                { id: 'a1', userPrompt: 'Q1', content: 'old-1', meta: { position: 1, userMessageId: 'u1', assistantMessageId: 'a1' } },
                { id: 'a2', userPrompt: 'Q2', content: 'old-2', meta: { position: 2, userMessageId: 'u2', assistantMessageId: 'a2' } },
                { id: 'a3', userPrompt: 'Q3', content: 'old-3', meta: { position: 3, userMessageId: 'u3', assistantMessageId: 'a3' } },
            ], 1, 'light', { profile: 'conversation-reader' });

            await panel.replaceItems([
                { id: 'b2', userPrompt: 'Q2 regenerated', content: 'new-2', meta: { position: 1, userMessageId: 'u2', assistantMessageId: 'b2' } },
                { id: 'b4', userPrompt: 'Q4', content: 'new-4', meta: { position: 2, userMessageId: 'u4', assistantMessageId: 'b4' } },
            ], { preserveCurrentIdentity: true });

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;
            expect(shadow.querySelector<HTMLElement>('.reader-header-page')?.textContent).toBe('1/2');
            expect(panel.getItemsSnapshot().map((item) => item.id)).toEqual(['b2', 'b4']);

            shadow.querySelector<HTMLButtonElement>('[data-action="reader-copy"]')?.click();
            await Promise.resolve();
            await Promise.resolve();
            expect(writeText).toHaveBeenCalledWith('new-2');
        } finally {
            panel.hide();
        }
    });

    it('does not replace bookmark preview items through the conversation branch Interface', async () => {
        const panel = new ReaderPanel();

        try {
            await panel.show([
                { id: 'bookmark-a', userPrompt: 'Saved prompt', content: 'saved content' },
            ], 0, 'light', { profile: 'bookmark-preview' });

            await panel.replaceItems([
                { id: 'conversation-b', userPrompt: 'Conversation prompt', content: 'conversation content' },
            ], { preserveCurrentIdentity: true });

            expect(panel.getItemsSnapshot().map((item) => item.id)).toEqual(['bookmark-a']);
        } finally {
            panel.hide();
        }
    });

    it('renders a heading outline rail for markdown pages with multiple headings', async () => {
        const panel = new ReaderPanel();

        try {
            await panel.show(
                [{
                    id: 'a',
                    userPrompt: 'Q1',
                    content: ['# Overview', '', '## Details', '', '### Next steps'].join('\n'),
                }],
                0,
                'light'
            );

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;
            const rail = shadow.querySelector<HTMLElement>('.reader-outline-rail');
            const buttons = Array.from(shadow.querySelectorAll<HTMLButtonElement>('.reader-outline-rail__item'));

            expect(rail).toBeTruthy();
            expect(rail?.getAttribute('aria-label')).toBeTruthy();
            expect(buttons.map((button) => button.style.getPropertyValue('--depth'))).toEqual(['0', '1', '2']);
            expect(buttons.every(button => !button.querySelector('.reader-outline-rail__index'))).toBe(true);
            expect(buttons.map((button) => button.querySelector('.reader-outline-rail__label')?.textContent)).toEqual(['Overview', 'Details', 'Next steps']);
            expect(buttons.map((button) => button.dataset.level)).toEqual(['1', '2', '3']);
        } finally {
            panel.hide();
        }
    });

    it('does not render the heading outline rail for pages without at least two headings', async () => {
        const panel = new ReaderPanel();

        try {
            await panel.show([{ id: 'a', userPrompt: 'Q1', content: '# Only heading\n\nBody' }], 0, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;

            expect(shadow.querySelector('.reader-outline-rail')).toBeNull();
        } finally {
            panel.hide();
        }
    });

    it('can hide the heading outline rail through reader settings without changing markdown rendering', async () => {
        const panel = new ReaderPanel();
        panel.setShowOutlineInReader(false);

        try {
            await panel.show([{ id: 'a', userPrompt: 'Q1', content: '# First\n\n## Second\n\nBody' }], 0, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;

            expect(shadow.querySelector('.reader-outline-rail')).toBeNull();
            expect(shadow.querySelector('.reader-markdown h1')?.textContent).toBe('First');
            expect(shadow.querySelector('.reader-body-wrap')?.getAttribute('data-has-outline')).toBe('0');
        } finally {
            panel.hide();
        }
    });

    it('jumps to a heading outline target without changing the current reader page', async () => {
        const scrollTo = vi.fn();
        Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
            value: scrollTo,
            configurable: true,
        });

        const panel = new ReaderPanel();

        try {
            await panel.show(
                [
                    { id: 'a', userPrompt: 'Q1', content: '# First\n\n## Second\n\nBody' },
                    { id: 'b', userPrompt: 'Q2', content: '# Other\n\n## Tail' },
                ],
                0,
                'light'
            );

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;
            const buttons = Array.from(shadow.querySelectorAll<HTMLButtonElement>('.reader-outline-rail__item'));
            buttons[1]?.click();
            await Promise.resolve();

            expect(scrollTo).toHaveBeenCalled();
            expect(shadow.querySelector<HTMLElement>('.reader-header-page')?.textContent).toBe('1/2');
            expect(buttons[1]?.dataset.active).toBe('1');
        } finally {
            panel.hide();
        }
    });

    it('refreshes the heading outline when changing reader pages', async () => {
        const panel = new ReaderPanel();

        try {
            await panel.show(
                [
                    { id: 'a', userPrompt: 'Q1', content: '# First\n\n## Second' },
                    { id: 'b', userPrompt: 'Q2', content: '# Later\n\n## Appendix' },
                ],
                0,
                'light'
            );

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;
            expect(Array.from(shadow.querySelectorAll<HTMLButtonElement>('.reader-outline-rail__item')).map((button) => button.querySelector('.reader-outline-rail__label')?.textContent)).toEqual(['First', 'Second']);

            shadow.querySelector<HTMLButtonElement>('[data-action="reader-next"]')?.click();
            await Promise.resolve();
            await new Promise((resolve) => setTimeout(resolve, 0));

            expect(Array.from(shadow.querySelectorAll<HTMLButtonElement>('.reader-outline-rail__item')).map((button) => button.querySelector('.reader-outline-rail__label')?.textContent)).toEqual(['Later', 'Appendix']);
        } finally {
            panel.hide();
        }
    });

    it('updates the active heading outline item from reader body scrolling', async () => {
        const panel = new ReaderPanel();

        try {
            await panel.show([{ id: 'a', userPrompt: 'Q1', content: '# First\n\n## Second\n\n### Third' }], 0, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;
            const body = shadow.querySelector<HTMLElement>('.reader-body')!;
            const headings = Array.from(shadow.querySelectorAll<HTMLElement>('.reader-markdown h1, .reader-markdown h2, .reader-markdown h3'));
            Object.defineProperty(body, 'getBoundingClientRect', {
                value: () => ({ top: 0, bottom: 500, left: 0, right: 500, width: 500, height: 500, x: 0, y: 0, toJSON: () => ({}) }),
                configurable: true,
            });
            headings.forEach((heading, index) => {
                Object.defineProperty(heading, 'getBoundingClientRect', {
                    value: () => ({ top: index === 1 ? 12 : index * 200, bottom: 40, left: 0, right: 300, width: 300, height: 40, x: 0, y: 0, toJSON: () => ({}) }),
                    configurable: true,
                });
            });

            body.dispatchEvent(new Event('scroll'));
            await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

            const buttons = Array.from(shadow.querySelectorAll<HTMLButtonElement>('.reader-outline-rail__item'));
            expect(buttons[1]?.dataset.active).toBe('1');
        } finally {
            panel.hide();
        }
    });

    it('reuses rendered heading references and does not rewrite an unchanged outline on scroll', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show([{ id: 'a', userPrompt: 'Q', content: '# First\n\n## Second\n\n### Third' }], 0, 'light');
            const shadow = document.querySelector('#aimd-reader-panel-host')!.shadowRoot!;
            const body = shadow.querySelector<HTMLElement>('.reader-body')!;
            const markdown = shadow.querySelector<HTMLElement>('.reader-markdown')!;
            const headings = [...markdown.querySelectorAll<HTMLElement>('h1,h2,h3')];
            vi.spyOn(body, 'getBoundingClientRect').mockReturnValue({ top: 0 } as DOMRect);
            headings.forEach((heading, index) => vi.spyOn(heading, 'getBoundingClientRect').mockReturnValue({ top: index * 200 } as DOMRect));
            body.dispatchEvent(new Event('scroll'));
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
            const query = vi.spyOn(markdown, 'querySelector');
            const changes: MutationRecord[] = [];
            const observer = new MutationObserver(records => changes.push(...records));
            observer.observe(shadow.querySelector('.reader-outline-rail')!, { subtree: true, attributes: true, childList: true });
            try {
                body.dispatchEvent(new Event('scroll'));
                await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
                expect(query.mock.calls.filter(([selector]) => selector.startsWith('[data-aimd-unit-id='))).toHaveLength(0);
                changes.push(...observer.takeRecords());
                expect(changes).toHaveLength(0);
            } finally {
                observer.disconnect();
            }
        } finally { panel.hide(); }
    });

    it('changes only the two active outline rows while using fresh heading geometry', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show([{ id: 'a', userPrompt: 'Q', content: '# First\n\n## Second\n\n### Third' }], 0, 'light');
            const shadow = document.querySelector('#aimd-reader-panel-host')!.shadowRoot!;
            const body = shadow.querySelector<HTMLElement>('.reader-body')!;
            const headings = [...shadow.querySelectorAll<HTMLElement>('.reader-markdown h1,.reader-markdown h2,.reader-markdown h3')];
            const buttons = [...shadow.querySelectorAll<HTMLButtonElement>('.reader-outline-rail__item')];
            vi.spyOn(body, 'getBoundingClientRect').mockReturnValue({ top: 0 } as DOMRect);
            const positions = [0, 200, 400];
            headings.forEach((heading, index) => vi.spyOn(heading, 'getBoundingClientRect').mockImplementation(() => ({ top: positions[index] } as DOMRect)));
            body.dispatchEvent(new Event('scroll'));
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
            buttons[1]!.focus();
            const changes: MutationRecord[] = [];
            const observer = new MutationObserver(records => changes.push(...records));
            observer.observe(shadow.querySelector('.reader-outline-rail')!, { subtree: true, attributes: true, childList: true });
            try {
                positions[1] = 12;
                body.dispatchEvent(new Event('scroll'));
                await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
                changes.push(...observer.takeRecords());
                expect(changes).toHaveLength(2);
                expect(changes.map(change => change.target)).toEqual([buttons[0], buttons[1]]);
                expect(buttons.map(button => button.dataset.active)).toEqual(['0', '1', '0']);
                expect(shadow.activeElement).toBe(buttons[1]);
            } finally {
                observer.disconnect();
            }
        } finally { panel.hide(); }
    });

    it('tracks a deep heading without measuring the entire preceding outline', async () => {
        const panel = new ReaderPanel();
        try {
            const content = Array.from({ length: 128 }, (_, index) => '## Part ' + index).join('\n\n');
            await panel.show([{ id: 'long', userPrompt: 'Q', content }], 0, 'light');
            const shadow = document.getElementById('aimd-reader-panel-host')!.shadowRoot!;
            const body = shadow.querySelector<HTMLElement>('.reader-body')!;
            const headings = [...shadow.querySelectorAll<HTMLElement>('.reader-markdown h2')];
            expect(headings.length).toBe(128);
            let reads = 0;
            headings.forEach((heading, index) => vi.spyOn(heading, 'getBoundingClientRect').mockImplementation(() => {
                reads++;
                return { top: (index - 117) * 100 } as DOMRect;
            }));
            body.dispatchEvent(new Event('scroll'));
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
            expect(shadow.querySelectorAll('.reader-outline-rail__item')[117]?.getAttribute('data-active')).toBe('1');
            expect(reads).toBeLessThanOrEqual(8);
        } finally { panel.hide(); }
    });

    it('rebinds headings after Reader rerenders and after a same-root heading replacement', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show([{ id: 'a', userPrompt: 'Q', content: '# First\n\n## Second' }], 0, 'light');
            const shadow = document.querySelector('#aimd-reader-panel-host')!.shadowRoot!;
            const oldHeading = shadow.querySelector<HTMLElement>('.reader-markdown h2')!;
            const oldMeasure = vi.spyOn(oldHeading, 'getBoundingClientRect');
            panel.setContentMaxWidthPx(900);
            let body = shadow.querySelector<HTMLElement>('.reader-body')!;
            const heading = shadow.querySelector<HTMLElement>('.reader-markdown h2')!;
            expect(heading).toBe(oldHeading);
            oldMeasure.mockClear();
            const replacement = heading.cloneNode(true) as HTMLElement;
            heading.replaceWith(replacement);
            vi.spyOn(body, 'getBoundingClientRect').mockReturnValue({ top: 0 } as DOMRect);
            const replacementMeasure = vi.spyOn(replacement, 'getBoundingClientRect').mockReturnValue({ top: 120 } as DOMRect);
            const scrollTo = vi.fn();
            Object.defineProperty(body, 'scrollTo', { configurable: true, value: scrollTo });
            const button = shadow.querySelectorAll<HTMLButtonElement>('.reader-outline-rail__item')[1]!;
            button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            button.click();
            expect(replacementMeasure).toHaveBeenCalledOnce();
            expect(oldMeasure).not.toHaveBeenCalled();
            expect(scrollTo).toHaveBeenCalledWith({ top: 104, behavior: 'smooth' });

            panel.setShowOutlineInReader(false);
            expect(shadow.querySelector('.reader-outline-rail')).toBeNull();
            panel.setShowOutlineInReader(true);
            body = shadow.querySelector<HTMLElement>('.reader-body')!;
            expect(shadow.querySelectorAll('.reader-outline-rail__item')).toHaveLength(2);
            const reenabledHeading = shadow.querySelector<HTMLElement>('.reader-markdown h2')!;
            expect(reenabledHeading).not.toBe(replacement);
            vi.spyOn(body, 'getBoundingClientRect').mockReturnValue({ top: 0 } as DOMRect);
            vi.spyOn(reenabledHeading, 'getBoundingClientRect').mockReturnValue({ top: 12 } as DOMRect);
            body.dispatchEvent(new Event('scroll'));
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
            expect(shadow.querySelectorAll<HTMLElement>('.reader-outline-rail__item')[1]?.dataset.active).toBe('1');
        } finally { panel.hide(); }
    });
});
