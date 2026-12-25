import { normalizeReaderReadingStyle, READER_READING_STYLES } from '../../../core/settings/readerStyle';
import {
    DEFAULT_READER_BODY_FONT_SIZE_PX,
    DEFAULT_READER_CONTENT_MAX_WIDTH_PX,
    DEFAULT_READER_OPEN_MODE,
    MAX_READER_BODY_FONT_SIZE_PX,
    MAX_READER_CONTENT_MAX_WIDTH_PX,
    MIN_READER_BODY_FONT_SIZE_PX,
    MIN_READER_CONTENT_MAX_WIDTH_PX,
    READER_BODY_FONT_SIZE_STEP_PX,
    READER_CONTENT_MAX_WIDTH_STEP_PX,
    type AppSettings,
    type ReaderSettingsPatch,
} from '../../../core/settings/types';
import {
    createDefaultCommentTemplate,
    type CommentTemplateSegment,
    type ReaderCommentExportSettings,
} from '../../../core/settings/readerCommentExport';
import { normalizeReaderBodyFontSizePx, normalizeReaderContentMaxWidthPx } from '../../../core/settings/migrations';
import { buildCommentsExport, normalizeCommentTemplate, normalizeReaderCommentExportSettings } from '../../../services/reader/commentExport';
import { minusIcon, plusIcon, settingsIcon } from '../../../assets/icons';
import { createIcon } from '../components/Icon';
import { t } from '../components/i18n';
import type { ModalHost } from '../components/ModalHost';
import { getDefaultSurfaceMotionProfile, SurfaceSession } from '../components/SurfaceRuntime';
import { getDeepActiveElement } from '../components/surfaceFocusLifecycle';
import { createReaderSettingsDialogShell } from './ReaderSettingsDialogShell';
import { ReaderCommentTemplateSettingsPopover } from './ReaderCommentTemplateSettingsPopover';

type OpenParams = {
    parent: HTMLElement;
    opener?: HTMLElement;
    modalHost: ModalHost;
    settings: AppSettings['reader'];
    onChange: (patch: ReaderSettingsPatch) => Promise<void> | void;
    onPreview: (patch: ReaderSettingsPatch) => void;
    onError?: (error: unknown) => void;
    onOpenPromptManager?: (anchor: HTMLElement) => Promise<void> | void;
    onClose?: () => void;
};

export class ReaderSettingsPopover {
    private rootEl: HTMLElement | null = null;
    private session: SurfaceSession | null = null;
    private params: OpenParams | null = null;
    private settings: AppSettings['reader'] | null = null;
    private resizeCleanup: (() => void) | null = null;
    private readonly templateSettingsPopover = new ReaderCommentTemplateSettingsPopover();

    isOpen(): boolean {
        return Boolean(this.rootEl);
    }

    close(): void {
        this.resizeCleanup?.();
        this.resizeCleanup = null;
        this.templateSettingsPopover.close();
        if (!this.rootEl) return;
        this.rootEl.remove();
        this.rootEl = null;
        this.session?.clearEscapeScope();
        this.session?.restoreFocus(document);
        this.session?.destroy();
        this.session = null;
        this.params = null;
        this.settings = null;
    }

    open(params: OpenParams): void {
        this.close();
        this.params = params;
        this.settings = this.cloneSettings(params.settings);

        const shell = createReaderSettingsDialogShell({
            parent: params.parent,
            title: t('readerSettingsLabel'),
            closeLabel: t('btnClose'),
            panelClassNames: ['reader-settings-popover--display'],
        });
        this.rootEl = shell.layer;
        this.reposition();
        const onResize = () => this.reposition();
        window.addEventListener('resize', onResize);
        this.resizeCleanup = () => window.removeEventListener('resize', onResize);
        shell.panel.dataset.aimdSurfaceProfile = 'anchored';
        shell.panel.setAttribute('aria-modal', 'false');
        shell.title.textContent = '';
        const titleIcon = document.createElement('span');
        titleIcon.className = 'reader-settings-dialog__title-icon';
        titleIcon.appendChild(createIcon(settingsIcon));
        const titleText = document.createElement('span');
        titleText.textContent = t('readerSettingsLabel');
        shell.title.append(titleIcon, titleText);

        const close = () => {
            this.close();
            params.onClose?.();
        };
        shell.closeButton.addEventListener('click', close);

        const session = new SurfaceSession({
            profile: 'anchored',
            motionProfile: getDefaultSurfaceMotionProfile('anchored'),
        });
        this.session = session;
        session.captureFocus(params.opener);
        session.syncOutsideDismiss({ eventTarget: document, roots: () => [shell.panel, params.opener], onDismiss: close });
        session.syncEscapeScope({
            root: shell.panel,
            trapTabWithin: shell.panel,
            ignoreEscapeWhileComposing: true,
            onEscape: close,
        });

        this.render(shell.body, shell.footer);
        session.scheduleInitialFocus({ surface: shell.panel, selectors: ['[data-action="close"]'] });
    }

