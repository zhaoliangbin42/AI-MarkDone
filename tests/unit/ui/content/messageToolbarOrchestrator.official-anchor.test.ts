import { DEFAULT_SETTINGS } from '@/core/settings/types';
vi.mock('@/utils/toast',()=>({showToast:vi.fn()}));
import { showToast } from '@/utils/toast';
import { ChatGPTAdapter } from '@/drivers/content/adapters/sites/chatgpt';
vi.mock('@/drivers/content/clipboard/clipboard', () => ({ copyTextToClipboard: vi.fn(async () => true) }));
import { copyTextToClipboard } from '@/drivers/content/clipboard/clipboard';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConversationContentStateV1 } from '@/contracts/conversationContent';
import type { MessageMetadataSource } from '@/contracts/messageMetadata';
import { SiteAdapter, type ThemeDetector } from '@/drivers/content/adapters/base';
import { ChatGPTConversationSurface } from '@/drivers/content/chatgpt/ChatGPTConversationSurface';
import { MessageToolbarOrchestrator } from '@/ui/content/controllers/MessageToolbarOrchestrator';
import { ChatGPTDirectoryRail } from '@/ui/content/chatgptDirectory/ChatGPTDirectoryRail';
import { SaveMessagesDialog } from '@/ui/content/export/SaveMessagesDialog';
import { WordCounter } from '@/core/text/wordCounter';
import { setLocale, t } from '@/ui/content/components/i18n';
import * as messageCopy from '@/services/copy/copy-markdown';
import * as turnCopy from '@/services/copy/copy-turn-markdown';
import { richSvgBlock } from '../../../helpers/richContentFixtures';
import {
    createConversationContentSource,
    readyConversationState,
} from '../../../helpers/chatgptContentFixtures';

const detector: ThemeDetector = {
    detect: () => 'light',
    getObserveTargets: () => [],
    hasExplicitTheme: () => true,
};

class FakeOfficialToolbarAdapter extends SiteAdapter {
    private streaming = false;

    matches(): boolean { return true; }
    getPlatformId(): string { return 'chatgpt'; }
    getThemeDetector(): ThemeDetector { return detector; }
    extractUserPrompt(): string | null { return 'Prompt'; }
    getMessageSelector(): string { return '.assistant-message'; }
    getMessageContentSelector(): string { return '.content'; }
    getActionBarSelector(): string { return '.official-toolbar'; }
    getToolbarAnchorElement(messageElement: HTMLElement): HTMLElement | null {
        const actionBar = messageElement.querySelector('.official-toolbar');
        return actionBar instanceof HTMLElement ? actionBar : null;
    }
    injectToolbar(messageElement: HTMLElement, toolbarHost: HTMLElement): boolean {
        const anchor = this.getToolbarAnchorElement(messageElement);
        if (!anchor) return false;
        anchor.appendChild(toolbarHost);
        return true;
    }
    isStreamingMessage(): boolean { return this.streaming; }
    getMessageId(messageElement: HTMLElement): string | null {
        return messageElement.getAttribute('data-message-id');
    }
    getObserverContainer(): HTMLElement | null { return document.body; }
    setStreaming(streaming: boolean): void { this.streaming = streaming; }
}

const SNAPSHOT = {
    conversationId: 'conv-1',
    revision: 1,
    rounds: [{
        id: 'round-1',
        position: 1,
        userPrompt: 'Prompt',
        assistantContent: 'First complete answer',
        preview: 'Prompt',
        messageId: 'm1',
        userMessageId: 'u1',
        assistantMessageId: 'm1',
    }],
};

const TWO_TURN_SNAPSHOT = {
    ...SNAPSHOT,
    revision: 2,
    rounds: [
        ...SNAPSHOT.rounds,
        {
            id: 'round-2',
            position: 2,
            userPrompt: 'Second prompt',
            assistantContent: 'Second complete answer',
            preview: 'Second prompt',
            messageId: 'm2',
            userMessageId: 'u2',
            assistantMessageId: 'm2',
        },
    ],
};

type Harness = {
    adapter: SiteAdapter;
    source: ReturnType<typeof createConversationContentSource>;
    surface: ChatGPTConversationSurface;
    orchestrator: MessageToolbarOrchestrator;
};

const harnesses = new Set<Harness>();

function renderTurn(options: { officialToolbar?: boolean; stopButton?: boolean } = {}): void {
    document.body.innerHTML = `
      <main>
        <article data-turn="user" data-turn-id="round-1">
          <div data-message-author-role="user" data-message-id="u1">Prompt</div>
        </article>
        <article data-turn="assistant" data-turn-id="assistant-turn-1">
          <div class="assistant-message" data-message-author-role="assistant" data-message-id="m1">
            <div class="content">First complete answer</div>
            ${options.officialToolbar === false ? '' : '<div class="official-toolbar"><button data-testid="copy-turn-action-button">Copy</button></div>'}
          </div>
        </article>
      </main>
      ${options.stopButton ? '<button data-testid="stop-button">Stop</button>' : ''}
    `;
}

function renderTwoTurns(): void {
    document.body.innerHTML = `
      <main>
        <article data-turn="user" data-turn-id="round-1">
          <div data-message-author-role="user" data-message-id="u1">First prompt</div>
        </article>
        <article data-turn="assistant" data-turn-id="assistant-turn-1">
          <div class="assistant-message" data-message-author-role="assistant" data-message-id="m1">
            <div class="content">First complete answer</div>
            <div class="official-toolbar"><button data-testid="copy-turn-action-button">Copy 1</button></div>
          </div>
        </article>
        <article data-turn="user" data-turn-id="round-2">
          <div data-message-author-role="user" data-message-id="u2">Second prompt</div>
        </article>
        <article data-turn="assistant" data-turn-id="assistant-turn-2">
          <div class="assistant-message" data-message-author-role="assistant" data-message-id="m2">
            <div class="content">Second complete answer</div>
            <div class="official-toolbar"><button data-testid="copy-turn-action-button">Copy 2</button></div>
          </div>
        </article>
      </main>
    `;
}

