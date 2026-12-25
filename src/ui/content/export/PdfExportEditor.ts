import { externalLinkIcon, fileCodeIcon, sigmaIcon } from '../../../assets/icons';
import { chevronLeftIcon, imageIcon, outlineIcon, xIcon } from '../../../assets/workspaceIcons';
import { getKatexStylesheetHref, hasKatexMarkup } from '../../../core/export/katexAssets';
import type { MarkdownAuthoringEdit } from '../../../core/sending/markdownAuthoring';
import { fitWidePrintFormulas, type PdfPrintPlan } from '../../../drivers/content/export/printPdf';
import type { PdfDraftLayout, PdfExportDraft } from '../../../services/export/saveMessagesFacade';
import { createIcon } from '../components/Icon';
import { t } from '../components/i18n';
import { insertPdfMarkdownBlock, planPdfMarkdownCode, planPdfMarkdownLines, wrapPdfMarkdownText, type PdfMarkdownLineStyle } from './pdfMarkdownEditing';

type EditorOptions = {
    draft: PdfExportDraft;
    onBack(): void;
    onClose(): void;
};

const DEFAULT_LAYOUT: PdfDraftLayout = { theme: 'formal', paperSize: 'a4', marginMm: 20 };
const PREVIEW_DELAY_MS = 150;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_DRAFT_IMAGE_BYTES = 32 * 1024 * 1024;
const IMAGE_EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' } as const;
const DEFAULT_SPLIT = 0.4;
const MIN_PANE_WIDTH = 270;
const SPLIT_KEYBOARD_STEP = 32;

function formatGlyph(path: string): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, part?: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (part) node.className = `pdf-editor__${part}`;
    return node;
}

function action(id: string, label: string, invoke: () => void, options: { icon?: string; primary?: boolean } = {}): HTMLButtonElement {
    const button = element('button');
    button.type = 'button';
    button.dataset.action = `pdf-editor-${id}`;
    button.className = options.icon ? 'icon-btn'
        : `secondary-btn secondary-btn--compact${options.primary ? ' secondary-btn--primary' : ''}`;
    if (options.icon) {
        button.setAttribute('aria-label', label);
        button.title = label;
        button.append(createIcon(options.icon));
    } else {
        button.textContent = label;
    }
    button.addEventListener('click', invoke);
    return button;
}

function readImage(file: Blob, dataUrl = false): Promise<ArrayBuffer | string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(reader.error);
        reader.onabort = () => reject(new Error('Image read cancelled.'));
        reader.onload = () => reader.result === null ? reject(new Error('Image read failed.')) : resolve(reader.result);
        if (dataUrl) reader.readAsDataURL(file);
        else reader.readAsArrayBuffer(file);
    });
}

function rasterMime(bytes: Uint8Array): keyof typeof IMAGE_EXTENSIONS | null {
    if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) return 'image/png';
    if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
    const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
    if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
    if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') return 'image/gif';
    return null;
}

export class PdfExportEditor {
    readonly element = element('section');
    private readonly workspace = element('div', 'workspace');
    private readonly source = element('textarea', 'input');
    private readonly splitter = element('div', 'splitter');
    private readonly previewScroll = element('div', 'preview-scroll');
    private readonly paper = element('div', 'paper');
    private readonly body = element('div');
    private readonly styles = element('style');
    private readonly status = element('p', 'status');
    private readonly fileInput = element('input');
    private readonly settings = element('details', 'settings');
    private readonly printButton: HTMLButtonElement;
    private readonly layout = { ...DEFAULT_LAYOUT };
    private readonly images = new Map<string, string>();
    private readonly formulaSizes = new Map<HTMLElement, string>();
    private readonly resizeObserver: ResizeObserver | null;
    private readonly initialMarkdown: string;
    private previewTimer: ReturnType<typeof setTimeout> | undefined;
    private katexLink: HTMLLinkElement | null = null;
    private printing = false;
    private readingImage = false;
    private composing = false;
    private disposed = false;
    private imageBytes = 0;
    private split = DEFAULT_SPLIT;
    private drag: { pointerId: number; x: number; width: number; available: number; minimum: number; direction: number } | null = null;

