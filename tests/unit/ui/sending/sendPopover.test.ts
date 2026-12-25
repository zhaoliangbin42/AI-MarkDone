import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SendPopover } from '@/ui/content/sending/SendPopover';
import { createContentSendPort } from '@/ui/content/sending/contentSendPort';
import { setLocale } from '@/ui/content/components/i18n';
import { getFlatWorkflowCss } from '@/ui/content/components/styles/flatWorkflowCss';

function readLocaleJson(locale: 'en' | 'zh_CN'): any {
    const filePath = path.resolve(process.cwd(), `public/_locales/${locale}/messages.json`);
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

describe('SendPopover', () => {
    beforeEach(() => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async (url: any) => {
                const target = String(url);
                if (target.includes('_locales/zh_CN/messages.json')) {
                    return { ok: true, json: async () => readLocaleJson('zh_CN') } as any;
                }
                if (target.includes('_locales/en/messages.json')) {
                    return { ok: true, json: async () => readLocaleJson('en') } as any;
                }
                return { ok: false, json: async () => ({}) } as any;
            }),
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('opens the flat draft editor and closes through Close, Escape and outside click', () => {
        const host = document.createElement('div');
        document.body.appendChild(host);
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const anchor = document.createElement('div');
        footerLeft.appendChild(anchor);

        const adapter = {
            getComposerInputElement: () => null,
            getComposerSendButtonElement: () => null,
        } as any;

        const pop = new SendPopover();
        pop.open({ shadow, anchor: footerLeft, sendPort: createContentSendPort(adapter), theme: 'light', initialText: 'hi' });
        const opened = footerLeft.querySelector<HTMLElement>('.send-popover');
        const styleNode = shadow.querySelector('style[data-aimd-send-popover-style]');
        expect(opened).toBeTruthy();
        expect(styleNode).toBeTruthy();
        expect(opened?.querySelector('.send-popover__head')).toBeTruthy();
        expect(opened?.querySelector('.send-popover__head-actions')).toBeTruthy();
        expect(opened?.querySelector('.send-popover__resize-handle')).toBeTruthy();
        expect(opened?.querySelector('.send-popover__resize-grip')).toBeTruthy();
        expect(opened?.querySelector<HTMLTextAreaElement>('.send-popover__input')?.value).toBe('hi');
        expect(opened?.querySelector<HTMLTextAreaElement>('.send-popover__input')?.classList.contains('aimd-field-control')).toBe(true);
        expect(opened?.querySelector('.send-popover__foot .status-line')).toBeTruthy();
        expect(opened?.querySelector('.send-popover__foot .button-row')).toBeTruthy();
        expect(opened?.querySelector('[data-tooltip]')).toBeNull();
        expect(opened?.querySelector('.send-popover__resize-handle')?.getAttribute('title')).toBeNull();
        expect(styleNode?.textContent).toContain('top: var(--aimd-space-2);');
        expect(styleNode?.textContent).toContain('right: var(--aimd-space-2);');
        expect(styleNode?.textContent).toContain('padding-right: calc(var(--aimd-space-3) + var(--aimd-space-1) / 2);');
        expect(styleNode?.textContent).toContain('linear-gradient(135deg, transparent 0 40%, currentColor 40% 48%');
        expect(styleNode?.textContent).toContain('.send-popover__resize-handle,');
        expect(styleNode?.textContent).toContain('.send-popover__resize-handle:hover,');
        expect(styleNode?.textContent).toContain('border-color: transparent;');
        expect(styleNode?.textContent).toContain('transition: none;');
        expect(styleNode?.textContent).not.toContain('rgba(255,255,255,0.72)');
        expect(styleNode?.textContent).not.toContain('#0f172a');
        expect(styleNode?.textContent).toContain('z-index: var(--aimd-z-tooltip);');
        expect(opened?.classList.contains('aimd-material-surface')).toBe(true);
        expect(opened?.classList.contains('flat-workflow')).toBe(true);
        expect(opened?.querySelector('[data-action="close"]')?.classList.contains('aimd-material-button--quiet')).toBe(true);
        expect(opened?.querySelector('[data-action="cancel"]')).toBeNull();
        expect(opened?.querySelector('[data-action="send"]')?.classList.contains('aimd-material-button--primary')).toBe(true);
        expect(styleNode?.textContent).toContain('background: var(--aimd-workspace-card);');
        expect(styleNode?.textContent?.trimEnd().endsWith(getFlatWorkflowCss().trimEnd())).toBe(true);
        expect(styleNode?.textContent).toContain('background: var(--aimd-interactive-primary-hover);');
        expect(styleNode?.textContent).toContain('.send-popover__foot .status-line {');
        expect(styleNode?.textContent).toMatch(/\.send-popover__input\s*\{[^}]*font-size:\s*var\(--aimd-text-base\)/);
        expect(styleNode?.textContent).toMatch(/\.status-line\s*\{[^}]*font-size:\s*var\(--aimd-text-sm\)[^}]*line-height:\s*var\(--aimd-leading-normal\)/);
        expect(styleNode?.textContent).toContain('color: var(--aimd-text-secondary);');

        const close = opened!.querySelector<HTMLButtonElement>('[data-action="close"]')!;
        close.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        close.click();
        expect(footerLeft.querySelector('.send-popover')).toBeNull();
        pop.open({ shadow, anchor: footerLeft, sendPort: createContentSendPort(adapter), theme: 'light', initialText: 'hi' });

        // ESC closes (bubble is mounted as child of footerLeft)
        const el = footerLeft.querySelector('.send-popover') as HTMLElement;
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(footerLeft.querySelector('.send-popover')).toBeNull();

        // Reopen and close via outside click.
        pop.open({ shadow, anchor: footerLeft, sendPort: createContentSendPort(adapter), theme: 'light', initialText: 'hi' });
        expect(footerLeft.querySelector('.send-popover')).toBeTruthy();
        const outside = document.createElement('div');
        shadow.appendChild(outside);
        outside.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        outside.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
        expect(footerLeft.querySelector('.send-popover')).toBeNull();
        host.remove();
    });

    it('closes when clicking outside the shadow surface on the page document', () => {
        const host = document.createElement('div');
        document.body.appendChild(host);
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const adapter = {
            getComposerInputElement: () => null,
            getComposerSendButtonElement: () => null,
        } as any;

        const pop = new SendPopover();
        pop.open({ shadow, anchor: footerLeft, sendPort: createContentSendPort(adapter), theme: 'light', initialText: 'hi' });
        expect(footerLeft.querySelector('.send-popover')).toBeTruthy();

        document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

        expect(footerLeft.querySelector('.send-popover')).toBeNull();
        host.remove();
    });

    it('uses the anchored Surface profile and clamps below its legacy minimum on narrow hosts', () => {
        const host = document.createElement('div');
        document.body.appendChild(host);
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        panel.style.width = '280px';
        panel.style.height = '300px';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const pop = new SendPopover();
        pop.open({
            shadow,
            anchor: footerLeft,
            sendPort: createContentSendPort({
                getComposerInputElement: () => null,
                getComposerSendButtonElement: () => null,
            } as any),
            theme: 'light',
            initialText: 'Narrow draft',
        });

        const surface = footerLeft.querySelector<HTMLElement>('.send-popover')!;
        expect(surface.dataset.surfaceProfile).toBe('anchored');
        expect(Number.parseFloat(surface.style.width)).toBeLessThan(320);
        expect(Number.parseFloat(surface.style.height)).toBeLessThanOrEqual(268);

        const css = shadow.querySelector<HTMLStyleElement>('style[data-aimd-send-popover-style]')!.textContent ?? '';
        expect(css).toMatch(/\.send-popover\s*\{[^}]*min-width:\s*0;/);
        expect(css).toMatch(/\.send-popover\s*\{[^}]*min-height:\s*0;/);
        expect(css).toContain('min-height: 0;');

        pop.close(shadow, { syncBack: false });
        host.remove();
    });

    it('resizes upward and to the right from the top-right handle while clamping to the panel bounds', () => {
        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        panel.style.width = '760px';
        panel.style.height = '520px';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const anchor = document.createElement('div');
        footerLeft.appendChild(anchor);

        const adapter = {
            getComposerInputElement: () => null,
            getComposerSendButtonElement: () => null,
        } as any;

        const pop = new SendPopover();
        pop.open({ shadow, anchor: footerLeft, sendPort: createContentSendPort(adapter), theme: 'light', initialText: 'hi' });

        const popover = footerLeft.querySelector<HTMLElement>('.send-popover')!;
        const handle = footerLeft.querySelector<HTMLElement>('.send-popover__resize-handle')!;
        const startWidth = Number.parseFloat(popover.style.width);
        const startHeight = Number.parseFloat(popover.style.height);

        handle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 300, clientY: 240 }));
        window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 360, clientY: 180 }));
        window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 360, clientY: 180 }));

        expect(Number.parseFloat(popover.style.width)).toBeGreaterThan(startWidth);
        expect(Number.parseFloat(popover.style.height)).toBeGreaterThan(startHeight);
        expect(Number.parseFloat(popover.style.width)).toBeLessThanOrEqual(680);
        expect(Number.parseFloat(popover.style.height)).toBeLessThanOrEqual(400);

        pop.close(shadow, { syncBack: false });
    });

    it('syncs the draft into the official composer infrastructure while typing', async () => {
        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const anchor = document.createElement('div');
        footerLeft.appendChild(anchor);

        const composer = document.createElement('textarea');
        composer.value = 'seed';
        document.body.appendChild(composer);

        const adapter = {
            getComposerInputElement: () => composer,
            getComposerSendButtonElement: () => null,
            getComposerKind: () => 'textarea',
        } as any;

        const pop = new SendPopover();
        pop.open({ shadow, anchor: footerLeft, sendPort: createContentSendPort(adapter), theme: 'light' });

        const textarea = footerLeft.querySelector<HTMLTextAreaElement>('.send-popover__input')!;
        textarea.value = 'hello world';
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        await Promise.resolve();

        expect(composer.value).toBe('seed');

        pop.close(shadow, { syncBack: true });
        await Promise.resolve();

        expect(composer.value).toBe('hello world');

        composer.remove();
    });

    it('can submit through a send port without a content adapter', async () => {
        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const submit = vi.fn(async () => ({ ok: true as const }));
        const pop = new SendPopover();
        pop.open({
            shadow,
            anchor: footerLeft,
            sendPort: {
                readDraft: () => 'detached draft',
                submit,
            },
            theme: 'light',
        });

        const textarea = footerLeft.querySelector<HTMLTextAreaElement>('.send-popover__input')!;
        expect(textarea.value).toBe('detached draft');
        textarea.value = 'hello detached';
        footerLeft.querySelector<HTMLButtonElement>('[data-action="send"]')!.click();
        await Promise.resolve();
        await Promise.resolve();

        expect(submit).toHaveBeenCalledWith('hello detached');
        pop.close(shadow, { syncBack: false });
    });

    it('exposes pending and error state without making the close action unreachable', async () => {
        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });
        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        let resolveSubmit!: (result: { ok: false; message: string }) => void;
        const pop = new SendPopover();
        pop.open({
            shadow,
            anchor: footerLeft,
            sendPort: {
                submit: () => new Promise((resolve) => {
                    resolveSubmit = resolve;
                }),
            },
            theme: 'light',
            initialText: 'Draft',
        });

        const surface = footerLeft.querySelector<HTMLElement>('.send-popover')!;
        const send = surface.querySelector<HTMLButtonElement>('[data-action="send"]')!;
        const close = surface.querySelector<HTMLButtonElement>('[data-action="close"]')!;
        send.click();
        await Promise.resolve();

        expect(surface.getAttribute('aria-busy')).toBe('true');
        expect(send.disabled).toBe(true);
        expect(close.disabled).toBe(false);

        resolveSubmit({ ok: false, message: 'Network unavailable' });
        await Promise.resolve();
        await Promise.resolve();

        expect(surface.getAttribute('aria-busy')).toBe('false');
        expect(surface.querySelector<HTMLElement>('[data-role="status"]')?.dataset.tone).toBe('error');
        expect(surface.querySelector<HTMLElement>('[data-role="status"]')?.textContent).toBe('Network unavailable');
        pop.close(shadow, { syncBack: false });
    });

    it('attaches prompt autocomplete to the draft textarea while the send popover is open', () => {
        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const detach = vi.fn();
        const promptAutocomplete = {
            attachExternalComposer: vi.fn(() => detach),
        };
        const pop = new SendPopover();
        pop.setPromptAutocompleteController(promptAutocomplete);
        pop.open({
            shadow,
            anchor: footerLeft,
            sendPort: { submit: vi.fn(async () => ({ ok: true as const })) },
            theme: 'light',
            initialText: '\\tr',
        });

        const textarea = footerLeft.querySelector<HTMLTextAreaElement>('.send-popover__input')!;
        expect(promptAutocomplete.attachExternalComposer).toHaveBeenCalledWith(textarea);

        pop.close(shadow, { syncBack: false });

        expect(detach).toHaveBeenCalledTimes(1);
    });

    it('does not erase an unresolved source draft when the user presses Escape in the Send textarea', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const shadow = host.attachShadow({ mode: 'open' });
        const anchor = document.createElement('div');
        shadow.append(anchor);
        const pop = new SendPopover();
        const sendPort = { readDraft: async () => 'Original draft', writeDraft: vi.fn(), submit: vi.fn() };
        pop.open({ shadow, anchor, theme: 'dark', sendPort });
        const input = shadow.querySelector<HTMLTextAreaElement>('.send-popover__input')!;
        input.focus();
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }));
        await Promise.resolve();
        expect(pop.isOpen()).toBe(false);
        expect(sendPort.writeDraft).not.toHaveBeenCalled();
        expect(sendPort.submit).not.toHaveBeenCalled();
        host.remove();
    });

    it('leaves focus on an outside Reader action that dismissed the Send popover', () => {
        const host = document.createElement('div');
        document.body.append(host);
        const shadow = host.attachShadow({ mode: 'open' });
        const anchor = document.createElement('div');
        const opener = document.createElement('button');
        const other = document.createElement('button');
        anchor.append(opener);
        shadow.append(anchor, other);
        const pop = new SendPopover();
        pop.open({ shadow, anchor, opener, theme: 'light', sendPort: { submit: vi.fn() } });
        shadow.querySelector<HTMLTextAreaElement>('textarea')!.focus();
        other.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        other.focus();
        other.click();
        expect(pop.isOpen()).toBe(false);
        expect(shadow.activeElement === other).toBe(true);
        host.remove();
    });

    it('hydrates async send port drafts without overwriting local typing', async () => {
        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        let resolveDraft: (value: string) => void = () => undefined;
        const draftPromise = new Promise<string>((resolve) => {
            resolveDraft = resolve;
        });

        const pop = new SendPopover();
        pop.open({
            shadow,
            anchor: footerLeft,
            sendPort: {
                readDraft: () => draftPromise,
                submit: vi.fn(async () => ({ ok: true as const })),
            },
            theme: 'light',
        });

        const textarea = footerLeft.querySelector<HTMLTextAreaElement>('.send-popover__input')!;
        expect(textarea.value).toBe('');
        textarea.value = 'local typing';

        resolveDraft('source draft arrived late');
        await Promise.resolve();
        await Promise.resolve();

        expect(textarea.value).toBe('local typing');
        pop.close(shadow, { syncBack: false });
    });

    it('inserts compiled reader comments into the local textarea at the current caret after choosing a prompt', async () => {
        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const adapter = {
            getComposerInputElement: () => null,
            getComposerSendButtonElement: () => null,
        } as any;

        const pop = new SendPopover();
        pop.open({
            shadow,
            anchor: footerLeft,
            sendPort: createContentSendPort(adapter),
            theme: 'light',
            initialText: 'Hello \nworld',
            commentInsert: {
                listReaderPrompts: async () => [
                    { id: 'strict', title: 'Strict', content: 'Review these comments:' },
                ],
                template: [
                    { type: 'text', value: 'Regarding\n' },
                    { type: 'token', key: 'selected_source' },
                    { type: 'text', value: '\nMy comment is:\n' },
                    { type: 'token', key: 'user_comment' },
                ],
                comments: [
                    {
                        id: 'c1',
                        itemId: 'item-1',
                        quoteText: 'alpha',
                        sourceMarkdown: '`alpha()`',
                        comment: 'Tighten wording.',
                        selectors: {
                            textQuote: { exact: '', prefix: '', suffix: '' },
                            textPosition: { start: 0, end: 0 },
                            domRange: null,
                            atomicRefs: [],
                        },
                        createdAt: 1,
                        updatedAt: 1,
                    },
                ],
            },
        });

        const textarea = footerLeft.querySelector<HTMLTextAreaElement>('.send-popover__input')!;
        textarea.focus();
        textarea.setSelectionRange(7, 7);

        footerLeft.querySelector<HTMLButtonElement>('[data-action="insert-comments"]')!.click();
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        const panelSurface = shadow.querySelector<HTMLElement>('.panel-window--reader')!;
        const pickerLayer = panelSurface.querySelector<HTMLElement>('.comment-prompt-picker-layer')!;
        expect(pickerLayer.parentElement).toBe(panelSurface);
        expect(pickerLayer.closest('.send-popover')).toBeNull();
        panelSurface.querySelector<HTMLButtonElement>('.comment-prompt-picker__item[data-prompt-id="strict"]')!.click();
        await Promise.resolve();

        expect(textarea.value).toBe(
            [
                'Hello ',
                'Review these comments:',
                '',
                '1. Regarding',
                '   `alpha()`',
                '   My comment is:',
                '   Tighten wording.',
                'world',
            ].join('\n'),
        );
        expect(textarea.selectionStart).toBe(textarea.selectionEnd);
        expect(textarea.selectionStart).toBe(textarea.value.indexOf('world'));
    });

    it('loads reader prompts on demand and keeps picker preview text to one row', async () => {
        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const adapter = {
            getComposerInputElement: () => null,
            getComposerSendButtonElement: () => null,
        } as any;
        const listReaderPrompts = vi.fn(async () => [
            { id: 'fresh', title: 'Fresh Prompt', content: 'Fresh shared prompt with {{cursor}}\na deliberately long body that should not wrap in the picker row.' },
        ]);

        const pop = new SendPopover();
        pop.open({
            shadow,
            anchor: footerLeft,
            sendPort: createContentSendPort(adapter),
            theme: 'light',
            initialText: 'Draft',
            commentInsert: {
                listReaderPrompts,
                template: [{ type: 'token', key: 'selected_source' }],
                promptPosition: 'top',
                comments: [],
            },
        });

        footerLeft.querySelector<HTMLButtonElement>('[data-action="insert-comments"]')!.click();
        await Promise.resolve();
        await Promise.resolve();

        expect(listReaderPrompts).toHaveBeenCalledTimes(1);
        const panelSurface = shadow.querySelector<HTMLElement>('.panel-window--reader')!;
        const promptItem = panelSurface.querySelector<HTMLButtonElement>('.comment-prompt-picker__item[data-prompt-id="fresh"]')!;
        expect(promptItem.querySelector('.comment-prompt-picker__item-title')?.textContent).toBe('Fresh Prompt');
        const preview = promptItem.querySelector<HTMLElement>('.comment-prompt-picker__item-content')!;
        expect(preview.textContent).toBe('Fresh shared prompt with a deliberately long body that should not wrap in the picker row.');
        expect(preview.textContent).not.toContain('{{cursor}}');
        expect(preview.textContent).not.toContain('\n');
    });

    it('keeps the insert comments action enabled when prompts are available even without reader annotations', async () => {
        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const adapter = {
            getComposerInputElement: () => null,
            getComposerSendButtonElement: () => null,
        } as any;

        const pop = new SendPopover();
        pop.open({
            shadow,
            anchor: footerLeft,
            sendPort: createContentSendPort(adapter),
            theme: 'light',
            initialText: 'Draft',
            commentInsert: {
                listReaderPrompts: async () => [{ id: 'strict', title: 'Strict', content: 'Please revise the content according to my annotations below.' }],
                template: [{ type: 'token', key: 'selected_source' }],
                promptPosition: 'top',
                comments: [],
            },
        });

        const textarea = footerLeft.querySelector<HTMLTextAreaElement>('.send-popover__input')!;
        textarea.focus();
        textarea.setSelectionRange(textarea.value.length, textarea.value.length);
        const button = footerLeft.querySelector<HTMLButtonElement>('[data-action="insert-comments"]');
        expect(button).toBeTruthy();
        expect(button?.disabled).toBe(false);
        expect(button?.querySelector('path[d="M12 7v6"]')).toBeTruthy();

        button?.click();
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        const panelSurface = shadow.querySelector<HTMLElement>('.panel-window--reader')!;
        panelSurface.querySelector<HTMLButtonElement>('.comment-prompt-picker__item[data-prompt-id="strict"]')!.click();
        await Promise.resolve();

        expect(textarea.value).toBe(
            [
                'Draft',
                'Please revise the content according to my annotations below.',
            ].join('\n'),
        );
    });

    it('keeps the send popover open long enough to insert annotations when the prompt is chosen via real pointer interaction', async () => {
        const host = document.createElement('div');
        document.body.appendChild(host);
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const adapter = {
            getComposerInputElement: () => null,
            getComposerSendButtonElement: () => null,
        } as any;

        const pop = new SendPopover();
        pop.open({
            shadow,
            anchor: footerLeft,
            sendPort: createContentSendPort(adapter),
            theme: 'light',
            initialText: 'Draft',
            commentInsert: {
                listReaderPrompts: async () => [{ id: 'strict', title: 'Strict', content: 'Please revise the content according to my annotations below.' }],
                template: [{ type: 'token', key: 'selected_source' }],
                promptPosition: 'top',
                comments: [],
            },
        });

        const textarea = footerLeft.querySelector<HTMLTextAreaElement>('.send-popover__input')!;
        textarea.focus();
        textarea.setSelectionRange(textarea.value.length, textarea.value.length);

        footerLeft.querySelector<HTMLButtonElement>('[data-action="insert-comments"]')!.click();
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        const opener = footerLeft.querySelector<HTMLButtonElement>('[data-action="insert-comments"]')!;
        const first = shadow.querySelector<HTMLButtonElement>('.comment-prompt-picker__item')!;
        first.focus();
        first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }));
        expect(shadow.querySelector('.comment-prompt-picker')).toBeNull();
        expect(shadow.activeElement === opener).toBe(true);
        expect(pop.isOpen()).toBe(true);
        opener.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        opener.click();
        await vi.waitFor(() => expect(shadow.querySelector('.comment-prompt-picker__item')).toBeTruthy());
        const promptButton = shadow.querySelector<HTMLButtonElement>('.comment-prompt-picker__item[data-prompt-id="strict"]')!;
        promptButton.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        promptButton.click();
        await Promise.resolve();

        expect(footerLeft.querySelector('.send-popover')).toBeTruthy();
        expect(textarea.value).toBe(
            [
                'Draft',
                'Please revise the content according to my annotations below.',
            ].join('\n'),
        );

        host.remove();
    });

    it('shows the prompt picker empty state when the provider returns no prompts', async () => {
        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const adapter = {
            getComposerInputElement: () => null,
            getComposerSendButtonElement: () => null,
        } as any;

        const pop = new SendPopover();
        pop.open({
            shadow,
            anchor: footerLeft,
            sendPort: createContentSendPort(adapter),
            theme: 'light',
            initialText: '',
            commentInsert: {
                listReaderPrompts: async () => [],
                template: [{ type: 'token', key: 'selected_source' }],
                promptPosition: 'top',
                comments: [],
            },
        });

        const button = footerLeft.querySelector<HTMLButtonElement>('[data-action="insert-comments"]');
        expect(button).toBeTruthy();
        expect(button?.disabled).toBe(false);

        button?.click();
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        expect(shadow.querySelector('.comment-prompt-picker__empty')?.textContent).toBe('readerCommentPromptPickerEmpty');
    });

    it('does not rewrite the official composer during open when reading an initial draft', async () => {
        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const composer = document.createElement('textarea');
        composer.value = 'seed';
        document.body.appendChild(composer);

        const adapter = {
            getComposerInputElement: () => composer,
            getComposerSendButtonElement: () => null,
            getComposerKind: () => 'textarea',
        } as any;

        const pop = new SendPopover();
        pop.open({ shadow, anchor: footerLeft, sendPort: createContentSendPort(adapter), theme: 'light' });
        await Promise.resolve();

        expect(composer.value).toBe('seed');

        pop.close(shadow, { syncBack: false });
        composer.remove();
    });

    it('keeps typing events inside the popover so host listeners cannot steal focus from the draft textarea', async () => {
        const host = document.createElement('div');
        document.body.appendChild(host);
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const composer = document.createElement('textarea');
        composer.value = 'seed';
        document.body.appendChild(composer);

        const adapter = {
            getComposerInputElement: () => composer,
            getComposerSendButtonElement: () => null,
            getComposerKind: () => 'textarea',
        } as any;

        const pop = new SendPopover();
        pop.open({ shadow, anchor: footerLeft, sendPort: createContentSendPort(adapter), theme: 'light' });
        await Promise.resolve();

        const textarea = footerLeft.querySelector<HTMLTextAreaElement>('.send-popover__input')!;
        const hostInputSpy = vi.fn(() => composer.focus());
        document.addEventListener('input', hostInputSpy);

        textarea.focus();
        textarea.value = 'hello';
        textarea.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, data: 'o', inputType: 'insertText' }));
        await Promise.resolve();

        expect(hostInputSpy).toHaveBeenCalledTimes(0);
        expect(shadow.activeElement).toBe(textarea);

        document.removeEventListener('input', hostInputSpy);
        pop.close(shadow, { syncBack: false });
        composer.remove();
        host.remove();
    });

    it('keeps pointer and focus events inside the popover draft textarea so host listeners cannot hijack focus on click', async () => {
        const host = document.createElement('div');
        document.body.appendChild(host);
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const composer = document.createElement('textarea');
        composer.value = 'seed';
        document.body.appendChild(composer);

        const adapter = {
            getComposerInputElement: () => composer,
            getComposerSendButtonElement: () => null,
            getComposerKind: () => 'textarea',
        } as any;

        const pop = new SendPopover();
        pop.open({ shadow, anchor: footerLeft, sendPort: createContentSendPort(adapter), theme: 'light' });
        await Promise.resolve();

        const textarea = footerLeft.querySelector<HTMLTextAreaElement>('.send-popover__input')!;
        const hostMouseDownSpy = vi.fn(() => composer.focus());
        const hostFocusSpy = vi.fn(() => composer.focus());
        document.addEventListener('mousedown', hostMouseDownSpy);
        document.addEventListener('focusin', hostFocusSpy);

        textarea.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
        textarea.focus();
        await Promise.resolve();

        expect(hostMouseDownSpy).toHaveBeenCalledTimes(0);
        expect(hostFocusSpy).toHaveBeenCalledTimes(0);
        expect(shadow.activeElement).toBe(textarea);

        document.removeEventListener('mousedown', hostMouseDownSpy);
        document.removeEventListener('focusin', hostFocusSpy);
        pop.close(shadow, { syncBack: false });
        composer.remove();
        host.remove();
    });

    it('does not surface a composer-not-found error when opened without an available composer input', async () => {
        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const adapter = {
            getComposerInputElement: () => null,
            getComposerSendButtonElement: () => null,
        } as any;

        const pop = new SendPopover();
        pop.open({ shadow, anchor: footerLeft, sendPort: createContentSendPort(adapter), theme: 'light', initialText: 'hi' });
        await Promise.resolve();

        const status = footerLeft.querySelector<HTMLElement>('.send-popover [data-role="status"]');
        expect(status?.textContent).toBe('');

        pop.close(shadow, { syncBack: false });
    });

    it('updates visible copy immediately when the locale changes', async () => {
        await setLocale('en');
        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });

        const panel = document.createElement('div');
        panel.className = 'panel-window panel-window--reader';
        const footerLeft = document.createElement('div');
        footerLeft.className = 'reader-footer__left';
        footerLeft.setAttribute('data-role', 'footer-left-actions');
        panel.appendChild(footerLeft);
        shadow.appendChild(panel);

        const adapter = {
            getComposerInputElement: () => null,
            getComposerSendButtonElement: () => null,
        } as any;

        const pop = new SendPopover();
        pop.open({ shadow, anchor: footerLeft, sendPort: createContentSendPort(adapter), theme: 'light', initialText: 'hi' });

        expect(footerLeft.querySelector('.send-popover__head strong')?.textContent).toBe('Send');
        expect(footerLeft.querySelector('.send-popover__resize-handle')?.getAttribute('aria-label')).toBe('Resize message window');

        await setLocale('zh_CN');
        await Promise.resolve();

        expect(footerLeft.querySelector('.send-popover__head strong')?.textContent).toBe('发送');
        expect(footerLeft.querySelector('.send-popover__resize-handle')?.getAttribute('aria-label')).toBe('调整消息窗口大小');

        pop.close(shadow, { syncBack: false });
    });
});
