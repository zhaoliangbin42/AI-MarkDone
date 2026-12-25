import { describe, expect, it } from 'vitest';
import { MessageToolbar } from '@/ui/content/MessageToolbar';
import { createAppearanceSnapshot } from '@/style/appearance';
import { vi } from 'vitest';

function rect(input: { left: number; top: number; width: number; height: number }): DOMRect {
    return {
        x: input.left,
        y: input.top,
        left: input.left,
        top: input.top,
        width: input.width,
        height: input.height,
        right: input.left + input.width,
        bottom: input.top + input.height,
        toJSON: () => ({}),
    } as DOMRect;
}

describe('MessageToolbar', () => {
    it('keeps copy hover choices open while the trigger retains keyboard focus', () => {
        vi.useFakeTimers();
        const toolbar = new MessageToolbar('light', [{
            id: 'copy_markdown', label: 'Copy', icon: '<svg/>', onClick: async () => undefined,
            hoverActions: [{ id: 'copy_prompt_reply', label: 'Prompt and reply', icon: '<svg/>', placement: 'bottom', progress: false, onClick: async () => undefined }],
        }]);
        document.body.append(toolbar.getElement());
        const trigger = toolbar.getElement().shadowRoot!.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!;
        trigger.focus();
        trigger.dispatchEvent(new MouseEvent('mouseleave'));
        vi.advanceTimersByTime(150);
        expect(document.querySelector('.aimd-toolbar-hover-action-host')).toBeTruthy();
        toolbar.dispose();
        toolbar.getElement().remove();
        vi.useRealTimers();
    });
    it('shares one constructed token stylesheet across message toolbar ShadowRoots', () => {
        class FakeSheet {
            cssText = '';

            replaceSync(cssText: string): void {
                this.cssText = cssText;
            }
        }

        const originalSheet = (globalThis as any).CSSStyleSheet;
        const originalDescriptor = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, 'adoptedStyleSheets');
        const sheetsByRoot = new WeakMap<ShadowRoot, FakeSheet[]>();
        (globalThis as any).CSSStyleSheet = FakeSheet;
        Object.defineProperty(ShadowRoot.prototype, 'adoptedStyleSheets', {
            configurable: true,
            get() {
                return sheetsByRoot.get(this) ?? [];
            },
            set(value: FakeSheet[]) {
                sheetsByRoot.set(this, value);
            },
        });

        try {
            const first = new MessageToolbar('dark', [], { themeOverrides: { accentColor: '#0A7' } });
            const second = new MessageToolbar('dark', [], { themeOverrides: { accentColor: '#00aa77' } });
            const firstTokens = (first.getElement().shadowRoot!.adoptedStyleSheets as unknown as FakeSheet[])
                .find((sheet) => sheet.cssText.includes('--aimd-ref-color-neutral-0'));
            const secondTokens = (second.getElement().shadowRoot!.adoptedStyleSheets as unknown as FakeSheet[])
                .find((sheet) => sheet.cssText.includes('--aimd-ref-color-neutral-0'));

            expect(firstTokens).toBeDefined();
            expect(secondTokens).toBe(firstTokens);
            expect(first.getElement().shadowRoot?.querySelector('style[data-aimd-style-id="aimd-toolbar-tokens"]')).toBeNull();
            expect(second.getElement().shadowRoot?.querySelector('style[data-aimd-style-id="aimd-toolbar-tokens"]')).toBeNull();

            const firstRoot = first.getElement().shadowRoot!;
            const secondRoot = second.getElement().shadowRoot!;
            const initialCount = firstRoot.adoptedStyleSheets.length;
            const light = createAppearanceSnapshot('light');
            first.setAppearance(light);
            expect(firstRoot.adoptedStyleSheets).toHaveLength(initialCount);
            expect(firstRoot.adoptedStyleSheets).not.toContain(firstTokens);
            expect(secondRoot.adoptedStyleSheets).toContain(secondTokens);
            second.setAppearance(light);
            expect(firstRoot.adoptedStyleSheets[0]).toBe(secondRoot.adoptedStyleSheets[0]);
            first.dispose();
            second.dispose();
            expect(firstRoot.adoptedStyleSheets).toHaveLength(0);
            expect(secondRoot.adoptedStyleSheets).toHaveLength(0);
        } finally {
            (globalThis as any).CSSStyleSheet = originalSheet;
            if (originalDescriptor) {
                Object.defineProperty(ShadowRoot.prototype, 'adoptedStyleSheets', originalDescriptor);
            } else {
                delete (ShadowRoot.prototype as any).adoptedStyleSheets;
            }
        }
    });

    it('defers task-progress DOM and styles until a secondary task actually starts', () => {
        const toolbar = new MessageToolbar('light', [
            {
                id: 'copy_markdown',
                label: 'Copy Markdown',
                icon: '<svg viewBox="0 0 16 16"></svg>',
                onClick: vi.fn(async () => ({ ok: true as const })),
                hoverAction: {
                    id: 'copy_png',
                    label: 'Copy as PNG',
                    icon: '<svg viewBox="0 0 16 16"></svg>',
                    onClick: vi.fn(async () => ({ ok: true as const })),
                },
            },
        ], { showStats: false });
        const shadow = toolbar.getElement().shadowRoot!;

        expect(shadow.querySelector('[data-role="task-progress"]')).toBeNull();
        expect(shadow.querySelector('style[data-aimd-style-id="aimd-task-progress-panel-base"]')).toBeNull();

        toolbar.dispose();
    });

    it('uses 30px icon buttons in both content and actionbar placements', () => {
        const toolbar = new MessageToolbar('light', [], { showStats: false });
        const shadow = toolbar.getElement().shadowRoot;
        const style = shadow?.querySelector<HTMLStyleElement>('style[data-aimd-style-id="aimd-toolbar-base"]');

        expect(style?.textContent).toContain('.icon-btn {');
        expect(style?.textContent).toContain('width: var(--aimd-size-control-icon-toolbar);');
        expect(style?.textContent).toContain('height: var(--aimd-size-control-icon-toolbar);');
        expect(style?.textContent).toContain(':host([data-aimd-placement="actionbar"]) .icon-btn { width: var(--aimd-size-control-icon-toolbar); height: var(--aimd-size-control-icon-toolbar);');
    });

    it('supports a bare embedded variant without toolbar chrome', () => {
        const toolbar = new MessageToolbar('light', [], { variant: 'bare' });
        const host = toolbar.getElement();
        const style = host.shadowRoot?.querySelector<HTMLStyleElement>('style[data-aimd-style-id="aimd-toolbar-base"]');

        expect(host.dataset.aimdVariant).toBe('bare');
        expect(style?.textContent).toContain(':host([data-aimd-variant="bare"]) .bar');
        expect(style?.textContent).toContain('background: transparent;');
        expect(style?.textContent).toContain('border-color: transparent;');
        toolbar.dispose();
    });

    it('collapses the stats slot while pending so streaming toolbars stay compact', () => {
        const toolbar = new MessageToolbar('light', [], { showStats: true });
        toolbar.setPlacement('content');
        toolbar.setPending(true);
        toolbar.setStats([]);

        const host = toolbar.getElement();
        const shadow = host.shadowRoot;
        const stats = shadow?.querySelector<HTMLElement>('[data-role="stats"]') ?? null;
        const statsSeparator = shadow?.querySelector<HTMLElement>('[data-role="stats-separator"]') ?? null;

        expect(host.getAttribute('data-aimd-pending')).toBe('1');
        expect(stats?.dataset.empty).toBe('1');
        expect(statsSeparator?.hidden).toBe(true);
    });

    it('restores the stats slot after streaming completes', () => {
        const toolbar = new MessageToolbar('light', [], { showStats: true });
        toolbar.setPlacement('content');
        toolbar.setPending(true);
        toolbar.setStats([]);
        toolbar.setPending(false);
        toolbar.setStats(['7 Words', '24 Chars']);

        const host = toolbar.getElement();
        const shadow = host.shadowRoot;
        const stats = shadow?.querySelector<HTMLElement>('[data-role="stats"]') ?? null;
        const statsSeparator = shadow?.querySelector<HTMLElement>('[data-role="stats-separator"]') ?? null;

        expect(host.getAttribute('data-aimd-pending')).toBe('0');
        expect(stats?.dataset.empty).toBe('0');
        expect(stats?.children).toHaveLength(2);
        expect(statsSeparator?.hidden).toBe(false);
    });

    it('uses canonical hover and menu surface tokens instead of hardcoded black and white mixes', () => {
        const toolbar = new MessageToolbar('light', [], { showStats: false });
        const shadow = toolbar.getElement().shadowRoot;
        const style = shadow?.querySelector<HTMLStyleElement>('style[data-aimd-style-id="aimd-toolbar-base"]');
        const css = style?.textContent ?? '';

        expect(css).toContain('--aimd-button-icon-hover');
        expect(css).toContain('--aimd-button-icon-active');
        expect(css).toContain('--aimd-bg-surface');
        expect(css).not.toContain('#000');
        expect(css).not.toContain('#fff');
    });

    it('keeps stats text and glyph sizing on toolbar tokens instead of raw pixel values', () => {
        const toolbar = new MessageToolbar('light', [], { showStats: false });
        const shadow = toolbar.getElement().shadowRoot;
        const style = shadow?.querySelector<HTMLStyleElement>('style[data-aimd-style-id="aimd-toolbar-base"]');
        const css = style?.textContent ?? '';

        expect(css).toContain('.stats {');
        expect(css).toContain('font-size: var(--aimd-text-xs);');
        expect(css).toContain('.icon-btn svg { width: var(--aimd-size-control-glyph-panel); height: var(--aimd-size-control-glyph-panel); display: block; }');
        expect(css).not.toContain('font-size: 11px;');
        expect(css).not.toContain('.icon-btn svg { width: 16px; height: 16px; display: block; }');
    });

    it('keeps Copy primary click behavior while exposing an icon-only hover-triggered PNG secondary action', async () => {
        vi.useFakeTimers();
        const onCopyMarkdown = vi.fn(async () => ({ ok: true as const, message: 'Copied!' }));
        const onCopyPng = vi.fn(async () => ({ ok: true as const, message: 'PNG copied!' }));

        const toolbar = new MessageToolbar('light', [
            {
                id: 'copy_markdown',
                label: 'Copy Markdown',
                tooltip: 'Copy Markdown',
                icon: '<svg viewBox="0 0 16 16"></svg>',
                onClick: onCopyMarkdown,
                hoverAction: {
                    id: 'copy_png',
                    label: 'Copy as PNG',
                    icon: '<svg viewBox="0 0 16 16"></svg>',
                    onClick: onCopyPng,
                },
            },
        ], { showStats: false });

        document.body.appendChild(toolbar.getElement());
        const shadow = toolbar.getElement().shadowRoot!;
        const button = shadow.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!;
        expect(button.dataset.tooltipPlacement).toBe('bottom');

        button.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        vi.runAllTimers();

        const portalHost = document.querySelector<HTMLElement>('.aimd-toolbar-hover-action-host');
        const portalShadow = portalHost?.shadowRoot;
        const secondaryButton = portalShadow?.querySelector<HTMLButtonElement>('[data-role="toolbar-hover-action"]');
        expect(secondaryButton?.textContent).toBe('');
        expect(secondaryButton?.getAttribute('aria-label')).toBe('Copy as PNG');
        expect(secondaryButton?.dataset.tooltip).toBe('Copy as PNG');

        button.click();
        await Promise.resolve();
        expect(onCopyMarkdown).toHaveBeenCalledTimes(1);

        secondaryButton?.click();
        await Promise.resolve();
        expect(onCopyPng).toHaveBeenCalledTimes(1);

        toolbar.dispose();
        toolbar.getElement().remove();
        vi.useRealTimers();
    });

    it('shows successful primary action results through the shared toast layer', async () => {
        const toolbar = new MessageToolbar('light', [
            {
                id: 'copy_markdown',
                label: 'Copy Markdown',
                tooltip: 'Copy Markdown',
                icon: '<svg viewBox="0 0 16 16"></svg>',
                onClick: vi.fn(async () => ({ ok: true as const, message: 'Copied!' })),
            },
        ], { showStats: false });

        document.body.appendChild(toolbar.getElement());
        toolbar.getElement().shadowRoot!.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!.click();
        await Promise.resolve();
        await Promise.resolve();

        expect(document.body.querySelector<HTMLElement>('.aimd-toast')?.textContent).toBe('Copied!');
        const statusBox = toolbar.getElement().shadowRoot!.querySelector<HTMLElement>('[data-role="status_box"]')!;
        const statusText = toolbar.getElement().shadowRoot!.querySelector<HTMLElement>('[data-field="status"]')!;
        expect(statusBox.dataset.kind).toBe('idle');
        expect(statusBox.style.display).toBe('none');
        expect(statusText.textContent).toBe('');

        toolbar.dispose();
        toolbar.getElement().remove();
        document.getElementById('aimd-toast-viewport')?.remove();
    });

    it('prepares primary actions on hover, focus, and pointer down before click', () => {
        const onPrepare = vi.fn();
        const toolbar = new MessageToolbar('light', [
            {
                id: 'copy_markdown',
                label: 'Copy Markdown',
                tooltip: 'Copy Markdown',
                icon: '<svg viewBox="0 0 16 16"></svg>',
                onPrepare,
                onClick: vi.fn(async () => ({ ok: true as const, message: 'Copied!' })),
            },
        ], { showStats: false });

        document.body.appendChild(toolbar.getElement());
        const button = toolbar.getElement().shadowRoot!.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!;

        button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        button.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));

        expect(onPrepare).toHaveBeenCalledTimes(3);

        toolbar.dispose();
        toolbar.getElement().remove();
    });

    it('keeps the PNG hover action open while the pointer crosses the trigger gap', () => {
        vi.useFakeTimers();
        const toolbar = new MessageToolbar('light', [
            {
                id: 'copy_markdown',
                label: 'Copy Markdown',
                tooltip: 'Copy Markdown',
                icon: '<svg viewBox="0 0 16 16"></svg>',
                onClick: vi.fn(async () => ({ ok: true as const, message: 'Copied!' })),
                hoverAction: {
                    id: 'copy_png',
                    label: 'Copy as PNG',
                    icon: '<svg viewBox="0 0 16 16"></svg>',
                    onClick: vi.fn(async () => ({ ok: true as const, message: 'PNG copied!' })),
                },
            },
        ], { showStats: false });

        document.body.appendChild(toolbar.getElement());
        const trigger = toolbar.getElement().shadowRoot!.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!;
        vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(rect({ left: 320, top: 240, width: 30, height: 30 }));

        trigger.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        vi.advanceTimersByTime(100);

        const portalHost = document.querySelector<HTMLElement>('.aimd-toolbar-hover-action-host')!;
        const portalShadow = portalHost.shadowRoot!;
        const bridge = portalShadow.querySelector<HTMLElement>('[data-role="toolbar-hover-bridge"]')!;
        expect(bridge).not.toBeNull();

        trigger.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
        bridge.dispatchEvent(new Event('pointerenter', { bubbles: true, composed: true }));
        vi.advanceTimersByTime(120);
        expect(document.querySelector('.aimd-toolbar-hover-action-host')).not.toBeNull();

        bridge.dispatchEvent(new Event('pointerleave', { bubbles: true, composed: true }));
        vi.advanceTimersByTime(120);
        expect(document.querySelector('.aimd-toolbar-hover-action-host')).toBeNull();

        toolbar.dispose();
        toolbar.getElement().remove();
        vi.useRealTimers();
    });

    it('renders the PNG hover action as a stable 30px rounded square without hover background changes', () => {
        const toolbar = new MessageToolbar('light', [], { showStats: false });
        document.body.appendChild(toolbar.getElement());

        const host = document.createElement('button');
        document.body.appendChild(host);

        const action = {
            id: 'copy_markdown',
            label: 'Copy Markdown',
            icon: '<svg viewBox="0 0 16 16"></svg>',
            onClick: vi.fn(async () => ({ ok: true as const, message: 'Copied!' })),
            hoverAction: {
                id: 'copy_png',
                label: 'Copy as PNG',
                icon: '<svg viewBox="0 0 16 16"></svg>',
                onClick: vi.fn(async () => ({ ok: true as const, message: 'PNG copied!' })),
            },
        };
        toolbar['openHoverAction'](action, host);

        const portalStyle = document
            .querySelector<HTMLElement>('.aimd-toolbar-hover-action-host')!
            .shadowRoot!
            .querySelector<HTMLStyleElement>('style[data-aimd-style-id="aimd-toolbar-hover-action-base"]')!;
        const css = portalStyle.textContent ?? '';
        const hoverRule = css.match(/\\.toolbar-hover-action:hover\\s*\\{[^}]*\\}/)?.[0] ?? '';

        expect(css).toContain('width: var(--aimd-size-control-icon-toolbar);');
        expect(css).toContain('height: var(--aimd-size-control-icon-toolbar);');
        expect(css).toContain('border-radius: var(--aimd-radius-lg);');
        expect(css).toContain('width: calc(var(--aimd-size-control-icon-toolbar) + var(--aimd-space-4));');
        expect(css).toContain('.toolbar-hover-bridge {');
        expect(hoverRule).not.toContain('background:');

        toolbar.dispose();
        toolbar.getElement().remove();
        host.remove();
    });

    it('uses the shared tooltip delegate for the PNG hover tooltip without a concurrent trigger tooltip', () => {
        vi.useFakeTimers();
        const toolbar = new MessageToolbar('light', [
            {
                id: 'copy_markdown',
                label: 'Copy Markdown',
                tooltip: 'Copy Markdown',
                icon: '<svg viewBox="0 0 16 16"></svg>',
                onClick: vi.fn(async () => ({ ok: true as const, message: 'Copied!' })),
                hoverAction: {
                    id: 'copy_png',
                    label: 'Copy as PNG',
                    icon: '<svg viewBox="0 0 16 16"></svg>',
                    onClick: vi.fn(async () => ({ ok: true as const, message: 'PNG copied!' })),
                },
            },
        ], { showStats: false });

        document.body.appendChild(toolbar.getElement());
        const trigger = toolbar.getElement().shadowRoot!.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!;

        trigger.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        trigger.dispatchEvent(new Event('pointerover', { bubbles: true, composed: true }));
        vi.advanceTimersByTime(150);

        const triggerTooltip = document.body.querySelector<HTMLElement>('.aimd-tooltip');
        expect(triggerTooltip).toBeNull();
        expect(document.querySelector('.aimd-toolbar-tooltip-host')).toBeNull();
        expect(trigger.querySelector('[data-role="toolbar-tooltip"]')).toBeNull();

        const portalHost = document.querySelector<HTMLElement>('.aimd-toolbar-hover-action-host')!;
        const secondaryButton = portalHost.shadowRoot!.querySelector<HTMLButtonElement>('[data-role="toolbar-hover-action"]')!;
        vi.spyOn(secondaryButton, 'getBoundingClientRect').mockReturnValue(rect({ left: 320, top: 200, width: 30, height: 30 }));
        expect(secondaryButton.dataset.tooltip).toBe('Copy as PNG');

        trigger.dispatchEvent(new Event('pointerout', { bubbles: true, composed: true }));
        secondaryButton.dispatchEvent(new Event('pointerover', { bubbles: true, composed: true }));
        vi.advanceTimersByTime(150);

        const secondaryTooltip = document.body.querySelector<HTMLElement>('.aimd-tooltip');
        expect(secondaryTooltip?.textContent).toBe('Copy as PNG');
        expect(secondaryButton.querySelector('[data-role="toolbar-tooltip"]')).toBeNull();
        expect(portalHost.shadowRoot?.querySelector('.toolbar-hover-feedback')).toBeNull();

        toolbar.dispose();
        toolbar.getElement().remove();
        vi.useRealTimers();
    });

    it('does not leave the trigger tooltip open behind its hover action surface', () => {
        vi.useFakeTimers();
        const toolbar = new MessageToolbar('light', [
            {
                id: 'copy_markdown',
                label: 'Copy Markdown',
                tooltip: 'Copy Markdown',
                icon: '<svg viewBox="0 0 16 16"></svg>',
                onClick: vi.fn(async () => ({ ok: true as const })),
                hoverAction: {
                    id: 'copy_png',
                    label: 'Copy as PNG',
                    icon: '<svg viewBox="0 0 16 16"></svg>',
                    onClick: vi.fn(async () => ({ ok: true as const })),
                },
            },
        ], { showStats: false });
        document.body.appendChild(toolbar.getElement());
        const trigger = toolbar.getElement().shadowRoot!
            .querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!;

        trigger.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        trigger.dispatchEvent(new Event('pointerover', { bubbles: true, composed: true }));
        vi.advanceTimersByTime(150);

        expect(document.querySelector('.aimd-toolbar-hover-action-host')).not.toBeNull();
        expect(document.body.querySelector('.aimd-tooltip')).toBeNull();

        toolbar.dispose();
        toolbar.getElement().remove();
        vi.useRealTimers();
    });

    it('removes the body-level hover action portal after the trigger leaves', () => {
        vi.useFakeTimers();
        const toolbar = new MessageToolbar('light', [
            {
                id: 'copy_markdown',
                label: 'Copy Markdown',
                tooltip: 'Copy Markdown',
                icon: '<svg viewBox="0 0 16 16"></svg>',
                onClick: vi.fn(async () => ({ ok: true as const, message: 'Copied!' })),
                hoverAction: {
                    id: 'copy_png',
                    label: 'Copy as PNG',
                    icon: '<svg viewBox="0 0 16 16"></svg>',
                    onClick: vi.fn(async () => ({ ok: true as const, message: 'PNG copied!' })),
                },
            },
        ], { showStats: false });

        document.body.appendChild(toolbar.getElement());
        const button = toolbar.getElement().shadowRoot!.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!;

        button.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        vi.advanceTimersByTime(100);
        expect(document.querySelector('.aimd-toolbar-hover-action-host')).not.toBeNull();

        button.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
        vi.advanceTimersByTime(120);
        expect(document.querySelector('.aimd-toolbar-hover-action-host')).toBeNull();

        toolbar.dispose();
        toolbar.getElement().remove();
        vi.useRealTimers();
    });

    it('keeps the hover action clickable when pointerdown originates inside its shadow button', async () => {
        vi.useFakeTimers();
        const onCopyPng = vi.fn(async () => ({ ok: true as const, message: 'PNG copied!' }));
        const toolbar = new MessageToolbar('light', [
            {
                id: 'copy_markdown',
                label: 'Copy Markdown',
                tooltip: 'Copy Markdown',
                icon: '<svg viewBox="0 0 16 16"></svg>',
                onClick: vi.fn(async () => ({ ok: true as const, message: 'Copied!' })),
                hoverAction: {
                    id: 'copy_png',
                    label: 'Copy as PNG',
                    icon: '<svg viewBox="0 0 16 16"></svg>',
                    onClick: onCopyPng,
                },
            },
        ], { showStats: false });

        document.body.appendChild(toolbar.getElement());
        const trigger = toolbar.getElement().shadowRoot!.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!;

        trigger.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        vi.advanceTimersByTime(100);

        const portalHost = document.querySelector<HTMLElement>('.aimd-toolbar-hover-action-host')!;
        const secondaryButton = portalHost.shadowRoot!.querySelector<HTMLButtonElement>('[data-role="toolbar-hover-action"]')!;
        secondaryButton.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        secondaryButton.click();
        await Promise.resolve();

        expect(onCopyPng).toHaveBeenCalledTimes(1);

        toolbar.dispose();
        toolbar.getElement().remove();
        vi.useRealTimers();
    });

    it('shows a toolbar-width cancellable progress panel while Copy PNG runs', async () => {
        vi.useFakeTimers();
        let resolveCopy: ((value: { ok: true; message: string }) => void) | null = null;
        let receivedSignal: AbortSignal | null = null;
        const onCopyPng = vi.fn((ctx: any) => {
            receivedSignal = ctx.signal;
            ctx.onProgress({ label: 'Rendering 1/3', completed: 1, total: 3 });
            return new Promise<{ ok: true; message: string }>((resolve) => {
                resolveCopy = resolve;
            });
        });
        const toolbar = new MessageToolbar('light', [
            {
                id: 'copy_markdown',
                label: 'Copy Markdown',
                tooltip: 'Copy Markdown',
                icon: '<svg viewBox="0 0 16 16"></svg>',
                onClick: vi.fn(async () => ({ ok: true as const, message: 'Copied!' })),
                hoverAction: {
                    id: 'copy_png',
                    label: 'Copy as PNG',
                    icon: '<svg viewBox="0 0 16 16"></svg>',
                    onClick: onCopyPng,
                },
            },
        ], { showStats: false });

        document.body.appendChild(toolbar.getElement());
        const trigger = toolbar.getElement().shadowRoot!.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!;
        trigger.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        vi.advanceTimersByTime(100);

        const secondaryButton = document
            .querySelector<HTMLElement>('.aimd-toolbar-hover-action-host')!
            .shadowRoot!
            .querySelector<HTMLButtonElement>('[data-role="toolbar-hover-action"]')!;
        secondaryButton.click();
        await Promise.resolve();

        const shadow = toolbar.getElement().shadowRoot!;
        const progress = shadow.querySelector<HTMLElement>('[data-role="task-progress"]')!;
        const label = shadow.querySelector<HTMLElement>('[data-field="task-progress-label"]')!;
        const fill = shadow.querySelector<HTMLElement>('[data-field="task-progress-fill"]')!;
        const cancel = shadow.querySelector<HTMLButtonElement>('[data-action="cancel-task"]')!;
        const css = shadow.querySelector<HTMLStyleElement>('style[data-aimd-style-id="aimd-toolbar-base"]')?.textContent ?? '';
        const progressCss = shadow.querySelector<HTMLStyleElement>('style[data-aimd-style-id="aimd-task-progress-panel-base"]')?.textContent ?? '';

        expect(progress.dataset.open).toBe('1');
        expect(label.textContent).toBe('Rendering 1/3');
        expect(fill.style.width).toBe('33%');
        expect(css).not.toContain('.task-progress {');
        expect(progressCss).toContain('.task-progress {');
        expect(progressCss).toContain('width: 100%;');
        expect(cancel.getAttribute('aria-label')).toBe('btnCancel');
        expect(cancel.dataset.tooltip).toBe('btnCancel');

        cancel.click();
        expect(receivedSignal?.aborted).toBe(true);

        resolveCopy?.({ ok: true, message: 'PNG copied!' });
        await Promise.resolve();
        expect(label.textContent).toBe('Cancelled');

        toolbar.dispose();
        toolbar.getElement().remove();
        vi.useRealTimers();
    });

    it('keeps determinate progress at zero until completed work is reported', async () => {
        vi.useFakeTimers();
        let resolveCopy: ((value: { ok: true; message: string }) => void) | null = null;
        const onCopyPng = vi.fn((ctx: any) => {
            ctx.onProgress({ label: 'Preparing', value: 0, indeterminate: false });
            ctx.onProgress({ label: 'Rendering 1/3', completed: 1, total: 3, indeterminate: false });
            return new Promise<{ ok: true; message: string }>((resolve) => {
                resolveCopy = resolve;
            });
        });
        const toolbar = new MessageToolbar('light', [
            {
                id: 'copy_markdown',
                label: 'Copy Markdown',
                tooltip: 'Copy Markdown',
                icon: '<svg viewBox="0 0 16 16"></svg>',
                onClick: vi.fn(async () => ({ ok: true as const, message: 'Copied!' })),
                hoverAction: {
                    id: 'copy_png',
                    label: 'Copy as PNG',
                    icon: '<svg viewBox="0 0 16 16"></svg>',
                    onClick: onCopyPng,
                },
            },
        ], { showStats: false });

        document.body.appendChild(toolbar.getElement());
        const trigger = toolbar.getElement().shadowRoot!.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!;
        trigger.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        vi.advanceTimersByTime(100);

        document
            .querySelector<HTMLElement>('.aimd-toolbar-hover-action-host')!
            .shadowRoot!
            .querySelector<HTMLButtonElement>('[data-role="toolbar-hover-action"]')!
            .click();
        await Promise.resolve();

        const shadow = toolbar.getElement().shadowRoot!;
        const progress = shadow.querySelector<HTMLElement>('[data-role="task-progress"]')!;
        const fill = shadow.querySelector<HTMLElement>('[data-field="task-progress-fill"]')!;

        expect(progress.dataset.indeterminate).toBe('0');
        expect(fill.style.width).toBe('33%');

        resolveCopy?.({ ok: true, message: 'PNG copied!' });
        await Promise.resolve();

        toolbar.dispose();
        toolbar.getElement().remove();
        vi.useRealTimers();
    });
});
