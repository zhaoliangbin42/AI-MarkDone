import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

vi.mock('@/drivers/shared/clients/bookmarksClient', () => {
    return {
        bookmarksClient: {
            foldersList: vi.fn(async () => ({
                ok: true,
                data: {
                    folderPaths: ['Import', 'Work', 'Work/Research'],
                    folders: [
                        { path: 'Import', name: 'Import', depth: 1 },
                        { path: 'Work', name: 'Work', depth: 1 },
                        { path: 'Work/Research', name: 'Research', depth: 2 },
                    ],
                },
            })),
            uiStateGetLastSelectedFolderPath: vi.fn(async () => ({ ok: true, data: { value: 'Work' } })),
            uiStateSetLastSelectedFolderPath: vi.fn(async () => ({ ok: true, data: { value: 'Work' } })),
            foldersCreate: vi.fn(async () => ({ ok: true, data: {} })),
        },
    };
});

import { BookmarkSaveDialog } from '@/ui/content/bookmarks/save/BookmarkSaveDialog';
import { bookmarksClient } from '@/drivers/shared/clients/bookmarksClient';
import { setLocale } from '@/ui/content/components/i18n';

function readLocaleJson(locale: 'en' | 'zh_CN'): any {
    const filePath = path.resolve(process.cwd(), `public/_locales/${locale}/messages.json`);
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

async function flushUi(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
}

describe('BookmarkSaveDialog', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        document.documentElement.innerHTML = '';
        vi.stubGlobal(
            'fetch',
            vi.fn(async (url: any) => {
                const target = String(url);
                if (target.includes('_locales/zh_CN/messages.json')) {
                    return { ok: true, json: async () => readLocaleJson('zh_CN') } as any;
                }
                if (target.includes('_locales/en/messages.json')) {
                    return { ok: true, json: async () => readLocaleJson('en') } as any;
                }
                return { ok: false, json: async () => ({}) } as any;
            }),
        );
    });

    afterEach(async () => {
        document.body.innerHTML = '';
        await setLocale('en');
        vi.unstubAllGlobals();
    });

    it('resolves with title + folderPath on save', async () => {
        await setLocale('en');
        const dialog = new BookmarkSaveDialog();
        const promise = dialog.open({ theme: 'light', userPrompt: 'Hello world', currentFolderPath: 'Import' });

        // Wait for mount + initial render.
        await new Promise((r) => setTimeout(r, 0));

        const host = document.getElementById('aimd-bookmark-save-dialog-host');
        expect(host).toBeTruthy();
        const shadow = host!.shadowRoot!;
        const source = fs.readFileSync(path.join(process.cwd(), 'src/ui/content/bookmarks/save/BookmarkSaveDialog.ts'), 'utf8');

        expect(shadow.querySelector('[data-role="overlay-backdrop-root"] .panel-stage__overlay')).toBeTruthy();
        const styles = [...shadow.querySelectorAll('style')].map(style => style.textContent).join('\n');
        expect(styles.match(/\.aimd-material-card \{/g)).toHaveLength(1);
        expect(styles.match(/\.flat-workflow \{/g)).toHaveLength(1);
        expect(styles.match(/\.mock-modal-host \{/g)).toHaveLength(1);
        expect(styles.match(/\.aimd-field-control::placeholder/g)).toHaveLength(1);
        expect(shadow.querySelector('[data-role="overlay-surface-root"] .panel-window.panel-window--dialog.panel-window--bookmark-save')).toBeTruthy();
        expect(shadow.querySelector('.panel-window--bookmark-save .panel-header__meta--reader h2')?.textContent).toBe('Save bookmark');
        expect(shadow.querySelector('.panel-window--bookmark-save .panel-footer')?.className).toContain('panel-footer--bookmark-save');
        expect(source).toContain('OverlaySession');
        expect(source).not.toContain('BookmarksOverlaySession');
        expect(source).not.toContain('overlayCssText');

        const title = shadow.querySelector<HTMLInputElement>('[data-role="bookmark-save-title"]')!;
        title.value = 'My title';
        expect(title.labels?.[0]?.className).toBe('field-label');
        expect(styles).toMatch(/\.field-label\s*\{[^}]*font-size: var\(--aimd-text-sm\)/);
        title.dispatchEvent(new Event('input', { bubbles: true }));

        // Select a folder row (Research).
        const row = Array.from(shadow.querySelectorAll<HTMLElement>('.picker-row')).find((r) => r.dataset.path === 'Work/Research');
        const pickerMain = row?.querySelector<HTMLElement>('.picker-main');
        expect(row).toBeTruthy();
        expect(pickerMain).toBeTruthy();
        pickerMain!.click();

        const save = shadow.querySelector<HTMLButtonElement>('[data-action="bookmark-save-submit"]')!;
        expect(save.disabled).toBe(false);
        save.click();

        const res = await promise;
        expect(res.ok).toBe(true);
        if (res.ok) {
            expect(res.folderPath).toBe('Work/Research');
            expect(res.title).toBe('My title');
        }
    });

    it('hides the title input when opened in folder-select mode', async () => {
        await setLocale('en');
        const dialog = new BookmarkSaveDialog();
        const promise = dialog.open({
            theme: 'light',
            userPrompt: 'Ignored title',
            currentFolderPath: 'Import',
            mode: 'folder-select',
        });

        await new Promise((r) => setTimeout(r, 0));

        const host = document.getElementById('aimd-bookmark-save-dialog-host');
        expect(host).toBeTruthy();
        const shadow = host!.shadowRoot!;

        expect(shadow.querySelector('[data-role="bookmark-save-title"]')).toBeNull();
        expect(shadow.textContent).not.toContain('Title');

        const row = Array.from(shadow.querySelectorAll<HTMLElement>('.picker-row')).find((r) => r.dataset.path === 'Work');
        row?.querySelector<HTMLElement>('.picker-main')?.click();

        const save = shadow.querySelector<HTMLButtonElement>('[data-action="bookmark-save-submit"]')!;
        expect(save.disabled).toBe(false);
        save.click();

        const res = await promise;
        expect(res.ok).toBe(true);
        if (res.ok) {
            expect(res.folderPath).toBe('Work');
        }
    });

    it('rejects the current folder, a source subtree and excessive depth through the picker', async () => {
        await setLocale('en');
        const { bookmarksClient } = await import('@/drivers/shared/clients/bookmarksClient');
        const paths = ['Work', 'Work/Research', 'Work/Research/Deep', 'Other', 'Other/Research', 'Other/A', 'Other/A/B'];
        vi.mocked(bookmarksClient.foldersList).mockResolvedValueOnce({ ok: true, data: {
            folderPaths: paths, folders: paths.map(path => ({ path, name: path.split('/').pop()!, depth: path.split('/').length })),
        } } as any);
        const dialog = new BookmarkSaveDialog();
        const result = dialog.open({ theme: 'light', userPrompt: '', mode: 'folder-select', currentFolderPath: 'Work',
            selectionOptions: { excludeCurrent: true, moveSourcePath: 'Work/Research', allowRoot: true } });
        await new Promise(resolve => setTimeout(resolve, 0));
        const root = document.getElementById('aimd-bookmark-save-dialog-host')!.shadowRoot!;
        const disabled = (path: string) => root.querySelector<HTMLButtonElement>(`.picker-main[data-path="${path}"]`)!.disabled;
        expect(disabled('Work')).toBe(true);
        expect(root.querySelector('.library-folder-picker__summary')).toBeNull();
        expect(root.querySelector('.picker-main[data-path="Work"]')?.getAttribute('aria-current')).toBe('location');
        expect(root.querySelector('[data-action="bookmark-save-submit"]')?.textContent?.trim()).toBe('Move');
        expect(disabled('Work/Research')).toBe(true);
        root.querySelector<HTMLButtonElement>('[data-action="bookmark-save-toggle-folder"][data-path="Other"]')?.click();
        expect(root.querySelector('.picker-main[data-path="Work/Research"] .folder-context')?.textContent).toBe('Work');
        expect(root.querySelector('.picker-main[data-path="Other/Research"] .folder-context')?.textContent).toBe('Other');
        root.querySelector<HTMLButtonElement>('[data-action="bookmark-save-toggle-folder"][data-path="Other/A"]')?.click();
        expect(disabled('Other/A/B')).toBe(true);
        root.querySelector<HTMLButtonElement>('[data-action="bookmark-save-select-folder"][data-path="/"]')!.click();
        const submit = root.querySelector<HTMLButtonElement>('[data-action="bookmark-save-submit"]')!;
        expect(submit.disabled).toBe(false);
        submit.click();
        await expect(result).resolves.toMatchObject({ ok: true, folderPath: '/' });
    });

    it('keeps the chosen destination after write failure and submits once at a time', async () => {
        await setLocale('en');
        let finish!: (message: string | null) => void;
        const save = vi.fn(() => new Promise<string | null>(resolve => { finish = resolve; }));
        const dialog = new BookmarkSaveDialog();
        const result = dialog.open({ theme: 'light', userPrompt: '', mode: 'folder-select', currentFolderPath: 'Import', selectionOptions: { excludeCurrent: true, onSubmit: save } });
        await new Promise(resolve => setTimeout(resolve, 0));
        const root = document.getElementById('aimd-bookmark-save-dialog-host')!.shadowRoot!;
        root.querySelector<HTMLButtonElement>('.picker-main[data-path="Work"]')!.click();
        root.querySelector<HTMLButtonElement>('[data-action="bookmark-save-submit"]')!.click();
        root.querySelector<HTMLButtonElement>('[data-action="bookmark-save-submit"]')!.click();
        expect(save).toHaveBeenCalledTimes(1);
        finish('Write failed'); await flushUi();
        expect(root.querySelector('.picker-row[data-selected="1"]')?.getAttribute('data-path')).toBe('Work');
        expect(root.querySelector('[role="alert"]')?.textContent).toBe('Write failed');
        root.querySelector<HTMLButtonElement>('[data-action="bookmark-save-submit"]')!.click(); finish(null);
        await expect(result).resolves.toMatchObject({ ok: true, folderPath: 'Work' });
    });

    it('updates visible copy when the locale changes while open', async () => {
        await setLocale('en');
        const dialog = new BookmarkSaveDialog();
        void dialog.open({ theme: 'light', userPrompt: 'Hello world', currentFolderPath: 'Import' });

        await new Promise((r) => setTimeout(r, 0));

        const host = document.getElementById('aimd-bookmark-save-dialog-host');
        expect(host).toBeTruthy();
        const shadow = host!.shadowRoot!;

        expect(shadow.querySelector('.panel-window--bookmark-save .panel-header__meta--reader h2')?.textContent).toBe('Save bookmark');
        expect(shadow.textContent).toContain('Folder');

        await setLocale('zh_CN');
        await flushUi();

        expect(shadow.querySelector('.panel-window--bookmark-save .panel-header__meta--reader h2')?.textContent).toBe('保存书签');
        expect(shadow.textContent).toContain('文件夹');
    });

    it('stops reacting to locale changes after close', async () => {
        await setLocale('en');
        const dialog = new BookmarkSaveDialog();
        const promise = dialog.open({ theme: 'light', userPrompt: 'Hello world', currentFolderPath: 'Import' });

        await new Promise((r) => setTimeout(r, 0));

        document.getElementById('aimd-bookmark-save-dialog-host')!
            .shadowRoot!
            .querySelector<HTMLButtonElement>('[data-action="close-panel"]')!
            .click();
        const host = document.getElementById('aimd-bookmark-save-dialog-host');
        const panel = host?.shadowRoot?.querySelector<HTMLElement>('.panel-window--bookmark-save');
        expect(host).toBeTruthy();
        expect(panel?.dataset.motionState).toBe('closing');
        panel?.dispatchEvent(new Event('animationend', { bubbles: true }));
        await flushUi();

        expect(document.getElementById('aimd-bookmark-save-dialog-host')).toBeNull();

        await setLocale('zh_CN');
        await flushUi();

        expect(document.getElementById('aimd-bookmark-save-dialog-host')).toBeNull();

        await expect(promise).resolves.toEqual({ ok: false, reason: 'cancel' });
    });

    it('keeps primary save hover distinct from neutral secondary hover in the css contract', async () => {
        const { getBookmarkSaveDialogCss } = await import('@/ui/content/bookmarks/save/bookmarkSaveDialogCss');
        const css = getBookmarkSaveDialogCss();

        expect(css).not.toContain('.secondary-btn:hover,');
        expect(css).not.toContain('.icon-btn:hover,\n.secondary-btn:hover,');
        expect(css).toContain('.tree-caret:hover');
        expect(css).toContain('.picker-row:hover');
        expect(css).toContain('.picker-row[data-selected="1"]');
        expect(css).not.toContain('.modal-title');
        expect(css).toContain('.mock-modal__title-copy strong');
    });

    it('uses the modal Surface profile and keeps header and footer outside the scroll owner', async () => {
        await setLocale('en');
        const dialog = new BookmarkSaveDialog();
        const promise = dialog.open({ theme: 'light', userPrompt: 'Hello world', currentFolderPath: 'Import' });

        await new Promise((resolve) => setTimeout(resolve, 0));

        const host = document.getElementById('aimd-bookmark-save-dialog-host')!;
        const shadow = host.shadowRoot!;
        const panel = shadow.querySelector<HTMLElement>('.panel-window--bookmark-save')!;
        const body = shadow.querySelector<HTMLElement>('.dialog-body--bookmark-save')!;

        expect(panel.style.getPropertyValue('--_surface-motion-open-duration')).toBe('280ms');
        expect(panel.getAttribute('aria-busy')).toBe('false');
        expect(body.classList.contains('workflow-dialog__body')).toBe(true);

        const { getBookmarkSaveDialogCss } = await import('@/ui/content/bookmarks/save/bookmarkSaveDialogCss');
        const css = getBookmarkSaveDialogCss();
        expect(css).toContain('.workflow-dialog__body');
        expect(css).toContain('min-height: 0;');
        expect(css).toContain('overscroll-behavior: contain;');

        shadow.querySelector<HTMLButtonElement>('[data-action="close-panel"]')!.click();
        expect(panel.style.getPropertyValue('--_surface-motion-close-duration')).toBe('220ms');
        panel.dispatchEvent(new Event('animationend', { bubbles: true }));
        await expect(promise).resolves.toEqual({ ok: false, reason: 'cancel' });
    });

    it('handles actual inner and outer Escape in order, preserving composition and restoring the shadow trigger', async () => {
        await setLocale('en');
        const host = document.createElement('div');
        document.body.append(host);
        const toolbar = host.attachShadow({ mode: 'open' });
        const opener = document.createElement('button');
        toolbar.append(opener);
        opener.addEventListener('click', () => { void new BookmarkSaveDialog().open({ theme: 'light', userPrompt: 'Save me' }); });
        const activate = (button: HTMLButtonElement) => {
            button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            button.focus();
            button.click();
        };
        const escape = (target: HTMLElement, options: KeyboardEventInit = {}) =>
            target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true, ...options }));
        activate(opener);
        await new Promise(resolve => setTimeout(resolve, 0));
        const root = document.getElementById('aimd-bookmark-save-dialog-host')!.shadowRoot!;
        const panel = root.querySelector<HTMLElement>('.panel-window')!;
        const trigger = panel.querySelector<HTMLButtonElement>('[data-action="bookmark-save-new-root-folder"]')!;
        activate(trigger);
        await new Promise(resolve => setTimeout(resolve, 0));
        const modal = root.querySelector<HTMLElement>('.mock-modal')!;
        const input = modal.querySelector<HTMLInputElement>('[data-role="root_folder_input"]')!;
        expect.soft(root.activeElement === input).toBe(true);
        expect.soft(escape(input, { isComposing: true })).toBe(true);
        expect.soft(modal.dataset.motionState).not.toBe('closing');
        escape(input);
        expect(modal.dataset.motionState).toBe('closing');
        modal.dispatchEvent(new Event('animationend', { bubbles: true }));
        expect.soft(root.activeElement === trigger).toBe(true);
        expect(panel.dataset.motionState).not.toBe('closing');
        const title = panel.querySelector<HTMLInputElement>('[data-role="bookmark-save-title"]')!;
        title.focus();
        expect(escape(title, { keyCode: 229 })).toBe(true);
        expect(panel.dataset.motionState).not.toBe('closing');
        escape(title);
        expect(panel.dataset.motionState).toBe('closing');
        panel.dispatchEvent(new Event('animationend', { bubbles: true }));
        expect(toolbar.activeElement === opener).toBe(true);
    });

    it('keeps the folder draft editable after an in-flight save, Escape and a rejected write', async () => {
        await setLocale('en');
        const dialog = new BookmarkSaveDialog();
        void dialog.open({ theme: 'light', userPrompt: 'Hello world' });
        await new Promise(resolve => setTimeout(resolve, 0));
        const root = document.getElementById('aimd-bookmark-save-dialog-host')!.shadowRoot!;
        const trigger = root.querySelector<HTMLButtonElement>('[data-action="bookmark-save-new-root-folder"]')!;
        trigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        trigger.click();
        const input = root.querySelector<HTMLInputElement>('[data-role="root_folder_input"]')!;
        const create = vi.mocked(bookmarksClient.foldersCreate);
        create.mockClear();
        input.value = '实验';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, composed: true }));
        expect(create).not.toHaveBeenCalled();
        let rejectWrite!: () => void;
        create.mockImplementationOnce(() => new Promise(resolve => {
            rejectWrite = () => resolve({ ok: false, errorCode: 'CONFLICT', message: 'Conflict',
                failure: { kind: 'protocol', code: 'CONFLICT', message: 'Conflict' } });
        }));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
        expect(root.querySelector<HTMLElement>('.mock-modal')?.dataset.motionState).not.toBe('closing');
        expect(create).toHaveBeenCalledOnce();
        rejectWrite();
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(input.disabled).toBe(false);
        expect(input.value).toBe('实验');
        expect(root.activeElement === input).toBe(true);
        expect(root.querySelector('.mock-modal [role="alert"]')?.textContent).toBeTruthy();
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
        root.querySelector('.mock-modal')!.dispatchEvent(new Event('animationend', { bubbles: true }));
        root.querySelector<HTMLButtonElement>('[data-action="close-panel"]')!.click();
        root.querySelector('.panel-window')!.dispatchEvent(new Event('animationend', { bubbles: true }));
    });

    it('keeps bookmark save inputs and nested new-folder modal interactions local to the dialog', async () => {
        await setLocale('en');
        const documentClick = vi.fn();
        const documentInput = vi.fn();
        const documentFocusIn = vi.fn();
        const documentKeydown = vi.fn();
        document.addEventListener('click', documentClick);
        document.addEventListener('input', documentInput);
        document.addEventListener('focusin', documentFocusIn);
        document.addEventListener('keydown', documentKeydown);

        const dialog = new BookmarkSaveDialog();
        const promise = dialog.open({ theme: 'light', userPrompt: 'Hello world', currentFolderPath: 'Import' });

        await new Promise((r) => setTimeout(r, 0));

        try {
            const host = document.getElementById('aimd-bookmark-save-dialog-host');
            expect(host).toBeTruthy();
            const shadow = host!.shadowRoot!;
            documentClick.mockClear();
            documentInput.mockClear();
            documentFocusIn.mockClear();
            documentKeydown.mockClear();

            const title = shadow.querySelector<HTMLInputElement>('[data-role="bookmark-save-title"]')!;
            title.value = 'Research Notes';
            title.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
            title.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, composed: true }));
            title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));

            expect(documentFocusIn).not.toHaveBeenCalled();
            expect(documentKeydown).not.toHaveBeenCalled();
            expect(documentInput).not.toHaveBeenCalled();

            shadow.querySelector<HTMLElement>('[data-action="bookmark-save-new-root-folder"]')
                ?.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
            await flushUi();

            expect(documentClick).not.toHaveBeenCalled();
            documentFocusIn.mockClear();
            documentKeydown.mockClear();
            documentInput.mockClear();

            const nestedInput = shadow.querySelector<HTMLInputElement>('[data-role="root_folder_input"]');
            expect(nestedInput).toBeTruthy();
            nestedInput!.value = 'Archive';
            nestedInput!.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
            nestedInput!.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, composed: true }));
            nestedInput!.dispatchEvent(new Event('input', { bubbles: true, composed: true }));

            expect(documentFocusIn).not.toHaveBeenCalled();
            expect(documentKeydown).not.toHaveBeenCalled();
            expect(documentInput).not.toHaveBeenCalled();
        } finally {
            document.removeEventListener('click', documentClick);
            document.removeEventListener('input', documentInput);
            document.removeEventListener('focusin', documentFocusIn);
            document.removeEventListener('keydown', documentKeydown);
            document.getElementById('aimd-bookmark-save-dialog-host')
                ?.shadowRoot
                ?.querySelector<HTMLButtonElement>('[data-action="close-panel"]')
                ?.click();
            document.getElementById('aimd-bookmark-save-dialog-host')
                ?.shadowRoot
                ?.querySelector<HTMLElement>('.panel-window--bookmark-save')
                ?.dispatchEvent(new Event('animationend', { bubbles: true }));
            await expect(promise).resolves.toEqual({ ok: false, reason: 'cancel' });
        }
    });

    it('opens root-folder creation on the shared modal host stack instead of rendering a hand-built modal subtree', async () => {
        await setLocale('en');
        const dialog = new BookmarkSaveDialog();
        const promise = dialog.open({ theme: 'light', userPrompt: 'Hello world', currentFolderPath: 'Import' });

        await new Promise((r) => setTimeout(r, 0));

        try {
            const host = document.getElementById('aimd-bookmark-save-dialog-host');
            expect(host).toBeTruthy();
            const shadow = host!.shadowRoot!;

            shadow.querySelector<HTMLElement>('[data-action="bookmark-save-new-root-folder"]')
                ?.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
            await flushUi();

            const modalRoot = shadow.querySelector<HTMLElement>('[data-role="overlay-modal-root"]');
            expect(modalRoot?.querySelector('.mock-modal-host .mock-modal-overlay')).toBeTruthy();
            expect(modalRoot?.querySelector('.mock-modal-host .mock-modal')).toBeTruthy();
            expect(modalRoot?.querySelector('.mock-modal-host [data-action="modal-cancel"]')).toBeTruthy();
            expect(modalRoot?.childElementCount ?? 0).toBeGreaterThan(0);
        } finally {
            document.getElementById('aimd-bookmark-save-dialog-host')
                ?.shadowRoot
                ?.querySelector<HTMLButtonElement>('[data-action="close-panel"]')
                ?.click();
            await expect(promise).resolves.toEqual({ ok: false, reason: 'cancel' });
        }
    });

    it('keeps focus and selection on the title input across rerenders while typing', async () => {
        await setLocale('en');
        const dialog = new BookmarkSaveDialog();
        const promise = dialog.open({ theme: 'light', userPrompt: 'Hello world', currentFolderPath: 'Import' });

        await new Promise((r) => setTimeout(r, 0));

        try {
            const host = document.getElementById('aimd-bookmark-save-dialog-host');
            expect(host).toBeTruthy();
            const shadow = host!.shadowRoot!;

            let title = shadow.querySelector<HTMLInputElement>('[data-role="bookmark-save-title"]')!;
            title.focus();
            title.value = 'Alpha';
            title.setSelectionRange(2, 2);
            title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));

            title = shadow.querySelector<HTMLInputElement>('[data-role="bookmark-save-title"]')!;
            expect(shadow.activeElement).toBe(title);
            expect(title.value).toBe('Alpha');
            expect(title.selectionStart).toBe(2);
            expect(title.selectionEnd).toBe(2);

            title.value = 'AlXpha';
            title.setSelectionRange(3, 3);
            title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));

            title = shadow.querySelector<HTMLInputElement>('[data-role="bookmark-save-title"]')!;
            expect(shadow.activeElement).toBe(title);
            expect(title.value).toBe('AlXpha');
            expect(title.selectionStart).toBe(3);
            expect(title.selectionEnd).toBe(3);
        } finally {
            document.getElementById('aimd-bookmark-save-dialog-host')
                ?.shadowRoot
                ?.querySelector<HTMLButtonElement>('[data-action="close-panel"]')
                ?.click();
            document.getElementById('aimd-bookmark-save-dialog-host')
                ?.shadowRoot
                ?.querySelector<HTMLElement>('.panel-window--bookmark-save')
                ?.dispatchEvent(new Event('animationend', { bubbles: true }));
            await expect(promise).resolves.toEqual({ ok: false, reason: 'cancel' });
        }
    });

    it('keeps the same title input node while typing so composition is not interrupted', async () => {
        await setLocale('en');
        const dialog = new BookmarkSaveDialog();
        const promise = dialog.open({ theme: 'light', userPrompt: 'Hello world', currentFolderPath: 'Import' });

        await new Promise((r) => setTimeout(r, 0));

        try {
            const host = document.getElementById('aimd-bookmark-save-dialog-host');
            expect(host).toBeTruthy();
            const shadow = host!.shadowRoot!;

            const title = shadow.querySelector<HTMLInputElement>('[data-role="bookmark-save-title"]')!;
            title.focus();
            title.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, composed: true, data: 'ni' }));
            title.value = '你';
            title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));

            const nextTitle = shadow.querySelector<HTMLInputElement>('[data-role="bookmark-save-title"]')!;
            expect(nextTitle).toBe(title);
            expect(shadow.activeElement).toBe(title);

            title.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, composed: true, data: '你' }));
        } finally {
            document.getElementById('aimd-bookmark-save-dialog-host')
                ?.shadowRoot
                ?.querySelector<HTMLButtonElement>('[data-action="close-panel"]')
                ?.click();
            document.getElementById('aimd-bookmark-save-dialog-host')
                ?.shadowRoot
                ?.querySelector<HTMLElement>('.panel-window--bookmark-save')
                ?.dispatchEvent(new Event('animationend', { bubbles: true }));
            await expect(promise).resolves.toEqual({ ok: false, reason: 'cancel' });
        }
    });

    it('shows the exact forbidden characters for invalid bookmark titles', async () => {
        await setLocale('en');
        const dialog = new BookmarkSaveDialog();
        const promise = dialog.open({ theme: 'light', userPrompt: 'Hello world', currentFolderPath: 'Import' });

        await new Promise((r) => setTimeout(r, 0));

        try {
            const host = document.getElementById('aimd-bookmark-save-dialog-host');
            expect(host).toBeTruthy();
            const shadow = host!.shadowRoot!;

            const title = shadow.querySelector<HTMLInputElement>('[data-role="bookmark-save-title"]')!;
            title.value = 'Alpha/Beta?';
            title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));

            const error = shadow.querySelector<HTMLElement>('[data-role="bookmark-save-title-error"]')!;
            expect(error.hidden).toBe(false);
            expect(error.textContent).toBe('Remove these characters from the title: / ?');
        } finally {
            document.getElementById('aimd-bookmark-save-dialog-host')
                ?.shadowRoot
                ?.querySelector<HTMLButtonElement>('[data-action="close-panel"]')
                ?.click();
            document.getElementById('aimd-bookmark-save-dialog-host')
                ?.shadowRoot
                ?.querySelector<HTMLElement>('.panel-window--bookmark-save')
                ?.dispatchEvent(new Event('animationend', { bubbles: true }));
            await expect(promise).resolves.toEqual({ ok: false, reason: 'cancel' });
        }
    });

    it('blocks slash-separated names when creating a single inline subfolder', async () => {
        await setLocale('en');
        const { bookmarksClient } = await import('@/drivers/shared/clients/bookmarksClient');
        vi.mocked(bookmarksClient.foldersCreate).mockClear();

        const dialog = new BookmarkSaveDialog();
        const promise = dialog.open({ theme: 'light', userPrompt: 'Hello world', currentFolderPath: 'Import' });

        await new Promise((r) => setTimeout(r, 0));

        try {
            const host = document.getElementById('aimd-bookmark-save-dialog-host');
            expect(host).toBeTruthy();
            const shadow = host!.shadowRoot!;

            shadow.querySelector<HTMLElement>('[data-action="bookmark-save-inline-folder"][data-path="Work"]')
                ?.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
            await new Promise((r) => setTimeout(r, 0));

            const inline = shadow.querySelector<HTMLInputElement>('[data-role="bookmark-save-inline-draft"][data-parent="Work"]')!;
            inline.value = 'Bad/Name';
            inline.dispatchEvent(new Event('input', { bubbles: true, composed: true }));

            shadow.querySelector<HTMLElement>('[data-action="bookmark-save-inline-confirm"][data-path="Work"]')
                ?.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
            await flushUi();

            expect(shadow.querySelector<HTMLElement>('.error-text--inline')?.textContent).toBe('Remove “/” from the folder name.');
            expect(bookmarksClient.foldersCreate).not.toHaveBeenCalled();
        } finally {
            document.getElementById('aimd-bookmark-save-dialog-host')
                ?.shadowRoot
                ?.querySelector<HTMLButtonElement>('[data-action="close-panel"]')
                ?.click();
            document.getElementById('aimd-bookmark-save-dialog-host')
                ?.shadowRoot
                ?.querySelector<HTMLElement>('.panel-window--bookmark-save')
                ?.dispatchEvent(new Event('animationend', { bubbles: true }));
            await expect(promise).resolves.toEqual({ ok: false, reason: 'cancel' });
        }
    });

    it('leaves the inline folder editor intact while the IME handles Escape', async () => {
        await setLocale('en');
        const dialog = new BookmarkSaveDialog();
        void dialog.open({ theme: 'light', userPrompt: 'Test' });
        await new Promise(resolve => setTimeout(resolve, 0));
        const shadow = document.getElementById('aimd-bookmark-save-dialog-host')!.shadowRoot!;
        const trigger = shadow.querySelector<HTMLButtonElement>('[data-action="bookmark-save-inline-folder"][data-path="Work"]')!;
        trigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        trigger.click();
        await new Promise(resolve => setTimeout(resolve, 0));
        const input = shadow.querySelector<HTMLInputElement>('[data-role="bookmark-save-inline-draft"]')!;
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, composed: true }));
        expect(input.isConnected).toBe(true);
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
        expect(shadow.querySelector('[data-role="bookmark-save-inline-draft"]')).toBeNull();
        expect(shadow.querySelector<HTMLElement>('.panel-window')!.dataset.motionState).not.toBe('closing');
        shadow.querySelector<HTMLButtonElement>('[data-action="close-panel"]')!.click();
        shadow.querySelector('.panel-window')!.dispatchEvent(new Event('animationend', { bubbles: true }));
    });

    it('keeps focus on the inline subfolder input after a failed submit rerender', async () => {
        await setLocale('en');
        const { bookmarksClient } = await import('@/drivers/shared/clients/bookmarksClient');
        vi.mocked(bookmarksClient.foldersCreate).mockResolvedValueOnce({
            ok: false,
            errorCode: 'VALIDATION_FAILED' as any,
            message: 'Already exists',
        } as any);

        const dialog = new BookmarkSaveDialog();
        const promise = dialog.open({ theme: 'light', userPrompt: 'Hello world', currentFolderPath: 'Import' });

        await new Promise((r) => setTimeout(r, 0));

        try {
            const host = document.getElementById('aimd-bookmark-save-dialog-host');
            expect(host).toBeTruthy();
            const shadow = host!.shadowRoot!;

            shadow.querySelector<HTMLElement>('[data-action="bookmark-save-inline-folder"][data-path="Work"]')
                ?.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
            await new Promise((r) => setTimeout(r, 0));

            let inline = shadow.querySelector<HTMLInputElement>('[data-role="bookmark-save-inline-draft"][data-parent="Work"]')!;
            inline.focus();
            inline.value = 'Archive';
            inline.setSelectionRange(7, 7);
            inline.dispatchEvent(new Event('input', { bubbles: true, composed: true }));

            shadow.querySelector<HTMLElement>('[data-action="bookmark-save-inline-confirm"][data-path="Work"]')
                ?.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
            await flushUi();

            inline = shadow.querySelector<HTMLInputElement>('[data-role="bookmark-save-inline-draft"][data-parent="Work"]')!;
            expect(shadow.activeElement).toBe(inline);
            expect(inline.value).toBe('Archive');
            expect(inline.selectionStart).toBe(7);
            expect(inline.selectionEnd).toBe(7);
        } finally {
            document.getElementById('aimd-bookmark-save-dialog-host')
                ?.shadowRoot
                ?.querySelector<HTMLButtonElement>('[data-action="close-panel"]')
                ?.click();
            document.getElementById('aimd-bookmark-save-dialog-host')
                ?.shadowRoot
                ?.querySelector<HTMLElement>('.panel-window--bookmark-save')
                ?.dispatchEvent(new Event('animationend', { bubbles: true }));
            await expect(promise).resolves.toEqual({ ok: false, reason: 'cancel' });
        }
    });

    it('does not close when text selection starts inside the dialog and releases on the backdrop', async () => {
        await setLocale('en');
        const dialog = new BookmarkSaveDialog();
        const promise = dialog.open({ theme: 'light', userPrompt: 'Hello world', currentFolderPath: 'Import' });

        await new Promise((r) => setTimeout(r, 0));

        const host = document.getElementById('aimd-bookmark-save-dialog-host')!;
        const shadow = host.shadowRoot!;
        const panel = shadow.querySelector<HTMLElement>('.panel-window--bookmark-save')!;
        const backdrop = shadow.querySelector<HTMLElement>('[data-role="overlay-backdrop-root"] .panel-stage__overlay')!;

        panel.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

        expect(document.getElementById('aimd-bookmark-save-dialog-host')).toBeTruthy();
        expect(panel.dataset.motionState).not.toBe('closing');

        backdrop.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

        expect(panel.dataset.motionState).toBe('closing');
        panel.dispatchEvent(new Event('animationend', { bubbles: true }));
        await expect(promise).resolves.toEqual({ ok: false, reason: 'cancel' });
    });
});