function createHarness(initial?: ConversationContentStateV1, messageMetadata?: MessageMetadataSource) {
    const adapter = new FakeOfficialToolbarAdapter();
    const source = createConversationContentSource(initial ?? SNAPSHOT);
    const surface = new ChatGPTConversationSurface({ adapter, content: source });
    const orchestrator = new MessageToolbarOrchestrator(adapter, {
        readerPanel: { setTheme() {}, show: async () => undefined } as any,
        conversationContentSource: source,
        conversationMaterialization: surface.materialization,
        conversationSurface: surface,
        messageMetadata,
    });
    const harness = { adapter, source, surface, orchestrator };
    harnesses.add(harness);
    return harness;
}

function toolbarHosts(): NodeListOf<HTMLElement> {
    return document.querySelectorAll<HTMLElement>('[data-aimd-role="message-toolbar"]');
}

function clickPromptReplyHoverAction(): void {
    const shadow = toolbarHosts()[0].shadowRoot!;
    shadow.querySelector<HTMLButtonElement>('[data-action="toggle-capsule"]')!.click();
    expect(shadow.querySelector('[data-action="copy_prompt_reply"]')).toBeNull();
    shadow.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!.focus();
    const lower = document.querySelector('.aimd-toolbar-hover-action-host')!.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="copy_prompt_reply"]')!;
    expect(lower.closest<HTMLElement>('[data-role="toolbar-hover-actions"]')!.dataset.placement).toBe('bottom');
    lower.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
    lower.click();
}

