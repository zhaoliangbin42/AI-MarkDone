import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SiteAdapter, type ConversationGroupRef, type ThemeDetector } from '@/drivers/content/adapters/base';
import { ChatGPTAdapter } from '@/drivers/content/adapters/sites/chatgpt';
import { disposeChatGPTPageIndex, invalidateChatGPTDomRoundSnapshot } from '@/drivers/content/chatgpt/domConversationDiscovery';
import { ChatGPTConversationSurface } from '@/drivers/content/chatgpt/ChatGPTConversationSurface';
import { createConversationContentSource } from '../../../helpers/chatgptContentFixtures';

const navigationMocks = vi.hoisted(() => ({
    scrollToBookmarkTargetWithRetry: vi.fn(),
    highlightNavigationTarget: vi.fn(),
}));

vi.mock('@/drivers/content/bookmarks/navigation', () => ({
    scrollToBookmarkTargetWithRetry: navigationMocks.scrollToBookmarkTargetWithRetry,
}));

vi.mock('@/drivers/content/conversation/highlight', () => ({
    highlightNavigationTarget: navigationMocks.highlightNavigationTarget,
}));

const detector: ThemeDetector = {
    detect: () => 'light',
    getObserveTargets: () => [],
    hasExplicitTheme: () => true,
};

class ChatGPTNavigationTestAdapter extends SiteAdapter {
    matches(): boolean { return true; }
    getPlatformId(): string { return 'chatgpt'; }
    getThemeDetector(): ThemeDetector { return detector; }
    extractUserPrompt(): string | null { return null; }
    getMessageSelector(): string { return '[data-message-author-role="assistant"]'; }
    getMessageContentSelector(): string { return '.markdown'; }
    getActionBarSelector(): string { return '.toolbar'; }
    getToolbarAnchorElement(): HTMLElement | null { return null; }
    injectToolbar(): boolean { return false; }
    isStreamingMessage(): boolean { return false; }
    getMessageId(): string | null { return null; }
    getObserverContainer(): HTMLElement | null { return document.body; }
    getConversationGroupRefs(): ConversationGroupRef[] {
        const refs: ConversationGroupRef[] = [];
        const turnContainers = Array.from(document.querySelectorAll('[data-turn-id-container]')).filter(
            (node): node is HTMLElement => node instanceof HTMLElement,
        );
        let pendingUser: HTMLElement | null = null;
        for (const container of turnContainers) {
            const userRootEl = container.querySelector('[data-turn="user"]');
            const assistantRootEl = container.querySelector('[data-turn="assistant"]');
            if (userRootEl instanceof HTMLElement && !(assistantRootEl instanceof HTMLElement)) {
                pendingUser = container;
                continue;
            }
            if (!(assistantRootEl instanceof HTMLElement)) continue;
            refs.push({
                id: `group-${refs.length + 1}`,
                assistantRootEl,
                assistantMessageEl: assistantRootEl,
                userRootEl: pendingUser,
                userPromptText: pendingUser?.textContent?.trim() ?? null,
                barAnchorEl: pendingUser ?? container,
                groupEls: [pendingUser, container].filter((node): node is HTMLElement => node instanceof HTMLElement),
                assistantIndex: refs.length,
                isStreaming: false,
            });
            pendingUser = null;
        }
        if (refs.length > 0) return refs;

        let pendingRoleUser: HTMLElement | null = null;
        for (const roleNode of Array.from(document.querySelectorAll('[data-message-author-role]'))) {
            if (!(roleNode instanceof HTMLElement)) continue;
            const role = roleNode.getAttribute('data-message-author-role');
            if (role === 'user') {
                pendingRoleUser = roleNode;
                continue;
            }
            if (role !== 'assistant') continue;
            if (!pendingRoleUser) {
                const previousRef = refs[refs.length - 1];
                if (previousRef) previousRef.groupEls.push(roleNode);
                continue;
            }
            refs.push({
                id: roleNode.getAttribute('data-message-id') ?? `group-${refs.length + 1}`,
                assistantRootEl: roleNode,
                assistantMessageEl: roleNode,
                userRootEl: pendingRoleUser,
                userPromptText: pendingRoleUser.textContent?.trim() ?? null,
                barAnchorEl: pendingRoleUser,
                groupEls: [pendingRoleUser, roleNode],
                assistantIndex: refs.length,
                isStreaming: false,
            });
            pendingRoleUser = null;
        }
        return refs;
    }
}

class GroupAwareChatGPTNavigationTestAdapter extends ChatGPTNavigationTestAdapter {
    getConversationGroupRefs(): ConversationGroupRef[] {
        const refs: ConversationGroupRef[] = [];
        for (const group of Array.from(document.querySelectorAll('[data-group-root]'))) {
            if (!(group instanceof HTMLElement)) continue;
            const userRootEl = group.querySelector('[data-turn="user"]');
            const assistantRootEl = group.querySelector('[data-turn="assistant"]');
            const assistantMessageEl = assistantRootEl?.querySelector('[data-message-author-role="assistant"]');
            if (!(userRootEl instanceof HTMLElement) || !(assistantRootEl instanceof HTMLElement) || !(assistantMessageEl instanceof HTMLElement)) continue;
            refs.push({
                id: assistantMessageEl.getAttribute('data-message-id') ?? `group-${refs.length + 1}`,
                assistantRootEl,
                assistantMessageEl,
                userRootEl,
                userPromptText: userRootEl.textContent?.trim() ?? null,
                barAnchorEl: userRootEl,
                groupEls: [userRootEl, assistantRootEl],
                assistantIndex: refs.length,
                isStreaming: false,
            });
        }
        return refs;
    }
}

function buildMaterializedRoundDom(): HTMLElement {
    document.body.innerHTML = `
      <div data-turn-id-container><section id="user-1" data-turn="user" data-message-author-role="user" data-message-id="u1"></section></div>
      <div data-turn-id-container><section id="assistant-1" data-turn="assistant" data-message-author-role="assistant" data-message-id="a1"></section></div>
    `;
    return document.getElementById('user-1') as HTMLElement;
}

const surfacesByAdapter = new WeakMap<SiteAdapter, ChatGPTConversationSurface>();
const sourcesByAdapter = new WeakMap<SiteAdapter, ReturnType<typeof createConversationContentSource>>();
const ownedSurfaces = new Set<ChatGPTConversationSurface>();
const ownedAdapters = new Set<SiteAdapter>();

function setCanonicalSnapshot(
    adapter: SiteAdapter,
    snapshot: any,
): ChatGPTConversationSurface {
    surfacesByAdapter.get(adapter)?.dispose();
    const source = createConversationContentSource(snapshot);
    const surface = new ChatGPTConversationSurface({
        adapter,
        content: source,
    });
    surfacesByAdapter.set(adapter, surface);
    sourcesByAdapter.set(adapter, source);
    ownedSurfaces.add(surface);
    ownedAdapters.add(adapter);
    return surface;
}

function getSurface(adapter: SiteAdapter): ChatGPTConversationSurface {
    const surface = surfacesByAdapter.get(adapter);
    if (!surface) throw new Error('test Surface is missing');
    return surface;
}

function publishCanonicalRounds(adapter: SiteAdapter, assistantMessageIds: string[]): void {
    setCanonicalSnapshot(adapter, {
        conversationId: '12345678-1234-1234-1234-123456789abc',
        revision: 1,
        proof: 'observed-graph' as const,
        branchKey: 'branch-test',
        capturedAt: Date.now(),
        rounds: assistantMessageIds.map((assistantMessageId, index) => ({
            id: `group-${index + 1}`,
            position: index + 1,
            userPrompt: `Prompt ${index + 1}`,
            assistantContent: `Answer ${index + 1}`,
            preview: `Prompt ${index + 1}`,
            messageId: assistantMessageId,
            userMessageId: assistantMessageId.replace(/^a/, 'u'),
            assistantMessageId,
        })),
    });
}

function publishDifferentProjection(adapter: SiteAdapter): void {
    const source = sourcesByAdapter.get(adapter);
    const current = source?.read();
    if (!source || !current?.snapshot) throw new Error('test content source is missing');
    const documentRef = {
        ...current.snapshot.document,
        key: 'chatgpt:conversation:other',
        conversationId: 'other',
        canonicalUrl: 'https://chatgpt.com/c/other',
    } as const;
    source.publish({
        kind: 'ready',
        document: documentRef,
        snapshot: {
            ...current.snapshot,
            document: documentRef,
            projectionId: 'projection:other',
            contentToken: 'projection:other',
        },
    });
}

function buildCanonicalSnapshot(roundCount: number): any {
    return {
        conversationId: '12345678-1234-1234-1234-123456789abc',
        revision: 1,
        proof: 'observed-graph' as const,
        branchKey: 'branch-test',
        capturedAt: Date.now(),
        rounds: Array.from({ length: roundCount }, (_, index) => {
            const position = index + 1;
            return {
                id: `round-${position}`,
                position,
                userPrompt: `Prompt ${position}`,
                assistantContent: `Answer ${position}`,
                preview: `Prompt ${position}`,
                messageId: `assistant-${position}`,
                userMessageId: `user-${position}`,
                assistantMessageId: `assistant-${position}`,
            };
        }),
    };
}

function mountRoleWindow(positions: number[]): void {
    let main = document.querySelector('main');
    if (!(main instanceof HTMLElement)) {
        main = document.createElement('main');
        document.body.appendChild(main);
    }
    main.innerHTML = positions.map((position) => `
      <div id="user-${position}" data-turn="user" data-turn-id="round-${position}">
        <div data-message-author-role="user" data-message-id="user-${position}">Prompt ${position}</div>
      </div>
      <div id="assistant-${position}" data-turn="assistant" data-turn-id="round-${position}">
        <div data-message-author-role="assistant" data-message-id="assistant-${position}">Answer ${position}</div>
      </div>
    `).join('');
}

