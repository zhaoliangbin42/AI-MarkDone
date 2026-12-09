import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { ChatGPTAdapter } from '@/drivers/content/adapters/sites/chatgpt';
import { ChatGPTConversationContentRuntime } from '@/runtimes/content/ChatGPTConversationContentRuntime';
import { ConversationNavigationCoordinator } from '@/services/content/ConversationNavigationCoordinator';
import { navigateChatGPTDirectoryTarget } from '@/ui/content/chatgptDirectory/navigation';
import { ChatGPTDirectoryController } from '@/ui/content/controllers/ChatGPTDirectoryController';
import { MessageToolbarOrchestrator } from '@/ui/content/controllers/MessageToolbarOrchestrator';
import { ReaderPanel } from '@/ui/content/reader/ReaderPanel';

const CONVERSATION_ID = '11111111-1111-1111-1111-111111111111';

function roundHtml(index: number): string {
    return `<div data-turn-id-container="user-slot-${index}">
      <section data-turn="user" data-turn-id="user-slot-${index}">
        <div data-message-author-role="user" data-message-id="user-${index}">Question ${index}</div>
      </section>
    </div><div data-turn-id-container="assistant-slot-${index}">
      <section data-turn="assistant" data-turn-id="assistant-slot-${index}">
        <div data-message-author-role="assistant" data-message-id="assistant-${index}">
          <div class="markdown prose">Answer ${index}</div>
        </div>
        <div class="z-0 flex"><button data-testid="copy-turn-action-button">Copy</button></div>
      </section>
    </div>`;
}

function emptyRoundHtml(index: number): string {
    return `<div data-turn-id-container="user-slot-${index}"></div><div data-turn-id-container="assistant-slot-${index}"></div>`;
}

function nativeRoundHtml(index: number, answer: string): string {
    const key = `fallback-turn-${index}`;
    return `<div data-content-search-turn-key="${key}">
        <div data-chatgpt-search-unit-key="${key}:0:user" data-chatgpt-search-message-ids="user-${index}">Question ${index}</div>
        <div data-chatgpt-search-unit-key="${key}:2:assistant" data-chatgpt-search-message-ids="assistant-${index}">
            <div data-markdown-text-style="assistant-message">${answer}</div>
        </div>
        <div class="turn-action-controls"><button data-testid="copy-turn-action-button">Copy</button></div>
    </div>`;
}

function openOldestDirectoryGroup(): HTMLElement {
    const group = document.getElementById('aimd-chatgpt-directory-rail')!.shadowRoot!
        .querySelector<HTMLButtonElement>('.rail__group')!;
    group.click();
    return document.getElementById('aimd-chatgpt-directory-group')!;
}

async function settle(ms = 500): Promise<void> {
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(ms);
    await Promise.resolve();
}

