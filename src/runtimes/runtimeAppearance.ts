import { normalizeGlobalFontSizePx, normalizeThemeAccentColor } from '../core/settings/migrations';
import { DEFAULT_GLOBAL_FONT_SIZE_PX, type AppSettings } from '../core/settings/types';
import type { Theme } from '../core/types/theme';
import { areAppearanceSnapshotsEqual, createAppearanceSnapshot, resolveAppearanceTheme, type AppearanceSnapshot } from '../style/appearance';
import { ensurePageTokens } from '../style/pageTokens';

export function resolveRuntimeAppearance(hostTheme: Theme, settings?: AppSettings['appearance']): AppearanceSnapshot {
    const accentColor = normalizeThemeAccentColor(settings?.accentColor);
    return createAppearanceSnapshot(resolveAppearanceTheme(hostTheme, settings?.themeMode), {
        ...(accentColor ? { accentColor } : {}),
        baseFontScale: normalizeGlobalFontSizePx(settings?.fontSizePx) / DEFAULT_GLOBAL_FONT_SIZE_PX,
    });
}

/** Keep light-DOM controls on the same effective theme as the ShadowRoots. */
export function syncPageAppearance(previous: AppearanceSnapshot | null, next: AppearanceSnapshot): boolean {
    // ThemeManager may have published the detected host theme while the interface is pinned.
    const root = document.documentElement;
    if (root.dataset.aimdTheme !== next.theme) root.dataset.aimdTheme = next.theme;
    if (previous && areAppearanceSnapshotsEqual(previous, next)) return false;
    ensurePageTokens(next.overrides);
    return true;
}
