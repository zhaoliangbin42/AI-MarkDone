import { getSurfaceOpenDuration } from './motionLifecycle';
import { TRANSIENT_ROOT_ATTR } from './transientUi';

export function getDeepActiveElement(doc: Document = document): HTMLElement | null {
    let active = doc.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    return active instanceof HTMLElement ? active : null;
}

function findFocusable(root: ParentNode | null | undefined): HTMLElement | null {
    if (!root) return null;
    const selector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return root.querySelector<HTMLElement>(selector);
}

function findPreferredFocusable(root: ParentNode | null | undefined, selectors: string[]): HTMLElement | null {
    if (!root) return null;
    for (const selector of selectors) {
        const candidate = root.querySelector<HTMLElement>(selector);
        if (candidate && !candidate.hasAttribute('disabled') && candidate.getAttribute('aria-hidden') !== 'true') {
            return candidate;
        }
    }
    return null;
}

export class SurfaceFocusLifecycle {
    private opener: HTMLElement | null = null;
    private focusTimer: number | null = null;

    capture(opener?: HTMLElement | null): void {
        this.opener = opener?.isConnected ? opener : getDeepActiveElement();
    }

    scheduleInitialFocus(params: {
        surface: HTMLElement | null | undefined;
        selectors?: string[];
        delayMs?: number;
    }): void {
        this.cancelPendingFocus();
        const surface = params.surface ?? null;
        if (!surface) return;

        const delayMs = params.delayMs ?? getSurfaceOpenDuration(surface);
        this.focusTimer = window.setTimeout(() => {
            this.focusTimer = null;
            if (!surface.isConnected) return;
            const active = getDeepActiveElement(surface.ownerDocument);
            // A user can already be working in this surface or in a newer popup.
            if (active && active !== surface && (surface.contains(active)
                || active.closest(`[${TRANSIENT_ROOT_ATTR}]`))) return;
            const target = findPreferredFocusable(surface, params.selectors ?? []) ?? findFocusable(surface);
            target?.focus?.({ preventScroll: true } as FocusOptions);
        }, delayMs);
    }

    restore(fallbackRoot?: ParentNode | null): void {
        this.cancelPendingFocus();

        const opener = this.opener;
        this.opener = null;
        if (opener?.isConnected) {
            opener.focus?.({ preventScroll: true } as FocusOptions);
            return;
        }

        // Restrict fallback targets to an explicitly supplied extension surface.
        const fallback = fallbackRoot instanceof Document ? null : findFocusable(fallbackRoot);
        fallback?.focus?.({ preventScroll: true } as FocusOptions);
    }

    clear(): void {
        this.cancelPendingFocus();
        this.opener = null;
    }

    cancelPendingFocus(): void {
        if (this.focusTimer !== null) {
            window.clearTimeout(this.focusTimer);
            this.focusTimer = null;
        }
    }
}
