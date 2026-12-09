import { isExtResponseForRequest, type ExtRequest, type ExtResponse } from '../../contracts/protocol';
import { browserCompat } from '../shared/browser';

type MethodOwner = Record<string, ((...args: any[]) => unknown) | undefined>;
type ChromeApi = {
    runtime?: { lastError?: string | { message?: string } };
    tabs?: MethodOwner;
    action?: MethodOwner;
    browserAction?: MethodOwner;
};
type TabIdentity = { id?: number; url?: string };

export async function invokeWebExtensionMethod<T>(
    nativeOwner: MethodOwner | undefined,
    promiseOwner: MethodOwner | null | undefined,
    method: string,
    ...args: unknown[]
): Promise<T> {
    const nativeMethod = nativeOwner?.[method];
    if (typeof nativeMethod === 'function') {
        return new Promise<T>((resolve, reject) => {
            const result = nativeMethod.call(nativeOwner, ...args, (value: T) => {
                // Chrome exposes lastError only while this callback is running.
                const error = (globalThis as typeof globalThis & { chrome?: ChromeApi }).chrome?.runtime?.lastError;
                const message = typeof error === 'string' ? error : error?.message;
                if (message) reject(new Error(message));
                else resolve(value);
            });
            if (result && typeof (result as PromiseLike<T>).then === 'function') {
                Promise.resolve(result as PromiseLike<T>).then(resolve, reject);
            }
        });
    }

    const promiseMethod = promiseOwner?.[method];
    if (typeof promiseMethod !== 'function') throw new Error(`${method} is unavailable`);
    return promiseMethod.apply(promiseOwner, args) as T;
}

function invoke<T>(scope: 'tabs' | 'action', method: string, ...args: unknown[]): Promise<T> {
    const chrome = (globalThis as typeof globalThis & { chrome?: ChromeApi }).chrome;
    const nativeOwner = chrome?.runtime && (scope === 'action' ? chrome.action ?? chrome.browserAction : chrome.tabs);
    return invokeWebExtensionMethod<T>(nativeOwner, browserCompat[scope], method, ...args);
}

export const backgroundBrowser = {
    getTab: (id: number) => invoke<TabIdentity | undefined>('tabs', 'get', id),
    async createTab(url: string): Promise<number | null> {
        const tab = await invoke<TabIdentity | undefined>('tabs', 'create', { url });
        return typeof tab?.id === 'number' ? tab.id : null;
    },
    closeTab: (id: number) => invoke<void>('tabs', 'remove', id),
    activateTab: (id: number) => invoke<void>('tabs', 'update', id, { active: true }),
    setActionIcon: (id: number, path: Record<string, string>) => invoke<void>('action', 'setIcon', { tabId: id, path }),
    setActionPopup: (id: number, popup: string) => invoke<void>('action', 'setPopup', { tabId: id, popup }),
    async requestTab(id: number, request: ExtRequest): Promise<ExtResponse> {
        const response = await invoke<unknown>('tabs', 'sendMessage', id, request);
        if (!isExtResponseForRequest(response, request)) throw new Error('Invalid tab RPC response');
        return response;
    },
};