function createFixture(
    sourceReadyInitially = false,
    messageMetadata?: ConstructorParameters<typeof ChatGPTDirectoryController>[2]['messageMetadata'],
) {
    let sourceReady = sourceReadyInitially;
    const bridge = vi.fn((event: Event) => {
        const detail = (event as CustomEvent).detail;
        const request = typeof detail === 'string' ? JSON.parse(detail) : detail;
        window.dispatchEvent(new CustomEvent('aimd:chatgpt-conversation-bridge:response', { detail: {
            requestId: request.requestId,
            ok: sourceReady,
            ...(sourceReady ? { snapshot: {
                conversationId: CONVERSATION_ID, branchKey: 'assistant-24', capturedAt: Date.now(), captureSequence: 1,
                rounds: Array.from({ length: 24 }, (_, offset) => {
                    const index = offset + 1;
                    return { key: `user-slot-${index}:assistant-${index}`, ordinal: index,
                        identity: { turnId: `user-slot-${index}`, userMessageId: `user-${index}`, assistantMessageId: `assistant-${index}` },
                        userText: `Question ${index}`, assistantMarkdown: `Source answer ${index}` };
                }),
            } } : {}),
        } }));
    });
    window.addEventListener('aimd:chatgpt-conversation-bridge:request', bridge);
    const adapter = new ChatGPTAdapter();
    const runtime = new ChatGPTConversationContentRuntime(adapter, { hostSettleDelayMs: 20 });
    const navigation = new ConversationNavigationCoordinator({
        source: runtime.source,
        execute: (target, options, source) => navigateChatGPTDirectoryTarget(adapter, target, {
            surface: runtime.surface, source, signal: options.signal, timeoutMs: options.timeoutMs, deadlineMs: options.deadlineMs,
            seekStepPx: 3000, alignmentTimeoutMs: 1500,
        }),
    });
    runtime.setNavigationPort(navigation);
    const navigate = vi.spyOn(navigation, 'navigate');
    const directory = new ChatGPTDirectoryController(adapter, null, { surface: runtime.surface, navigation, messageMetadata });
    return {
        adapter, runtime, directory, bridge, navigate,
        init() { runtime.init(); directory.init('light'); },
        captureSource() {
            sourceReady = true;
            window.dispatchEvent(new CustomEvent('aimd:chatgpt-conversation-bridge:capture', {
                detail: { kind: 'graph', conversationId: CONVERSATION_ID },
            }));
        },
        counts() {
            return {
                mounted: document.querySelectorAll('[data-message-author-role="assistant"]').length,
                snapshot: runtime.source.read().snapshot?.turns.length ?? 0,
                surface: runtime.surface.readFrame().obtainedTurns.length,
                directory: document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot?.querySelectorAll('.rail__item').length ?? 0,
            };
        },
        dispose() {
            directory.dispose(); navigation.cancelActive(); runtime.dispose(); adapter.dispose();
            window.removeEventListener('aimd:chatgpt-conversation-bridge:request', bridge);
        },
    };
}

