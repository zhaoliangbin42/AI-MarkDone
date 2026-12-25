import { createSettingsFile, mergePortableSettings } from '../../../src/core/settings/portableSettings';
import { version as buildVersion } from '../../../package.json';
import { previewSettingsImport, fingerprintSettings } from '../../../src/services/settings/settingsTransfer';
import '../browserExtensionMock';
import { installHighlightFixture } from '../highlightFixture';

import { DEFAULT_SETTINGS, type SettingsCategory } from '../../../src/core/settings/types';
import { planSetCategory } from '../../../src/services/settings/settingsService';
import type { Bookmark, Folder } from '../../../src/core/bookmarks/types';
import type { SiteAdapter } from '../../../src/drivers/content/adapters/base';
import { createAppearanceSnapshot } from '../../../src/style/appearance';
import { BookmarksPanel } from '../../../src/ui/content/bookmarks/BookmarksPanel';
import { BookmarksPanelController } from '../../../src/ui/content/bookmarks/BookmarksPanelController';
import { setLocale } from '../../../src/ui/content/components/i18n';
import { ChatGPTMessageStepperController } from '../../../src/ui/content/controllers/ChatGPTMessageStepperController';
import {
    installVisualHarnessBridge,
    type VisualHarnessVariant,
} from '../visualHarnessBridge';

// Keep the fixture URL reloadable; conversation identities come from fixture records.

const now = Date.now();
const folders: Folder[] = [
    { path: 'Projects', name: 'Projects', depth: 0, createdAt: now - 30_000, updatedAt: now },
    { path: 'Projects/Research', name: 'Research', depth: 1, createdAt: now - 20_000, updatedAt: now },
    { path: 'Reference', name: 'Reference', depth: 0, createdAt: now - 10_000, updatedAt: now },
];
const bookmarks: Bookmark[] = [
    {
        kind: 'page',
        url: 'https://chatgpt.com/c/12345678-abcd-4abc-8def-1234567890ab',
        urlWithoutProtocol: 'chatgpt.com/c/12345678-abcd-4abc-8def-1234567890ab',
        pageKey: 'fixture-page',
        timestamp: now,
        title: 'Reusable interface architecture and responsive workspace notes',
        platform: 'ChatGPT',
        folderPath: 'Projects/Research',
    },
    ...Array.from({ length: 7 }, (_, index): Bookmark => ({
        kind: 'message',
        url: 'https://chatgpt.com/c/12345678-abcd-4abc-8def-1234567890ab',
        urlWithoutProtocol: 'chatgpt.com/c/12345678-abcd-4abc-8def-1234567890ab',
        position: index + 1,
        messageId: `assistant-${index + 1}`,
        userMessage: `Research question ${index + 1}`,
        aiResponse: `A concise research answer for bookmark ${index + 1}.`,
        timestamp: now - index * 60_000,
        title: index % 2 === 0
            ? `A deliberately long bookmark title that verifies compact workspace wrapping ${index + 1}`
            : `Bookmark ${index + 1}`,
        platform: 'ChatGPT',
        folderPath: index < 4 ? 'Projects/Research' : 'Reference',
    })),
];

