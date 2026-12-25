import { browser } from '../../drivers/shared/browser';
import {
    ExportRenderHostClient,
    ExportRenderHostError,
    type RenderHostArtifact,
    type RenderHostConnection,
    type RenderHostJobResult,
} from './exportRenderHostClient';
import {
    EXPORT_RENDER_HOST_CONNECT_TYPE,
    EXPORT_RENDER_HOST_PROTOCOL_VERSION,
    isRenderHostReady,
    type FormulaAssetRenderHostJob,
} from './exportRenderHostProtocol';
import type { ImageExportProgressEvent } from './imageExportContracts';
import {
    __resetExportTaskSchedulerForTests,
    runExclusiveExportTask,
} from './exportTaskScheduler';

const RENDERER_HTML = 'export-renderer.html';
const RENDERER_CONNECT_TIMEOUT_MS = 3_000;
const DEFAULT_JOB_TIMEOUT_MS = 30_000;
const CACHE_TTL_MS = 120_000;
const CACHE_MAX_ENTRIES = 32;
const CACHE_MAX_BYTES = 32 * 1024 * 1024;

type CacheEntry = {
    value: RenderHostJobResult;
    bytes: number;
    expiresAt: number;
};

type InFlightEntry = {
    controller: AbortController;
    consumers: Set<symbol>;
    progressListeners: Map<symbol, (event: ImageExportProgressEvent) => void>;
    promise: Promise<RenderHostJobResult>;
    settled: boolean;
};

export type RenderExportJobOptions = {
    signal?: AbortSignal;
    timeoutMs?: number;
    onProgress?: (event: ImageExportProgressEvent) => void;
};

export type ExportRendererConnector = {
    connect: (signal: AbortSignal) => Promise<RenderHostConnection>;
    teardown: () => void;
};

export class IframeExportRendererConnector {
    private closeIframe: (() => void) | null = null;

    teardown(): void {
        this.closeIframe?.();
    }

    async connect(signal?: AbortSignal): Promise<RenderHostConnection> {
        if (signal?.aborted) throw createAbortError();
        this.teardown();
        const rendererUrl = new URL(browser.runtime.getURL(RENDERER_HTML));
        // URL.origin does not consistently serialize browser extension schemes.
        const targetOrigin = `${rendererUrl.protocol}//${rendererUrl.host}`;
        return new Promise((resolve, reject) => {
            const iframe = document.createElement('iframe');
            iframe.title = 'AI-MarkDone export renderer';
            iframe.setAttribute('aria-hidden', 'true');
            iframe.tabIndex = -1;
            iframe.style.position = 'fixed';
            iframe.style.left = '-10000px';
            iframe.style.top = '0';
            iframe.style.width = '1px';
            iframe.style.height = '1px';
            iframe.style.border = '0';
            iframe.style.opacity = '0';
            iframe.style.pointerEvents = 'none';

            let channel: MessageChannel | undefined;
            const isAvailable = () => iframe.isConnected
                && !iframe.hasAttribute('srcdoc')
                && iframe.src === rendererUrl.href;
            const cleanupConnectionWait = () => {
                window.clearTimeout(timer);
                signal?.removeEventListener('abort', teardown);
                iframe.removeEventListener('load', onLoad);
                iframe.removeEventListener('error', onError);
                channel?.port1.removeEventListener('message', onMessage);
            };
            const teardown = () => {
                cleanupConnectionWait();
                iframe.remove();
                channel?.port1.close();
                channel?.port2.close();
                if (this.closeIframe === teardown) {
                    this.closeIframe = null;
                    cache.clear();
                }
                reject(createAbortError());
            };
            const fail = (message: string) => {
                reject(new ExportRenderHostError('HOST_UNAVAILABLE', message));
                teardown();
            };
            const onMessage = (event: MessageEvent<unknown>) => {
                if (!channel || !isRenderHostReady(event.data)) return;
                if (!isAvailable()) {
                    fail('Export renderer changed before connection.');
                    return;
                }
                cleanupConnectionWait();
                resolve({ port: channel.port1, teardown, isAvailable });
            };
            const onLoad = () => {
                const targetWindow = iframe.contentWindow;
                if (!isAvailable() || !targetWindow) {
                    fail('Export renderer changed before connection.');
                    return;
                }
                channel = new MessageChannel();
                channel.port1.addEventListener('message', onMessage);
                channel.port1.start();
                try {
                    targetWindow.postMessage({
                        v: EXPORT_RENDER_HOST_PROTOCOL_VERSION,
                        type: EXPORT_RENDER_HOST_CONNECT_TYPE,
                    }, targetOrigin, [channel.port2]);
                } catch {
                    fail('Export renderer connection failed.');
                }
            };
            const onError = () => fail('Export renderer failed to load.');
            // The frame load event also fires for pages that never initialized the renderer.
            const timer = window.setTimeout(() => fail('Export renderer did not become ready.'), RENDERER_CONNECT_TIMEOUT_MS);
            this.closeIframe = teardown;
            signal?.addEventListener('abort', teardown, { once: true });
            iframe.addEventListener('load', onLoad, { once: true });
            iframe.addEventListener('error', onError, { once: true });
            try {
                iframe.src = rendererUrl.href;
                (document.body || document.documentElement).appendChild(iframe);
            } catch {
                onError();
            }
        });
    }
}

const defaultConnector = new IframeExportRendererConnector();
let connector: ExportRendererConnector = defaultConnector;
let client: ExportRenderHostClient | null = null;
const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, InFlightEntry>();

function getClient(): ExportRenderHostClient {
    client ??= new ExportRenderHostClient({ connect: (signal) => connector.connect(signal) });
    return client;
}

function jobKey(job: FormulaAssetRenderHostJob): string {
    return JSON.stringify(job);
}

