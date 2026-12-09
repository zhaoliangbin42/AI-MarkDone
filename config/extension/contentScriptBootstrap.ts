import { extensionAssets } from './assets';

// The manifest still loads a classic isolated-world script. Only its packaged
// module, resolved by the browser, may be imported by this bootstrap.
export const classicContentBootstrap = `(() => {
    const runtime = globalThis.browser?.runtime ?? globalThis.chrome?.runtime;
    if (!runtime) return;
    void import(runtime.getURL(${JSON.stringify(extensionAssets.contentRuntimeEntry)})).catch((error) => {
        console.error('[AI-MarkDone] Content runtime failed to start.', error);
    });
})();\n`;