let fixtureSettings = structuredClone(DEFAULT_SETTINGS);
let fixtureSettingsRecovery: ReturnType<typeof createSettingsFile> | null = null;
const fixtureSnapshots = Array.from({ length: 6 }, (_, index) => ({
    snapshotId: `visual-snapshot-${index + 1}`,
    name: `AI-MarkDone-Library-2026-10-${String(8 - index).padStart(2, '0')}-research-and-annotations.json`,
    createdAt: `2026-10-${String(8 - index).padStart(2, '0')}T09:30:00.000Z`,
    size: 42_000 + index * 512,
}));
const browserApi = (globalThis as typeof globalThis & { browser: any }).browser;
browserApi.runtime.sendMessage = async (request: { v: number; id: string; type: string; payload?: { category: SettingsCategory; value: unknown; fileText?: string; expectedFingerprint?: string; categories?: string[] } }) => {
    let data: unknown = {};
    switch (request.type) {
        case 'settings:export': data = {file:createSettingsFile(fixtureSettings,'6.0.0')};break;
        case 'settings:previewImport': data = {preview:await previewSettingsImport(fixtureSettings,request.payload?.fileText??'')};break;
        case 'settings:getRecovery': data = {file:fixtureSettingsRecovery};break;
        case 'settings:applyImport': {
            if (new URLSearchParams(window.location.search).get('view')?.startsWith('settings-transfer-')) {
                return { v: request.v, id: request.id, type: request.type, ok: false, error: { code: 'VISUAL_PREVIEW_ONLY', message: 'This visual fixture previews settings without applying them.' } };
            }
            if(request.payload?.expectedFingerprint!==await fingerprintSettings(fixtureSettings))return {v:request.v,id:request.id,type:request.type,ok:false,error:{code:'CONFLICT',message:'CONFLICT'}};
            const preview=await previewSettingsImport(fixtureSettings,request.payload?.fileText??'');fixtureSettingsRecovery=createSettingsFile(fixtureSettings,'6.0.0');fixtureSettings=mergePortableSettings(fixtureSettings,preview.file.settings,request.payload?.categories??[]);data={applied:true};break;
        }
        case 'settings:getAll':
            data = { settings: structuredClone(fixtureSettings),capabilities:{appVersion:buildVersion,settingsVersion:DEFAULT_SETTINGS.version,settingsFileFormatVersion:1,buttonsPreferences:true} };
            break;
        case 'settings:setCategory': {
            const { category, value } = request.payload!;
            fixtureSettings = planSetCategory(fixtureSettings, category, value).next;
            stepper?.setPinnedActions(fixtureSettings.chatgptBehavior.pinnedPageControls);
            data = { category };
            break;
        }
        case 'bookmarks:list':
            data = { bookmarks };
            break;
        case 'bookmarks:folders:list':
            data = { folders, folderPaths: folders.map(({ path }) => path) };
            break;
        case 'bookmarks:storageUsage':
            data = { bytesInUse: 42_000, quotaBytes: 100_000, usedPercentage: 42 };
            break;
        case 'bookmarks:positions':
            data = { positions: [1, 3, 6] };
            break;
        case 'bookmarks:page:status':
            data = { saved: true };
            break;
        case 'bookmarks:uiState:get':
            data = { value: 'Projects/Research' };
            break;
        case 'bookmarks:changelogNotice:get':
            data = { pendingVersion: null, lastShownVersion: null, reason: null, previousVersion: null };
            break;
        case 'cloudBackup:status':
            data = {
                configured: true,
                connected: true,
                accountDisplayName: 'Workspace owner',
                accountEmail: 'workspace@example.com',
                lastBackupAt: new Date(now).toISOString(),
            };
            break;
        case 'cloudBackup:listSnapshots':
            data = { snapshots: fixtureSnapshots };
            break;
        case 'cloudBackup:previewRestore':
            data = {
                snapshot: { snapshotId: fixtureSnapshots[0]!.snapshotId, payloadHash: `sha256:${'a'.repeat(64)}` },
                plan: { bookmarksToUpsert: [{}, {}, {}], duplicateCount: 12, localOnlyCount: 7, conflictCount: 2 },
                library: {
                    bookmarkFolders: { added: 2, duplicate: 1, conflict: 0 },
                    highlights: { added: 18, duplicate: 5, conflict: 2 },
                    annotations: { added: 4, duplicate: 0, conflict: 1 },
                    folders: { added: 1, duplicate: 1, conflict: 0 },
                    conversations: { added: 3, duplicate: 0, conflict: 0 },
                },
            };
            break;
        case 'cloudBackup:applyRestore':
        case 'cloudBackup:deleteSnapshot':
        case 'cloudBackup:backupNow':
            return { v: request.v, id: request.id, type: request.type, ok: false, error: { code: 'VISUAL_PREVIEW_ONLY', message: 'This visual fixture only previews backups; it does not write or delete data.' } };
        default:
            data = {};
    }
    return { v: request.v, id: request.id, type: request.type, ok: true, data };
};
installHighlightFixture();

