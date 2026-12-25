import { alertTriangleIcon, xCircleIcon, infoIcon } from '../../../assets/icons';
import { xIcon } from '../../../assets/workspaceIcons';
import { ensureStyle } from '../../../style/shadow';
import { t } from './i18n';
import { wrapDialogTab } from './dialogKeyboardScope';
import { isCompositionKey } from './inputEventBoundary';
import { getDeepActiveElement } from './surfaceFocusLifecycle';
import { beginSurfaceMotionClose, setSurfaceMotionOpening } from './motionLifecycle';
import { getModalHostCss } from './styles/modalHostCss';
import {
    installTransientOutsideDismissBoundary,
    markTransientRoot,
    type TransientOutsideDismissBoundaryHandle,
} from './transientUi';

type ModalKind = 'info' | 'warning' | 'error';

type ModalBase = {
    canDismiss?: () => boolean;
    kind: ModalKind;
    title: string;
    message: string;
};

type ConfirmOptions = ModalBase & {
    danger?: boolean;
    confirmText: string;
    cancelText: string;
};

type PromptOptions = ModalBase & {
    placeholder?: string;
    inputRole?: string;
    defaultValue?: string;
    confirmText: string;
    cancelText: string;
    validate?: (value: string) => { ok: boolean; message?: string };
    onSubmit?: (value: string) => Promise<string | null>;
};

type CustomOptions = {
    canDismiss?: () => boolean;
    kind: ModalKind;
    title: string;
    body: HTMLElement;
    dialogClassName?: string;
    footer?: (footer: HTMLElement, close: () => void) => void;
    onDismiss?: () => void;
    onClosed?: () => void;
};

export class ModalHost {
    private root: ShadowRoot | HTMLElement;
    private container: HTMLElement;
    private readonly openers = new WeakMap<Element, HTMLElement | null>();

    constructor(root: ShadowRoot | HTMLElement, styles: 'standalone' | 'in-panel' = 'standalone') {
        this.root = root;
        this.container = document.createElement('div');
        this.container.className = 'mock-modal-host';
        if (styles === 'standalone') this.ensureStyles();
        this.root.appendChild(this.container);
        this.installLocalEventBoundary();
    }

    isOpen(): boolean {
        return this.container.childElementCount > 0;
    }

    closeTop(): void {
        const last = this.container.lastElementChild as HTMLElement | null;
        if (!last) return;
        const cancel = last.querySelector<HTMLButtonElement>('[data-action="modal-cancel"]');
        cancel?.click();
    }

    async alert(opts: ModalBase & { confirmText: string }): Promise<void> {
        await this.show({
            kind: opts.kind,
            title: opts.title,
            message: opts.message,
            footer: (footer, close) => {
                const okBtn = document.createElement('button');
                okBtn.type = 'button';
                okBtn.className = 'mock-modal__button mock-modal__button--primary';
                okBtn.textContent = opts.confirmText;
                okBtn.dataset.action = 'modal-cancel';
                okBtn.addEventListener('click', () => close());
                footer.appendChild(okBtn);
                return okBtn;
            },
        });
    }

    async confirm(opts: ConfirmOptions): Promise<boolean> {
        return new Promise((resolve) => {
            void this.show({
                kind: opts.kind,
                title: opts.title,
                message: opts.message,
                footer: (footer, close) => {
                    const cancelBtn = document.createElement('button');
                    cancelBtn.type = 'button';
                    cancelBtn.className = 'mock-modal__button mock-modal__button--secondary';
                    cancelBtn.textContent = opts.cancelText;
                    cancelBtn.dataset.action = 'modal-cancel';
                    cancelBtn.addEventListener('click', () => {
                        close();
                        resolve(false);
                    });

                    const confirmBtn = document.createElement('button');
                    confirmBtn.type = 'button';
                    confirmBtn.className = `mock-modal__button ${opts.danger ? 'mock-modal__button--danger' : 'mock-modal__button--primary'}`;
                    confirmBtn.textContent = opts.confirmText;
                    confirmBtn.dataset.action = 'modal-confirm';
                    confirmBtn.addEventListener('click', () => {
                        close();
                        resolve(true);
                    });

                    footer.append(cancelBtn, confirmBtn);
                    return opts.danger ? cancelBtn : confirmBtn;
                },
                onDismiss: () => resolve(false),
            });
        });
    }