    constructor(private readonly options: EditorOptions) {
        this.element.className = 'panel-window panel-window--pdf-editor';
        this.element.setAttribute('role', 'dialog');
        this.element.setAttribute('aria-modal', 'true');
        this.element.setAttribute('aria-label', t('pdfEditorTitle'));

        const toolbar = element('header', 'toolbar');
        const heading = element('div', 'heading');
        const title = element('h2');
        title.textContent = t('pdfEditorTitle');
        this.status.setAttribute('role', 'status');
        this.status.hidden = true;
        heading.append(title, this.status);
        const controls = element('div', 'controls');
        this.printButton = action('print', t('pdfEditorSavePdf'), () => void this.print(), { primary: true });
        controls.append(this.makeSettings(), this.printButton, action('close', t('btnClose'), options.onClose, { icon: xIcon }));
        toolbar.append(action('back', t('btnBack'), options.onBack, { icon: chevronLeftIcon }), heading, controls);

        this.configureSplitter();
        this.workspace.append(this.makeSourcePane(), this.splitter, this.makePreviewPane());
        this.initialMarkdown = this.source.value;
        this.element.append(toolbar, this.makeFormattingTools(), this.workspace, this.fileInput);
        this.element.addEventListener('keydown', this.onKeyDown);
        this.element.addEventListener('click', event => {
            if (event.target instanceof Node && !this.settings.contains(event.target)) this.settings.open = false;
        });

        this.resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
            if (!this.drag) this.syncSplitter();
            this.fitPreview();
            if (!this.drag) this.fitFormulas();
        });
        this.resizeObserver?.observe(this.workspace);
        this.resizeObserver?.observe(this.previewScroll);
        this.renderPreview();
    }

    get isDirty(): boolean {
        return this.source.value !== this.initialMarkdown
            || this.layout.theme !== DEFAULT_LAYOUT.theme || this.layout.paperSize !== DEFAULT_LAYOUT.paperSize
            || this.layout.marginMm !== DEFAULT_LAYOUT.marginMm;
    }

    dispose(): void {
        this.disposed = true;
        this.endResize();
        clearTimeout(this.previewTimer);
        this.resizeObserver?.disconnect();
        this.images.clear();
        this.formulaSizes.clear();
        this.element.remove();
    }

    private makeSettings(): HTMLElement {
        const summary = element('summary');
        summary.className = 'secondary-btn secondary-btn--compact secondary-btn--ghost';
        summary.textContent = t('pdfEditorPageSettings');
        const panel = element('div', 'settings-panel');
        const theme = this.makeSelect('theme', t('pdfEditorTheme'), [
            ['formal', t('pdfEditorThemeFormal')], ['clean', t('pdfEditorThemeClean')], ['notes', t('pdfEditorThemeNotes')],
        ], this.layout.theme, value => { this.layout.theme = value as PdfDraftLayout['theme']; });
        const paper = this.makeSelect('paper', t('pdfEditorPaperSize'), [
            ['a4', 'A4'], ['letter', 'Letter'],
        ], this.layout.paperSize, value => { this.layout.paperSize = value as PdfDraftLayout['paperSize']; });
        const margin = element('input');
        margin.type = 'number';
        margin.dataset.role = 'pdf-editor-margins';
        margin.value = String(this.layout.marginMm);
        margin.min = '8';
        margin.max = '36';
        margin.step = '1';
        margin.addEventListener('input', () => {
            if (!margin.value || !margin.validity.valid || this.printing) return;
            this.layout.marginMm = margin.valueAsNumber;
            this.schedulePreview();
        });
        margin.addEventListener('change', () => {
            margin.value = String(this.layout.marginMm);
        });
        panel.append(theme, paper, this.labeled(t('pdfEditorMarginsMm'), margin));
        this.settings.append(summary, panel);
        return this.settings;
    }

    private makeSelect(role: string, label: string, choices: readonly [string, string][], initial: string, change: (value: string) => void): HTMLElement {
        const select = element('select');
        select.dataset.role = `pdf-editor-${role}`;
        for (const [value, name] of choices) {
            const option = element('option');
            option.value = value;
            option.textContent = name;
            select.append(option);
        }
        select.value = initial;
        select.addEventListener('change', () => {
            if (this.printing) return;
            change(select.value);
            this.schedulePreview();
        });
        return this.labeled(label, select);
    }

    private labeled(label: string, input: HTMLInputElement | HTMLSelectElement): HTMLElement {
        const row = element('label');
        const heading = element('span');
        heading.textContent = label;
        row.append(heading, input);
        return row;
    }

    private makeFormattingTools(): HTMLElement {
        const tools = element('div', 'format-toolbar');
        tools.setAttribute('role', 'group');
        tools.setAttribute('aria-label', t('pdfEditorFormattingTools'));
        const group = (...items: HTMLElement[]) => {
            const node = element('div', 'tool-group');
            node.append(...items);
            tools.append(node);
        };
        const tool = (id: string, label: string, invoke: () => void, icon: string, shortcut?: string) => {
            const button = action(id, t(label), () => { if (!this.printing && !this.composing) invoke(); }, { icon });
            // Pointer activation leaves the native text selection and undo scope in the editor.
            button.addEventListener('pointerdown', event => {
                if (event.button === 0 && this.source.matches(':focus')) event.preventDefault();
            });
            if (shortcut) button.setAttribute('aria-keyshortcuts', `Control+${shortcut} Meta+${shortcut}`);
            return button;
        };
        const line = (style: PdfMarkdownLineStyle) => this.format((value, range) => planPdfMarkdownLines(value, range, style));
        const history = (command: 'undo' | 'redo') => {
            this.source.focus({ preventScroll: true });
            if (document.execCommand?.(command)) this.schedulePreview();
        };
        group(
            tool('undo', 'pdfEditorUndo', () => history('undo'), formatGlyph('M9 5 4 10l5 5 M4 10h10a5 5 0 0 1 0 10h-2')),
            tool('redo', 'pdfEditorRedo', () => history('redo'), formatGlyph('m15 5 5 5-5 5 M20 10H10a5 5 0 0 0 0 10h2')),
        );
        const level = element('select', 'heading-level');
        level.dataset.role = 'pdf-editor-heading-level';
        level.setAttribute('aria-label', t('pdfEditorHeadingLevel'));
        const headingPlaceholder = new Option(t('pdfEditorHeadingLevel'), '');
        headingPlaceholder.disabled = true;
        level.append(headingPlaceholder, new Option(t('pdfEditorParagraph'), 'paragraph'));
        for (let index = 1; index <= 6; index++) level.append(new Option(t('pdfEditorHeadingOption', String(index)), String(index)));
        level.value = '';
        level.addEventListener('change', () => {
            const style = level.value;
            level.value = '';
            if (style) line(style === 'paragraph' ? style : Number(style));
        });
        group(
            level,
            tool('bold', 'pdfEditorBold', () => this.format((value, range) => wrapPdfMarkdownText(value, range, '**')), formatGlyph('M7 5h6a3.5 3.5 0 0 1 0 7H7V5Zm0 7h7a3.5 3.5 0 0 1 0 7H7v-7Z'), 'B'),
            tool('italic', 'pdfEditorItalic', () => this.format((value, range) => wrapPdfMarkdownText(value, range, '_')), formatGlyph('M19 5h-9 M14 5l-4 14 M14 19H5'), 'I'),
            tool('strike', 'pdfEditorStrike', () => this.format((value, range) => wrapPdfMarkdownText(value, range, '~~')), formatGlyph('M16 6a6 6 0 0 0-4-1c-3 0-5 1-5 3 0 1 1 2 3 3 m4 2c2 1 3 2 3 3 0 2-2 3-5 3a7 7 0 0 1-5-2 M4 12h16')),
            tool('link', 'pdfEditorInsertLink', () => this.insertLink(), externalLinkIcon, 'K'),
        );
        group(
            tool('bullet-list', 'pdfEditorBulletList', () => line('bullet-list'), outlineIcon),
            tool('numbered-list', 'pdfEditorNumberedList', () => line('numbered-list'), formatGlyph('M10 5h10 M10 12h10 M10 19h10 M4 4l1-1v5 M4 11c2-1 3 0 2 2l-2 2h3 M4 18h3l-1 2c2 0 1 2-2 2')),
            tool('task-list', 'pdfEditorTaskList', () => line('task-list'), formatGlyph('m3 5 2 2 4-4 M12 5h8 m-17 7 2 2 4-4 M12 12h8 m-17 7 2 2 4-4 M12 19h8')),
            tool('quote', 'pdfEditorQuote', () => line('quote'), formatGlyph('M10 7c-4 1-5 4-5 9h5v-5H7 M20 7c-4 1-5 4-5 9h5v-5h-3')),
        );
        group(
            tool('inline-code', 'pdfEditorInlineCode', () => this.format((value, range) => planPdfMarkdownCode(value, range, false)), formatGlyph('m8 6-5 6 5 6 m8-12 5 6-5 6 m-3-12-2 12')),
            tool('code-block', 'pdfEditorCodeBlock', () => this.format((value, range) => planPdfMarkdownCode(value, range, true)), fileCodeIcon),
            tool('table', 'pdfEditorTable', () => this.insertTable(), formatGlyph('M4 5h16v14H4z M4 10h16 M4 14h16 M12 5v14')),
            tool('rule', 'pdfEditorRule', () => this.format((value, range) => insertPdfMarkdownBlock(value, { start: range.end, end: range.end }, '---')), formatGlyph('M4 12h16')),
        );
        group(
            tool('inline-math', 'pdfEditorInlineMath', () => this.insertFormula(false), formatGlyph('M13 4v16 m4-14c-2-1-6-1-8 0-3 3 0 5 4 6s6 3 3 6c-2 1-6 1-9-1')),
            tool('block-math', 'pdfEditorBlockMath', () => this.insertFormula(true), sigmaIcon),
            tool('insert-image', 'pdfEditorInsertImage', () => { if (!this.readingImage) this.fileInput.click(); }, imageIcon),
        );
        return tools;
    }

    private makeSourcePane(): HTMLElement {
        const pane = element('section', 'source');
        pane.id = 'aimd-pdf-markdown-pane';
        const header = element('div', 'pane-header');
        const heading = element('h3');
        heading.textContent = t('pdfEditorMarkdown');
        header.append(heading);
        this.source.dataset.role = 'pdf-editor-source';
        this.source.setAttribute('aria-label', t('pdfEditorMarkdown'));
        this.source.value = this.options.draft.markdown;
        this.source.spellcheck = false;
        this.source.autocapitalize = 'off';
        this.source.addEventListener('input', () => this.schedulePreview());
        this.source.addEventListener('compositionstart', () => {
            this.composing = true;
            clearTimeout(this.previewTimer);
        });
        this.source.addEventListener('compositionend', () => {
            this.composing = false;
            this.schedulePreview();
        });
        this.source.addEventListener('paste', event => {
            const file = Array.from(event.clipboardData?.files ?? []).find(item => item.type.startsWith('image/'));
            if (!file) return;
            event.preventDefault();
            void this.addImage(file);
        });
        this.fileInput.type = 'file';
        this.fileInput.accept = Object.keys(IMAGE_EXTENSIONS).join(',');
        this.fileInput.hidden = true;
        this.fileInput.dataset.role = 'pdf-editor-image-input';
        this.fileInput.addEventListener('change', () => {
            const file = this.fileInput.files?.[0];
            this.fileInput.value = '';
            if (file) void this.addImage(file);
        });
        pane.append(header, this.source);
        return pane;
    }

    private makePreviewPane(): HTMLElement {
        const pane = element('section', 'preview');
        const header = element('div', 'pane-header');
        const heading = element('h3');
        heading.textContent = t('pdfEditorPreview');
        const note = element('span', 'mode-note');
        note.textContent = t('pdfEditorPaginationNote');
        header.append(heading, note);
        this.body.id = 'aimd-pdf-export-container';
        this.body.addEventListener('click', event => {
            if (event.target instanceof Element && event.target.closest('a[href]')) event.preventDefault();
        });
        this.paper.append(this.styles, this.body);
        this.previewScroll.dataset.role = 'pdf-editor-preview';
        this.previewScroll.tabIndex = 0;
        this.previewScroll.setAttribute('aria-label', t('pdfEditorPreview'));
        this.previewScroll.append(this.paper);
        pane.append(header, this.previewScroll);
        return pane;
    }

    private configureSplitter(): void {
        const splitter = this.splitter;
        splitter.tabIndex = 0;
        splitter.dataset.role = 'pdf-editor-splitter';
        splitter.setAttribute('role', 'separator');
        splitter.setAttribute('aria-orientation', 'vertical');
        splitter.setAttribute('aria-controls', 'aimd-pdf-markdown-pane');
        splitter.setAttribute('aria-label', t('pdfEditorMarkdown'));
        splitter.setAttribute('aria-valuemin', '0');
        splitter.setAttribute('aria-valuemax', '100');
        splitter.setAttribute('aria-valuenow', String(DEFAULT_SPLIT * 100));

        splitter.addEventListener('pointerdown', event => {
            if (event.button !== 0 || this.drag || event.isPrimary === false) return;
            const metrics = this.splitMetrics();
            if (!metrics) return;
            event.preventDefault();
            splitter.focus({ preventScroll: true });
            this.drag = { pointerId: event.pointerId, x: event.clientX, ...metrics };
            this.workspace.setAttribute('data-resizing', '');
            try {
                splitter.setPointerCapture?.(event.pointerId);
            } catch {
                this.endResize();
            }
        });
        splitter.addEventListener('pointermove', event => {
            const drag = this.drag;
            if (!drag || drag.pointerId !== event.pointerId) return;
            this.applySplit(drag.width + (event.clientX - drag.x) * drag.direction, drag.available, drag.minimum);
        });
        for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
            splitter.addEventListener(eventName, event => {
                if (this.drag?.pointerId === event.pointerId) this.endResize();
            });
        }
        splitter.addEventListener('dblclick', () => {
            this.split = DEFAULT_SPLIT;
            this.syncSplitter();
        });
        splitter.addEventListener('keydown', event => {
            const drag = this.drag;
            if (drag && event.key === 'Escape') {
                this.endResize();
                this.applySplit(drag.width, drag.available, drag.minimum);
                event.preventDefault();
                event.stopPropagation();
                return;
            }
            if (event.altKey || event.ctrlKey || event.metaKey || this.drag) return;
            const metrics = this.splitMetrics();
            if (!metrics) return;
            const { width, available, minimum, direction } = metrics;
            switch (event.key) {
                case 'ArrowLeft': this.applySplit(width - SPLIT_KEYBOARD_STEP * direction, available, minimum); break;
                case 'ArrowRight': this.applySplit(width + SPLIT_KEYBOARD_STEP * direction, available, minimum); break;
                case 'Home': this.applySplit(minimum, available, minimum); break;
                case 'End': this.applySplit(available - minimum, available, minimum); break;
                default: return;
            }
            event.preventDefault();
            event.stopPropagation();
        });
    }

    private splitMetrics() {
        if (getComputedStyle(this.splitter).display === 'none') return null;
        const width = this.source.parentElement?.offsetWidth ?? 0;
        const available = width + (this.previewScroll.parentElement?.offsetWidth ?? 0);
        if (!available) return null;
        return {
            width, available,
            minimum: Math.min(MIN_PANE_WIDTH, Math.floor(available / 2)),
            direction: getComputedStyle(this.workspace).direction === 'rtl' ? -1 : 1,
        };
    }

    private applySplit(width: number, available: number, minimum: number, remember = true): void {
        const next = Math.max(minimum, Math.min(available - minimum, Math.round(width)));
        if (remember) this.split = next / available;
        const css = `${next}px`;
        if (this.workspace.style.getPropertyValue('--_pdf-source-width') !== css) {
            this.workspace.style.setProperty('--_pdf-source-width', css);
        }
        this.splitter.setAttribute('aria-valuemin', String(Math.round(100 * minimum / available)));
        this.splitter.setAttribute('aria-valuemax', String(Math.round(100 * (available - minimum) / available)));
        this.splitter.setAttribute('aria-valuenow', String(Math.round(100 * next / available)));
    }

    private syncSplitter(): void {
        const metrics = this.splitMetrics();
        if (metrics) this.applySplit(metrics.available * this.split, metrics.available, metrics.minimum, false);
    }

    private endResize(): void {
        const drag = this.drag;
        this.drag = null;
        this.workspace.removeAttribute('data-resizing');
        if (drag && this.splitter.hasPointerCapture?.(drag.pointerId)) this.splitter.releasePointerCapture(drag.pointerId);
    }

    private schedulePreview(): void {
        clearTimeout(this.previewTimer);
        if (this.composing || this.disposed) return;
        const previousStatus = this.status.textContent;
        this.previewTimer = setTimeout(() => {
            try {
                this.renderPreview();
                if (!this.readingImage && !this.printing && this.status.textContent === previousStatus) this.setStatus('');
            } catch {
                this.setStatus(t('pdfEditorPreviewFailed'));
            }
        }, PREVIEW_DELAY_MS);
    }

    private renderPreview(): PdfPrintPlan {
        const plan = this.options.draft.render(this.source.value, this.layout, this.images);
        const template = element('template');
        template.innerHTML = plan.html;
        const css = Array.from(template.content.querySelectorAll('style'), style => {
            const text = style.textContent ?? '';
            style.remove();
            return text;
        }).join('\n');
        if (this.styles.textContent !== css) this.styles.textContent = css;
        if (!this.katexLink && hasKatexMarkup(plan.html)) {
            this.katexLink = element('link');
            this.katexLink.rel = 'stylesheet';
            this.katexLink.href = getKatexStylesheetHref();
            this.katexLink.addEventListener('load', () => {
                this.fitFormulas();
                void document.fonts?.ready.then(() => this.fitFormulas());
            }, { once: true });
            this.paper.prepend(this.katexLink);
        }
        this.body.id = plan.containerId ?? 'aimd-pdf-export-container';
        this.paper.dataset.paperSize = this.layout.paperSize;
        const imageLabel = plan.imageUnavailableLabel ?? t('pdfImageUnavailable');
        for (const image of template.content.querySelectorAll('img')) {
            image.addEventListener('error', () => {
                const placeholder = element('span');
                placeholder.className = 'pdf-image-unavailable';
                placeholder.textContent = image.alt ? `${imageLabel}: ${image.alt}` : imageLabel;
                image.replaceWith(placeholder);
            }, { once: true });
        }
        const scrollTop = this.previewScroll.scrollTop;
        this.formulaSizes.clear();
        this.body.replaceChildren(template.content);
        this.fitPreview();
        this.fitFormulas();
        this.previewScroll.scrollTop = scrollTop;
        return plan;
    }

    private fitFormulas(): void {
        if (this.katexLink && !this.disposed) fitWidePrintFormulas(this.body, this.formulaSizes);
    }

    private fitPreview(): void {
        const scroll = this.previewScroll;
        if (!scroll.clientWidth) return;
        const style = getComputedStyle(scroll);
        const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
        const paperWidth = (this.layout.paperSize === 'a4' ? 210 : 215.9) * 96 / 25.4;
        const scale = Math.max(0.1, Math.min(1, (scroll.clientWidth - padding) / paperWidth));
        scroll.style.setProperty('--_pdf-preview-scale', String(scale));
    }

    private insertFormula(block: boolean): void {
        if (this.composing || this.printing) return;
        const { selectionStart, selectionEnd, value } = this.source;
        const selected = value.slice(selectionStart, selectionEnd);
        const formula = selected || 'x';
        const prefix = block ? '\n\n$$\n' : '$';
        const suffix = block ? '\n$$\n\n' : '$';
        this.insertText(prefix + formula + suffix);
        if (!selected) this.source.setSelectionRange(selectionStart + prefix.length, selectionStart + prefix.length + formula.length);
    }

    private format(plan: (value: string, range: { start: number; end: number }) => MarkdownAuthoringEdit | null): void {
        if (this.composing || this.printing) return;
        const result = plan(this.source.value, { start: this.source.selectionStart, end: this.source.selectionEnd });
        if (result) this.replaceText(result);
    }

    private insertLink(): void {
        this.format((value, range) => {
            const selected = value.slice(range.start, range.end);
            const label = (selected || t('pdfEditorLinkText'))
                .replace(/[\r\n]+/g, ' ')
                .replace(/[\[\]\\]/g, '\\$&');
            const address = 'https://';
            const start = range.start + (selected ? label.length + 3 : 1);
            return {
                ...range,
                replacement: `[${label}](${address})`,
                selectionStart: start, selectionEnd: start + (selected ? address.length : label.length),
            };
        });
    }

    private insertTable(): void {
        this.format((value, range) => {
            const first = t('pdfEditorTableColumn', '1');
            const second = t('pdfEditorTableColumn', '2');
            return insertPdfMarkdownBlock(value, { start: range.end, end: range.end },
                `| ${first} | ${second} |\n| --- | --- |\n|  |  |`, 2, first.length + 2);
        });
    }

    private insertText(text: string): void {
        const { selectionStart, selectionEnd } = this.source;
        this.replaceText({
            start: selectionStart, end: selectionEnd, replacement: text,
            selectionStart: selectionStart + text.length, selectionEnd: selectionStart + text.length,
        });
    }

    private replaceText(edit: MarkdownAuthoringEdit): void {
        this.source.focus({ preventScroll: true });
        if (this.source.value.slice(edit.start, edit.end) === edit.replacement) return;
        this.source.setSelectionRange(edit.start, edit.end);
        // Insertion through the focused control participates in its native undo history.
        if (!document.execCommand?.(edit.replacement ? 'insertText' : 'delete', false, edit.replacement)) {
            this.source.setRangeText(edit.replacement, edit.start, edit.end, 'end');
        }
        this.source.setSelectionRange(edit.selectionStart, edit.selectionEnd);
        this.schedulePreview();
    }

    private async addImage(file: File): Promise<void> {
        if (this.printing || this.readingImage || this.disposed || this.composing) return;
        if (!file.size || file.size > MAX_IMAGE_BYTES) {
            this.setStatus(t('pdfEditorImageInvalid'));
            return;
        }
        if (this.imageBytes + file.size > MAX_DRAFT_IMAGE_BYTES) {
            this.setStatus(t('pdfEditorImageBudget'));
            return;
        }
        const { value, selectionStart, selectionEnd } = this.source;
        this.readingImage = true;
        this.printButton.disabled = true;
        this.setStatus(t('pdfEditorImageLoading'));
        try {
            const mime = rasterMime(new Uint8Array(await readImage(file.slice(0, 12)) as ArrayBuffer));
            if (!mime) throw new Error('Unsupported image.');
            const url = await readImage(new Blob([file], { type: mime }), true) as string;
            if (this.disposed) return;
            // File reads yield to typing and IME. Never replace a newer selection or charge it to the image budget.
            if (this.composing || this.source.value !== value
                || this.source.selectionStart !== selectionStart || this.source.selectionEnd !== selectionEnd) {
                this.setStatus(t('pdfEditorImageDraftChanged'));
                return;
            }
            const name = `assets/added-${this.images.size + 1}.${IMAGE_EXTENSIONS[mime]}`;
            this.images.set(name, url);
            this.imageBytes += file.size;
            const label = file.name.replace(/\.[^.]*$/, '').replace(/[\\[\]\r\n]/g, ' ').trim();
            const before = this.source.value.slice(0, this.source.selectionStart);
            const after = this.source.value.slice(this.source.selectionEnd);
            const prefix = before && !before.endsWith('\n\n') ? before.endsWith('\n') ? '\n' : '\n\n' : '';
            const suffix = after && !after.startsWith('\n\n') ? after.startsWith('\n') ? '\n' : '\n\n' : '';
            this.insertText(`${prefix}![${label}](${name})${suffix}`);
            this.setStatus('');
        } catch {
            if (!this.disposed) this.setStatus(t('pdfEditorImageInvalid'));
        } finally {
            this.readingImage = false;
            if (!this.disposed) this.printButton.disabled = false;
        }
    }

    private onKeyDown = (event: KeyboardEvent): void => {
        if (event.defaultPrevented) return;
        if (event.isComposing || this.composing) {
            if (event.key === 'Escape') event.stopImmediatePropagation();
            return;
        }
        if (event.key === 'Escape' && this.settings.open) {
            event.preventDefault();
            event.stopImmediatePropagation();
            this.settings.open = false;
            this.settings.querySelector('summary')?.focus();
            return;
        }
        if (event.altKey || event.shiftKey || !(event.metaKey || event.ctrlKey)) return;
        const key = event.key.toLowerCase();
        if (key === 'p') {
            event.preventDefault();
            void this.print();
        } else if (event.target === this.source) {
            if (key === 'b') this.format((value, range) => wrapPdfMarkdownText(value, range, '**'));
            else if (key === 'i') this.format((value, range) => wrapPdfMarkdownText(value, range, '_'));
            else if (key === 'k') this.insertLink();
            else return;
            event.preventDefault();
        }
    };

    private async print(): Promise<void> {
        if (this.printing || this.readingImage || this.composing || this.disposed) return;
        clearTimeout(this.previewTimer);
        this.printing = true;
        this.printButton.disabled = true;
        this.setStatus(t('pdfEditorPreparingPrint'));
        try {
            await this.options.draft.print(this.renderPreview());
            if (!this.disposed) this.setStatus('');
        } catch {
            if (!this.disposed) this.setStatus(t('messageExportFailed'));
        } finally {
            this.printing = false;
            if (!this.disposed) this.printButton.disabled = false;
        }
    }

    private setStatus(message: string): void {
        this.status.textContent = message;
        this.status.hidden = !message;
    }
}
