import { moveFolderPickerFocus } from '../ui/folderPickerKeyboard';
import type { Theme } from '../../../../core/types/theme';
import { PathUtils } from '../../../../core/bookmarks/path';
import type { ProtocolErrorCode } from '../../../../contracts/protocol';
import { bookmarksClient } from '../../../../drivers/shared/clients/bookmarksClient';
import type { RuntimeClientFailure } from '../../../../drivers/shared/clients/clientResult';
import {
    checkIcon,
    chevronDownIcon,
    chevronRightIcon,
    folderIcon,
    folderOpenIcon,
    folderPlusIcon,
    xIcon,
} from '../../../../assets/workspaceIcons';
import {
    createInitialDraftState,
    deriveDefaultTitle,
    deriveInitialSelection,
    reduceDraft,
    validateDraft,
} from '../../../../services/bookmarks/saveDialog/draftModel';
import { buildFolderPickerVm } from '../../../../services/bookmarks/saveDialog/folderPickerModel';
import type { BookmarkSaveDraftState, FolderPickerNodeViewModel, SaveDialogMode } from '../../../../services/bookmarks/saveDialog/types';
import { subscribeLocaleChange, t } from '../../components/i18n';
import { createIcon } from '../../components/Icon';
import { getRuntimeFailurePresentation } from '../../components/runtimeFailurePresentation';
import { ensureBackdropElement, ensureStableElementFromHtml } from '../../components/stableSurface';
import { SurfaceFocusLifecycle } from '../../components/surfaceFocusLifecycle';
import { OverlaySession } from '../../overlay/OverlaySession';
import { TooltipDelegate } from '../../../../utils/tooltip';
import { folderCreateBackendErrorMessage, titleValidationMessage, validateFolderSegmentName } from '../helpers/nameValidation';
import { getBookmarkSaveDialogCss } from './bookmarkSaveDialogCss';
import {
    areAppearanceSnapshotsEqual,
    createAppearanceSnapshot,
    type AppearanceSnapshot,
} from '../../../../style/appearance';

type FolderLite = { path: string; name: string; depth: number };

export type BookmarkSaveDialogResult =
    | { ok: true; title: string; folderPath: string }
    | { ok: false; reason: 'cancel' };

export type FolderSelectionOptions = { excludeCurrent?: boolean; moveSourcePath?: string; allowRoot?: boolean; onSubmit?: (path: string) => Promise<string | null> };

type OpenParams = {
    theme: Theme;
    userPrompt: string;
    existingTitle?: string | null;
    currentFolderPath?: string | null;
    mode?: SaveDialogMode;
    selectionOptions?: FolderSelectionOptions;
    onSave?: (draft: { title: string; folderPath: string }) => Promise<string | null>;
};

type RootFolderModalState = { value: string; error: string; note: string };
type InlineSubfolderState = { parentPath: string; value: string; error: string; note: string };
type RetainedInputFocus =
    | { role: 'bookmark-save-title'; selectionStart: number | null; selectionEnd: number | null }
    | { role: 'bookmark-save-inline-draft'; parentPath: string; selectionStart: number | null; selectionEnd: number | null };
type ComposingInputRole = 'bookmark-save-title' | 'bookmark-save-inline-draft';
type FolderLoadState =
    | { kind: 'idle' | 'loading' | 'ready' }
    | { kind: 'error'; failure: RuntimeClientFailure };

export class BookmarkSaveDialog {
    private selectionOptions: FolderSelectionOptions = {};
    private onSave: OpenParams['onSave'];
    private moveSubtree: { folders: FolderLite[]; source: string; height: number } | null = null;
    private sourceFolderPath: string | null = null;
    private submitError = '';
    private submitGeneration = 0;
    private overlaySession: OverlaySession | null = null;
    private tooltipDelegate: TooltipDelegate | null = null;
    private unsubscribeLocale: (() => void) | null = null;
    private appearance: AppearanceSnapshot = createAppearanceSnapshot('light');
    private resolve: ((res: BookmarkSaveDialogResult) => void) | null = null;

    private folders: FolderLite[] = [];
    private folderLoadState: FolderLoadState = { kind: 'idle' };
    private folderRefreshParams: { mode: SaveDialogMode; currentFolderPath: string | null } | null = null;
    private state: BookmarkSaveDraftState | null = null;
    private pending = false;
    private rootFolderModal: RootFolderModalState | null = null;
    private subfolderInline: InlineSubfolderState | null = null;
    private lastSelectedFolderPathCache: string | null = null;
    private closing = false;
    private motionNeedsOpen = false;
    private retainedInputFocus: RetainedInputFocus | null = null;
    private composingInputRole: ComposingInputRole | null = null;
    private deferredRenderWhileComposing = false;
    private readonly focusLifecycle = new SurfaceFocusLifecycle();

    isOpen(): boolean {
        return Boolean(this.overlaySession);
    }

