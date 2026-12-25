import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReaderPanel } from '@/ui/content/reader/ReaderPanel';
import { locateIcon, panelLeftIcon, sendIcon } from '@/assets/icons';
import { SendPopover } from '@/ui/content/sending/SendPopover';
import { createAppearanceSnapshot } from '@/style/appearance';

describe('ReaderPanel actions placement', () => {
    afterEach(() => {
        document.querySelector('#aimd-reader-panel-host')?.remove();
    });

    it('renders footer as left actions, centered pager, and right meta info', async () => {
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

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            expect(host).toBeTruthy();
            const shadow = (host as any).shadowRoot as ShadowRoot;
            expect(shadow).toBeTruthy();

            const footer = shadow.querySelector<HTMLElement>('.reader-footer');
            const footerLeft = shadow.querySelector<HTMLElement>('.reader-footer__left');
            const pagerCore = shadow.querySelector<HTMLElement>('.reader-footer__center');
            const dots = shadow.querySelector<HTMLElement>('.reader-dots');
            const pagerCounter = shadow.querySelector<HTMLElement>('.reader-header-page');
            const hint = shadow.querySelector<HTMLElement>('.reader-footer__meta .hint');
            const footerMeta = shadow.querySelector<HTMLElement>('.reader-footer__meta');

            expect(footer).toBeTruthy();
            expect(footerLeft).toBeTruthy();
            expect(pagerCore).toBeTruthy();
            expect(pagerCounter?.textContent).toBe('2/2');
            expect(hint).toBeNull();
            expect(pagerCore?.contains(dots as Node)).toBe(true);
            expect(footerMeta).toBeTruthy();
        } finally {
            panel.hide();
        }
    });

    it('renders footer_left actions into footer container and passes anchor/shadow to handler', async () => {
        const onClick = vi.fn();

        const panel = new ReaderPanel();
        try {
            await panel.show([{ id: 'a', userPrompt: 'Q1', content: 'md1' }], 0, 'light', {
                actions: [
                    {
                        id: 'send',
                        label: 'Send',
                        icon: sendIcon,
                        placement: 'footer_left',
                        onClick,
                    },
                ],
            });

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            expect(host).toBeTruthy();
            const shadow = (host as any).shadowRoot as ShadowRoot;
            expect(shadow).toBeTruthy();

            const footerActions = shadow.querySelector<HTMLElement>('[data-role="footer-left-actions"]');
            expect(footerActions).toBeTruthy();
            const btn = footerActions!.querySelector('button') as HTMLButtonElement;
            expect(btn).toBeTruthy();

            btn.click();
            expect(onClick).toHaveBeenCalledTimes(1);
            const ctx = onClick.mock.calls[0][0];
            expect(ctx.anchorEl).toBe(btn);
            expect(ctx.shadow).toBe(shadow);
        } finally {
            panel.hide();
        }
    });

    it('renders send and locate actions together in the footer-left action cluster', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show([{ id: 'a', userPrompt: 'Q1', content: 'md1' }], 0, 'light', {
                actions: [
                    { id: 'send', label: 'Send', icon: sendIcon, placement: 'footer_left', onClick: vi.fn() },
                    { id: 'locate', label: 'Locate', icon: locateIcon, placement: 'footer_left', onClick: vi.fn() },
                ],
            });

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const footerActions = shadow.querySelector<HTMLElement>('[data-role="footer-left-actions"]');
            const buttons = Array.from(footerActions?.querySelectorAll('button') ?? []);

            expect(buttons).toHaveLength(2);
        } finally {
            panel.hide();
        }
    });

    it('renders the sticky toggle before footer_left actions in conversation reader', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show([{ id: 'a', userPrompt: 'Q1', content: 'md1' }], 0, 'light', {
                actions: [
                    { id: 'send', label: 'Send', icon: sendIcon, placement: 'footer_left', onClick: vi.fn() },
                ],
            });

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const footerLeft = shadow.querySelector<HTMLElement>('.reader-footer__left')!;
            const directChildren = Array.from(footerLeft.children);

            expect(directChildren[0]?.getAttribute('data-action')).toBe('reader-sticky-toggle');
            expect(directChildren[0]?.innerHTML).toContain('M9 3v18');
            (directChildren[0] as HTMLButtonElement).click();
            expect(shadow.querySelector('.reader-sticky-panel[data-open="1"]')).toBeTruthy();
            const styles = Array.from(shadow.querySelectorAll('style'), style => style.textContent).join('');
            expect(styles).toMatch(/\.reader-sticky-panel\s*\{[^}]*background: var\(--_reader-surface\)/);
            expect(panelLeftIcon).toContain('M9 3v18');
            expect(directChildren[1]?.getAttribute('data-role')).toBe('footer-left-actions');
        } finally {
            panel.hide();
        }
    });

    it('does not destroy an anchored footer overlay when an action opts out of rerender', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show([{ id: 'a', userPrompt: 'Q1', content: 'md1' }], 0, 'light', {
                actions: [
                    {
                        id: 'send_like',
                        label: 'Send',
                        icon: sendIcon,
                        placement: 'footer_left',
                        rerenderOnClick: false,
                        onClick: ({ anchorEl }) => {
                            const anchor = anchorEl?.closest('.reader-footer__left') as HTMLElement | null;
                            const overlay = document.createElement('div');
                            overlay.className = 'send-popover';
                            anchor?.appendChild(overlay);
                        },
                    },
                ],
            });

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const footerLeft = shadow.querySelector<HTMLElement>('.reader-footer__left')!;
            const btn = footerLeft.querySelector('[data-role="footer-left-actions"] button') as HTMLButtonElement;

            btn.click();

            expect(footerLeft.querySelector('.send-popover')).toBeTruthy();
        } finally {
            panel.hide();
        }
    });

    it('dismisses only the focused Send draft on Escape and returns to its Reader button', async () => {
        const panel = new ReaderPanel();
        const popover = new SendPopover();
        const sendPort = { submit: vi.fn(async () => ({ ok: true as const })), writeDraft: vi.fn() };
        const hostKey = vi.fn();
        document.addEventListener('keydown', hostKey);
        try {
            await panel.show([{ id: 'a', userPrompt: 'Q1', content: 'md1' }], 0, 'light', {
                actions: [{
                    id: 'send', label: 'Send', icon: sendIcon, placement: 'footer_left', rerenderOnClick: false,
                    onClick: ({ anchorEl, shadow }) => {
                        if (anchorEl?.parentElement && shadow) popover.open({ shadow, anchor: anchorEl.parentElement, opener: anchorEl, sendPort, theme: 'light' });
                    },
                }],
            });
            const shadow = document.getElementById('aimd-reader-panel-host')!.shadowRoot!;
            const trigger = shadow.querySelector<HTMLButtonElement>('[data-role="footer-left-actions"] button')!;
            trigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            trigger.focus();
            trigger.click();
            await Promise.resolve();
            const input = shadow.querySelector<HTMLTextAreaElement>('.send-popover__input')!;
            input.focus();
            input.value = '未发送的草稿';
            const escape = (options: KeyboardEventInit = {}) =>
                input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true, ...options }));
            expect(escape({ isComposing: true })).toBe(true);
            expect(escape({ keyCode: 229 })).toBe(true);
            input.addEventListener('keydown', event => event.preventDefault(), { once: true });
            escape();
            expect(panel.isVisible()).toBe(true);
            expect(popover.isOpen()).toBe(true);
            expect(sendPort.writeDraft).not.toHaveBeenCalled();
            expect(escape()).toBe(false);
            expect(panel.isVisible()).toBe(true);
            expect(popover.isOpen()).toBe(false);
            expect(sendPort.writeDraft).toHaveBeenCalledExactlyOnceWith('未发送的草稿');
            expect(sendPort.submit).not.toHaveBeenCalled();
            expect(shadow.activeElement === trigger).toBe(true);
            expect(hostKey).not.toHaveBeenCalled();
        } finally {
            document.removeEventListener('keydown', hostKey);
            panel.hide();
        }
    });

    it('keeps the real send popover mounted through the reader footer action seam', async () => {
        const panel = new ReaderPanel();
        const popover = new SendPopover();
        const sendPort = { submit: vi.fn(async () => ({ ok: true as const })), writeDraft: vi.fn() };

        try {
            await panel.show([{ id: 'a', userPrompt: 'Q1', content: 'md1' }], 0, 'light', {
                actions: [
                    {
                        id: 'send',
                        label: 'Send',
                        icon: sendIcon,
                        placement: 'footer_left',
                        rerenderOnClick: false,
                        onClick: ({ anchorEl, shadow }) => {
                            if (!anchorEl || !shadow) return;
                            popover.open({ shadow, anchor: anchorEl.parentElement as HTMLElement, sendPort, theme: 'light', initialText: 'hello' });
                        },
                    },
                ],
            });

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const footerLeft = shadow.querySelector<HTMLElement>('.reader-footer__left')!;
            const btn = footerLeft.querySelector('[data-role="footer-left-actions"] button') as HTMLButtonElement;

            btn.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            btn.click();

            const input = footerLeft.querySelector<HTMLTextAreaElement>('.send-popover .send-popover__input')!;
            expect(input?.value).toBe('hello');
            const body = shadow.querySelector<HTMLElement>('.reader-body')!;
            body.scrollTop = 80;
            input.focus();
            input.value = 'Unsent content';
            input.setSelectionRange(2, 8);
            const appearance = createAppearanceSnapshot('dark', { accentColor: '#cc3388', baseFontScale: 1.25 });
            panel.setAppearance(appearance);
            popover.setAppearance(appearance);
            expect.soft(shadow.querySelector('.reader-body') === body).toBe(true);
            expect.soft(shadow.activeElement === input).toBe(true);
            expect.soft(input.isConnected).toBe(true);
            expect([input.value, input.selectionStart, input.selectionEnd, body.scrollTop]).toEqual(['Unsent content', 2, 8, 80]);
            panel.setContentMaxWidthPx(620);
            expect(input.isConnected).toBe(true);
            expect(shadow.querySelector('.reader-body') === body).toBe(true);
            expect([input.value, input.selectionStart, input.selectionEnd]).toEqual(['Unsent content', 2, 8]);
            const fullscreen = shadow.querySelector<HTMLButtonElement>('[data-action="reader-fullscreen"]')!;
            const originalLabel = fullscreen.getAttribute('aria-label');
            fullscreen.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            fullscreen.click();
            expect(shadow.querySelector('.reader-body') === body).toBe(true);
            expect(fullscreen.getAttribute('aria-label')).not.toBe(originalLabel);
            expect(fullscreen.title).toBe(fullscreen.getAttribute('aria-label'));
            expect(sendPort.writeDraft).toHaveBeenCalledExactlyOnceWith('Unsent content');
            expect(sendPort.submit).not.toHaveBeenCalled();
            popover.close(shadow);
        } finally {
            panel.hide();
        }
    });

    it('keeps prev and next buttons hugging the centered pager core', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show(
                [
                    { id: 'a', userPrompt: 'Q1', content: 'md1' },
                    { id: 'b', userPrompt: 'Q2', content: 'md2' },
                ],
                0,
                'light'
            );

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            expect(host).toBeTruthy();
            const shadow = (host as any).shadowRoot as ShadowRoot;
            expect(shadow).toBeTruthy();

            const styles = Array.from(shadow.querySelectorAll('style')).map((node) => node.textContent || '').join('\n');
            const footer = shadow.querySelector<HTMLElement>('.reader-footer');
            expect(styles).toContain('.reader-footer__center {');
            expect(styles).toContain('.reader-footer__meta {');
            expect(styles).toContain('.reader-footer__left {\n  position: relative;\n  min-width: 96px;');
            expect(styles).toContain('.reader-footer__actions {\n  display: flex;\n  align-items: center;\n  min-height: 36px;');
            expect(footer?.className).toContain('panel-footer');
            expect(styles).not.toContain('padding: var(--aimd-panel-footer-padding-block) calc(var(--aimd-panel-footer-padding-inline) + var(--aimd-space-2));');
            expect(styles).toContain('grid-template-columns: auto minmax(0, 1fr) auto;');
            expect(styles).not.toContain('.reader-footer {\n  grid-template-columns: 1fr;');
            expect(shadow.querySelector('[data-action="reader-prev"] svg')).toBeTruthy();
            expect(shadow.querySelector('[data-action="reader-next"] svg')).toBeTruthy();
        } finally {
            panel.hide();
        }
    });

    it('keeps the pager core visible for a single-page reader with one active dot', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show([{ id: 'a', userPrompt: 'Q1', content: 'md1' }], 0, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;

            const pagerCore = shadow.querySelector<HTMLElement>('.reader-footer__center');
            const dots = Array.from(shadow.querySelectorAll<HTMLButtonElement>('.reader-dots .reader-dot'));
            const counter = shadow.querySelector<HTMLElement>('.reader-header-page');
            const prev = shadow.querySelector<HTMLButtonElement>('[data-action="reader-prev"]');
            const next = shadow.querySelector<HTMLButtonElement>('[data-action="reader-next"]');

            expect(pagerCore).toBeTruthy();
            expect(pagerCore?.style.display).not.toBe('none');
            expect(dots).toHaveLength(1);
            expect(dots[0]?.classList.contains('reader-dot--active')).toBe(true);
            expect(counter?.textContent).toBe('1/1');
            expect(prev?.disabled).toBe(true);
            expect(next?.disabled).toBe(true);
        } finally {
            panel.hide();
        }
    });
});

it('keeps transient feedback outside footer controls across real navigation clicks', async()=>{
 const panel=new ReaderPanel();
 try {
  await panel.show([{id:'a',userPrompt:'A',content:'# First'},{id:'b',userPrompt:'B',content:'# Second'}],0,'light');
  panel.notify('Located message',10000);
  const root=document.querySelector('#aimd-reader-panel-host')!.shadowRoot!;
  expect(root.querySelector('.reader-footer__meta [data-field="status"]')).toBeNull();
  const next=root.querySelector<HTMLButtonElement>('[data-action="reader-next"]')!;
  next.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,composed:true}));next.click();
  await vi.waitFor(()=>expect(root.querySelector('.reader-markdown h1')?.textContent).toBe('Second'));
  expect(root.querySelector('.reader-footer > [role="status"]')?.textContent).toBe('Located message');
 } finally {panel.hide();}
});
