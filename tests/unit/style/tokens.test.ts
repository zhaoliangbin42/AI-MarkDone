import { describe, expect, it } from 'vitest';
import { getTokenCss } from '@/style/tokens';
import { THEME_ACCENT_SWATCHES } from '@/core/settings/types';

describe('tokens', () => {
    it('uses one accent across the tinted workspace, focus states and both Reader canvas families', () => {
        const css = getTokenCss('dark', { accentColor: '#c83186' });
        for (const part of ['surface', 'sidebar', 'border']) {
            expect(css).toMatch(new RegExp(`--aimd-sys-workspace-${part}: color-mix[^;]+--aimd-sys-color-accent`));
        }
        for (const canvas of ['day', 'night']) {
            expect(css).toMatch(new RegExp(`--aimd-sys-reader-${canvas}-accent: color-mix[^;]+--aimd-sys-color-accent`));
        }
        expect(css).toContain('--aimd-ref-color-highlight-yellow: #554D32;');
    });

    it('keeps captions, descriptions, item titles and headings distinct at every scale', () => {
        const css = getTokenCss('light');
        expect(css).toContain('--aimd-ref-type-size-100: 14px;');
        expect(css).toContain('--aimd-ref-type-size-150: 15px;');
        expect(css).toContain('--aimd-ref-type-size-300: 17px;');
        expect(css).toContain('--aimd-ref-type-size-400: 20px;');
        expect(css).toContain('--aimd-text-item: var(--aimd-sys-type-body-small-size);');
    });

    it('pairs the default swatch with a dark-theme variant and distinct readable foregrounds', () => {
        const light = getTokenCss('light');
        const dark = getTokenCss('dark');
        expect(light).toContain(`--aimd-ref-color-brand-600: ${THEME_ACCENT_SWATCHES[0].value};`);
        expect(light).toContain('--aimd-sys-color-on-accent: var(--aimd-ref-color-neutral-white);');
        expect(dark).toContain('--aimd-sys-color-on-accent: var(--aimd-ref-color-neutral-black);');
        expect(dark).toContain('--aimd-text-accent: var(--aimd-sys-color-accent-ink);');
    });

    it.each(['#ffffff', '#000000', '#3b5bdb'])('preserves %s while deriving legible selection text and focus', accentColor => {
        for (const theme of ['light', 'dark'] as const) {
            const css = getTokenCss(theme, { accentColor });
            expect(css).toContain(`--aimd-sys-color-accent: ${accentColor};`);
            expect(css).toContain('--aimd-sys-color-focus-ring: var(--aimd-sys-color-accent-ink);');
            expect(css).toContain('--aimd-sys-color-accent-ink: color-mix(in srgb-linear, var(--aimd-sys-color-accent)');
        }
    });

    it('emits required token variables from the composed token layers', () => {
        const css = getTokenCss('dark');
        expect(css).toContain('--aimd-bg-primary');
        expect(css).toContain('--aimd-text-primary');
        expect(css).toContain('--aimd-border-default');
        expect(css).toContain('--aimd-ref-color-neutral-0');
        expect(css).toContain('--aimd-sys-color-surface');
        expect(css).toContain('--aimd-shadow-workspace');
        expect(css).toContain('--aimd-radius-2xl');
        expect(css).toContain('--aimd-radius-full');
        expect(css).toContain('--aimd-text-base');
        expect(css).toContain('--aimd-ref-type-size-200: 16px;');
        expect(css).toContain('--aimd-interactive-hover');
        expect(css).toContain('--aimd-space-5');
        expect(css).toContain('--aimd-space-6');
        expect(css).toContain('--aimd-panel-wide-max-width');
        expect(css).toContain('--aimd-panel-wide-max-height');
        expect(css).toContain('--aimd-size-control-icon-toolbar');
        expect(css).toContain('--aimd-size-control-icon-panel');
        expect(css).toContain('--aimd-size-control-icon-panel-nav');
        expect(css).toContain('--aimd-size-control-glyph-panel');
        expect(css).toContain('--aimd-size-control-action-panel');
        expect(css).toContain('--aimd-color-white');
        expect(css).toContain('--aimd-color-success');
        expect(css).toContain('--aimd-bookmark-marker-gradient');
        expect(css).toContain('--aimd-shadow-bookmark-marker');
        expect(css).toContain('--aimd-shadow-bookmark-marker-strong');
        expect(css).toContain('--aimd-tooltip-bg');
        expect(css).toContain('--aimd-tooltip-text');
        expect(css).toContain('--aimd-tooltip-shadow');
        expect(css).toContain('--aimd-tooltip-z');
        expect(css).toContain('--aimd-toast-bg');
        expect(css).toContain('--aimd-toast-text');
        expect(css).toContain('--aimd-toast-shadow');
        expect(css).toContain('--aimd-toast-z');
        expect(css).toContain('--aimd-sys-size-control-icon-toolbar: var(--aimd-ref-size-300);');
        expect(css).toContain('--aimd-panel-header-height');
        expect(css).toContain('--aimd-panel-header-height-compact');
        expect(css).toContain('--aimd-sys-size-panel-header-height: var(--aimd-ref-size-720);');
        expect(css).toContain('--aimd-sys-size-panel-header-height-compact: var(--aimd-ref-size-640);');
        expect(css).toContain('--aimd-panel-header-padding-block');
        expect(css).toContain('--aimd-panel-header-padding-inline');
        expect(css).toContain('--aimd-panel-header-padding-block-compact');
        expect(css).toContain('--aimd-panel-header-padding-inline-compact');
        expect(css).toContain('--aimd-panel-header-gap');
        expect(css).toContain('--aimd-panel-action-gap');
        expect(css).toContain('--aimd-panel-footer-min-height');
        expect(css).toContain('--aimd-sys-size-panel-footer-min-height: var(--aimd-ref-size-640);');
        expect(css).toContain('--aimd-panel-footer-padding-block');
        expect(css).toContain('--aimd-panel-footer-padding-inline');
        expect(css).toContain('--aimd-panel-footer-padding-block-compact');
        expect(css).toContain('--aimd-panel-footer-padding-inline-compact');
        expect(css).toContain('--aimd-panel-footer-gap');
        expect(css).toContain('--aimd-panel-title-size');
        expect(css).toContain('--aimd-panel-title-size-compact');
        expect(css).toContain('--aimd-panel-title-weight');
        expect(css).toContain('--aimd-modal-title-size');
        expect(css).toContain('--aimd-modal-title-weight');
        expect(css).toContain('--aimd-panel-title-line-height');
        expect(css).toContain('--aimd-sys-type-panel-title-size: var(--aimd-sys-type-title-large-size);');
        expect(css).toContain('--aimd-sys-type-panel-title-size-compact: var(--aimd-sys-type-title-medium-size);');
        expect(css).toContain('--aimd-sys-type-modal-title-size: var(--aimd-sys-type-title-medium-size);');
        expect(css).not.toContain('--aimd-bg-primary: #');
    });

    it('exposes the info border through the public token contract', () => {
        const css = getTokenCss('light');

        expect(css).toContain('--aimd-state-info-border: var(--aimd-sys-color-state-info-border);');
    });

    it('exposes a semantic label line-height for compact controls', () => {
        const css = getTokenCss('light');

        expect(css).toContain('--aimd-leading-label: var(--aimd-sys-type-label-line-height);');
    });

    it('emits one base-light page scope plus one explicit dark override', async () => {
        const { getPageTokenCss } = await import('@/style/tokens');
        const css = getPageTokenCss();

        expect(css).toContain(':root {');
        expect(css).not.toContain(':root[data-aimd-theme="light"]');
        expect(css).toContain(':root[data-aimd-theme="dark"]');
        expect(css).toContain('--aimd-sys-color-surface');
        expect(css).toContain('--aimd-tooltip-bg: var(--aimd-interactive-primary);');
        expect(css).not.toContain(':host');
    });

    it('keeps page feedback tokens available before the runtime theme attribute is present', async () => {
        const { getPageTokenCss } = await import('@/style/tokens');
        const css = getPageTokenCss({ accentColor: '#059669' });
        const rootScopeCss = css.slice(0, css.indexOf(':root[data-aimd-theme="dark"]'));

        expect(rootScopeCss).toContain('--aimd-sys-color-accent: #059669;');
        expect(rootScopeCss).toContain('--aimd-interactive-primary: var(--aimd-sys-color-accent);');
        expect(rootScopeCss).toContain('--aimd-tooltip-bg: var(--aimd-interactive-primary);');
        expect(rootScopeCss).toContain('--aimd-toast-bg: var(--aimd-interactive-primary);');
    });

    it('increases dark-mode depth separation for surfaces, borders, and interactive layers', () => {
        const css = getTokenCss('dark');

        expect(css).toContain('--aimd-sys-color-surface-hover: var(--aimd-ref-color-neutral-alpha-16);');
        expect(css).toContain('--aimd-sys-color-surface-pressed: var(--aimd-ref-color-neutral-alpha-22);');
        expect(css).toContain('--aimd-sys-color-border-default: var(--aimd-ref-color-neutral-alpha-16);');
        expect(css).toContain('--aimd-sys-color-border-strong: var(--aimd-ref-color-neutral-alpha-22);');
        expect(css).toContain('--aimd-sys-color-interactive-hover-layer: var(--aimd-ref-color-white-alpha-16);');
        expect(css).toContain('--aimd-sys-shadow-lg: var(--aimd-ref-shadow-lg);');
        expect(css).not.toContain('--aimd-sys-color-gmail');
        expect(css).not.toContain('--aimd-gmail');
    });

    it('maps supported user theme overrides only through generated tokens', () => {
        const css = getTokenCss('light', {
            accentColor: '#0a7',
            baseFontScale: 1.1,
        });

        expect(css).toContain('--aimd-sys-color-accent: #00aa77;');
        expect(css).toContain('--aimd-sys-type-scale: 1.1;');
        expect(css).toContain('--aimd-sys-type-body-medium-size: calc(var(--aimd-ref-type-size-200) * var(--aimd-sys-type-scale));');
    });

    it('maps accent overrides across primary, info, focus, and feedback theme tokens', () => {
        const css = getTokenCss('light', { accentColor: '#059669' });

        expect(css).toContain('--aimd-sys-color-accent: #059669;');
        expect(css).toContain('--aimd-sys-color-state-info-border: color-mix(in srgb, var(--aimd-sys-color-accent) 35%, transparent);');
        expect(css).toContain('--aimd-focus-ring: var(--aimd-sys-color-focus-ring);');
        expect(css).toContain('--aimd-tooltip-bg: var(--aimd-interactive-primary);');
        expect(css).toContain('--aimd-toast-bg: var(--aimd-interactive-primary);');
    });

    it('allows global font size overrides across the 12px to 20px user range', () => {
        const minCss = getTokenCss('light', { baseFontScale: 0.75 });
        const maxCss = getTokenCss('light', { baseFontScale: 1.25 });

        expect(minCss).toContain('--aimd-sys-type-scale: 0.75;');
        expect(maxCss).toContain('--aimd-sys-type-scale: 1.25;');
    });
});
