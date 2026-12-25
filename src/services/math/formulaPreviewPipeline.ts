import type { FormulaRenderOptions, FormulaSvgAsset } from './formulaAssetRenderer';

type Request = {
    key: string;
    options: FormulaRenderOptions;
    resolve: (asset: FormulaSvgAsset) => void;
    reject: (error: unknown) => void;
    abort: () => void;
    release: () => void;
};

function cancelled(): Error {
    return new DOMException('Formula render cancelled.', 'AbortError');
}

/** Bounded, latest-only work for one composer. No source is persisted or logged. */
export class FormulaPreviewPipeline {
    private active: Request | null = null;
    private pending: Request | null = null;
    private readonly cache = new Map<string, { asset: FormulaSvgAsset; bytes: number }>();
    private bytes = 0;
    private renders = 0;
    private hits = 0;

    constructor(
        private readonly render: (options: FormulaRenderOptions) => Promise<FormulaSvgAsset>,
        private readonly limits = { maxEntries: 16, maxBytes: 2 * 1024 * 1024 },
    ) {}

    getStats() {
        return {
            renderCount: this.renders, cacheHits: this.hits, cacheEntries: this.cache.size, cacheBytes: this.bytes,
            active: Number(Boolean(this.active)), pending: Number(Boolean(this.pending)),
        };
    }

    request(options: FormulaRenderOptions): Promise<FormulaSvgAsset> {
        const { signal } = options;
        if (signal?.aborted) return Promise.reject(cancelled());
        const key = JSON.stringify([options.source.trim(), options.displayMode, options.fontSizePx ?? 36, options.foregroundColor ?? '#000000']);
        this.cancel();
        const hit = this.cache.get(key);
        if (hit) {
            this.cache.delete(key);
            this.cache.set(key, hit);
            this.hits++;
            return Promise.resolve(hit.asset);
        }

        return new Promise((resolve, reject) => {
            const controller = new AbortController();
            const request: Request = {
                key, options: { ...options, signal: controller.signal }, resolve, reject,
                abort: () => {
                    if (controller.signal.aborted) return;
                    if (this.pending === request) this.pending = null;
                    request.release();
                    controller.abort();
                    reject(cancelled());
                },
                release: () => signal?.removeEventListener('abort', request.abort),
            };
            signal?.addEventListener('abort', request.abort, { once: true });
            if (this.active) this.pending = request;
            else void this.start(request);
        });
    }

    private async start(request: Request): Promise<void> {
        this.active = request;
        this.renders++;
        try {
            const asset = await this.render(request.options);
            if (request.options.signal?.aborted) return;
            this.remember(request.key, asset);
            request.resolve(asset);
        } catch (error) {
            request.reject(error);
        } finally {
            // A renderer may finish after cancellation. Settle its caller at
            // abort time but keep the slot until the underlying work ends.
            request.release();
            this.active = null;
            const next = this.pending;
            this.pending = null;
            if (next) void this.start(next);
        }
    }

    private remember(key: string, asset: FormulaSvgAsset): void {
        const bytes = new TextEncoder().encode(key + asset.svg).length;
        if (bytes > this.limits.maxBytes || this.limits.maxEntries < 1) return;
        this.cache.set(key, { asset, bytes });
        this.bytes += bytes;
        while (this.cache.size > this.limits.maxEntries || this.bytes > this.limits.maxBytes) {
            const oldest = this.cache.keys().next().value!;
            this.bytes -= this.cache.get(oldest)!.bytes;
            this.cache.delete(oldest);
        }
    }

    cancel(): void {
        this.active?.abort();
        this.pending?.abort();
    }

    clear(): void {
        this.cancel();
        this.cache.clear();
        this.bytes = 0;
    }
}
