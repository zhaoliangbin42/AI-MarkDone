import { DEFAULT_CHATGPT_PAGE_WIDTH_SCALE } from '../../../core/settings/types';
import { normalizeChatGPTPageWidthScale } from '../../../core/settings/migrations';

const CHATGPT_PAGE_WIDTH_STYLE_ID = 'aimd-chatgpt-page-width-style';
const CHATGPT_PAGE_WIDTH_DATASET = 'aimdChatgptPageWidth';
const CHATGPT_PAGE_WIDTH_SELECTOR =
    ':is([class*="max-w-(--thread-body-max-width)"], [class*="max-w-(--thread-content-max-width)"], .text-token-text-primary > div > div)';

function readWidth(element: Element): number | null {
    const value = window.getComputedStyle(element).maxWidth;
    const width = Number.parseFloat(value);
    return value.endsWith('px') && Number.isFinite(width) && width > 0 ? width : null;
}

function findWidth(root: Document | Element): number | null {
    if (root instanceof Element && root.matches(CHATGPT_PAGE_WIDTH_SELECTOR)) {
        const width = readWidth(root);
        if (width !== null) return width;
    }
    if (!root.firstElementChild) return null;
    for (const element of root.querySelectorAll(CHATGPT_PAGE_WIDTH_SELECTOR)) {
        const width = readWidth(element);
        if (width !== null) return width;
    }
    return null;
}

export class ChatGPTPageWidthController {
    private scale = DEFAULT_CHATGPT_PAGE_WIDTH_SCALE;
    private styleEl: HTMLStyleElement | null = null;
    private observer: MutationObserver | null = null;

    init(): void {
        this.apply();
    }

    dispose(): void {
        this.clearStyle();
        this.styleEl?.remove();
        this.styleEl = null;
        this.scale = DEFAULT_CHATGPT_PAGE_WIDTH_SCALE;
    }

    setScale(value: number): void {
        const next = normalizeChatGPTPageWidthScale(value);
        if (next === this.scale && this.styleEl?.isConnected && (this.observer || this.styleEl.textContent)) return;
        this.scale = next;
        this.apply();
    }

    private apply(): void {
        // A previous scale must not influence the measurement of the native layout.
        this.clearStyle();
        if (this.scale === DEFAULT_CHATGPT_PAGE_WIDTH_SCALE) return;
        this.ensureStyleEl();
        const width = findWidth(document);
        if (width !== null) this.applyWidth(width);
        else this.watchForElements();
    }

    private applyWidth(base: number): void {
        this.observer?.disconnect();
        this.observer = null;
        this.ensureStyleEl();
        document.documentElement.dataset[CHATGPT_PAGE_WIDTH_DATASET] = '1';
        const scaledWidth = Math.max(1, Math.round(base * this.scale / 100));
        this.styleEl!.textContent = `${CHATGPT_PAGE_WIDTH_SELECTOR} { max-width: ${scaledWidth}px; }`;
    }

    private ensureStyleEl(): void {
        if (this.styleEl?.isConnected) return;
        const existing = document.getElementById(CHATGPT_PAGE_WIDTH_STYLE_ID);
        if (existing instanceof HTMLStyleElement) {
            existing.textContent = '';
            this.styleEl = existing;
            return;
        }
        const style = document.createElement('style');
        style.id = CHATGPT_PAGE_WIDTH_STYLE_ID;
        document.head.appendChild(style);
        this.styleEl = style;
    }

    private clearStyle(): void {
        this.observer?.disconnect();
        this.observer = null;
        if (this.styleEl) {
            this.styleEl.textContent = '';
        }
        delete document.documentElement.dataset[CHATGPT_PAGE_WIDTH_DATASET];
    }

    private watchForElements(): void {
        if (this.observer || !document.body) return;
        // ChatGPT may populate an existing shell or insert a whole subtree. Neither needs a page rescan.
        this.observer = new MutationObserver(records => {
            for (const record of records) {
                const target = record.target;
                const limiter = target instanceof Element && target.isConnected ? target.closest(CHATGPT_PAGE_WIDTH_SELECTOR) : null;
                if (limiter) {
                    const width = readWidth(limiter);
                    if (width !== null) return this.applyWidth(width);
                }
                for (const node of record.addedNodes) {
                    if (!(node instanceof Element) || !node.isConnected) continue;
                    const width = findWidth(node);
                    if (width !== null) return this.applyWidth(width);
                }
            }
        });
        this.observer.observe(document.body, { childList: true, subtree: true });
    }
}
