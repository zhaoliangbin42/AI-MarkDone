import { describe, expect, it, vi } from 'vitest';
import { installBackgroundFeatureBridge } from '@/runtimes/background/classicFeatureBridge';

type Host = NonNullable<Parameters<typeof installBackgroundFeatureBridge>[1]>;
type Request = (ids: string[], resolve: (exports: unknown) => void, reject: (error: unknown) => void) => void;

function start(host: Host) {
    const entryState = {};
    let require: Request | undefined;
    installBackgroundFeatureBridge('background-features.js', host);
    host.registerAimdBackground!('background', ['require', 'exports'], (request, exports) => {
        require = request;
        exports.entryState = entryState;
    });
    expect(require).toBeTypeOf('function');
    return {
        entryState,
        request: (id = './background-features') => new Promise((resolve, reject) => require!([id], resolve, reject)),
    };
}

describe('classic background feature bridge', () => {
    it('registers the service-worker asset during install without starting its factory', async () => {
        const factory = vi.fn((exports, background) => { exports.shared = background.entryState; });
        let install: Parameters<NonNullable<Host['addEventListener']>>[1] | undefined;
        const host: Host = {
            addEventListener(event, handler) { if (event === 'install') install = handler; },
            importScripts: vi.fn(() => host.registerAimdBackground!('background-features', ['exports', './background'], factory)),
        };
        const { entryState, request } = start(host);
        let registered: Promise<unknown> | undefined;
        install!({ waitUntil(pending) { registered = pending; } });
        await registered;
        expect(host.importScripts).toHaveBeenCalledExactlyOnceWith('background-features.js');
        expect(factory).not.toHaveBeenCalled();

        const values = await Promise.all([request(), request()]);
        expect(values[0]).toBe(values[1]);
        expect(values[0]).toMatchObject({ shared: entryState });
        expect(factory.mock.calls[0]?.[1].entryState).toBe(entryState);
        expect(factory).toHaveBeenCalledOnce();
        expect(host.importScripts).toHaveBeenCalledOnce();
    });

    it('starts after worker wake on demand and rejects another module path before loading', async () => {
        const host: Host = {
            importScripts: vi.fn(() => host.registerAimdBackground!('background-features', ['exports', './background'], exports => { exports.ready = true; })),
        };
        const { request } = start(host);
        await expect(request('./elsewhere')).rejects.toThrow('Unexpected background feature request');
        expect(host.importScripts).not.toHaveBeenCalled();
        await expect(request()).resolves.toEqual({ ready: true });
        expect(host.importScripts).toHaveBeenCalledExactlyOnceWith('background-features.js');
    });

    it('uses the fixed Firefox extension URL and retries a failed document script load', async () => {
        const host: Host = {
            document,
            browser: { runtime: { getURL: (path) => `moz-extension://isolated/${path}` } },
        };
        const { request } = start(host);
        const selector = 'script[src="moz-extension://isolated/background-features.js"]';
        const failed = request();
        document.head.querySelector(selector)!.dispatchEvent(new Event('error'));
        await expect(failed).rejects.toThrow('Background feature script could not load');
        expect(document.head.querySelector(selector)).toBeNull();

        const next = request();
        const join = request();
        expect(document.head.querySelectorAll(selector)).toHaveLength(1);
        host.registerAimdBackground!('background-features', ['exports', './background'], exports => { exports.ready = true; });
        document.head.querySelector(selector)!.dispatchEvent(new Event('load'));
        expect(await next).toBe(await join);
        expect(await next).toEqual({ ready: true });
        expect(document.head.querySelector(selector)).toBeNull();
    });
});
