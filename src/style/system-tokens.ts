import type { Theme } from '../core/types/theme';

export type UserThemeOverrides = {
    accentColor?: string;
    baseFontScale?: number;
};

function clampNumber(value: number | undefined, min: number, max: number): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    return Math.min(max, Math.max(min, value));
}

function normalizeHexColor(value: string | undefined): string | null {
    if (!value) return null;
    const trimmed = value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
        const [, r, g, b] = trimmed;
        return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
    }
    return null;
}

export function normalizeUserThemeOverrides(overrides: UserThemeOverrides = {}): UserThemeOverrides {
    const accentColor = normalizeHexColor(overrides.accentColor);
    const fontScale = clampNumber(overrides.baseFontScale, 0.75, 1.25);
    const normalized: UserThemeOverrides = {};

    if (accentColor) normalized.accentColor = accentColor;
    if (fontScale !== null) normalized.baseFontScale = fontScale;
    return normalized;
}

function getCustomAccentCss(accent: string | undefined, isDark: boolean): string {
    if (!accent) return '';
    const [r, g, b] = [1, 3, 5].map(offset => {
        const c = parseInt(accent.slice(offset, offset + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const luminance = r * 0.2126 + g * 0.7152 + b * 0.0722;
    const lightFill = luminance > 0.179;
    // Linear RGB mixing bounds the ink luminance even for literal white or black.
    // Reader can display a dark document inside a light app, or the reverse.
    const dayWeight = Math.floor(100 * Math.min(1, 0.104 / luminance));
    const nightWeight = Math.floor(100 * Math.min(1, 0.43 / (1 - luminance)));
    const day = `color-mix(in srgb-linear, var(--aimd-sys-color-accent) ${dayWeight}%, var(--aimd-ref-color-neutral-black))`;
    const night = `color-mix(in srgb-linear, var(--aimd-sys-color-accent) ${nightWeight}%, var(--aimd-ref-color-neutral-white))`;
    return `
  --aimd-sys-color-accent: ${accent};
  --aimd-sys-color-on-accent: ${lightFill ? 'var(--aimd-ref-color-neutral-black)' : 'var(--aimd-ref-color-neutral-white)'};
  --aimd-sys-color-accent-hover: color-mix(in srgb, var(--aimd-sys-color-accent) 86%, ${lightFill ? 'var(--aimd-ref-color-neutral-white)' : 'var(--aimd-ref-color-neutral-black)'});
  --aimd-sys-color-accent-ink: ${isDark ? night : day};
  --aimd-sys-reader-day-accent: ${day};
  --aimd-sys-reader-night-accent: ${night};`;
}

export function getSystemTokenCss(theme: Theme, overrides: UserThemeOverrides = {}): string {
    const isDark = theme === 'dark';
    const normalized = normalizeUserThemeOverrides(overrides);

    return `
:host {
  --aimd-sys-reader-solarized-canvas: var(--aimd-ref-reader-solarized-canvas);
  --aimd-sys-reader-solarized-surface: var(--aimd-ref-reader-solarized-surface);
  --aimd-sys-reader-solarized-text: var(--aimd-ref-reader-solarized-text);
  --aimd-sys-reader-solarized-muted: var(--aimd-ref-reader-solarized-muted);
  --aimd-sys-reader-solarized-rule: var(--aimd-ref-reader-solarized-rule);
  --aimd-sys-reader-solarized-accent: var(--aimd-ref-reader-solarized-accent);
  --aimd-sys-reader-nord-canvas: var(--aimd-ref-reader-nord-canvas);
  --aimd-sys-reader-nord-surface: var(--aimd-ref-reader-nord-surface);
  --aimd-sys-reader-nord-text: var(--aimd-ref-reader-nord-text);
  --aimd-sys-reader-nord-muted: var(--aimd-ref-reader-nord-muted);
  --aimd-sys-reader-nord-rule: var(--aimd-ref-reader-nord-rule);
  --aimd-sys-reader-nord-accent: var(--aimd-ref-reader-nord-accent);
  --aimd-sys-reader-nord-keyword: var(--aimd-ref-reader-nord-keyword);
  --aimd-sys-reader-nord-string: var(--aimd-ref-reader-nord-string);
  --aimd-sys-reader-nord-number: var(--aimd-ref-reader-nord-number);
  --aimd-sys-reader-dracula-canvas: var(--aimd-ref-reader-dracula-canvas);
  --aimd-sys-reader-dracula-surface: var(--aimd-ref-reader-dracula-surface);
  --aimd-sys-reader-dracula-text: var(--aimd-ref-reader-dracula-text);
  --aimd-sys-reader-dracula-muted: var(--aimd-ref-reader-dracula-muted);
  --aimd-sys-reader-dracula-rule: var(--aimd-ref-reader-dracula-rule);
  --aimd-sys-reader-dracula-accent: var(--aimd-ref-reader-dracula-accent);
  --aimd-sys-reader-dracula-keyword: var(--aimd-ref-reader-dracula-keyword);
  --aimd-sys-reader-dracula-string: var(--aimd-ref-reader-dracula-string);
  --aimd-sys-reader-dracula-number: var(--aimd-ref-reader-dracula-number);
  --aimd-sys-reader-day-canvas: var(--aimd-ref-reader-day-canvas);
  --aimd-sys-reader-day-surface: var(--aimd-ref-reader-day-surface);
  --aimd-sys-reader-day-text: var(--aimd-ref-reader-day-text);
  --aimd-sys-reader-day-muted: var(--aimd-ref-reader-day-muted);
  --aimd-sys-reader-day-rule: var(--aimd-ref-reader-day-rule);
  --aimd-sys-reader-day-accent: var(--aimd-ref-reader-day-accent);
  --aimd-sys-reader-paper-canvas: var(--aimd-ref-reader-paper-canvas);
  --aimd-sys-reader-paper-surface: var(--aimd-ref-reader-paper-surface);
  --aimd-sys-reader-paper-text: var(--aimd-ref-reader-paper-text);
  --aimd-sys-reader-paper-muted: var(--aimd-ref-reader-paper-muted);
  --aimd-sys-reader-paper-rule: var(--aimd-ref-reader-paper-rule);
  --aimd-sys-reader-paper-accent: var(--aimd-ref-reader-paper-accent);
  --aimd-sys-reader-night-canvas: var(--aimd-ref-reader-night-canvas);
  --aimd-sys-reader-night-surface: var(--aimd-ref-reader-night-surface);
  --aimd-sys-reader-night-text: var(--aimd-ref-reader-night-text);
  --aimd-sys-reader-night-muted: var(--aimd-ref-reader-night-muted);
  --aimd-sys-reader-night-rule: var(--aimd-ref-reader-night-rule);
  --aimd-sys-reader-night-accent: var(--aimd-ref-reader-night-accent);
  --aimd-sys-color-highlight-blue: var(--aimd-ref-color-highlight-blue);
  --aimd-sys-color-highlight-yellow: var(--aimd-ref-color-highlight-yellow);
  --aimd-sys-color-highlight-red: var(--aimd-ref-color-highlight-red);
  --aimd-sys-highlight-blend-mode: ${isDark ? 'screen' : 'multiply'};
  --aimd-sys-shadow-workspace: var(--aimd-ref-shadow-workspace);
  --aimd-sys-workspace-surface: color-mix(in srgb, var(--aimd-sys-color-accent) 2%, var(--aimd-ref-workspace-surface));
  --aimd-sys-workspace-sidebar: color-mix(in srgb, var(--aimd-sys-color-accent) 5%, var(--aimd-ref-workspace-sidebar));
  --aimd-sys-workspace-card: var(--aimd-ref-workspace-card);
  --aimd-sys-workspace-border: color-mix(in srgb, var(--aimd-sys-color-accent) 5%, var(--aimd-ref-workspace-border));
  --aimd-sys-workspace-edge: var(--aimd-ref-workspace-edge);
  --aimd-sys-workspace-edge-shadow: inset 0 1px 0 var(--aimd-sys-workspace-edge);
  --aimd-sys-workspace-scrim: var(--aimd-ref-workspace-scrim);
  --aimd-sys-workspace-raised: var(--aimd-ref-workspace-raised);
  --aimd-sys-workspace-inset: var(--aimd-ref-workspace-inset);
  --aimd-sys-opacity-disabled: var(--aimd-ref-opacity-disabled);
  --aimd-sys-color-surface: var(--aimd-ref-color-neutral-0);
  --aimd-sys-color-surface-subtle: var(--aimd-ref-color-neutral-50);
  --aimd-sys-color-surface-elevated: var(--aimd-ref-color-neutral-0);
  --aimd-sys-color-surface-hover: ${isDark ? 'var(--aimd-ref-color-neutral-alpha-16)' : 'var(--aimd-ref-color-neutral-alpha-12)'};
  --aimd-sys-color-surface-pressed: ${isDark ? 'var(--aimd-ref-color-neutral-alpha-22)' : 'var(--aimd-ref-color-neutral-alpha-18)'};
  --aimd-sys-color-text-primary: var(--aimd-ref-color-neutral-900);
  --aimd-sys-color-text-secondary: var(--aimd-ref-color-neutral-700);
  --aimd-sys-color-border-default: ${isDark ? 'var(--aimd-ref-color-neutral-alpha-16)' : 'var(--aimd-ref-color-neutral-alpha-12)'};
  --aimd-sys-color-border-subtle: ${isDark ? 'var(--aimd-ref-color-neutral-alpha-12)' : 'var(--aimd-ref-color-neutral-alpha-08)'};
  --aimd-sys-color-border-strong: ${isDark ? 'var(--aimd-ref-color-neutral-alpha-22)' : 'var(--aimd-ref-color-neutral-alpha-16)'};
  --aimd-sys-color-interactive-hover-layer: ${isDark ? 'var(--aimd-ref-color-white-alpha-16)' : 'var(--aimd-ref-color-black-alpha-06)'};
  --aimd-sys-color-accent: var(--aimd-ref-color-brand-600);
  --aimd-sys-color-accent-hover: var(--aimd-ref-color-brand-700);
  --aimd-sys-color-white: var(--aimd-ref-color-neutral-white);
  --aimd-sys-color-on-accent: ${isDark ? 'var(--aimd-ref-color-neutral-black)' : 'var(--aimd-ref-color-neutral-white)'};
  --aimd-sys-color-accent-ink: color-mix(in srgb, var(--aimd-sys-color-accent) 90%, var(--aimd-sys-color-text-primary));
  --aimd-sys-color-accent-soft: color-mix(in srgb, var(--aimd-sys-color-accent-ink) ${isDark ? '16%' : '12%'}, transparent);
  --aimd-sys-color-accent-flash: color-mix(in srgb, var(--aimd-sys-color-accent-ink) 30%, transparent);
  --aimd-sys-color-focus-ring: var(--aimd-sys-color-accent-ink);
  --aimd-sys-color-state-info-border: color-mix(in srgb, var(--aimd-sys-color-accent) 35%, transparent);
  --aimd-sys-color-state-success-border: var(--aimd-ref-color-green-alpha-35);
  --aimd-sys-color-state-error-border: var(--aimd-ref-color-red-alpha-35);
  --aimd-sys-color-warning: var(--aimd-ref-color-warning);
  --aimd-sys-color-danger: var(--aimd-ref-color-danger);
  --aimd-sys-color-success: var(--aimd-ref-color-success);
  --aimd-sys-color-link: var(--aimd-sys-color-accent-ink);
  --aimd-sys-color-link-hover: var(--aimd-sys-color-text-primary);
  --aimd-sys-color-bookmark-marker-gradient: linear-gradient(90deg, var(--aimd-ref-color-bookmark-rainbow-rose) 0%, var(--aimd-ref-color-bookmark-rainbow-amber) 22%, var(--aimd-ref-color-bookmark-rainbow-emerald) 48%, var(--aimd-ref-color-bookmark-rainbow-sky) 72%, var(--aimd-ref-color-bookmark-rainbow-violet) 100%);
  --aimd-sys-color-bookmark-marker-glow: ${isDark ? 'color-mix(in srgb, var(--aimd-ref-color-bookmark-rainbow-sky) 34%, transparent)' : 'color-mix(in srgb, var(--aimd-ref-color-bookmark-rainbow-violet) 22%, transparent)'};

  --aimd-sys-shadow-xs: var(--aimd-ref-shadow-xs);
  --aimd-sys-shadow-sm: var(--aimd-ref-shadow-sm);
  --aimd-sys-shadow-lg: var(--aimd-ref-shadow-lg);
  --aimd-sys-shadow-focus: 0 0 0 2px var(--aimd-sys-color-accent-soft);
  --aimd-sys-shadow-panel: var(--aimd-ref-shadow-500);
  --aimd-sys-shadow-interactive-halo: 0 0 0 3px color-mix(in srgb, var(--aimd-sys-color-accent) 10%, transparent);
  --aimd-sys-shadow-bookmark-marker: 0 0 0 2px var(--aimd-sys-color-bookmark-marker-glow);
  --aimd-sys-shadow-bookmark-marker-strong: 0 0 0 3px var(--aimd-sys-color-bookmark-marker-glow);

  --aimd-sys-type-scale: ${normalized.baseFontScale ?? 1};
  --aimd-sys-type-label-small-size: max(var(--aimd-ref-type-size-075), calc(var(--aimd-ref-type-size-075) * var(--aimd-sys-type-scale)));
  --aimd-sys-type-label-medium-size: max(var(--aimd-ref-type-size-075), calc(var(--aimd-ref-type-size-100) * var(--aimd-sys-type-scale)));
  --aimd-sys-type-body-small-size: max(var(--aimd-ref-type-size-075), calc(var(--aimd-ref-type-size-150) * var(--aimd-sys-type-scale)));
  --aimd-sys-type-body-medium-size: calc(var(--aimd-ref-type-size-200) * var(--aimd-sys-type-scale));
  --aimd-sys-type-title-medium-size: calc(var(--aimd-ref-type-size-300) * var(--aimd-sys-type-scale));
  --aimd-sys-type-title-large-size: calc(var(--aimd-ref-type-size-400) * var(--aimd-sys-type-scale));
  --aimd-sys-type-family-sans: -apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
  --aimd-sys-type-family-serif: "Iowan Old Style", "Palatino Linotype", Georgia, "Songti SC", "STSong", "Noto Serif CJK SC", "SimSun", serif;
  --aimd-sys-type-family-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  --aimd-sys-type-label-line-height: var(--aimd-ref-type-line-100);
  --aimd-sys-type-body-line-height: var(--aimd-ref-type-line-200);
  --aimd-sys-type-reading-line-height: var(--aimd-ref-type-line-300);
  --aimd-sys-type-weight-regular: var(--aimd-ref-type-weight-400);
  --aimd-sys-type-weight-medium: var(--aimd-ref-type-weight-500);
  --aimd-sys-type-weight-semibold: var(--aimd-ref-type-weight-600);

  --aimd-sys-shape-corner-xs: 4px;
  --aimd-sys-shape-corner-sm: var(--aimd-ref-radius-150);
  --aimd-sys-shape-corner-md: var(--aimd-ref-radius-200);
  --aimd-sys-shape-corner-xl: 12px;
  --aimd-sys-shape-corner-2xl: 18px;
  --aimd-sys-shape-corner-full: var(--aimd-ref-radius-full);

  --aimd-sys-space-1: var(--aimd-ref-space-100);
  --aimd-sys-space-2: var(--aimd-ref-space-200);
  --aimd-sys-space-3: var(--aimd-ref-space-300);
  --aimd-sys-space-4: var(--aimd-ref-space-400);
  --aimd-sys-space-5: calc(var(--aimd-ref-space-400) + var(--aimd-ref-space-100));
  --aimd-sys-space-6: calc(var(--aimd-ref-space-400) + var(--aimd-ref-space-200));

  --aimd-sys-size-control-icon-toolbar: var(--aimd-ref-size-300);
  --aimd-sys-size-control-compact: var(--aimd-ref-size-300);
  --aimd-sys-size-control-icon-panel: var(--aimd-ref-size-320);
  --aimd-sys-size-control-icon-panel-nav: var(--aimd-ref-size-320);
  --aimd-sys-size-control-glyph-panel: var(--aimd-ref-size-160);
  --aimd-sys-size-control-action-panel: var(--aimd-ref-size-360);
  --aimd-sys-size-panel-header-height: var(--aimd-ref-size-720);
  --aimd-sys-size-panel-header-height-compact: var(--aimd-ref-size-640);
  --aimd-sys-size-panel-footer-min-height: var(--aimd-ref-size-640);
  --aimd-sys-size-panel-max-width: var(--aimd-ref-size-900);
  --aimd-sys-size-panel-height: var(--aimd-ref-size-fluid-viewport-82);
  --aimd-sys-size-panel-wide-max-width: 1180px;
  --aimd-sys-size-panel-wide-max-height: 820px;
  --aimd-sys-space-panel-header-padding-block: var(--aimd-ref-space-300);
  --aimd-sys-space-panel-header-padding-inline: var(--aimd-ref-space-400);
  --aimd-sys-space-panel-header-padding-block-compact: var(--aimd-ref-space-200);
  --aimd-sys-space-panel-header-padding-inline-compact: var(--aimd-ref-space-300);
  --aimd-sys-space-panel-header-gap: var(--aimd-ref-space-300);
  --aimd-sys-space-panel-action-gap: var(--aimd-ref-space-200);
  --aimd-sys-space-panel-footer-padding-block: var(--aimd-ref-space-200);
  --aimd-sys-space-panel-footer-padding-inline: var(--aimd-ref-space-400);
  --aimd-sys-space-panel-footer-padding-block-compact: var(--aimd-ref-space-200);
  --aimd-sys-space-panel-footer-padding-inline-compact: var(--aimd-ref-space-300);
  --aimd-sys-space-panel-footer-gap: var(--aimd-ref-space-300);
  --aimd-sys-type-panel-title-size: var(--aimd-sys-type-title-large-size);
  --aimd-sys-type-panel-title-size-compact: var(--aimd-sys-type-title-medium-size);
  --aimd-sys-type-panel-title-weight: var(--aimd-sys-type-weight-semibold);
  --aimd-sys-type-modal-title-size: var(--aimd-sys-type-title-medium-size);
  --aimd-sys-type-modal-title-weight: var(--aimd-sys-type-weight-semibold);
  --aimd-sys-type-panel-title-line-height: 1.1;

  --aimd-sys-motion-duration-fast: var(--aimd-ref-motion-duration-fast);
  --aimd-sys-motion-duration-enter: var(--aimd-ref-motion-duration-enter);
  --aimd-sys-motion-easing-standard: var(--aimd-ref-motion-easing-standard);
  --aimd-sys-motion-easing-emphasis: cubic-bezier(0.16, 1, 0.3, 1);

  --aimd-sys-z-base: var(--aimd-ref-z-base);
  --aimd-sys-z-panel: var(--aimd-ref-z-panel);
  --aimd-sys-z-tooltip: var(--aimd-ref-z-tooltip);

${getCustomAccentCss(normalized.accentColor, isDark)}
}
`;
}
