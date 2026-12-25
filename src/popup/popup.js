(() => {
    const normalizeHexColor = (value) => {
        if (typeof value !== 'string') return null;
        const trimmed = value.trim();
        if (!/^#[0-9a-fA-F]{6}$/.test(trimmed)) return null;
        const normalized = trimmed.toLowerCase();
        return normalized;
    };

    const resolvePopupLocale = (language, i18n) => {
        if (language === 'en' || language === 'zh_CN') return language;
        const uiLanguage = i18n?.getUILanguage?.() ?? '';
        return uiLanguage.toLowerCase().startsWith('zh') ? 'zh_CN' : 'en';
    };

    const loadLocaleCatalog = async (locale) => {
        const runtime = globalThis.browser?.runtime ?? globalThis.chrome?.runtime;
        const url = runtime?.getURL?.(`_locales/${locale}/messages.json`)
            ?? `/_locales/${locale}/messages.json`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Locale catalog unavailable: ${locale}`);
        return await response.json();
    };

    let localeRevision = 0;
    const localizePopup = async (language = 'auto') => {
        const revision = ++localeRevision;
        const i18n = globalThis.browser?.i18n ?? globalThis.chrome?.i18n;
        if (!i18n?.getMessage) return;
        const locale = resolvePopupLocale(language, i18n);
        let catalog = null;
        if (language !== 'auto') {
            try {
                catalog = await loadLocaleCatalog(locale);
            } catch {
                catalog = null;
            }
        }
        if (revision !== localeRevision) return;
        const getMessage = (key) => catalog?.[key]?.message ?? i18n.getMessage(key);
        document.querySelectorAll('[data-i18n]').forEach((element) => {
            const key = element.getAttribute('data-i18n');
            const value = key ? getMessage(key) : '';
            if (value) element.textContent = value;
        });
        document.querySelectorAll('[data-i18n-attr]').forEach((element) => {
            const binding = element.getAttribute('data-i18n-attr') ?? '';
            const separator = binding.indexOf(':');
            if (separator <= 0) return;
            const attribute = binding.slice(0, separator);
            const key = binding.slice(separator + 1);
            const value = getMessage(key);
            if (value) element.setAttribute(attribute, value);
        });
        document.documentElement.lang = locale === 'zh_CN' ? 'zh-CN' : 'en';
    };

    let themeMode = 'auto';
    const colorScheme = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
    const applyColorScheme = () => {
        const theme = themeMode === 'dark' || themeMode === 'light' ? themeMode : colorScheme?.matches ? 'dark' : 'light';
        document.documentElement.setAttribute('data-aimd-theme', theme);
    };

    void localizePopup();
    applyColorScheme();
    colorScheme?.addEventListener?.('change', applyColorScheme);

    const applySettings = (settings) => {
        const appearance = settings?.appearance;
        themeMode = appearance?.themeMode ?? 'auto';
        applyColorScheme();
        const style = document.documentElement.style;
        const color = normalizeHexColor(appearance?.accentColor);
        // Update the inputs to the generated token graph, including its tinted surfaces.
        style.setProperty('--aimd-sys-color-accent', color ?? '');
        style.setProperty('--aimd-sys-color-accent-ink', color
            ? `color-mix(in srgb, ${color} 32%, var(--aimd-text-primary))` : '');
        const size = appearance?.fontSizePx;
        style.setProperty('--aimd-sys-type-scale', Number.isFinite(size)
            ? String(Math.max(12, Math.min(20, size)) / 16) : '');
        void localizePopup(settings?.language);
    };

    const storage = globalThis.browser?.storage ?? globalThis.chrome?.storage;
    let initialized = false;
    storage?.onChanged?.addListener((changes, area) => {
        if (area !== 'sync' || !changes.app_settings) return;
        initialized = true;
        applySettings(changes.app_settings.newValue);
    });
    const initialize = (next) => {
        if (initialized) return;
        initialized = true;
        applySettings(next?.app_settings);
    };
    if (globalThis.browser?.storage) {
        storage.sync?.get?.('app_settings')?.then(initialize, () => initialize());
    } else {
        storage?.sync?.get?.('app_settings', initialize);
    }
})();