function mountVirtualizedTurnSlots(
    roundCount: number,
    mountedPositions: number[],
): {
    userSlots: Map<number, HTMLElement>;
    assistantSlots: Map<number, HTMLElement>;
    hydrateRound: (position: number) => HTMLElement;
} {
    document.body.innerHTML = '<main><div data-chatgpt-turn-slot-root></div></main>';
    const root = document.querySelector('[data-chatgpt-turn-slot-root]');
    if (!(root instanceof HTMLElement)) throw new Error('slot root is missing');
    root.insertAdjacentHTML('beforeend', '<div data-turn-id-container data-slot-sentinel></div>');

    const userSlots = new Map<number, HTMLElement>();
    const assistantSlots = new Map<number, HTMLElement>();
    for (let position = 1; position <= roundCount; position += 1) {
        const userSlot = document.createElement('div');
        const assistantSlot = document.createElement('div');
        userSlot.setAttribute('data-turn-id-container', `user-${position}`);
        assistantSlot.setAttribute('data-turn-id-container', `assistant-${position}`);
        root.append(userSlot, assistantSlot);
        userSlots.set(position, userSlot);
        assistantSlots.set(position, assistantSlot);
    }

    const hydrateRound = (position: number): HTMLElement => {
        const userSlot = userSlots.get(position);
        const assistantSlot = assistantSlots.get(position);
        if (!userSlot || !assistantSlot) throw new Error(`round ${position} slots are missing`);
        userSlot.innerHTML = `
            <section id="user-${position}" data-testid="conversation-turn-${position * 2 - 1}" data-turn="user" data-turn-id="round-${position}" data-turn-id-container="user-${position}">
                <div data-message-author-role="user" data-message-id="user-${position}">Prompt ${position}</div>
            </section>
        `;
        assistantSlot.innerHTML = `
            <section id="assistant-${position}" data-testid="conversation-turn-${position * 2}" data-turn="assistant" data-turn-id="assistant-turn-${position}" data-turn-id-container="assistant-${position}">
                <div data-message-author-role="assistant" data-message-id="assistant-${position}">Answer ${position}</div>
            </section>
        `;
        return document.getElementById(`user-${position}`) as HTMLElement;
    };

    for (const position of mountedPositions) hydrateRound(position);
    return { userSlots, assistantSlots, hydrateRound };
}

function relabelHydratedHostRound(
    slots: ReturnType<typeof mountVirtualizedTurnSlots>,
    hostPosition: number,
    canonicalPosition: number,
): void {
    const userSlot = slots.userSlots.get(hostPosition);
    const assistantSlot = slots.assistantSlots.get(hostPosition);
    if (!userSlot || !assistantSlot) throw new Error(`host round ${hostPosition} is missing`);
    userSlot.setAttribute('data-turn-id-container', `user-${canonicalPosition}`);
    assistantSlot.setAttribute('data-turn-id-container', `assistant-${canonicalPosition}`);
    userSlot.querySelector('[data-turn="user"]')?.setAttribute('data-turn-id', `round-${canonicalPosition}`);
    assistantSlot.querySelector('[data-turn="assistant"]')?.setAttribute('data-turn-id', `assistant-turn-${canonicalPosition}`);
    userSlot.querySelector('[data-message-author-role="user"]')?.setAttribute('data-message-id', `user-${canonicalPosition}`);
    assistantSlot.querySelector('[data-message-author-role="assistant"]')?.setAttribute('data-message-id', `assistant-${canonicalPosition}`);
}

function attachTestScrollRoot(adapter: ChatGPTNavigationTestAdapter): HTMLElement {
    const scrollRoot = document.createElement('div');
    Object.defineProperties(scrollRoot, {
        clientHeight: { configurable: true, value: 500 },
        scrollHeight: { configurable: true, value: 5000 },
        scrollTop: { configurable: true, writable: true, value: 0 },
    });
    scrollRoot.getBoundingClientRect = vi.fn(() => ({
        x: 0,
        y: 0,
        top: 0,
        left: 0,
        right: 1000,
        bottom: 500,
        width: 1000,
        height: 500,
        toJSON: () => ({}),
    }));
    scrollRoot.scrollTo = vi.fn((options: ScrollToOptions) => {
        scrollRoot.scrollTop = Number(options.top ?? 0);
    });
    adapter.getConversationScrollRoot = () => scrollRoot;
    return scrollRoot;
}

function setSyntheticRoundGeometry(positions: number[], currentPosition: number): void {
    for (const position of positions) {
        const top = position === currentPosition ? 180 : 1200 + position * 80;
        const rect = () => ({
            x: 0,
            y: top,
            top,
            left: 0,
            right: 800,
            bottom: top + 160,
            width: 800,
            height: 160,
            toJSON: () => ({}),
        });
        const user = document.getElementById(`user-${position}`);
        const assistant = document.getElementById(`assistant-${position}`);
        if (user) user.getBoundingClientRect = vi.fn(rect);
        if (assistant) assistant.getBoundingClientRect = vi.fn(rect);
    }
}

