import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const releaseVersion: string = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')).version;

vi.mock('@/drivers/shared/clients/bookmarksClient', () => ({
    bookmarksClient: {
        getChangelogNotice: vi.fn(async () => ({
            ok: true,
            data: {
                pendingVersion: null,
                lastShownVersion: null,
                reason: null,
                previousVersion: null,
            },
        })),
        ackChangelogNotice: vi.fn(async () => ({
            ok: true,
            data: {
                pendingVersion: null,
                lastShownVersion: '4.4.1',
                reason: null,
                previousVersion: '4.3.1',
            },
        })),
    },
}));

vi.mock('@/core/export/katexAssets', () => ({
    hasKatexMarkup: (html: string) => /\bkatex\b/.test(html || ''),
    getKatexCssWithRuntimeFontUrls: vi.fn(async () => ({
        mode: 'runtime-url',
        css: '@font-face{font-family:KaTeX_Main;src:url("chrome-extension://mock/vendor/katex/fonts/KaTeX_Main-Regular.woff2")}.katex{font-family:KaTeX_Main}.katex-display{display:block}',
    })),
    getKatexRuntimeFontFaceCss: vi.fn(async () => '@font-face{font-family:KaTeX_Main;src:url("chrome-extension://mock/vendor/katex/fonts/KaTeX_Main-Regular.woff2")}'),
}));

import { ReaderPanel } from '@/ui/content/reader/ReaderPanel';
import { getReaderPanelCss } from '@/ui/content/reader/readerPanelTemplate';
import { loadLatestChangelogEntry } from '@/ui/content/bookmarks/content/changelog';
import { bookmarksClient } from '@/drivers/shared/clients/bookmarksClient';
import { DEFAULT_SETTINGS } from '@/core/settings/types';
import { getKatexCssWithRuntimeFontUrls, getKatexRuntimeFontFaceCss } from '@/core/export/katexAssets';
import { clearReaderCommentScope, saveReaderComment } from '@/services/reader/commentSession';
import { browser } from '@/drivers/shared/browser';
import type { ReaderHostAdapter } from '@/ui/content/reader/ReaderHostAdapter';

async function flushMotionFrames(): Promise<void> {
    await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
}