    updateSettings(settings: AppSettings['reader']): void {
        this.settings = this.cloneSettings(settings);
        if (!this.rootEl) return;
        const body = this.rootEl.querySelector<HTMLElement>('.dialog-body--reader-settings');
        const footer = this.rootEl.querySelector<HTMLElement>('.panel-footer--reader-settings');
        if (body) {
            // The rows have a fixed order. Preserve the control focused at refresh
            // time, including when focus moved while a write was pending.
            const controls = () => Array.from(body.querySelectorAll<HTMLElement>('button,input,select,summary'));
            const active = getDeepActiveElement(body.ownerDocument);
            const focused = active ? controls().indexOf(active) : -1;
            const scrollTop = body.scrollTop;
            this.render(body, footer ?? undefined);
            body.scrollTop = scrollTop;
            if (focused >= 0) controls()[focused]?.focus({ preventScroll: true });
        }
    }

    reposition(): void {
        if (!this.rootEl || !this.params) return;
        const reader = this.params.parent.querySelector<HTMLElement>('.panel-window--reader');
        const opener = this.params.parent.querySelector<HTMLElement>('[data-action="reader-settings"]')
            ?? this.params.opener;
        if (!reader || !opener) return;
        if (opener !== this.params.opener) {
            this.params.opener = opener;
            this.session?.captureFocus(opener);
        }
        const readerRect = reader.getBoundingClientRect();
        const openerRect = opener.getBoundingClientRect();
        const headerBottom = reader.querySelector<HTMLElement>('.panel-header')?.getBoundingClientRect().bottom
            ?? openerRect.bottom;
        const view = reader.ownerDocument.defaultView;
        if (!view) return;
        this.rootEl.style.setProperty('--_reader-settings-top', `${headerBottom}px`);
        this.rootEl.style.setProperty('--_reader-settings-right', `${Math.max(0, view.innerWidth - readerRect.right)}px`);
        this.rootEl.style.setProperty('--_reader-settings-bottom', `${Math.max(0, view.innerHeight - readerRect.bottom)}px`);
    }

