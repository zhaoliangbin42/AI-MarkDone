import type { SettingsCategory } from '../../../contracts/protocol';
import type { AppSettings } from '../../../core/settings/types';
import { browser } from '../../shared/browser';
import {
    createInvalidResponseClientFailure,
    requestRuntimeClient,
    type RuntimeClientResult,
} from '../../shared/clients/clientResult';
import type { RpcOptions } from '../../shared/rpc';
import { createRequestId, PROTOCOL_VERSION } from '../../../contracts/protocol';
import { LEGACY_STORAGE_KEYS } from '../../../contracts/storage';
import { loadAndNormalize } from '../../../core/settings/migrations';
import { isRecord } from '../../shared/clients/payloadValidation';
import { isInputEnhancementUpdate } from '../../../core/settings/inputEnhancement';

export type SettingsSnapshot = {
    settings: AppSettings;
};

type Listener = (snap: SettingsSnapshot) => void;

const INITIAL_HYDRATION_RETRY_DELAY_MS = 300;
const INITIAL_HYDRATION_TIMEOUT_MS = 1500;

function normalizeAppSettings(value: unknown): AppSettings | null {
    if (!isRecord(value)) return null;
    const version = (value as any).version;
    if (version !== 1 && version !== 2 && version !== 3 && version !== 4 && version !== 5 && version !== 6) return null;
    return loadAndNormalize(value);
}

export class SettingsClient {
    private cache: AppSettings | null = null;
    private listeners = new Set<Listener>();
    private initialized = false;
    private initialHydration: Promise<AppSettings | null> | null = null;

    private disposed = false;
    private revision = 0;
    private contextInvalidated = false;
    private wakeTimer: ReturnType<typeof window.setTimeout> | null = null;
    private retryTimer: ReturnType<typeof window.setTimeout> | null = null;
    private cancelRetry: (() => void) | null = null;
    private recovering = false;
    private readonly onStorageChanged = (changes: any, areaName: string): void => {
        if (this.disposed || areaName !== 'sync') return;
        const normalized = normalizeAppSettings(changes?.[LEGACY_STORAGE_KEYS.appSettingsKey]?.newValue);
        if (!normalized) return;
        this.revision++;
        this.cache = normalized;
        this.emit();
    };
    private readonly onWake = (): void => {
        if (this.disposed || this.contextInvalidated || this.recovering || this.wakeTimer !== null) return;
        this.wakeTimer = window.setTimeout(() => {
            this.wakeTimer = null;
            if (this.disposed || this.contextInvalidated) return;
            this.recovering = true;
            void this.hydrateInitially().finally(() => { this.recovering = false; });
        }, 100);
    };
    private readonly onVisible = (): void => {
        if (document.visibilityState === 'visible') this.onWake();
    };
    private readonly onPageShow = (event: PageTransitionEvent): void => {
        if (event.persisted) this.onWake();
    };
    private readonly onPageHide = (event: PageTransitionEvent): void => {
        if (!event.persisted) this.dispose();
    };

    init(): Promise<AppSettings | null> {
        if (this.disposed) return Promise.resolve(null);
        if (this.initialized) return this.initialHydration ?? Promise.resolve(this.cache);
        this.initialized = true;
        browser.storage.onChanged.addListener(this.onStorageChanged);
        window.addEventListener('pageshow', this.onPageShow);
        window.addEventListener('pagehide', this.onPageHide);
        document.addEventListener('resume', this.onWake);
        document.addEventListener('visibilitychange', this.onVisible);
        this.recovering = true;
        this.initialHydration = this.hydrateInitially().finally(() => { this.recovering = false; });
        return this.initialHydration;
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.revision++;
        browser.storage.onChanged.removeListener(this.onStorageChanged);
        window.removeEventListener('pageshow', this.onPageShow);
        window.removeEventListener('pagehide', this.onPageHide);
        document.removeEventListener('resume', this.onWake);
        document.removeEventListener('visibilitychange', this.onVisible);
        if (this.wakeTimer !== null) window.clearTimeout(this.wakeTimer);
        if (this.retryTimer !== null) window.clearTimeout(this.retryTimer);
        this.wakeTimer = this.retryTimer = null;
        this.cancelRetry?.();
        this.cancelRetry = null;
        this.listeners.clear();
    }