describe('ReaderPanel presentation', () => {
    beforeEach(() => {
        vi.mocked(bookmarksClient.getChangelogNotice).mockResolvedValue({
            ok: true,
            data: {
                pendingVersion: null,
                lastShownVersion: null,
                reason: null,
                previousVersion: null,
            },
        } as any);
        vi.mocked(bookmarksClient.ackChangelogNotice).mockResolvedValue({
            ok: true,
            data: {
                pendingVersion: null,
                lastShownVersion: '4.4.1',
                reason: null,
                previousVersion: '4.3.1',
            },
        } as any);
    });

    afterEach(() => {
        // Finish the real close lifecycle before the DOM environment disappears;
        // otherwise its animation fallback can call popover cleanup after teardown.
        document.querySelector('#aimd-reader-panel-host')?.shadowRoot
            ?.querySelector('.panel-window--reader[data-motion-state="closing"]')
            ?.dispatchEvent(new Event('animationend', { bubbles: true }));
        vi.clearAllMocks();
        vi.useRealTimers();
        clearReaderCommentScope('reader-panel-comments-v1');
        document.querySelector('#aimd-reader-panel-host')?.remove();
    });

    it('opens on the Reader title and keeps later keyboard actions focusable', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show([{ id: 'start', userPrompt: 'Example', content: 'Reading' }], 0, 'light');
            const shadow = document.querySelector('#aimd-reader-panel-host')!.shadowRoot!;
            const title = shadow.querySelector<HTMLElement>('.panel-header__meta--reader')!;
            await vi.waitFor(() => expect(shadow.activeElement).toBe(title));
            expect(title.getAttribute('aria-labelledby')).toBe(title.querySelector('h2')!.id);
            expect(title.querySelector('h2')?.hidden).toBe(false);
            const css = getReaderPanelCss();
            expect(css).toContain('.panel-header__actions [data-action="reader-open-conversation"]');
            expect(css).toContain('.panel-header__meta--reader:focus-visible .aimd-icon');
            const action = shadow.querySelector<HTMLButtonElement>('[data-action="reader-copy"]')!;
            action.focus();
            expect(shadow.activeElement).toBe(action);
        } finally { panel.hide(); }
    });

    it('changes reading styles through settings without replacing the rendered message', async () => {
        const panel = new ReaderPanel();
        const onChange = vi.fn(async () => undefined);
        panel.setReaderSettingsController({ onChange });
        try {
            await panel.show([{ id: 'style', userPrompt: 'Question', content: '# Title\n\nBody with **emphasis**.' }], 0, 'light');
            const shadow = document.querySelector('#aimd-reader-panel-host')!.shadowRoot!;
            const body = shadow.querySelector('.reader-markdown')!;
            shadow.querySelector<HTMLButtonElement>('[data-action="reader-settings"]')!.click();
            await vi.waitFor(() => expect(shadow.activeElement?.getAttribute('data-action')).toBe('close'));
            const select = shadow.querySelector<HTMLSelectElement>('[data-role="reader-reading-style"]')!;
            expect(select.value).toBe('modern');
            select.focus();
            select.value = 'book';
            select.dispatchEvent(new Event('change', { bubbles: true }));
            await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith({ readingStyle: 'book' }));
            expect(shadow.querySelector('.panel-window--reader')?.getAttribute('data-reading-style')).toBe('book');
            expect(shadow.querySelector('.reader-markdown')).toBe(body);
            await vi.waitFor(() => expect(shadow.activeElement?.getAttribute('data-role')).toBe('reader-reading-style'));
            onChange.mockRejectedValueOnce(new Error('offline'));
            const next = shadow.querySelector<HTMLSelectElement>('[data-role="reader-reading-style"]')!;
            next.value = 'document'; next.dispatchEvent(new Event('change', { bubbles: true }));
            await vi.waitFor(() => expect(shadow.querySelector('.panel-window--reader')?.getAttribute('data-reading-style')).toBe('book'));
            expect(shadow.querySelector('.reader-markdown')).toBe(body);
        } finally { panel.hide(); }
    });

    it('shows and acknowledges the shared changelog notice when opening reader with a pending version', async () => {
        vi.mocked(bookmarksClient.getChangelogNotice).mockResolvedValueOnce({
            ok: true,
            data: {
                pendingVersion: releaseVersion,
                lastShownVersion: null,
                reason: 'update',
                previousVersion: '6.0.0',
            },
        } as any);
        const panel = new ReaderPanel();

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light', {
                profile: 'conversation-reader',
            });
            await Promise.resolve();

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;
            const modal = shadow.querySelector<HTMLElement>('.mock-modal');

            expect(modal?.querySelector('.mock-modal__title-copy strong')?.textContent).toBe(`What's new in AI-MarkDone ${releaseVersion}`);
            expect(modal?.querySelector('.changelog-notice-modal__date')?.textContent).toBe(loadLatestChangelogEntry()?.date);
            expect(modal?.classList.contains('mock-modal--changelog')).toBe(true);
            const noticeStyle = modal?.querySelector('style')?.textContent ?? '';
            expect(noticeStyle).toContain('.changelog-notice-modal .info-copy');
            expect(noticeStyle).not.toMatch(/^\.(?:info-|changelog-entry-)/m);
            expect(modal?.querySelector('.changelog-notice-modal__content')?.textContent?.trim()).toBeTruthy();
            expect(Array.from(modal?.querySelectorAll<HTMLButtonElement>('.mock-modal__button') ?? []).map((button) => button.textContent)).toEqual(['OK']);

            const okButton = modal?.querySelector<HTMLButtonElement>('.mock-modal__button');
            okButton?.click();
            await Promise.resolve();

            expect(bookmarksClient.ackChangelogNotice).toHaveBeenCalledWith(releaseVersion);
        } finally {
            panel.hide();
        }
    });

    it('does not show the shared changelog notice in reader when no pending version exists', async () => {
        const panel = new ReaderPanel();

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light', {
                profile: 'conversation-reader',
            });
            await Promise.resolve();

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;

            expect(shadow.querySelector('.mock-modal')).toBeNull();
            expect(bookmarksClient.ackChangelogNotice).not.toHaveBeenCalled();
        } finally {
            panel.hide();
        }
    });

    it('disables a custom Reader action when its current item is unavailable', async () => {
        const panel = new ReaderPanel();
        const onClick = vi.fn();

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light', {
                profile: 'conversation-reader',
                actions: [{
                    id: 'bookmark_toggle',
                    label: 'Bookmark',
                    icon: '<svg viewBox="0 0 16 16"></svg>',
                    isEnabled: () => false,
                    onClick,
                }],
            });

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const button = host.shadowRoot?.querySelector<HTMLButtonElement>('[data-role="header-custom-actions"] button');

            expect(button?.disabled).toBe(true);
        } finally {
            panel.hide();
        }
    });

    it('renders the mock-based reader shell with static header meta and conversation sections', async () => {
        const panel = new ReaderPanel();
        const longPrompt = '1234567890123456789012345678901234567890-extra prompt';

        try {
            await panel.show([{ id: 'a', userPrompt: longPrompt, content: 'md1' }], 0, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const backdropRoot = shadow.querySelector<HTMLElement>('[data-role="overlay-backdrop-root"]');
            const surfaceRoot = shadow.querySelector<HTMLElement>('[data-role="overlay-surface-root"]');
            const panelWindow = shadow.querySelector<HTMLElement>('.panel-window.panel-window--reader');
            const headerMeta = shadow.querySelector<HTMLElement>('.panel-window--reader .panel-header__meta--reader');
            const headerTitle = shadow.querySelector<HTMLElement>('.panel-window--reader .panel-header__meta h2');
            const pageCounter = shadow.querySelector<HTMLElement>('.panel-window--reader .reader-header-page');
            const userSection = shadow.querySelector<HTMLElement>('.reader-message--user');
            const assistantSection = shadow.querySelector<HTMLElement>('.reader-message--assistant');
            const markdownRoot = shadow.querySelector<HTMLElement>('.reader-markdown');
            const hint = shadow.querySelector<HTMLElement>('.reader-footer__meta .hint');
            const footerPage = shadow.querySelector<HTMLInputElement>('[data-role="reader-page-input"]');
            const katexLink = shadow.querySelector<HTMLLinkElement>('link[data-aimd-style-link="aimd-reader-panel-katex"]');
            const readerSource = fs.readFileSync(path.join(process.cwd(), 'src/ui/content/reader/ReaderPanel.ts'), 'utf8');
            const templateSource = ['readerPanelTemplate.ts', 'readerPanelBase.css', 'readerPanelLayout.css', 'readerPanelContent.css'].map(file => fs.readFileSync(path.join(process.cwd(), 'src/ui/content/reader', file), 'utf8')).join('\n');

            expect(backdropRoot?.querySelector('.panel-stage__overlay')).toBeTruthy();
            expect(surfaceRoot).toBeTruthy();
            expect(panelWindow).toBeTruthy();
            expect(headerMeta).toBeTruthy();
            expect(headerTitle?.textContent).toBeTruthy();
            expect(pageCounter?.textContent).toBe('1/1');
            expect(userSection?.textContent).toContain('Question');
            expect(userSection?.textContent).toContain(longPrompt);
            expect(assistantSection?.textContent).toContain('AI');
            expect(markdownRoot?.textContent).toContain('md1');
            expect(hint).toBeNull();
            expect(footerPage?.value).toBe('1');
            expect(readerSource).toContain('OverlaySession');
            expect(readerSource).not.toContain('mountOverlaySurfaceHost');
            expect(templateSource).toContain('getPanelChromeCss()');
            expect(templateSource).toContain('.panel-window--reader {');
            expect(templateSource).not.toContain('top: var(--aimd-panel-top);');
            expect(katexLink?.rel).toBe('stylesheet');
        } finally {
            panel.hide();
        }
    });

    it('localizes both conversation section labels through the Reader label contract', async () => {
        const getMessage = vi.spyOn(browser.i18n, 'getMessage').mockImplementation((key: string) => ({
            btnReader: '阅读器',
            readerUserMessageLabel: '用户消息',
            readerAssistantMessageLabel: 'AI 回复',
        })[key] ?? '');
        const panel = new ReaderPanel();

        try {
            await panel.show([{ id: 'a', userPrompt: '问题', content: '答案' }], 0, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;

            expect(shadow.querySelector('.reader-message--user .reader-message__label')?.textContent).toBe('用户消息');
            expect(shadow.querySelector('.reader-message--assistant .reader-message__label')?.textContent).toBe('AI 回复');
        } finally {
            panel.hide();
            getMessage.mockRestore();
        }
    });

    it('injects self-contained KaTeX styles when Reader content contains formulas', async () => {
        const panel = new ReaderPanel();

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'Inline $x+y$ math.' }], 0, 'light');
            await Promise.resolve();
            await Promise.resolve();

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;
            const markdownRoot = shadow.querySelector<HTMLElement>('.reader-markdown');
            const katexLink = shadow.querySelector<HTMLLinkElement>('link[data-aimd-style-link="aimd-reader-panel-katex"]');
            const katexEmbeddedStyle = shadow.querySelector<HTMLStyleElement>('style[data-aimd-style-link="aimd-reader-panel-katex-embedded"]');
            const katexFontFaceStyle = document.querySelector<HTMLStyleElement>('style[data-aimd-style-link="aimd-reader-katex-font-faces"]');

            expect(markdownRoot?.querySelector('.katex')).toBeTruthy();
            expect(katexLink?.rel).toBe('stylesheet');
            expect(getKatexCssWithRuntimeFontUrls).toHaveBeenCalledWith(expect.stringContaining('katex'));
            expect(getKatexRuntimeFontFaceCss).toHaveBeenCalledTimes(1);
            expect(katexEmbeddedStyle?.textContent).toContain('.katex{font-family:KaTeX_Main}');
            expect(katexFontFaceStyle?.textContent).toContain('@font-face{font-family:KaTeX_Main');
        } finally {
            panel.hide();
        }
    });

    it('shows a delayed shared preview tooltip when hovering a pager dot', async () => {
        vi.useFakeTimers();
        const panel = new ReaderPanel();

        try {
            await panel.show(
                [
                    { id: 'a', userPrompt: 'First prompt preview', content: 'md1' },
                    { id: 'b', userPrompt: 'Second prompt preview', content: 'md2' },
                ],
                0,
                'light'
            );

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const secondDot = shadow.querySelectorAll<HTMLButtonElement>('.reader-dots .reader-dot')[1]!;
            vi.spyOn(secondDot, 'getBoundingClientRect').mockReturnValue({
                x: 320,
                y: 240,
                left: 320,
                top: 240,
                width: 30,
                height: 30,
                right: 350,
                bottom: 270,
                toJSON: () => ({}),
            } as DOMRect);

            secondDot.dispatchEvent(new Event('pointerover', { bubbles: true }));
            vi.advanceTimersByTime(180);

            const tooltip = shadow.querySelector<HTMLElement>('.aimd-tooltip[data-variant="preview"]');
            expect(tooltip).toBeTruthy();
            expect(tooltip?.textContent).toContain('2');
            expect(tooltip?.textContent).toContain('Second prompt preview');
            expect(shadow.querySelector('style[data-aimd-tooltip-style="1"]')).toBeTruthy();

            secondDot.dispatchEvent(new Event('pointerout', { bubbles: true }));
            expect(shadow.querySelector('.aimd-tooltip')).toBeNull();
        } finally {
            panel.hide();
        }
    });

    it('uses the conversation-reader profile to hide the open-conversation header control', async () => {
        const panel = new ReaderPanel();

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light', {
                profile: 'conversation-reader',
            });

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;

            expect(shadow.querySelector('[data-action="reader-open-conversation"]')).toBeNull();
        } finally {
            panel.hide();
        }
    });

    it('keeps one reader host and cancels its close when reopened before the animation ends', async () => {
        const panel = new ReaderPanel();
        const opener = document.createElement('button');
        document.body.append(opener);
        opener.focus();

        await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light');

        const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
        const shadow = host.shadowRoot as ShadowRoot;
        const shell = shadow.querySelector<HTMLElement>('.panel-window--reader');

        shadow.querySelector<HTMLButtonElement>('[data-action="reader-settings"]')!.focus();
        panel.hide();

        expect(document.querySelector('#aimd-reader-panel-host')).toBeTruthy();
        expect(shell?.dataset.motionState).toBe('closing');

        await panel.show([{ id: 'b', userPrompt: 'Next prompt', content: 'md2' }], 0, 'light');

        expect(document.querySelectorAll('#aimd-reader-panel-host')).toHaveLength(1);
        expect(document.querySelector('#aimd-reader-panel-host')).toBe(host);
        expect(shell?.dataset.motionState).not.toBe('closing');
        shell?.dispatchEvent(new Event('animationend', { bubbles: true }));
        await Promise.resolve();

        expect(document.querySelector('#aimd-reader-panel-host')).toBe(host);

        if (shell) shell.dataset.motionState = 'closing';
        panel.hide();
        expect(document.querySelector('#aimd-reader-panel-host')).toBeNull();
        expect(document.activeElement === opener).toBe(true);
        opener.remove();
    });

    it('does not render the open-conversation header control when no callback or conversation url is available', async () => {
        const panel = new ReaderPanel();

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1', meta: { url: '   ' } as any }], 0, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;

            expect(shadow.querySelector('[data-action="reader-open-conversation"]')).toBeNull();
        } finally {
            panel.hide();
        }
    });

    it('uses the bookmark-preview profile to keep the open-conversation header control available', async () => {
        const panel = new ReaderPanel();

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light', {
                profile: 'bookmark-preview',
                onOpenConversation: async () => undefined,
            });

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;

            expect(shadow.querySelector('[data-action="reader-open-conversation"]')).toBeTruthy();
        } finally {
            panel.hide();
        }
    });

    it('routes external conversation navigation through the Reader host adapter', async () => {
        const openExternal = vi.fn();
        const hostAdapter: ReaderHostAdapter = {
            document,
            window,
            resolveAssetUrl: (assetPath) => assetPath,
            openExternal,
        };
        const panel = new ReaderPanel(hostAdapter);

        try {
            await panel.show([{
                id: 'a',
                userPrompt: 'Prompt',
                content: 'md1',
                meta: { url: 'https://chatgpt.com/c/example' },
            }], 0, 'light', { profile: 'bookmark-preview' });

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const button = host.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="reader-open-conversation"]');
            button?.click();
            await Promise.resolve();

            expect(openExternal).toHaveBeenCalledOnce();
            expect(openExternal).toHaveBeenCalledWith('https://chatgpt.com/c/example');
        } finally {
            panel.hide();
        }
    });

    it('keeps the tokenized markdown theme as the only shipped reader body styling', async () => {
        const panel = new ReaderPanel();

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: '# Title\\n\\n```ts\\nconst x = 1;\\n```' }], 0, 'dark', {
                profile: 'conversation-reader',
            });

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const markdownRoot = shadow.querySelector<HTMLElement>('.reader-markdown.markdown-body');
            const styleText = Array.from(shadow.querySelectorAll('style')).map((node) => node.textContent ?? '').join('\n');

            expect(markdownRoot).toBeTruthy();
            expect(styleText).toContain('var(--aimd-text-primary)');
            expect(styleText).not.toContain('#478be6');
            expect(styleText).not.toContain('github-markdown');
            expect(shadow.querySelector('.reader-footer__left')).toBeTruthy();
        } finally {
            panel.hide();
        }
    });

    it('uses a configured reader content width while keeping the panel-width clamp', async () => {
        const panel = new ReaderPanel();
        panel.setContentMaxWidthPx(1280);

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = (host as any).shadowRoot as ShadowRoot;
            const content = shadow.querySelector<HTMLElement>('.reader-content');
            const styleText = Array.from(shadow.querySelectorAll('style')).map((node) => node.textContent ?? '').join('\n');

            expect(content?.style.getPropertyValue('--_reader-content-max-width')).toBe('1280px');
            expect(styleText).toContain('max-width: min(var(--_reader-content-max-width, 1000px), 100%);');
        } finally {
            panel.hide();
        }
    });

    it('opens Reader settings from the header and applies font-size changes live', async () => {
        const panel = new ReaderPanel();
        const onChange = vi.fn(async () => undefined);
        panel.setReaderSettings({
            ...DEFAULT_SETTINGS.reader,
            detachedNoticeConfirmed: true,
        });
        panel.setReaderSettingsController({ onChange });

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light');
            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;
            const originalBody = shadow.querySelector('.reader-body');
            const originalText = shadow.querySelector('.reader-markdown')!.firstChild;
            const shell = shadow.querySelector<HTMLElement>('.panel-window--reader')!;

            shadow.querySelector<HTMLButtonElement>('[data-action="reader-settings"]')!.click();
            const settingsPanel = shadow.querySelector<HTMLElement>('.panel-window--reader-settings')!;
            expect(settingsPanel).toBeTruthy();
            expect(settingsPanel.querySelector('.reader-settings-popover__footer-hint')).toBeNull();
            expect(settingsPanel.querySelector('.panel-header__actions .reader-settings-dialog__close')).toBeTruthy();
            expect(getReaderPanelCss()).toContain('.panel-window--reader > .panel-header .panel-header__actions {');

            settingsPanel.querySelector<HTMLButtonElement>('[data-action="reader-settings-font-increase"]')!.click();
            await Promise.resolve();

            expect(onChange).toHaveBeenCalledWith({ bodyFontSizePx: 17 });
            expect(shell.getAttribute('style')).toContain('--aimd-reader-markdown-body-size: 17px');
            expect(settingsPanel.isConnected).toBe(true);

            const contentWidth = settingsPanel.querySelector<HTMLInputElement>('[data-role="reader-settings-content-width"]')!;
            expect(contentWidth.type).toBe('range');
            expect(contentWidth.min).toBe('480');
            expect(contentWidth.max).toBe('1600');
            expect(contentWidth.step).toBe('20');
            expect(contentWidth.value).toBe('1000');

            contentWidth.value = '1531';
            contentWidth.dispatchEvent(new Event('change', { bubbles: true }));
            await Promise.resolve();
            await Promise.resolve();

            expect(shadow.querySelector('.reader-body') === originalBody).toBe(true);
            expect(shadow.querySelector('.reader-markdown')!.firstChild === originalText).toBe(true);
            expect(shadow.querySelector<HTMLElement>('.reader-content')!.style.getPropertyValue('--_reader-content-max-width')).toBe('1540px');
            expect(onChange).toHaveBeenCalledWith({ contentMaxWidthPx: 1540 });
            expect(settingsPanel.querySelector<HTMLElement>('[data-role="reader-settings-content-width-value"]')?.textContent).toBe('1540px');
            expect(settingsPanel.isConnected).toBe(true);

            settingsPanel.querySelector<HTMLButtonElement>('[data-action="reader-settings-detached-notice-reset"]')!.click();
            await Promise.resolve();

            expect(onChange).toHaveBeenCalledWith({ detachedNoticeConfirmed: false });
        } finally {
            panel.hide();
        }
    });

    it('keeps Reader settings in charge of focus and Escape across size adjustments', async () => {
        const panel = new ReaderPanel();
        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light');
            const shadow = document.getElementById('aimd-reader-panel-host')!.shadowRoot!;
            const gear = () => shadow.querySelector<HTMLButtonElement>('[data-action="reader-settings"]')!;
            gear().focus();
            gear().dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            gear().click();
            const settings = shadow.querySelector<HTMLElement>('.reader-settings-popover--display')!;
            await vi.waitFor(() => expect(shadow.activeElement?.getAttribute('data-action')).toBe('close'));
            const plus = () => settings.querySelector<HTMLButtonElement>('[data-action="reader-settings-font-increase"]')!;
            plus().focus();
            for (const size of [17, 18]) {
                plus().click();
                await flushMotionFrames();
                expect(settings.querySelector('[data-role="reader-settings-body-font-size-value"]')?.textContent).toBe(`${size}px`);
                expect(shadow.activeElement?.getAttribute('data-action')).toBe('reader-settings-font-increase');
            }
            const width = settings.querySelector<HTMLInputElement>('.reader-settings-slider')!;
            width.focus();
            width.value = '1020';
            width.dispatchEvent(new Event('change', { bubbles: true }));
            await flushMotionFrames();
            expect(shadow.activeElement?.getAttribute('data-role')).toBe('reader-settings-content-width');
            const escape = (isComposing: boolean) => shadow.activeElement!.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Escape', bubbles: true, composed: true, cancelable: true, isComposing,
            }));
            escape(true);
            expect(settings.isConnected).toBe(true);
            escape(false);
            expect(settings.isConnected).toBe(false);
            expect(shadow.activeElement?.getAttribute('data-action')).toBe('reader-settings');
            expect(shadow.querySelector('.panel-window--reader')?.getAttribute('data-motion-state')).not.toBe('closing');
        } finally { panel.hide(); }
    });

    it.each([true, false])('keeps newer confirmed Reader controls when an earlier preview finishes (success: %s)', async success => {
        const panel = new ReaderPanel();
        let finish!: () => void;
        panel.setReaderSettings(structuredClone(DEFAULT_SETTINGS.reader));
        panel.setReaderSettingsController({
            onChange: () => new Promise<void>((resolve, reject) => {
                finish = () => success ? resolve() : reject(new Error('Not saved'));
            }),
        });
        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light');
            const shadow = document.getElementById('aimd-reader-panel-host')!.shadowRoot!;
            const trigger = shadow.querySelector<HTMLButtonElement>('[data-action="reader-settings"]')!;
            trigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            trigger.click();
            shadow.querySelector<HTMLButtonElement>('[data-action="reader-settings-font-increase"]')!.click();
            panel.setReaderSettings({ ...structuredClone(DEFAULT_SETTINGS.reader), bodyFontSizePx: 20 });
            finish();
            await new Promise(resolve => setTimeout(resolve, 0));
            expect(shadow.querySelector('[data-role="reader-settings-body-font-size-value"]')?.textContent).toBe('20px');
            expect(shadow.querySelector('.panel-window--reader')?.getAttribute('style')).toContain('--aimd-reader-markdown-body-size: 20px');
        } finally { panel.hide(); }
    });

    it('rolls a Reader settings preview back and reports a rejected canonical write', async () => {
        const panel = new ReaderPanel();
        panel.setReaderSettings({
            ...DEFAULT_SETTINGS.reader,
            detachedNoticeConfirmed: true,
        });
        panel.setReaderSettingsController({
            onChange: vi.fn(async () => {
                throw new Error('Settings write was not confirmed');
            }),
        });

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light');
            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;
            const shell = shadow.querySelector<HTMLElement>('.panel-window--reader')!;

            shadow.querySelector<HTMLButtonElement>('[data-action="reader-settings"]')!.click();
            const settingsPanel = shadow.querySelector<HTMLElement>('.panel-window--reader-settings')!;
            settingsPanel.querySelector<HTMLButtonElement>('[data-action="reader-settings-font-increase"]')!.click();
            await Promise.resolve();
            await Promise.resolve();

            expect(shell.getAttribute('style')).toContain('--aimd-reader-markdown-body-size: 16px');
            expect(settingsPanel.querySelector<HTMLElement>('[data-role="reader-settings-body-font-size-value"]')?.textContent)
                .toBe('16px');
            expect(shadow.querySelector<HTMLElement>('[data-field="status"]')?.textContent)
                .toBe('Settings write was not confirmed');
        } finally {
            panel.hide();
        }
    });

    it('keeps Reader settings rows content-sized when opened from the header', async () => {
        const panel = new ReaderPanel();
        panel.setReaderSettings({
            ...DEFAULT_SETTINGS.reader,
            detachedNoticeConfirmed: true,
        });

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light');
            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;

            shadow.querySelector<HTMLButtonElement>('[data-action="reader-settings"]')!.click();
            const settingsPanel = shadow.querySelector<HTMLElement>('.panel-window--reader-settings')!;
            const styleText = Array.from(shadow.querySelectorAll('style')).map((node) => node.textContent ?? '').join('\n');

            expect(settingsPanel).toBeTruthy();
            expect(styleText).toContain('.dialog-body--reader-settings {');
            expect(styleText).toContain('grid-auto-rows: max-content;');
            expect(styleText).toContain('align-content: start;');
        } finally {
            panel.hide();
        }
    });

    it('sets prompt placement from the Reader gear and retains the active choice after save', async () => {
        const panel = new ReaderPanel();
        const onChange = vi.fn(async () => undefined);
        panel.setReaderSettings(structuredClone(DEFAULT_SETTINGS.reader));
        panel.setReaderSettingsController({ onChange });
        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light');
            const shadow = document.querySelector('#aimd-reader-panel-host')!.shadowRoot!;
            shadow.querySelector<HTMLButtonElement>('[data-action="reader-settings"]')!.click();
            shadow.querySelector<HTMLElement>('[data-role="reader-more-settings"] summary')!.click();
            const choices = () => shadow.querySelectorAll<HTMLButtonElement>('[data-role="reader-prompt-position"] button');
            expect(choices()).toHaveLength(2);
            expect(choices()[0].getAttribute('aria-pressed')).toBe('true');
            choices()[1].focus();
            choices()[1].click();
            await vi.waitFor(() => expect(choices()[1].getAttribute('aria-pressed')).toBe('true'));
            expect(onChange).toHaveBeenCalledWith({ commentExport: { promptPosition: 'bottom' } });
            expect(shadow.activeElement).toBe(choices()[1]);
        } finally { panel.hide(); }
    });

    it('owns Reader settings and template dialogs as nested surfaces with deterministic Escape focus return', async () => {
        const panel = new ReaderPanel();
        panel.setReaderSettings({
            ...DEFAULT_SETTINGS.reader,
            detachedNoticeConfirmed: true,
        });

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light');
            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;
            const settingsTrigger = shadow.querySelector<HTMLButtonElement>('[data-action="reader-settings"]')!;
            settingsTrigger.focus();
            settingsTrigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            settingsTrigger.click();

            const settingsPanel = shadow.querySelector<HTMLElement>('.reader-settings-popover--display')!;
            expect(settingsPanel.dataset.aimdSurfaceProfile).toBe('anchored');
            for (const selector of ['[data-action="reader-settings-font-decrease"]', '[data-action="reader-settings-font-increase"]', '.reader-settings-slider']) {
                expect(settingsPanel.querySelector(selector)?.getAttribute('aria-label')?.trim(), selector).toBeTruthy();
            }
            const choices = settingsPanel.querySelectorAll<HTMLElement>('.reader-settings-segmented__button');
            expect(choices.length).toBeGreaterThan(1);
            for (const choice of choices) expect(choice.getAttribute('aria-pressed')).toBe(String(choice.dataset.active === '1'));
            expect(getReaderPanelCss()).toContain('input:focus-visible + .reader-settings-toggle__track');
            expect(settingsPanel.classList.contains('aimd-material-surface')).toBe(true);
            expect(settingsPanel.querySelector('.panel-header.aimd-material-chrome')).toBeTruthy();
            expect(settingsPanel.getAttribute('role')).toBe('dialog');
            expect(settingsPanel.getAttribute('aria-modal')).toBe('false');

            const templateTrigger = settingsPanel.querySelector<HTMLButtonElement>('[data-action="reader-settings-comment-template"]')!;
            templateTrigger.focus();
            templateTrigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            templateTrigger.click();
            const templatePanel = shadow.querySelector<HTMLElement>('.reader-settings-popover--template')!;
            expect(templatePanel.dataset.aimdSurfaceProfile).toBe('panel');
            const templateEditor = templatePanel.querySelector<HTMLElement>('[data-role="commentTemplate"]')!;
            expect(templatePanel.classList.contains('aimd-material-surface')).toBe(true);
            expect(templatePanel.classList.contains('flat-workflow')).toBe(true);
            expect(templateEditor.classList.contains('flat-workflow__input')).toBe(true);
            expect(templatePanel.querySelector('[data-role="preview"].flat-workflow__quote')).toBeTruthy();
            templateEditor.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            expect(templatePanel.isConnected).toBe(true);
            templateEditor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, composed: true, cancelable: true }));
            expect(templatePanel.isConnected).toBe(true);

            templatePanel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
            expect(shadow.querySelector('.reader-settings-popover--template')).toBeNull();
            expect(shadow.querySelector('.reader-settings-popover--display')).toBe(settingsPanel);
            expect(shadow.activeElement).toBe(templateTrigger);

            settingsPanel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
            expect(shadow.querySelector('.reader-settings-popover--display')).toBeNull();
            expect(shadow.activeElement).toBe(settingsTrigger);
        } finally {
            panel.hide();
        }
    });

    it('routes Reader settings Prompt management through the shared manager only', async () => {
        const panel = new ReaderPanel();
        const onOpenManager = vi.fn(async () => undefined);
        panel.setReaderSettings({
            ...DEFAULT_SETTINGS.reader,
            detachedNoticeConfirmed: true,
        });
        panel.setPromptManagerController({ onOpenManager });

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light');
            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;

            shadow.querySelector<HTMLButtonElement>('[data-action="reader-settings"]')!.click();
            const settingsPanel = shadow.querySelector<HTMLElement>('.panel-window--reader-settings')!;
            const promptButton = settingsPanel.querySelector<HTMLButtonElement>('[data-action="reader-settings-prompt-manager"]')!;
            promptButton.click();
            await Promise.resolve();

            expect(onOpenManager).toHaveBeenCalledWith(promptButton);
            expect(shadow.querySelector('.reader-prompt-settings')).toBeNull();
        } finally {
            panel.hide();
        }
    });

    it('loads current shared Prompts into the optional annotation-copy select and preview', async () => {
        clearReaderCommentScope('reader-panel-comments-v1');
        saveReaderComment('reader-panel-comments-v1', {
            id: 'comment-1',
            itemId: 'a',
            quoteText: 'alpha',
            sourceMarkdown: '`alpha()`',
            comment: 'Tighten wording.',
            selectors: {
                textQuote: { exact: 'alpha', prefix: '', suffix: '' },
                textPosition: { start: 0, end: 5 },
                domRange: null,
                atomicRefs: [],
            },
            createdAt: 1,
            updatedAt: 1,
        });
        const panel = new ReaderPanel();
        const listReaderPrompts = vi.fn(async () => [
            { id: 'fresh', title: 'Fresh Shared Prompt', content: 'Use the current shared prompt with a long body that should stay out of the picker row.' },
        ]);
        panel.setReaderSettings({
            ...DEFAULT_SETTINGS.reader,
            commentExport: {
                ...DEFAULT_SETTINGS.reader.commentExport,
                prompts: [{ id: 'legacy', title: 'Legacy Snapshot', content: 'Do not use this snapshot.' }],
            },
        });
        panel.setPromptManagerController({
            onOpenManager: vi.fn(async () => undefined),
            listReaderPrompts,
        });

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'alpha' }], 0, 'light');
            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;

            const trigger = shadow.querySelector<HTMLButtonElement>('[data-action="reader-copy-comments"]')!;
            trigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            trigger.click();
            await vi.waitFor(() => expect(shadow.querySelector('.reader-comment-export')).toBeTruthy());

            expect(listReaderPrompts).toHaveBeenCalledTimes(1);
            const exporting = shadow.querySelector<HTMLElement>('.reader-comment-export')!;
            const select = exporting.querySelector<HTMLSelectElement>('[data-role="prompt-select"]')!;
            expect(select.querySelector('option[value="fresh"]')?.textContent).toBe('Fresh Shared Prompt');
            expect(select.querySelector('option[value="legacy"]')).toBeNull();
            expect(select.value).toBe('');
            const copy = exporting.querySelector<HTMLButtonElement>('[data-action="copy"]')!;
            expect(copy.disabled).toBe(true);
            exporting.querySelector<HTMLInputElement>('[data-annotation-id="comment-1"]')!.click();
            const disclosure = select.closest('details')!;
            disclosure.querySelector<HTMLElement>('summary')!.click();
            expect(disclosure.open).toBe(true);
            select.value = 'fresh';
            select.dispatchEvent(new Event('change', { bubbles: true }));
            expect(exporting.querySelector('[data-role="preview"]')?.textContent)
                .toContain('Use the current shared prompt with a long body that should stay out of the picker row.');
            expect(copy.disabled).toBe(false);
        } finally {
            panel.hide();
        }
    });

    it('does not open the retired Reader-only Prompt editor when no shared manager is available', async () => {
        const panel = new ReaderPanel();
        panel.setReaderSettings({
            ...DEFAULT_SETTINGS.reader,
            detachedNoticeConfirmed: true,
        });

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light');
            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;

            shadow.querySelector<HTMLButtonElement>('[data-action="reader-settings"]')!.click();
            const settingsPanel = shadow.querySelector<HTMLElement>('.panel-window--reader-settings')!;
            settingsPanel.querySelector<HTMLButtonElement>('[data-action="reader-settings-prompt-manager"]')!.click();
            await Promise.resolve();

            expect(shadow.querySelector('.reader-prompt-settings')).toBeNull();
        } finally {
            panel.hide();
        }
    });

    it('uses a custom close handler when the detached Reader owns the surface', async () => {
        const panel = new ReaderPanel();
        const onRequestClose = vi.fn(async () => undefined);

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light', {
                onRequestClose,
            });
            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;

            shadow.querySelector<HTMLButtonElement>('[data-action="close-panel"]')!.click();
            await Promise.resolve();

            expect(onRequestClose).toHaveBeenCalledTimes(1);
            expect(document.querySelector('#aimd-reader-panel-host')).toBeTruthy();
        } finally {
            panel.hide();
        }
    });

    it('opens in panel mode and persists center-symmetric resize as viewport ratios', async () => {
        const panel = new ReaderPanel();
        const onChange = vi.fn(async () => undefined);
        panel.setReaderSettings({
            ...DEFAULT_SETTINGS.reader,
            defaultOpenMode: 'panel',
            panelSizeRatio: { widthRatio: 0.6, heightRatio: 0.7 },
        });
        panel.setReaderSettingsController({ onChange });

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light');
            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;
            const shell = shadow.querySelector<HTMLElement>('.panel-window--reader')!;
            expect(shell.dataset.fullscreen).toBe('0');

            shell.getBoundingClientRect = () => ({
                x: 0,
                y: 0,
                left: 0,
                top: 0,
                right: 600,
                bottom: 500,
                width: 600,
                height: 500,
                toJSON: () => ({}),
            } as DOMRect);

            shadow.querySelector<HTMLElement>('[data-action="reader-panel-resize"]')!
                .dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 600, clientY: 500 }));
            document.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 650, clientY: 540 }));
            document.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 650, clientY: 540 }));

            expect(onChange).toHaveBeenCalledWith({
                panelSizeRatio: expect.objectContaining({
                    widthRatio: expect.any(Number),
                    heightRatio: expect.any(Number),
                }),
            });
        } finally {
            panel.hide();
        }
    });

    it('rolls a rejected panel resize back and reports the write failure without leaking a rejection', async () => {
        const panel = new ReaderPanel();
        panel.setReaderSettings({
            ...DEFAULT_SETTINGS.reader,
            defaultOpenMode: 'panel',
            panelSizeRatio: { widthRatio: 0.6, heightRatio: 0.7 },
        });
        panel.setReaderSettingsController({
            onChange: vi.fn(async () => {
                throw new Error('Panel size was not saved');
            }),
        });

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light');
            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;
            const shell = shadow.querySelector<HTMLElement>('.panel-window--reader')!;
            shell.getBoundingClientRect = () => ({
                x: 0,
                y: 0,
                left: 0,
                top: 0,
                right: 600,
                bottom: 500,
                width: 600,
                height: 500,
                toJSON: () => ({}),
            } as DOMRect);

            shadow.querySelector<HTMLElement>('[data-action="reader-panel-resize"]')!
                .dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 600, clientY: 500 }));
            document.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 650, clientY: 540 }));
            document.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 650, clientY: 540 }));

            await vi.waitFor(() => {
                const currentShell = shadow.querySelector<HTMLElement>('.panel-window--reader')!;
                expect(currentShell.style.getPropertyValue('--_reader-panel-width-ratio')).toBe('0.6');
                expect(currentShell.style.getPropertyValue('--_reader-panel-height-ratio')).toBe('0.7');
                expect(shadow.querySelector<HTMLElement>('[data-field="status"]')?.textContent)
                    .toBe('Panel size was not saved');
            });
        } finally {
            panel.hide();
        }
    });

    it('keeps the same shell mounted through async content rendering and promotes it to open after the entering frames', async () => {
        const panel = new ReaderPanel();

        try {
            await panel.show([{ id: 'a', userPrompt: 'Prompt', content: 'md1' }], 0, 'light');

            const host = document.querySelector('#aimd-reader-panel-host') as HTMLElement;
            const shadow = host.shadowRoot as ShadowRoot;
            const panelWindow = shadow.querySelector<HTMLElement>('.panel-window--reader');
            const backdrop = shadow.querySelector<HTMLElement>('.panel-stage__overlay');

            expect(panelWindow).toBeTruthy();
            expect(backdrop).toBeTruthy();

            await flushMotionFrames();

            expect(shadow.querySelector<HTMLElement>('.panel-window--reader')).toBe(panelWindow);
            expect(shadow.querySelector<HTMLElement>('.panel-stage__overlay')).toBe(backdrop);
            expect(panelWindow?.dataset.motionState).toBe('open');
            expect(backdrop?.dataset.motionState).toBe('open');
        } finally {
            panel.hide();
        }
    });

    it('keeps active icon buttons visually selected on hover and gives pagination dots hover affordances', () => {
        const source = ['readerPanelTemplate.ts', 'readerPanelBase.css', 'readerPanelLayout.css', 'readerPanelContent.css'].map(file => fs.readFileSync(path.join(process.cwd(), 'src/ui/content/reader', file), 'utf8')).join('\n');

        expect(source).toContain('.icon-btn--active:hover');
        expect(source).toContain('.reader-dot:hover');
        expect(source).toContain('.reader-dot:focus-visible');
        expect(source).toContain('.reader-dot:active');
        expect(source).toContain('.reader-ellipsis {');
        expect(source).toContain('.reader-ellipsis__dot');
    });

    it('uses shared panel title and body typography tokens instead of local raw reader sizes', () => {
        const source = ['readerPanelTemplate.ts', 'readerPanelBase.css', 'readerPanelLayout.css', 'readerPanelContent.css'].map(file => fs.readFileSync(path.join(process.cwd(), 'src/ui/content/reader', file), 'utf8')).join('\n');

        expect(source).not.toContain('--aimd-panel-title-size: var(--aimd-panel-title-size-compact);');
        expect(source).toContain('.reader-message__body--prompt {');
        expect(source).toContain('.reader-message__body--prompt-truncated {');
        expect(source).toContain('.reader-message__ellipsis-line {');
        expect(source).toContain('font-size: var(--aimd-reader-markdown-body-size, var(--aimd-text-base));');
        expect(source).toContain('line-height: var(--aimd-leading-reading);');
        expect(source).not.toContain('font-size: 17px;');
    });

    it('keeps atomic reader selection styles local, token-driven, and lightly rounded', () => {
        const source = ['readerPanelTemplate.ts', 'readerPanelBase.css', 'readerPanelLayout.css', 'readerPanelContent.css'].map(file => fs.readFileSync(path.join(process.cwd(), 'src/ui/content/reader', file), 'utf8')).join('\n');

        expect(source).toContain('[data-aimd-unit-state="selected"]');
        expect(source).toContain('--_reader-atomic-selected-bg');
        expect(source).toContain('var(--aimd-interactive-selected)');
        expect(source).toContain('.reader-markdown :where([data-aimd-unit-state="selected"]) {');
        expect(source).toContain('border-radius: var(--aimd-radius-sm);');
        expect(source).not.toContain('.reader-markdown :where([data-aimd-unit-state="selected"]) {\n  border-radius: 0;');
    });

    it('uses a light selection-container shadow while keeping individual controls on their own hover token path', () => {
        const source = ['readerPanelTemplate.ts', 'readerPanelBase.css', 'readerPanelLayout.css', 'readerPanelContent.css'].map(file => fs.readFileSync(path.join(process.cwd(), 'src/ui/content/reader', file), 'utf8')).join('\n');

        expect(source).toContain('--_reader-comment-floating-hover-bg');
        expect(source).toContain('--_reader-comment-floating-active-bg');
        expect(source).toContain('.reader-comment-action {');
        expect(source).toContain('.reader-comment-anchor {');
        const actionRow = source.match(/\.reader-comment-action \{([^}]+)\}/)?.[1] ?? '';
        expect(actionRow).toContain('box-shadow: var(--aimd-shadow-sm);');
        const actionButton = source.match(/\.reader-comment-action__button \{([^}]+)\}/)?.[1] ?? '';
        expect(actionButton).not.toContain('box-shadow');
        expect(actionButton).toContain('height: var(--aimd-size-control-icon-panel);');
        expect(source).toContain('.reader-comment-action__button:hover,');
        expect(source).toContain('.reader-comment-anchor:hover {');
        expect(source).not.toContain('.reader-comment-action__button:hover,\n.reader-comment-action__button:active {\n  color: var(--aimd-interactive-primary);\n}');
    });

    it('renders selection actions as floating controls instead of clipping them inside the markdown shell', () => {
        const source = ['readerPanelTemplate.ts', 'readerPanelBase.css', 'readerPanelLayout.css', 'readerPanelContent.css'].map(file => fs.readFileSync(path.join(process.cwd(), 'src/ui/content/reader', file), 'utf8')).join('\n');

        expect(source).toContain('.reader-comment-action {');
        expect(source).toContain('position: absolute;');
        expect(source).toContain('.reader-comment-anchor {');
        expect(source).toContain('position: absolute;');
    });

    it('keeps the sticky workspace scoped, token-driven, and drawer-only on narrow screens', () => {
        const source = ['readerPanelTemplate.ts', 'readerPanelBase.css', 'readerPanelLayout.css', 'readerPanelContent.css'].map(file => fs.readFileSync(path.join(process.cwd(), 'src/ui/content/reader', file), 'utf8')).join('\n');
        const stickyStart = source.indexOf('.reader-sticky-panel {');
        const stickyEnd = source.indexOf('.reader-body {', stickyStart);
        const stickyCss = source.slice(stickyStart, stickyEnd);
        const narrowStart = source.indexOf('@media (max-width: 900px)');
        const narrowEnd = source.indexOf('@media (max-width: 560px)', narrowStart);
        const narrowCss = source.slice(narrowStart, narrowEnd);

        expect(stickyCss).toContain('.reader-sticky-panel {');
        expect(stickyCss).toContain('max-width: 66.6667%;');
        expect(stickyCss).toContain('.reader-sticky-shell {');
        expect(stickyCss).toContain('.reader-sticky-block {');
        expect(stickyCss).toContain('grid-template-columns: var(--aimd-size-control-icon-panel) minmax(0, 1fr);');
        expect(stickyCss).toContain('justify-self: center;');
        expect(stickyCss).toContain('max-height: none;');
        expect(stickyCss).toContain('.reader-sticky-resize {');
        expect(stickyCss).toContain('var(--aimd-');
        expect(stickyCss).not.toContain('!important');
        expect(stickyCss).not.toContain('border: 1px solid var(--aimd-border-subtle);');
        expect(narrowCss).toContain('.reader-sticky-panel {');
        expect(narrowCss).toContain('position: absolute;');
        expect(narrowCss).toContain('box-shadow: var(--aimd-shadow-panel);');
        expect(narrowCss).not.toContain('grid-template-columns');
    });

    it('uses the shared hierarchy styling without hiding the reader outline at narrow widths', () => {
        const css = getReaderPanelCss();
        expect(css).toContain('.reader-outline-rail .aimd-outline-item');
        expect(css).toContain('repeating-linear-gradient');
        expect(css).toContain('var(--aimd-border-subtle)');
        expect(css).toContain('overflow-wrap:anywhere');
        expect(css).not.toMatch(/\.reader-outline-rail\s*\{\s*display:\s*none/);
        expect(css).not.toContain('!important');
    });

    it('aligns tool groups and reserves independent space for the resize grip and annotations', () => {
        const css = getReaderPanelCss();
        expect(css).toContain('min-block-size: var(--_reader-tools-height);');
        expect(css).toMatch(/\.panel-window--reader \.panel-header__actions\s*\{[^}]*justify-self: end;/);
        expect(css).toContain('padding-inline-end: var(--_reader-resize-gutter);');
        expect(css).toContain('margin-inline-end: var(--_reader-annotation-gutter);');
        expect(css).toContain('padding-inline-end: var(--_reader-annotation-gutter);');
        expect(css).toContain('@container reader-frame (max-height: 380px)');
    });

    it('keeps the Reader body as the main scroll owner and all chrome reachable at 320 by 568', () => {
        const css = getReaderPanelCss();
        const bodyWrap = css.slice(css.indexOf('.reader-body-wrap {'), css.indexOf('.reader-sticky-panel {'));
        const body = css.slice(css.indexOf('.reader-body {'), css.indexOf('.reader-body-wrap[data-has-outline'));
        const mobile = css.slice(css.indexOf('@media (max-width: 560px)'), css.indexOf('@media (max-height: 568px)'));
        const shortViewportStart = css.indexOf('@media (max-height: 568px)');
        const shortViewport = css.slice(shortViewportStart, css.indexOf('@media (prefers-reduced-motion: reduce)', shortViewportStart));

        expect(css).toMatch(/\.panel-window \{[\s\S]*?overflow: hidden;/);
        expect(bodyWrap).toContain('overflow: hidden;');
        expect(body).toContain('overflow: auto;');
        expect(body).toContain('overscroll-behavior: contain;');
        expect(mobile).toContain('.panel-window--reader {');
        expect(mobile).toContain('width: 100%;');
        expect(mobile).toContain('height: 100%;');
        expect(mobile).not.toContain('transform: none;');
        expect(mobile).toContain('.panel-header__actions {');
        expect(mobile).toContain('overflow-x: auto;');
        expect(mobile).toContain('.reader-settings-row {');
        expect(mobile).toContain('grid-template-columns: minmax(0, 1fr);');
        expect(mobile).toContain('.reader-footer__meta {');
        expect(mobile).toContain('grid-column: 1 / -1;');
        expect(shortViewport).toContain('.reader-body {');
        expect(shortViewport).toContain('.dialog-body--reader-settings {');
    });
});