    async open(params: OpenParams): Promise<BookmarkSaveDialogResult> {
        this.submitGeneration++;
        this.selectionOptions = params.selectionOptions ?? {};
        this.onSave = params.onSave;
        this.moveSubtree = null;
        this.submitError = '';
        this.sourceFolderPath = params.currentFolderPath ?? null;
        this.focusLifecycle.capture();
        this.resolve?.({ ok: false, reason: 'cancel' });
        this.resolve = null;
        this.setAppearance(createAppearanceSnapshot(params.theme, this.appearance.overrides));
        this.folderLoadState = { kind: 'loading' };
        this.pending = false;
        this.rootFolderModal = null;
        this.subfolderInline = null;
        this.overlaySession?.surfaceRoot.querySelector<HTMLDetailsElement>('[data-role="bookmark-save-folder-picker"]')?.removeAttribute('open');
        if (this.overlaySession && this.closing) {
            this.overlaySession.cancelSurfaceClose();
        }
        this.closing = false;
        this.motionNeedsOpen = !this.overlaySession;

        const mode: SaveDialogMode = params.mode ?? 'create';
        const title = deriveDefaultTitle({ userPrompt: params.userPrompt, existingTitle: params.existingTitle ?? null });

        this.mount();
        if (this.folders.length > 0) {
            const selectedFolderPath = deriveInitialSelection({
                folders: this.folders as any,
                lastSelectedFolderPath: this.lastSelectedFolderPathCache,
                currentFolderPath: params.currentFolderPath ?? null,
                mode,
            });
            this.state = createInitialDraftState({ mode, title, selectedFolderPath });
            this.render();
        } else {
            this.state = createInitialDraftState({ mode, title, selectedFolderPath: null });
            this.render();
        }

        this.folderRefreshParams = {
            mode,
            currentFolderPath: params.currentFolderPath ?? null,
        };
        void this.refreshFoldersAndUiState(this.folderRefreshParams);

        return await new Promise<BookmarkSaveDialogResult>((resolve) => {
            this.resolve = resolve;
        });
    }

    setAppearance(snapshot: AppearanceSnapshot): void {
        if (areAppearanceSnapshotsEqual(this.appearance, snapshot)) return;
        this.appearance = snapshot;
        this.overlaySession?.setAppearance(snapshot);
    }

    private close(result: BookmarkSaveDialogResult): void {
        this.submitGeneration++;
        if (this.closing) return;
        const panel = this.overlaySession?.surfaceRoot.querySelector<HTMLElement>('.panel-window');
        const backdrop = this.overlaySession?.backdropRoot.querySelector<HTMLElement>('.panel-stage__overlay');
        if (this.overlaySession && panel) {
            this.closing = true;
            const started = this.overlaySession.closeSurface({
                surface: panel,
                backdrop,
                onClosed: () => this.finishClose(result),
            });
            if (started) return;
        }
        this.finishClose(result);
    }

    private finishClose(result: BookmarkSaveDialogResult): void {
        const resolve = this.resolve;
        this.resolve = null;
        this.tooltipDelegate?.disconnect();
        this.tooltipDelegate = null;
        this.unsubscribeLocale?.();
        this.unsubscribeLocale = null;
        this.focusLifecycle.restore(document);
        this.overlaySession?.unmount();
        this.overlaySession = null;
        this.state = null;
        this.pending = false;
        this.folderRefreshParams = null;
        this.onSave = undefined;
        this.rootFolderModal = null;
        this.subfolderInline = null;
        this.retainedInputFocus = null;
        this.composingInputRole = null;
        this.deferredRenderWhileComposing = false;
        this.closing = false;
        this.motionNeedsOpen = false;
        resolve?.(result);
    }

    private async refreshFoldersAndUiState(params: { mode: SaveDialogMode; currentFolderPath: string | null }): Promise<void> {
        this.folderLoadState = { kind: 'loading' };
        this.render();
        const [foldersRes, uiStateRes] = await Promise.all([
            bookmarksClient.foldersList(),
            bookmarksClient.uiStateGetLastSelectedFolderPath(),
        ]);

        if (!this.overlaySession || this.folderRefreshParams !== params) return;

        if (foldersRes.ok) {
            this.folders = foldersRes.data.folders.map((f) => ({ path: f.path, name: f.name, depth: f.depth }));
            this.folderLoadState = { kind: 'ready' };
        } else {
            this.folderLoadState = { kind: 'error', failure: foldersRes.failure };
        }

        if (uiStateRes.ok) this.lastSelectedFolderPathCache = uiStateRes.data.value;

        if (!this.state) return;
        const selected = this.state.selectedFolderPath;
        const exists = selected ? this.folders.some((f) => f.path === selected) : false;
        if (!exists) {
            const nextSelected = deriveInitialSelection({
                folders: this.folders as any,
                lastSelectedFolderPath: this.lastSelectedFolderPathCache,
                currentFolderPath: params.currentFolderPath,
                mode: params.mode,
            });
            this.state = reduceDraft(this.state, { type: 'setSelectedFolderPath', path: nextSelected });
        }

        this.render();
    }

    private mount(): void {
        if (this.overlaySession) return;
        this.overlaySession = new OverlaySession({
            id: 'aimd-bookmark-save-dialog-host',
            theme: this.appearance.theme,
            themeOverrides: this.appearance.overrides,
            surfaceCss: this.getCss(),
            lockScroll: true,
            surfaceStyleId: 'aimd-bookmark-save-dialog-structure',
            overlayStyleId: 'aimd-bookmark-save-dialog-overlay-extra',
            profile: 'modal',
        });
        this.tooltipDelegate = new TooltipDelegate(this.overlaySession.shadow);
        this.unsubscribeLocale = subscribeLocaleChange(() => {
            if (this.overlaySession && this.state) this.render();
        });

        this.overlaySession.syncBackdropDismiss(() => {
            if (!this.pending) this.close({ ok: false, reason: 'cancel' });
        });
        this.overlaySession.surfaceRoot.addEventListener('click', (event) => void this.handleSurfaceClick(event));
        this.overlaySession.surfaceRoot.addEventListener('input', (event) => this.handleSurfaceInput(event));
        this.overlaySession.surfaceRoot.addEventListener('keydown', (event) => void this.handleSurfaceKeyDown(event));
        this.overlaySession.surfaceRoot.addEventListener('compositionstart', (event) => this.handleSurfaceCompositionStart(event));
        this.overlaySession.surfaceRoot.addEventListener('compositionend', (event) => this.handleSurfaceCompositionEnd(event));
    }

