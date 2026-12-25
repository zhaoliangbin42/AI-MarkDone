import type { ThemeAccentColor } from './types';

/** The first swatch resets to the adaptive theme. Explicit colors stay literal. */
export const DEFAULT_ACCENT_PREVIEW = '#3b5bdb';

export function normalizeAccentHex(value: unknown): ThemeAccentColor | null {
    return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value.trim())
        ? value.trim().toLowerCase() as ThemeAccentColor : null;
}

export function parseAccentRgb(value: string): ThemeAccentColor | null {
    return normalizeAccentHex(`#${value.trim().replace(/#/g, '')}`);
}

export function formatAccentRgb(value: ThemeAccentColor | null): string {
    return value?.slice(1).toUpperCase() ?? '';
}