const conversationRoot = document.querySelector<HTMLElement>('[data-role="conversation-root"]')!;
const user = conversationRoot.querySelector<HTMLElement>('.user-message')!;
const assistant = conversationRoot.querySelector<HTMLElement>('.assistant-message')!;
const content = conversationRoot.querySelector<HTMLElement>('.assistant-content')!;

const adapter = {
    matches: () => true,
    getPlatformId: () => 'chatgpt',
    getThemeDetector: () => ({
        detect: () => 'light' as const,
        getObserveTargets: () => [],
        hasExplicitTheme: () => true,
    }),
    extractUserPrompt: () => user.textContent,
    getMessageSelector: () => '.assistant-message',
    getMessageContentSelector: () => '.assistant-content',
    getActionBarSelector: () => '.official-actions',
    getToolbarAnchorElement: () => null,
    isStreamingMessage: () => false,
    getMessageId: () => 'assistant-1',
    getObserverContainer: () => conversationRoot,
    getConversationGroupRefs: () => [{
        id: 'turn-1',
        assistantRootEl: assistant,
        assistantMessageEl: assistant,
        assistantContentRootEl: content,
        userRootEl: user,
        userPromptText: user.textContent,
        userPromptQuality: 'real',
        barAnchorEl: user,
        groupEls: [user, assistant],
        assistantIndex: 0,
        isStreaming: false,
    }],
} as unknown as SiteAdapter;

const controller = new BookmarksPanelController(adapter);
const panel = new BookmarksPanel(controller, { show: async () => undefined, hide: () => undefined },{renderFormulaPreview:async options=>(await import('../../../src/runtimes/export-renderer/formulaMathJax')).renderFormulaSvgAsset({...options,fontSizePx:options.fontSizePx??36})});
let stepper: ChatGPTMessageStepperController | null = null;
const fixtureParams = new URLSearchParams(window.location.search);
let variant: VisualHarnessVariant = { theme: fixtureParams.get('theme') === 'dark' ? 'dark' : 'light', locale: fixtureParams.get('locale') === 'zh_CN' ? 'zh_CN' : 'en' };

const nextTask = (): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, 0));

async function waitForPanel(): Promise<HTMLElement> {
    for (let attempt = 0; attempt < 100; attempt += 1) {
        const host = document.getElementById('aimd-bookmarks-panel-host');
        if (host?.shadowRoot?.querySelector('.aimd-panel')) return host;
        await nextTask();
    }
    throw new Error('Bookmarks workspace fixture did not mount the production panel.');
}

async function closePanel(): Promise<void> {
    const host = document.getElementById('aimd-bookmarks-panel-host');
    if (!host) return;
    host.removeAttribute('data-aimd-role');
    panel.hide();
    host.shadowRoot?.querySelector<HTMLElement>('.aimd-panel')
        ?.dispatchEvent(new Event('animationend', { bubbles: true }));
    await nextTask();
}

async function openFromPageControl(): Promise<HTMLElement> {
    const button = document.querySelector<HTMLButtonElement>('[data-action="open-bookmarks-panel"]');
    if (!button) throw new Error('Production Bookmarks page-control trigger is unavailable.');
    button.click();
    const host = await waitForPanel();
    host.setAttribute('data-aimd-role', 'bookmarks-workspace');
    return host;
}

async function showSettingsAndCloudBackup(host: HTMLElement): Promise<void> {
    const shadow = host.shadowRoot!;
    shadow.querySelector<HTMLButtonElement>('.tab-btn[data-tab-id="settings"]')?.click();
    await nextTask();
    const cloudBackup = shadow.querySelector<HTMLElement>('[data-role="settings-google-drive-backup-card"]');
    cloudBackup?.scrollIntoView({ block: 'center' });
}

