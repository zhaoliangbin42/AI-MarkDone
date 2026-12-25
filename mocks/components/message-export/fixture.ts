import '../browserExtensionMock';
import type { VisualHarnessVariant } from '../visualHarnessBridge';
import type { ReaderItem } from '../../../src/services/reader/types';
import type { ConversationContentSourceV1, ConversationSnapshotV1 } from '../../../src/contracts/conversationContent';

export async function createMessageExportFixture(previewPdf = false) {
    const [{ SaveMessagesDialog }, { ChatGPTAdapter }, { setLocale }, { getTokenCss }] = await Promise.all([
        import('../../../src/ui/content/export/SaveMessagesDialog'),
        import('../../../src/drivers/content/adapters/sites/chatgpt'),
        import('../../../src/ui/content/components/i18n'),
        import('../../../src/style/tokens'),
    ]);

    const dialog = new SaveMessagesDialog();
    const adapter = new ChatGPTAdapter();
    const role = previewPdf ? 'pdf-export-editor' : 'message-export';
    let variant: VisualHarnessVariant = { theme: 'light', locale: 'en' };
    let rich = true;
    const style = document.createElement('style');
    document.head.append(style);

    function item(): ReaderItem {
        if (previewPdf) return {
            id: 'mock-pdf-message',
            userPrompt: variant.locale === 'zh_CN' ? '将这次实地观察整理成一份简报。' : 'Summarize this field observation for a briefing.',
            content: variant.locale === 'zh_CN'
                ? '## 实地观察\n\n地图标明了记录地点和周边环境。按比例 $r=1/500$ 换算后核对无障碍入口。\n\n![带位置标记的观察地图](/icons/mappamory-record-map-context.png)\n\n### 现场检查\n\n- 确认抵达路线。\n- 记录会合点和回程时间。'
                : '## Field observation\n\nThe map records the site and nearby paths. Use scale $r=1/500$ to check the accessible entrance before the visit.\n\n![Map with the observation marked](/icons/mappamory-record-map-context.png)\n\n### On-site checks\n\n- Confirm the arrival route.\n- Record the meeting point and return time.',
            meta: { platformId: 'chatgpt', assistantMessageId: 'mock-assistant', url: location.href },
        };
        return {
            id: 'mock-rich-message',
            userPrompt: variant.locale === 'zh_CN' ? '比较这两组实验结果，并说明图表。' : 'Compare these results and explain the chart.',
            content: rich ? '## Results\n\nThe response contains a chart.\n\n![Results](aimd-rich:rich-1-example)' : '## Results\n\nA plain Markdown reply.',
            ...(rich ? { richBlocks: [{
                id: 'rich-1-example', kind: 'svg' as const, label: 'Results',
                visualDigest: 'example', fallbackMarkdown: '> [Results]\n> Alpha: 12; Beta: 7',
                source: { kind: 'svg' as const, svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><path d="M0 0L120 80"/></svg>', width: 120, height: 80 },
            }] } : {}),
            meta: { platformId: 'chatgpt', assistantMessageId: 'mock-assistant', url: location.href },
        };
    }

    function contentSource(): ConversationContentSourceV1 {
        const reply = item();
        const snapshot: ConversationSnapshotV1 = {
            schemaVersion: 1,
            document: { key: 'chatgpt:conversation:fixture', platformId: 'chatgpt', conversationId: 'fixture', title: 'Export fixture', canonicalUrl: location.href },
            projectionId: `export-fixture-${rich}`, contentToken: `export-fixture-${rich}-${variant.locale}`,
            coverage: 'complete', historyStatus: 'partial',
            turns: [{
                key: 'fixture-turn', ordinal: 1,
                identity: { turnId: 'fixture-turn', assistantMessageId: 'mock-assistant', userMessageId: 'mock-user' },
                userText: reply.userPrompt, assistantMarkdown: String(reply.content), assistantRichBlocks: reply.richBlocks,
            }],
        };
        const state = { kind: 'ready' as const, document: snapshot.document, snapshot };
        return {
            read: () => state,
            subscribe: listener => { listener(state); return () => undefined; },
            refresh: async () => state,
            isCurrent: token => token === snapshot.contentToken,
        };
    }

    async function open(): Promise<void> {
        const status = document.querySelector<HTMLElement>('[data-role="mock-status"]')!;
        status.textContent = 'Opening…';
        await setLocale(variant.locale);
        style.textContent = `${getTokenCss(variant.theme).replace(/:host/g, ':root')} body{background:var(--aimd-bg-secondary);color:var(--aimd-text-primary)}`;
        document.documentElement.lang = variant.locale === 'zh_CN' ? 'zh-CN' : 'en';
        const opened = await dialog.open(adapter, variant.theme, { conversationContentSource: contentSource() });
        status.textContent = opened ? '' : 'The fixture content source was unavailable.';
        if (!opened) return;
        const host = document.getElementById('aimd-save-messages-dialog-host')!;
        host.setAttribute('data-aimd-role', role);
        host.shadowRoot?.querySelector<HTMLButtonElement>('[data-format="pdf"]')?.click();
        if (previewPdf && host.shadowRoot) {
            const root = host.shadowRoot;
            await new Promise<void>((resolve, reject) => {
                const observer = new MutationObserver(() => {
                    if (!root.querySelector('[data-action="pdf-editor-print"]')) return;
                    window.clearTimeout(timeout);
                    observer.disconnect();
                    resolve();
                });
                const timeout = window.setTimeout(() => {
                    observer.disconnect();
                    reject(new Error('PDF editor fixture did not open'));
                }, 6000);
                observer.observe(root, { childList: true, subtree: true });
                root.querySelector<HTMLButtonElement>('[data-action="edit-pdf-draft"]')?.click();
            });
        }
    }

    document.querySelector('[data-action="open-rich"]')?.addEventListener('click', () => { rich = true; void open(); });
    document.querySelector('[data-action="open-plain"]')?.addEventListener('click', () => { rich = false; void open(); });
    document.querySelector('[data-action="toggle-theme"]')?.addEventListener('click', () => { variant.theme = variant.theme === 'light' ? 'dark' : 'light'; void open(); });
    document.querySelector('[data-action="toggle-locale"]')?.addEventListener('click', () => { variant.locale = variant.locale === 'en' ? 'zh_CN' : 'en'; void open(); });

    return {
        open,
        applyVariant: async (next: VisualHarnessVariant) => { variant = next; rich = true; await open(); },
        prepareForAudit: async () => { await new Promise(resolve => setTimeout(resolve, 40)); },
        getState: () => ({
            ...variant,
            expectedOpenSurfaces: [{ role, count: dialog.isOpen() ? 1 : 0 }],
            localeEvidence: document.getElementById('aimd-save-messages-dialog-host')?.shadowRoot?.textContent ?? '',
        }),
    };
}