describe('ChatGPT directory feedback through production composition', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        history.replaceState({}, '', `/c/${CONVERSATION_ID}`);
        document.documentElement.innerHTML = '<head></head><body><main></main></body>';
    });
    afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

    it('restores Directory and message controls after a retained-page switch and delayed native actions', async () => {
        const navigateHost = history.pushState.bind(history);
        document.body.innerHTML = `<div data-app-shell-active-page="true" id="page-a"><main>${roundHtml(1)}</main></div>
            <div data-app-shell-active-page="false" id="page-b"><main></main></div>`;
        const pageA = document.getElementById('page-a')!;
        const pageB = document.getElementById('page-b')!;
        const mainB = pageB.querySelector('main')!;
        const fixture = createFixture();
        const orchestrator = new MessageToolbarOrchestrator(fixture.adapter, {
            readerPanel: new ReaderPanel(),
            conversationContentSource: fixture.runtime.source,
            conversationMaterialization: fixture.runtime.materialization,
            conversationSurface: fixture.runtime.surface,
        });
        orchestrator.setBehaviorFlags({ showWordCount: false, showSaveMessages: false });
        const directoryLabels = () => Array.from(document.getElementById('aimd-chatgpt-directory-rail')!
            .shadowRoot!.querySelectorAll('.rail__item')).map(item => item.getAttribute('aria-label'));
        const toolbarCount = (root: ParentNode) => root.querySelectorAll('[data-aimd-role="message-toolbar"]').length;
        try {
            fixture.init();
            orchestrator.init();
            await settle();
            expect(directoryLabels()).toEqual(['#1 Question 1']);
            expect(toolbarCount(pageA)).toBe(1);

            // Host navigation runs outside the content script's isolated History wrapper.
            navigateHost({}, '', '/c/22222222-2222-2222-2222-222222222222');
            pageA.setAttribute('data-app-shell-active-page', 'false');
            pageB.setAttribute('data-app-shell-active-page', 'true');
            await settle();
            expect(pageA.isConnected).toBe(true);
            expect(directoryLabels()).toEqual([]);
            expect(toolbarCount(pageA)).toBe(0);

            mainB.innerHTML = roundHtml(2);
            const row = mainB.querySelector('.z-0')!;
            row.remove();
            await settle(5000);
            expect(toolbarCount(pageB)).toBe(0);
            mainB.querySelector('[data-turn="assistant"]')!.appendChild(row);
            await settle();
            expect(directoryLabels()).toEqual(['#1 Question 2']);
            expect(toolbarCount(pageB)).toBe(1);
            expect(fixture.runtime.source.read().snapshot?.turns.map(turn => turn.identity.assistantMessageId))
                .toEqual(['assistant-2']);

            // Cached pages resume via the activity attribute alone, without remounting messages.
            navigateHost({}, '', `/c/${CONVERSATION_ID}`);
            pageB.setAttribute('data-app-shell-active-page', 'false');
            pageA.setAttribute('data-app-shell-active-page', 'true');
            await settle();
            expect(directoryLabels()).toEqual(['#1 Question 1']);
            expect(toolbarCount(pageA)).toBe(1);
            expect(toolbarCount(pageB)).toBe(0);
            await settle();
            expect(toolbarCount(document)).toBe(1);
        } finally { orchestrator.dispose(); fixture.dispose(); }
    });

    it('shows an assistant-only visual response in Directory as soon as its completed body is captured', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(1);
        main.querySelector('[data-turn-id-container="user-slot-1"]')!.remove();
        main.querySelector('.markdown')!.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="60"><rect width="100" height="60" fill="red"/></svg>';
        const fixture = createFixture();
        try {
            fixture.init();
            await settle();
            expect(fixture.counts()).toEqual({ mounted: 1, snapshot: 1, surface: 1, directory: 1 });
            const turn = fixture.runtime.source.read().snapshot?.turns[0]!;
            expect(turn.identity.userMessageId).toBeNull();
            expect(turn.assistantRichBlocks).toHaveLength(1);
            expect(turn.assistantMarkdown).toContain('aimd-rich:');
            const item = document.getElementById('aimd-chatgpt-directory-rail')!.shadowRoot!.querySelector<HTMLButtonElement>('.rail__item')!;
            expect(item.getAttribute('aria-label')).toContain('Diagram');
            expect(item.getAttribute('aria-label')).not.toContain('aimd-rich:');
        } finally { fixture.dispose(); }
    });

    it('admits the recorded native search-unit shape, deduplicates its assistant alias, and mounts the toolbar beside its ancestor action row', async () => {
        document.body.innerHTML = readFileSync(resolve(process.cwd(), 'tests/fixtures/chatgpt/native-search-unit-recorded-shape.html'), 'utf8');
        const fixture = createFixture();
        const orchestrator = new MessageToolbarOrchestrator(fixture.adapter, {
            readerPanel: new ReaderPanel(),
            conversationContentSource: fixture.runtime.source,
            conversationMaterialization: fixture.runtime.materialization,
            conversationSurface: fixture.runtime.surface,
        });
        orchestrator.setBehaviorFlags({ showWordCount: false, showSaveMessages: false });
        try {
            fixture.init();
            orchestrator.init();
            await settle();
            const assistant = document.querySelector<HTMLElement>('[data-chatgpt-search-unit-key$=":assistant"]')!;
            const row = document.querySelector<HTMLElement>('.turn-action-controls')!;
            expect(row.querySelector('button')?.getAttribute('aria-label')).toBe('Copy');
            expect(row.querySelector('button')?.hasAttribute('data-testid')).toBe(false);
            expect(fixture.adapter.getToolbarAnchorElement(assistant)).toBe(row);
            expect(fixture.runtime.source.read().snapshot?.turns).toHaveLength(1);
            const turn = fixture.runtime.source.read().snapshot!.turns[0]!;
            expect(turn.identity.assistantMessageId).toBe('assistant-native-1');
            expect(turn.identity.userMessageId).toBe('user-native-1');
            expect(turn.identity.turnId).not.toContain('fallback-turn-');
            expect(turn.assistantMarkdown).toContain('calculate_area');
            expect(fixture.runtime.surface.readFrame().obtainedTurns).toHaveLength(1);
            expect(document.getElementById('aimd-chatgpt-directory-rail')!.shadowRoot!.querySelectorAll('.rail__item')).toHaveLength(1);
            expect(row.querySelectorAll('[data-aimd-role="message-toolbar"]')).toHaveLength(1);

            const contentToken = fixture.runtime.source.read().snapshot!.contentToken;
            document.querySelector('[data-content-search-turn-key]')!.setAttribute('data-content-search-turn-key', 'fallback-turn-17');
            document.querySelectorAll('[data-chatgpt-search-unit-key]').forEach((node) => {
                node.setAttribute('data-chatgpt-search-unit-key', node.getAttribute('data-chatgpt-search-unit-key')!.replace('fallback-turn-0', 'fallback-turn-17'));
            });
            await settle();
            expect(fixture.runtime.source.read().snapshot?.contentToken).toBe(contentToken);
            expect(fixture.runtime.source.read().snapshot?.turns.map((item) => item.identity.assistantMessageId)).toEqual(['assistant-native-1']);
            expect(row.querySelectorAll('[data-aimd-role="message-toolbar"]')).toHaveLength(1);
            expect(document.getElementById('aimd-chatgpt-directory-rail')!.shadowRoot!.querySelectorAll('.rail__item')).toHaveLength(1);
        } finally { orchestrator.dispose(); fixture.dispose(); }
    });

    it('keeps DOM-only history partial, then gives Directory all 24 obtained replies after a late source capture', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = Array.from({ length: 12 }, (_, index) => roundHtml(index + 13)).join('');
        const fixture = createFixture();
        try {
            fixture.init();
            await settle();
            expect(fixture.counts()).toEqual({ mounted: 12, snapshot: 12, surface: 12, directory: 12 });
            expect(fixture.runtime.source.read().snapshot?.historyStatus).toBe('partial');
            await settle(70_000);
            expect(fixture.counts()).toEqual({ mounted: 12, snapshot: 12, surface: 12, directory: 12 });
            expect(fixture.bridge).toHaveBeenCalledOnce();

            fixture.captureSource();
            await settle();
            expect(fixture.counts()).toEqual({ mounted: 12, snapshot: 24, surface: 24, directory: 20 });
            const group = openOldestDirectoryGroup();
            expect(group.dataset.open).toBe('1');
            expect(Array.from(group.querySelectorAll('.aimd-chatgpt-directory-group__row'), node => (node as HTMLElement).dataset.position))
                .toEqual(['1', '2', '3', '4']);
            expect(fixture.runtime.source.read().snapshot?.historyStatus).toBe('get');
            expect(fixture.runtime.surface.readFrame().obtainedTurns.map(({ turn }) => turn.identity.assistantMessageId))
                .toEqual(Array.from({ length: 24 }, (_, index) => `assistant-${index + 1}`));
            expect(fixture.runtime.source.read().snapshot?.turns[12]?.assistantMarkdown).toBe('Answer 13');

            main.querySelectorAll('[data-turn]').forEach((node) => node.remove());
            await settle();
            expect(fixture.counts()).toEqual({ mounted: 0, snapshot: 24, surface: 24, directory: 20 });
            expect(fixture.bridge).toHaveBeenCalledTimes(2);
        } finally { fixture.dispose(); }
    });

    it('switches the same obtained messages between Expanded and Grouped', async () => {
        document.querySelector('main')!.innerHTML = Array.from({ length: 24 }, (_, index) => roundHtml(index + 1)).join('');
        const readDirectoryTimes = vi.fn(() => new Map());
        const fixture = createFixture(false, { readDirectoryTimes, subscribe: () => () => undefined });
        try {
            fixture.directory.setDisplayMode('expanded');
            fixture.init();
            await settle();
            const rail = document.getElementById('aimd-chatgpt-directory-rail')!;
            expect(rail.dataset.mode).toBe('expanded');
            expect(fixture.counts().directory).toBe(24);
            expect(readDirectoryTimes).not.toHaveBeenCalled();

            fixture.directory.setDisplayMode('grouped');
            expect(rail.dataset.mode).toBe('grouped');
            expect(fixture.counts()).toMatchObject({ snapshot: 24, surface: 24, directory: 20 });
            expect(readDirectoryTimes).toHaveBeenCalledExactlyOnceWith(CONVERSATION_ID, ['assistant-1', 'assistant-2', 'assistant-3', 'assistant-4']);
            const group = openOldestDirectoryGroup();
            expect(group.dataset.open).toBe('1');

            fixture.directory.setDisplayMode('expanded');
            expect(fixture.counts().directory).toBe(24);
            expect(group.dataset.open).toBe('0');
            expect(readDirectoryTimes).toHaveBeenCalledTimes(1);
        } finally { fixture.dispose(); }
    });

    it('locates the exact reply when host reflow pushes the aligned question and reply above the viewport', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(1) + roundHtml(2);
        main.style.overflowY = 'auto';
        main.style.scrollPaddingTop = '80px';
        main.getBoundingClientRect = () => new DOMRect(0, 0, 800, 600);
        Object.defineProperties(main, {
            clientHeight: { configurable: true, value: 600 },
            scrollHeight: { configurable: true, value: 8_000 },
        });
        main.scrollTop = 5_000;
        const fixture = createFixture();
        try {
            fixture.init();
            await settle();
            const target = fixture.runtime.surface.readFrame().obtainedTurns[0]!.materialization!;
            const question = target.jumpAnchorElement;
            const reply = target.messageElement;
            let replyTop = -964;
            question.getBoundingClientRect = () => new DOMRect(0, replyTop - 190, 800, 186);
            reply.getBoundingClientRect = () => new DOMRect(0, replyTop, 800, 216);
            question.scrollIntoView = vi.fn(() => {
                replyTop = 270;
                // ChatGPT recalculates the height of the preceding virtual window after scrolling.
                window.setTimeout(() => { replyTop = -964; }, 40);
            });
            reply.scrollIntoView = vi.fn(() => { replyTop = 80; });

            const button = document.getElementById('aimd-chatgpt-directory-rail')!.shadowRoot!
                .querySelector<HTMLButtonElement>('.rail__item[data-position="1"]')!;
            button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            button.click();
            await settle(2_000);

            expect(await fixture.navigate.mock.results[0]!.value).toMatchObject({
                ok: true, target: { position: 1, assistantMessageId: 'assistant-1' },
            });
            expect(question.scrollIntoView).toHaveBeenCalledTimes(1);
            expect(reply.scrollIntoView).toHaveBeenCalledExactlyOnceWith({ behavior: 'auto', block: 'start' });
            expect(reply.getBoundingClientRect().top).toBe(80);
        } finally { fixture.dispose(); }
    });

    it('keeps one Directory click locating its exact target when the native reply first mounts as a shell', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = nativeRoundHtml(1, 'First reply');
        main.style.overflowY = 'auto';
        main.style.scrollPaddingTop = '80px';
        main.getBoundingClientRect = () => new DOMRect(0, 0, 800, 640);
        Object.defineProperties(main, {
            clientHeight: { configurable: true, value: 640 },
            scrollHeight: { configurable: true, value: 20_000 },
        });
        main.querySelector<HTMLElement>('[data-chatgpt-search-unit-key$=":user"]')!.getBoundingClientRect = () => new DOMRect(0, 80, 800, 112);
        main.querySelector<HTMLElement>('[data-chatgpt-search-unit-key$=":assistant"]')!.getBoundingClientRect = () => new DOMRect(0, 196, 800, 220);

        const template = document.createElement('template');
        template.innerHTML = nativeRoundHtml(21, '');
        const question = template.content.querySelector<HTMLElement>('[data-chatgpt-search-unit-key$=":user"]')!;
        const reply = template.content.querySelector<HTMLElement>('[data-chatgpt-search-unit-key$=":assistant"]')!;
        let questionTop = 840;
        let replyHeight = 0;
        question.getBoundingClientRect = () => new DOMRect(0, questionTop, 800, 186);
        reply.getBoundingClientRect = () => new DOMRect(0, questionTop + 190, 800, replyHeight);
        question.scrollIntoView = vi.fn(() => {
            questionTop = 80;
            if (vi.mocked(question.scrollIntoView).mock.calls.length === 1) {
                // The first reach is followed by virtual history remeasurement.
                window.setTimeout(() => { questionTop = -110; }, 40);
                return;
            }
            // The host hydrates when the actual prompt is repositioned into the pane.
            window.setTimeout(() => {
                reply.querySelector('[data-markdown-text-style]')!.textContent = 'Target reply';
                replyHeight = 216;
            }, 100);
        });
        reply.scrollIntoView = vi.fn(() => { questionTop = -110; });
        main.scrollTo = vi.fn((options: ScrollToOptions) => {
            main.scrollTop = Number(options.top);
            if (!question.isConnected) main.appendChild(template.content);
        });

        const fixture = createFixture(true);
        try {
            fixture.init();
            await settle();
            const target = (): HTMLElement | null => fixture.runtime.surface.readFrame().obtainedTurns[20]?.materialization?.messageElement ?? null;
            expect(target()).toBeNull();
            const button = document.getElementById('aimd-chatgpt-directory-rail')!.shadowRoot!
                .querySelector<HTMLButtonElement>('.rail__item[data-position="21"]')!;
            const clickTarget = () => {
                button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
                button.click();
            };

            clickTarget();
            let receiptArrived = false;
            const firstReceipt = fixture.navigate.mock.results[0]!.value;
            void firstReceipt.then(() => { receiptArrived = true; });
            await settle(120);
            expect(target()).toBe(reply);
            expect(reply.getBoundingClientRect().height).toBe(0);
            expect(receiptArrived).toBe(false);
            await settle(1_700);
            expect(await firstReceipt).toMatchObject({
                ok: true, target: { position: 21, assistantMessageId: 'assistant-21' },
            });
            expect(question.scrollIntoView).toHaveBeenCalledTimes(2);
            expect(reply.scrollIntoView).not.toHaveBeenCalled();

            // A repeated click still targets the same reply after the hydration window.
            clickTarget();
            await settle(600);
            expect(await fixture.navigate.mock.results[1]!.value).toMatchObject({
                ok: true, target: { position: 21, assistantMessageId: 'assistant-21' },
            });
            const rect = reply.getBoundingClientRect();
            expect(rect.height).toBe(216);
            expect(rect.top).toBeGreaterThanOrEqual(80);
            expect(rect.bottom).toBeLessThanOrEqual(640);
        } finally { fixture.dispose(); }
    });

    it.each(['exact', 'wrong'] as const)('checks an unmounted reply identity after a grouped directory click and %s host hydration', async (hydration) => {
        const main = document.querySelector('main')!;
        main.innerHTML = Array.from({ length: 24 }, (_, offset) => offset < 12 ? emptyRoundHtml(offset + 1) : roundHtml(offset + 1)).join('');
        // JSDOM supplies identity/DOM events; these dimensions model a scrollable host, not browser layout acceptance.
        main.style.overflowY = 'auto';
        Object.defineProperties(main, { clientHeight: { configurable: true, value: 600 }, scrollHeight: { configurable: true, value: 4800 } });
        main.getBoundingClientRect = () => ({ top: 0, bottom: 600, left: 0, right: 800, width: 800, height: 600, x: 0, y: 0, toJSON() {} });
        const scrolls: HTMLElement[] = [];
        const originalScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
        Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value(this: HTMLElement) {
            if (!main.contains(this)) return;
            scrolls.push(this);
            if (this.getAttribute('data-turn-id-container') !== 'user-slot-4' || this.querySelector('[data-turn]')) return;
            const template = document.createElement('template');
            template.innerHTML = roundHtml(4);
            const reply = template.content.querySelector<HTMLElement>('[data-message-author-role="assistant"]')!;
            reply.getBoundingClientRect = () => new DOMRect(0, 45, 800, 120);
            if (hydration === 'wrong') reply.setAttribute('data-message-id', 'assistant-wrong');
            this.appendChild(template.content.querySelector('[data-turn="user"]')!);
            main.querySelector('[data-turn-id-container="assistant-slot-4"]')!.appendChild(template.content.querySelector('[data-turn="assistant"]')!);
        } });
        const fixture = createFixture(true);
        // JSDOM's fixture origin is not the production host; bind the real
        // conversation URL for the safe explicit fallback link.
        const readFrame = fixture.runtime.surface.readFrame.bind(fixture.runtime.surface);
        vi.spyOn(fixture.runtime.surface, 'readFrame').mockImplementation(() => {
            const frame = readFrame();
            return frame.document ? { ...frame, document: { ...frame.document, canonicalUrl: `https://chatgpt.com/c/${CONVERSATION_ID}` } } : frame;
        });
        try {
            fixture.directory.setDisplayMode('grouped');
            fixture.init();
            await settle();
            expect(fixture.counts()).toEqual({ mounted: 12, snapshot: 24, surface: 24, directory: 20 });
            expect(fixture.runtime.surface.readFrame().obtainedTurns[3]?.materialization).toBeNull();
            const button = openOldestDirectoryGroup().querySelector<HTMLButtonElement>(
                '.aimd-chatgpt-directory-group__row[data-position="4"] .aimd-chatgpt-directory-group__entry',
            )!;
            expect(button.textContent).toContain('Question 4');
            button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            button.click();
            await settle(hydration === 'exact' ? 2000 : 16_000);
            expect(fixture.navigate).toHaveBeenCalledOnce();
            const receipt = await fixture.navigate.mock.results[0]!.value;
            expect(fixture.navigate.mock.calls[0]?.[0]).toMatchObject({ position: 4, assistantMessageId: 'assistant-4', source: 'directory' });
            expect(scrolls.some((node) => node.getAttribute('data-turn-id-container') === 'user-slot-4')).toBe(true);
            if (hydration === 'exact') {
                expect(receipt).toMatchObject({ ok: true, resolvedBy: 'identity', target: { position: 4, assistantMessageId: 'assistant-4' } });
                const exact = fixture.runtime.surface.readFrame().obtainedTurns.find(({ turn }) => turn.identity.assistantMessageId === 'assistant-4')!;
                expect(exact.materialization?.messageElement.getAttribute('data-message-id')).toBe('assistant-4');
                expect(scrolls).toContain(exact.materialization?.jumpAnchorElement);
                expect(exact.materialization?.jumpAnchorElement.getBoundingClientRect().top).toBe(0);
            } else {
                expect(receipt).toEqual({ ok: false, reason: 'hydration-timeout' });
                const fallback = document.querySelector<HTMLAnchorElement>('#aimd-toast-viewport a')!;
                expect(new URL(fallback.href).searchParams.get('messageId')).toBe('assistant-4');
                expect(fallback.target).toBe('_blank');
                expect(fixture.runtime.surface.readFrame().obtainedTurns.find(({ turn }) => turn.identity.assistantMessageId === 'assistant-4')?.materialization).toBeNull();
            }
        } finally {
            fixture.dispose();
            if (originalScroll) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalScroll);
            else delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
        }
    });
});