function findWorkflowElement<T extends Element>(root: ShadowRoot, selector: string): T | null {
    const direct = root.querySelector<T>(selector);
    if (direct) return direct;
    for (const element of root.querySelectorAll<HTMLElement>('*')) {
        if (!element.shadowRoot) continue;
        const nested = findWorkflowElement<T>(element.shadowRoot, selector);
        if (nested) return nested;
    }
    return null;
}

async function waitForElement<T extends Element>(root: ShadowRoot, selector: string): Promise<T> {
    for (let attempt = 0; attempt < 100; attempt += 1) {
        const element = findWorkflowElement<T>(root, selector);
        if (element) return element;
        await nextTask();
    }
    throw new Error(`Missing workflow fixture control: ${selector}`);
}

async function showDataWorkflow(host: HTMLElement, view: string): Promise<void> {
    const shadow = host.shadowRoot!;
    shadow.querySelector<HTMLButtonElement>('[data-action="set-bookmarks-tab"][data-tab="settings"]')!.click();
    await nextTask();
    shadow.querySelector<HTMLButtonElement>('.settings-category-navigation [data-category="data"]')!.click();
    await nextTask();
    if (view.startsWith('settings-transfer-')) {
        const transfer = await waitForElement<HTMLElement>(shadow, '[data-role="settings-transfer"]');
        transfer.scrollIntoView({ block: 'center' });
        const transferShadow = transfer.shadowRoot!;
        if (view === 'settings-transfer-preview') {
            const recovery = structuredClone(DEFAULT_SETTINGS);
            recovery.language = 'en';
            recovery.appearance.themeMode = 'dark';
            recovery.reader.bodyFontSizePx = 20;
            recovery.behavior.showWordCount = false;
            fixtureSettingsRecovery = createSettingsFile(recovery, '6.0.0');
            (await waitForElement<HTMLButtonElement>(transferShadow, '[data-action="settingsRestore"]:not(:disabled)')).click();
            await waitForElement(transferShadow, '[data-action="settingsImportConfirm"]');
        } else {
            (await waitForElement<HTMLButtonElement>(transferShadow, '[data-action="settingsExport"]:not(:disabled)')).click();
            await waitForElement(transferShadow, '[data-action="settingsExportConfirm"]');
        }
        return;
    }
    const trigger = view === 'cloud-settings' || view === 'cloud-manager'
        ? '[data-role="cloud-backup-google-drive-settings"]'
        : '[data-role="cloud-backup-google-drive-restore"]';
    (await waitForElement<HTMLButtonElement>(shadow, trigger)).click();
    if (view === 'cloud-manager') {
        const settings = await waitForElement<HTMLElement>(shadow, '.cloud-backup-settings-modal__actions');
        settings.querySelectorAll<HTMLButtonElement>('button')[1]!.click();
        await waitForElement(shadow, '.cloud-backup-manager-item');
    } else if (view === 'cloud-merge') {
        const option = await waitForElement<HTMLElement>(shadow, '.cloud-backup-snapshot-option');
        option.closest('.mock-modal')!.querySelector<HTMLButtonElement>('[data-action="modal-confirm"]')!.click();
        await waitForElement(shadow, '.import-merge-review');
    } else if (view === 'cloud-snapshots') {
        await waitForElement(shadow, '.cloud-backup-snapshot-option');
    } else {
        await waitForElement(shadow, '.cloud-backup-settings-modal__status-card');
    }
}

async function showInfoTab(host: HTMLElement, tabId: 'features' | 'about' | 'feedback' | 'mappamory'): Promise<void> {
    const shadow = host.shadowRoot!;
    shadow.querySelector<HTMLButtonElement>(`.tab-btn[data-tab-id="${tabId}"]`)?.click();
    await nextTask();
    const panel = shadow.querySelector<HTMLElement>(`.${tabId}-panel`);
    if (tabId === 'feedback') {
        panel?.querySelector<HTMLElement>('.community-card')?.scrollIntoView({ block: 'start' });
    } else {
        panel?.scrollTo({ top: 0 });
    }
}