function artifactBytes(artifacts: RenderHostArtifact[]): number {
    return artifacts.reduce(
        (total, artifact) => total + artifact.chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0),
        0,
    );
}

function readCache(key: string): RenderHostJobResult | null {
    const entry = cache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
        cache.delete(key);
        return null;
    }
    cache.delete(key);
    cache.set(key, entry);
    return entry.value;
}

function writeCache(key: string, value: RenderHostJobResult): void {
    const bytes = artifactBytes(value.artifacts);
    if (bytes > CACHE_MAX_BYTES) return;
    cache.delete(key);
    cache.set(key, { value, bytes, expiresAt: Date.now() + CACHE_TTL_MS });
    let totalBytes = Array.from(cache.values()).reduce((sum, entry) => sum + entry.bytes, 0);
    while (cache.size > CACHE_MAX_ENTRIES || totalBytes > CACHE_MAX_BYTES) {
        const oldestKey = cache.keys().next().value;
        if (!oldestKey) break;
        const removed = cache.get(oldestKey);
        cache.delete(oldestKey);
        totalBytes -= removed?.bytes ?? 0;
    }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, onTimeout: () => void): Promise<T> {
    return new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => {
            onTimeout();
            reject(new ExportRenderHostError(
                'RENDER_FAILED',
                'Export renderer timed out.',
            ));
        }, timeoutMs);
        promise.then(
            (value) => {
                window.clearTimeout(timer);
                resolve(value);
            },
            (error) => {
                window.clearTimeout(timer);
                reject(error);
            },
        );
    });
}

async function executeOnce(job: FormulaAssetRenderHostJob, options: RenderExportJobOptions): Promise<RenderHostJobResult> {
    if (options.signal?.aborted) throw new DOMException('Image export cancelled.', 'AbortError');
    const handle = getClient().enqueue(job, { onProgress: options.onProgress });
    const cancel = () => handle.cancel();
    options.signal?.addEventListener('abort', cancel, { once: true });
    try {
        return await withTimeout(
            handle.result,
            options.timeoutMs ?? DEFAULT_JOB_TIMEOUT_MS,
            handle.cancel,
        );
    } finally {
        options.signal?.removeEventListener('abort', cancel);
    }
}

export async function renderExportHostJob(
    job: FormulaAssetRenderHostJob,
    options: RenderExportJobOptions = {},
): Promise<RenderHostJobResult> {
    if (options.signal?.aborted) throw createAbortError();
    const key = jobKey(job);
    const cached = readCache(key);
    if (cached) return cached;

    let entry = inFlight.get(key);
    if (!entry || entry.controller.signal.aborted) {
        const controller = new AbortController();
        entry = {
            controller,
            consumers: new Set(),
            progressListeners: new Map(),
            promise: Promise.resolve({ artifacts: [] }),
            settled: false,
        };
        const current = entry;
        current.promise = runExclusiveExportTask(async () => {
        let lastError: unknown;
        for (let attempt = 0; attempt < 2; attempt += 1) {
            try {
                const result = await executeOnce(job, {
                    signal: controller.signal,
                    timeoutMs: options.timeoutMs,
                    onProgress: (event) => {
                        for (const listener of current.progressListeners.values()) {
                            try {
                                listener(event);
                            } catch {
                                // Progress observers cannot fail or cancel the shared renderer job.
                            }
                        }
                    },
                });
                writeCache(key, result);
                return result;
            } catch (error) {
                lastError = error;
                if (error instanceof DOMException && error.name === 'AbortError') throw error;
                if (error instanceof Error && error.name === 'AbortError') throw error;
                if (error instanceof ExportRenderHostError
                    && error.code !== 'HOST_UNAVAILABLE'
                    && error.code !== 'PROTOCOL_ERROR') {
                    throw error;
                }
                client?.dispose();
                client = null;
            }
        }
        throw lastError;
        }, controller.signal).finally(() => {
            current.settled = true;
            if (inFlight.get(key) === current) inFlight.delete(key);
        });
        inFlight.set(key, current);
    }

    return subscribeToInFlight(entry, options);
}

function subscribeToInFlight(
    entry: InFlightEntry,
    options: RenderExportJobOptions,
): Promise<RenderHostJobResult> {
    if (options.signal?.aborted) return Promise.reject(createAbortError());
    const token = Symbol('export-render-consumer');
    entry.consumers.add(token);
    if (options.onProgress) entry.progressListeners.set(token, options.onProgress);

    return new Promise((resolve, reject) => {
        let finished = false;
        const cleanup = () => {
            options.signal?.removeEventListener('abort', abort);
            entry.consumers.delete(token);
            entry.progressListeners.delete(token);
            if (!entry.settled && entry.consumers.size === 0) entry.controller.abort();
        };
        const settle = (callback: () => void) => {
            if (finished) return;
            finished = true;
            cleanup();
            callback();
        };
        const abort = () => settle(() => reject(createAbortError()));
        options.signal?.addEventListener('abort', abort, { once: true });
        entry.promise.then(
            (result) => settle(() => resolve(result)),
            (error) => settle(() => reject(error)),
        );
    });
}

function createAbortError(): Error {
    const error = new Error('Image export cancelled.');
    error.name = 'AbortError';
    return error;
}

export function __resetExportRendererForTests(): void {
    client?.dispose();
    client = null;
    connector.teardown();
    connector = defaultConnector;
    cache.clear();
    for (const entry of inFlight.values()) entry.controller.abort();
    inFlight.clear();
    __resetExportTaskSchedulerForTests();
}

export function __setExportRendererConnectorForTests(next: ExportRendererConnector): void {
    __resetExportRendererForTests();
    connector = next;
}
