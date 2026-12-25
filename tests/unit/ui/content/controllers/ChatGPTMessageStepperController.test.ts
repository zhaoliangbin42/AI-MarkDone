import { InputEnhancementPopover } from '@/ui/content/components/InputEnhancementPopover';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ChatGPTMessageStepperController as ProductionChatGPTMessageStepperController } from '@/ui/content/controllers/ChatGPTMessageStepperController';
import { ChatGPTConversationSearchController } from '@/ui/content/controllers/ChatGPTConversationSearchController';
import { ChatGPTDirectoryRail } from '@/ui/content/chatgptDirectory/ChatGPTDirectoryRail';
import { setLocale } from '@/ui/content/components/i18n';

const navigationMocks = vi.hoisted(() => ({
    collectChatGPTRoundPositions: vi.fn(),
    navigateChatGPTDirectoryTarget: vi.fn(async () => ({ ok: true })),
    navigate: vi.fn<(input: any, options: any) => Promise<any>>(),
    showToast: vi.fn(),
    renderToast: null as ((params: any) => void) | null,
}));

vi.mock('@/utils/toast', async importOriginal => {
    const original = await importOriginal<typeof import('@/utils/toast')>();
    navigationMocks.renderToast = original.showToast;
    return { ...original, showToast: navigationMocks.showToast };
});

vi.mock('@/ui/content/chatgptDirectory/navigation', async (importOriginal) => ({
    ...await importOriginal<typeof import('@/ui/content/chatgptDirectory/navigation')>(),
    collectChatGPTRoundPositions: navigationMocks.collectChatGPTRoundPositions,
    navigateChatGPTDirectoryTarget: navigationMocks.navigateChatGPTDirectoryTarget,
}));

let activeSurface: any;

class ChatGPTMessageStepperController extends ProductionChatGPTMessageStepperController {
    constructor(adapter: any, options: any = {}) {
        super(adapter, {
            surface: activeSurface,
            navigation: { navigate: navigationMocks.navigate, cancelActive: vi.fn() },
            onNavigationControlsReady: (previous: HTMLButtonElement, next: HTMLButtonElement, refresh: HTMLButtonElement) => document.body.append(refresh, previous, next),
            ...options,
        });
    }
}

function createRound(position: number, top: number, bottom: number) {
    const el = document.createElement('section');
    el.id = `round-${position}`;
    el.getBoundingClientRect = vi.fn(() => ({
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
    document.body.appendChild(el);
    return {
        position,
        id: `round-${position}`,
        messageId: `message-${position}`,
        roundId: `round-${position}`,
        userMessageId: `user-${position}`,
        assistantMessageId: `message-${position}`,
        userPromptText: `Prompt ${position}`,
        jumpAnchor: el,
        userAnchor: el,
        assistantRoot: el,
        groupEls: [el],
    };
}

function createNavigationTarget(position: number) {
    return {
        position,
        messageId: `message-${position}`,
        roundId: `round-${position}`,
        userMessageId: `user-${position}`,
        assistantMessageId: `message-${position}`,
        documentKey: 'chatgpt:conversation:12345678-1234-1234-1234-123456789abc',
        source: 'stepper',
    };
}

function sharedNavigationOptions() {
    return { timeoutMs: 15_000, align: 'start', signal: expect.any(AbortSignal) };
}

function setConversationUrl(): void {
    Object.defineProperty(window, 'location', {
        value: new URL('https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc'),
        configurable: true,
    });
}

async function waitForAnimationFrame(): Promise<void> {
    await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => resolve());
    });
}

