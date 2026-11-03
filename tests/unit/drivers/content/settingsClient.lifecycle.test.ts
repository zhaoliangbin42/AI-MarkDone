import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/core/settings/types';
import { SettingsClient } from '@/drivers/content/settings/settingsClient';

const { request, listeners } = vi.hoisted(() => ({ request: vi.fn(), listeners: new Set<Function>() }));
vi.mock('@/drivers/shared/clients/clientResult', async importOriginal => ({
    ...await importOriginal<object>(), requestRuntimeClient: request,
}));
vi.mock('@/drivers/shared/browser', () => ({ browser: { storage: { onChanged: {
    addListener: (fn: Function) => listeners.add(fn), removeListener: (fn: Function) => listeners.delete(fn),
} } } }));
const clients: SettingsClient[] = [];
function client() { const value = new SettingsClient(); clients.push(value); return value; }
function settings(scale: number) {
    const value = structuredClone(DEFAULT_SETTINGS); value.chatgptBehavior.pageWidthScale = scale; return value;
}
function ok(scale: number) { return { ok: true, data: { settings: settings(scale) } }; }
const unavailable = { ok: false, failure: { kind: 'transport', code: 'RECEIVER_UNAVAILABLE' } };

describe('SettingsClient lifecycle', () => {
    beforeEach(() => { vi.useFakeTimers(); request.mockReset().mockResolvedValue(ok(100)); });
    afterEach(() => {
        clients.splice(0).forEach(value => (value as any).dispose?.());
        listeners.clear(); vi.useRealTimers(); vi.restoreAllMocks();
    });
    it('does not overwrite a live storage update with an older pending hydration', async () => {
        let complete!: (result: unknown) => void;
        request.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
        const value = client(); const ready = value.init();
        listeners.forEach(fn => fn({ app_settings: { newValue: settings(150) } }, 'sync'));
        complete(ok(100)); await ready;
        expect(value.getCached()?.chatgptBehavior.pageWidthScale).toBe(150);
    });
    it('ignores an old refresh response arriving after a newer refresh', async () => {
        const value = client(); await value.init();
        let complete!: (result: unknown) => void;
        request.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
        const old = value.refresh(); request.mockResolvedValueOnce(ok(125)); await value.refresh();
        complete(ok(100)); await old;
        expect(value.getCached()?.chatgptBehavior.pageWidthScale).toBe(125);
    });
    it('recovers missed settings on wake and coalesces duplicate wake signals', async () => {
        request.mockResolvedValueOnce(unavailable).mockResolvedValueOnce(unavailable);
        const value = client(); const ready = value.init();
        await vi.advanceTimersByTimeAsync(500); await ready;
        expect(value.getCached()).toBeNull();
        request.mockResolvedValue(ok(150));
        document.dispatchEvent(new Event('resume'));
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        document.dispatchEvent(new Event('visibilitychange'));
        await vi.advanceTimersByTimeAsync(500);
        expect(value.getCached()?.chatgptBehavior.pageWidthScale).toBe(150);
        expect(request).toHaveBeenCalledTimes(3);
    });
    it('disposes listeners and ignores late reads without scheduling another retry', async () => {
        let complete!: (result: unknown) => void;
        request.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
        const value = client(); const observer = vi.fn(); value.subscribe(observer);
        const ready = value.init();
        (value as any).dispose();
        complete(unavailable); await vi.advanceTimersByTimeAsync(1000); await ready;
        document.dispatchEvent(new Event('resume')); await vi.advanceTimersByTimeAsync(500);
        expect(request).toHaveBeenCalledTimes(1);
        expect(listeners.size).toBe(0); expect(observer).not.toHaveBeenCalled();
    });
    it('stops retries and wake reads after extension context invalidation', async () => {
        request.mockResolvedValue({ ok: false, failure: { kind: 'transport', code: 'CONTEXT_INVALIDATED' } });
        const value = client(); await value.init();
        document.dispatchEvent(new Event('resume')); await vi.advanceTimersByTimeAsync(1000);
        expect(request).toHaveBeenCalledTimes(1);
        expect(value.getCached()).toBeNull();
    });
    it('settles a cancelled hydration delay and leaves no wake timers after disposal', async () => {
        request.mockResolvedValue(unavailable);
        const value = client(); const pending = value.init();
        await vi.advanceTimersByTimeAsync(20);
        value.dispose(); await pending; await vi.advanceTimersByTimeAsync(1000);
        expect(request).toHaveBeenCalledTimes(1);
        expect(vi.getTimerCount()).toBe(0);
    });

});
