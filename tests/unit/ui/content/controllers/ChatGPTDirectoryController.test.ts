import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SiteAdapter, type ConversationGroupRef, type ThemeDetector } from '@/drivers/content/adapters/base';
import { ChatGPTAdapter } from '@/drivers/content/adapters/sites/chatgpt';
import { ChatGPTDirectoryController } from '@/ui/content/controllers/ChatGPTDirectoryController';
import { ChatGPTDirectoryRail } from '@/ui/content/chatgptDirectory/ChatGPTDirectoryRail';
import { navigateChatGPTDirectoryTarget } from '@/ui/content/chatgptDirectory/navigation';
import { ConversationNavigationCoordinator } from '@/services/content/ConversationNavigationCoordinator';
import { AIMD_VIEWPORT_RESIZE_IDLE_EVENT } from '@/ui/content/controllers/ViewportResizeSuspendController';
import { setLocale } from '@/ui/content/components/i18n';
import { ChatGPTConversationSurface } from '@/drivers/content/chatgpt/ChatGPTConversationSurface';
import type { ConversationSurfacePortV1 } from '@/contracts/conversationSurface';
import { richSvgBlock } from '../../../../helpers/richContentFixtures';
import * as richContentProjection from '@/services/content/richContentProjection';
import {
    createConversationContentSource,
    readyConversationState,
} from '../../../../helpers/chatgptContentFixtures';

const navigationMocks = vi.hoisted(() => ({
    scrollToBookmarkTargetWithRetry: vi.fn(),
    highlightNavigationTarget: vi.fn(),
    showToast: vi.fn(),
}));

vi.mock('@/utils/toast', () => ({ showToast: navigationMocks.showToast }));

vi.mock('@/drivers/content/bookmarks/navigation', () => ({
    scrollToBookmarkTargetWithRetry: navigationMocks.scrollToBookmarkTargetWithRetry,
}));

vi.mock('@/drivers/content/conversation/highlight', () => ({
    highlightNavigationTarget: navigationMocks.highlightNavigationTarget,
}));

function getRailCss(root: ShadowRoot | null | undefined): string {
    return root
        ?.querySelector<HTMLStyleElement>('style[data-aimd-style-id="aimd-chatgpt-directory-rail-base"]')
        ?.textContent ?? '';
}

const detector: ThemeDetector = {
    detect: () => 'light',
    getObserveTargets: () => [],
    hasExplicitTheme: () => true,
};

const DEFAULT_CONVERSATION_ID = '11111111-1111-1111-1111-111111111111';
const directoryControllers = new Set<ChatGPTDirectoryController>();
const directorySurfaces = new Set<ChatGPTConversationSurface>();
const contentSourcesByAdapter = new WeakMap<SiteAdapter, ReturnType<typeof createConversationContentSource>>();

class ChatGPTTestAdapter extends SiteAdapter {
    matches(): boolean { return true; }
    getPlatformId(): string { return 'chatgpt'; }
    getThemeDetector(): ThemeDetector { return detector; }
    extractUserPrompt(): string | null { return null; }
    getMessageSelector(): string { return '[data-message-author-role=\"assistant\"]'; }
    getMessageContentSelector(): string { return '.markdown'; }
    getActionBarSelector(): string { return '.toolbar'; }
    getToolbarAnchorElement(): HTMLElement | null { return null; }
    injectToolbar(): boolean { return false; }
    isStreamingMessage(): boolean { return false; }
    getMessageId(messageElement: HTMLElement): string | null { return messageElement.getAttribute('data-message-id'); }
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
            const turnRoot = roleNode.closest('[data-testid^="conversation-turn-"], [data-turn]') ?? roleNode;
            const rootEl = turnRoot instanceof HTMLElement ? turnRoot : roleNode;
            if (role === 'user') {
                pendingRoleUser = rootEl;
                continue;
            }
            if (role !== 'assistant') continue;
            if (!pendingRoleUser) {
                const previousRef = refs[refs.length - 1];
                if (previousRef && !previousRef.groupEls.includes(rootEl)) previousRef.groupEls.push(rootEl);
                continue;
            }
            refs.push({
                id: roleNode.getAttribute('data-message-id') ?? `group-${refs.length + 1}`,
                assistantRootEl: rootEl,
                assistantMessageEl: roleNode,
                userRootEl: pendingRoleUser,
                userPromptText: pendingRoleUser.textContent?.trim() ?? null,
                barAnchorEl: pendingRoleUser,
                groupEls: [pendingRoleUser, rootEl],
                assistantIndex: refs.length,
                isStreaming: false,
            });
            pendingRoleUser = null;
        }
        return refs;
    }
}

function buildSnapshot() {
    return {
        conversationId: DEFAULT_CONVERSATION_ID,
        revision: 1,
        proof: 'observed-graph' as const,
        branchKey: 'branch-1',
        capturedAt: Date.now(),
        rounds: [
            {
                id: 'round-1',
                position: 1,
                userPrompt: 'First question',
                assistantContent: 'First answer',
                preview: 'First question',
                messageId: 'a1',
                userMessageId: 'u1',
                assistantMessageId: 'a1',
            },
            {
                id: 'round-2',
                position: 2,
                userPrompt: 'Second question',
                assistantContent: 'Second answer',
                preview: 'Second question',
                messageId: 'a2',
                userMessageId: 'u2',
                assistantMessageId: 'a2',
            },
        ],
    };
}

function buildState(snapshot: any) {
    return {
        status: snapshot ? 'ready' as const : 'collecting' as const,
        routeEpoch: 1,
        revision: snapshot?.revision ?? 0,
        conversationId: snapshot?.conversationId ?? DEFAULT_CONVERSATION_ID,
        snapshot,
    };
}

function setCanonicalSnapshot(adapter: SiteAdapter, snapshot: ReturnType<typeof buildSnapshot> | null): void {
    const next = snapshot
        ? readyConversationState(snapshot)
        : {
            kind: 'unavailable' as const,
            document: null,
            snapshot: null,
            reason: 'source-unavailable' as const,
            retryable: true,
        };
    const existing = contentSourcesByAdapter.get(adapter);
    if (existing) {
        existing.publish(next);
        return;
    }
    contentSourcesByAdapter.set(adapter, createConversationContentSource(next));
}

function createSourceFromEngine(engine: {
    getState?: () => any;
    subscribe: (listener: (state: any) => void) => () => void;
}) {
    const initialState = engine.getState?.() ?? buildState(null);
    const source = createConversationContentSource(
        initialState.snapshot
            ? readyConversationState(initialState.snapshot)
            : {
                kind: 'unavailable',
                document: null,
                snapshot: null,
                reason: 'source-unavailable' as const,
                retryable: true,
            },
    );
    return {
        ...source,
        subscribe: (listener: (state: any) => void) => {
            const unsubscribeSource = source.subscribe(listener);
            const unsubscribeEngine = engine.subscribe((next) => {
                source.publish(next.snapshot ? readyConversationState(next.snapshot) : {
                    kind: 'unavailable',
                    document: null,
                    snapshot: null,
                    reason: 'source-unavailable' as const,
                    retryable: true,
                });
            });
            return () => {
                unsubscribeEngine();
                unsubscribeSource();
            };
        },
    };
}

function createDirectoryController(
    adapter: SiteAdapter,
    engine: {
        getState?: () => ReturnType<typeof buildState>;
        subscribe: (listener: (state: ReturnType<typeof buildState>) => void) => () => void;
    },
    bookmarksState: ConstructorParameters<typeof ChatGPTDirectoryController>[1] = null,
    contentOptions: {
        surface?: ConversationSurfacePortV1;
        navigation?: ConstructorParameters<typeof ChatGPTDirectoryController>[2]['navigation'];
        materialization?: ConversationSurfacePortV1['materialization'];
    } = {},
): ChatGPTDirectoryController {
    const source = createSourceFromEngine(engine);
    contentSourcesByAdapter.set(adapter, source);
    const ownedSurface = contentOptions.surface
        ? null
        : new ChatGPTConversationSurface({ adapter, content: source });
    if (ownedSurface) directorySurfaces.add(ownedSurface);
    const baseSurface = contentOptions.surface ?? ownedSurface!;
    const surface: ConversationSurfacePortV1 = contentOptions.materialization
        ? {
            readFrame: () => baseSurface.readFrame(),
            subscribeFrame: (listener) => baseSurface.subscribeFrame(listener),
            refreshSurface: () => baseSurface.refreshSurface(),
            materialization: contentOptions.materialization,
        }
        : baseSurface;
    const controller = new ChatGPTDirectoryController(adapter, bookmarksState, {
        surface,
        navigation: contentOptions.navigation === undefined
            ? new ConversationNavigationCoordinator({
                source,
                execute: (target, options, origin) => navigateChatGPTDirectoryTarget(adapter, target, {
                    ...options,
                    source: origin,
                    surface,
                }),
            })
            : contentOptions.navigation,
    });
    directoryControllers.add(controller);
    return controller;
}

function buildMaterializedRoundDom() {
    document.body.innerHTML = `
      <div data-turn-id-container id="user-1"><div data-turn="user" data-message-author-role="user" data-message-id="u1"></div></div>
      <div data-turn-id-container id="assistant-1"><div data-turn="assistant" data-message-author-role="assistant" data-message-id="a1"></div></div>
      <div data-turn-id-container id="user-2"><div data-turn="user" data-message-author-role="user" data-message-id="u2"></div></div>
      <div data-turn-id-container id="assistant-2"><div data-turn="assistant" data-message-author-role="assistant" data-message-id="a2"></div></div>
    `;
}

function buildMaterializedRoundDomWithCount(count: number) {
    document.body.innerHTML = Array.from({ length: count }, (_, index) => {
        const position = index + 1;
        return `
          <div data-turn-id-container id="user-${position}"><div data-turn="user" data-message-author-role="user" data-message-id="u${position}"></div></div>
          <div data-turn-id-container id="assistant-${position}"><div data-turn="assistant" data-message-author-role="assistant" data-message-id="a${position}"></div></div>
        `;
    }).join('');
}

function setRect(element: HTMLElement, top: number, bottom: number): void {
    element.getBoundingClientRect = vi.fn(() => ({
        x: 0,
        y: top,
        top,
        bottom,
        left: 0,
        right: 100,
        width: 100,
        height: bottom - top,
        toJSON: () => ({}),
    }));
}

function setRoundRects(rects: Record<string, [number, number]>): void {
    for (const [id, [top, bottom]] of Object.entries(rects)) {
        const element = document.getElementById(id) as HTMLElement | null;
        if (element) setRect(element, top, bottom);
    }
}