describe('ChatGPTMessageStepperController', () => {
    const adapter = { getPlatformId: () => 'chatgpt' } as any;
    const controllers: ChatGPTMessageStepperController[] = [];
    let surfaceListener: (() => void) | null = null;
    let unsubscribeSurface = vi.fn();
    let surfaceDocument: any;
    const surface = {
        readFrame: () => ({
            frameToken: `frame:${surfaceDocument?.key ?? 'none'}`,
            surfaceToken: 'surface:test',
            contentKind: 'ready' as const,
            document: surfaceDocument,
            snapshot: null,
            projectionId: 'projection:test',
            contentToken: 'content:test',
            obtainedTurns: [],
            pendingSurfaces: [],
        }),
        subscribeFrame: vi.fn((listener: () => void) => {
            surfaceListener = listener;
            listener();
            return unsubscribeSurface;
        }),
        refreshSurface: vi.fn(),
        materialization: {} as any,
    };

    beforeEach(() => {
        setConversationUrl();
        navigationMocks.collectChatGPTRoundPositions.mockReset();
        navigationMocks.navigateChatGPTDirectoryTarget.mockClear();
        navigationMocks.navigate.mockReset().mockImplementation(async input => ({
            ok: true, phase: 'hydrated', resolvedBy: 'identity', target: input,
        }));
        navigationMocks.showToast.mockReset().mockImplementation(params => navigationMocks.renderToast?.(params));
        surfaceListener = null;
        unsubscribeSurface = vi.fn();
        surface.subscribeFrame.mockClear();
        surfaceDocument = {
            key: 'chatgpt:conversation:12345678-1234-1234-1234-123456789abc',
            platformId: 'chatgpt',
            identityKind: 'canonical',
            conversationId: '12345678-1234-1234-1234-123456789abc',
            canonicalUrl: 'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',
        };
        activeSurface = surface;
        navigationMocks.collectChatGPTRoundPositions.mockReturnValue([
            createRound(1, -300, -100),
            createRound(2, 180, 420),
            createRound(3, 700, 920),
        ]);
    });

    afterEach(() => {
        for (const controller of controllers.splice(0)) controller.dispose();
        document.body.innerHTML = '';
    });

    it('offers a canonical message link after a real arrow click fails through the shared port', async () => {
        navigationMocks.navigate.mockResolvedValueOnce({ ok: false, reason: 'hydration-timeout' } as any);
        const controller = new ChatGPTMessageStepperController(adapter, {
            navigation: { navigate: navigationMocks.navigate, cancelActive: vi.fn() },
        });
        controllers.push(controller);
        controller.init();
        const next = document.querySelector<HTMLButtonElement>('[data-action="next-message"]')!;
        next.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        next.click();
        await vi.waitFor(() => expect(navigationMocks.showToast).toHaveBeenCalledOnce());

        expect(navigationMocks.navigate).toHaveBeenCalledWith(expect.objectContaining({
            assistantMessageId: 'message-3', documentKey: surfaceDocument.key, source: 'stepper',
        }), expect.objectContaining({ signal: expect.any(AbortSignal) }));
        expect(navigationMocks.showToast).toHaveBeenCalledWith(expect.objectContaining({
            action: expect.objectContaining({ href: `${surfaceDocument.canonicalUrl}?messageId=message-3` }),
        }));
        expect(document.querySelector<HTMLAnchorElement>('.aimd-toast a')?.href)
            .toBe(`${surfaceDocument.canonicalUrl}?messageId=message-3`);
        expect(navigationMocks.navigateChatGPTDirectoryTarget).not.toHaveBeenCalled();
    });

    it('does not invoke a second navigation driver when the shared port is unavailable', async () => {
        const controller = new ChatGPTMessageStepperController(adapter, { navigation: null });
        controllers.push(controller);
        controller.init();
        const next = document.querySelector<HTMLButtonElement>('[data-action="next-message"]')!;
        next.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        next.click();
        await Promise.resolve();

        expect(navigationMocks.navigateChatGPTDirectoryTarget).not.toHaveBeenCalled();
        expect(navigationMocks.navigate).not.toHaveBeenCalled();
        expect(navigationMocks.showToast).toHaveBeenCalledOnce();
    });

    it.each(['cancelled', 'stale-target'])('keeps a real arrow click quiet when navigation returns %s', async reason => {
        navigationMocks.navigate.mockResolvedValueOnce({ ok: false, reason } as any);
        const controller = new ChatGPTMessageStepperController(adapter, {
            navigation: { navigate: navigationMocks.navigate, cancelActive: vi.fn() },
        });
        controllers.push(controller);
        controller.init();
        const next = document.querySelector<HTMLButtonElement>('[data-action="next-message"]')!;
        next.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        next.click();
        await Promise.resolve();
        await Promise.resolve();

        expect(navigationMocks.navigate).toHaveBeenCalledOnce();
        expect(navigationMocks.showToast).not.toHaveBeenCalled();
    });

    it('aborts the previous arrow request and suppresses its late failure after another arrow click', async () => {
        let finish!: (value: any) => void;
        navigationMocks.navigate.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
        const controller = new ChatGPTMessageStepperController(adapter, {
            navigation: { navigate: navigationMocks.navigate, cancelActive: vi.fn() },
        });
        controllers.push(controller);
        controller.init();
        const next = document.querySelector<HTMLButtonElement>('[data-action="next-message"]')!;
        next.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        next.click();
        const firstSignal = (navigationMocks.navigate.mock.calls[0] as any)[1].signal as AbortSignal;
        const previous = document.querySelector<HTMLButtonElement>('[data-action="previous-message"]')!;
        previous.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        previous.click();
        finish({ ok: false, reason: 'hydration-timeout' });
        await Promise.resolve();
        await Promise.resolve();

        expect(firstSignal?.aborted).toBe(true);
        expect(navigationMocks.navigate).toHaveBeenCalledTimes(2);
        expect(navigationMocks.showToast).not.toHaveBeenCalled();
    });

    it('does not navigate by position or offer a message link when the target has no reliable ID', async () => {
        const rounds = navigationMocks.collectChatGPTRoundPositions();
        navigationMocks.collectChatGPTRoundPositions.mockReturnValue(rounds.map((round: any) => round.position === 3
            ? { ...round, messageId: null, assistantMessageId: null } : round));
        const controller = new ChatGPTMessageStepperController(adapter);
        controllers.push(controller);
        controller.init();
        const next = document.querySelector<HTMLButtonElement>('[data-action="next-message"]')!;
        next.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        next.click();
        await Promise.resolve();

        expect(navigationMocks.navigate).not.toHaveBeenCalled();
        expect(navigationMocks.navigateChatGPTDirectoryTarget).not.toHaveBeenCalled();
        expect(navigationMocks.showToast).toHaveBeenCalledWith(expect.not.objectContaining({ action: expect.anything() }));
    });

    it('aborts an outstanding arrow navigation on disposal', async () => {
        navigationMocks.navigate.mockImplementationOnce(() => new Promise(() => undefined));
        const controller = new ChatGPTMessageStepperController(adapter);
        controllers.push(controller);
        controller.init();
        document.querySelector<HTMLButtonElement>('[data-action="next-message"]')!.click();
        const signal = navigationMocks.navigate.mock.calls[0]![1].signal as AbortSignal;
        controller.dispose();

        expect(signal.aborted).toBe(true);
    });

    it('shows the shared tooltip when a page control is hovered', async () => {
        const controller = new ChatGPTMessageStepperController(adapter);
        controllers.push(controller);
        controller.init();
        const trigger = document.querySelector<HTMLElement>('#aimd-chatgpt-message-stepper [data-action="open-bookmarks-panel"]')!;
        trigger.getBoundingClientRect = vi.fn(() => ({
            left: 100, right: 130, top: 600, bottom: 630, width: 30, height: 30,
            x: 100, y: 600, toJSON: () => ({}),
        }));

        trigger.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
        await vi.waitFor(() => {
            expect(document.querySelector('.aimd-tooltip')?.textContent).toBe(trigger.getAttribute('aria-label'));
        });
    });

    it('pins the existing action, keeps it callable when collapsed, and respects visibility preferences', async () => {
        const onOpenInputEnhancement = vi.fn();
        const controller = new ChatGPTMessageStepperController(adapter, { onOpenInputEnhancement });
        controllers.push(controller); controller.init();
        const host = document.getElementById('aimd-chatgpt-message-stepper')!;
        const trigger = host.querySelector<HTMLButtonElement>('[data-action="open-bookmarks-panel"]')!;
        trigger.dispatchEvent(new Event('pointerenter'));
        controller.setPinnedActions(['open-input-enhancement']);
        expect(host.querySelector('[data-pin]')).toBeNull();
        host.dispatchEvent(new Event('pointerleave'));
        const action = host.querySelector<HTMLButtonElement>('[data-action="open-input-enhancement"]')!;
        expect(action.closest<HTMLElement>('.aimd-chatgpt-message-stepper__slot')!.hidden).toBe(false);
        action.click(); expect(onOpenInputEnhancement).toHaveBeenCalledWith(action);
        controller.setInputEnhancementControlVisible(false);
        expect(action.closest<HTMLElement>('.aimd-chatgpt-message-stepper__slot')!.hidden).toBe(true);
        controller.setInputEnhancementControlVisible(true);
        expect(action.closest<HTMLElement>('.aimd-chatgpt-message-stepper__slot')!.hidden).toBe(false);
        expect(host.querySelectorAll('[data-action="open-input-enhancement"]')).toHaveLength(1);
    });

    it('lets Escape close input enhancement immediately after opening it through the drawer', async () => {
        const popover = new InputEnhancementPopover(async () => true);
        const controller = new ChatGPTMessageStepperController(adapter, {
            onOpenInputEnhancement: (anchor: HTMLElement) => popover.toggle(anchor),
        });
        controllers.push(controller);
        controller.init();
        try {
            const drawer = document.getElementById('aimd-chatgpt-message-stepper')!;
            drawer.querySelector<HTMLButtonElement>('[data-action="open-bookmarks-panel"]')!.focus();
            const button = drawer.querySelector<HTMLButtonElement>('[data-action="open-input-enhancement"]')!;
            button.focus();
            button.click();
            await Promise.resolve();
            const active = popover.host.shadowRoot!.activeElement;
            expect(active).toBeInstanceOf(HTMLInputElement);
            active!.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, composed:true}));
            expect(popover.host.hidden).toBe(true);
            expect(document.activeElement).toBe(drawer.querySelector('[data-action="open-bookmarks-panel"]'));
            expect(drawer.dataset.expanded).toBe('0');
        } finally { popover.dispose(); }
    });

    it('shows the effective enhancement state without changing its settings trigger or pinned node', () => {
        const onOpenInputEnhancement = vi.fn();
        const controller = new ChatGPTMessageStepperController(adapter, { onOpenInputEnhancement });
        controllers.push(controller);
        controller.setInputEnhancementEnabled(true);
        controller.init();
        controller.setPinnedActions(['open-input-enhancement']);
        const button = document.getElementById('aimd-chatgpt-message-stepper')!.querySelector<HTMLButtonElement>('[data-action="open-input-enhancement"]')!;
        expect(button.dataset.active).toBe('1');
        button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        button.click();
        expect(onOpenInputEnhancement).toHaveBeenCalledWith(button);
        controller.setInputEnhancementEnabled(false);
        expect(button.dataset.active).toBe('0');
        expect(button.closest<HTMLElement>('.aimd-chatgpt-message-stepper__slot')!.hidden).toBe(false);
    });

    it('keeps the page controls floating when ChatGPT replaces the document head', async () => {
        const controller = new ChatGPTMessageStepperController(adapter);
        controllers.push(controller); controller.init();
        const host = document.getElementById('aimd-chatgpt-message-stepper')!;
        const trigger = host.querySelector<HTMLElement>('[data-action="open-bookmarks-panel"]')!;
        controller.setPinnedActions(['open-input-enhancement']);
        trigger.dispatchEvent(new Event('pointerenter'));

        document.getElementById('aimd-chatgpt-message-stepper-style')!.remove();
        document.getElementById('aimd-chatgpt-message-stepper-tokens')!.remove();
        surfaceListener?.();
        await waitForAnimationFrame();

        expect(document.getElementById('aimd-chatgpt-message-stepper')).toBe(host);
        expect(document.getElementById('aimd-chatgpt-message-stepper-style')?.textContent)
            .toContain('position: fixed;');
        expect(document.getElementById('aimd-chatgpt-message-stepper-tokens')?.textContent)
            .toContain('.aimd-chatgpt-message-stepper[data-aimd-theme="light"]');
        expect(getComputedStyle(host).position).toBe('fixed');
        expect(host.dataset.expanded).toBe('1');
        host.dispatchEvent(new Event('pointerleave'));
        expect(host.dataset.expanded).toBe('0');
        expect(host.dataset.hasPins).toBe('1');
        expect(getComputedStyle(host).position).toBe('fixed');
    });

    it('opens on hover and focus, preserves action order, and closes with Escape or an outside pointer', async () => {
        const onOpenBookmarksPanel = vi.fn();
        const controller = new ChatGPTMessageStepperController(adapter, { onOpenBookmarksPanel });
        controllers.push(controller);
        controller.init();
        const host = document.getElementById('aimd-chatgpt-message-stepper')!;
        const trigger = host.querySelector<HTMLButtonElement>('[data-action="open-bookmarks-panel"]')!;
        const actions = host.querySelector<HTMLElement>('.aimd-chatgpt-message-stepper__actions')!;
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(actions.hasAttribute('inert')).toBe(true);
        trigger.dispatchEvent(new Event('pointerenter'));
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(actions.hasAttribute('inert')).toBe(false);
        host.dispatchEvent(new Event('pointerleave'));
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        trigger.focus();
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(actions.querySelector('[data-action="open-bookmarks-panel"]')).toBeNull();
        const bookmark = trigger;
        bookmark.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
        bookmark.click();
        expect(onOpenBookmarksPanel).toHaveBeenCalledOnce();
        trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(document.activeElement).toBe(trigger);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        trigger.click();
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(onOpenBookmarksPanel).toHaveBeenCalledTimes(2);
        trigger.dispatchEvent(new Event('pointerenter'));
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
    });

    it('returns from search to the visible drawer trigger without reopening the drawer', () => {
        const search = new ChatGPTConversationSearchController(
            { ...activeSurface, subscribeFrame: () => () => undefined },
            { navigate: navigationMocks.navigate, cancelActive: vi.fn() },
            { showSearchPreview: vi.fn(), hideSearchPreview: vi.fn() },
        );
        const controller = new ChatGPTMessageStepperController(adapter, {
            onOpenConversationSearch: (opener: HTMLElement) => search.open(opener),
        });
        controllers.push(controller);
        controller.init();
        const host = document.getElementById('aimd-chatgpt-message-stepper')!;
        const trigger = host.querySelector<HTMLButtonElement>('[data-action="open-bookmarks-panel"]')!;
        const action = host.querySelector<HTMLButtonElement>('[data-action="search-conversation"]')!;
        try {
            trigger.focus();
            action.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            action.focus();
            action.click();
            const input = document.getElementById('aimd-conversation-search')!.shadowRoot!.querySelector('input')!;
            const css = input.getRootNode().textContent ?? '';
            expect(css).not.toContain('max-height:35vh');
            expect(css).toContain('.dialog:has(.hit)');
            input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
            expect(document.activeElement === trigger).toBe(true);
            expect(trigger.getAttribute('aria-expanded')).toBe('false');
        } finally {
            search.dispose();
        }
    });

    it('allows Sticky to be pinned and hidden using page control settings', () => {
        const controller = new ChatGPTMessageStepperController(adapter); controllers.push(controller); controller.init();
        controller.setPinnedActions(['annotation-panel']);
        const host = document.querySelector('#aimd-chatgpt-message-stepper')!;
        const button = host.querySelector<HTMLButtonElement>('[data-action="annotation-panel"]')!;
        expect(button.closest<HTMLElement>('.aimd-chatgpt-message-stepper__slot')!.hidden).toBe(false);
        controller.setAnnotationPanelControlVisible(false);
        expect(button.hidden).toBe(true);
        expect(button.closest<HTMLElement>('.aimd-chatgpt-message-stepper__slot')!.hidden).toBe(true);
        controller.setAnnotationPanelControlVisible(true);
        expect(button.closest<HTMLElement>('.aimd-chatgpt-message-stepper__slot')!.hidden).toBe(false);
    });

    it('opens the unified annotation panel from the drawer and reflects its count and open state', () => {
        const toggle = vi.fn();
        const controller = new ChatGPTMessageStepperController(adapter, { onToggleAnnotationPanel: toggle });
        controllers.push(controller); controller.init();
        const host = document.getElementById('aimd-chatgpt-message-stepper')!;
        host.querySelector('[data-action="open-bookmarks-panel"]')!.dispatchEvent(new Event('pointerenter'));
        const button = host.querySelector<HTMLButtonElement>('[data-action="annotation-panel"]')!;
        button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); button.click();
        expect(button.textContent?.trim()).toBe('');
        expect(button.querySelector('svg[data-glyph="highlighter"]')).not.toBeNull();
        expect(host.querySelector('.aimd-chatgpt-message-stepper__actions button')).toBe(button);
        expect(toggle).toHaveBeenCalledOnce();
        controller.setAnnotationPanelState(true, 3);
        expect(button.getAttribute('aria-pressed')).toBe('true'); expect(button.getAttribute('aria-label')).toContain('3');
    });

    it('hands navigation controls to the directory and routes clicks around the active round', async () => {
        const onOpenBookmarksPanel = vi.fn();
        const onOpenDetachedReader = vi.fn(async () => undefined);
        const onOpenPrompts = vi.fn();
        const onOpenConversationSearch = vi.fn();
        const onRefreshMessageNavigation = vi.fn();
        const controller = new ChatGPTMessageStepperController(adapter, {
            onOpenBookmarksPanel,
            onOpenDetachedReader,
            onOpenPrompts,
            onOpenConversationSearch,
            onRefreshMessageNavigation,
        });
        controllers.push(controller);
        controller.init();

        const host = document.getElementById('aimd-chatgpt-message-stepper')!;
        const bookmarksPanel = host.querySelector<HTMLButtonElement>('[data-action="open-bookmarks-panel"]')!;
        const split = host.querySelector<HTMLButtonElement>('[data-action="open-detached-reader"]')!;
        const prompts = host.querySelector<HTMLButtonElement>('[data-action="open-prompts"]')!;
        const messageNavigation = document.querySelector<HTMLButtonElement>('[data-action="chatgpt-refresh-message-navigation"]')!;
        const previous = document.querySelector<HTMLButtonElement>('[data-action="previous-message"]')!;
        const next = document.querySelector<HTMLButtonElement>('[data-action="next-message"]')!;

        expect(host).toBeTruthy();
        expect(Array.from(host.querySelectorAll<HTMLButtonElement>('.aimd-chatgpt-message-stepper__actions button[data-action]')).map((button) => button.dataset.action)).toEqual([
            'annotation-panel',
            'toggle-page-bookmark',
            'open-detached-reader',
            'open-prompts',
            'open-input-enhancement',
            'search-conversation',
        ]);
        expect(bookmarksPanel.getAttribute('aria-label')).toBe('Settings');
        expect(bookmarksPanel.querySelector('img')?.getAttribute('alt')).toBe('AI-MarkDone');
        expect(split.getAttribute('aria-label')).toBe('Open separate reader');
        expect(prompts.getAttribute('aria-label')).toBe('Prompts');
        expect(messageNavigation.getAttribute('aria-label')).toBe('Refresh message directory');
        expect(previous.getAttribute('aria-label')).toBe('Previous message · ←');
        expect(next.getAttribute('aria-label')).toBe('Next message · →');
        expect(host.contains(previous)).toBe(false);
        expect(host.contains(next)).toBe(false);
        expect(host.contains(messageNavigation)).toBe(false);
        const style = document.getElementById('aimd-chatgpt-message-stepper-style')?.textContent ?? '';
        const tokens = document.getElementById('aimd-chatgpt-message-stepper-tokens')?.textContent ?? '';
        expect(tokens).toContain('.aimd-chatgpt-message-stepper[data-aimd-theme="light"]');
        expect(tokens).toContain('.aimd-chatgpt-message-stepper[data-aimd-theme="dark"]');
        expect(style).toContain('bottom: calc(var(--aimd-space-3) / 2);');
        expect(style).toContain('border-radius: var(--aimd-radius-full);');
        expect(style).toContain('background: var(--aimd-button-icon-hover);');
        expect(style).not.toContain('--aimd-ref-color-neutral-0');

        bookmarksPanel.click();
        expect(onOpenBookmarksPanel).toHaveBeenCalledTimes(1);
        split.click();
        await Promise.resolve();
        expect(onOpenDetachedReader).toHaveBeenCalledTimes(1);
        prompts.click();
        expect(onOpenPrompts).toHaveBeenCalledTimes(1);
        expect(onOpenPrompts).toHaveBeenCalledWith(prompts);

        const search = host.querySelector<HTMLButtonElement>('[data-action="search-conversation"]')!;
        search.dispatchEvent(new MouseEvent('pointerdown', {bubbles:true})); search.click();
        expect(onOpenConversationSearch).toHaveBeenCalledOnce();
        previous.click();
        await Promise.resolve();
        expect(navigationMocks.navigate).toHaveBeenLastCalledWith(
            createNavigationTarget(1),
            sharedNavigationOptions(),
        );

        controller.dispose();
        navigationMocks.navigate.mockClear();
        const nextController = new ChatGPTMessageStepperController(adapter);
        controllers.push(nextController);
        nextController.init();
        const nextHost = document.getElementById('aimd-chatgpt-message-stepper')!;
        const nextOnly = document.querySelector<HTMLButtonElement>('[data-action="next-message"]')!;
        nextOnly.click();
        await Promise.resolve();
        expect(navigationMocks.navigate).toHaveBeenLastCalledWith(
            createNavigationTarget(3),
            sharedNavigationOptions(),
        );
    });

    it('places Refresh above Previous and Next, retains independent visibility, and leaves the drawer free of duplicates', async () => {
        const onRefreshMessageNavigation = vi.fn(async () => undefined);
        const rail = new ChatGPTDirectoryRail('light', vi.fn());
        rail.ensureAttached();
        const controller = new ChatGPTMessageStepperController(adapter, {
            onRefreshMessageNavigation,
            onNavigationControlsReady: (previous: HTMLButtonElement, next: HTMLButtonElement, refresh: HTMLButtonElement) => rail.setNavigationControls(previous, next, refresh),
        });
        controllers.push(controller);
        try {
            controller.init();
            controller.setPinnedActions(['chatgpt-refresh-message-navigation']);
            const drawer = document.getElementById('aimd-chatgpt-message-stepper')!;
            drawer.querySelector('[data-action="open-bookmarks-panel"]')?.dispatchEvent(new MouseEvent('pointerenter'));
            expect(drawer.querySelector('[data-action="chatgpt-refresh-message-navigation"]')).toBeNull();
            expect(drawer.querySelector('[data-action="chatgpt-scroll-to-top"]')).toBeNull();

            const buttons = Array.from(rail.getElement().shadowRoot!.querySelectorAll<HTMLButtonElement>('.rail__navigation-controls button'));
            expect(buttons.map(button => button.dataset.action)).toEqual(['chatgpt-refresh-message-navigation', 'previous-message', 'next-message']);
            const css = Array.from(rail.getElement().shadowRoot!.querySelectorAll('style'), node => node.textContent).join('');
            expect(css).toMatch(/@media \(max-height: 420px\)[\s\S]*?\.rail__navigation-controls\s*\{[^}]*flex-direction: row/);
            expect(css).toContain('var(--_directory-reserve)');
            const [refresh, previous, next] = buttons;
            expect(refresh!.dataset.tooltip).toBe('Refresh message directory');

            controller.setVisible(false);
            expect([refresh!.hidden, previous!.hidden, next!.hidden]).toEqual([false, true, true]);
            refresh!.click();
            expect(onRefreshMessageNavigation).toHaveBeenCalledOnce();

            controller.setVisible(true);
            controller.setRefreshNavigationControlVisible(false);
            expect([refresh!.hidden, previous!.hidden, next!.hidden]).toEqual([true, false, false]);
            refresh!.click();
            expect(onRefreshMessageNavigation).toHaveBeenCalledOnce();
            controller.setRefreshNavigationControlVisible(true);
            expect(refresh!.hidden).toBe(false);
            controller.dispose();
            expect(rail.getElement().shadowRoot!.querySelector('.rail__navigation-controls button')).toBeNull();
        } finally {
            controller.dispose();
            rail.dispose();
        }
    });

    it('keeps page bookmarks unavailable without an id and restores them after identity promotion', async () => {
        const mounted = createRound(1, 120, 500);
        const pageDocument = {
            key: 'chatgpt:page:stepper-test',
            platformId: 'chatgpt',
            identityKind: 'page' as const,
            conversationId: null,
            canonicalUrl: 'https://chatgpt.com/',
        };
        const canonicalDocument = {
            key: 'chatgpt:conversation:conversation-stepper',
            platformId: 'chatgpt',
            identityKind: 'canonical' as const,
            conversationId: 'conversation-stepper',
            canonicalUrl: 'https://chatgpt.com/c/conversation-stepper',
        };
        const buildFrame = (documentRef: typeof pageDocument | typeof canonicalDocument) => ({
            frameToken: `frame:${documentRef.key}`,
            surfaceToken: 'surface:1',
            contentKind: 'ready' as const,
            document: documentRef,
            snapshot: null,
            projectionId: 'projection:1',
            contentToken: 'content:1',
            obtainedTurns: [{
                status: 'obtained' as const,
                turn: {
                    key: 'turn-1:assistant-1',
                    ordinal: 1,
                    identity: { turnId: 'round-1', userMessageId: 'user-1', assistantMessageId: 'message-1' },
                    userText: 'Prompt 1',
                    assistantMarkdown: 'Answer 1',
                },
                target: {
                    documentKey: documentRef.key,
                    turnId: 'round-1',
                    userMessageId: 'user-1',
                    assistantMessageId: 'message-1',
                },
                materialization: {
                    anchorElement: mounted.jumpAnchor,
                    messageElement: mounted.assistantRoot,
                    jumpAnchorElement: mounted.jumpAnchor,
                    userElement: mounted.userAnchor,
                    assistantElement: mounted.assistantRoot,
                    groupElements: mounted.groupEls,
                },
            }],
            pendingSurfaces: [],
        });
        let frame = buildFrame(pageDocument);
        const listeners = new Set<(next: any) => void>();
        const surface = {
            readFrame: () => frame,
            subscribeFrame: (listener: (next: any) => void) => {
                listeners.add(listener);
                listener(frame);
                return () => listeners.delete(listener);
            },
            refreshSurface: vi.fn(),
            materialization: {} as any,
        };
        const onTogglePageBookmark = vi.fn(async () => ({ ok: true as const, saved: true }));
        const onRefreshPageBookmarkState = vi.fn(async () => ({ ok: true as const, saved: false }));
        const controller = new ChatGPTMessageStepperController(adapter, {
            surface,
            onTogglePageBookmark,
            onRefreshPageBookmarkState,
        });
        controllers.push(controller);
        controller.init();

        const pageBookmark = document.querySelector<HTMLButtonElement>('[data-action="toggle-page-bookmark"]')!;
        expect(pageBookmark.hidden).toBe(true);
        pageBookmark.click();
        await Promise.resolve();
        expect(onTogglePageBookmark).not.toHaveBeenCalled();
        expect(onRefreshPageBookmarkState).not.toHaveBeenCalled();

        frame = buildFrame(canonicalDocument);
        listeners.forEach((listener) => listener(frame));
        await waitForAnimationFrame();
        await Promise.resolve();

        expect(pageBookmark.hidden).toBe(false);
        expect(onRefreshPageBookmarkState).toHaveBeenCalledWith(canonicalDocument.canonicalUrl);
    });

    it('refreshes every page-control label after a locale change', async () => {
        vi.stubGlobal('fetch', vi.fn(async (url: string) => {
            const locale = String(url).includes('/zh_CN/') ? 'zh_CN' : 'en';
            const messages = JSON.parse(readFileSync(resolve(process.cwd(), `public/_locales/${locale}/messages.json`), 'utf8'));
            return { ok: true, json: async () => messages } as Response;
        }));
        await setLocale('en');
        const controller = new ChatGPTMessageStepperController(adapter);
        controllers.push(controller);
        controller.init();

        await setLocale('zh_CN');

        const host = document.getElementById('aimd-chatgpt-message-stepper')!;
        expect(host.querySelector('[data-action="open-bookmarks-panel"]')?.getAttribute('aria-label')).toBe('设置');
        expect(host.querySelector('[data-action="toggle-page-bookmark"]')?.getAttribute('aria-label')).toBe('收藏当前页面');
        expect(host.querySelector('[data-action="open-detached-reader"]')?.getAttribute('aria-label')).toBe('打开独立阅读器');
        expect(host.querySelector('[data-action="open-prompts"]')?.getAttribute('aria-label')).toBe('提示词');
        expect(document.querySelector('[data-action="chatgpt-refresh-message-navigation"]')?.getAttribute('aria-label')).toBe('刷新消息目录');
        expect(document.querySelector('[data-action="previous-message"]')?.getAttribute('aria-label')).toBe('上一条消息 · ←');
        expect(document.querySelector('[data-action="next-message"]')?.getAttribute('aria-label')).toBe('下一条消息 · →');

        await setLocale('en');
        vi.unstubAllGlobals();
    });

    it('keeps boundary buttons disabled at the first and last visible rounds', async () => {
        navigationMocks.collectChatGPTRoundPositions.mockReturnValue([
            createRound(1, 120, 500),
            createRound(2, 720, 900),
        ]);
        const controller = new ChatGPTMessageStepperController(adapter);
        controllers.push(controller);
        controller.init();

        const host = document.getElementById('aimd-chatgpt-message-stepper')!;
        expect(document.querySelector<HTMLButtonElement>('[data-action="previous-message"]')?.disabled).toBe(true);
        expect(document.querySelector<HTMLButtonElement>('[data-action="next-message"]')?.disabled).toBe(false);

        navigationMocks.collectChatGPTRoundPositions.mockReturnValue([
            createRound(1, -420, -120),
            createRound(2, 120, 500),
        ]);
        window.dispatchEvent(new Event('scroll'));
        await waitForAnimationFrame();

        expect(document.querySelector<HTMLButtonElement>('[data-action="previous-message"]')?.disabled).toBe(false);
        expect(document.querySelector<HTMLButtonElement>('[data-action="next-message"]')?.disabled).toBe(true);
    });

    it('refreshes through the shared round-change subscription when a new final round appears', async () => {
        navigationMocks.collectChatGPTRoundPositions.mockReturnValue([
            createRound(1, -420, -120),
            createRound(2, 120, 500),
        ]);
        const controller = new ChatGPTMessageStepperController(adapter);
        controllers.push(controller);
        controller.init();

        const next = document.querySelector<HTMLButtonElement>('[data-action="next-message"]')!;
        expect(next.disabled).toBe(true);

        navigationMocks.collectChatGPTRoundPositions.mockReturnValue([
            createRound(1, -420, -120),
            createRound(2, 120, 500),
            createRound(3, 720, 900),
        ]);
        surfaceListener?.();
        await waitForAnimationFrame();

        expect(next.disabled).toBe(false);
        controller.dispose();
        expect(unsubscribeSurface).toHaveBeenCalledTimes(1);
    });

    it('keeps the detached Reader button available when message step buttons are hidden', async () => {
        const onOpenDetachedReader = vi.fn(async () => undefined);
        const controller = new ChatGPTMessageStepperController(adapter, { onOpenDetachedReader });
        controllers.push(controller);
        controller.init();
        controller.setVisible(false);

        const host = document.getElementById('aimd-chatgpt-message-stepper')!;
        const split = host.querySelector<HTMLButtonElement>('[data-action="open-detached-reader"]')!;
        const previous = document.querySelector<HTMLButtonElement>('[data-action="previous-message"]')!;
        const next = document.querySelector<HTMLButtonElement>('[data-action="next-message"]')!;

        expect(host.dataset.visible).toBe('1');
        expect(host.querySelector<HTMLButtonElement>('[data-action="open-bookmarks-panel"]')?.hidden).toBe(false);
        expect(split.hidden).toBe(false);
        expect(host.querySelector<HTMLButtonElement>('[data-action="open-prompts"]')?.hidden).toBe(false);
        expect(previous.hidden).toBe(true);
        expect(next.hidden).toBe(true);

        split.click();
        await Promise.resolve();
        expect(onOpenDetachedReader).toHaveBeenCalledTimes(1);

        previous.click();
        await Promise.resolve();
        expect(navigationMocks.navigate).not.toHaveBeenCalled();
    });

    it('keeps the lower-right page controls visible when no message rounds are present', async () => {
        Object.defineProperty(window, 'location', {
            value: new URL('https://chatgpt.com/'),
            configurable: true,
        });
        surfaceDocument = {
            key: 'chatgpt:page:stepper-empty',
            platformId: 'chatgpt',
            identityKind: 'page',
            conversationId: null,
            canonicalUrl: 'https://chatgpt.com/',
        };
        navigationMocks.collectChatGPTRoundPositions.mockReturnValue([]);
        const onOpenBookmarksPanel = vi.fn();
        const controller = new ChatGPTMessageStepperController(adapter, { onOpenBookmarksPanel });
        controllers.push(controller);
        controller.init();

        const host = document.getElementById('aimd-chatgpt-message-stepper')!;

        expect(host.dataset.visible).toBe('1');
        expect(host.querySelector<HTMLButtonElement>('[data-action="open-bookmarks-panel"]')?.hidden).toBe(false);
        expect(host.querySelector<HTMLButtonElement>('[data-action="toggle-page-bookmark"]')?.hidden).toBe(true);
        expect(host.querySelector<HTMLButtonElement>('[data-action="open-detached-reader"]')?.hidden).toBe(false);
        expect(host.querySelector<HTMLButtonElement>('[data-action="open-prompts"]')?.hidden).toBe(false);
        expect(document.querySelector<HTMLButtonElement>('[data-action="previous-message"]')?.hidden).toBe(false);
        expect(document.querySelector<HTMLButtonElement>('[data-action="next-message"]')?.hidden).toBe(false);
        expect(document.querySelector<HTMLButtonElement>('[data-action="previous-message"]')?.disabled).toBe(true);
        expect(document.querySelector<HTMLButtonElement>('[data-action="next-message"]')?.disabled).toBe(true);

        host.querySelector<HTMLButtonElement>('[data-action="open-bookmarks-panel"]')?.click();
        expect(onOpenBookmarksPanel).toHaveBeenCalledTimes(1);
    });

    it('uses the Runtime-bound snapshot for page identity when the visible URL has no conversation segment', async () => {
        Object.defineProperty(window, 'location', {
            value: new URL('https://chatgpt.com/workspace/shell'),
            configurable: true,
        });
        const onRefreshPageBookmarkState = vi.fn(async () => ({ ok: true as const, saved: false }));
        const controller = new ChatGPTMessageStepperController(adapter, { onRefreshPageBookmarkState });
        controllers.push(controller);

        controller.init();
        await Promise.resolve();

        const button = document.querySelector<HTMLButtonElement>('[data-action="toggle-page-bookmark"]')!;
        expect(button.hidden).toBe(false);
        expect(onRefreshPageBookmarkState).toHaveBeenCalledWith(
            'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',
        );
    });

    it('lets settings hide the page bookmark button without hiding other controls', async () => {
        const controller = new ChatGPTMessageStepperController(adapter);
        controllers.push(controller);
        controller.init();

        controller.setPageBookmarkControlVisible(false);

        const host = document.getElementById('aimd-chatgpt-message-stepper')!;
        expect(host.querySelector<HTMLButtonElement>('[data-action="toggle-page-bookmark"]')?.hidden).toBe(true);
        expect(host.querySelector<HTMLButtonElement>('[data-action="open-bookmarks-panel"]')?.hidden).toBe(false);
        expect(host.querySelector<HTMLButtonElement>('[data-action="open-detached-reader"]')?.hidden).toBe(false);
        expect(host.querySelector<HTMLButtonElement>('[data-action="open-prompts"]')?.hidden).toBe(false);
        expect(document.querySelector<HTMLButtonElement>('[data-action="previous-message"]')?.hidden).toBe(false);
        expect(document.querySelector<HTMLButtonElement>('[data-action="next-message"]')?.hidden).toBe(false);
    });

    it('lets settings hide Split View and Prompts without hiding navigation buttons', async () => {
        const controller = new ChatGPTMessageStepperController(adapter);
        controllers.push(controller);
        controller.init();

        controller.setDetachedReaderControlVisible(false);
        controller.setPromptControlVisible(false);

        const host = document.getElementById('aimd-chatgpt-message-stepper')!;
        expect(host.querySelector<HTMLButtonElement>('[data-action="open-detached-reader"]')?.hidden).toBe(true);
        expect(host.querySelector<HTMLButtonElement>('[data-action="open-prompts"]')?.hidden).toBe(true);
        expect(host.querySelector<HTMLButtonElement>('[data-action="open-bookmarks-panel"]')?.hidden).toBe(false);
        expect(host.querySelector<HTMLButtonElement>('[data-action="toggle-page-bookmark"]')?.hidden).toBe(false);
        expect(document.querySelector<HTMLButtonElement>('[data-action="previous-message"]')?.hidden).toBe(false);
        expect(document.querySelector<HTMLButtonElement>('[data-action="next-message"]')?.hidden).toBe(false);

        controller.setDetachedReaderControlVisible(true);
        controller.setPromptControlVisible(true);

        expect(host.querySelector<HTMLButtonElement>('[data-action="open-detached-reader"]')?.hidden).toBe(false);
        expect(host.querySelector<HTMLButtonElement>('[data-action="open-prompts"]')?.hidden).toBe(false);
    });

    it('toggles page bookmark state through the lower-right button', async () => {
        const onTogglePageBookmark = vi.fn(async () => ({ ok: true as const, saved: true }));
        const controller = new ChatGPTMessageStepperController(adapter, {
            onRefreshPageBookmarkState: async () => ({ ok: true, saved: false }),
            onTogglePageBookmark,
        });
        controllers.push(controller);
        controller.init();
        await Promise.resolve();

        const button = document.querySelector<HTMLButtonElement>('[data-action="toggle-page-bookmark"]')!;
        expect(button.dataset.active).toBe('0');

        button.click();
        await Promise.resolve();

        expect(onTogglePageBookmark).toHaveBeenCalledTimes(1);
        expect(onTogglePageBookmark).toHaveBeenCalledWith(
            'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',
        );
        expect(button.dataset.active).toBe('1');
        expect(button.getAttribute('aria-label')).toBe('Remove page bookmark');
    });

    it('keeps page bookmark state unknown and exposes the error when status refresh fails', async () => {
        const onRefreshPageBookmarkState = vi.fn(async () => ({
            ok: false as const,
            message: 'Extension context invalidated.',
        }));
        const controller = new ChatGPTMessageStepperController(adapter, { onRefreshPageBookmarkState });
        controllers.push(controller);
        controller.init();

        await Promise.resolve();

        const button = document.querySelector<HTMLButtonElement>('[data-action="toggle-page-bookmark"]')!;
        expect(onRefreshPageBookmarkState).toHaveBeenCalledWith(
            'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',
        );
        expect(button.dataset.active).toBe('unknown');
        expect(button.dataset.bookmarkState).toBe('error');
        expect(button.getAttribute('aria-pressed')).toBeNull();
        expect(button.dataset.tooltip).toBe('Extension context invalidated.');
    });

    it('prevents duplicate page bookmark clicks and exposes mutation failures without changing last-known state', async () => {
        let resolveToggle!: (result: { ok: false; message: string }) => void;
        const onTogglePageBookmark = vi.fn(() => new Promise<{ ok: false; message: string }>((resolve) => {
            resolveToggle = resolve;
        }));
        const controller = new ChatGPTMessageStepperController(adapter, {
            onRefreshPageBookmarkState: async () => ({ ok: true, saved: false }),
            onTogglePageBookmark,
        });
        controllers.push(controller);
        controller.init();
        await Promise.resolve();

        const button = document.querySelector<HTMLButtonElement>('[data-action="toggle-page-bookmark"]')!;
        expect(button.dataset.active).toBe('0');

        button.click();
        button.click();

        expect(onTogglePageBookmark).toHaveBeenCalledTimes(1);
        expect(onTogglePageBookmark).toHaveBeenCalledWith(
            'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',
        );
        expect(button.disabled).toBe(true);

        resolveToggle({ ok: false, message: 'Could not save bookmark.' });
        await Promise.resolve();
        await Promise.resolve();

        expect(button.disabled).toBe(false);
        expect(button.dataset.active).toBe('0');
        expect(button.dataset.bookmarkState).toBe('error');
        expect(button.dataset.tooltip).toBe('Could not save bookmark.');
        expect(document.body.querySelector<HTMLElement>('.aimd-toast')?.textContent).toContain('Could not save bookmark.');
    });

    it('ignores a page bookmark mutation result after the Runtime binds another conversation', async () => {
        let resolveToggle!: (result: { ok: true; saved: boolean }) => void;
        const onTogglePageBookmark = vi.fn(() => new Promise<{ ok: true; saved: boolean }>((resolve) => {
            resolveToggle = resolve;
        }));
        const controller = new ChatGPTMessageStepperController(adapter, {
            onRefreshPageBookmarkState: async () => ({ ok: true, saved: false }),
            onTogglePageBookmark,
        });
        controllers.push(controller);
        controller.init();
        await Promise.resolve();

        const button = document.querySelector<HTMLButtonElement>('[data-action="toggle-page-bookmark"]')!;
        button.click();

        Object.defineProperty(window, 'location', {
            value: new URL('https://chatgpt.com/c/87654321-4321-4321-4321-cba987654321'),
            configurable: true,
        });
        surfaceDocument = {
            key: 'chatgpt:conversation:87654321-4321-4321-4321-cba987654321',
            platformId: 'chatgpt',
            identityKind: 'canonical',
            conversationId: '87654321-4321-4321-4321-cba987654321',
            canonicalUrl: 'https://chatgpt.com/c/87654321-4321-4321-4321-cba987654321',
        };
        surfaceListener?.();
        await waitForAnimationFrame();
        await Promise.resolve();

        resolveToggle({ ok: true, saved: true });
        await Promise.resolve();
        await Promise.resolve();

        expect(onTogglePageBookmark).toHaveBeenCalledWith(
            'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',
        );
        expect(button.disabled).toBe(false);
        expect(button.dataset.active).toBe('0');
        expect(button.dataset.bookmarkState).toBe('unsaved');
    });

    it('uses left and right arrow keys for message navigation outside editable targets', async () => {
        const controller = new ChatGPTMessageStepperController(adapter);
        controllers.push(controller);
        controller.init();

        const event = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
        document.dispatchEvent(event);
        await Promise.resolve();

        expect(event.defaultPrevented).toBe(true);
        expect(navigationMocks.navigate).toHaveBeenCalledWith(
            createNavigationTarget(3),
            sharedNavigationOptions(),
        );
    });

    it('keeps repeated arrow-key steps aligned with the last requested target while scrolling settles', async () => {
        navigationMocks.collectChatGPTRoundPositions.mockReturnValue([
            createRound(1, -500, -260),
            createRound(2, 180, 420),
            createRound(3, 720, 960),
            createRound(4, 1180, 1420),
        ]);
        const controller = new ChatGPTMessageStepperController(adapter);
        controllers.push(controller);
        controller.init();

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
        await Promise.resolve();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
        await Promise.resolve();

        expect(navigationMocks.navigate).toHaveBeenNthCalledWith(
            1,
            createNavigationTarget(3),
            sharedNavigationOptions(),
        );
        expect(navigationMocks.navigate).toHaveBeenNthCalledWith(
            2,
            createNavigationTarget(4),
            sharedNavigationOptions(),
        );
    });

    it('does not intercept arrow keys from editable targets or modified keyboard input', async () => {
        const controller = new ChatGPTMessageStepperController(adapter);
        controllers.push(controller);
        controller.init();
        const input = document.createElement('input');
        document.body.appendChild(input);
        input.focus();

        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true, cancelable: true }));
        document.body.appendChild(Object.assign(document.createElement('div'), { contentEditable: 'true' }));
        const editable = document.body.lastElementChild as HTMLElement;
        editable.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
        await Promise.resolve();

        expect(navigationMocks.navigate).not.toHaveBeenCalled();
    });

    it('lets settings disable keyboard navigation without disabling the visible buttons', async () => {
        const controller = new ChatGPTMessageStepperController(adapter);
        controllers.push(controller);
        controller.init();
        controller.setKeyboardEnabled(false);

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
        await Promise.resolve();
        expect(navigationMocks.navigate).not.toHaveBeenCalled();

        document.querySelector<HTMLButtonElement>('[data-action="next-message"]')?.click();
        await Promise.resolve();
        expect(navigationMocks.navigate).toHaveBeenCalledWith(
            createNavigationTarget(3),
            sharedNavigationOptions(),
        );
    });

    it('lets settings hide Previous/Next without hiding Split View or disabling keyboard navigation', async () => {
        const controller = new ChatGPTMessageStepperController(adapter);
        controllers.push(controller);
        controller.init();

        expect(document.getElementById('aimd-chatgpt-message-stepper')).toBeTruthy();

        controller.setVisible(false);

        const hiddenHost = document.getElementById('aimd-chatgpt-message-stepper')!;
        expect(hiddenHost).toBeTruthy();
        expect(hiddenHost.querySelector<HTMLButtonElement>('[data-action="open-bookmarks-panel"]')?.hidden).toBe(false);
        expect(hiddenHost.querySelector<HTMLButtonElement>('[data-action="open-detached-reader"]')?.hidden).toBe(false);
        expect(hiddenHost.querySelector<HTMLButtonElement>('[data-action="open-prompts"]')?.hidden).toBe(false);
        expect(document.querySelector<HTMLButtonElement>('[data-action="previous-message"]')?.hidden).toBe(true);
        expect(document.querySelector<HTMLButtonElement>('[data-action="next-message"]')?.hidden).toBe(true);

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
        await Promise.resolve();

        expect(navigationMocks.navigate).toHaveBeenCalledWith(
            createNavigationTarget(3),
            sharedNavigationOptions(),
        );

        controller.setVisible(true);

        const visibleHost = document.getElementById('aimd-chatgpt-message-stepper')!;
        expect(document.querySelector<HTMLButtonElement>('[data-action="previous-message"]')?.hidden).toBe(false);
        expect(document.querySelector<HTMLButtonElement>('[data-action="next-message"]')?.hidden).toBe(false);
    });
});