    private render(): void {
        if (!this.overlaySession || !this.state || this.closing) return;
        if (this.composingInputRole) {
            this.deferredRenderWhileComposing = true;
            return;
        }
        this.deferredRenderWhileComposing = false;
        const { element: backdrop, isNew: isNewBackdrop } = ensureBackdropElement(this.overlaySession.backdropRoot, 'panel-stage__overlay');
        const { element: panel, isNew: isNewPanel } = ensureStableElementFromHtml<HTMLElement>(
            this.overlaySession.surfaceRoot,
            '.panel-window--bookmark-save',
            this.getHtml(),
        );
        this.overlaySession.syncSurfaceMotion({ surface: panel, backdrop });
        if (this.motionNeedsOpen && (isNewBackdrop || isNewPanel)) {
            this.overlaySession.openSurface({ surface: panel, backdrop });
            this.focusLifecycle.scheduleInitialFocus({
                surface: panel,
                selectors: [
                    '[data-role="bookmark-save-title"]',
                    '[data-action="bookmark-save-submit"]',
                    '[data-action="close-panel"]',
                ],
            });
            this.motionNeedsOpen = false;
        }
        this.restoreRetainedInputFocus(panel);
        this.overlaySession.syncKeyboardScope({
            root: this.overlaySession.host,
            onEscape: () => {
                if (this.pending) return;
                if (this.subfolderInline) {
                    this.clearRetainedInputFocus();
                    this.subfolderInline = null;
                    this.render();
                    return;
                }
                this.close({ ok: false, reason: 'cancel' });
            },
            stopPropagationAll: true,
            ignoreEscapeWhileComposing: true,
            trapTabWithin: panel ?? this.overlaySession.host,
        });
        this.tooltipDelegate?.refresh(this.overlaySession.shadow);
    }

    private handleSurfaceInput(event: Event): void {
        const target = event.target as HTMLElement | null;
        if (!this.state || !target || this.pending) return;

        if (target.matches('[data-role="bookmark-save-title"]')) {
            const input = target as HTMLInputElement;
            this.captureRetainedInputFocus(input);
            this.state = reduceDraft(this.state, { type: 'setTitle', title: input.value });
            this.syncTitleFieldState();
            return;
        }

        if (target.matches('[data-role="bookmark-save-inline-draft"]') && this.subfolderInline) {
            const input = target as HTMLInputElement;
            this.captureRetainedInputFocus(input);
            this.subfolderInline.value = input.value;
            this.subfolderInline.error = '';
            this.subfolderInline.note = '';
            this.renderModalLayer();
        }
    }

    private async handleSurfaceClick(event: Event): Promise<void> {
        const target = event.target as HTMLElement | null;
        const actionEl = target?.closest<HTMLElement>('[data-action]');
        if (!actionEl || this.pending) return;

        switch (actionEl.dataset.action) {
            case 'close-panel':
                this.clearRetainedInputFocus();
                this.close({ ok: false, reason: 'cancel' });
                return;
            case 'bookmark-save-submit':
                this.clearRetainedInputFocus();
                await this.submit();
                return;
            case 'bookmark-save-select-folder':
                this.clearRetainedInputFocus();
                if (actionEl.dataset.path) {
                    const wasFocused = actionEl === this.overlaySession?.shadow.activeElement;
                    this.selectFolder(actionEl.dataset.path);
                    if (wasFocused && !actionEl.isConnected) {
                        const nodes = this.overlaySession?.surfaceRoot.querySelectorAll<HTMLButtonElement>('[data-action="bookmark-save-select-folder"]');
                        Array.from(nodes ?? []).find(button => button.dataset.path === actionEl.dataset.path)?.focus();
                    }
                }
                return;
            case 'bookmark-save-toggle-folder':
                this.clearRetainedInputFocus();
                if (!this.state || !actionEl.dataset.path) return;
                this.state = reduceDraft(this.state, { type: 'toggleExpanded', path: actionEl.dataset.path });
                this.render();
                return;
            case 'bookmark-save-new-root-folder':
                this.clearRetainedInputFocus();
                this.openRootFolderModal();
                return;
            case 'bookmark-save-inline-folder':
                this.clearRetainedInputFocus();
                if (actionEl.dataset.path) await this.openInlineSubfolderEditor(actionEl.dataset.path);
                return;
            case 'bookmark-save-inline-confirm':
                if (actionEl.dataset.path) await this.confirmInlineSubfolder(actionEl.dataset.path);
                return;
            case 'bookmark-save-inline-cancel':
                this.clearRetainedInputFocus();
                this.subfolderInline = null;
                this.render();
                return;
            case 'bookmark-save-retry-folders':
                if (this.folderRefreshParams) await this.refreshFoldersAndUiState(this.folderRefreshParams);
                return;
            case 'bookmark-save-reload-page':
                window.location.reload();
                return;
            default:
                return;
        }
    }

    private async handleSurfaceKeyDown(event: KeyboardEvent): Promise<void> {
        const target = event.target as HTMLElement | null;
        if (!target || this.pending) return;
        const picker = target.closest('.picker-tree');
        if (picker) {
            moveFolderPickerFocus(event, Array.from(picker.querySelectorAll<HTMLButtonElement>('[data-action="bookmark-save-select-folder"]'))
                .filter(button => !button.closest('.tree-children[data-expanded="0"]')));
        }

        if (target.matches('[data-role="bookmark-save-inline-draft"]')) {
            if (event.key === 'Enter' && !event.isComposing) {
                event.preventDefault();
                const path = (target as HTMLElement).dataset.parent;
                if (path) await this.confirmInlineSubfolder(path);
            } else if (event.key === 'Escape') {
                event.preventDefault();
                this.clearRetainedInputFocus();
                this.subfolderInline = null;
                this.render();
            }
            event.stopPropagation();
        }
    }