describe('ChatGPTDirectoryController', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        window.history.replaceState({}, '', `/c/${DEFAULT_CONVERSATION_ID}`);
        navigationMocks.scrollToBookmarkTargetWithRetry.mockReset();
        navigationMocks.highlightNavigationTarget.mockReset();
        buildMaterializedRoundDom();
    });

    afterEach(() => {
        directoryControllers.forEach((controller) => controller.dispose());
        directoryControllers.clear();
        directorySurfaces.forEach((surface) => surface.dispose());
        directorySurfaces.clear();
        vi.runOnlyPendingTimers();
        vi.useRealTimers();
        document.body.innerHTML = '';
        window.history.replaceState({}, '', '/');
    });

    it('routes materialized round clicks through the local anchor for immediate same-page navigation', async () => {
        navigationMocks.scrollToBookmarkTargetWithRetry.mockResolvedValue({ ok: true });

        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);
        const anchor = document.getElementById('user-1') as HTMLElement;
        setRect(anchor, 0, 40);
        setRect(document.querySelector<HTMLElement>('[data-message-id="a1"]')!, 40, 180);
        anchor.scrollIntoView = vi.fn();

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, buildSnapshot());
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const items = Array.from(railRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
        items[0]?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        items[0]?.click();
        await Promise.resolve();
        await vi.advanceTimersByTimeAsync(1000);

        expect(anchor.scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
        expect(navigationMocks.highlightNavigationTarget).toHaveBeenCalledWith(anchor);
        expect(navigationMocks.scrollToBookmarkTargetWithRetry).not.toHaveBeenCalled();
    });

    it.each(['aligned', 'drifted'] as const)('verifies the %s exact target after a delayed final alignment check', async (landing) => {
        const adapter = new ChatGPTTestAdapter();
        const root = document.createElement('main');
        root.append(...Array.from(document.body.children));
        document.body.append(root);
        setRect(root, 0, 600);
        adapter.getConversationScrollRoot = () => root;
        const anchor = document.getElementById('user-1')!;
        const reply = document.getElementById('assistant-1')!;
        const userContent = anchor.firstElementChild!;
        const assistantContent = reply.querySelector<HTMLElement>('[data-message-author-role="assistant"]')!;
        userContent.remove();
        assistantContent.remove();
        anchor.setAttribute('data-turn-key', 'u1');

        const scroll = vi.fn()
            .mockImplementationOnce(() => {
                anchor.append(userContent);
                reply.append(assistantContent);
            })
            .mockImplementationOnce(() => {
                setRect(anchor, 0, 40);
                setRect(assistantContent, 40, 180);
                window.setTimeout(() => {
                    setRect(anchor, -28_854, -28_814);
                    setRect(assistantContent, -28_814, -28_674);
                }, 20);
            })
            .mockImplementationOnce(() => {
                setRect(anchor, 0, 40);
                setRect(assistantContent, 40, 180);
            });
        anchor.scrollIntoView = scroll;
        navigationMocks.showToast.mockClear();
        const controller = createDirectoryController(adapter, {
            getState: () => buildState(buildSnapshot()),
            subscribe: () => () => undefined,
        });
        controller.init('light');
        const button = document.getElementById('aimd-chatgpt-directory-rail')!.shadowRoot!
            .querySelector<HTMLButtonElement>('.rail__item[data-position="1"]')!;

        button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        button.click();
        await vi.advanceTimersByTimeAsync(80);

        expect(scroll).toHaveBeenCalledTimes(3);
        expect(anchor.getBoundingClientRect().top).toBe(0);
        expect(navigationMocks.highlightNavigationTarget).not.toHaveBeenCalled();
        if (landing === 'drifted') {
            setRect(anchor, -240, -200);
            setRect(assistantContent, -200, -60);
        }
        // Host work delays the next alignment callback past the local wait.
        vi.setSystemTime(Date.now() + 900);
        await vi.advanceTimersByTimeAsync(120);

        expect(scroll).toHaveBeenCalledTimes(3);
        if (landing === 'aligned') {
            expect(navigationMocks.showToast).not.toHaveBeenCalled();
            expect(navigationMocks.highlightNavigationTarget).toHaveBeenCalledWith(anchor);
        } else {
            expect(navigationMocks.showToast).toHaveBeenCalledOnce();
            expect(navigationMocks.highlightNavigationTarget).not.toHaveBeenCalled();
        }
    });

    it('uses the current assistant identity when a visible rail button has an old turn ID', async () => {
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const navigation = { navigate: vi.fn(async () => ({ ok: true as const })), cancelActive: vi.fn() };
        const controller = createDirectoryController(adapter, engine, null, { navigation });
        (controller as any).ensureRail();
        const initial = buildSnapshot();
        setCanonicalSnapshot(adapter, initial);
        controller.render();
        const button = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot
            ?.querySelector<HTMLButtonElement>('.rail__item[data-position="2"]');

        setCanonicalSnapshot(adapter, {
            ...initial,
            revision: 2,
            rounds: initial.rounds.map((round) => round.position === 2 ? { ...round, id: 'mounted-turn-2' } : round),
        });
        button?.click();
        await Promise.resolve();

        expect(navigation.navigate).toHaveBeenCalledOnce();
        expect(navigation.navigate).toHaveBeenCalledWith(expect.objectContaining({
            roundId: 'mounted-turn-2',
            assistantMessageId: 'a2',
        }), expect.anything());
        controller.dispose();
    });

    it.each(['failed', 'rejected'] as const)('reports an unsuccessful real directory click (%s)', async (kind) => {
        navigationMocks.showToast.mockClear();
        const adapter = new ChatGPTTestAdapter();
        const navigation = { navigate: vi.fn(() => kind === 'rejected'
            ? Promise.reject(new Error('navigation unavailable'))
            : Promise.resolve({ ok: false as const, reason: 'hydration-timeout' as const })), cancelActive: vi.fn() };
        const controller = createDirectoryController(adapter, { subscribe: vi.fn(() => () => undefined) }, null, { navigation });
        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, buildSnapshot());
        controller.render();
        document.getElementById('aimd-chatgpt-directory-rail')!.shadowRoot!
            .querySelector<HTMLButtonElement>('.rail__item')!.click();
        await vi.advanceTimersByTimeAsync(0);
        expect(navigationMocks.showToast).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error' }));
    });

    it('routes an unmounted round click through its persistent host slot when turn wrappers repeat the slot marker', async () => {
        document.body.innerHTML = `
          <main>
            <div id="conversation-slots">
              <div data-turn-id-container="client-created-root" data-slot-sentinel></div>
              <div data-turn-id-container="u1">
                <section id="user-1" data-turn="user" data-turn-id="round-1" data-turn-id-container="u1">
                  <div data-message-author-role="user" data-message-id="u1"></div>
                </section>
              </div>
              <div data-turn-id-container="a1">
                <section id="assistant-1" data-turn="assistant" data-turn-id="assistant-round-1" data-turn-id-container="a1">
                  <div data-message-author-role="assistant" data-message-id="a1"></div>
                </section>
              </div>
              <div data-turn-id-container="u2" id="user-slot-2"></div>
              <div data-turn-id-container="a2" id="assistant-slot-2"></div>
            </div>
          </main>
        `;
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);
        const targetSlot = document.getElementById('user-slot-2') as HTMLElement;
        const assistantSlot = document.getElementById('assistant-slot-2') as HTMLElement;
        const targetAnchorScroll = vi.fn();
        targetSlot.scrollIntoView = vi.fn(() => {
            targetSlot.innerHTML = `
              <section id="user-2" data-turn="user" data-turn-id="round-2" data-turn-id-container="u2">
                <div data-message-author-role="user" data-message-id="u2"></div>
              </section>
            `;
            assistantSlot.innerHTML = `
              <section id="assistant-2" data-turn="assistant" data-turn-id="assistant-round-2" data-turn-id-container="a2">
                <div data-message-author-role="assistant" data-message-id="a2"></div>
              </section>
            `;
            setRect(document.getElementById('user-2')!, 0, 40);
            setRect(assistantSlot.querySelector<HTMLElement>('[data-message-id="a2"]')!, 40, 180);
            (document.getElementById('user-2') as HTMLElement).scrollIntoView = targetAnchorScroll;
        });

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, buildSnapshot());
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const items = Array.from(railRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
        items[1]?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        items[1]?.click();
        await Promise.resolve();
        await vi.advanceTimersByTimeAsync(1200);

        expect(targetSlot.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(targetAnchorScroll).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
        expect(navigationMocks.highlightNavigationTarget).toHaveBeenCalledWith(document.getElementById('user-2'));
        expect(navigationMocks.scrollToBookmarkTargetWithRetry).not.toHaveBeenCalled();
    });

    it('cancels an earlier directory locate when the user selects another item', async () => {
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);
        const navigate = vi.spyOn((controller as any).navigation as ConversationNavigationCoordinator, 'navigate');
        const firstAnchor = document.getElementById('user-1')!;
        const secondAnchor = document.getElementById('user-2')!;
        setRect(firstAnchor, 0, 40);
        setRect(secondAnchor, 0, 40);
        setRect(document.querySelector<HTMLElement>('[data-message-id="a1"]')!, 40, 180);
        setRect(document.querySelector<HTMLElement>('[data-message-id="a2"]')!, 40, 180);
        firstAnchor.scrollIntoView = vi.fn();
        secondAnchor.scrollIntoView = vi.fn();

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, buildSnapshot());
        (controller as any).render();
        const items = Array.from(document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);

        items[0]?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        items[0]?.click();
        await vi.advanceTimersByTimeAsync(0);
        items[1]?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        items[1]?.click();
        await vi.advanceTimersByTimeAsync(1000);

        expect(navigate).toHaveBeenCalledTimes(2);
        expect(navigate.mock.calls[0]![1]?.signal?.aborted).toBe(true);
        expect(firstAnchor.scrollIntoView).toHaveBeenCalledOnce();
        expect(secondAnchor.scrollIntoView).toHaveBeenCalledOnce();
        expect(navigationMocks.highlightNavigationTarget).toHaveBeenCalledExactlyOnceWith(secondAnchor);
        expect(navigationMocks.showToast).not.toHaveBeenCalled();
        controller.dispose();
    });

    it('does not locate, scroll or refresh after a rail click without the shared navigation port', async () => {
        const adapter = new ChatGPTTestAdapter();
        const controller = createDirectoryController(adapter, { subscribe: vi.fn(() => () => undefined) }, null, { navigation: null });
        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, buildSnapshot());
        controller.render();
        const surface = (controller as any).surface as ConversationSurfacePortV1;
        const locate = vi.spyOn(surface.materialization, 'locate');
        const refresh = vi.spyOn(surface, 'refreshSurface');
        const anchor = document.getElementById('user-1')!;
        anchor.scrollIntoView = vi.fn();
        const originalUrl = window.location.href;
        const button = document.getElementById('aimd-chatgpt-directory-rail')!.shadowRoot!
            .querySelector<HTMLButtonElement>('.rail__item')!;
        button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        button.click();
        await vi.advanceTimersByTimeAsync(1000);

        expect(locate).not.toHaveBeenCalled();
        expect(refresh).not.toHaveBeenCalled();
        expect(anchor.scrollIntoView).not.toHaveBeenCalled();
        expect(navigationMocks.scrollToBookmarkTargetWithRetry).not.toHaveBeenCalled();
        expect(navigationMocks.highlightNavigationTarget).not.toHaveBeenCalled();
        expect(window.location.href).toBe(originalUrl);
        expect(navigationMocks.showToast).toHaveBeenCalledWith(expect.objectContaining({
            tone: 'error',
            action: expect.objectContaining({ href: `https://chatgpt.com/c/${DEFAULT_CONVERSATION_ID}?messageId=a1` }),
        }));
    });

    it('fails closed instead of treating a DOM window as a complete conversation', () => {
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, null);
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const items = Array.from(railRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
        expect(items).toHaveLength(0);
    });

    it('keeps canonical prompt labels when the UI locale changes', async () => {
        vi.stubGlobal('fetch', vi.fn(async (url: string) => {
            const locale = String(url).includes('/zh_CN/') ? 'zh_CN' : 'en';
            const messages = JSON.parse(readFileSync(resolve(process.cwd(), `public/_locales/${locale}/messages.json`), 'utf8'));
            return { ok: true, json: async () => messages } as Response;
        }));
        await setLocale('en');
        const adapter = new ChatGPTTestAdapter();
        const engine = {
            getState: vi.fn(() => buildState(buildSnapshot())),
            subscribe: vi.fn(() => () => undefined),
        } as any;
        const controller = createDirectoryController(adapter, engine);
        controller.init('light');
        await Promise.resolve();

        await setLocale('zh_CN');

        const items = Array.from(document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
        expect(items[0]?.getAttribute('aria-label')).toContain('First question');
        expect(items[1]?.getAttribute('aria-label')).toContain('Second question');

        controller.dispose();
        await setLocale('en');
        vi.unstubAllGlobals();
    });

    it('marks bookmarked rounds in the directory rail from the shared bookmarks controller state', async () => {
        window.history.replaceState({}, '', '/c/69e8d157-5fec-839c-9124-2179ba8b7d7c?mweb_fallback=1');
        const adapter = new ChatGPTTestAdapter();
        const snapshot = {
            ...buildSnapshot(),
            conversationId: '69e8d157-5fec-839c-9124-2179ba8b7d7c',
        };
        const engine = {
            getState: vi.fn(() => buildState(snapshot)),
            subscribe: vi.fn(() => () => undefined),
        } as any;
        const bookmarksController = {
            refreshPositionsForUrl: vi.fn(async () => undefined),
            isPositionBookmarked: vi.fn((_url: string, position: number) => position === 2),
        } as any;
        const controller = createDirectoryController(adapter, engine, bookmarksController);

        controller.init('light');
        await Promise.resolve();

        await vi.waitFor(() => {
            const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
            const items = Array.from(railRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
            expect(bookmarksController.refreshPositionsForUrl).toHaveBeenCalledWith(expect.stringContaining('/c/69e8d157-5fec-839c-9124-2179ba8b7d7c'));
            expect(bookmarksController.refreshPositionsForUrl.mock.calls.at(-1)?.[0]).not.toContain('?');
            expect(items.map((item) => item.dataset.bookmarked)).toEqual(['0', '1']);
        });
    });

    it('does not let DOM text replace canonical prompt content', () => {
        document.body.innerHTML = `
          <div data-turn-id-container id="user-1"><section data-turn="user">真实用户问题一</section></div>
          <div data-turn-id-container id="assistant-1"><section data-turn="assistant" data-message-author-role="assistant" data-message-id="a1"></section></div>
          <div data-turn-id-container id="user-2"><section data-turn="user">真实用户问题二</section></div>
          <div data-turn-id-container id="assistant-2"><section data-turn="assistant" data-message-author-role="assistant" data-message-id="a2"></section></div>
        `;
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, {
            ...buildSnapshot(),
            rounds: buildSnapshot().rounds.map((round) => ({
                ...round,
                userPrompt: `Message ${round.position}`,
                preview: `Message ${round.position}`,
            })),
        });
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const items = Array.from(railRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
        expect(items).toHaveLength(2);
        expect(items[0]?.getAttribute('aria-label')).not.toContain('真实用户问题一');
        expect(items[0]?.getAttribute('aria-label')).toMatch(/(?:Message|消息) 1/);
        expect(items[1]?.getAttribute('aria-label')).not.toContain('真实用户问题二');
    });

    it('keeps the directory empty when only a virtual DOM window appears', async () => {
        window.history.replaceState({}, '', '/c/69e8d157-5fec-839c-9124-2179ba8b7d7c');
        document.body.innerHTML = '<main id="conversation-root"></main>';
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await Promise.resolve();
        let railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        expect(railRoot?.querySelectorAll('.rail__item')).toHaveLength(0);

        document.getElementById('conversation-root')!.innerHTML = `
          <div data-turn-id-container id="user-1"><section data-turn="user">延迟挂载的问题一</section></div>
          <div data-turn-id-container id="assistant-1"><section data-turn="assistant" data-message-author-role="assistant" data-message-id="a1"></section></div>
          <div data-turn-id-container id="user-2"><section data-turn="user">延迟挂载的问题二</section></div>
          <div data-turn-id-container id="assistant-2"><section data-turn="assistant" data-message-author-role="assistant" data-message-id="a2"></section></div>
        `;
        await Promise.resolve();
        await Promise.resolve();
        await vi.advanceTimersByTimeAsync(0);

        railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        expect(railRoot?.querySelectorAll('.rail__item')).toHaveLength(0);
        controller.dispose();
    });

    it('applies nearby hover proximity states for the directory accordion effect', () => {
        buildMaterializedRoundDomWithCount(4);
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, {
            ...buildSnapshot(),
            rounds: [
                ...buildSnapshot().rounds,
                {
                    id: 'round-3',
                    position: 3,
                    userPrompt: 'Third question',
                    assistantContent: 'Third answer',
                    preview: 'Third question',
                    messageId: 'a3',
                    userMessageId: 'u3',
                    assistantMessageId: 'a3',
                },
                {
                    id: 'round-4',
                    position: 4,
                    userPrompt: 'Fourth question',
                    assistantContent: 'Fourth answer',
                    preview: 'Fourth question',
                    messageId: 'a4',
                    userMessageId: 'u4',
                    assistantMessageId: 'a4',
                },
            ],
        });
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const list = railRoot?.querySelector<HTMLElement>('.rail__list');
        const items = Array.from(railRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
        items[2]?.dispatchEvent(new Event('pointerover', { bubbles: true }));

        expect(list?.dataset.hasHover).toBe('1');
        expect(items.map((item) => item.dataset.proximity)).toEqual(['2', '1', '0', '1']);

        list?.dispatchEvent(new Event('pointerleave', { bubbles: true }));

        vi.advanceTimersByTime(400);
        expect(list?.dataset.hasHover).toBe('0');
        expect(items.every((item) => item.dataset.proximity === undefined)).toBe(true);
    });

    it('updates hover proximity without full-list selector scans', () => {
        const rail = new ChatGPTDirectoryRail('light', () => undefined);
        document.body.appendChild(rail.getElement());
        rail.setRounds([
            ...buildSnapshot().rounds,
            {
                id: 'round-3',
                position: 3,
                userPrompt: 'Third question',
                assistantContent: 'Third answer',
                preview: 'Third question',
                messageId: 'a3',
                userMessageId: 'u3',
                assistantMessageId: 'a3',
            },
            {
                id: 'round-4',
                position: 4,
                userPrompt: 'Fourth question',
                assistantContent: 'Fourth answer',
                preview: 'Fourth question',
                messageId: 'a4',
                userMessageId: 'u4',
                assistantMessageId: 'a4',
            },
        ]);

        const root = rail.getElement().shadowRoot!;
        const list = root.querySelector<HTMLElement>('.rail__list')!;
        const items = Array.from(root.querySelectorAll<HTMLButtonElement>('.rail__item'));
        const querySelectorAllSpy = vi.spyOn(list, 'querySelectorAll');
        const querySelectorSpy = vi.spyOn(list, 'querySelector');

        items[0]?.dispatchEvent(new Event('pointerover', { bubbles: true }));
        expect(items.map((item) => item.dataset.proximity)).toEqual(['0', '1', '2', '3']);

        items[3]?.dispatchEvent(new Event('pointerover', { bubbles: true }));
        expect(items.map((item) => item.dataset.proximity)).toEqual(['3', '2', '1', '0']);

        items[3]?.dispatchEvent(new Event('pointerover', { bubbles: true }));

        expect(querySelectorAllSpy).not.toHaveBeenCalled();
        expect(querySelectorSpy).not.toHaveBeenCalled();
        rail.dispose();
    });

    it('uses the tokenized rainbow bookmark marker style for saved directory items', () => {
        const rail = new ChatGPTDirectoryRail('light', () => undefined);
        rail.setRounds(buildSnapshot().rounds);
        rail.setBookmarkedPositions(new Set([2]));

        const items = Array.from(rail.getElement().shadowRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
        const style = getRailCss(rail.getElement().shadowRoot);

        expect(items.map((item) => item.dataset.bookmarked)).toEqual(['0', '1']);
        expect(style).toContain('var(--aimd-bookmark-marker-gradient)');
        expect(style).toContain('var(--aimd-shadow-bookmark-marker)');
        expect(style).toContain('var(--aimd-shadow-bookmark-marker-strong)');

        rail.dispose();
    });

    it('offsets the rail and preview by measured scrollbar width plus configured right spacing', () => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1000 });
        Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 983 });
        const rail = new ChatGPTDirectoryRail('light', () => undefined);
        const host = rail.getElement();
        const preview = document.getElementById('aimd-chatgpt-directory-preview') as HTMLElement;

        expect(host.style.getPropertyValue('--_directory-scrollbar-width')).toBe('17px');
        expect(host.style.getPropertyValue('--_directory-user-right-inset')).toBe('0px');
        expect(preview.style.getPropertyValue('--_directory-scrollbar-width')).toBe('17px');
        expect(preview.style.getPropertyValue('--_directory-user-right-inset')).toBe('0px');

        rail.setRightInsetPx(57);

        expect(host.style.getPropertyValue('--_directory-user-right-inset')).toBe('40px');
        expect(preview.style.getPropertyValue('--_directory-user-right-inset')).toBe('40px');
        expect(getRailCss(host.shadowRoot)).toContain('var(--_directory-scrollbar-width, 0px)');

        rail.dispose();
    });

    it('keeps bookmarked directory markers at the normal collapsed length when not hovered or active', () => {
        const rail = new ChatGPTDirectoryRail('light', () => undefined);
        rail.setRounds(buildSnapshot().rounds);
        rail.setBookmarkedPositions(new Set([2]));

        const style = getRailCss(rail.getElement().shadowRoot);
        const bookmarkedRule = style.match(/\.rail__item\[data-bookmarked="1"\]::before\s*\{[^}]+\}/)?.[0] ?? '';

        expect(bookmarkedRule).toContain('background: var(--aimd-bookmark-marker-gradient)');
        expect(bookmarkedRule).not.toContain('transform:');

        rail.dispose();
    });

    it('renders the directory preview as a page-root content portal on hover', () => {
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, buildSnapshot());
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const list = railRoot?.querySelector<HTMLElement>('.rail__list');
        const items = Array.from(railRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
        items[0]?.dispatchEvent(new Event('pointerover', { bubbles: true }));

        const preview = document.getElementById('aimd-chatgpt-directory-preview');
        expect(preview?.parentElement).toBe(document.body);
        expect(preview?.dataset.open).toBe('1');
        expect(preview?.textContent).toContain('#1');
        expect(preview?.textContent).toContain('First question');
        expect(preview?.textContent?.match(/First question/g)).toHaveLength(1);

        list?.dispatchEvent(new Event('pointerleave', { bubbles: true }));
        vi.advanceTimersByTime(400);
        expect(preview?.dataset.open).toBe('0');
    });

    it('does not rewrite page-root preview styles while showing hover previews', () => {
        const rail = new ChatGPTDirectoryRail('light', () => undefined);
        document.body.appendChild(rail.getElement());
        rail.setRounds(buildSnapshot().rounds);

        const root = rail.getElement().shadowRoot!;
        const item = root.querySelector<HTMLButtonElement>('.rail__item')!;
        const style = document.getElementById('aimd-chatgpt-directory-preview-style') as HTMLStyleElement;
        const descriptor = Object.getOwnPropertyDescriptor(HTMLStyleElement.prototype, 'textContent')
            ?? Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
        const textContentSetSpy = vi.fn();

        Object.defineProperty(style, 'textContent', {
            configurable: true,
            get() {
                return descriptor?.get?.call(this) ?? '';
            },
            set(value) {
                textContentSetSpy(value);
                descriptor?.set?.call(this, value);
            },
        });

        item.dispatchEvent(new Event('pointerover', { bubbles: true }));
        item.dispatchEvent(new Event('pointerover', { bubbles: true }));

        expect(textContentSetSpy).not.toHaveBeenCalled();
        expect(document.getElementById('aimd-chatgpt-directory-preview')?.dataset.open).toBe('1');

        rail.dispose();
    });

    it('renders an expanded hover directory with truncated user prompts without opening the preview portal', () => {
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        (controller as any).ensureRail();
        controller.setDisplayMode('expanded');
        setCanonicalSnapshot(adapter, {
            ...buildSnapshot(),
            rounds: [
                {
                    ...buildSnapshot().rounds[0],
                    userPrompt: 'This is a very long user prompt with more than thirty visible characters',
                },
                buildSnapshot().rounds[1],
            ],
        });
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const list = railRoot?.querySelector<HTMLElement>('.rail__list');
        const items = Array.from(railRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);

        expect(list?.dataset.mode).toBe('expanded');
        expect(list?.dataset.expanded).toBe('0');
        expect(items[0]?.querySelector<HTMLElement>('.rail__index')?.textContent).toBe('#1');
        expect(items[0]?.textContent).toContain('This is a very …');
        expect(items[0]?.querySelector<HTMLElement>('.rail__label')?.textContent).toHaveLength(16);

        list?.dispatchEvent(new Event('pointerenter', { bubbles: true }));
        items[1]?.dispatchEvent(new Event('pointerover', { bubbles: true }));

        expect(list?.dataset.expanded).toBe('1');
        expect(list?.dataset.hasHover).toBe('1');
        expect(items[1]?.dataset.hovered).toBe('1');
        expect(document.getElementById('aimd-chatgpt-directory-preview')?.dataset.open).toBe('1');

        list?.dispatchEvent(new Event('pointerleave', { bubbles: true }));
        vi.advanceTimersByTime(400);
        expect(list?.dataset.expanded).toBe('0');
        expect(list?.dataset.hasHover).toBe('0');
    });

    it('renders expanded labels with prompt endings when the head-tail setting is enabled', () => {
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        (controller as any).ensureRail();
        controller.setDisplayMode('expanded');
        controller.setPromptLabelMode('headTail');
        setCanonicalSnapshot(adapter, {
            ...buildSnapshot(),
            rounds: [
                {
                    ...buildSnapshot().rounds[0],
                    userPrompt: 'Repeated prefix segment with unique ending marker',
                },
                {
                    ...buildSnapshot().rounds[1],
                    userPrompt: 'Short prompt',
                },
            ],
        });
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const labels = Array.from(railRoot?.querySelectorAll<HTMLElement>('.rail__label') ?? []);
        const style = getRailCss(railRoot);

        expect(labels[0]?.textContent).toBe('Repeated prefix…e ending marker');
        expect(labels[1]?.textContent).toBe('Short prompt');
        expect(style).toContain('width: fit-content');
        expect(style).toContain('inline-size: 15em');
        expect(style).toContain('inline-size: 30em');
    });

    it('optionally includes a bounded plain-text reply without replacing the Prompt', () => {
        const adapter = new ChatGPTTestAdapter();
        const controller = createDirectoryController(adapter, { subscribe: vi.fn(() => () => undefined) } as any);
        (controller as any).ensureRail();
        const snapshot = buildSnapshot();
        snapshot.rounds[0] = { ...snapshot.rounds[0]!, userPrompt: 'Question remains visible', assistantContent: '<img src=x onerror=alert(1)> ' + '答'.repeat(400) };
        setCanonicalSnapshot(adapter, snapshot);
        (controller as any).render();
        const rail = (controller as any).rail;
        rail.setPreviewMaxChars(200);
        document.getElementById('aimd-chatgpt-directory-rail')!.shadowRoot!.querySelector('.rail__item')!.dispatchEvent(new Event('pointerover', { bubbles: true }));
        const preview = document.getElementById('aimd-chatgpt-directory-preview')!;
        controller.setPreviewFontSizePx(18);
        expect(preview.style.getPropertyValue('--_directory-preview-font-size-px')).toBe('18px');
        controller.setPreviewFontSizePx(5);
        expect(preview.style.getPropertyValue('--_directory-preview-font-size-px')).toBe('10px');
        expect(preview.textContent).not.toContain('onerror');
        controller.setPreviewAssistant(true);
        expect(preview.textContent).toContain('Question remains visible');
        expect(preview.textContent).toContain('<img src=x onerror=alert(1)>');
        expect(preview.querySelector('img')).toBeNull();
        expect(preview.textContent).not.toContain('答'.repeat(200));
        controller.setPreviewAssistant(false);
        expect(preview.textContent).not.toContain('onerror');
    });

    it('uses one visible fallback for assistant-only turns in both directory modes', () => {
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);
        const snapshot = buildSnapshot();
        snapshot.rounds[0] = {
            ...snapshot.rounds[0]!,
            userPrompt: '',
            preview: '',
            assistantContent: 'Assistant-only content that identifies this loaded message',
        };

        (controller as any).ensureRail();
        controller.setDisplayMode('expanded');
        setCanonicalSnapshot(adapter, snapshot);
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const item = railRoot?.querySelector<HTMLButtonElement>('.rail__item');
        expect(item?.getAttribute('aria-label')).toContain('Assistant-only content that identifies this loaded message');
        expect(item?.textContent).not.toContain('Message 1');

        item?.dispatchEvent(new Event('pointerover', { bubbles: true }));
        const preview = document.getElementById('aimd-chatgpt-directory-preview');
        expect(preview?.dataset.open).toBe('1');
        expect(preview?.textContent).toContain('Assistant-only content');

        snapshot.rounds[0] = {
            ...snapshot.rounds[0]!,
            assistantContent: 'Updated assistant-only content',
        };
        snapshot.revision = 2;
        setCanonicalSnapshot(adapter, snapshot);
        (controller as any).render();
        expect(railRoot?.querySelector<HTMLButtonElement>('.rail__item')?.getAttribute('aria-label'))
            .toContain('Updated assistant-only content');
    });

    it('projects assistant-only rich placeholders for labels and previews without altering canonical targets', async () => {
        const adapter = new ChatGPTTestAdapter();
        const state = readyConversationState(buildSnapshot());
        const first = state.snapshot.turns[0]!;
        const source = createConversationContentSource({ ...state, snapshot: { ...state.snapshot, turns: [
            { ...first, userText: '', identity: { ...first.identity, userMessageId: null }, assistantMarkdown: '![Diagram](aimd-rich:block-1)', assistantRichBlocks: [richSvgBlock({ fallbackMarkdown: 'Diagram preview is available as an image.' })] },
            state.snapshot.turns[1]!,
        ] } });
        const surface = new ChatGPTConversationSurface({ adapter, content: source });
        const navigate = vi.fn(async () => ({ ok: false, reason: 'target-unresolved' }));
        const controller = new ChatGPTDirectoryController(adapter, null, { surface, navigation: { navigate } as any });
        directorySurfaces.add(surface);
        directoryControllers.add(controller);
        controller.init('light');
        controller.setDisplayMode('expanded');
        controller.render();
        const shadow = document.getElementById('aimd-chatgpt-directory-rail')!.shadowRoot!;
        const items = Array.from(shadow.querySelectorAll<HTMLButtonElement>('.rail__item'));
        expect(items.map(item => item.dataset.position)).toEqual(['1', '2']);
        expect(items[0]?.textContent).toContain('Diagram preview');
        expect(items[0]?.getAttribute('aria-label')).not.toContain('aimd-rich:');
        items[0]!.dispatchEvent(new Event('pointerover', { bubbles: true }));
        const preview = document.getElementById('aimd-chatgpt-directory-preview')!;
        expect(preview.textContent).toContain('Diagram preview');
        expect(preview.textContent).not.toContain('aimd-rich:');
        items[0]!.click();
        await Promise.resolve();
        expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ assistantMessageId: first.identity.assistantMessageId, position: first.ordinal }), expect.any(Object));
        expect(source.read().snapshot?.turns[0]?.assistantMarkdown).toBe('![Diagram](aimd-rich:block-1)');
    });

    it('reuses rich display projection on bookmark notifications while still refreshing bookmark identities', async () => {
        const adapter = new ChatGPTTestAdapter();
        const state = readyConversationState(buildSnapshot());
        const first = state.snapshot.turns[0]!;
        const source = createConversationContentSource({ ...state, snapshot: { ...state.snapshot, turns: [
            { ...first, assistantMarkdown: '![Diagram](aimd-rich:block-1)', assistantRichBlocks: [richSvgBlock()] },
            state.snapshot.turns[1]!,
        ] } });
        const surface = new ChatGPTConversationSurface({ adapter, content: source });
        directorySurfaces.add(surface);
        let bookmarkChanged: (() => void) | undefined;
        const resolvePositions = vi.fn(() => new Set<number>());
        const controller = new ChatGPTDirectoryController(adapter, {
            subscribe: listener => { bookmarkChanged = listener; return () => { bookmarkChanged = undefined; }; },
            resolveConversationBookmarkPositions: resolvePositions,
        }, { surface });
        directoryControllers.add(controller);
        const project = vi.spyOn(richContentProjection, 'projectRichContentMarkdown');
        controller.init('light');
        await vi.advanceTimersByTimeAsync(600);
        expect(project).toHaveBeenCalled();
        project.mockClear();
        resolvePositions.mockClear();
        resolvePositions.mockReturnValue(new Set([2]));

        bookmarkChanged?.();

        expect(project).not.toHaveBeenCalled();
        expect(resolvePositions).toHaveBeenCalledWith(expect.any(String), [
            { position: 1, assistantMessageId: 'a1' }, { position: 2, assistantMessageId: 'a2' },
        ]);
        const root = document.getElementById('aimd-chatgpt-directory-rail')!.shadowRoot!;
        expect(root.querySelector('[data-position="2"]')?.getAttribute('data-bookmarked')).toBe('1');

        const current = source.read();
        source.publish({ ...current, snapshot: { ...current.snapshot!, contentToken: 'updated-content', turns: [
            { ...current.snapshot!.turns[0]!, userText: 'Updated question', assistantRichBlocks: [richSvgBlock({ fallbackMarkdown: 'Updated diagram' })] },
            current.snapshot!.turns[1]!,
        ] } });
        await vi.advanceTimersByTimeAsync(600);
        expect(project).toHaveBeenCalledOnce();
        expect(root.querySelector('[data-position="1"]')?.getAttribute('aria-label')).toContain('Updated question');
    });

    it('shows the same bounded preview in expanded mode and preserves Unicode characters', () => {
        const rail = new ChatGPTDirectoryRail('light', () => undefined);
        const longText = `${'中'.repeat(210)}🧭`;
        rail.setRounds([{
            id: 'round-1',
            position: 1,
            userPrompt: longText,
            assistantContent: 'Answer',
            preview: longText,
            messageId: 'a1',
            userMessageId: 'u1',
            assistantMessageId: 'a1',
        }]);
        (rail as any).setPreviewMaxChars(200);
        rail.setDisplayMode('expanded');

        const item = rail.getElement().shadowRoot?.querySelector<HTMLButtonElement>('.rail__item');
        item?.dispatchEvent(new Event('pointerover', { bubbles: true }));
        const preview = document.getElementById('aimd-chatgpt-directory-preview');
        const body = preview?.querySelector<HTMLElement>('.aimd-chatgpt-directory-preview__body');
        expect(preview?.dataset.open).toBe('1');
        expect(body?.textContent?.endsWith('…')).toBe(true);
        expect(body?.textContent).not.toContain('\uD83E');
        expect(body?.textContent?.length).toBeLessThanOrEqual(201);
        expect(preview?.style.getPropertyValue('--_directory-preview-width')).toBe('560px');

        rail.setRounds([{
            id: 'round-1',
            position: 1,
            userPrompt: 'Short prompt',
            assistantContent: 'Answer',
            preview: 'Short prompt',
            messageId: 'a1',
            userMessageId: 'u1',
            assistantMessageId: 'a1',
        }]);
        item?.dispatchEvent(new Event('pointerover', { bubbles: true }));
        expect(preview?.style.getPropertyValue('--_directory-preview-width')).toBe('360px');

        rail.dispose();
    });

    it('keeps the preview action toolbar interactive while moving from a directory item', async () => {
        const onReader = vi.fn(async () => ({ ok: true as const, message: 'opened' }));
        const rail = new ChatGPTDirectoryRail('light', () => undefined);
        rail.setDisplayMode('expanded');
        rail.setPreviewActionsFactory(() => [{
            id: 'reader',
            label: 'Reader',
            tooltip: 'Reader',
            icon: 'book-open',
            onClick: onReader,
        }]);
        rail.setRounds([{
            id: 'round-1',
            position: 1,
            userPrompt: 'Prompt',
            assistantContent: 'Answer',
            preview: 'Prompt',
            messageId: 'a1',
            userMessageId: 'u1',
            assistantMessageId: 'a1',
        }]);

        const list = rail.getElement().shadowRoot?.querySelector<HTMLElement>('.rail__list');
        const item = rail.getElement().shadowRoot?.querySelector<HTMLButtonElement>('.rail__item');
        const preview = document.getElementById('aimd-chatgpt-directory-preview');
        item?.dispatchEvent(new Event('pointerover', { bubbles: true }));
        list?.dispatchEvent(new Event('pointerleave', { bubbles: true }));
        expect(list?.dataset.expanded).toBe('1');
        preview?.dispatchEvent(new Event('pointerenter', { bubbles: true }));
        vi.advanceTimersByTime(500);
        expect(list?.dataset.expanded).toBe('1');
        preview?.dispatchEvent(new Event('pointerleave', { bubbles: true }));
        vi.advanceTimersByTime(200);
        expect(list?.dataset.expanded).toBe('1');
        preview?.dispatchEvent(new Event('pointerenter', { bubbles: true }));

        const actionButton = preview?.querySelector<HTMLElement>('.aimd-message-toolbar-host')?.shadowRoot
            ?.querySelector<HTMLButtonElement>('[data-action="reader"]');
        actionButton?.click();
        await Promise.resolve();

        expect(preview?.dataset.open).toBe('1');
        expect(actionButton).toBeTruthy();
        expect(onReader).toHaveBeenCalledOnce();
        rail.dispose();
    });

    it('refreshes preview actions when a new message replaces the same directory position', async () => {
        const selected = vi.fn();
        const rail = new ChatGPTDirectoryRail('light', () => undefined);
        rail.setPreviewActionsFactory(round => [{ id: 'reader', label: 'Reader', tooltip: 'Reader', icon: '', onClick: () => { selected(round.messageId); } }]);
        const round = { id: 'r1', position: 1, userPrompt: 'Original prompt', assistantContent: 'Answer', preview: 'Original prompt', messageId: 'a1' };
        rail.setRounds([round]);
        rail.getElement().shadowRoot?.querySelector('.rail__item')?.dispatchEvent(new Event('pointerover', { bubbles: true }));
        rail.setRounds([{ ...round, id: 'r2', messageId: 'a2', userPrompt: 'Replacement prompt', preview: 'Replacement prompt' }]);
        const preview = document.getElementById('aimd-chatgpt-directory-preview')!;
        expect(preview.textContent).toContain('Replacement prompt');
        const action = preview.querySelector('.aimd-message-toolbar-host')?.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="reader"]');
        action?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        action?.click();
        await Promise.resolve();
        expect(selected).toHaveBeenCalledWith('a2');
        rail.dispose();
    });

    it('keeps the directory rail scrollable while hiding its visual scrollbar', () => {
        const rail = new ChatGPTDirectoryRail('light', () => undefined);

        const style = getRailCss(rail.getElement().shadowRoot);
        const listRule = style.match(/\.rail__list\s*\{[^}]+\}/)?.[0] ?? '';
        const expandedRule = style.match(/\.rail__list\[data-mode="expanded"\]\[data-expanded="1"\]\s*\{[^}]+\}/)?.[0] ?? '';

        expect(listRule).toContain('overflow: hidden auto;');
        expect(listRule).toContain('scrollbar-width: none;');
        expect(style).toContain('.rail__list::-webkit-scrollbar');
        expect(style).toContain('width: 0;');
        expect(style).toContain('height: 0;');
        expect(expandedRule).not.toContain('scrollbar-gutter');

        rail.dispose();
    });

    it('ships scoped token styles for the page-root directory preview', () => {
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        (controller as any).ensureRail();

        const tokens = document.getElementById('aimd-chatgpt-directory-preview-tokens');
        const style = document.getElementById('aimd-chatgpt-directory-preview-style');
        expect(tokens?.textContent).toContain('.aimd-chatgpt-directory-preview[data-aimd-theme="light"]');
        expect(tokens?.textContent).toContain('.aimd-chatgpt-directory-preview[data-aimd-theme="dark"]');
        expect(style?.textContent).toContain('background: var(--aimd-bg-surface');
        expect(style?.textContent).not.toContain('--aimd-ref-color-neutral-0');
    });

    it('ships the staged preview, compact-rail, and narrow-hide responsive contract', () => {
        const rail = new ChatGPTDirectoryRail('light', () => undefined);
        const railCss = getRailCss(rail.getElement().shadowRoot);
        const previewCss = document.getElementById('aimd-chatgpt-directory-preview-style')?.textContent ?? '';

        expect(previewCss).toContain('@media (max-width: 560px)');
        expect(previewCss).toContain('display: none;');
        expect(railCss).toContain('@media (max-width: 720px)');
        expect(railCss).toContain('@media (max-width: 560px)');
        expect(railCss).toContain(':host(:not([data-grouped="1"])) { display: none; }');

        rail.dispose();
    });

    it('does not create the retired body-level step controls', () => {
        const rail = new ChatGPTDirectoryRail('light', () => undefined);

        expect(document.getElementById('aimd-chatgpt-directory-step-controls')).toBeNull();
        expect(document.getElementById('aimd-chatgpt-directory-step-controls-style')).toBeNull();
        rail.dispose();
    });

    it('shows Runtime-bound conversation content without re-parsing the page URL', async () => {
        window.history.replaceState({}, '', '/');
        const adapter = new ChatGPTTestAdapter();
        const engine = {
            getState: vi.fn(() => buildState(buildSnapshot())),
            subscribe: vi.fn(() => () => undefined),
        } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await Promise.resolve();

        const host = document.getElementById('aimd-chatgpt-directory-rail') as HTMLElement | null;
        const items = Array.from(host?.shadowRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
        expect(host?.style.display).not.toBe('none');
        expect(items).toHaveLength(2);
    });

    it('mounts the host rail before semantic content becomes available', async () => {
        window.history.replaceState({}, '', `/c/${DEFAULT_CONVERSATION_ID}`);
        const adapter = new ChatGPTTestAdapter();
        const engine = {
            getState: vi.fn(() => buildState(null)),
            subscribe: vi.fn(() => () => undefined),
        } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');

        const host = document.getElementById('aimd-chatgpt-directory-rail');
        expect(host).toBeInstanceOf(HTMLElement);
        expect(host?.parentElement).toBe(document.body);
        expect(host?.isConnected).toBe(true);
        expect((host as HTMLElement | null)?.dataset.aimdRole).toBe('chatgpt-directory-rail');

        await Promise.resolve();
        controller.dispose();
    });

    it('atomically reveals the rail and its rounds when unavailable content becomes ready', async () => {
        const adapter = new ChatGPTTestAdapter();
        const source = createConversationContentSource({
            kind: 'unavailable',
            document: null,
            snapshot: null,
            reason: 'source-unavailable',
            retryable: true,
        });
        const surface = new ChatGPTConversationSurface({ adapter, content: source });
        directorySurfaces.add(surface);
        const controller = new ChatGPTDirectoryController(adapter, null, { surface });
        directoryControllers.add(controller);

        controller.init('light');
        await Promise.resolve();

        const host = document.getElementById('aimd-chatgpt-directory-rail') as HTMLElement;
        expect(host.style.display).toBe('none');
        expect(host.shadowRoot?.querySelectorAll('.rail__item')).toHaveLength(0);

        source.publish(buildSnapshot());
        await vi.advanceTimersByTimeAsync(150);

        expect(host.style.display).not.toBe('none');
        expect(host.shadowRoot?.querySelectorAll('.rail__item')).toHaveLength(2);
        controller.dispose();
    });

    it('uses one Surface subscription to reveal page-scoped obtained turns', async () => {
        const adapter = new ChatGPTTestAdapter();
        const pageDocument = {
            key: 'chatgpt:page:directory-surface',
            platformId: 'chatgpt',
            identityKind: 'page' as const,
            conversationId: null,
            canonicalUrl: 'https://chatgpt.com/',
        };
        const emptyFrame = {
            frameToken: 'frame:empty',
            surfaceToken: 'surface:empty',
            contentKind: 'syncing' as const,
            document: pageDocument,
            snapshot: null,
            projectionId: null,
            contentToken: null,
            obtainedTurns: [],
            pendingSurfaces: [],
        };
        let frame: any = emptyFrame;
        let listener: ((next: any) => void) | null = null;
        const subscribeFrame = vi.fn((next: (value: any) => void) => {
            listener = next;
            next(frame);
            return () => {
                listener = null;
            };
        });
        const surface = {
            readFrame: () => frame,
            subscribeFrame,
            refreshSurface: vi.fn(),
            materialization: {} as any,
        };
        const controller = new ChatGPTDirectoryController(adapter, null, { surface });
        controller.init('light');

        const host = document.getElementById('aimd-chatgpt-directory-rail') as HTMLElement;
        expect(host.style.display).toBe('none');
        frame = {
            ...emptyFrame,
            frameToken: 'frame:ready',
            contentKind: 'ready',
            projectionId: 'projection:1',
            contentToken: 'content:1',
            obtainedTurns: [1, 2].map((position) => ({
                status: 'obtained',
                target: {
                    documentKey: pageDocument.key,
                    turnId: `turn-${position}`,
                    userMessageId: `user-${position}`,
                    assistantMessageId: `assistant-${position}`,
                },
                turn: {
                    key: `turn-${position}:assistant-${position}`,
                    ordinal: position,
                    identity: {
                        turnId: `turn-${position}`,
                        userMessageId: `user-${position}`,
                        assistantMessageId: `assistant-${position}`,
                    },
                    userText: `Question ${position}`,
                    assistantMarkdown: `Answer ${position}`,
                },
                materialization: null,
            })),
        };
        listener?.(frame);
        await vi.advanceTimersByTimeAsync(150);

        expect(subscribeFrame).toHaveBeenCalledTimes(1);
        expect(host.style.display).not.toBe('none');
        expect(host.shadowRoot?.querySelectorAll('.rail__item')).toHaveLength(2);

        controller.setEnabled(false);
        expect(host.style.display).toBe('none');
        expect(host.shadowRoot?.querySelectorAll('.rail__item')).toHaveLength(0);

        controller.setEnabled(true);
        await Promise.resolve();
        expect(host.style.display).not.toBe('none');
        expect(host.shadowRoot?.querySelectorAll('.rail__item')).toHaveLength(2);
        controller.dispose();
    });

    it('makes init idempotent without unbinding the shared conversation index', async () => {
        const unsubscribe = vi.fn();
        const adapter = new ChatGPTTestAdapter();
        const engine = {
            subscribe: vi.fn(() => unsubscribe),
        } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await Promise.resolve();
        controller.init('dark');
        await Promise.resolve();
        controller.dispose();

        expect(engine.subscribe).toHaveBeenCalledTimes(1);
        expect(unsubscribe).not.toHaveBeenCalled();
    });

    it('subscribes passively and never starts semantic acquisition itself', async () => {
        const adapter = new ChatGPTTestAdapter();
        const engine = {
            getState: vi.fn(() => buildState(buildSnapshot())),
            subscribe: vi.fn(() => () => undefined),
        } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await Promise.resolve();

        expect(engine.subscribe).toHaveBeenCalledWith(expect.any(Function));
        controller.dispose();
    });

    it('keeps canonical count when ChatGPT replaces the mounted conversation window', async () => {
        window.history.replaceState({}, '', '/c/69e8d157-5fec-839c-9124-2179ba8b7d7c');
        document.body.innerHTML = `
          <div id="app">
            <main>
              <div data-turn-id-container id="user-1"><section data-turn="user">Question 1</section></div>
              <div data-turn-id-container id="assistant-1"><section data-turn="assistant"></section></div>
              <div data-turn-id-container id="user-2"><section data-turn="user">Question 2</section></div>
              <div data-turn-id-container id="assistant-2"><section data-turn="assistant"></section></div>
            </main>
          </div>
        `;
        const adapter = new ChatGPTAdapter();
        const canonicalSnapshot = {
            ...buildSnapshot(),
            conversationId: '69e8d157-5fec-839c-9124-2179ba8b7d7c',
        };
        const engine = {
            getState: vi.fn(() => buildState(canonicalSnapshot)),
            subscribe: vi.fn(() => () => undefined),
        } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await (controller as any).refresh();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        expect(railRoot?.querySelectorAll('.rail__item')).toHaveLength(2);

        const nextMain = document.createElement('main');
        nextMain.innerHTML = Array.from({ length: 3 }, (_, index) => {
            const position = index + 1;
            return `
              <div data-turn-id-container id="next-user-${position}"><section data-turn="user">Question ${position}</section></div>
              <div data-turn-id-container id="next-assistant-${position}"><section data-turn="assistant"></section></div>
            `;
        }).join('');
        document.querySelector('main')?.replaceWith(nextMain);

        await Promise.resolve();
        await vi.advanceTimersByTimeAsync(150);

        expect(railRoot?.querySelectorAll('.rail__item')).toHaveLength(2);
        controller.dispose();
        adapter.dispose();
    });

    it('renders canonical labels obtained through the shared snapshot source', async () => {
        window.history.replaceState({}, '', '/c/69e8d157-5fec-839c-9124-2179ba8b7d7c');
        buildMaterializedRoundDomWithCount(3);
        const hydratedSnapshot = {
            ...buildSnapshot(),
            conversationId: '69e8d157-5fec-839c-9124-2179ba8b7d7c',
            rounds: [
                {
                    ...buildSnapshot().rounds[0]!,
                    userPrompt: 'Hydrated first question',
                    preview: 'Hydrated first question',
                },
                {
                    ...buildSnapshot().rounds[1]!,
                    userPrompt: 'Hydrated middle question',
                    preview: 'Hydrated middle question',
                },
                {
                    id: 'round-3',
                    position: 3,
                    userPrompt: 'Hydrated final question',
                    assistantContent: 'Third answer',
                    preview: 'Hydrated final question',
                    messageId: 'a3',
                    userMessageId: 'u3',
                    assistantMessageId: 'a3',
                },
            ],
        };
        const adapter = new ChatGPTTestAdapter();
        const engine = {
            getState: vi.fn(() => buildState(hydratedSnapshot)),
            subscribe: vi.fn(() => () => undefined),
        } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await Promise.resolve();

        await vi.waitFor(() => {
            const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
            const labels = Array.from(railRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? [])
                .map((item) => item.getAttribute('aria-label') ?? '');
            expect(labels).toEqual([
                expect.stringContaining('Hydrated first question'),
                expect.stringContaining('Hydrated middle question'),
                expect.stringContaining('Hydrated final question'),
            ]);
        });
        controller.dispose();
    });

    it('does not surface DOM prompts when the canonical snapshot is unavailable', async () => {
        window.history.replaceState({}, '', '/c/69e8d157-5fec-839c-9124-2179ba8b7d7c');
        document.body.innerHTML = `
          <div data-turn-id-container id="user-1"><section data-turn="user">真实问题一</section></div>
          <div data-turn-id-container id="assistant-1"><section data-turn="assistant" data-message-author-role="assistant" data-message-id="a1"></section></div>
          <div data-turn-id-container id="user-2"><section data-turn="user">真实问题二</section></div>
          <div data-turn-id-container id="assistant-2"><section data-turn="assistant" data-message-author-role="assistant" data-message-id="a2"></section></div>
        `;
        const adapter = new ChatGPTTestAdapter();
        const engine = {
            getState: vi.fn(() => buildState(null)),
            subscribe: vi.fn(() => () => undefined),
        } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await Promise.resolve();
        await Promise.resolve();

        expect(document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot?.querySelectorAll('.rail__item')).toHaveLength(0);
        controller.dispose();
    });

    it('renders every canonical round when on-demand hydration contains unmounted rounds', async () => {
        window.history.replaceState({}, '', '/c/69e8d157-5fec-839c-9124-2179ba8b7d7c');
        buildMaterializedRoundDomWithCount(2);
        const snapshotWithExtraRound = {
            ...buildSnapshot(),
            conversationId: '69e8d157-5fec-839c-9124-2179ba8b7d7c',
            rounds: [
                ...buildSnapshot().rounds,
                {
                    id: 'round-3',
                    position: 3,
                    userPrompt: 'Snapshot-only third question',
                    assistantContent: 'Third answer',
                    preview: 'Snapshot-only third question',
                    messageId: 'a3',
                    userMessageId: 'u3',
                    assistantMessageId: 'a3',
                },
            ],
        };
        const adapter = new ChatGPTTestAdapter();
        const engine = {
            getState: vi.fn(() => buildState(snapshotWithExtraRound)),
            subscribe: vi.fn(() => () => undefined),
        } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await vi.waitFor(() => {
            const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
            const items = Array.from(railRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
            expect(items).toHaveLength(3);
            expect(items[0]?.getAttribute('aria-label')).toContain('First question');
            expect(items[1]?.getAttribute('aria-label')).toContain('Second question');
            expect(items[2]?.getAttribute('aria-label')).toContain('Snapshot-only third question');
        });
        controller.dispose();
    });

    it('does not hydrate directory labels for extension-owned mutations', async () => {
        window.history.replaceState({}, '', '/c/69e8d157-5fec-839c-9124-2179ba8b7d7c');
        document.body.innerHTML = `
          <div data-turn-id-container id="user-1"><section data-turn="user">真实问题一</section></div>
          <div data-turn-id-container id="assistant-1"><section data-turn="assistant" data-message-author-role="assistant" data-message-id="a1"></section></div>
          <div data-turn-id-container id="user-2"><section data-turn="user">真实问题二</section></div>
          <div data-turn-id-container id="assistant-2"><section data-turn="assistant" data-message-author-role="assistant" data-message-id="a2"></section></div>
        `;
        const adapter = new ChatGPTTestAdapter();
        const engine = {
            getState: vi.fn(() => buildState(null)),
            subscribe: vi.fn(() => () => undefined),
        } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await Promise.resolve();

        const toolbarHost = document.createElement('div');
        toolbarHost.className = 'aimd-message-toolbar-host';
        toolbarHost.dataset.aimdRole = 'message-toolbar';
        document.body.appendChild(toolbarHost);
        await Promise.resolve();
        await vi.advanceTimersByTimeAsync(0);

        controller.dispose();
    });

    it('ignores extension-owned DOM mutations instead of rebuilding the directory index', async () => {
        const adapter = new ChatGPTTestAdapter();
        const engine = {
            getState: vi.fn(() => buildState(buildSnapshot())),
            subscribe: vi.fn(() => () => undefined),
        } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await Promise.resolve();
        await vi.advanceTimersByTimeAsync(0);

        const renderSpy = vi.spyOn(controller as any, 'render');
        renderSpy.mockClear();

        const toolbarHost = document.createElement('div');
        toolbarHost.className = 'aimd-message-toolbar-host';
        toolbarHost.dataset.aimdRole = 'message-toolbar';
        document.body.appendChild(toolbarHost);
        await Promise.resolve();
        await vi.advanceTimersByTimeAsync(0);

        expect(renderSpy).not.toHaveBeenCalled();
        controller.dispose();
    });

    it('renders every canonical round when the engine publishes unmounted rounds', async () => {
        let onState: ((state: ReturnType<typeof buildState>) => void) | null = null;
        let currentState = buildState(null);
        const adapter = new ChatGPTTestAdapter();
        const engine = {
            getState: vi.fn(() => currentState),
            subscribe: vi.fn((listener: typeof onState) => {
                onState = listener;
                return () => undefined;
            }),
        } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await Promise.resolve();

        const publishedSnapshot = {
            ...buildSnapshot(),
            revision: 2,
            rounds: [
                ...buildSnapshot().rounds,
                {
                    id: 'round-3',
                    position: 3,
                    userPrompt: 'Third question',
                    assistantContent: 'Third answer',
                    preview: 'Third question',
                    messageId: 'a3',
                    userMessageId: 'u3',
                    assistantMessageId: 'a3',
                },
            ],
        };
        currentState = buildState(publishedSnapshot);
        onState?.(currentState);
        await vi.advanceTimersByTimeAsync(150);

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const items = Array.from(railRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
        expect(items).toHaveLength(3);
    });

    it('reattaches the rail host if the ChatGPT app removes the page-root node', async () => {
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await Promise.resolve();
        document.getElementById('aimd-chatgpt-directory-rail')?.remove();

        await (controller as any).refresh();

        const host = document.getElementById('aimd-chatgpt-directory-rail') as HTMLElement | null;
        const items = Array.from(host?.shadowRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
        expect(host?.isConnected).toBe(true);
        expect(items).toHaveLength(0);
    });

    it('keeps the page-root rail mounted when ChatGPT replaces the body element', async () => {
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await Promise.resolve();

        const host = document.getElementById('aimd-chatgpt-directory-rail') as HTMLElement | null;
        const preview = document.getElementById('aimd-chatgpt-directory-preview') as HTMLElement | null;
        const previousBody = document.body;
        const replacementBody = document.createElement('body');
        replacementBody.innerHTML = '<main></main>';
        document.documentElement.replaceChild(replacementBody, previousBody);
        await (controller as any).refresh();

        expect(host?.isConnected).toBe(true);
        expect(host?.parentElement).toBe(document.body);
        expect(preview?.isConnected).toBe(true);
        expect(preview?.parentElement).toBe(document.body);
        await Promise.resolve();

        expect(host?.isConnected).toBe(true);
        expect(host?.parentElement).toBe(document.body);
        expect(preview?.isConnected).toBe(true);
        expect(preview?.parentElement).toBe(document.body);

        controller.dispose();
    });

    it('keeps the rail mounted when ChatGPT replaces the body contents', async () => {
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await Promise.resolve();

        const host = document.getElementById('aimd-chatgpt-directory-rail') as HTMLElement | null;
        const preview = document.getElementById('aimd-chatgpt-directory-preview') as HTMLElement | null;
        document.body.replaceChildren(document.createElement('main'));
        await (controller as any).refresh();

        expect(host?.isConnected).toBe(true);
        expect(host?.parentElement).toBe(document.body);
        expect(preview?.isConnected).toBe(true);
        expect(preview?.parentElement).toBe(document.body);

        controller.dispose();
    });

    it('does not reattach a stale rail when another controller already owns the connected rail', async () => {
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const staleController = createDirectoryController(adapter, engine);
        const currentController = createDirectoryController(adapter, engine);

        try {
            staleController.init('light');
            await Promise.resolve();
            const staleHost = document.getElementById('aimd-chatgpt-directory-rail') as HTMLElement;

            currentController.init('light');
            await Promise.resolve();
            const currentHost = document.getElementById('aimd-chatgpt-directory-rail') as HTMLElement;

            expect(currentHost).not.toBe(staleHost);
            expect(staleHost.isConnected).toBe(false);

            await (staleController as any).refresh();

            expect(document.querySelectorAll('#aimd-chatgpt-directory-rail')).toHaveLength(1);
            expect(document.getElementById('aimd-chatgpt-directory-rail')).toBe(currentHost);
        } finally {
            staleController.dispose();
            currentController.dispose();
        }
    });

    it('does not synthesize user-round placeholders from assistant-only messages', () => {
        document.body.innerHTML = `
          <main>
            <div data-message-author-role="assistant" data-message-id="a1"></div>
            <div data-message-author-role="assistant" data-message-id="a2"></div>
            <div data-message-author-role="assistant" data-message-id="a3"></div>
          </main>
        `;
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, null);
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const items = Array.from(railRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
        expect(items).toHaveLength(0);
    });

    it('marks the round whose full group range contains the reading reference line as active', () => {
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 });
        setRoundRects({
            'user-1': [-500, -460],
            'assistant-1': [-450, 240],
            'user-2': [260, 300],
            'assistant-2': [300, 900],
        });
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, buildSnapshot());
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const active = railRoot?.querySelector<HTMLElement>('.rail__item[data-active="1"]');
        expect(active?.dataset.position).toBe('2');
    });

    it('keeps active geometry on the full DOM group when materialization exposes a toolbar anchor', () => {
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 });
        setRoundRects({
            'user-1': [-500, -460],
            'assistant-1': [-450, 240],
            'user-2': [260, 300],
            'assistant-2': [300, 900],
        });

        const toolbarAnchor1 = document.createElement('div');
        const toolbarAnchor2 = document.createElement('div');
        document.body.append(toolbarAnchor1, toolbarAnchor2);
        setRect(toolbarAnchor1, 260, 300);
        setRect(toolbarAnchor2, 900, 940);

        const adapter = new ChatGPTTestAdapter();
        const materialization = {
            read: vi.fn(() => ({
                materializationToken: 'materialization:1',
                contentToken: '1',
                entries: [
                    {
                        target: { turnId: 'round-1', assistantMessageId: 'a1' },
                        anchorElement: toolbarAnchor1,
                        messageElement: document.getElementById('assistant-1'),
                    },
                    {
                        target: { turnId: 'round-2', assistantMessageId: 'a2' },
                        anchorElement: toolbarAnchor2,
                        messageElement: document.getElementById('assistant-2'),
                    },
                ],
            })),
            subscribe: vi.fn(() => () => undefined),
            resolveElement: vi.fn(() => null),
            locate: vi.fn(async () => 'unavailable'),
        } as any;
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine, null, { materialization });

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, buildSnapshot());
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const active = railRoot?.querySelector<HTMLElement>('.rail__item[data-active="1"]');
        expect(active?.dataset.position).toBe('2');
    });

    it('marks the visible round active when ChatGPT repeats slot markers on nested turn wrappers', () => {
        document.body.innerHTML = `
          <main>
            <div id="conversation-slots">
              <div data-turn-id-container="client-created-root"></div>
              <div data-turn-id-container="u1">
                <section id="user-1" data-testid="conversation-turn-1" data-turn="user" data-turn-id="round-1" data-turn-id-container="u1">
                  <div data-message-author-role="user" data-message-id="u1"></div>
                </section>
              </div>
              <div data-turn-id-container="a1">
                <section id="assistant-1" data-testid="conversation-turn-2" data-turn="assistant" data-turn-id="assistant-round-1" data-turn-id-container="a1">
                  <div data-message-author-role="assistant" data-message-id="a1"></div>
                </section>
              </div>
              <div data-turn-id-container="u2">
                <section id="user-2" data-testid="conversation-turn-3" data-turn="user" data-turn-id="round-2" data-turn-id-container="u2">
                  <div data-message-author-role="user" data-message-id="u2"></div>
                </section>
              </div>
              <div data-turn-id-container="a2">
                <section id="assistant-2" data-testid="conversation-turn-4" data-turn="assistant" data-turn-id="assistant-round-2" data-turn-id-container="a2">
                  <div data-message-author-role="assistant" data-message-id="a2"></div>
                </section>
              </div>
            </div>
          </main>
        `;
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 });
        setRoundRects({
            'user-1': [-500, -460],
            'assistant-1': [-450, 240],
            'user-2': [260, 300],
            'assistant-2': [300, 900],
        });
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, buildSnapshot());
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const active = railRoot?.querySelector<HTMLElement>('.rail__item[data-active="1"]');
        expect(active?.dataset.position).toBe('2');
    });

    it('uses the nearest round when the reading reference line falls between group ranges', () => {
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 });
        setRoundRects({
            'user-1': [-500, -460],
            'assistant-1': [-450, 100],
            'user-2': [550, 590],
            'assistant-2': [590, 900],
        });
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, buildSnapshot());
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const active = railRoot?.querySelector<HTMLElement>('.rail__item[data-active="1"]');
        expect(active?.dataset.position).toBe('2');
    });

    it('updates active state from the window scroll fallback when the host scroll root is not the event source', async () => {
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 });
        setRoundRects({
            'user-1': [-500, -460],
            'assistant-1': [-450, 900],
            'user-2': [950, 990],
            'assistant-2': [990, 1300],
        });
        const adapter = new ChatGPTTestAdapter();
        const engine = {
            getState: vi.fn(() => buildState(buildSnapshot())),
            subscribe: vi.fn(() => () => undefined),
        } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await Promise.resolve();

        setRoundRects({
            'user-1': [-1000, -960],
            'assistant-1': [-950, 120],
            'user-2': [260, 300],
            'assistant-2': [300, 900],
        });
        window.dispatchEvent(new Event('scroll'));
        await vi.advanceTimersByTimeAsync(20);

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const active = railRoot?.querySelector<HTMLElement>('.rail__item[data-active="1"]');
        expect(active?.dataset.position).toBe('2');
        controller.dispose();
    });

    it('updates active state from the actual conversation scroll root', async () => {
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 });
        setRoundRects({
            'user-1': [-500, -460],
            'assistant-1': [-450, 900],
            'user-2': [950, 990],
            'assistant-2': [990, 1300],
        });
        const scrollRoot = document.createElement('div');
        document.body.appendChild(scrollRoot);
        const adapter = new ChatGPTTestAdapter();
        (adapter as any).getConversationScrollRoot = () => scrollRoot;
        const engine = {
            getState: vi.fn(() => buildState(buildSnapshot())),
            subscribe: vi.fn(() => () => undefined),
        } as any;
        const controller = createDirectoryController(adapter, engine);

        controller.init('light');
        await Promise.resolve();

        setRoundRects({
            'user-1': [-1000, -960],
            'assistant-1': [-950, 120],
            'user-2': [260, 300],
            'assistant-2': [300, 900],
        });
        scrollRoot.dispatchEvent(new Event('scroll'));
        await vi.advanceTimersByTimeAsync(20);

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const active = railRoot?.querySelector<HTMLElement>('.rail__item[data-active="1"]');
        expect(active?.dataset.position).toBe('2');
        controller.dispose();
    });

    it('skips active-position layout reads during viewport resize suspend and refreshes once on idle', async () => {
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 });
        setRoundRects({
            'user-1': [-500, -460],
            'assistant-1': [-450, 900],
            'user-2': [950, 990],
            'assistant-2': [990, 1300],
        });
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, buildSnapshot());
        (controller as any).render();
        (controller as any).bindGlobalScrollFallbacks();
        (controller as any).bindViewportResizeSuspend();

        setRoundRects({
            'user-1': [-1000, -960],
            'assistant-1': [-950, 120],
            'user-2': [260, 300],
            'assistant-2': [300, 900],
        });
        const rectMocks = ['user-1', 'assistant-1', 'user-2', 'assistant-2']
            .map((id) => vi.mocked((document.getElementById(id) as HTMLElement).getBoundingClientRect));
        rectMocks.forEach((mock) => mock.mockClear());

        document.documentElement.dataset.aimdViewportResizing = '1';
        window.dispatchEvent(new Event('scroll'));
        await vi.advanceTimersByTimeAsync(20);

        expect(rectMocks.reduce((sum, mock) => sum + mock.mock.calls.length, 0)).toBe(0);

        delete document.documentElement.dataset.aimdViewportResizing;
        window.dispatchEvent(new CustomEvent(AIMD_VIEWPORT_RESIZE_IDLE_EVENT));

        expect(rectMocks.reduce((sum, mock) => sum + mock.mock.calls.length, 0)).toBeGreaterThan(0);
        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const active = railRoot?.querySelector<HTMLElement>('.rail__item[data-active="1"]');
        expect(active?.dataset.position).toBe('2');
        controller.dispose();
    });

    it('does not fall back to local-position bookmark navigation when an anchor is unavailable', async () => {
        navigationMocks.scrollToBookmarkTargetWithRetry.mockResolvedValue({ ok: false });

        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, buildSnapshot());
        (controller as any).render();
        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        const items = Array.from(railRoot?.querySelectorAll<HTMLButtonElement>('.rail__item') ?? []);
        items[1]?.click();
        await Promise.resolve();
        vi.runAllTimers();

        expect(navigationMocks.scrollToBookmarkTargetWithRetry).not.toHaveBeenCalled();
    });

    it('keeps adjacent message stepping outside the directory rail surface', () => {
        buildMaterializedRoundDomWithCount(3);
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        (controller as any).ensureRail();
        setCanonicalSnapshot(adapter, buildSnapshot());
        (controller as any).render();

        const railRoot = document.getElementById('aimd-chatgpt-directory-rail')?.shadowRoot;
        expect(document.getElementById('aimd-chatgpt-directory-step-controls')).toBeNull();
        expect(railRoot?.querySelector('[data-action="directory-step-previous"]')).toBeNull();
        expect(railRoot?.querySelector('[data-action="directory-step-next"]')).toBeNull();
    });

    it('calls requestIdleCallback with window binding for Firefox-compatible rebuild scheduling', () => {
        const originalRequestIdleCallback = window.requestIdleCallback;
        const requestIdleCallback = vi.fn(function (this: unknown) {
            expect(this).toBe(window);
            return 1;
        });
        (window as any).requestIdleCallback = requestIdleCallback;
        const adapter = new ChatGPTTestAdapter();
        const engine = { subscribe: vi.fn(() => () => undefined) } as any;
        const controller = createDirectoryController(adapter, engine);

        try {
            (controller as any).scheduleFrameReconcile('test');

            expect(requestIdleCallback).toHaveBeenCalledTimes(1);
        } finally {
            (window as any).requestIdleCallback = originalRequestIdleCallback;
        }
    });
});

