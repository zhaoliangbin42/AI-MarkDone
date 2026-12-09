import type { Browser } from 'webextension-polyfill';

// The supported Chrome MV3 versions provide native Promise storage APIs.
// The tab, action and identity adapters handle their native callbacks at the call site.
const host = globalThis as typeof globalThis & { browser?: Browser; chrome?: Browser };
export default host.browser ?? host.chrome;