    async prompt(opts: PromptOptions): Promise<string | null> {
        return new Promise((resolve) => {
            void this.show({
                canDismiss: opts.canDismiss,
                kind: opts.kind,
                title: opts.title,
                message: opts.message,
                body: (body) => {
                    const input = document.createElement('input');
                    input.type = 'text';
                    input.className = 'mock-modal__input aimd-field-control aimd-field-control--standalone';
                    if (opts.inputRole) input.dataset.role = opts.inputRole;
                    input.placeholder = opts.placeholder ?? '';
                    input.value = opts.defaultValue ?? '';

                    const error = document.createElement('div');
                    error.className = 'mock-modal__error';
                    error.setAttribute('role', 'alert');
                    const setError = (message: string) => {
                        error.textContent = message;
                        if (message) input.setAttribute('aria-invalid', 'true');
                        else input.removeAttribute('aria-invalid');
                    };
                    input.addEventListener('input', () => setError(''));

                    body.append(input, error);

                    return { input, error, setError };
                },
                footer: (footer, close, ctx) => {
                    const cancelBtn = document.createElement('button');
                    cancelBtn.type = 'button';
                    cancelBtn.className = 'mock-modal__button mock-modal__button--secondary';
                    cancelBtn.textContent = opts.cancelText;
                    cancelBtn.dataset.action = 'modal-cancel';
                    cancelBtn.addEventListener('click', () => {
                        if (opts.canDismiss?.() === false) return;
                        close();
                        resolve(null);
                    });

                    const confirmBtn = document.createElement('button');
                    confirmBtn.type = 'button';
                    confirmBtn.className = 'mock-modal__button mock-modal__button--primary';
                    confirmBtn.textContent = opts.confirmText;
                    confirmBtn.dataset.action = 'modal-confirm';

                    const runValidate = (): boolean => {
                        if (!opts.validate || !ctx) return true;
                        const res = opts.validate(ctx.input.value);
                        ctx.setError(res.ok ? '' : (res.message ?? ''));
                        if (!res.ok) ctx.input.focus({ preventScroll: true });
                        return res.ok;
                    };

                    confirmBtn.addEventListener('click', async () => {
                        const dialog = confirmBtn.closest<HTMLElement>('.mock-modal');
                        if (!ctx || !dialog || dialog.dataset.motionState === 'closing' || confirmBtn.disabled || !runValidate()) return;
                        const value = ctx.input.value;
                        // Keep keyboard ownership while both editable controls are disabled.
                        dialog.setAttribute('aria-busy', 'true');
                        dialog.focus({ preventScroll: true });
                        confirmBtn.disabled = true;
                        ctx.input.disabled = true;
                        try {
                            const message = await opts.onSubmit?.(value);
                            if (message) { ctx.setError(message); return; }
                            close();
                            resolve(value);
                        } catch (error) {
                            ctx.setError(error instanceof Error ? error.message : t('operationFailed'));
                        } finally {
                            dialog.removeAttribute('aria-busy');
                            confirmBtn.disabled = false;
                            ctx.input.disabled = false;
                            if (ctx.error.textContent && this.container.lastElementChild?.contains(ctx.input)
                                && !ctx.input.closest('[data-motion-state="closing"]')) {
                                ctx.input.focus({ preventScroll: true });
                            }
                        }
                    });

                    footer.append(cancelBtn, confirmBtn);
                    if (ctx) {
                        ctx.input.addEventListener('keydown', (e) => {
                            if (e.key !== 'Enter' || e.defaultPrevented || isCompositionKey(e)) return;
                            e.preventDefault();
                            confirmBtn.click();
                        });
                        return ctx.input;
                    }
                },
                onDismiss: () => resolve(null),
            });
        });
    }

    async showCustom(opts: CustomOptions): Promise<void> {
        await this.show({
            canDismiss: opts.canDismiss,
            kind: opts.kind,
            title: opts.title,
            message: '',
            body: (content) => {
                content.appendChild(opts.body);
            },
            footer: (footer, close) => {
                opts.footer?.(footer, close);
                if (!opts.footer) {
                    const okBtn = document.createElement('button');
                    okBtn.type = 'button';
                    okBtn.className = 'mock-modal__button mock-modal__button--primary';
                    okBtn.textContent = t('btnOk');
                    okBtn.dataset.action = 'modal-cancel';
                    okBtn.addEventListener('click', () => close());
                    footer.appendChild(okBtn);
                    return okBtn;
                }
            },
            onDismiss: opts.onDismiss,
            onClosed: opts.onClosed,
            dialogClassName: opts.dialogClassName,
        });
    }

