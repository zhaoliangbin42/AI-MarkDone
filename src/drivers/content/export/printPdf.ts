import { getKatexCssWithEmbeddedFonts, getKatexStylesheetHref, hasKatexMarkup } from '../../../core/export/katexAssets';
import { RenderAbortError, throwIfAborted } from './renderControl';

export type PdfPrintPlan = {
    html: string;
    containerId?: string;
    imageUnavailableLabel?: string;
    documentTitle?: string;
    contentWidthMm?: number;
};

const DEFAULT_CONTAINER_ID = 'aimd-pdf-export-container';
const KATEX_STYLESHEET_TIMEOUT_MS = 1000;
const FONT_READY_TIMEOUT_MS = 1500;
const IMAGE_READY_TIMEOUT_MS = 2000;
const activePrintCleanups = new Map<string, () => void>();

async function preparePrintImages(container: HTMLElement, unavailableLabel: string, signal?: AbortSignal): Promise<void> {
    await Promise.all(Array.from(container.querySelectorAll<HTMLImageElement>('img')).map(async (image) => {
        image.loading = 'eager';
        if (!image.complete) {
            await new Promise<void>((resolve) => {
                const done = () => {
                    image.removeEventListener('load', done);
                    image.removeEventListener('error', done);
                    signal?.removeEventListener('abort', done);
                    window.clearTimeout(timer);
                    resolve();
                };
                const timer = window.setTimeout(done, IMAGE_READY_TIMEOUT_MS);
                image.addEventListener('load', done, { once: true });
                image.addEventListener('error', done, { once: true });
                signal?.addEventListener('abort', done, { once: true });
                if (image.complete || signal?.aborted) done();
            });
        }
        if (signal?.aborted || (image.complete && image.naturalWidth > 0)) return;
        const placeholder = container.ownerDocument.createElement('p');
        placeholder.className = 'pdf-image-unavailable';
        placeholder.textContent = image.alt ? `${unavailableLabel}: ${image.alt}` : unavailableLabel;
        image.replaceWith(placeholder);
    }));
}

export function fitWidePrintFormulas(container: HTMLElement, originalSizes: Map<HTMLElement, string>): void {
    const printWindow = container.ownerDocument.defaultView;
    if (!printWindow) return;
    const displays: Array<{ display: HTMLElement; formula: HTMLElement; nativeMath: Element | null }> = [];
    for (const display of container.querySelectorAll<HTMLElement>('.katex-display')) {
        const formula = display.querySelector<HTMLElement>('.katex');
        if (!formula) continue;
        const math = formula.firstElementChild;
        const nativeMath = math?.localName === 'math' ? math.querySelector('semantics > :first-child') : null;
        const property = nativeMath ? 'zoom' : 'font-size';
        const currentSize = formula.style.getPropertyValue(property);
        const originalSize = originalSizes.get(formula);
        if (originalSize === undefined) originalSizes.set(formula, currentSize);
        else if (currentSize !== originalSize) formula.style.setProperty(property, originalSize);
        displays.push({ display, formula, nativeMath });
    }

    // Interleaving each resize with the next measurement forces layout for every formula.
    const sizes = new Map<HTMLElement, number>();
    const nativeSizes: Array<{ content: Element; formula: HTMLElement; width: number; scale: number }> = [];
    for (const { display, formula, nativeMath } of displays) {
        const availableWidth = display.clientWidth;
        if (availableWidth <= 0) continue;
        // Centered MathML can extend to the left, outside the scrollable width.
        const formulaWidth = nativeMath ? nativeMath.getBoundingClientRect().width
            : Math.max(formula.scrollWidth, formula.getBoundingClientRect().width);
        if (formulaWidth <= availableWidth) continue;
        const scale = availableWidth / formulaWidth;
        if (nativeMath) {
            nativeSizes.push({ content: nativeMath, formula, width: availableWidth, scale });
        } else {
            const fontSize = Number.parseFloat(printWindow.getComputedStyle(formula).fontSize);
            if (Number.isFinite(fontSize)) sizes.set(formula, fontSize * scale);
        }
    }
    for (const [formula, size] of sizes) formula.style.fontSize = `${size}px`;
    for (const { formula, scale } of nativeSizes) formula.style.setProperty('zoom', String(scale));

    // Native script sizing is nonlinear at small sizes. Recheck the fitted geometry.
    const corrections = nativeSizes.flatMap(({ content, formula, width, scale }) => {
        const measured = content.getBoundingClientRect().width;
        return measured > width ? [{ formula, scale: scale * width * 0.95 / measured }] : [];
    });
    for (const { formula, scale } of corrections) formula.style.setProperty('zoom', String(scale));
}