    private handleSurfaceCompositionStart(event: CompositionEvent): void {
        const target = event.target as HTMLElement | null;
        if (!(target instanceof HTMLInputElement)) return;
        if (!target.matches('[data-role="bookmark-save-title"], [data-role="bookmark-save-inline-draft"]')) return;
        this.composingInputRole = target.matches('[data-role="bookmark-save-title"]')
            ? 'bookmark-save-title'
            : 'bookmark-save-inline-draft';
        this.captureRetainedInputFocus(target);
    }

    private handleSurfaceCompositionEnd(event: CompositionEvent): void {
        const target = event.target as HTMLElement | null;
        if (!(target instanceof HTMLInputElement)) return;
        if (!target.matches('[data-role="bookmark-save-title"], [data-role="bookmark-save-inline-draft"]')) return;
        if (!this.composingInputRole) return;
        this.captureRetainedInputFocus(target);
        this.composingInputRole = null;
        if (this.deferredRenderWhileComposing) {
            this.render();
            return;
        }
        if (target.matches('[data-role="bookmark-save-title"]')) {
            this.syncTitleFieldState();
        }
    }

    private selectFolder(path: string): void {
        if (this.pending || !this.isSelectableFolder(path)) return;
        if (!this.state) return;
        this.state = reduceDraft(this.state, { type: 'setSelectedFolderPath', path });
        this.render();
    }

    private openRootFolderModal(): void {
        if (this.pending) return;
        this.rootFolderModal = { value: '', error: '', note: '' };
        this.renderModalLayer();
    }

    private async openInlineSubfolderEditor(parentPath: string): Promise<void> {
        if (!this.state || this.pending) return;
        this.subfolderInline = { parentPath, value: '', error: '', note: '' };
        this.state = reduceDraft(this.state, { type: 'expandToPath', path: parentPath });
        this.render();
        window.setTimeout(() => {
            this.findInlineDraftInput(parentPath)?.focus();
        }, 0);
    }

    private async confirmInlineSubfolder(parentPath: string): Promise<void> {
        if (!this.subfolderInline || this.pending) return;
        this.captureRetainedInputFocus(this.findInlineDraftInput(parentPath));
        const result = await this.createFolderOnBackend({ parentPath, rawName: this.subfolderInline.value });
        if (!result.ok) {
            this.subfolderInline.error = result.message;
            this.subfolderInline.note = '';
            this.render();
            return;
        }

        this.clearRetainedInputFocus();
        this.subfolderInline = null;
        if (this.state) this.state = reduceDraft(this.state, { type: 'setSelectedFolderPath', path: result.path });
        this.render();
    }

    private async createFolderOnBackend(params: { parentPath: string | null; rawName: string }): Promise<{ ok: true; path: string; note: string } | { ok: false; message: string }> {
        const segmentValidation = validateFolderSegmentName(params.rawName);
        if (!segmentValidation.ok) return { ok: false, message: segmentValidation.message };

        const note = segmentValidation.note;
        const nameNormalized = segmentValidation.normalized;
        const path = params.parentPath ? `${params.parentPath}${PathUtils.SEPARATOR}${nameNormalized}` : nameNormalized;

        this.pending = true;
        this.render();

        const res = await bookmarksClient.foldersCreate({ path });
        this.pending = false;

        if (!res.ok) {
            this.render();
            return {
                ok: false,
                message: folderCreateBackendErrorMessage({
                    errorCode: (res as any).errorCode as ProtocolErrorCode,
                    message: (res as any).message,
                    rawName: params.rawName,
                }),
            };
        }

        const foldersRes = await bookmarksClient.foldersList();
        if (foldersRes.ok) {
            this.folders = foldersRes.data.folders.map((f) => ({ path: f.path, name: f.name, depth: f.depth }));
        }

        this.render();
        return { ok: true, path, note };
    }

