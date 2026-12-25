const runtime = {
    id: 'aimd-ui-visual-mock',
    getURL: (path: string) => {
        if (!path.startsWith('vendor/katex/')) return `/${path}`;
        const asset = `/node_modules/katex/dist/${path.slice('vendor/katex/'.length)}`;
        // Native exports fetch the packaged stylesheet as CSS rather than importing a Vite module.
        return asset.endsWith('.css') ? `${asset}?direct` : asset;
    },
    getManifest: () => ({ manifest_version: 3 }),
    sendMessage: async () => undefined,
};

const mockBrowserApi = {
    runtime,
    i18n: { getMessage: (key: string) => key },
};

const globals = globalThis as typeof globalThis & {
    browser?: typeof mockBrowserApi;
    chrome?: Record<string, unknown>;
};

globals.browser ??= mockBrowserApi;
globals.chrome = Object.assign(globals.chrome ?? {}, mockBrowserApi);

export {};