async function waitForDocumentFonts(printDocument: Document): Promise<void> {
    try {
        const fonts = (printDocument as Document & { fonts?: { ready?: Promise<unknown> } }).fonts;
        if (!fonts?.ready) return;
        let timer: number | null = null;
        await Promise.race([
            fonts.ready,
            new Promise<void>((resolve) => {
                timer = window.setTimeout(resolve, FONT_READY_TIMEOUT_MS);
            }),
        ]);
        if (timer !== null) window.clearTimeout(timer);
    } catch {
        // Font readiness is best-effort; the print dialog should still open.
    }
}

function injectKatexStylesheetLink(container: HTMLElement): Promise<boolean> {
    const link = container.ownerDocument.createElement('link');
    link.rel = 'stylesheet';
    link.href = getKatexStylesheetHref();
    link.dataset.aimdKatexExportCss = '1';

    return new Promise((resolve) => {
        let settled = false;
        const finish = (loaded: boolean) => {
            if (settled) return;
            settled = true;
            link.removeEventListener('load', loadedStylesheet);
            link.removeEventListener('error', failedStylesheet);
            window.clearTimeout(timer);
            if (!loaded) link.remove();
            resolve(loaded);
        };
        const loadedStylesheet = () => finish(true);
        const failedStylesheet = () => finish(false);
        const timer = window.setTimeout(failedStylesheet, KATEX_STYLESHEET_TIMEOUT_MS);
        link.addEventListener('load', loadedStylesheet, { once: true });
        link.addEventListener('error', failedStylesheet, { once: true });
        container.prepend(link);
    });
}

async function injectKatexStylesheet(container: HTMLElement, html: string): Promise<boolean> {
    try {
        const fontEmbed = await getKatexCssWithEmbeddedFonts(html);
        if (fontEmbed.mode === 'data-url' && fontEmbed.css) {
            const style = container.ownerDocument.createElement('style');
            style.dataset.aimdKatexExportCss = '1';
            style.textContent = fontEmbed.css;
            container.prepend(style);
            if (style.sheet) return true;
            style.remove();
        }
    } catch {
        // Fall back to the local stylesheet URL so export remains best-effort.
    }

    return injectKatexStylesheetLink(container);
}

function showNativePrintMath(container: HTMLElement): void {
    // The print frame inherits the host font policy. Both supported browsers
    // can typeset the existing MathML when the companion HTML loses its fonts.
    for (const math of container.querySelectorAll('.katex > .katex-mathml > math')) {
        const formula = math.parentElement?.parentElement;
        if (!formula) continue;
        formula.style.fontFamily = 'math';
        formula.replaceChildren(math);
    }
}