    private renderModalLayer(): void {
        if (!this.overlaySession || !this.rootFolderModal) return;

        const body = document.createElement('div');
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'mock-modal__input text-input aimd-field-control aimd-field-control--standalone';
        input.value = this.rootFolderModal.value;
        input.placeholder = this.getLabel('enterFolderName', 'New folder');
        input.setAttribute('data-role', 'root_folder_input');

        const error = document.createElement('div');
        error.className = 'error-text workflow-dialog__status';
        error.dataset.tone = 'error';
        error.setAttribute('role', 'alert');
        const hint = document.createElement('div');
        hint.className = 'help-text workflow-dialog__status';
        hint.dataset.tone = 'muted';

        const syncModalState = () => {
            if (!this.rootFolderModal) return;
            input.value = this.rootFolderModal.value;
            error.textContent = this.rootFolderModal.error || '';
            error.style.display = this.rootFolderModal.error ? 'block' : 'none';
            hint.textContent = this.rootFolderModal.note || '';
            hint.style.display = this.rootFolderModal.note ? 'block' : 'none';
        };

        input.addEventListener('input', () => {
            if (!this.rootFolderModal) return;
            this.rootFolderModal.value = input.value;
            this.rootFolderModal.error = '';
            this.rootFolderModal.note = '';
            syncModalState();
        });
        body.append(input, error, hint);
        syncModalState();

        void this.overlaySession.modalHost.showCustom({
            kind: 'info',
            title: this.getLabel('newFolder', 'New Folder'),
            body,
            onDismiss: () => {
                this.rootFolderModal = null;
            },
            footer: (footer, close) => {
                const cancel = document.createElement('button');
                cancel.type = 'button';
                cancel.className = 'mock-modal__button mock-modal__button--secondary';
                cancel.textContent = this.getLabel('btnCancel', 'Cancel');
                cancel.dataset.action = 'modal-cancel';
                cancel.addEventListener('click', () => {
                    this.rootFolderModal = null;
                    close();
                });

                const save = document.createElement('button');
                save.type = 'button';
                save.className = 'mock-modal__button mock-modal__button--primary';
                save.textContent = this.getLabel('btnSave', 'Save');
                save.dataset.action = 'modal-confirm';

                const confirm = async () => {
                    if (!this.rootFolderModal || this.pending) return;
                    const res = await this.createFolderOnBackend({ parentPath: null, rawName: this.rootFolderModal.value });
                    if (!res.ok) {
                        this.rootFolderModal.error = res.message;
                        this.rootFolderModal.note = '';
                        syncModalState();
                        return;
                    }

                    if (this.state) this.state = reduceDraft(this.state, { type: 'setSelectedFolderPath', path: res.path });
                    this.rootFolderModal = null;
                    close();
                    this.render();
                };

                save.addEventListener('click', () => void confirm());
                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        void confirm();
                    }
                });

                footer.append(cancel, save);
                this.focusLifecycle.scheduleInitialFocus({
                    surface: this.overlaySession?.modalRoot.querySelector<HTMLElement>('.mock-modal') ?? null,
                    selectors: ['[data-role="root_folder_input"]', '[data-action="modal-confirm"]', '[data-action="modal-cancel"]'],
                });
            },
        });
    }

    private isSelectableFolder(path: string | null): boolean {
        if (!path) return false;
        const target = path === '/' ? '' : path;
        if (this.selectionOptions.excludeCurrent && target === (this.sourceFolderPath ?? '')) return false;
        const source = this.selectionOptions.moveSourcePath;
        if (!source) return true;
        if (target === source || target.startsWith(source + '/')) return false;
        if (this.moveSubtree?.folders !== this.folders || this.moveSubtree.source !== source) {
            const sourceDepth = PathUtils.getDepth(source);
            let height = 1;
            for (const folder of this.folders) {
                if (folder.path.startsWith(source + '/')) {
                    height = Math.max(height, PathUtils.getDepth(folder.path) - sourceDepth + 1);
                }
            }
            this.moveSubtree = { folders: this.folders, source, height };
        }
        return PathUtils.canFitSubtree(PathUtils.getDepth(target), this.moveSubtree.height);
    }

    private async submit(): Promise<void> {
        if (!this.state || this.pending) return;
        const validation = validateDraft(this.state);
        if (!validation.canSubmit || !this.isSelectableFolder(this.state.selectedFolderPath)) {
            this.render();
            return;
        }

        const folderPath = this.state.selectedFolderPath!;
        const title = this.state.title.trim();
        if (this.onSave || this.selectionOptions.onSubmit) {
            const generation = this.submitGeneration;
            this.pending = true;
            this.submitError = '';
            this.render();
            let errorMessage = '';
            try {
                errorMessage = (this.onSave
                    ? await this.onSave({ title, folderPath })
                    : await this.selectionOptions.onSubmit?.(folderPath)) ?? '';
            }
            catch (error) { errorMessage = error instanceof Error ? error.message : t('operationFailed'); }
            if (generation !== this.submitGeneration) return;
            this.pending = false;
            this.submitError = errorMessage;
            if (this.submitError) { this.render(); return; }
        }
        if (folderPath !== '/') {
            this.lastSelectedFolderPathCache = folderPath;
            void bookmarksClient.uiStateSetLastSelectedFolderPath(folderPath);
        }
        this.close({ ok: true, title, folderPath });
    }

    private renderNode(node: FolderPickerNodeViewModel, repeatedNames: ReadonlySet<string>): string {
        const selectable = this.isSelectableFolder(node.path);
        const moving = this.state?.mode === 'folder-select';
        const current = moving && this.selectionOptions.excludeCurrent && node.path === this.sourceFolderPath;
        const parent = repeatedNames.has(node.name) ? PathUtils.getParentPath(node.path) : null;
        const expanded = node.isExpanded ? '1' : '0';
        const selected = node.isSelected && selectable ? '1' : '0';
        const hasChildren = Boolean(node.children?.length);
        const inlineState = this.subfolderInline?.parentPath === node.path ? this.subfolderInline : null;
        const inlineEditor = inlineState
            ? `
          <div class="inline-editor" style="padding-left:calc(10px + ${Math.max(0, node.depth)} * 22px);">
                <input class="text-input text-input--inline aimd-field-control aimd-field-control--standalone" type="text" data-role="bookmark-save-inline-draft" data-parent="${escapeHtml(node.path)}" value="${escapeHtml(inlineState.value)}" placeholder="${escapeHtml(this.getLabel('enterFolderName', 'New subfolder'))}" />
                <button class="icon-btn" data-action="bookmark-save-inline-confirm" data-path="${escapeHtml(node.path)}" aria-label="${escapeHtml(this.getLabel('btnSave', 'Save'))}">${iconMarkup(checkIcon)}</button>
                <button class="icon-btn" data-action="bookmark-save-inline-cancel" aria-label="${escapeHtml(this.getLabel('btnCancel', 'Cancel'))}">${iconMarkup(xIcon)}</button>
              </div>
              ${inlineState.error ? `<div class="error-text error-text--inline workflow-dialog__status" data-tone="error" role="alert">${escapeHtml(inlineState.error)}</div>` : inlineState.note ? `<div class="help-text help-text--inline workflow-dialog__status" data-tone="muted">${escapeHtml(inlineState.note)}</div>` : ''}
            `
            : '';

        return `
<div class="picker-node">
  <div class="picker-row" data-path="${escapeHtml(node.path)}" data-selected="${selected}" style="padding-left:calc(10px + ${Math.max(0, node.depth - 1)} * 22px);">
    <button class="tree-caret" data-action="bookmark-save-toggle-folder" data-path="${escapeHtml(node.path)}" ${hasChildren ? '' : 'disabled'}>
      ${hasChildren ? iconMarkup(node.isExpanded ? chevronDownIcon : chevronRightIcon) : ''}
    </button>
    <button class="picker-main" title="${escapeHtml(node.path)}" aria-pressed="${selected === '1'}" ${current ? 'aria-current="location"' : ''} data-action="bookmark-save-select-folder" data-path="${escapeHtml(node.path)}" ${selectable ? '' : 'disabled'}>
      <span class="tree-folder-icon">${iconMarkup(node.isExpanded ? folderOpenIcon : folderIcon)}</span>
      <span class="tree-label">${escapeHtml(node.name)}</span>
      ${parent ? `<small class="folder-context">${escapeHtml(parent)}</small>` : ''}
      ${current ? `<small class="folder-context">${escapeHtml(this.getLabel('libraryCurrentFolder', 'Current location'))}</small>` : ''}
    </button>
    <button class="icon-btn" data-action="bookmark-save-inline-folder" data-path="${escapeHtml(node.path)}" aria-label="${escapeHtml(this.getLabel('createSubfolder', 'Create subfolder'))}">${iconMarkup(folderPlusIcon)}</button>
    <span class="picker-check">${selected === '1' ? iconMarkup(checkIcon) : ''}</span>
  </div>
  ${inlineEditor}
  <div class="tree-children" data-expanded="${expanded}">
    ${(node.children || []).map(child => this.renderNode(child, repeatedNames)).join('')}
  </div>
</div>`;
    }

    private getHtml(): string {
        const isCreate = this.state?.mode === 'create';
        const isFolderSelect = this.state?.mode === 'folder-select';
        const title = isFolderSelect ? this.getLabel('libraryMoveTo', 'Move to') : this.getLabel('saveBookmarkTitle', 'Save Bookmark');
        const closeLabel = this.getLabel('btnClose', 'Close panel');
        const titleLabel = this.getLabel('labelTitle', 'Title');
        const folderLabel = isFolderSelect
            ? this.getLabel('libraryMoveTo', 'Move to')
            : this.getLabel('labelFolder', 'Folder');
        const cancelLabel = this.getLabel('btnCancel', 'Cancel');
        const saveLabel = isFolderSelect ? this.getLabel('bookmarkMoveAction', 'Move') : this.getLabel('btnSave', 'Save');
        const createFolderLabel = this.getLabel('newFolder', 'Create root folder');
        const titlePlaceholder = this.getLabel('enterBookmarkTitle', 'Enter bookmark title');

        const validation = this.state ? validateDraft(this.state) : { canSubmit: false, titleError: null };
        const vm = this.state
            ? buildFolderPickerVm({
                  folders: this.folders as any,
                  expandedPaths: this.state.expandedPaths,
                  selectedPath: this.state.selectedFolderPath,
              })
            : { nodes: [] };
        const folderLoadMessage = this.getFolderLoadMessage();
        const folderLoadError = this.folderLoadState.kind === 'error'
            ? this.renderFolderLoadError(folderLoadMessage)
            : '';
        const emptyFolderMessage = this.folderLoadState.kind === 'loading'
            ? this.getLabel('loading', 'Loading…')
            : this.getLabel('noFoldersYet', 'No folders yet');
        const folderNames = new Set<string>();
        const repeatedNames = new Set<string>();
        for (const folder of this.folders) {
            if (folderNames.has(folder.name)) repeatedNames.add(folder.name);
            folderNames.add(folder.name);
        }
        const folderTreeContent = vm.nodes.length > 0
            ? vm.nodes.map(node => this.renderNode(node, repeatedNames)).join('')
            : this.folderLoadState.kind === 'error'
                ? ''
                : `<div class="help-text">${escapeHtml(emptyFolderMessage)}</div>`;
        const selectedFolderPath = this.state?.selectedFolderPath ?? null;
        const hasSelectedFolder = this.isSelectableFolder(selectedFolderPath)
            && (selectedFolderPath === '/'
                ? Boolean(this.selectionOptions.allowRoot)
                : this.folders.some((folder) => folder.path === selectedFolderPath));
        const hasSelectableFolder = this.folders.some((folder) => this.isSelectableFolder(folder.path))
            || Boolean(this.selectionOptions.allowRoot && this.isSelectableFolder('/'));
        const existingFolderPicker = this.overlaySession?.surfaceRoot
            .querySelector<HTMLDetailsElement>('[data-role="bookmark-save-folder-picker"]');
        // Keep native disclosure state across redraws; unavailable destinations must stay reachable.
        const expandFolderPicker = Boolean(existingFolderPicker?.open || this.subfolderInline)
            || this.folderLoadState.kind === 'error'
            || (this.folderLoadState.kind === 'ready' && (!hasSelectedFolder || !hasSelectableFolder));
        const selectedFolderLabel = hasSelectedFolder
            ? selectedFolderPath === '/'
                ? this.getLabel('libraryRootFolder', 'Top level')
                : selectedFolderPath ?? ''
            : this.folderLoadState.kind === 'loading'
                ? this.getLabel('loading', 'Loading…')
                : this.getLabel('selectFolderLabel', 'Select folder');
        const selectionVisible = hasSelectedFolder && selectedFolderPath !== null
            && PathUtils.getAncestors(selectedFolderPath).every(path => this.state?.expandedPaths.has(path));
        const rootSelected = selectedFolderPath === '/' && this.isSelectableFolder('/');
        const rootCurrent = isFolderSelect && this.selectionOptions.excludeCurrent && (!this.sourceFolderPath || this.sourceFolderPath === '/');
        const currentLabel = escapeHtml(this.getLabel('libraryCurrentFolder', 'Current location'));
        const folderPickerContent = `
        ${this.selectionOptions.allowRoot ? `<button class="library-folder-picker__root" aria-pressed="${rootSelected}" ${rootCurrent ? 'aria-current="location"' : ''} data-selected="${rootSelected}" data-action="bookmark-save-select-folder" data-path="/" ${this.isSelectableFolder('/') ? '' : 'disabled'}>${iconMarkup(folderOpenIcon)}<span>${escapeHtml(this.getLabel('libraryRootFolder', 'Top level'))}</span>${rootCurrent ? `<small class="folder-context">${currentLabel}</small>` : ''}${rootSelected ? iconMarkup(checkIcon) : ''}</button>` : ''}
        ${folderLoadError}
        ${folderTreeContent}
        `;

        return `
<div class="panel-window panel-window--dialog panel-window--bookmark-save${isFolderSelect ? ' panel-window--folder-select' : ''} workflow-dialog flat-workflow" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}" aria-busy="${this.pending ? 'true' : 'false'}">
  <div class="panel-header">
    <div class="panel-header__meta panel-header__meta--reader">
      <h2>${escapeHtml(title)}</h2>
    </div>
    <div class="panel-header__actions">
      ${isFolderSelect ? `<button class="icon-btn" data-action="bookmark-save-new-root-folder" ${this.pending ? 'disabled' : ''} aria-label="${escapeHtml(createFolderLabel)}" title="${escapeHtml(createFolderLabel)}">${iconMarkup(folderPlusIcon)}</button>` : ''}
      <button class="icon-btn" data-action="close-panel" ${this.pending ? 'disabled' : ''} aria-label="${escapeHtml(closeLabel)}" data-tooltip="${escapeHtml(closeLabel)}">${iconMarkup(xIcon)}</button>
    </div>
  </div>
  <div class="dialog-body dialog-body--bookmark-save${isFolderSelect ? ' dialog-body--folder-select' : ''} workflow-dialog__body flat-workflow__body" ${this.pending ? 'inert' : ''}>
    ${isFolderSelect && hasSelectedFolder && !selectionVisible ? `<span class="folder-context">${escapeHtml(this.getLabel('libraryTargetFolder', 'Destination'))} · ${escapeHtml(selectedFolderLabel)}</span>` : ''}
    ${rootCurrent && !this.selectionOptions.allowRoot ? `<span class="folder-context">${currentLabel} · ${escapeHtml(this.getLabel('libraryRootFolder', 'Top level'))}</span>` : ''}
    ${this.submitError ? `<p class="error-text" role="alert">${escapeHtml(this.submitError)}</p>` : ''}
    ${isFolderSelect ? '' : `<div class="field-block flat-workflow__section flat-workflow__field">
      <label class="field-label">${escapeHtml(titleLabel)}</label>
      <input class="text-input text-input--bookmark-save-title aimd-field-control aimd-field-control--standalone" type="text" data-role="bookmark-save-title" value="${escapeHtml(this.state?.title ?? '')}" placeholder="${escapeHtml(titlePlaceholder)}" aria-invalid="${validation.titleError ? 'true' : 'false'}" />
      <div class="error-text workflow-dialog__status" data-tone="error" role="alert" data-role="bookmark-save-title-error" ${validation.titleError ? '' : 'hidden'}>${validation.titleError ? escapeHtml(titleValidationMessage(validation.titleError as any, this.state?.title ?? '')) : ''}</div>
    </div>`}
    ${isCreate ? `<details class="bookmark-save-folder-picker flat-workflow__section" data-role="bookmark-save-folder-picker" ${expandFolderPicker ? 'open' : ''}>
      <summary class="bookmark-save-folder-summary" tabindex="0">
        <span class="bookmark-save-folder-summary__current">
          <span class="field-label">${escapeHtml(folderLabel)}</span>
          <strong class="bookmark-save-folder-summary__path" data-in-tree="${selectionVisible}">${escapeHtml(selectedFolderLabel)}</strong>
        </span>
        <span class="bookmark-save-folder-summary__action"><span>${escapeHtml(this.getLabel('bookmarkSaveChangeFolder', 'Change folder'))}</span>${iconMarkup(chevronDownIcon)}</span>
      </summary>
      <div class="bookmark-save-folder-picker__content">
        <button class="secondary-btn secondary-btn--compact secondary-btn--ghost bookmark-save-folder-picker__create" data-action="bookmark-save-new-root-folder">${iconMarkup(folderPlusIcon)}<span>${escapeHtml(createFolderLabel)}</span></button>
        <div class="picker-tree">${folderPickerContent}</div>
      </div>
    </details>` : `<div class="field-block ${isFolderSelect ? '' : 'flat-workflow__section'} flat-workflow__field">
      ${isFolderSelect ? '' : `<div class="field-head">
        <label class="field-label">${escapeHtml(folderLabel)}</label>
        <button class="icon-btn" data-action="bookmark-save-new-root-folder" aria-label="${escapeHtml(createFolderLabel)}">${iconMarkup(folderPlusIcon)}</button>
      </div>`}
      <div class="picker-tree">${folderPickerContent}</div>
    </div>`}
  </div>
  <div class="panel-footer panel-footer--bookmark-save">
    <div class="button-row workflow-dialog__actions">
      <button class="secondary-btn secondary-btn--ghost" data-action="close-panel" ${this.pending ? 'disabled' : ''}>${escapeHtml(cancelLabel)}</button>
      <button class="secondary-btn secondary-btn--primary" data-action="bookmark-save-submit" ${this.pending || !validation.canSubmit || !this.isSelectableFolder(this.state?.selectedFolderPath ?? null) ? 'disabled' : ''}>${escapeHtml(saveLabel)}</button>
    </div>
  </div>
</div>`;
    }

    private getCss(): string {
        return getBookmarkSaveDialogCss();
    }

    private captureRetainedInputFocus(target: HTMLElement | null | undefined): void {
        if (!(target instanceof HTMLInputElement)) return;
        if (!target.isConnected) return;

        if (target.matches('[data-role="bookmark-save-title"]')) {
            this.retainedInputFocus = {
                role: 'bookmark-save-title',
                selectionStart: target.selectionStart,
                selectionEnd: target.selectionEnd,
            };
            return;
        }

        if (target.matches('[data-role="bookmark-save-inline-draft"]')) {
            const parentPath = target.dataset.parent;
            if (!parentPath) return;
            this.retainedInputFocus = {
                role: 'bookmark-save-inline-draft',
                parentPath,
                selectionStart: target.selectionStart,
                selectionEnd: target.selectionEnd,
            };
        }
    }

    private clearRetainedInputFocus(): void {
        this.retainedInputFocus = null;
    }

    private syncTitleFieldState(): void {
        if (!this.overlaySession || !this.state) return;

        const input = this.overlaySession.surfaceRoot.querySelector<HTMLInputElement>('[data-role="bookmark-save-title"]');
        const error = this.overlaySession.surfaceRoot.querySelector<HTMLElement>('[data-role="bookmark-save-title-error"]');
        const submit = this.overlaySession.surfaceRoot.querySelector<HTMLButtonElement>('[data-action="bookmark-save-submit"]');
        const validation = validateDraft(this.state);

        if (input) {
            input.setAttribute('aria-invalid', validation.titleError ? 'true' : 'false');
        }

        if (error) {
            if (validation.titleError) {
                error.hidden = false;
                error.textContent = titleValidationMessage(validation.titleError as any, this.state.title);
            } else {
                error.hidden = true;
                error.textContent = '';
            }
        }

        if (submit) {
            submit.disabled = this.pending || !validation.canSubmit || !this.isSelectableFolder(this.state?.selectedFolderPath ?? null);
        }
    }

    private restoreRetainedInputFocus(panel: HTMLElement): void {
        const retained = this.retainedInputFocus;
        if (!retained) return;

        const input =
            retained.role === 'bookmark-save-title'
                ? panel.querySelector<HTMLInputElement>('[data-role="bookmark-save-title"]')
                : this.findInlineDraftInput(retained.parentPath);
        if (!input) {
            this.clearRetainedInputFocus();
            return;
        }

        input.focus({ preventScroll: true } as FocusOptions);
        if (retained.selectionStart !== null && retained.selectionEnd !== null) {
            input.setSelectionRange(retained.selectionStart, retained.selectionEnd);
        }
    }

    private findInlineDraftInput(parentPath: string): HTMLInputElement | null {
        const escapedParentPath =
            typeof globalThis.CSS?.escape === 'function'
                ? globalThis.CSS.escape(parentPath)
                : parentPath.replace(/["\\]/g, '\\$&');
        return this.overlaySession?.surfaceRoot.querySelector<HTMLInputElement>(
            `[data-role="bookmark-save-inline-draft"][data-parent="${escapedParentPath}"]`,
        ) ?? null;
    }

    private getLabel(key: string, fallback: string): string {
        const translated = t(key);
        if (!translated || translated === key) return fallback;
        return translated;
    }

    private getFolderLoadMessage(): string {
        if (this.folderLoadState.kind !== 'error') return '';
        return getRuntimeFailurePresentation(
            this.folderLoadState.failure,
            (key, fallback) => this.getLabel(key, fallback),
        ).message;
    }

    private renderFolderLoadError(message: string): string {
        if (this.folderLoadState.kind !== 'error') return '';
        const presentation = getRuntimeFailurePresentation(
            this.folderLoadState.failure,
            (key, fallback) => this.getLabel(key, fallback),
        );
        const action = presentation.action === 'reload' ? 'bookmark-save-reload-page' : 'bookmark-save-retry-folders';
        return `
          <div class="error-text workflow-dialog__status" data-tone="error" role="alert" data-role="bookmark-folders-error">
            <span>${escapeHtml(message)}</span>
            <button class="secondary-btn" type="button" data-action="${action}">${escapeHtml(presentation.actionLabel)}</button>
          </div>
        `;
    }
}

function iconMarkup(svg: string): string {
    return createIcon(svg).outerHTML;
}

function escapeHtml(input: string): string {
    return input
        .split('&').join('&amp;')
        .split('<').join('&lt;')
        .split('>').join('&gt;')
        .split('"').join('&quot;')
        .split("'").join('&#39;');
}