    subscribe(listener: Listener): () => void {
        if (this.disposed) return () => undefined;
        this.listeners.add(listener);
        if (this.cache) listener({ settings: this.cache });
        return () => this.listeners.delete(listener);
    }

    getCached(): AppSettings | null {
        return this.cache;
    }

    async refresh(options?: RpcOptions): Promise<AppSettings | null> {
        if (this.disposed || this.contextInvalidated) return null;
        const revision = ++this.revision;
        const res = await requestRuntimeClient<{ settings?: unknown }>({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'settings:getAll',
        } as any, { ...options, recoverReadOnWake: true });
        if (this.disposed) return null;
        if (!res.ok) {
            if (res.failure.code === 'CONTEXT_INVALIDATED') this.contextInvalidated = true;
            return null;
        }
        if (revision !== this.revision) return this.cache;
        const settings = res.data?.settings;
        const normalized = normalizeAppSettings(settings);
        if (!normalized) return null;
        this.cache = normalized;
        this.emit();
        return normalized;
    }

    private async hydrateInitially(): Promise<AppSettings | null> {
        const first = await this.refresh({ timeoutMs: INITIAL_HYDRATION_TIMEOUT_MS });
        if (this.disposed || this.contextInvalidated) return null;
        if (first || this.cache) return this.cache;

        await new Promise<void>((resolve) => {
            this.cancelRetry = resolve;
            this.retryTimer = window.setTimeout(() => {
                this.retryTimer = null;
                this.cancelRetry = null;
                resolve();
            }, INITIAL_HYDRATION_RETRY_DELAY_MS);
        });
        return this.refresh({ timeoutMs: INITIAL_HYDRATION_TIMEOUT_MS });
    }

    async getCategory(category: SettingsCategory): Promise<unknown | null> {
        const res = await this.getCategoryResult(category);
        return res.ok ? res.data : null;
    }

    async getCategoryResult(category: SettingsCategory): Promise<RuntimeClientResult<unknown>> {
        const res = await requestRuntimeClient<{ category?: unknown; value?: unknown }>({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'settings:getCategory',
            payload: { category },
        } as any);
        if (!res.ok) return res;
        if (
            !isRecord(res.data)
            || res.data.category !== category
            || !Object.prototype.hasOwnProperty.call(res.data, 'value')
        ) {
            return createInvalidResponseClientFailure('Invalid settings category response');
        }
        return { ok: true, data: res.data.value };
    }

    async setCategory(category: SettingsCategory, value: unknown): Promise<boolean> {
        const res = await this.setCategoryResult(category, value);
        return res.ok;
    }

    async setCategoryResult(category: SettingsCategory, value: unknown): Promise<RuntimeClientResult<unknown>> {
        const appliesInputPolicy = category === 'chatgptBehavior' && isInputEnhancementUpdate(value);
        const writeRevision = this.revision;
        const res = await requestRuntimeClient<{ category?: unknown; settings?: unknown }>({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'settings:setCategory',
            payload: { category, value },
        } as any);
        if (!res.ok) return res;
        if (!isRecord(res.data) || res.data.category !== category) {
            return createInvalidResponseClientFailure('Invalid settings write response');
        }
        if (this.disposed) return res;
        if (appliesInputPolicy || category === 'reader') {
            const payload = res.data.settings;
            const confirmed = category === 'reader' && (!isRecord(payload) || !isRecord(payload.reader))
                ? null : normalizeAppSettings(payload);
            if (confirmed && writeRevision === this.revision) {
                this.revision++;
                this.cache = confirmed;
                this.emit();
            } else {
                // A concurrent storage event can supersede an acknowledgement. Older backgrounds
                // also acknowledge only the category, so resolve the canonical state before returning.
                const current = await this.refresh();
                if (category === 'reader' && !current && !this.disposed) {
                    return createInvalidResponseClientFailure('Reader settings could not be confirmed');
                }
            }
        } else {
            void this.refresh();
        }
        return res;
    }

    async reset(): Promise<boolean> {
        const res = await requestRuntimeClient({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'settings:reset',
        } as any);
        if (!res.ok) return false;
        void this.refresh();
        return true;
    }

    private emit(): void {
        if (!this.cache) return;
        const snap: SettingsSnapshot = { settings: this.cache };
        this.listeners.forEach((l) => l(snap));
    }
}