export async function printPdf(plan: PdfPrintPlan, options: {
    onBeforePrint?: () => void;
    onCleanup?: () => void;
    signal?: AbortSignal;
} = {}): Promise<void> {
    let released = false;
    const release = () => {
        if (released) return;
        released = true;
        options.onCleanup?.();
    };
    const signal = options.signal;
    if (signal?.aborted) {
        release();
        throwIfAborted(signal);
    }
    const html = (plan?.html || '').trim();
    if (!html) { release(); return; }

    const containerId = plan.containerId || DEFAULT_CONTAINER_ID;

    const frameId = `${containerId}-frame`;
    activePrintCleanups.get(frameId)?.();
    document.getElementById(frameId)?.remove();

    // Host beforeprint handlers can create a second document and hide ours.
    // Print only this same-origin frame so host handlers and CSS never participate.
    const frame = document.createElement('iframe');
    frame.id = frameId;
    frame.title = 'PDF export';
    frame.setAttribute('aria-hidden', 'true');
    // Match the printable width before the native print layout exists.
    const width = plan.contentWidthMm;
    const printableWidth = typeof width === 'number' && width >= 100 && width <= 230 ? width : 170;
    frame.style.cssText = `position: fixed; left: -10000px; width: ${printableWidth}mm; height: 1px; border: 0;`;
    document.body.appendChild(frame);
    const printDocument = frame.contentDocument;
    const printWindow = frame.contentWindow;
    if (!printDocument || !printWindow) {
        frame.remove();
        release();
        throw new Error('PDF print document is unavailable.');
    }
    const title = plan.documentTitle?.replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 200);
    printDocument.title = title || document.title;
    printDocument.documentElement.lang = document.documentElement.lang;
    const printContainer = printDocument.createElement('div');
    printContainer.id = containerId;

    printContainer.innerHTML = html;
    printDocument.body.appendChild(printContainer);
    let cleaned = false;
    let cleanupTimer: number | null = null;
    let onAbort: (() => void) | undefined;
    const originalFormulaSizes = new Map<HTMLElement, string>();
    const prepareLayout = () => fitWidePrintFormulas(printContainer, originalFormulaSizes);

    const cleanup = (): void => {
        if (cleaned) return;
        cleaned = true;
        if (onAbort) signal?.removeEventListener('abort', onAbort);
        printWindow.removeEventListener('afterprint', cleanup);
        printWindow.removeEventListener('beforeprint', prepareLayout);
        if (cleanupTimer !== null) {
            window.clearTimeout(cleanupTimer);
            cleanupTimer = null;
        }
        frame.remove();
        if (activePrintCleanups.get(frameId) === cleanup) activePrintCleanups.delete(frameId);
        release();
    };

    activePrintCleanups.set(frameId, cleanup);

    printWindow.addEventListener('afterprint', cleanup);
    printWindow.addEventListener('beforeprint', prepareLayout);
    const cleanupWhenIdle = (): void => {
        // Some browsers return from print() while preview is still open.
        if (frame.isConnected && printWindow.matchMedia?.('print').matches) {
            cleanupTimer = window.setTimeout(cleanupWhenIdle, 30000);
        } else {
            cleanup();
        }
    };

    const prepareAndPrint = async () => {
        throwIfAborted(signal);
        const imagesReady = preparePrintImages(printContainer, plan.imageUnavailableLabel ?? 'Image unavailable', signal);
        const hasMath = hasKatexMarkup(html);
        const styledMath = !hasMath || await injectKatexStylesheet(printContainer, html);
        if (styledMath && hasMath) printContainer.getBoundingClientRect();
        throwIfAborted(signal);
        await Promise.all([waitForDocumentFonts(printDocument), imagesReady]);
        throwIfAborted(signal);
        const unavailableMathFont = hasMath && Array.from(printDocument.fonts ?? []).some(font =>
            /^['"]?KaTeX_/.test(font.family) && (font.status === 'error' || font.status === 'loading'));
        if (!styledMath || unavailableMathFont) showNativePrintMath(printContainer);
        await new Promise<void>((resolve, reject) => {
            window.requestAnimationFrame(() => {
                window.requestAnimationFrame(() => {
                    try {
                        throwIfAborted(signal);
                        if (!frame.isConnected) throw new Error('PDF print document was replaced.');
                        prepareLayout();
                        options.onBeforePrint?.();
                        throwIfAborted(signal);
                        // An open native preview owns its frame until afterprint.
                        if (onAbort) signal?.removeEventListener('abort', onAbort);
                        printWindow.print();
                        if (!cleaned) cleanupTimer = window.setTimeout(cleanupWhenIdle, 30000);
                        resolve();
                    } catch (error) {
                        reject(error);
                    }
                });
            });
        });
    };
    try {
        if (signal) {
            const cancelled = new Promise<never>((_, reject) => {
                onAbort = () => {
                    cleanup();
                    reject(new RenderAbortError());
                };
                signal.addEventListener('abort', onAbort, { once: true });
            });
            await Promise.race([cancelled, prepareAndPrint()]);
        } else {
            await prepareAndPrint();
        }
    } catch (error) {
        cleanup();
        throw error;
    } finally {
        if (onAbort) signal?.removeEventListener('abort', onAbort);
    }
}
