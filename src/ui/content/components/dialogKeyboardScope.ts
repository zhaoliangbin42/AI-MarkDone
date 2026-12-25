export type DialogKeyboardScopeHandle = { detach(): void };

import { eventWithinTransientRoot, TRANSIENT_ROOT_ATTR } from './transientUi';
import { isCompositionKey } from './inputEventBoundary';
import { getDeepActiveElement } from './surfaceFocusLifecycle';

const TAB_STOPS = 'button, [href], input, select, textarea, summary, [contenteditable]:not([contenteditable="false"]), [tabindex]:not([tabindex="-1"])';

// Only the endpoints matter. Avoid measuring every row in a large workspace.
function findTabStop(nodes: NodeListOf<HTMLElement>, reverse: boolean): HTMLElement | null {
    for (let i = 0; i < nodes.length; i++) {
        const el = nodes[reverse ? nodes.length - i - 1 : i]!;
        if (el.matches(':disabled, [aria-disabled="true"], [tabindex="-1"], input[type="hidden"]')) continue;
        if (el.closest('[hidden], [inert], [aria-hidden="true"]')) continue;
        if (el.closest('details:not([open])') && !el.closest('summary')) continue;
        if (el.checkVisibility?.() !== false) return el;
    }
    return null;
}

export function wrapDialogTab(event: KeyboardEvent, container: HTMLElement): void {
    const nodes = container.querySelectorAll<HTMLElement>(TAB_STOPS);
    const active = getDeepActiveElement(container.ownerDocument);
    const edge = findTabStop(nodes, !event.shiftKey);
    if (edge && active !== edge && active !== container) return;
    event.preventDefault();
    if (edge) findTabStop(nodes, event.shiftKey)?.focus();
}

type InternalScope = {
    root: HTMLElement;
};

const scopeStack: InternalScope[] = [];
export const DIALOG_KEYBOARD_SCOPE_ATTRIBUTE = 'data-aimd-keyboard-scope';

export function getTopDialogKeyboardScopeRoot(): HTMLElement | null {
    return [...scopeStack].reverse().find(scope => scope.root.isConnected)?.root ?? null;
}

function isTopMost(scope: InternalScope): boolean {
    return scopeStack.length > 0 && scopeStack[scopeStack.length - 1] === scope;
}

function elementInRoot(root: HTMLElement, el: HTMLElement | null): boolean {
    if (!el) return false;
    if (el === root) return true;
    return root.contains(el);
}

function elementInTransientRoot(el: HTMLElement | null): boolean {
    return Boolean(el?.closest?.(`[${TRANSIENT_ROOT_ATTR}]`));
}