describe('ChatGPTDirectoryRail active following', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        document.body.innerHTML = '';
    });

    afterEach(() => {
        vi.runOnlyPendingTimers();
        vi.useRealTimers();
        document.body.innerHTML = '';
    });

    it('docks the same navigation buttons outside the centered list and keeps their click behavior', () => {
        const rail = new ChatGPTDirectoryRail('light', vi.fn());
        rail.ensureAttached();
        const previous = document.createElement('button');
        const next = document.createElement('button');
        previous.dataset.action = 'previous-message';
        next.dataset.action = 'next-message';
        previous.disabled = true;
        const onNext = vi.fn();
        next.addEventListener('click', onNext);
        rail.setNavigationControls(previous, next);
        const shell = rail.getElement().shadowRoot!.querySelector('.rail')!;
        const controls = rail.getElement().shadowRoot!.querySelector('.rail__navigation-controls')!;
        expect(shell.contains(controls)).toBe(false);
        expect(controls.firstElementChild).toBe(previous);
        expect(controls.lastElementChild).toBe(next);
        expect(previous.disabled).toBe(true);
        next.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
        next.click();
        expect(onNext).toHaveBeenCalledOnce();
        rail.dispose();
    });

    it('centers the active item by scrolling only the rail list', () => {
        const rail = new ChatGPTDirectoryRail('light', vi.fn());
        document.body.appendChild(rail.getElement());
        rail.setRounds(buildSnapshot().rounds);
        const list = rail.getElement().shadowRoot?.querySelector<HTMLElement>('.rail__list')!;
        const item = rail.getElement().shadowRoot?.querySelector<HTMLElement>('.rail__item[data-position="2"]');
        const scrollIntoView = vi.fn();
        if (item) item.scrollIntoView = scrollIntoView;
        Object.defineProperties(list, { clientHeight: { configurable: true, value: 100 }, scrollHeight: { configurable: true, value: 400 } });
        if (item) Object.defineProperties(item, { offsetTop: { configurable: true, value: 180 }, offsetHeight: { configurable: true, value: 10 } });

        rail.setActivePosition(2);

        expect(list.scrollTop).toBe(135);
        expect(scrollIntoView).not.toHaveBeenCalled();
        rail.dispose();
    });

    it('changes only the previous and next active rows without disturbing focus or scroll', () => {
        const rail = new ChatGPTDirectoryRail('light', vi.fn());
        document.body.append(rail.getElement());
        rail.setRounds(Array.from({ length: 20 }, (_, index) => ({
            ...buildSnapshot().rounds[0]!, id: `round-${index + 1}`, position: index + 1, messageId: `a${index + 1}`,
        })));
        rail.setActivePosition(1, { follow: false });
        const root = rail.getElement().shadowRoot!;
        const list = root.querySelector<HTMLElement>('.rail__list')!;
        const focused = root.querySelector<HTMLButtonElement>('[data-position="3"]')!;
        focused.focus();
        list.scrollTop = 77;
        const observer = new MutationObserver(() => undefined);
        observer.observe(list, { subtree: true, attributes: true, childList: true });
        try {
            rail.setActivePosition(2, { follow: false });
            const changes = observer.takeRecords();
            expect(changes).toHaveLength(2);
            expect(changes.map(change => (change.target as HTMLElement).dataset.position)).toEqual(['1', '2']);
            expect(root.activeElement).toBe(focused);
            expect(list.scrollTop).toBe(77);
        } finally {
            observer.disconnect();
            rail.dispose();
        }
    });

    it('follows the current position after late history supplies its previously missing row', () => {
        const rail = new ChatGPTDirectoryRail('light', vi.fn());
        document.body.append(rail.getElement());
        const list = rail.getElement().shadowRoot!.querySelector<HTMLElement>('.rail__list')!;
        Object.defineProperties(list, { clientHeight: { value: 100 }, scrollHeight: { value: 400 } });
        const top = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function () { return this.dataset.position === '2' ? 180 : 0; });
        const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(10);
        try {
            rail.setActivePosition(2);
            rail.setRounds(buildSnapshot().rounds);
            expect(list.scrollTop).toBe(135);
        } finally {
            rail.dispose();
            top.mockRestore();
            height.mockRestore();
        }
    });

    it('does not auto-scroll the rail while the user is interacting with it', () => {
        const rail = new ChatGPTDirectoryRail('light', vi.fn());
        document.body.appendChild(rail.getElement());
        rail.setRounds(buildSnapshot().rounds);
        const list = rail.getElement().shadowRoot?.querySelector<HTMLElement>('.rail__list');
        const item = rail.getElement().shadowRoot?.querySelector<HTMLElement>('.rail__item[data-position="2"]');
        Object.defineProperties(list!, { clientHeight: { configurable: true, value: 100 }, scrollHeight: { configurable: true, value: 400 } });
        if (item) Object.defineProperties(item, { offsetTop: { configurable: true, value: 180 }, offsetHeight: { configurable: true, value: 10 } });

        list?.dispatchEvent(new Event('pointerenter', { bubbles: true }));
        rail.setActivePosition(2);

        expect(list?.scrollTop).toBe(0);
        list?.dispatchEvent(new Event('pointerleave', { bubbles: true }));
        vi.advanceTimersByTime(900);
        expect(list?.scrollTop).toBe(135);
        rail.dispose();
    });

    it('does not treat its own centering scroll as a manual rail interaction', () => {
        const rail = new ChatGPTDirectoryRail('light', vi.fn());
        document.body.appendChild(rail.getElement());
        rail.setRounds(buildSnapshot().rounds);
        const root = rail.getElement().shadowRoot!;
        const list = root.querySelector<HTMLElement>('.rail__list')!;
        Object.defineProperties(list, { clientHeight: { configurable: true, value: 100 }, scrollHeight: { configurable: true, value: 400 } });
        for (const [position, top] of [[1, 60], [2, 180]] as const) {
            Object.defineProperties(root.querySelector<HTMLElement>(`.rail__item[data-position="${position}"]`)!, {
                offsetTop: { configurable: true, value: top }, offsetHeight: { configurable: true, value: 10 },
            });
        }

        rail.setActivePosition(1);
        list.dispatchEvent(new Event('scroll'));
        rail.setActivePosition(2);

        expect(list.scrollTop).toBe(135);
        rail.dispose();
    });

    it('preserves rail scroll and keyboard focus across a content redraw', () => {
        const rail = new ChatGPTDirectoryRail('light', vi.fn());
        document.body.appendChild(rail.getElement());
        const root = rail.getElement().shadowRoot!;
        rail.setRounds(buildSnapshot().rounds);
        const list = root.querySelector<HTMLElement>('.rail__list')!;
        list.scrollTop = 77;
        root.querySelector<HTMLElement>('.rail__item[data-position="2"]')?.focus();

        rail.setRounds(buildSnapshot().rounds.map((round) => ({ ...round, preview: `${round.preview} updated` })));

        expect(list.scrollTop).toBe(77);
        expect(root.activeElement?.getAttribute('data-position')).toBe('2');
        rail.dispose();
    });

    it('does not rebuild rail items when the round signature is unchanged', () => {
        const rail = new ChatGPTDirectoryRail('light', vi.fn());
        document.body.appendChild(rail.getElement());
        const root = rail.getElement().shadowRoot!;
        const list = root.querySelector<HTMLElement>('.rail__list')!;

        rail.setRounds(buildSnapshot().rounds);
        const firstItem = root.querySelector<HTMLElement>('.rail__item[data-position="1"]');
        const replaceSpy = vi.spyOn(list, 'replaceChildren');

        rail.setRounds(buildSnapshot().rounds.map((round) => ({ ...round })));

        expect(replaceSpy).not.toHaveBeenCalled();
        expect(root.querySelector<HTMLElement>('.rail__item[data-position="1"]')).toBe(firstItem);
        rail.dispose();
    });
});