    private render(body: HTMLElement, footer?: HTMLElement): void {
        const settings = this.settings;
        if (!settings) return;
        const moreOpen = body.querySelector<HTMLDetailsElement>('[data-role="reader-more-settings"]')?.open ?? false;
        body.replaceChildren();
        footer?.replaceChildren();
        body.append(
            this.createSectionHeading(t('readerSettingsDisplaySection')),
            this.createReadingStyleRow(settings),
            this.createToggleRow(t('readerShowImagesLabel'), t('readerShowImagesDesc'), settings.showImagesInReader !== false, (checked) => this.applyPatch({ showImagesInReader: checked })),
            this.createFontSizeRow(settings),
            this.createContentWidthRow(settings),
            this.createToggleRow(
                t('renderCodeBlocksLabel'),
                t('renderCodeBlocksDesc'),
                settings.renderCodeInReader,
                (checked) => this.applyPatch({ renderCodeInReader: checked }),
            ),
            this.createToggleRow(
                t('readerOutlineToggleLabel'),
                t('readerOutlineToggleDesc'),
                settings.showOutlineInReader,
                (checked) => this.applyPatch({ showOutlineInReader: checked }),
            ),
        );

        const more = document.createElement('details');
        more.className = 'reader-settings-options';
        more.dataset.role = 'reader-more-settings';
        more.open = moreOpen;
        const summary = document.createElement('summary');
        summary.textContent = t('readerSettingsMore');
        const advanced = document.createElement('div');
        advanced.className = 'reader-settings-options__body';
        advanced.append(
            this.createChoiceRow('reader-open-mode', t('readerDefaultOpenModeLabel'), t('readerDefaultOpenModeDesc'),
                settings.defaultOpenMode, [['fullscreen', t('readerOpenModeFullscreen')], ['panel', t('readerOpenModePanel')]],
                defaultOpenMode => this.applyPatch({ defaultOpenMode })),
            this.createSectionHeading(t('readerSettingsAnnotationsSection')),
            this.createChoiceRow('reader-prompt-position', t('readerPromptPosition'), '',
                settings.commentExport.promptPosition, [['top', t('readerPromptFirst')], ['bottom', t('readerPromptLast')]],
                promptPosition => this.applyPatch({ commentExport: { promptPosition } })),
            this.createChoiceRow('reader-comment-sort', t('readerCommentSortModeLabel'), t('readerCommentSortModeDesc'),
                settings.commentExport.sortMode, [['created', t('readerSortTime')], ['position', t('readerSortPosition')]],
                sortMode => this.applyPatch({ commentExport: { sortMode } })),
            this.createActionRow(
                t('readerCommentPromptListLabel'),
                this.formatPromptSummary(settings.commentExport),
                (anchor) => this.openPromptSettings(anchor),
                t('btnEdit'),
                'reader-settings-prompt-manager',
            ),
            this.createActionRow(
                t('readerCommentTemplateSettingsLabel'),
                this.formatTemplateSummary(settings.commentExport.template),
                (anchor) => this.openTemplateSettings(anchor),
                t('btnEdit'),
                'reader-settings-comment-template',
            ),
            this.createSectionHeading(t('readerSettingsOtherSection')),
            this.createActionRow(
                t('readerDetachedNoticeResetLabel'),
                t('readerDetachedNoticeResetDesc'),
                () => this.applyPatch({ detachedNoticeConfirmed: false }),
                t('btnReset'),
                'reader-settings-detached-notice-reset',
            ),
        );
        more.append(summary, advanced);
        body.appendChild(more);

        footer?.remove();
    }

    private createSectionHeading(label: string): HTMLElement {
        const heading = document.createElement('h3');
        heading.className = 'reader-settings-section-heading';
        heading.textContent = label;
        return heading;
    }

    private createReadingStyleRow(settings: AppSettings['reader']): HTMLElement {
        const row = this.createBaseRow(t('readerReadingStyleLabel'), t('readerReadingStyleDesc'));
        const select = document.createElement('select');
        select.className = 'reader-settings-style-select';
        select.dataset.role = 'reader-reading-style';
        select.setAttribute('aria-label', t('readerReadingStyleLabel'));
        const labels: Record<AppSettings['reader']['readingStyle'], string> = {
            modern: 'readerStyleModern', book: 'readerStyleBook', document: 'readerStyleDocument',
            'solarized-dark': 'readerStyleSolarizedDark', nord: 'readerStyleNord', dracula: 'readerStyleDracula',
        };
        for (const style of READER_READING_STYLES) {
            const option = document.createElement('option');
            option.value = style;
            option.textContent = t(labels[style]);
            select.appendChild(option);
        }
        select.value = normalizeReaderReadingStyle(settings.readingStyle);
        select.addEventListener('change', async () => {
            const root = select.getRootNode();
            const focused = root instanceof ShadowRoot ? root.activeElement === select : document.activeElement === select;
            const surface = this.rootEl;
            let userMovedFocus = false;
            const markInteraction = () => { userMovedFocus = true; };
            surface?.addEventListener('pointerdown', markInteraction, true);
            surface?.addEventListener('keydown', markInteraction, true);
            select.disabled = true;
            try { await this.applyPatch({ readingStyle: normalizeReaderReadingStyle(select.value) }); }
            finally {
                select.disabled = false;
                surface?.removeEventListener('pointerdown', markInteraction, true);
                surface?.removeEventListener('keydown', markInteraction, true);
                if (focused && !userMovedFocus) {
                    this.rootEl?.querySelector<HTMLSelectElement>('[data-role="reader-reading-style"]')?.focus();
                }
            }
        });
        row.appendChild(select);
        return row;
    }