describe('MessageToolbarOrchestrator Surface-driven official toolbar lifecycle', () => {
    it('mounts the observed search-unit shape when its official row belongs directly to the turn', async () => {
        document.body.innerHTML = `<main><div data-content-search-turn-key="fallback-turn-0">
            <div data-chatgpt-search-unit-key="fallback-turn-0:0:user" data-chatgpt-search-message-ids="u1">Prompt</div>
            <div class="reply-wrapper"><div data-chatgpt-search-unit-key="fallback-turn-0:2:assistant" data-chatgpt-search-message-ids="m1 m1"><div data-markdown-text-style="assistant-message">Complete answer</div></div></div>
            <div class="turn-action-controls"><button aria-label="Copy">Copy</button></div>
        </div></main>`;
        const adapter = new ChatGPTAdapter();
        const source = createConversationContentSource({ kind: 'syncing', document: readyConversationState(SNAPSHOT).document, snapshot: null });
        const surface = new ChatGPTConversationSurface({ adapter, content: source });
        const readerPanel = { setTheme() {}, show: vi.fn(async () => undefined) };
        const orchestrator = new MessageToolbarOrchestrator(adapter, {
            readerPanel: readerPanel as any, conversationContentSource: source,
            conversationMaterialization: surface.materialization, conversationSurface: surface,
        });
        harnesses.add({ adapter, source, surface, orchestrator });
        orchestrator.init();
        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));
        expect(document.querySelector('.turn-action-controls')!.contains(toolbarHosts()[0]!)).toBe(true);
        const shadow = toolbarHosts()[0]!.shadowRoot!;
        shadow.querySelector<HTMLButtonElement>('[data-action="toggle-capsule"]')!.click();
        const reader = shadow.querySelector<HTMLButtonElement>('[data-action="reader"]')!;
        reader.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        reader.click();
        await vi.waitFor(() => expect(readerPanel.show).toHaveBeenCalledOnce());
    });

    it('repairs a connected toolbar moved out of its official action row', async () => {
        renderTurn();
        const { orchestrator } = createHarness();
        orchestrator.init();
        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));
        const anchor = document.querySelector('.official-toolbar')!;
        document.body.append(toolbarHosts()[0]!);
        await vi.waitFor(() => expect(anchor.querySelectorAll('[data-aimd-role="message-toolbar"]')).toHaveLength(1));
        expect(toolbarHosts()).toHaveLength(1);
        expect(document.querySelectorAll('[data-testid="copy-turn-action-button"]')).toHaveLength(1);
    });

    it('rebinds action closures when the message is replaced but its official row survives', async () => {
        document.body.innerHTML = `<main><article data-turn="user" data-turn-id="round-1"><div data-message-author-role="user" data-message-id="u1">Prompt</div></article>
            <article data-turn="assistant" data-turn-id="assistant-turn-1"><div data-message-author-role="assistant" data-message-id="m1"><div class="markdown prose">Old body</div></div>
            <div class="z-0 flex"><button data-testid="copy-turn-action-button">Copy</button></div></article></main>`;
        const adapter = new ChatGPTAdapter();
        const source = createConversationContentSource({ kind: 'syncing', document: readyConversationState(SNAPSHOT).document, snapshot: null });
        const surface = new ChatGPTConversationSurface({ adapter, content: source });
        const orchestrator = new MessageToolbarOrchestrator(adapter, {
            readerPanel: { setTheme() {}, show: async () => undefined } as any,
            conversationContentSource: source, conversationMaterialization: surface.materialization, conversationSurface: surface,
        });
        harnesses.add({ adapter, source, surface, orchestrator });
        orchestrator.init();
        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));
        const oldBody = document.querySelector<HTMLElement>('[data-message-id="m1"]')!;
        const newBody = oldBody.cloneNode(true) as HTMLElement;
        newBody.querySelector('.markdown')!.textContent = 'Current replacement body';
        oldBody.replaceWith(newBody);
        await Promise.resolve();
        await Promise.resolve();
        vi.mocked(copyTextToClipboard).mockClear();
        const shadow = toolbarHosts()[0]!.shadowRoot!;
        shadow.querySelector<HTMLButtonElement>('[data-action="toggle-capsule"]')!.click();
        const copy = shadow.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!;
        copy.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        copy.click();
        await vi.waitFor(() => expect(copyTextToClipboard).toHaveBeenCalledOnce());
        expect(vi.mocked(copyTextToClipboard).mock.calls[0]![0]).toContain('Current replacement body');
        expect(toolbarHosts()).toHaveLength(1);
    });

    it('refreshes locale text without replacing toolbar nodes, focus or expanded actions', async () => {
        vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => ({
            btnCopy: { message: url.includes('zh_CN') ? '复制' : 'Copy' },
            messageActions: { message: url.includes('zh_CN') ? '消息操作' : 'Message actions' },
            messageCharacterCount: { message: url.includes('zh_CN') ? '$1 字符' : '$1 Chars' },
        }) })));
        try {
            await setLocale('en');
            renderTurn();
            const { orchestrator } = createHarness();
            orchestrator.init();
            await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));
            const host = toolbarHosts()[0]!;
            const shadow = host.shadowRoot!;
            const toggle = shadow.querySelector<HTMLButtonElement>('[data-action="toggle-capsule"]')!;
            toggle.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            toggle.click();
            const copy = shadow.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!;
            copy.focus();
            const count = vi.spyOn(WordCounter.prototype, 'count');
            await setLocale('zh_CN');
            expect(toolbarHosts()[0]).toBe(host);
            expect(shadow.querySelector('[data-action="copy_markdown"]')).toBe(copy);
            expect(shadow.activeElement).toBe(copy);
            expect(toggle.getAttribute('aria-expanded')).toBe('true');
            expect(copy.getAttribute('aria-label')).toBe(t('btnCopy'));
            expect(toggle.getAttribute('aria-label')).toBe(t('messageActions'));
            expect(shadow.querySelector('[data-role="stats"]')!.textContent).toContain('字符');
            expect(count).not.toHaveBeenCalled();
        } finally {
            for (const harness of harnesses) harness.orchestrator.dispose();
            await setLocale('auto');
            vi.unstubAllGlobals();
        }
    });

    it('recounts only the changed body when a different canonical turn is published', async () => {
        renderTwoTurns();
        const count = vi.spyOn(WordCounter.prototype, 'count');
        const { orchestrator, source } = createHarness(TWO_TURN_SNAPSHOT);
        orchestrator.init();
        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(2));
        count.mockClear();
        source.publish({ ...TWO_TURN_SNAPSHOT, revision: 3, rounds: [
            TWO_TURN_SNAPSHOT.rounds[0]!,
            { ...TWO_TURN_SNAPSHOT.rounds[1]!, assistantContent: 'Only this reply changed' },
        ] });
        expect(count.mock.calls.map(call => call[0])).toEqual(['Only this reply changed']);
    });

    it('uses exact Surface frame bindings for mounted toolbar actions and bookmarks', async () => {
        renderTwoTurns();
        const adapter = new FakeOfficialToolbarAdapter();
        const source = createConversationContentSource(TWO_TURN_SNAPSHOT);
        const surface = new ChatGPTConversationSurface({ adapter, content: source });
        const lookup = vi.spyOn(surface.materialization, 'resolveElement');
        const bookmarksController = {
            refreshPositionsForUrl: vi.fn(async () => undefined),
            resolveConversationBookmarkPositions: vi.fn(() => new Set([2])),
        };
        const orchestrator = new MessageToolbarOrchestrator(adapter, {
            conversationContentSource: source,
            conversationMaterialization: surface.materialization,
            conversationSurface: surface,
            bookmarksController: bookmarksController as never,
            bookmarkSaveDialog: {} as never,
        });
        harnesses.add({ adapter, source, surface, orchestrator });
        orchestrator.init();
        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(2));
        const hosts = Array.from(toolbarHosts());
        for (const host of hosts) host.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="toggle-capsule"]')!.click();
        expect(hosts.map(host => host.shadowRoot!.querySelector<HTMLElement>('[data-action="bookmark_toggle"]')?.dataset.active)).toEqual(['0', '1']);
        source.publish({ ...TWO_TURN_SNAPSHOT, revision: 3, rounds: [
            TWO_TURN_SNAPSHOT.rounds[0]!,
            { ...TWO_TURN_SNAPSHOT.rounds[1]!, assistantContent: 'Edited reply' },
        ] });
        expect(Array.from(toolbarHosts())).toEqual(hosts);
        expect(lookup).not.toHaveBeenCalled();
    });

    it('keeps later message actions available when one optional word count fails', async () => {
        renderTwoTurns();
        const originalCount = WordCounter.prototype.count;
        vi.spyOn(WordCounter.prototype, 'count').mockImplementation(function (markdown) {
            if (markdown === 'First complete answer') throw new Error('Count unavailable');
            return originalCount.call(this, markdown);
        });
        const { orchestrator } = createHarness(TWO_TURN_SNAPSHOT);
        orchestrator.init();
        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(2));
        expect(toolbarHosts()[0]!.shadowRoot!.querySelector('[data-role="stats"]')!.textContent).toBe('—');
        const shadow = toolbarHosts()[1]!.shadowRoot!;
        shadow.querySelector<HTMLButtonElement>('[data-action="toggle-capsule"]')!.click();
        const copy = shadow.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!;
        vi.mocked(copyTextToClipboard).mockClear();
        copy.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        copy.click();
        await vi.waitFor(() => expect(copyTextToClipboard).toHaveBeenCalledOnce());
        expect(vi.mocked(copyTextToClipboard).mock.calls[0]![0]).toContain('Second complete answer');
    });

    it('keeps the available count and the clicked reply stable through the real Export button', async () => {
        renderTwoTurns();
        const adapter = new FakeOfficialToolbarAdapter();
        const source = createConversationContentSource({ ...readyConversationState(TWO_TURN_SNAPSHOT).snapshot!, historyStatus: 'partial' });
        const surface = new ChatGPTConversationSurface({ adapter, content: source });
        const dialog = new SaveMessagesDialog();
        const orchestrator = new MessageToolbarOrchestrator(adapter, {
            readerPanel: { setTheme() {}, show: async () => undefined } as any,
            saveMessagesDialog: dialog,
            conversationContentSource: source, conversationMaterialization: surface.materialization, conversationSurface: surface,
        });
        harnesses.add({ adapter, source, surface, orchestrator });
        try {
            orchestrator.setBehaviorFlags({ showSaveMessages: true, pinnedMessageControls: ['export'] });
            orchestrator.init();
            await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(2));
            const button = toolbarHosts()[1]!.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="export"]')!;
            button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            button.click();
            await vi.waitFor(() => expect(dialog.isOpen()).toBe(true));
            const root = document.getElementById('aimd-save-messages-dialog-host')!.shadowRoot!;
            expect(root.querySelector('.counter')?.textContent).toBe('2 available · 1 selected');
            expect(root.querySelector<HTMLElement>('.message-chip[aria-pressed="true"]')!.dataset.index).toBe('1');
            root.querySelector<HTMLButtonElement>('[data-action="select-all-turns"]')!.click();
            expect(root.querySelector('.counter')?.textContent).toBe('2 available · 2 selected');
            // A changed source still ends the old dialog instead of swapping its selected turns.
            source.publish({ ...readyConversationState(SNAPSHOT).snapshot!, historyStatus: 'complete' });
            expect(root.querySelector<HTMLElement>('.panel-window')!.dataset.motionState).toBe('closing');
        } finally {
            dialog.close();
            document.getElementById('aimd-save-messages-dialog-host')?.shadowRoot?.querySelector('.panel-window')?.dispatchEvent(new Event('animationend'));
        }
    });

    it('keeps the current DOM capture sidecar when Export is clicked before pool admission', async () => {
        renderTurn();
        const blocks = [richSvgBlock()];
        const result = { ok: true as const, markdown: '![Diagram](aimd-rich:block-1)', richBlocks: blocks };
        const copyMessage = vi.spyOn(messageCopy, 'copyMarkdownFromMessage').mockReturnValue(result);
        const copyTurn = vi.spyOn(turnCopy, 'copyMarkdownFromTurn').mockReturnValue(result);
        const adapter = new FakeOfficialToolbarAdapter();
        const source = createConversationContentSource({ kind: 'syncing', document: readyConversationState(SNAPSHOT).document, snapshot: null });
        const surface = new ChatGPTConversationSurface({ adapter, content: source });
        const saveMessagesDialog = { open: vi.fn(async () => true), isOpen: () => false, close() {}, setAppearance() {}, setExportSettings() {}, setMarkdownFormulaFormat() {} };
        const orchestrator = new MessageToolbarOrchestrator(adapter, {
            readerPanel: { setTheme() {}, show: async () => undefined } as any,
            saveMessagesDialog: saveMessagesDialog as any,
            conversationContentSource: source, conversationMaterialization: surface.materialization, conversationSurface: surface,
        });
        harnesses.add({ adapter, source, surface, orchestrator });
        try {
            orchestrator.setBehaviorFlags({ showSaveMessages: true, pinnedMessageControls: ['export'] });
            orchestrator.init();
            await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));
            const button = toolbarHosts()[0]!.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="export"]')!;
            expect(button).toBeTruthy();
            button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            button.click();
            await vi.waitFor(() => expect(saveMessagesDialog.open).toHaveBeenCalledWith(
                adapter, expect.any(String), expect.objectContaining({ currentReaderItem: expect.objectContaining({ richBlocks: blocks, content: result.markdown }) }),
            ));
            const updatedBlocks = [richSvgBlock({ visualDigest: 'visual-2', source: { kind: 'svg', svg: '<svg><rect fill="blue"/></svg>' } })];
            const updated = { ok: true as const, markdown: 'Updated ![Diagram](aimd-rich:block-1)', richBlocks: updatedBlocks };
            copyMessage.mockReturnValue(updated);
            copyTurn.mockReturnValue(updated);
            document.querySelector('.content')!.textContent = 'Updated current body';
            button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            button.click();
            await vi.waitFor(() => expect(saveMessagesDialog.open).toHaveBeenCalledTimes(2));
            expect(saveMessagesDialog.open.mock.calls[1]?.[2]?.currentReaderItem).toMatchObject({ richBlocks: updatedBlocks, content: updated.markdown });
        } finally { copyMessage.mockRestore(); copyTurn.mockRestore(); }
    });

    it('shares the published Reader item between Bookmark and Export when DOM normalization differs', async () => {
        renderTurn();
        document.querySelector('.content')!.textContent = 'Visible rendered answer';
        const baseline = readyConversationState(SNAPSHOT);
        const blocks = [richSvgBlock()];
        const markdown = 'Canonical answer ![Diagram](aimd-rich:block-1)';
        const sourceMarkdown = '[Canonical answer](https://example.com/paper) ![Diagram](aimd-rich:block-1)';
        const source = createConversationContentSource({ ...baseline, snapshot: {
            ...baseline.snapshot!, turns: [{
                ...baseline.snapshot!.turns[0]!, assistantMarkdown: markdown,
                assistantSourceMarkdown: sourceMarkdown, assistantRichBlocks: blocks,
            }],
        } });
        const adapter = new FakeOfficialToolbarAdapter();
        const surface = new ChatGPTConversationSurface({ adapter, content: source });
        const bookmarksController = {
            refreshPositionsForUrl: vi.fn(async () => undefined),
            resolveConversationBookmarkPositions: vi.fn(() => new Set<number>()),
            readPositionBookmarkStatus: vi.fn(async () => ({ ok: true, data: { saved: false } })),
            getDefaultFolderPath: () => '/Inbox',
            setPositionBookmarkSaved: vi.fn(async () => ({ ok: true })),
            selectFolder: vi.fn(),
        };
        const bookmarkSaveDialog = {
            open: vi.fn(async (params: Parameters<import('@/ui/content/bookmarks/save/BookmarkSaveDialog').BookmarkSaveDialog['open']>[0]) => {
                const draft = { title: 'Prompt', folderPath: '/Research' };
                expect(await params.onSave?.(draft)).toBeNull();
                return { ok: true as const, ...draft };
            }),
        };
        const saveMessagesDialog = { open: vi.fn(async () => true), isOpen: () => false, close() {} };
        const orchestrator = new MessageToolbarOrchestrator(adapter, {
            readerPanel: { setTheme() {}, show: async () => undefined } as any,
            bookmarksController: bookmarksController as any,
            bookmarkSaveDialog: bookmarkSaveDialog as any,
            saveMessagesDialog: saveMessagesDialog as any,
            conversationContentSource: source, conversationMaterialization: surface.materialization, conversationSurface: surface,
        });
        harnesses.add({ adapter, source, surface, orchestrator });
        orchestrator.setBehaviorFlags({ showSaveMessages: true, pinnedMessageControls: ['bookmark_toggle', 'export'] });
        orchestrator.init();
        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));
        const shadow = toolbarHosts()[0]!.shadowRoot!;
        const bookmark = shadow.querySelector<HTMLButtonElement>('[data-action="bookmark_toggle"]')!;
        bookmark.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        bookmark.click();
        await vi.waitFor(() => expect(bookmarksController.setPositionBookmarkSaved).toHaveBeenCalledWith(
            expect.objectContaining({ position: 1, messageId: 'm1', userMessage: 'Prompt', aiResponse: markdown }), true,
        ));

        const exportButton = shadow.querySelector<HTMLButtonElement>('[data-action="export"]')!;
        exportButton.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        exportButton.click();
        await vi.waitFor(() => expect(saveMessagesDialog.open).toHaveBeenCalledWith(
            adapter, expect.any(String), expect.objectContaining({ currentReaderItem: expect.objectContaining({
                content: markdown, sourceContent: sourceMarkdown, richBlocks: blocks,
                meta: expect.objectContaining({ position: 1, assistantMessageId: 'm1', bookmarkable: true }),
            }) }),
        ));
    });

    it('opens the message drawer only from More when a pinned action is hovered in the official row', async () => {
        renderTurn();
        const { orchestrator } = createHarness();
        orchestrator.setBehaviorFlags({ pinnedMessageControls: ['reader'] });
        orchestrator.init();
        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));
        const shadow = toolbarHosts()[0].shadowRoot!;
        const pinned = shadow.querySelector<HTMLButtonElement>('.capsule-pinned [data-action="reader"]')!;
        const toggle = shadow.querySelector<HTMLButtonElement>('[data-action="toggle-capsule"]')!;
        expect(pinned).toBeTruthy();
        shadow.querySelector('.bar')!.dispatchEvent(new MouseEvent('mouseenter'));
        pinned.dispatchEvent(new MouseEvent('mouseenter'));
        pinned.focus();
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        expect(pinned.closest('.capsule-pinned')).toBeTruthy();
        toggle.dispatchEvent(new MouseEvent('mouseenter'));
        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        expect(shadow.querySelectorAll('[data-action="reader"]')).toHaveLength(1);
    });

    it('copies the typed matching Prompt and reply through the actual toolbar trigger when the Prompt is offscreen', async () => {
        vi.mocked(copyTextToClipboard).mockClear();renderTurn();document.querySelector('[data-message-author-role="user"]')!.closest('article')!.remove();
        const {orchestrator,adapter}=createHarness();vi.spyOn(adapter,'getMarkdownParserAdapter').mockReturnValue(new ChatGPTAdapter().getMarkdownParserAdapter());orchestrator.init();await vi.waitFor(()=>expect(toolbarHosts()).toHaveLength(1));
        clickPromptReplyHoverAction();
        await vi.waitFor(()=>expect(copyTextToClipboard).toHaveBeenCalledOnce());expect(copyTextToClipboard).toHaveBeenCalledWith('## Question\n\nPrompt\n\n## AI Reply\n\nFirst complete answer');
    });
    it('refuses to copy if the paired Prompt changes during preparation',async()=>{
        vi.mocked(copyTextToClipboard).mockClear();vi.mocked(showToast).mockClear();renderTurn();const {orchestrator,source}=createHarness();orchestrator.init();await vi.waitFor(()=>expect(toolbarHosts()).toHaveLength(1));
        let finish!:(item:unknown)=>void;vi.spyOn(orchestrator as any,'prepareCurrentReaderItemForElement').mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
        clickPromptReplyHoverAction();
        source.publish({...SNAPSHOT,revision:2,rounds:[{...SNAPSHOT.rounds[0],userPrompt:'Edited prompt'}]});finish({id:'item',userPrompt:'Prompt',content:'First complete answer',meta:{assistantMessageId:'m1'}});
        await vi.waitFor(()=>expect(showToast).toHaveBeenCalledWith(expect.objectContaining({tone:'error'})));expect(copyTextToClipboard).not.toHaveBeenCalled();
    });
    it('refreshes mounted toolbars after visibility/pin settings change without hiding the official controls', async () => {
        renderTurn();const {orchestrator}=createHarness();orchestrator.init();await vi.waitFor(()=>expect(toolbarHosts()).toHaveLength(1));
        orchestrator.setBehaviorFlags({messageControls:{bookmark_toggle:true,copy_markdown:false,copy_prompt_reply:true,reader:true,export:true},pinnedMessageControls:['copy_prompt_reply'],showMessageTimestamp:false,showCopyPng:false});
        await vi.waitFor(()=>expect(toolbarHosts()).toHaveLength(1));const shadow=toolbarHosts()[0].shadowRoot!;expect(shadow.querySelector('[data-action="copy_markdown"]')).toBeNull();expect(shadow.querySelector('time')).toBeNull();expect(shadow.querySelector('[data-action="copy_prompt_reply"]')).toBeNull();expect(document.querySelector('[data-testid="copy-turn-action-button"]')).toBeTruthy();
    });

    afterEach(() => {
        for (const harness of harnesses) {
            harness.orchestrator.dispose();
            harness.surface.dispose();
            harness.adapter.dispose?.();
        }
        harnesses.clear();
        document.body.innerHTML = '';
        vi.useRealTimers();
    });

    it('shows the website message time below character statistics without a year', async () => {
        renderTurn();
        let notifyMetadataChanged = () => undefined;
        const messageMetadata: MessageMetadataSource = {
            read: vi.fn((conversationId, messageId) => conversationId === 'conv-1' && messageId === 'm1'
                ? { createdAt: new Date('2023-11-14T06:13:00Z').getTime() }
                : null),
            subscribe: (listener) => {
                notifyMetadataChanged = listener;
                return () => undefined;
            },
        };
        const { adapter, orchestrator } = createHarness(undefined, messageMetadata);
        orchestrator.init();

        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));
        const shadow = toolbarHosts()[0]!.shadowRoot!;
        const stats = shadow.querySelector<HTMLElement>('[data-role="stats"]');
        const time = shadow.querySelector<HTMLTimeElement>('[data-role="message-time"]');
        expect(stats?.textContent).toBeTruthy();
        expect(time?.hidden).toBe(false);
        expect(time?.dateTime).toBe('2023-11-14T06:13:00.000Z');
        expect(time?.textContent).not.toContain('2023');
        expect(stats?.parentElement).toBe(time?.parentElement);
        expect(messageMetadata.read).toHaveBeenCalledWith('conv-1', 'm1');

        vi.mocked(messageMetadata.read).mockClear();
        vi.spyOn(adapter, 'getMessageId').mockReturnValue('local-fallback');
        notifyMetadataChanged();
        expect(messageMetadata.read).toHaveBeenCalledWith('conv-1', 'm1');
        expect(messageMetadata.read).not.toHaveBeenCalledWith('conv-1', 'local-fallback');
    });

    it('keeps every official message toolbar when optional time reading fails', async () => {
        renderTwoTurns();
        const messageMetadata: MessageMetadataSource = {
            read: () => { throw new Error('Time unavailable'); },
            subscribe: () => () => undefined,
        };
        const { orchestrator } = createHarness(TWO_TURN_SNAPSHOT, messageMetadata);
        orchestrator.init();

        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(2));
        for (const host of toolbarHosts()) {
            expect(host.shadowRoot?.querySelector('[data-action="toggle-capsule"]')).not.toBeNull();
            expect(host.shadowRoot?.querySelector<HTMLTimeElement>('time')?.hidden).toBe(true);
        }
        expect(document.querySelectorAll('[data-testid="copy-turn-action-button"]')).toHaveLength(2);
    });

    it('refreshes mounted timestamps in one batch when canonical content or metadata arrives', async () => {
        renderTwoTurns();
        let notifyMetadataChanged = () => undefined;
        const firstTime = Date.parse('2023-11-14T06:13:00Z');
        const secondTime = Date.parse('2023-11-15T07:14:00Z');
        let first = firstTime;
        const messageMetadata = {
            read: vi.fn(() => null),
            readMany: vi.fn(() => new Map([['m1', { createdAt: first }], ['m2', { promptCreatedAt: secondTime }]])),
            subscribe: (listener: () => void) => { notifyMetadataChanged = listener; return () => undefined; },
        };
        const { orchestrator, source } = createHarness(TWO_TURN_SNAPSHOT, messageMetadata);
        orchestrator.init();
        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(2));
        const times = Array.from(toolbarHosts(), host => host.shadowRoot!.querySelector<HTMLTimeElement>('time')!);
        expect(times.map(time => Date.parse(time.dateTime))).toEqual([firstTime, secondTime]);
        messageMetadata.readMany.mockClear();
        source.publish({ ...TWO_TURN_SNAPSHOT, revision: 3, rounds: [
            TWO_TURN_SNAPSHOT.rounds[0]!,
            { ...TWO_TURN_SNAPSHOT.rounds[1]!, assistantContent: 'Edited reply' },
        ] });
        expect(messageMetadata.readMany).toHaveBeenCalledExactlyOnceWith('conv-1', ['m1', 'm2']);
        first += 60_000;
        notifyMetadataChanged();
        expect(Date.parse(times[0]!.dateTime)).toBe(first);
        expect(messageMetadata.read).not.toHaveBeenCalled();
    });

    it('keeps the toolbar lifecycle running when optional time subscription fails', async () => {
        renderTurn();
        const { orchestrator } = createHarness(undefined, {
            read: () => null,
            subscribe: () => { throw new Error('Time subscription unavailable'); },
        });
        orchestrator.init();
        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));
        expect(toolbarHosts()[0]?.shadowRoot?.querySelector('[data-action="toggle-capsule"]')).not.toBeNull();
    });

    it('waits for the official action row and injects once when PageIndex observes it', async () => {
        renderTurn({ officialToolbar: false });
        const { orchestrator } = createHarness();
        orchestrator.init();

        expect(toolbarHosts()).toHaveLength(0);

        const message = document.querySelector('.assistant-message');
        if (!(message instanceof HTMLElement)) throw new Error('assistant fixture is missing');
        message.insertAdjacentHTML(
            'beforeend',
            '<div class="official-toolbar"><button data-testid="copy-turn-action-button">Copy</button></div>',
        );

        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));
        expect(document.querySelectorAll('[data-testid="copy-turn-action-button"]')).toHaveLength(1);
    });

    it('injects for a completed mounted message before Repository publication', async () => {
        renderTurn();
        const documentRef = readyConversationState(SNAPSHOT).document;
        const harness = createHarness({
            kind: 'syncing',
            document: documentRef,
            snapshot: null,
        });
        harness.adapter.setStreaming(false);

        harness.orchestrator.init();

        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));
        expect(document.querySelector('[data-testid="copy-turn-action-button"]')).toBeTruthy();
    });

    it('removes only extension UI when the toolbar feature is disabled', async () => {
        renderTurn();
        const { orchestrator } = createHarness();
        orchestrator.init();
        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));

        orchestrator.setBehaviorFlags({ showMessageToolbar: false });

        expect(toolbarHosts()).toHaveLength(0);
        expect(document.querySelectorAll('[data-testid="copy-turn-action-button"]')).toHaveLength(1);
        expect(document.querySelector('.official-toolbar')).toBeTruthy();
    });

    it('saves and removes an unmounted preview turn through the shared bookmark flow', async () => {
        renderTurn();
        const adapter = new FakeOfficialToolbarAdapter();
        const source = createConversationContentSource(readyConversationState(TWO_TURN_SNAPSHOT));
        const surface = new ChatGPTConversationSurface({ adapter, content: source });
        const rail = new ChatGPTDirectoryRail('light', () => undefined);
        let saved = false;
        const bookmarksController = {
            refreshPositionsForUrl: vi.fn(async () => undefined),
            resolveConversationBookmarkPositions: () => new Set(saved ? [2] : []),
            readPositionBookmarkStatus: vi.fn(async () => ({ ok: true, data: { saved } })),
            getDefaultFolderPath: () => '/Inbox', selectFolder: vi.fn(),
            setPositionBookmarkSaved: vi.fn(async (_input, desired) => { saved = desired; rail.setBookmarkedPositions(saved ? [2] : []); return { ok: true }; }),
        };
        const dialog = {
            open: vi.fn(async (params: Parameters<import('@/ui/content/bookmarks/save/BookmarkSaveDialog').BookmarkSaveDialog['open']>[0]) => {
                const draft = { title: 'Second prompt', folderPath: '/Inbox' };
                expect(await params.onSave?.(draft)).toBeNull();
                return { ok: true as const, ...draft };
            }),
        };
        const orchestrator = new MessageToolbarOrchestrator(adapter, { conversationContentSource: source, conversationMaterialization: surface.materialization, conversationSurface: surface, bookmarksController: bookmarksController as any, bookmarkSaveDialog: dialog as any });
        harnesses.add({ adapter, source, surface, orchestrator });
        rail.setPreviewActionsFactory(round => orchestrator.getDirectoryPreviewActions(round)); rail.setRounds(TWO_TURN_SNAPSHOT.rounds);
        try {
            rail.getElement().shadowRoot!.querySelector('[data-position="2"]')!.dispatchEvent(new Event('pointerover', { bubbles: true }));
            const shadow = document.querySelector('#aimd-chatgpt-directory-preview .aimd-message-toolbar-host')!.shadowRoot!;
            const button = shadow.querySelector<HTMLButtonElement>('[data-action="bookmark_toggle"]'); expect(button).toBeTruthy();
            button!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true })); button!.click();
            await vi.waitFor(() => expect(bookmarksController.setPositionBookmarkSaved).toHaveBeenCalledWith(expect.objectContaining({ position: 2, messageId: 'm2', userMessage: 'Second prompt' }), true));
            expect(button!.dataset.active).toBe('1');
            await vi.waitFor(() => expect(button!.disabled).toBe(false));
            button!.click();
            await vi.waitFor(() => expect(bookmarksController.setPositionBookmarkSaved).toHaveBeenLastCalledWith(expect.objectContaining({ position: 2, messageId: 'm2' }), false));
            expect(button!.dataset.active).toBe('0');
            expect(dialog.open).toHaveBeenCalledTimes(1);
        } finally { rail.dispose(); }
    });

    it('shares message actions in the directory preview for an unmounted canonical turn', async () => {
        renderTurn();
        const adapter = new FakeOfficialToolbarAdapter();
        const source = createConversationContentSource(readyConversationState(TWO_TURN_SNAPSHOT));
        const surface = new ChatGPTConversationSurface({ adapter, content: source });
        const readerPanel = {
            setTheme() {},
            show: vi.fn(async () => undefined),
        };
        const saveMessagesDialog = {
            open: vi.fn(async () => true),
            isOpen: () => false,
            close: vi.fn(),
            setAppearance() {},
            setExportSettings() {},
            setMarkdownFormulaFormat() {},
        } as any;
        const orchestrator = new MessageToolbarOrchestrator(adapter, {
            messageMetadata: { read: () => ({createdAt: 1700000000000}), subscribe: () => () => undefined },
            readerPanel: readerPanel as any,
            saveMessagesDialog,
            conversationContentSource: source,
            conversationMaterialization: surface.materialization,
            conversationSurface: surface,
        });
        harnesses.add({ adapter, source, surface, orchestrator });

        const actions = orchestrator.getDirectoryPreviewActions(TWO_TURN_SNAPSHOT.rounds[1]!);
        expect(actions.map((action) => action.id)).toEqual(['copy_markdown', 'reader', 'export']);
        const rail = new ChatGPTDirectoryRail('light', () => undefined);
        rail.setPreviewToolbarFactory((round) => orchestrator.createDirectoryPreviewToolbar(round));
        rail.setRounds(TWO_TURN_SNAPSHOT.rounds);
        rail.getElement().shadowRoot?.querySelector<HTMLElement>('.rail__item[data-position="2"]')
            ?.dispatchEvent(new Event('pointerover', { bubbles: true }));
        const preview = document.getElementById('aimd-chatgpt-directory-preview');
        const previewToolbar = preview?.querySelector<HTMLElement>('.aimd-message-toolbar-host')?.shadowRoot;
        expect(previewToolbar?.querySelector('[data-action="reader"]')).not.toBeNull();
        const exportButton = previewToolbar?.querySelector<HTMLButtonElement>('[data-action="export"]');
        expect(exportButton).toBeTruthy();
        expect(previewToolbar?.querySelector('[data-role=stats]')?.textContent).not.toBe('Loading…');
        expect(previewToolbar?.querySelector('time')?.getAttribute('datetime')).toBe(new Date(1700000000000).toISOString());
        exportButton?.click();
        await vi.waitFor(() => expect(saveMessagesDialog.open).toHaveBeenCalledWith(
            expect.anything(),
            expect.any(String),
            expect.objectContaining({
                conversationTarget: expect.objectContaining({ assistantMessageId: 'm2' }),
                currentReaderItem: expect.objectContaining({ meta: expect.objectContaining({ position: 2 }) }),
            }),
        ));
        expect(readerPanel.show).not.toHaveBeenCalled();
        orchestrator.setBehaviorFlags({ showWordCount: false, showMessageTimestamp: false, messageControls: { ...DEFAULT_SETTINGS.behavior.messageControls, copy_markdown:false, reader:false } });
        rail.setPreviewToolbarFactory(round => orchestrator.createDirectoryPreviewToolbar(round));
        const updated = preview?.querySelector<HTMLElement>('.aimd-message-toolbar-host')?.shadowRoot;
        expect(updated?.querySelector('[data-action="reader"]')).toBeNull();
        expect(updated?.querySelector('[data-action="copy_markdown"]')).toBeNull();
        expect(updated?.querySelector('[data-role="stats"],time')).toBeNull();
        rail.dispose();
    });

    it('repairs a removed extension host through the shared PageIndex without duplicating it', async () => {
        renderTurn();
        const { orchestrator } = createHarness();
        orchestrator.init();
        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));

        toolbarHosts()[0]?.remove();

        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));
        expect(document.querySelectorAll('[data-testid="copy-turn-action-button"]')).toHaveLength(1);
    });

    it('follows an official action-row replacement and never removes host controls', async () => {
        renderTurn();
        const { orchestrator } = createHarness();
        orchestrator.init();
        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));

        const previous = document.querySelector('.official-toolbar');
        if (!(previous instanceof HTMLElement)) throw new Error('official toolbar fixture is missing');
        const replacement = document.createElement('div');
        replacement.className = 'official-toolbar';
        replacement.innerHTML = '<button data-testid="copy-turn-action-button">Copy replacement</button>';
        previous.replaceWith(replacement);

        await vi.waitFor(() => {
            expect(replacement.querySelectorAll('[data-aimd-role="message-toolbar"]')).toHaveLength(1);
        });
        expect(toolbarHosts()).toHaveLength(1);
        expect(document.querySelectorAll('[data-testid="copy-turn-action-button"]')).toHaveLength(1);
    });

    it('keeps one toolbar per stable assistant identity across multi-message remounts', async () => {
        renderTwoTurns();
        const { orchestrator } = createHarness(TWO_TURN_SNAPSHOT);
        orchestrator.init();

        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(2));
        for (const message of Array.from(document.querySelectorAll<HTMLElement>('.assistant-message'))) {
            expect(message.querySelectorAll('[data-aimd-role="message-toolbar"]')).toHaveLength(1);
        }

        const previous = document.querySelector<HTMLElement>('[data-message-id="m2"]');
        if (!previous) throw new Error('second assistant fixture is missing');
        const replacement = previous.cloneNode(true) as HTMLElement;
        replacement.querySelector('[data-aimd-role="message-toolbar"]')?.remove();
        previous.replaceWith(replacement);

        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(2));
        expect(document.querySelectorAll<HTMLElement>('[data-message-id="m2"] [data-aimd-role="message-toolbar"]')).toHaveLength(1);
        expect(document.querySelectorAll('[data-testid="copy-turn-action-button"]')).toHaveLength(2);
    });

    it('keeps official controls untouched while content is pending, then upgrades from the pool', async () => {
        renderTurn({ stopButton: true });
        const documentRef = readyConversationState(SNAPSHOT).document;
        const syncing: ConversationContentStateV1 = {
            kind: 'syncing',
            document: documentRef,
            snapshot: null,
        };
        const harness = createHarness(syncing);
        harness.adapter.setStreaming(true);
        harness.orchestrator.init();

        expect(toolbarHosts()).toHaveLength(0);
        expect(document.querySelector('[data-testid="stop-button"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="copy-turn-action-button"]')).toBeTruthy();

        harness.adapter.setStreaming(false);
        harness.source.publish(SNAPSHOT);

        await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));
        const stats = toolbarHosts()[0]?.shadowRoot
            ?.querySelector<HTMLElement>('[data-role="stats"]')
            ?.textContent?.trim();
        expect(stats).toBeTruthy();
        expect(stats).not.toContain('—');
        expect(document.querySelector('[data-testid="stop-button"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="copy-turn-action-button"]')).toBeTruthy();
    });
    it.each(['published', 'pending'] as const)(
        'preserves raw reply links through the actual toolbar copy trigger for %s content', async (stage) => {
            vi.mocked(copyTextToClipboard).mockClear();
            renderTurn();
            document.querySelector('.content')!.innerHTML = '<p>Visit <a href="https://example.com">Example</a>.</p>';
            const baseline = readyConversationState(SNAPSHOT);
            const state: ConversationContentStateV1 = stage === 'pending'
                ? { kind: 'syncing', document: baseline.document, snapshot: null }
                : { ...baseline, snapshot: {
                    ...baseline.snapshot!, turns: [{ ...baseline.snapshot!.turns[0]!,
                        assistantMarkdown: 'Visit Example.',
                        assistantSourceMarkdown: 'Visit [Example](https://example.com).',
                    }],
                } };
            const { orchestrator, adapter } = createHarness(state);
            vi.spyOn(adapter, 'getMarkdownParserAdapter').mockReturnValue(new ChatGPTAdapter().getMarkdownParserAdapter());
            orchestrator.setContentCleanupSettings({ preserveLinks: true, includeCodeBlocks: true });
            orchestrator.init();
            await vi.waitFor(() => expect(toolbarHosts()).toHaveLength(1));
            if (stage === 'published') {
                clickPromptReplyHoverAction();
            } else {
                const shadow = toolbarHosts()[0]!.shadowRoot!;
                shadow.querySelector<HTMLButtonElement>('[data-action="toggle-capsule"]')!.click();
                const copy = shadow.querySelector<HTMLButtonElement>('[data-action="copy_markdown"]')!;
                copy.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
                copy.click();
            }
            await vi.waitFor(() => expect(copyTextToClipboard).toHaveBeenCalledOnce());
            expect(vi.mocked(copyTextToClipboard).mock.calls[0][0]).toContain('[Example](https://example.com)');
        },
    );
});