export function attachDialogKeyboardScope(opts: {
    root: HTMLElement;
    keydownTarget?: EventTarget;
    onEscape: () => void;
    stopPropagationAll?: boolean;
    ignoreEscapeWhileComposing?: boolean;
    maintainFocus?: boolean;
    capture?: boolean;
    trapTabWithin?: HTMLElement;
    focusFallback?: () => HTMLElement | null;
}): DialogKeyboardScopeHandle {
    const stopPropagationAll = opts.stopPropagationAll ?? true;
    const ignoreEscapeWhileComposing = opts.ignoreEscapeWhileComposing ?? true;
    const maintainFocus = opts.maintainFocus ?? true;
    const capture = opts.capture ?? false;
    const keydownTarget = opts.keydownTarget ?? opts.root;

    const focusFallback = () => {
        const explicit = opts.focusFallback?.() ?? null;
        const el = (explicit && explicit.isConnected ? explicit : null)
            ?? findTabStop(opts.root.querySelectorAll<HTMLElement>(TAB_STOPS), false) ?? opts.root;
        if (!el.isConnected) return false;
        // Ensure the root is focusable as a last resort.
        if (el === opts.root && !opts.root.hasAttribute('tabindex')) opts.root.tabIndex = -1;
        el.focus({ preventScroll: true } as any);
        return true;
    };

    const hasFocus = () => {
        // The scope may be the shadow host or a dialog inside that shadow.
        const active = document.activeElement as HTMLElement | null;
        return elementInRoot(opts.root, active) || elementInTransientRoot(active)
            || elementInRoot(opts.root, getDeepActiveElement());
    };

    const ensureFocusInside = () => {
        if (!maintainFocus) return;
        if (!isTopMost(internalScope)) return;
        if (!opts.root.isConnected) return;
        if (!hasFocus()) focusFallback();
    };

    const internalScope: InternalScope = { root: opts.root };
    scopeStack.push(internalScope);
    // Classic content and lazy UI are separate module graphs; DOM ownership also
    // fences page shortcuts while a lazy Reader or modal owns the keyboard.
    const scopeToken = crypto.randomUUID();
    const markers = (opts.root.getAttribute(DIALOG_KEYBOARD_SCOPE_ATTRIBUTE) ?? '').split(' ').filter(Boolean);
    opts.root.setAttribute(DIALOG_KEYBOARD_SCOPE_ATTRIBUTE, [...markers, scopeToken].join(' '));

    const onKeyDown = (e: KeyboardEvent) => {
        if (!isTopMost(internalScope)) return;
        if (stopPropagationAll) e.stopPropagation();
        if (e.defaultPrevented) return;

        if (e.key === 'Escape') {
            if (ignoreEscapeWhileComposing && isCompositionKey(e)) return;
            e.preventDefault();
            e.stopPropagation();
            opts.onEscape();
            // If `onEscape` handled a sub-state (e.g., closed an inner modal/editor) without closing the root,
            // the previously focused element may have been removed; restore focus back into the dialog.
            requestAnimationFrame(() => ensureFocusInside());
            return;
        }

        if (e.key === 'Tab' && opts.trapTabWithin && !isCompositionKey(e)) wrapDialogTab(e, opts.trapTabWithin);
    };

    const onPointerDownCapture = (e: PointerEvent) => {
        if (!maintainFocus) return;
        if (!opts.root.isConnected) return;
        if (eventWithinTransientRoot(e)) return;
        if (hasFocus()) return;

        // For composed events coming out of shadow DOM, `e.target` may be retargeted to the shadow host.
        // Use `composedPath()` to find the real clicked element.
        const path = (e as any).composedPath?.() as unknown[] | undefined;
        const firstInRoot =
            (path?.find((n) => n instanceof HTMLElement && elementInRoot(opts.root, n as HTMLElement)) as HTMLElement | undefined) ??
            (e.target as HTMLElement | null);

        const focusable = firstInRoot?.closest?.('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') as
            | HTMLElement
            | null;
        if (focusable && elementInRoot(opts.root, focusable)) {
            focusable.focus({ preventScroll: true } as any);
            return;
        }
        focusFallback();
    };

    const onDocumentFocusInCapture = (e: FocusEvent) => {
        if (!maintainFocus) return;
        if (!opts.root.isConnected) return;
        if (!isTopMost(internalScope)) return;
        if (eventWithinTransientRoot(e)) return;
        if (e.composedPath().includes(opts.root)) return;
        // Focus moved outside (e.g., an input was removed, or the user clicked the page).
        focusFallback();
    };

    // Removing the active control can leave focus on the document without a focusin event.
    const mutationObserver = maintainFocus ? new MutationObserver(ensureFocusInside) : null;

    keydownTarget.addEventListener('keydown', onKeyDown as EventListener, { capture });
    opts.root.addEventListener('pointerdown', onPointerDownCapture, { capture: true });
    if (maintainFocus) {
        document.addEventListener('focusin', onDocumentFocusInCapture, { capture: true });
        mutationObserver?.observe(opts.root, { subtree: true, childList: true });
    }

    // Initial focus: ensure ESC works even if the user clicks a non-focusable area first.
    if (maintainFocus) queueMicrotask(() => ensureFocusInside());
    return {
        detach() {
            keydownTarget.removeEventListener('keydown', onKeyDown as EventListener, { capture } as any);
            opts.root.removeEventListener('pointerdown', onPointerDownCapture, { capture: true } as any);
            if (maintainFocus) {
                document.removeEventListener('focusin', onDocumentFocusInCapture, { capture: true } as any);
                mutationObserver?.disconnect();
            }
            const idx = scopeStack.indexOf(internalScope);
            if (idx >= 0) scopeStack.splice(idx, 1);
            const remaining = (opts.root.getAttribute(DIALOG_KEYBOARD_SCOPE_ATTRIBUTE) ?? '').split(' ').filter(token => token && token !== scopeToken);
            if (remaining.length) opts.root.setAttribute(DIALOG_KEYBOARD_SCOPE_ATTRIBUTE, remaining.join(' '));
            else opts.root.removeAttribute(DIALOG_KEYBOARD_SCOPE_ATTRIBUTE);
        },
    };
}