    private createChoiceRow<V extends string>(
        role: string, title: string, description: string, selected: V, options: [V, string][], choose: (value: V) => Promise<void>,
    ): HTMLElement {
        const row = this.createBaseRow(title, description);
        const control = document.createElement('div');
        control.className = 'reader-settings-segmented aimd-material-segmented';
        control.dataset.role = role;
        control.setAttribute('role', 'group');
        control.setAttribute('aria-label', title);
        for (const [value, text] of options) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'reader-settings-segmented__button aimd-material-choice';
            button.dataset.active = selected === value ? '1' : '0';
            button.setAttribute('aria-pressed', String(selected === value));
            button.textContent = text;
            button.addEventListener('click', () => void choose(value));
            control.appendChild(button);
        }
        row.appendChild(control);
        return row;
    }

    private createFontSizeRow(settings: AppSettings['reader']): HTMLElement {
        const row = this.createBaseRow(t('readerBodyFontSizeLabel'), t('readerBodyFontSizeDesc'));
        const control = document.createElement('div');
        control.className = 'reader-settings-stepper aimd-material-segmented';
        const decrease = document.createElement('button');
        decrease.type = 'button';
        decrease.className = 'icon-btn aimd-material-button aimd-material-button--quiet';
        decrease.dataset.action = 'reader-settings-font-decrease';
        decrease.setAttribute('aria-label', t('decreaseFontSize'));
        decrease.appendChild(createIcon(minusIcon));
        const value = document.createElement('span');
        value.className = 'reader-settings-stepper__value';
        value.dataset.role = 'reader-settings-body-font-size-value';
        value.textContent = `${settings.bodyFontSizePx ?? DEFAULT_READER_BODY_FONT_SIZE_PX}px`;
        const increase = document.createElement('button');
        increase.type = 'button';
        increase.className = 'icon-btn aimd-material-button aimd-material-button--quiet';
        increase.dataset.action = 'reader-settings-font-increase';
        increase.setAttribute('aria-label', t('increaseFontSize'));
        increase.appendChild(createIcon(plusIcon));
        decrease.addEventListener('click', () => this.updateBodyFontSize(-READER_BODY_FONT_SIZE_STEP_PX));
        increase.addEventListener('click', () => this.updateBodyFontSize(READER_BODY_FONT_SIZE_STEP_PX));
        control.append(decrease, value, increase);
        row.appendChild(control);
        return row;
    }

    private createContentWidthRow(settings: AppSettings['reader']): HTMLElement {
        const row = this.createBaseRow(t('readerContentWidthLabel'), t('readerContentWidthDesc'));
        const control = document.createElement('div');
        control.className = 'reader-settings-slider-field';
        const input = document.createElement('input');
        input.className = 'reader-settings-slider';
        input.type = 'range';
        input.min = String(MIN_READER_CONTENT_MAX_WIDTH_PX);
        input.max = String(MAX_READER_CONTENT_MAX_WIDTH_PX);
        input.step = String(READER_CONTENT_MAX_WIDTH_STEP_PX);
        input.dataset.role = 'reader-settings-content-width';
        input.setAttribute('aria-label', t('readerContentWidthLabel'));
        const value = document.createElement('span');
        value.className = 'reader-settings-slider__value';
        value.dataset.role = 'reader-settings-content-width-value';
        const syncValue = (nextValue?: number) => {
            const next = nextValue ?? normalizeReaderContentMaxWidthPx(input.value);
            input.value = String(next);
            value.textContent = `${next}px`;
        };
        syncValue(settings.contentMaxWidthPx ?? DEFAULT_READER_CONTENT_MAX_WIDTH_PX);
        input.addEventListener('input', () => {
            const next = normalizeReaderContentMaxWidthPx(input.value);
            value.textContent = `${next}px`;
        });
        input.addEventListener('change', () => {
            const next = normalizeReaderContentMaxWidthPx(input.value);
            syncValue(next);
            void this.applyPatch({ contentMaxWidthPx: next });
        });
        control.append(input, value);
        row.appendChild(control);
        return row;
    }

    private createToggleRow(labelText: string, desc: string, checked: boolean, onChange: (checked: boolean) => void): HTMLElement {
        const row = this.createBaseRow(labelText, desc);
        const label = document.createElement('label');
        label.className = 'reader-settings-toggle';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.setAttribute('aria-label', labelText);
        input.checked = checked;
        input.addEventListener('change', () => onChange(input.checked));
        const knob = document.createElement('span');
        knob.className = 'reader-settings-toggle__track';
        label.append(input, knob);
        row.appendChild(label);
        return row;
    }

    private createActionRow(labelText: string, desc: string, onClick: (anchor: HTMLElement) => void, actionLabel = t('btnEdit'), action?: string): HTMLElement {
        const row = this.createBaseRow(labelText, desc);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'secondary-btn secondary-btn--compact aimd-material-button';
        if (action) button.dataset.action = action;
        button.textContent = actionLabel;
        button.addEventListener('click', () => onClick(button));
        row.appendChild(button);
        return row;
    }

    private createBaseRow(labelText: string, desc: string): HTMLElement {
        const row = document.createElement('div');
        row.className = 'reader-settings-row';
        const info = document.createElement('div');
        info.className = 'reader-settings-row__info';
        const label = document.createElement('strong');
        label.textContent = labelText;
        info.append(label);
        if (desc) {
            const description = document.createElement('p');
            description.textContent = desc;
            info.append(description);
        }
        row.appendChild(info);
        return row;
    }

    private updateBodyFontSize(delta: number): void {
        const current = this.settings?.bodyFontSizePx ?? DEFAULT_READER_BODY_FONT_SIZE_PX;
        const next = normalizeReaderBodyFontSizePx(current + delta);
        if (next < MIN_READER_BODY_FONT_SIZE_PX || next > MAX_READER_BODY_FONT_SIZE_PX) return;
        void this.applyPatch({ bodyFontSizePx: next });
    }

    private async applyPatch(patch: ReaderSettingsPatch): Promise<void> {
        if (!this.params || !this.settings) return;
        const params = this.params;
        const previous = this.settings;
        const next = this.cloneSettings({
            ...previous, ...patch, commentExport: { ...previous.commentExport, ...patch.commentExport },
        });
        if (patch.defaultOpenMode) next.defaultOpenMode = patch.defaultOpenMode === 'panel' ? 'panel' : DEFAULT_READER_OPEN_MODE;
        if (typeof patch.bodyFontSizePx !== 'undefined') next.bodyFontSizePx = normalizeReaderBodyFontSizePx(patch.bodyFontSizePx);
        if (typeof patch.contentMaxWidthPx !== 'undefined') next.contentMaxWidthPx = normalizeReaderContentMaxWidthPx(patch.contentMaxWidthPx);
        this.settings = next;
        params.onPreview(patch);
        try {
            await params.onChange(patch);
            if (this.params === params && this.settings === next) this.updateSettings(next);
        } catch (error) {
            if (this.params !== params) return;
            // A newer preview or the runtime's canonical rollback already owns the controls.
            if (this.settings === next) {
                const rollback = Object.fromEntries(Object.keys(patch).map(key => [key, previous[key as keyof ReaderSettingsPatch]])) as ReaderSettingsPatch;
                params.onPreview(rollback);
                this.updateSettings(previous);
            }
            params.onError?.(error);
        }
    }

    private openPromptSettings(anchor?: HTMLElement): void {
        if (!this.rootEl || !this.params || !this.settings) return;
        if (anchor && this.params.onOpenPromptManager) {
            void this.params.onOpenPromptManager(anchor);
        }
    }

    private openTemplateSettings(opener?: HTMLElement): void {
        if (!this.rootEl || !this.settings) return;
        const current = this.settings.commentExport;
        this.templateSettingsPopover.open({
            parent: this.rootEl,
            opener,
            template: current.template,
            preview: this.buildTemplatePreview(current.template),
            labels: {
                title: t('readerCommentTemplateSettingsLabel'),
                close: t('btnClose'),
                template: t('readerCommentTemplate'),
                templateHint: t('readerCommentTemplateHint'),
                templatePlaceholder: t('readerCommentTemplatePlaceholder'),
                insertPlaceholder: t('readerCommentTemplateInsertPlaceholder'),
                insertSelectedSource: t('readerCommentTemplateInsertSelectedSource'),
                insertUserComment: t('readerCommentTemplateInsertUserComment'),
                tokenSelectedSource: t('readerCommentTemplateTokenSelectedSource'),
                tokenUserComment: t('readerCommentTemplateTokenUserComment'),
                preview: t('readerCommentTemplatePreviewLabel'),
                restoreDefault: t('readerCommentTemplateRestoreDefault'),
                save: t('btnSave'),
                cancel: t('btnCancel'),
                copied: t('btnCopied'),
            },
            onBuildPreview: (template) => this.buildTemplatePreview(template),
            onRestoreDefault: () => createDefaultCommentTemplate(),
            onSave: (template) => {
                void this.applyPatch({ commentExport: { template } });
            },
        });
    }

    private buildTemplatePreview(template: CommentTemplateSegment[]): string {
        const commentExport = this.settings?.commentExport ?? normalizeReaderCommentExportSettings(undefined);
        return buildCommentsExport(
            [
                {
                    id: 'preview-comment-1',
                    itemId: 'preview-item',
                    quoteText: 'quote',
                    sourceMarkdown: '`sample_source()`',
                    comment: 'Needs clarification.',
                    selectors: { textQuote: { exact: '', prefix: '', suffix: '' }, textPosition: { start: 0, end: 0 }, domRange: null, atomicRefs: [] },
                    createdAt: 1,
                    updatedAt: 1,
                },
                {
                    id: 'preview-comment-2',
                    itemId: 'preview-item',
                    quoteText: 'quote',
                    sourceMarkdown: '**another sample**',
                    comment: 'Consider tightening this wording.',
                    selectors: { textQuote: { exact: '', prefix: '', suffix: '' }, textPosition: { start: 0, end: 0 }, domRange: null, atomicRefs: [] },
                    createdAt: 2,
                    updatedAt: 2,
                },
            ],
            {
                userPrompt: commentExport.prompts[0]?.content ?? '',
                promptPosition: commentExport.promptPosition,
                commentTemplate: template,
                sortMode: commentExport.sortMode,
            },
        );
    }

    private formatPromptSummary(commentExport: ReaderCommentExportSettings): string {
        void commentExport;
        return t('readerCommentPromptListDesc');
    }

    private formatTemplateSummary(template: CommentTemplateSegment[]): string {
        const normalized = normalizeCommentTemplate(template)
            .map((segment) => segment.type === 'text' ? segment.value : segment.key === 'selected_source' ? t('readerCommentTemplateTokenSelectedSource') : t('readerCommentTemplateTokenUserComment'))
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
        return normalized || t('readerCommentTemplateSettingsDesc');
    }

    private cloneSettings(settings: AppSettings['reader']): AppSettings['reader'] {
        return {
            selectionToolbar: { ...settings.selectionToolbar },
            renderCodeInReader: Boolean(settings.renderCodeInReader),
            showOutlineInReader: Boolean(settings.showOutlineInReader),
            showImagesInReader: settings.showImagesInReader !== false,
            readingStyle: normalizeReaderReadingStyle(settings.readingStyle),
            persistAnnotations: true,
            defaultOpenMode: settings.defaultOpenMode === 'panel' ? 'panel' : DEFAULT_READER_OPEN_MODE,
            panelSizeRatio: {
                widthRatio: Number.isFinite(settings.panelSizeRatio?.widthRatio) ? settings.panelSizeRatio.widthRatio : 0.72,
                heightRatio: Number.isFinite(settings.panelSizeRatio?.heightRatio) ? settings.panelSizeRatio.heightRatio : 0.82,
            },
            bodyFontSizePx: normalizeReaderBodyFontSizePx(settings.bodyFontSizePx),
            detachedNoticeConfirmed: Boolean(settings.detachedNoticeConfirmed),
            contentMaxWidthPx: normalizeReaderContentMaxWidthPx(settings.contentMaxWidthPx),
            commentExport: normalizeReaderCommentExportSettings(settings.commentExport),
        };
    }

}