describe('ChatGPT directory navigation', () => {
    it('follows mounted messages whose display turn keys differ from canonical IDs', async () => {
        const { ChatGPTDirectoryController } = await import('@/ui/content/controllers/ChatGPTDirectoryController');
        document.body.innerHTML = `<main>
          <div data-turn-key="user-2" data-content-search-turn-key="display-turn-2">
            <div data-chatgpt-search-unit-key="display-turn-2:0:user" data-chatgpt-search-message-ids="user-2">Prompt 2</div>
            <div data-chatgpt-search-unit-key="display-turn-2:2:assistant" data-chatgpt-search-message-ids="assistant-2 assistant-2">
              <div data-markdown-text-style="assistant-message">Answer 2</div>
            </div>
          </div>
        </main>`;
        const adapter = new ChatGPTAdapter();
        const source = createConversationContentSource(buildCanonicalSnapshot(3));
        const surface = new ChatGPTConversationSurface({ adapter, content: source });
        const controller = new ChatGPTDirectoryController(adapter, null, { surface });
        const measureSlot = () => {
            document.querySelectorAll<HTMLElement>('[data-content-search-turn-key], [data-chatgpt-search-unit-key], [data-markdown-text-style]').forEach(element => { element.getBoundingClientRect = vi.fn(() => ({ top: 100, bottom: 600 } as DOMRect)); });
        };
        measureSlot();
        controller.init('light');
        try {
            const activePosition = () => document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot
                ?.querySelector<HTMLElement>('.rail__item[data-active="1"]')?.dataset.position;
            expect(activePosition()).toBe('2');
            document.querySelector('main')!.innerHTML = `<div data-turn-key="user-3" data-content-search-turn-key="display-turn-3">
              <div data-chatgpt-search-unit-key="display-turn-3:0:user" data-chatgpt-search-message-ids="user-3">Prompt 3</div>
              <div data-chatgpt-search-unit-key="display-turn-3:2:assistant" data-chatgpt-search-message-ids="assistant-3 assistant-3">
                <div data-markdown-text-style="assistant-message">Answer 3</div>
              </div>
            </div>`;
            measureSlot();
            surface.refreshSurface();
            await vi.advanceTimersByTimeAsync(600);
            expect(activePosition()).toBe('3');
        } finally {
            controller.dispose();
            surface.dispose();
            adapter.dispose();
        }
    });

    it('can repeatedly click a search-unit message with a distinct display turn key', async () => {
        const { ConversationNavigationCoordinator } = await import('@/services/content/ConversationNavigationCoordinator');
        const { ChatGPTDirectoryController } = await import('@/ui/content/controllers/ChatGPTDirectoryController');
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        document.body.innerHTML = `<main>
          <div data-turn-key="user-1" data-content-search-turn-key="display-turn-1">
            <div data-chatgpt-search-unit-key="display-turn-1:0:user" data-chatgpt-search-message-ids="user-1">Prompt 1</div>
            <div data-chatgpt-search-unit-key="display-turn-1:2:assistant" data-chatgpt-search-message-ids="assistant-1 assistant-1">
              <div data-markdown-text-style="assistant-message">Answer 1</div>
            </div>
          </div>
        </main>`;
        const adapter = new ChatGPTAdapter();
        const source = createConversationContentSource(buildCanonicalSnapshot(1));
        const surface = new ChatGPTConversationSurface({ adapter, content: source });
        const anchor = document.querySelector<HTMLElement>('[data-chatgpt-search-unit-key="display-turn-1:0:user"]')!;
        anchor.scrollIntoView = vi.fn();
        const navigation = new ConversationNavigationCoordinator({
            source,
            execute: (target, options) => navigateChatGPTDirectoryTarget(adapter, target, {
                ...options, surface, alignmentTimeoutMs: 0,
            }),
        });
        const controller = new ChatGPTDirectoryController(adapter, null, { surface, navigation });
        controller.init('light');
        try {
            document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot
                ?.querySelector<HTMLButtonElement>('[data-position="1"]')?.click();
            await vi.advanceTimersByTimeAsync(100);
            expect(anchor.scrollIntoView).toHaveBeenCalledOnce();
            document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot
                ?.querySelector<HTMLButtonElement>('[data-position="1"]')?.click();
            await vi.advanceTimersByTimeAsync(100);
            expect(anchor.scrollIntoView).toHaveBeenCalledTimes(2);
        } finally {
            controller.dispose();
            navigation.cancelActive();
            surface.dispose();
            adapter.dispose();
        }
    });

    it('keeps a directory click on the same message when history changes its ordinal before redraw', async () => {
        const { ConversationNavigationCoordinator } = await import('@/services/content/ConversationNavigationCoordinator');
        const { ChatGPTDirectoryController } = await import('@/ui/content/controllers/ChatGPTDirectoryController');
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([3]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(3));
        const surface = getSurface(adapter);
        const source = sourcesByAdapter.get(adapter)!;
        const anchor = document.getElementById('user-3')!;
        anchor.scrollIntoView = vi.fn();
        const execute = vi.fn((target, options) => navigateChatGPTDirectoryTarget(adapter, target, {
            ...options, surface,
        }));
        const navigation = new ConversationNavigationCoordinator({ source, execute });
        const controller = new ChatGPTDirectoryController(adapter, null, { surface, navigation });
        controller.init('light');
        try {
            const button = document.getElementById('aimd-chatgpt-directory-rail')!
                .shadowRoot!.querySelector<HTMLButtonElement>('[data-position="3"]')!;
            const snapshot = buildCanonicalSnapshot(3);
            snapshot.revision = 2;
            snapshot.rounds.unshift({
                id: 'round-0', userPrompt: 'Older prompt', assistantContent: 'Older answer',
                userMessageId: 'user-0', assistantMessageId: 'assistant-0',
            });
            source.publish(snapshot);

            button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            button.click();
            await vi.advanceTimersByTimeAsync(240);

            expect(execute).toHaveBeenCalledOnce();
            expect(execute.mock.calls[0]![0]).toMatchObject({ position: 4, assistantMessageId: 'assistant-3' });
            expect(anchor.scrollIntoView).toHaveBeenCalledOnce();
        } finally {
            controller.dispose();
            navigation.cancelActive();
        }
    });

    it('navigates directly from the Runtime Surface without a duplicate content projection', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([1]);
        const source = createConversationContentSource(buildCanonicalSnapshot(1));
        const surface = new ChatGPTConversationSurface({ adapter, content: source });
        const anchor = document.getElementById('user-1');
        if (!(anchor instanceof HTMLElement)) throw new Error('surface anchor is missing');
        anchor.scrollIntoView = vi.fn();

        const result = await navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
            surface,
            alignmentTimeoutMs: 0,
        });

        expect(result).toEqual({ ok: true });
        expect(anchor.scrollIntoView).toHaveBeenCalledTimes(1);
        surface.dispose();
    });

    beforeEach(() => {
        vi.useFakeTimers();
        window.history.replaceState({}, '', '/c/12345678-1234-1234-1234-123456789abc');
        navigationMocks.scrollToBookmarkTargetWithRetry.mockReset();
        navigationMocks.highlightNavigationTarget.mockReset();
        window.localStorage.clear();
        document.body.innerHTML = '';
    });

    afterEach(() => {
        ownedSurfaces.forEach((surface) => surface.dispose());
        // Fake adapters do not own ChatGPT's real adapter disposal boundary.
        ownedAdapters.forEach((adapter) => disposeChatGPTPageIndex(adapter));
        ownedAdapters.clear();
        ownedSurfaces.clear();
        vi.runOnlyPendingTimers();
        vi.useRealTimers();
        document.body.innerHTML = '';
        window.localStorage.clear();
    });

    it('realigns the materialized anchor when host hydration shifts it after the first scroll', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const anchor = buildMaterializedRoundDom();
        publishCanonicalRounds(adapter, ['a1']);
        const releaseListener = vi.fn();
        window.addEventListener('aimd:chatgpt-send-position-restore:release', releaseListener);
        let top = 0;
        anchor.getBoundingClientRect = vi.fn(() => ({
            x: 0,
            y: top,
            top,
            left: 0,
            right: 100,
            bottom: top + 40,
            width: 100,
            height: 40,
            toJSON: () => ({}),
        }));
        anchor.scrollIntoView = vi.fn(() => {
            top = 0;
            if ((anchor.scrollIntoView as ReturnType<typeof vi.fn>).mock.calls.length === 1) {
                window.setTimeout(() => {
                    top = 36;
                }, 20);
            }
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
            surface: getSurface(adapter),
            alignmentTimeoutMs: 240,
            alignmentQuietMs: 40,
            alignmentTolerancePx: 8,
            maxAlignmentAttempts: 3,
        });

        await vi.advanceTimersByTimeAsync(260);
        const result = await resultPromise;

        expect(result).toEqual({ ok: true });
        expect(releaseListener).toHaveBeenCalled();
        expect(anchor.scrollIntoView).toHaveBeenCalledTimes(2);
        expect(navigationMocks.highlightNavigationTarget).toHaveBeenCalledWith(anchor);
        window.removeEventListener('aimd:chatgpt-send-position-restore:release', releaseListener);
    });

    it('retries when the first scroll stops before the scrollport start', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const anchor = buildMaterializedRoundDom();
        publishCanonicalRounds(adapter, ['a1']);
        const scrollRoot = document.createElement('div');
        scrollRoot.append(...Array.from(document.body.children));
        document.body.append(scrollRoot);
        scrollRoot.getBoundingClientRect = vi.fn(() => ({
            x: 0, y: 52, top: 52, left: 0, right: 100, bottom: 900,
            width: 100, height: 848, toJSON: () => ({}),
        }));
        adapter.getConversationScrollRoot = () => scrollRoot;
        let top = 1200;
        anchor.getBoundingClientRect = vi.fn(() => ({
            x: 0, y: top, top, left: 0, right: 100, bottom: top + 40,
            width: 100, height: 40, toJSON: () => ({}),
        }));
        anchor.scrollIntoView = vi.fn(() => {
            top = (anchor.scrollIntoView as ReturnType<typeof vi.fn>).mock.calls.length === 1 ? 1200 : 52;
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
            surface: getSurface(adapter),
            alignmentTimeoutMs: 240,
            alignmentQuietMs: 40,
            maxAlignmentAttempts: 3,
        });
        await vi.advanceTimersByTimeAsync(260);

        expect(await resultPromise).toEqual({ ok: true });
        expect(anchor.scrollIntoView).toHaveBeenCalledTimes(2);
    });

    it('preserves a stable post-scroll anchor offset when the adapter cannot identify the scroll root', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const anchor = buildMaterializedRoundDom();
        publishCanonicalRounds(adapter, ['a1']);
        let top = 1200;
        anchor.getBoundingClientRect = vi.fn(() => ({
            top, bottom: top + 40, left: 0, right: 100, x: 0, y: top,
            width: 100, height: 40, toJSON: () => ({}),
        }));
        anchor.scrollIntoView = vi.fn(() => { top = 52; });
        const pending = navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
            surface: getSurface(adapter), alignmentTimeoutMs: 240, alignmentQuietMs: 40,
        });
        await vi.advanceTimersByTimeAsync(260);

        expect(await pending).toEqual({ ok: true });
        expect(anchor.scrollIntoView).toHaveBeenCalledOnce();
    });

    it('does not keep realigning after the user starts navigating manually', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const anchor = buildMaterializedRoundDom();
        publishCanonicalRounds(adapter, ['a1']);
        let top = 0;
        anchor.getBoundingClientRect = vi.fn(() => ({
            x: 0,
            y: top,
            top,
            left: 0,
            right: 100,
            bottom: top + 40,
            width: 100,
            height: 40,
            toJSON: () => ({}),
        }));
        anchor.scrollIntoView = vi.fn(() => {
            top = 0;
            window.setTimeout(() => {
                top = 36;
            }, 20);
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
            surface: getSurface(adapter),
            alignmentTimeoutMs: 240,
            alignmentQuietMs: 40,
            alignmentTolerancePx: 8,
            maxAlignmentAttempts: 3,
        });

        await vi.advanceTimersByTimeAsync(30);
        document.dispatchEvent(new WheelEvent('wheel', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(260);
        const result = await resultPromise;

        expect(result).toEqual({ ok: false, message: 'Navigation cancelled', reason: 'cancelled' });
        expect(anchor.scrollIntoView).toHaveBeenCalledTimes(1);
    });

    it('rejects an alignment when the conversation changes while its old anchor stays connected', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const anchor = buildMaterializedRoundDom();
        publishCanonicalRounds(adapter, ['a1']);
        anchor.scrollIntoView = vi.fn();
        const pending = navigateChatGPTDirectoryTarget(adapter, { position: 1, assistantMessageId: 'a1' }, {
            surface: getSurface(adapter), alignmentTimeoutMs: 240, alignmentQuietMs: 40,
        });
        await vi.advanceTimersByTimeAsync(20);
        publishDifferentProjection(adapter);
        await vi.advanceTimersByTimeAsync(260);

        expect(await pending).toMatchObject({ ok: false, message: 'Conversation changed' });
        expect(anchor.scrollIntoView).toHaveBeenCalledOnce();
        expect(navigationMocks.highlightNavigationTarget).not.toHaveBeenCalled();
    });

    it('does not restart the navigation timeout after a slow target hydration', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const slots = mountVirtualizedTurnSlots(2, [1]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(2));
        const targetSlot = slots.userSlots.get(2)!;
        targetSlot.scrollIntoView = vi.fn(() => {
            window.setTimeout(() => {
                const anchor = slots.hydrateRound(2);
                anchor.scrollIntoView = vi.fn();
                getSurface(adapter).refreshSurface();
            }, 80);
        });
        const pending = navigateChatGPTDirectoryTarget(adapter, { position: 2 }, {
            surface: getSurface(adapter), timeoutMs: 100, alignmentTimeoutMs: 240, alignmentQuietMs: 40,
        });
        let settled = false;
        void pending.then(() => { settled = true; });
        await vi.advanceTimersByTimeAsync(101);

        expect(settled).toBe(true);
        expect(await pending).toMatchObject({ ok: false });
        expect(navigationMocks.highlightNavigationTarget).not.toHaveBeenCalled();
    });

    it('verifies late host convergence after both alignment scrolls without scrolling again', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const slots = mountVirtualizedTurnSlots(2, [1]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(2));
        const surface = getSurface(adapter);
        const root = attachTestScrollRoot(adapter);
        root.append(document.querySelector('main')!);
        document.body.append(root);
        let top = 0;
        let alignedScrolls = 0;
        let anchor: HTMLElement | null = null;
        slots.userSlots.get(2)!.scrollIntoView = vi.fn(() => {
            window.setTimeout(() => {
                anchor = slots.hydrateRound(2);
                anchor.getBoundingClientRect = vi.fn(() => ({
                    x: 0, y: top, top, bottom: top + 40, left: 0, right: 100, width: 100, height: 40, toJSON: () => ({}),
                }));
                slots.assistantSlots.get(2)!.querySelector<HTMLElement>('[data-message-author-role="assistant"]')!.getBoundingClientRect =
                    () => new DOMRect(0, top + 40, 800, 80);
                anchor.scrollIntoView = vi.fn(() => {
                    alignedScrolls += 1;
                    top = 0;
                    window.setTimeout(() => { top = 360 * alignedScrolls; }, 20);
                    if (alignedScrolls === 2) window.setTimeout(() => { top = 0; }, 160);
                });
                invalidateChatGPTDomRoundSnapshot(adapter);
                surface.refreshSurface();
            }, 80);
        });
        let result: unknown;
        const pending = navigateChatGPTDirectoryTarget(adapter, { position: 2, assistantMessageId: 'assistant-2' }, {
            source: 'directory', surface, timeoutMs: 1_000, alignmentTimeoutMs: 500, alignmentQuietMs: 80, maxAlignmentAttempts: 2,
        }).then(value => { result = value; return value; });

        await vi.advanceTimersByTimeAsync(250);
        expect(result).toBeUndefined();
        expect(alignedScrolls).toBe(2);
        await vi.advanceTimersByTimeAsync(200);

        expect(await pending).toEqual({ ok: true });
        expect(alignedScrolls).toBe(2);
        expect(navigationMocks.highlightNavigationTarget).toHaveBeenCalledWith(anchor);
    });

    it.each(['cancel', 'deadline', 'never-stable'] as const)(
        'keeps alignment verification bounded and fail-closed after its scroll budget (%s)', async (end) => {
            const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
            const adapter = new ChatGPTNavigationTestAdapter();
            const anchor = buildMaterializedRoundDom();
            publishCanonicalRounds(adapter, ['a1']);
            const root = attachTestScrollRoot(adapter);
            root.append(...Array.from(document.body.children));
            document.body.append(root);
            anchor.getBoundingClientRect = vi.fn(() => ({
                x: 0, y: 100, top: 100, bottom: 140, left: 0, right: 100, width: 100, height: 40, toJSON: () => ({}),
            }));
            anchor.scrollIntoView = vi.fn();
            const pending = navigateChatGPTDirectoryTarget(adapter, { position: 1, assistantMessageId: 'a1' }, {
                source: 'directory', surface: getSurface(adapter), timeoutMs: end === 'deadline' ? 220 : 1_000,
                alignmentTimeoutMs: 350, alignmentQuietMs: 80, maxAlignmentAttempts: 2,
            });

            await vi.advanceTimersByTimeAsync(200);
            if (end === 'cancel') document.dispatchEvent(new WheelEvent('wheel', { bubbles: true }));
            await vi.advanceTimersByTimeAsync(200);

            expect(await pending).toEqual(end === 'cancel'
                ? { ok: false, message: 'Navigation cancelled', reason: 'cancelled' }
                : end === 'deadline'
                ? { ok: false, message: 'Conversation hydration timeout', reason: 'hydration-timeout' }
                : { ok: false, message: 'Navigation target did not stabilize' });
            expect(anchor.scrollIntoView).toHaveBeenCalledTimes(2);
            expect(navigationMocks.highlightNavigationTarget).not.toHaveBeenCalled();
        },
    );

    it.each([0, 100])('clips alignment waits to the absolute deadline after an expensive initial scroll (offset=%s)', async (top) => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const anchor = buildMaterializedRoundDom();
        publishCanonicalRounds(adapter, ['a1']);
        const root = attachTestScrollRoot(adapter);
        root.append(...Array.from(document.body.children));
        document.body.append(root);
        anchor.getBoundingClientRect = vi.fn(() => ({
            x: 0, y: top, top, bottom: top + 40, left: 0, right: 100, width: 100, height: 40, toJSON: () => ({}),
        }));
        anchor.scrollIntoView = vi.fn(() => { vi.advanceTimersByTime(60); });
        const startedAt = Date.now();
        let result: unknown;
        let settledAt: number | undefined;
        const pending = navigateChatGPTDirectoryTarget(adapter, { position: 1, assistantMessageId: 'a1' }, {
            source: 'directory', surface: getSurface(adapter), timeoutMs: 1_000, deadlineMs: startedAt + 100,
            alignmentTimeoutMs: 500, alignmentQuietMs: 80, maxAlignmentAttempts: 1,
        }).then(value => { result = value; settledAt = Date.now() - startedAt; return value; });
        await Promise.resolve();
        expect(Date.now() - startedAt).toBe(60);

        await vi.advanceTimersByTimeAsync(40);

        expect(result).toEqual({ ok: false, message: 'Conversation hydration timeout', reason: 'hydration-timeout' });
        expect(settledAt).toBe(100);
        await pending;
        expect(anchor.scrollIntoView).toHaveBeenCalledOnce();
        expect(navigationMocks.highlightNavigationTarget).not.toHaveBeenCalled();
    });

    it.each(['remounted', 'during-alignment', 'interrupted', 'expired', 'twice'] as const)(
        'handles a missing exact Directory anchor after scrolling (%s)', async end => {
            const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
            const adapter = new ChatGPTNavigationTestAdapter();
            const initial = buildMaterializedRoundDom();
            const root = attachTestScrollRoot(adapter);
            document.body.append(root);
            root.append(...document.querySelectorAll('[data-turn-id-container]'));
            publishCanonicalRounds(adapter, ['a1']);
            const surface = getSurface(adapter);
            const baseline = surface.readFrame();
            const host = initial.parentElement!;
            const replacement = initial.cloneNode(true) as HTMLElement;
            let current: HTMLElement | null = initial;
            let top = 300;
            initial.getBoundingClientRect = replacement.getBoundingClientRect = () => new DOMRect(0, top, 800, 80);
            baseline.obtainedTurns[0]!.materialization!.messageElement.getBoundingClientRect = () => new DOMRect(0, top + 80, 800, 120);
            replacement.scrollIntoView = vi.fn(() => {
                top = 0;
                if (end === 'twice') { replacement.remove(); current = null; }
            });
            initial.scrollIntoView = vi.fn(() => {
                const detach = () => {
                    initial.remove();
                    current = null;
                    if (end !== 'expired') window.setTimeout(() => {
                        top = 300;
                        host.append(replacement);
                        current = replacement;
                    }, 120);
                };
                if (end === 'during-alignment') { top = 0; window.setTimeout(detach, 100); }
                else detach();
            });
            vi.spyOn(surface, 'readFrame').mockImplementation(() => ({
                ...baseline,
                obtainedTurns: baseline.obtainedTurns.map(entry => ({
                    ...entry,
                    materialization: current ? { ...entry.materialization!, jumpAnchorElement: current } : null,
                })),
            }));
            const result = navigateChatGPTDirectoryTarget(adapter, { position: 1, assistantMessageId: 'a1' }, {
                surface, source: 'directory', timeoutMs: 1000, alignmentTimeoutMs: 650, alignmentQuietMs: 80,
            });
            await vi.advanceTimersByTimeAsync(20);
            if (end === 'interrupted') document.dispatchEvent(new WheelEvent('wheel', { bubbles: true }));
            await vi.advanceTimersByTimeAsync(820);

            if (end === 'remounted' || end === 'during-alignment') {
                await expect(result).resolves.toEqual({ ok: true });
                expect(navigationMocks.highlightNavigationTarget).toHaveBeenCalledExactlyOnceWith(replacement);
            } else {
                await expect(result).resolves.toMatchObject({
                    ok: false, reason: end === 'interrupted' ? 'cancelled' : 'slot-missing',
                });
                expect(navigationMocks.highlightNavigationTarget).not.toHaveBeenCalled();
            }
            expect(replacement.scrollIntoView).toHaveBeenCalledTimes(end === 'remounted' || end === 'during-alignment' || end === 'twice' ? 1 : 0);
        },
    );

    it.each(['normal', 'reverse', 'reply-below-fold', 'visible-after-correction'] as const)(
        'confirms an exact reply when its question cannot be the landing (%s)', async mode => {
            const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
            const adapter = new ChatGPTNavigationTestAdapter();
            const anchor = buildMaterializedRoundDom();
            const root = attachTestScrollRoot(adapter);
            root.append(...document.body.children);
            document.body.append(root);
            publishCanonicalRounds(adapter, ['a1']);
            const surface = getSurface(adapter);
            const reply = surface.readFrame().obtainedTurns[0]!.materialization!.messageElement;
            if (mode === 'reverse') root.style.flexDirection = 'column-reverse';
            root.scrollTop = mode === 'normal' ? 4500 : 0;
            let replyTop = mode === 'reply-below-fold' ? 950 : 220;
            anchor.getBoundingClientRect = () => new DOMRect(0, mode === 'reply-below-fold' ? 0 : 120, 800, 80);
            reply.getBoundingClientRect = () => new DOMRect(0, replyTop, 800, 180);
            anchor.scrollIntoView = vi.fn();
            reply.scrollIntoView = vi.fn(() => { replyTop = 140; });

            const pending = navigateChatGPTDirectoryTarget(adapter, { position: 1, assistantMessageId: 'a1' }, {
                source: 'directory', surface, alignmentQuietMs: 50, alignmentTimeoutMs: 400,
            });
            await vi.advanceTimersByTimeAsync(350);

            await expect(pending).resolves.toEqual({ ok: true });
            expect(anchor.scrollIntoView).toHaveBeenCalledTimes(mode === 'visible-after-correction' ? 2 : 1);
            expect(reply.scrollIntoView).toHaveBeenCalledTimes(mode === 'reply-below-fold' ? 1 : 0);
        },
    );

    it('stops an old alignment when a newer Directory click aborts its signal', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const anchor = buildMaterializedRoundDom();
        publishCanonicalRounds(adapter, ['a1']);
        anchor.scrollIntoView = vi.fn();
        const controller = new AbortController();
        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
            surface: getSurface(adapter), source: 'directory', signal: controller.signal,
            alignmentTimeoutMs: 240, alignmentQuietMs: 40,
        });

        await vi.advanceTimersByTimeAsync(30);
        controller.abort();
        await vi.advanceTimersByTimeAsync(260);

        expect(await resultPromise).toEqual({ ok: false, message: 'Navigation cancelled', reason: 'cancelled' });
        expect(anchor.scrollIntoView).toHaveBeenCalledOnce();
    });

    it('does not report success when the exact anchor remains outside the alignment tolerance', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const anchor = buildMaterializedRoundDom();
        publishCanonicalRounds(adapter, ['a1']);
        let top = 0;
        anchor.getBoundingClientRect = vi.fn(() => ({
            x: 0,
            y: top,
            top,
            left: 0,
            right: 100,
            bottom: top + 40,
            width: 100,
            height: 40,
            toJSON: () => ({}),
        }));
        anchor.scrollIntoView = vi.fn(() => {
            top = 0;
            window.setTimeout(() => {
                top = 36;
            }, 20);
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
            surface: getSurface(adapter),
            alignmentTimeoutMs: 180,
            alignmentQuietMs: 40,
            alignmentTolerancePx: 8,
            maxAlignmentAttempts: 2,
        });
        await vi.advanceTimersByTimeAsync(220);
        const result = await resultPromise;

        expect(result).toEqual({ ok: false, message: 'Navigation target did not stabilize' });
        expect(anchor.scrollIntoView).toHaveBeenCalledTimes(2);
        expect(navigationMocks.highlightNavigationTarget).not.toHaveBeenCalled();
    });

    it('does not attach whole-page diagnostic observers during normal navigation', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const NativeMutationObserver = window.MutationObserver;
        const mutationObserverConstructor = vi.fn(function MutationObserverMock(
            callback: MutationCallback,
        ) {
            return new NativeMutationObserver(callback);
        });
        const resizeObserverConstructor = vi.fn(function ResizeObserverMock() {
            return {
            observe: vi.fn(),
            unobserve: vi.fn(),
            disconnect: vi.fn(),
            };
        });
        vi.stubGlobal('MutationObserver', mutationObserverConstructor);
        vi.stubGlobal('ResizeObserver', resizeObserverConstructor);

        try {
            const adapter = new ChatGPTNavigationTestAdapter();
            const anchor = buildMaterializedRoundDom();
            publishCanonicalRounds(adapter, ['a1']);
            anchor.scrollIntoView = vi.fn();
            anchor.getBoundingClientRect = vi.fn(() => ({
                x: 0,
                y: 0,
                top: 0,
                left: 0,
                right: 100,
                bottom: 40,
                width: 100,
                height: 40,
                toJSON: () => ({}),
            }));
            const observerCountBeforeNavigation = mutationObserverConstructor.mock.calls.length;

            const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
                surface: getSurface(adapter),
                alignmentTimeoutMs: 160,
                alignmentQuietMs: 40,
            });
            await vi.advanceTimersByTimeAsync(200);
            const result = await resultPromise;

            expect(result).toEqual({ ok: true });
            expect(mutationObserverConstructor).toHaveBeenCalledTimes(observerCountBeforeNavigation);
            expect(resizeObserverConstructor).not.toHaveBeenCalled();
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('materializes an unmounted canonical target through its persistent host slot without pixel probing', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const slots = mountVirtualizedTurnSlots(14, [1, 13, 14]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(14));
        const scrollRoot = attachTestScrollRoot(adapter);
        const targetSlot = slots.userSlots.get(10);
        if (!targetSlot) throw new Error('target slot is missing');
        targetSlot.scrollIntoView = vi.fn(() => {
            const anchor = slots.hydrateRound(10);
            anchor.scrollIntoView = vi.fn();
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 10 }, {
            surface: getSurface(adapter),
            timeoutMs: 300,
            alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(100);
        const result = await resultPromise;

        expect(result).toEqual({ ok: true });
        expect(targetSlot.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollRoot.scrollTo).not.toHaveBeenCalled();
        expect(navigationMocks.highlightNavigationTarget).toHaveBeenCalledWith(document.getElementById('user-10'));
    });

    it('uses the stable assistant ID when a Directory target has a provisional turn ID', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([1, 2]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(2));
        const anchor = document.getElementById('user-2') as HTMLElement;
        anchor.scrollIntoView = vi.fn();

        const result = await navigateChatGPTDirectoryTarget(adapter, {
            position: 1,
            roundId: 'provisional-turn-2',
            userMessageId: 'user-2',
            assistantMessageId: 'assistant-2',
        }, { surface: getSurface(adapter), source: 'directory', alignmentTimeoutMs: 0 });

        expect(result).toEqual({ ok: true });
        expect(anchor.scrollIntoView).toHaveBeenCalledOnce();
    });

    it('uses a current turn-key shell to hydrate the exact directory target', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        document.body.innerHTML = '<main><div data-content-search-turn-key="round-2" data-turn-key="user-2"></div></main>';
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(3));
        const scrollRoot = attachTestScrollRoot(adapter);
        const slot = document.querySelector<HTMLElement>('[data-content-search-turn-key="round-2"]')!;
        slot.scrollIntoView = vi.fn(() => {
            slot.innerHTML = `
              <div data-turn="user" data-turn-id="round-2"><div data-message-author-role="user" data-message-id="user-2">Prompt 2</div></div>
              <div data-turn="assistant" data-turn-id="round-2"><div data-message-author-role="assistant" data-message-id="assistant-2">Answer 2</div></div>`;
            slot.querySelector<HTMLElement>('[data-turn="user"]')!.scrollIntoView = vi.fn();
        });
        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 2, roundId: 'round-2', userMessageId: 'user-2', assistantMessageId: 'assistant-2' }, {
            surface: getSurface(adapter), timeoutMs: 300, alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(100);
        expect(await resultPromise).toEqual({ ok: true });
        expect(slot.scrollIntoView).toHaveBeenCalledOnce();
        expect(scrollRoot.scrollTo).not.toHaveBeenCalled();
    });

    it.each(['directory', 'stepper', 'reader', 'bookmark', undefined] as const)(
        'limits incomplete-round slot recovery to page controls (source: %s)', async (source) => {
            const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
            const adapter = new ChatGPTNavigationTestAdapter();
            const slots = mountVirtualizedTurnSlots(14, [13, 14]);
            const snapshot = buildCanonicalSnapshot(14);
            snapshot.rounds[0].userMessageId = null;
            setCanonicalSnapshot(adapter, snapshot);
            const scrollRoot = attachTestScrollRoot(adapter);
            const slot = slots.userSlots.get(10)!;
            slot.scrollIntoView = vi.fn(() => {
                slots.hydrateRound(10).scrollIntoView = vi.fn();
            });

            const promise = navigateChatGPTDirectoryTarget(adapter, { position: 10 }, {
                surface: getSurface(adapter), source, timeoutMs: 300, alignmentTimeoutMs: 0,
            });
            await vi.advanceTimersByTimeAsync(100);
            const result = await promise;
            const isPageControl = source === 'directory' || source === 'stepper';
            expect(result.ok).toBe(isPageControl);
            expect(slot.scrollIntoView).toHaveBeenCalledTimes(isPageControl ? 1 : 0);
            expect(scrollRoot.scrollTo).not.toHaveBeenCalled();
        },
    );

    it('waits for hydration events without repeating the coarse slot scroll', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const slots = mountVirtualizedTurnSlots(14, [1, 13, 14]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(14));
        const scrollRoot = attachTestScrollRoot(adapter);
        const targetSlot = slots.userSlots.get(10);
        if (!targetSlot) throw new Error('target slot is missing');
        targetSlot.scrollIntoView = vi.fn(() => {
            window.setTimeout(() => {
                const anchor = slots.hydrateRound(10);
                anchor.scrollIntoView = vi.fn();
                invalidateChatGPTDomRoundSnapshot(adapter);
            }, 40);
        });
        const querySelectorAll = vi.spyOn(Element.prototype, 'querySelectorAll');

        try {
            const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 10 }, {
                surface: getSurface(adapter),
                timeoutMs: 300,
                alignmentTimeoutMs: 0,
            });
            await vi.advanceTimersByTimeAsync(100);
            const result = await resultPromise;
            const slotDiscoveryQueries = querySelectorAll.mock.calls.filter(
                ([selector]) => selector === '[data-turn-id-container]',
            );

            expect(result).toEqual({ ok: true });
            expect(targetSlot.scrollIntoView).toHaveBeenCalledTimes(1);
            expect(slotDiscoveryQueries).toHaveLength(1);
            expect(scrollRoot.scrollTo).not.toHaveBeenCalled();
        } finally {
            querySelectorAll.mockRestore();
        }
    });

    it('retries an exact host slot when the first long scroll leaves it outside the viewport', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const slots = mountVirtualizedTurnSlots(14, [1, 13, 14]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(14));
        const root = attachTestScrollRoot(adapter);
        root.append(document.querySelector('main')!);
        document.body.append(root);
        const slot = slots.userSlots.get(2)!;
        let top = 1500;
        slot.getBoundingClientRect = vi.fn(() => ({
            x: 0, y: top, top, left: 0, right: 100, bottom: top + 40,
            width: 100, height: 40, toJSON: () => ({}),
        }));
        slot.scrollIntoView = vi.fn(() => {
            if ((slot.scrollIntoView as ReturnType<typeof vi.fn>).mock.calls.length === 2) {
                top = 0;
                slots.hydrateRound(2).scrollIntoView = vi.fn();
            }
        });

        const promise = navigateChatGPTDirectoryTarget(adapter, { position: 2 }, {
            surface: getSurface(adapter), timeoutMs: 400, alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(440);

        expect(await promise).toEqual({ ok: true });
        expect(slot.scrollIntoView).toHaveBeenCalledTimes(2);
        expect(root.scrollTo).not.toHaveBeenCalled();
    });

    it('retries a visible empty host slot after settling so a second click is unnecessary', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const slots = mountVirtualizedTurnSlots(14, [1, 13, 14]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(14));
        const root = attachTestScrollRoot(adapter);
        root.append(document.querySelector('main')!);
        document.body.append(root);
        const slot = slots.userSlots.get(2)!;
        slot.getBoundingClientRect = vi.fn(() => ({
            x: 0, y: 0, top: 0, left: 0, right: 100, bottom: 40,
            width: 100, height: 40, toJSON: () => ({}),
        }));
        slot.scrollIntoView = vi.fn(() => {
            if ((slot.scrollIntoView as ReturnType<typeof vi.fn>).mock.calls.length === 2) {
                slots.hydrateRound(2).scrollIntoView = vi.fn();
            }
        });

        const promise = navigateChatGPTDirectoryTarget(adapter, { position: 2 }, {
            surface: getSurface(adapter), timeoutMs: 500, alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(520);

        expect(await promise).toEqual({ ok: true });
        expect(slot.scrollIntoView).toHaveBeenCalledTimes(2);
        expect(root.scrollTo).not.toHaveBeenCalled();
    });

    it('keeps using the calibrated host slot during slow long-distance hydration instead of pixel fallback', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const slots = mountVirtualizedTurnSlots(14, [1, 13, 14]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(14));
        const scrollRoot = attachTestScrollRoot(adapter);
        const targetSlot = slots.userSlots.get(2);
        if (!targetSlot) throw new Error('target slot is missing');
        targetSlot.scrollIntoView = vi.fn(() => {
            window.setTimeout(() => {
                const anchor = slots.hydrateRound(2);
                anchor.scrollIntoView = vi.fn();
                invalidateChatGPTDomRoundSnapshot(adapter);
            }, 80);
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 2 }, {
            surface: getSurface(adapter),
            timeoutMs: 500,
            alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(520);
        const result = await resultPromise;

        expect(result).toEqual({ ok: true });
        expect(targetSlot.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollRoot.scrollTo).not.toHaveBeenCalled();
    });

    it('uses the target message identity when an unrelated host slot breaks ordinal alignment', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const slots = mountVirtualizedTurnSlots(18, [2, 17, 18]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(17));
        const scrollRoot = attachTestScrollRoot(adapter);
        // Host slot 16 is retained by the page but is not part of the current
        // canonical branch. The next hydrated rounds therefore start at host
        // slots 17/18 while their message identities remain canonical 16/17.
        slots.userSlots.get(16)?.setAttribute('data-turn-id-container', 'unrelated-user-slot');
        slots.assistantSlots.get(16)?.setAttribute('data-turn-id-container', 'unrelated-assistant-slot');
        relabelHydratedHostRound(slots, 17, 16);
        relabelHydratedHostRound(slots, 18, 17);
        const targetSlot = slots.userSlots.get(10);
        if (!targetSlot) throw new Error('target slot is missing');
        targetSlot.scrollIntoView = vi.fn(() => {
            const anchor = slots.hydrateRound(10);
            anchor.scrollIntoView = vi.fn();
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 10 }, {
            surface: getSurface(adapter),
            timeoutMs: 300,
            alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(100);
        const result = await resultPromise;

        expect(result).toEqual({ ok: true });
        expect(targetSlot.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollRoot.scrollTo).not.toHaveBeenCalled();
    });

    it('uses an identity slot even when the mounted host window is smaller than the graph', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const slots = mountVirtualizedTurnSlots(3, [1]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(200));
        const scrollRoot = attachTestScrollRoot(adapter);
        const targetSlot = slots.userSlots.get(3);
        if (!targetSlot) throw new Error('target slot is missing');
        targetSlot.scrollIntoView = vi.fn(() => {
            const anchor = slots.hydrateRound(3);
            anchor.scrollIntoView = vi.fn();
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 3 }, {
            surface: getSurface(adapter),
            timeoutMs: 300,
            alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(100);
        const result = await resultPromise;

        expect(result).toEqual({ ok: true });
        expect(targetSlot.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollRoot.scrollTo).not.toHaveBeenCalled();
    });

    it('fails closed without pixel fallback when a calibrated host slot never hydrates', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const slots = mountVirtualizedTurnSlots(14, [1, 13, 14]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(14));
        const scrollRoot = attachTestScrollRoot(adapter);
        const targetSlot = slots.userSlots.get(2);
        if (!targetSlot) throw new Error('target slot is missing');
        targetSlot.scrollIntoView = vi.fn();

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 2 }, {
            surface: getSurface(adapter),
            timeoutMs: 200,
            alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(220);
        const result = await resultPromise;

        expect(result).toEqual({ ok: false, message: 'Conversation hydration timeout' });
        expect(targetSlot.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollRoot.scrollTo).not.toHaveBeenCalled();
    });

    it('uses the ordered surface cursor to seek down when the target has no host slot', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([1]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(8));
        const surface = getSurface(adapter);
        const scrollRoot = attachTestScrollRoot(adapter);
        setSyntheticRoundGeometry([1], 1);
        const scrollTo = vi.spyOn(scrollRoot, 'scrollTo').mockImplementation((options: ScrollToOptions) => {
            scrollRoot.scrollTop = Number(options.top ?? 0);
            mountRoleWindow([1, 5]);
            setSyntheticRoundGeometry([1, 5], 5);
            const anchor = document.getElementById('user-5');
            if (anchor) anchor.scrollIntoView = vi.fn();
            invalidateChatGPTDomRoundSnapshot(adapter);
            surface.refreshSurface();
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 5 }, {
            surface,
            timeoutMs: 300,
            alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(360);
        const result = await resultPromise;

        expect(result).toEqual({ ok: true });
        expect(scrollTo).toHaveBeenCalled();
        expect(scrollTo.mock.calls[0]?.[0]).toMatchObject({ top: expect.any(Number) });
        expect(Number(scrollTo.mock.calls[0]?.[0].top)).toBeGreaterThan(0);
    });

    it('uses the configured initial seek stride before adaptive correction', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([1]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(8));
        const surface = getSurface(adapter);
        const scrollRoot = attachTestScrollRoot(adapter);
        Object.defineProperty(scrollRoot, 'scrollHeight', { configurable: true, value: 10_000 });
        setSyntheticRoundGeometry([1], 1);
        const scrollTo = vi.spyOn(scrollRoot, 'scrollTo').mockImplementation((options: ScrollToOptions) => {
            scrollRoot.scrollTop = Number(options.top ?? 0);
            mountRoleWindow([1, 5]);
            setSyntheticRoundGeometry([1, 5], 5);
            const anchor = document.getElementById('user-5');
            if (anchor) anchor.scrollIntoView = vi.fn();
            invalidateChatGPTDomRoundSnapshot(adapter);
            surface.refreshSurface();
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 5 }, {
            surface,
            timeoutMs: 300,
            alignmentTimeoutMs: 0,
            seekStepPx: 4_600,
        } as any);
        await vi.advanceTimersByTimeAsync(360);
        const result = await resultPromise;

        expect(result).toEqual({ ok: true });
        expect(scrollTo).toHaveBeenCalled();
        expect(Number(scrollTo.mock.calls[0]?.[0].top)).toBe(4_600);
    });

    it('uses the ordered surface cursor to seek up when the target has no host slot', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([5]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(8));
        const surface = getSurface(adapter);
        const scrollRoot = attachTestScrollRoot(adapter);
        scrollRoot.scrollTop = 2000;
        setSyntheticRoundGeometry([5], 5);
        const scrollTo = vi.spyOn(scrollRoot, 'scrollTo').mockImplementation((options: ScrollToOptions) => {
            scrollRoot.scrollTop = Number(options.top ?? 0);
            mountRoleWindow([2, 5]);
            setSyntheticRoundGeometry([2, 5], 2);
            const anchor = document.getElementById('user-2');
            if (anchor) anchor.scrollIntoView = vi.fn();
            invalidateChatGPTDomRoundSnapshot(adapter);
            surface.refreshSurface();
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 2 }, {
            surface,
            timeoutMs: 300,
            alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(360);
        const result = await resultPromise;

        expect(result).toEqual({ ok: true });
        expect(scrollTo).toHaveBeenCalled();
        expect(Number(scrollTo.mock.calls[0]?.[0].top)).toBeLessThan(2000);
    });

    it('seeks toward older unmounted turns in ChatGPT’s reverse scroll container', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([5]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(8));
        const surface = getSurface(adapter);
        const root = attachTestScrollRoot(adapter);
        root.style.flexDirection = 'column-reverse';
        setSyntheticRoundGeometry([5], 5);
        const scrollTo = vi.spyOn(root, 'scrollTo').mockImplementation((options: ScrollToOptions) => {
            root.scrollTop = Number(options.top ?? 0);
            mountRoleWindow([2, 5]);
            setSyntheticRoundGeometry([2, 5], 2);
            const anchor = document.getElementById('user-2');
            if (anchor) anchor.scrollIntoView = vi.fn();
            invalidateChatGPTDomRoundSnapshot(adapter);
            surface.refreshSurface();
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 2 }, {
            surface, timeoutMs: 300, alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(360);

        expect(await resultPromise).toEqual({ ok: true });
        expect(Number(scrollTo.mock.calls[0]?.[0].top)).toBeLessThan(0);
    });

    it('coarsely seeks a distant unmounted directory target before incremental correction', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([76]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(76));
        const surface = getSurface(adapter);
        const root = attachTestScrollRoot(adapter);
        root.style.flexDirection = 'column-reverse';
        Object.defineProperty(root, 'scrollHeight', { configurable: true, value: 60_500 });
        setSyntheticRoundGeometry([76], 76);
        const scrollTo = vi.spyOn(root, 'scrollTo').mockImplementation((options: ScrollToOptions) => {
            root.scrollTop = Number(options.top ?? 0);
            mountRoleWindow([1]);
            setSyntheticRoundGeometry([1], 1);
            document.getElementById('user-1')!.scrollIntoView = vi.fn();
            invalidateChatGPTDomRoundSnapshot(adapter);
            surface.refreshSurface();
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
            source: 'directory', surface, timeoutMs: 300, alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(360);

        expect(await resultPromise).toEqual({ ok: true });
        expect(Number(scrollTo.mock.calls[0]?.[0].top)).toBe(-60_000);
    });

    it.each(['directory', 'stepper'] as const)(
        'waits briefly for older history at the current top boundary (%s)', async (source) => {
            const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
            const adapter = new ChatGPTNavigationTestAdapter();
            mountRoleWindow([3]);
            setCanonicalSnapshot(adapter, buildCanonicalSnapshot(3));
            const surface = getSurface(adapter);
            const root = attachTestScrollRoot(adapter);
            setSyntheticRoundGeometry([3], 3);
            window.setTimeout(() => {
                mountRoleWindow([1, 3]);
                const anchor = document.getElementById('user-1');
                if (anchor) anchor.scrollIntoView = vi.fn();
                invalidateChatGPTDomRoundSnapshot(adapter);
                surface.refreshSurface();
            }, 300);

            const promise = navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
                surface, source, timeoutMs: 1500, alignmentTimeoutMs: 0,
            });
            await vi.advanceTimersByTimeAsync(400);

            expect(await promise).toEqual({ ok: true });
            expect(root.scrollTo).not.toHaveBeenCalled();
            expect(document.getElementById('user-1')?.scrollIntoView).toHaveBeenCalledOnce();
        },
    );

    it('keeps the old immediate top-boundary failure for non-page-control navigation', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([3]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(3));
        attachTestScrollRoot(adapter);
        setSyntheticRoundGeometry([3], 3);

        const result = await navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
            surface: getSurface(adapter), source: 'bookmark', alignmentTimeoutMs: 0,
        });
        expect(result).toEqual({ ok: false, message: 'Conversation navigation seek timeout' });
    });

    it('stops a page-control boundary wait when no older history appears', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([3]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(3));
        const root = attachTestScrollRoot(adapter);
        setSyntheticRoundGeometry([3], 3);

        const promise = navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
            surface: getSurface(adapter), source: 'directory', timeoutMs: 3000, alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(1300);
        expect(await promise).toEqual({ ok: false, message: 'Conversation navigation seek timeout' });
        expect(root.scrollTo).not.toHaveBeenCalled();
    });

    it('does not consume the seek budget on hydration notifications while virtual height and scroll anchoring change', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([8, 9, 10, 11, 12]);
        setSyntheticRoundGeometry([8, 9, 10, 11, 12], 12);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(12));
        const surface = getSurface(adapter);
        const root = attachTestScrollRoot(adapter);
        root.append(document.querySelector('main')!);
        document.body.append(root);
        let height = 68_121;
        Object.defineProperty(root, 'scrollHeight', { configurable: true, get: () => height });
        root.scrollTop = 67_300;
        let remeasured = false;
        const scrollTo = vi.spyOn(root, 'scrollTo').mockImplementation((options: ScrollToOptions) => {
            root.scrollTop = Number(options.top ?? 0);
            queueMicrotask(() => {
                height = 180_127;
                root.scrollTop = 54_930;
                if (remeasured) return;
                remeasured = true;
                mountRoleWindow([3, 4, 5, 6, 7]);
                setSyntheticRoundGeometry([3, 4, 5, 6, 7], 5);
                invalidateChatGPTDomRoundSnapshot(adapter);
                surface.refreshSurface();
            });
        });
        // Action-row hydration creates real PageIndex/Surface notifications,
        // even while the host is still measuring the newly exposed window.
        let revision = 0;
        const notifications = window.setInterval(() => {
            const message = document.querySelector('[data-message-id="assistant-5"]');
            if (!message) return;
            let action = message.querySelector('button');
            if (!action) { action = document.createElement('button'); message.append(action); }
            action.setAttribute('data-testid', ++revision % 2 ? 'copy-turn-action-button' : 'hydrating-action');
        }, 2);
        window.setTimeout(() => {
            window.clearInterval(notifications);
            mountRoleWindow([1, 3, 4, 5]);
            setSyntheticRoundGeometry([1, 3, 4, 5], 1);
            document.getElementById('user-1')!.scrollIntoView = vi.fn();
            invalidateChatGPTDomRoundSnapshot(adapter);
            surface.refreshSurface();
        }, 1_000);
        let result: unknown;
        const pending = navigateChatGPTDirectoryTarget(adapter, { position: 1, assistantMessageId: 'assistant-1' }, {
            source: 'directory', surface, timeoutMs: 15_000, seekStepPx: 3_000, alignmentTimeoutMs: 0,
        }).then(value => { result = value; return value; });

        await vi.advanceTimersByTimeAsync(900);
        expect(result).toBeUndefined();
        expect(scrollTo.mock.calls.length).toBeLessThan(20);
        expect(vi.mocked(root.getBoundingClientRect).mock.calls.length).toBeLessThan(20);
        await vi.advanceTimersByTimeAsync(200);

        expect(await pending).toEqual({ ok: true });
        expect(document.getElementById('user-1')!.scrollIntoView).toHaveBeenCalledOnce();
    });

    it('keeps a boundary wait alive while mounted identities advance toward the target', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([8]);
        setSyntheticRoundGeometry([8], 8);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(8));
        const surface = getSurface(adapter);
        const root = attachTestScrollRoot(adapter);
        let height = 68_121;
        Object.defineProperty(root, 'scrollHeight', { configurable: true, get: () => height });
        for (const [index, position] of [6, 4, 2, 1].entries()) {
            window.setTimeout(() => {
                height += 28_000;
                mountRoleWindow([position]);
                setSyntheticRoundGeometry([position], position);
                document.getElementById(`user-${position}`)!.scrollIntoView = vi.fn();
                invalidateChatGPTDomRoundSnapshot(adapter);
                surface.refreshSurface();
            }, (index + 1) * 500);
        }
        const pending = navigateChatGPTDirectoryTarget(adapter, { position: 1, assistantMessageId: 'assistant-1' }, {
            source: 'directory', surface, timeoutMs: 15_000, alignmentTimeoutMs: 0,
        });

        await vi.advanceTimersByTimeAsync(2_100);

        expect(await pending).toEqual({ ok: true });
        expect(root.scrollTo).not.toHaveBeenCalled();
        expect(document.getElementById('user-1')!.scrollIntoView).toHaveBeenCalledOnce();
    });

    it('does not treat height growth and duplicate surface activity as progress at a stalled boundary', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([8]);
        setSyntheticRoundGeometry([8], 8);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(8));
        const surface = getSurface(adapter);
        const root = attachTestScrollRoot(adapter);
        let height = 68_121;
        Object.defineProperty(root, 'scrollHeight', { configurable: true, get: () => height });
        const action = document.createElement('button');
        document.querySelector('[data-message-id="assistant-8"]')!.append(action);
        let revision = 0;
        const activity = window.setInterval(() => {
            height += 1_000;
            action.setAttribute('data-testid', ++revision % 2 ? 'copy-turn-action-button' : 'hydrating-action');
        }, 50);
        try {
            const pending = navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
                source: 'directory', surface, timeoutMs: 15_000, alignmentTimeoutMs: 0,
            });
            await vi.advanceTimersByTimeAsync(1_300);

            expect(await pending).toEqual({ ok: false, message: 'Conversation navigation seek timeout' });
            expect(root.scrollTo).not.toHaveBeenCalled();
        } finally {
            window.clearInterval(activity);
        }
    });

    it('does not restart the shared deadline when boundary hydration keeps making progress', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([32]);
        setSyntheticRoundGeometry([32], 32);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(32));
        const surface = getSurface(adapter);
        attachTestScrollRoot(adapter);
        let position = 32;
        const activity = window.setInterval(() => {
            mountRoleWindow([--position]);
            setSyntheticRoundGeometry([position], position);
            invalidateChatGPTDomRoundSnapshot(adapter);
            surface.refreshSurface();
        }, 500);
        try {
            const pending = navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
                source: 'directory', surface, timeoutMs: 15_000, alignmentTimeoutMs: 0,
            });
            await vi.advanceTimersByTimeAsync(15_010);

            expect(await pending).toEqual({ ok: false, message: 'Conversation hydration timeout' });
        } finally {
            window.clearInterval(activity);
        }
    });

    it('does not prolong a boundary wait when the cursor oscillates without a new closest identity', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([8]);
        setSyntheticRoundGeometry([8], 8);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(8));
        const surface = getSurface(adapter);
        attachTestScrollRoot(adapter);
        let closer = false;
        const activity = window.setInterval(() => {
            closer = !closer;
            const position = closer ? 6 : 8;
            mountRoleWindow([position]);
            setSyntheticRoundGeometry([position], position);
            invalidateChatGPTDomRoundSnapshot(adapter);
            surface.refreshSurface();
        }, 200);
        try {
            const pending = navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
                source: 'directory', surface, timeoutMs: 15_000, alignmentTimeoutMs: 0,
            });
            await vi.advanceTimersByTimeAsync(1_450);

            expect(await pending).toEqual({ ok: false, message: 'Conversation navigation seek timeout' });
        } finally {
            window.clearInterval(activity);
        }
    });

    it('accepts the exact target immediately when it mounts before the seek settling window ends', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([8]);
        setSyntheticRoundGeometry([8], 8);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(8));
        const surface = getSurface(adapter);
        const root = attachTestScrollRoot(adapter);
        root.scrollTop = 3_000;
        const startedAt = Date.now();
        let settledAt: number | undefined;
        const pending = navigateChatGPTDirectoryTarget(adapter, { position: 1, assistantMessageId: 'assistant-1' }, {
            source: 'directory', surface, timeoutMs: 15_000, alignmentTimeoutMs: 0,
        }).then(result => { settledAt = Date.now() - startedAt; return result; });
        window.setTimeout(() => {
            mountRoleWindow([1]);
            setSyntheticRoundGeometry([1], 1);
            document.getElementById('user-1')!.scrollIntoView = vi.fn();
            invalidateChatGPTDomRoundSnapshot(adapter);
            surface.refreshSurface();
        }, 20);

        await vi.advanceTimersByTimeAsync(25);

        expect(await pending).toEqual({ ok: true });
        expect(settledAt).toBe(20);
        expect(root.scrollTo).toHaveBeenCalledOnce();
    });

    it('honors user cancellation immediately during the seek settling window', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([8]);
        setSyntheticRoundGeometry([8], 8);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(8));
        const root = attachTestScrollRoot(adapter);
        root.scrollTop = 3_000;
        const pending = navigateChatGPTDirectoryTarget(adapter, { position: 1 }, {
            source: 'directory', surface: getSurface(adapter), timeoutMs: 15_000, alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(20);

        document.dispatchEvent(new WheelEvent('wheel', { bubbles: true }));

        expect(await pending).toEqual({ ok: false, message: 'Navigation cancelled' });
        await vi.advanceTimersByTimeAsync(100);
        expect(root.scrollTo).toHaveBeenCalledOnce();
    });

    it('reverses and reduces the seek step after the cursor crosses the target', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([1]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(8));
        const surface = getSurface(adapter);
        const scrollRoot = attachTestScrollRoot(adapter);
        setSyntheticRoundGeometry([1], 1);
        const scrollTo = vi.spyOn(scrollRoot, 'scrollTo').mockImplementation((options: ScrollToOptions) => {
            scrollRoot.scrollTop = Number(options.top ?? 0);
            const callCount = scrollTo.mock.calls.length;
            if (callCount === 1) {
                mountRoleWindow([1, 7]);
                setSyntheticRoundGeometry([1, 7], 7);
            } else {
                mountRoleWindow([1, 5, 7]);
                setSyntheticRoundGeometry([1, 5, 7], 5);
                const anchor = document.getElementById('user-5');
                if (anchor) anchor.scrollIntoView = vi.fn();
            }
            invalidateChatGPTDomRoundSnapshot(adapter);
            surface.refreshSurface();
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 5 }, {
            surface,
            timeoutMs: 600,
            alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(660);
        const result = await resultPromise;

        expect(result).toEqual({ ok: true });
        expect(scrollTo).toHaveBeenCalledTimes(2);
        const firstTop = Number(scrollTo.mock.calls[0]?.[0].top);
        const secondTop = Number(scrollTo.mock.calls[1]?.[0].top);
        expect(secondTop).toBeLessThan(firstTop);
        expect(firstTop - secondTop).toBeLessThanOrEqual(firstTop / 2 + 1);
    });

    it('stops a no-progress seeker within its bounded budget', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([1]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(8));
        const surface = getSurface(adapter);
        const scrollRoot = attachTestScrollRoot(adapter);
        setSyntheticRoundGeometry([1], 1);
        const scrollTo = vi.spyOn(scrollRoot, 'scrollTo');

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 5 }, {
            surface,
            timeoutMs: 220,
            alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(260);
        const result = await resultPromise;

        expect(result).toEqual({ ok: false, message: expect.stringMatching(/timeout|boundary|budget/i) });
        expect(scrollTo.mock.calls.length).toBeLessThanOrEqual(8);
    });

    it('keeps seeking beyond the legacy 20-step cap when the page advances only partially per scroll', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        mountRoleWindow([1]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(8));
        const surface = getSurface(adapter);
        const scrollRoot = attachTestScrollRoot(adapter);
        setSyntheticRoundGeometry([1], 1);
        const requiredSteps = 21;
        const scrollTo = vi.spyOn(scrollRoot, 'scrollTo').mockImplementation(() => {
            const callCount = scrollTo.mock.calls.length;
            scrollRoot.scrollTop = Math.min(
                scrollRoot.scrollHeight - scrollRoot.clientHeight,
                scrollRoot.scrollTop + 100,
            );
            if (callCount === requiredSteps) {
                mountRoleWindow([1, 5]);
                setSyntheticRoundGeometry([1, 5], 5);
                const anchor = document.getElementById('user-5');
                if (anchor) anchor.scrollIntoView = vi.fn();
                invalidateChatGPTDomRoundSnapshot(adapter);
                surface.refreshSurface();
            }
        });

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 5 }, {
            surface,
            timeoutMs: 4_000,
            alignmentTimeoutMs: 0,
        });
        await vi.advanceTimersByTimeAsync(2_200);
        const result = await resultPromise;

        expect(result).toEqual({ ok: true });
        expect(scrollTo).toHaveBeenCalledTimes(requiredSteps);
    });

    it('keeps 200-round host-slot discovery single-pass and avoids pixel scrolling', { timeout: 15_000 }, async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const slots = mountVirtualizedTurnSlots(200, [1, 199, 200]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(200));
        const scrollRoot = attachTestScrollRoot(adapter);
        const targetSlot = slots.userSlots.get(100);
        if (!targetSlot) throw new Error('target slot is missing');
        targetSlot.scrollIntoView = vi.fn(() => {
            const anchor = slots.hydrateRound(100);
            anchor.scrollIntoView = vi.fn();
        });
        const querySelectorAll = vi.spyOn(Element.prototype, 'querySelectorAll');

        try {
            const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 100 }, {
                surface: getSurface(adapter),
                timeoutMs: 300,
                alignmentTimeoutMs: 0,
            });
            await vi.advanceTimersByTimeAsync(100);
            const result = await resultPromise;
            const slotDiscoveryQueries = querySelectorAll.mock.calls.filter(
                ([selector]) => selector === '[data-turn-id-container]',
            );

            expect(result).toEqual({ ok: true });
            expect(slotDiscoveryQueries).toHaveLength(1);
            expect(targetSlot.scrollIntoView).toHaveBeenCalledTimes(1);
            expect(scrollRoot.scrollTo).not.toHaveBeenCalled();
        } finally {
            querySelectorAll.mockRestore();
        }
    });

    it('cancels materialization when the user takes over scrolling', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const slots = mountVirtualizedTurnSlots(60, [1, 59, 60]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(60));
        const targetSlot = slots.userSlots.get(50);
        if (!targetSlot) throw new Error('target slot is missing');
        targetSlot.scrollIntoView = vi.fn();

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 50 }, {
            surface: getSurface(adapter),
            timeoutMs: 300,
        });
        await Promise.resolve();
        document.dispatchEvent(new WheelEvent('wheel', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(40);

        await expect(resultPromise).resolves.toEqual({ ok: false, message: 'Navigation cancelled' });
    });

    it('cancels materialization when the Surface projection changes without relying on URL text', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        window.history.replaceState({}, '', '/c/12345678-1234-1234-1234-123456789abc');
        const adapter = new ChatGPTNavigationTestAdapter();
        const slots = mountVirtualizedTurnSlots(60, [1, 59, 60]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(60));
        const targetSlot = slots.userSlots.get(50);
        if (!targetSlot) throw new Error('target slot is missing');
        targetSlot.scrollIntoView = vi.fn();

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 50 }, {
            surface: getSurface(adapter),
            timeoutMs: 300,
        });
        await Promise.resolve();
        window.setTimeout(() => publishDifferentProjection(adapter), 10);
        await vi.advanceTimersByTimeAsync(60);

        await expect(resultPromise).resolves.toEqual({ ok: false, message: 'Conversation changed', reason: 'stale-target' });
    });

    it('fails closed when bounded materialization never exposes the exact identity', async () => {
        const { navigateChatGPTDirectoryTarget } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new ChatGPTNavigationTestAdapter();
        const slots = mountVirtualizedTurnSlots(60, [1, 59, 60]);
        setCanonicalSnapshot(adapter, buildCanonicalSnapshot(60));
        const targetSlot = slots.userSlots.get(50);
        if (!targetSlot) throw new Error('target slot is missing');
        targetSlot.scrollIntoView = vi.fn();

        const resultPromise = navigateChatGPTDirectoryTarget(adapter, { position: 50 }, {
            surface: getSurface(adapter),
            timeoutMs: 100,
        });
        await vi.advanceTimersByTimeAsync(120);

        await expect(resultPromise).resolves.toEqual({ ok: false, message: 'Conversation hydration timeout' });
        expect(targetSlot.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(navigationMocks.scrollToBookmarkTargetWithRetry).not.toHaveBeenCalled();
    });

    it('builds round positions with jump anchors and full group ranges from adapter-owned refs', async () => {
        const { collectChatGPTRoundPositions } = await import('@/ui/content/chatgptDirectory/navigation');
        const adapter = new GroupAwareChatGPTNavigationTestAdapter();
        document.body.innerHTML = `
          <main>
            <div data-group-root>
              <section id="user-1" data-turn="user">Prompt one</section>
              <section id="assistant-1a" data-turn="assistant">
                <div data-message-author-role="assistant" data-message-id="a1a"></div>
              </section>
              <section id="assistant-1b" data-turn="assistant">
                <div data-message-author-role="assistant" data-message-id="a1b"></div>
              </section>
            </div>
            <div data-group-root>
              <section id="user-2" data-turn="user">Prompt two</section>
              <section id="assistant-2" data-turn="assistant">
                <div data-message-author-role="assistant" data-message-id="a2"></div>
              </section>
            </div>
          </main>
        `;
        publishCanonicalRounds(adapter, ['a1a', 'a2']);

        const positions = collectChatGPTRoundPositions(getSurface(adapter));

        expect(positions).toHaveLength(2);
        expect(positions[0]?.position).toBe(1);
        expect(positions[0]?.jumpAnchor.id).toBe('user-1');
        expect(positions[0]?.userAnchor?.id).toBe('user-1');
        expect(positions[0]?.assistantRoot?.id).toBe('assistant-1a');
        expect(positions[0]?.groupEls.map((node) => node.id)).toEqual(['user-1', 'assistant-1a', 'assistant-1b']);
    });

    it('resolves active position in canonical coordinates for a virtualized window', async () => {
        const { resolveChatGPTActivePosition } = await import('@/ui/content/chatgptDirectory/navigation');
        const first = document.createElement('div');
        const second = document.createElement('div');
        document.body.append(first, second);
        first.getBoundingClientRect = vi.fn(() => ({ top: -100, bottom: 100 } as DOMRect));
        second.getBoundingClientRect = vi.fn(() => ({ top: 120, bottom: 400 } as DOMRect));
        const rounds = [
            { position: 20, jumpAnchor: first, groupEls: [first] },
            { position: 21, jumpAnchor: second, groupEls: [second] },
        ] as any;

        expect(resolveChatGPTActivePosition(rounds, 180)).toBe(21);
    });

    it('ignores zero-size contents markers instead of extending future messages into the viewport', async () => {
        const { resolveChatGPTActivePosition } = await import('@/ui/content/chatgptDirectory/navigation');
        const marker = document.createElement('div');
        const future = document.createElement('div');
        const current = document.createElement('div');
        document.body.append(marker, future, current);
        marker.style.display = 'contents';
        marker.getBoundingClientRect = vi.fn(() => ({ top: 0, bottom: 0 } as DOMRect));
        future.getBoundingClientRect = vi.fn(() => ({ top: 500, bottom: 900 } as DOMRect));
        current.getBoundingClientRect = vi.fn(() => ({ top: 100, bottom: 300 } as DOMRect));
        expect(resolveChatGPTActivePosition([
            { position: 1, jumpAnchor: current, groupEls: [current] },
            { position: 2, jumpAnchor: future, groupEls: [marker, future] },
        ] as any, 350)).toBe(1);
    });
});