    private async show(params: {
        kind: ModalKind;
        title: string;
        message?: string;
        body?: (body: HTMLElement) => PromptContext | void;
        footer: (footer: HTMLElement, close: () => void, ctx?: PromptContext) => HTMLElement | void;
        canDismiss?: () => boolean;
        onDismiss?: () => void;
        onClosed?: () => void;
        dialogClassName?: string;
    }): Promise<void> {
        const overlay = document.createElement('div');
        overlay.className = 'mock-modal-overlay';
        overlay.dataset.kind = params.kind;
        // Replacing a closing dialog must retain its opener even if its
        // animation ends after the replacement has taken focus.
        const previous = this.container.lastElementChild as HTMLElement | null;
        const opener = previous?.dataset.motionState === 'closing'
            ? this.openers.get(previous) ?? null : getDeepActiveElement(this.container.ownerDocument);
        this.openers.set(overlay, opener);

        const dialog = markTransientRoot(document.createElement('div'));
        dialog.className = ['mock-modal', 'flat-workflow', params.dialogClassName].filter(Boolean).join(' ');
        dialog.dataset.kind = params.kind;
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.tabIndex = -1;

        const header = document.createElement('div');
        header.className = 'mock-modal__head';
        const titleWrap = document.createElement('div');
        titleWrap.className = 'mock-modal__title-wrap';

        const kindIcon = document.createElement('span');
        kindIcon.className = 'mock-modal__kind-icon';
        kindIcon.innerHTML = getKindIcon(params.kind);

        const titleCopy = document.createElement('div');
        titleCopy.className = 'mock-modal__title-copy';
        const title = document.createElement('strong');
        title.id = 'aimd-modal-title-' + crypto.randomUUID();
        dialog.setAttribute('aria-labelledby', title.id);
        title.textContent = params.title;
        titleCopy.appendChild(title);

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'mock-modal__close';
        closeBtn.innerHTML = xIcon;
        closeBtn.dataset.action = 'modal-cancel';
        closeBtn.setAttribute('aria-label', t('btnClose'));

        titleWrap.append(kindIcon, titleCopy);
        header.append(titleWrap, closeBtn);

        const content = document.createElement('div');
        content.className = 'mock-modal__content flat-workflow__body';
        if (params.message) {
            const msg = document.createElement('p');
            msg.id = title.id + '-message';
            dialog.setAttribute('aria-describedby', msg.id);
            msg.className = 'mock-modal__message';
            msg.textContent = params.message;
            content.appendChild(msg);
        }

        const ctx = params.body?.(content) || undefined;
        if (ctx) {
            ctx.input.setAttribute('aria-labelledby', title.id);
            ctx.error.id = title.id + '-error';
            ctx.input.setAttribute('aria-describedby', ctx.error.id);
        }

        const footer = document.createElement('div');
        footer.className = 'mock-modal__footer';
        let outsideDismissBoundary: TransientOutsideDismissBoundaryHandle | null = null;

        const restoreFocus = () => {
            const top = this.container.lastElementChild;
            if (opener?.isConnected && (!top || top.contains(opener))) {
                opener.focus({ preventScroll: true });
                return;
            }

            top?.querySelector<HTMLButtonElement>('.mock-modal__close')?.focus({ preventScroll: true });
        };

        const dismiss = () => {
            if (params.canDismiss?.() === false || overlay.dataset.motionState === 'closing') return;
            params.onDismiss?.();
            close();
        };

        const close = () => {
            if (!overlay.isConnected || overlay.dataset.motionState === 'closing') return;
            beginSurfaceMotionClose({
                shell: dialog,
                backdrop: overlay,
                onClosed: () => {
                    const wasTop = overlay.isConnected && this.container.lastElementChild === overlay;
                    outsideDismissBoundary?.detach();
                    overlay.remove();
                    if (wasTop) restoreFocus();
                    params.onClosed?.();
                },
                fallbackMs: 600,
            });
        };

        outsideDismissBoundary = installTransientOutsideDismissBoundary({
            eventTarget: overlay,
            roots: [dialog],
            onDismiss: dismiss,
        });

        closeBtn.addEventListener('click', () => {
            dismiss();
        });

        dialog.addEventListener('keydown', (event) => {
            if (event.defaultPrevented || isCompositionKey(event) || this.container.lastElementChild !== overlay) return;
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                dismiss();
                return;
            }

            if (event.key === 'Tab') wrapDialogTab(event, dialog);
        });

        const initialFocus = params.footer(footer, close, ctx) || closeBtn;

        dialog.append(header, content, footer);
        overlay.appendChild(dialog);
        this.container.appendChild(overlay);
        setSurfaceMotionOpening([overlay, dialog]);

        if (dialog.isConnected && this.container.lastElementChild === overlay) initialFocus.focus({ preventScroll: true });
    }

    private ensureStyles(): void {
        const cssText = getModalHostCss();
        const owner = this.root.getRootNode();
        if (owner instanceof ShadowRoot) {
            ensureStyle(owner, cssText, { id: 'aimd-modal-host-structure' });
            return;
        }

        const existing = this.root.querySelector<HTMLStyleElement>('style[data-aimd-style-id="aimd-modal-host-structure"]');
        if (existing) {
            existing.textContent = cssText;
            return;
        }

        const style = document.createElement('style');
        style.setAttribute('data-aimd-style-id', 'aimd-modal-host-structure');
        style.textContent = cssText;
        this.root.appendChild(style);
    }

    private installLocalEventBoundary(): void {
        const stop = (event: Event) => event.stopPropagation();
        this.container.addEventListener('click', stop);
        this.container.addEventListener('input', stop);
        this.container.addEventListener('focusin', stop);
        this.container.addEventListener('keydown', stop);
    }
}

type PromptContext = { input: HTMLInputElement; error: HTMLElement; setError: (message: string) => void };

function getKindIcon(kind: ModalKind): string {
    if (kind === 'warning') return alertTriangleIcon;
    if (kind === 'error') return xCircleIcon;
    return infoIcon;
}
