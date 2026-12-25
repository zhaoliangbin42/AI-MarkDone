import '../browserExtensionMock';
import './live.css';
import { ChatGPTComposerEditingController } from '../../../src/ui/content/controllers/ChatGPTComposerEditingController';
import type { SiteAdapter } from '../../../src/drivers/content/adapters/base';
import { setContenteditablePlainTextSelection } from '../../../src/core/sending/contenteditable';
import { DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS } from '../../../src/core/settings/types';
import { setLocale } from '../../../src/ui/content/components/i18n';
import { createAppearanceSnapshot } from '../../../src/style/appearance';

const params = new URLSearchParams(location.search);
function numberParam(key: string, fallback: number, max: number): number {
    const value = Number(params.get(key) ?? fallback);
    return Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : fallback;
}

const zh = params.get('locale') !== 'en';
const theme = params.get('theme') === 'dark' ? 'dark' : 'light';
const delay = numberParam('delay', 0, 10000);
const error = params.get('error');
let failOnce = error === 'once';
const text = params.get('text') ?? '';
const caret = numberParam('caret', text.length, text.length);

document.documentElement.lang = zh ? 'zh-CN' : 'en';
document.documentElement.dataset.aimdTheme = theme;
document.body.dataset.theme = theme;
document.body.dataset.formulaLive = '1';
await setLocale(zh ? 'zh_CN' : 'en');

const form = document.createElement('form');
form.id = 'composer-form';
form.addEventListener('submit', event => event.preventDefault());
form.style.setProperty('--composer-bottom', numberParam('bottom', 24, 2000) + 'px');
form.style.setProperty('--composer-height', numberParam('height', 96, 2000) + 'px');
const composer = document.createElement(params.get('editor') === 'textarea' ? 'textarea' : 'div');
composer.id = 'prompt-textarea';
composer.spellcheck = false;
const prompt = zh ? '输入消息' : 'Message';
composer.setAttribute('aria-label', prompt);
if (composer instanceof HTMLTextAreaElement) {
    composer.value = text;
    composer.placeholder = prompt;
} else {
    composer.contentEditable = 'true';
    composer.className = 'ProseMirror';
    composer.setAttribute('role', 'textbox');
    composer.setAttribute('aria-multiline', 'true');
    composer.dataset.placeholder = prompt;
    composer.textContent = text;
}
form.appendChild(composer);
document.body.appendChild(form);

const loadRenderer = () => import('../../../src/runtimes/export-renderer/formulaMathJax');
const controller = new ChatGPTComposerEditingController({ getComposerInputElement: () => composer } as SiteAdapter, {
    prewarmFormula: () => { void loadRenderer(); },
    renderFormula: async options => {
        if (delay) await new Promise(resolve => window.setTimeout(resolve, delay));
        if (options.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
        if (failOnce || error === '1' || error === 'invalid') {
            failOnce = false;
            throw Object.assign(new Error('Simulated renderer failure'), {
                code: error === 'invalid' ? 'PROTOCOL_ERROR' : 'HOST_UNAVAILABLE',
            });
        }
        const { renderFormulaSvgAsset } = await loadRenderer();
        return renderFormulaSvgAsset({ ...options, fontSizePx: options.fontSizePx ?? 36 });
    },
    // Keep the normal dispatch and feedback paths without touching the clipboard or disk.
    runFormulaAssetAction: async ({ action }) => {
        document.body.dataset.exportAction = action;
        return { ok: true, status: action.startsWith('copy_') ? 'copied' : 'saved' };
    },
});
controller.setAppearance(createAppearanceSnapshot(theme, { baseFontScale: numberParam('scale', 1, 2) }));
controller.setInputEnhancementSettings({
    ...DEFAULT_CHATGPT_INPUT_ENHANCEMENT_SETTINGS,
    formulaPreview: params.get('preview') !== '0',
    formulaSuggestions: params.get('suggestions') !== '0',
});
if (params.get('actions') === '0') {
    controller.setFormulaAssetActions({ copyPng: false, copySvg: false, copyMathml: false, savePng: false, saveSvg: false });
}
controller.init();
composer.focus();
if (composer instanceof HTMLTextAreaElement) composer.setSelectionRange(caret, caret);
else setContenteditablePlainTextSelection(composer, caret);
document.body.dataset.liveReady = '1';
window.addEventListener('pagehide', () => controller.dispose(), { once: true });