async function applyVariant(next: VisualHarnessVariant): Promise<void> {
    await closePanel();
    stepper?.dispose();
    variant = next;
    document.documentElement.dataset.aimdTheme = next.theme;
    document.documentElement.lang = next.locale === 'zh_CN' ? 'zh-CN' : 'en';
    document.body.dataset.theme = next.theme;
    await setLocale(next.locale);

    const zh = next.locale === 'zh_CN';
    document.querySelector<HTMLElement>('[data-role="fixture-title"]')!.textContent = zh
        ? '管理面板入口'
        : 'Management panel entry';
    document.querySelector<HTMLElement>('[data-role="fixture-description"]')!.textContent = zh
        ? '真实页面控件会打开资料库与设置。'
        : 'The real page control opens Library and Settings.';

    const appearance = createAppearanceSnapshot(next.theme, { accentColor: fixtureParams.get('accent') ?? undefined });
    controller.setAppearance(appearance);
    stepper = new ChatGPTMessageStepperController(adapter, {
        surface: {
            readFrame: () => ({ frameToken: 'fixture', surfaceToken: 'fixture', contentKind: 'ready', document: null, snapshot: null, projectionId: 'fixture', contentToken: 'fixture', obtainedTurns: [], pendingSurfaces: [] }),
            subscribeFrame: (listener) => { listener(); return () => undefined; },
            refreshSurface: () => undefined,
            materialization: {} as any,
        },
        onOpenBookmarksPanel: () => panel.show({tab:'settings'}),
        onTogglePageBookmark: () => ({ ok: true, saved: true }),
        onRefreshPageBookmarkState: () => ({ ok: true, saved: true }),
    });
    stepper.init();
    stepper.setAppearance(appearance);
    stepper.setPageBookmarked(true);

    const host = await openFromPageControl();
    const requestedView = fixtureParams.get('view');
    if (requestedView?.startsWith('cloud-') || requestedView?.startsWith('settings-transfer-')) {
        await showDataWorkflow(host, requestedView);
    } else if (requestedView === 'features') {
        await showInfoTab(host, 'features');
    } else if (requestedView === 'library' || requestedView === 'settings') {
        const tabId = requestedView === 'library' ? 'bookmarks' : 'settings';
        const button = host.shadowRoot?.querySelector<HTMLButtonElement>(`[data-action="set-bookmarks-tab"][data-tab="${tabId}"]`);
        if (!button) throw new Error(`Missing workspace view trigger: ${requestedView}`);
        button.click();
        await nextTask();
        if (button.getAttribute('aria-pressed') !== 'true') throw new Error(`Workspace view did not open: ${requestedView}`);
    } else if (window.innerWidth >= 1200) {
        await showInfoTab(host, next.theme === 'light' ? 'feedback' : 'mappamory');
    } else if (next.locale === 'zh_CN') {
        await showInfoTab(host, next.theme === 'light' ? 'feedback' : 'mappamory');
    } else if (next.theme === 'dark') {
        await showSettingsAndCloudBackup(host);
    }
    if (fixtureParams.get('fullscreen') === '1') {
        host.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="workspace-fullscreen"]')?.click();
        await nextTask();
    }
}

await applyVariant(variant);

installVisualHarnessBridge({
    applyVariant,
    prepareForAudit: async () => {
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    },
    getState: () => ({
        ...variant,
        expectedOpenSurfaces: [{ role: 'bookmarks-workspace', count: 1 }],
        localeEvidence: document.getElementById('aimd-bookmarks-panel-host')?.shadowRoot?.textContent
            ?? document.body.textContent
            ?? '',
    }),
});

window.addEventListener('pagehide', () => {
    stepper?.dispose();
    panel.hide();
}, { once: true });
