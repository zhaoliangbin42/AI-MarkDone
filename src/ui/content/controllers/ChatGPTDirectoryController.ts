import type { Theme } from '../../../core/types/theme';
import type { SiteAdapter } from '../../../drivers/content/adapters/base';
import type { ChatGPTConversationRound } from '../../../drivers/content/chatgpt/types';
import type { ChatGPTMessageMetadataReader } from '../../../drivers/content/chatgpt/ChatGPTMessageMetadataReader';
import type { ChatGPTDirectoryMode, ChatGPTDirectoryPromptLabelMode } from '../../../core/settings/types';
import { DEFAULT_SETTINGS, DEFAULT_CHATGPT_DIRECTORY_PREVIEW_FONT_SIZE_PX, DEFAULT_CHATGPT_DIRECTORY_PREVIEW_MAX_CHARS } from '../../../core/settings/types';
import {
    ChatGPTDirectoryRail,
    type ChatGPTDirectoryPreviewToolbarFactory, type ChatGPTDirectoryPreviewActionsFactory,
} from '../chatgptDirectory/ChatGPTDirectoryRail';
import { DIRECTORY_RECENT_ROUND_COUNT } from '../chatgptDirectory/directoryRoundGroups';
import {
    areAppearanceSnapshotsEqual,
    createAppearanceSnapshot,
    type AppearanceSnapshot,
} from '../../../style/appearance';
import { AIMD_VIEWPORT_RESIZE_IDLE_EVENT } from './ViewportResizeSuspendController';
import { subscribeLocaleChange } from '../components/i18n';
import { showConversationNavigationFailure } from '../components/conversationNavigationFeedback';
import type { ConversationNavigationPortV1 } from '../../../contracts/conversationNavigation';
import type {
    ConversationSurfaceFrameV1,
    ConversationSurfacePortV1,
} from '../../../contracts/conversationSurface';
import { ChatGPTActivePositionTracker } from './ChatGPTActivePositionTracker';
import { projectRichContentMarkdown } from '../../../services/content/richContentProjection';

type DirectoryBookmarksState = {
    refreshPositionsForUrl?: (url: string) => Promise<void>;
    isPositionBookmarked?: (url: string, position: number) => boolean;
    subscribe?: (listener: () => void) => () => void;
    resolveConversationBookmarkPositions?: (
        url: string,
        turns: readonly Readonly<{ position: number; assistantMessageId: string }>[]
    ) => ReadonlySet<number>;
};

type ChatGPTDirectoryContentOptions = {
    surface: ConversationSurfacePortV1;
    navigation?: ConversationNavigationPortV1 | null;
    activePositionTracker?: ChatGPTActivePositionTracker;
    messageMetadata?: Pick<ChatGPTMessageMetadataReader, 'readDirectoryTimes' | 'subscribe'> | null;
};

function writeDebugState(patch: Record<string, string | boolean | number | null | undefined>): void {
    try {
        if (window.localStorage.getItem('aimd:debug') !== '1') return;
        for (const [key, value] of Object.entries(patch)) {
            document.documentElement.dataset[`aimdDebug${key}`] = value == null ? '' : String(value);
        }
    } catch {
    }
}

export class ChatGPTDirectoryController {
    private adapter: SiteAdapter;
    private bookmarksState: DirectoryBookmarksState | null;
    private rail: ChatGPTDirectoryRail | null = null;
    private appearance: AppearanceSnapshot = createAppearanceSnapshot('light');
    private enabled = true;
    private displayMode: ChatGPTDirectoryMode = DEFAULT_SETTINGS.chatgptDirectory.mode;
    private promptLabelMode: ChatGPTDirectoryPromptLabelMode = 'head';
    private previewAssistant = false;
    private scale = 100;
    private previewFontSizePx = DEFAULT_CHATGPT_DIRECTORY_PREVIEW_FONT_SIZE_PX;
    private previewMaxChars = DEFAULT_CHATGPT_DIRECTORY_PREVIEW_MAX_CHARS;
    private previewToolbarFactory: ChatGPTDirectoryPreviewToolbarFactory | null = null;
    private previewActionsFactory: ChatGPTDirectoryPreviewActionsFactory | null = null;
    private navigationControls: { previous: HTMLButtonElement; next: HTMLButtonElement; refresh?: HTMLButtonElement } | null = null;
    private firstRenderedPosition = 0;
    private renderedContentToken: string | null = null;
    private directoryRoundsToken: string | null = null;
    private directoryRounds: ChatGPTConversationRound[] = [];
    private activePosition = 0;
    private rebuildTimer: number | null = null;
    private rebuildTimerKind: 'idle' | 'timeout' | null = null;
    private pendingRebuildReasons = new Set<string>();
    private unsubscribeBookmarks: (() => void) | null = null;
    private unsubscribeSurface: (() => void) | null = null;
    private unsubscribeLocale: (() => void) | null = null;
    private unsubscribeTimeline: (() => void) | null = null;
    private timelineSignature: string | null = null;
    private timelineRounds: readonly ChatGPTConversationRound[] | null = null;
    private timelineConversationId: string | null = null;
    private initialized = false;
    private viewportResizeSuspendBound = false;
    private activeLocateAbortController: AbortController | null = null;
    private readonly activePositionTracker: ChatGPTActivePositionTracker;
    private unsubscribeActivePosition: (() => void) | null = null;

    constructor(
        adapter: SiteAdapter,
        bookmarksState: DirectoryBookmarksState | null = null,
        contentOptions: ChatGPTDirectoryContentOptions,
    ) {
        this.adapter = adapter;
        this.bookmarksState = bookmarksState;
        this.surface = contentOptions.surface;
        this.navigation = contentOptions.navigation ?? null;
        this.messageMetadata = contentOptions.messageMetadata ?? null;
        this.activePositionTracker = contentOptions.activePositionTracker
            ?? new ChatGPTActivePositionTracker(this.surface);
    }

    private readonly surface: ConversationSurfacePortV1;
    private readonly navigation: ConversationNavigationPortV1 | null;
    private readonly messageMetadata: ChatGPTDirectoryContentOptions['messageMetadata'];

    init(theme: Theme): void {
        if (this.adapter.getPlatformId() !== 'chatgpt') return;
        this.setAppearance(createAppearanceSnapshot(theme, this.appearance.overrides));
        this.ensureRail();
        this.bindViewportResizeSuspend();
        if (this.initialized) {
            this.rail?.setAppearance(this.appearance);
            void this.refresh();
            return;
        }
        this.initialized = true;
        this.subscribeActivePositionTracker();
        this.bindGlobalScrollFallbacks();
        writeDebugState({ DirectoryInit: 'start' });
        this.unsubscribeSurface = this.surface.subscribeFrame((frame) => {
            this.activePositionTracker.invalidate();
            this.scheduleFrameReconcile(`surface:${frame.frameToken}`);
        });
        this.unsubscribeBookmarks = this.bookmarksState?.subscribe?.(() => {
            this.reconcile();
        }) ?? null;
        this.unsubscribeLocale = subscribeLocaleChange(() => this.reconcile());
        this.unsubscribeTimeline = this.messageMetadata?.subscribe(() => {
            if (this.displayMode !== 'grouped' || !this.enabled) return;
            this.timelineSignature = null;
            this.scheduleFrameReconcile('message-times');
        }) ?? null;
        void this.refresh();
    }

    dispose(): void {
        this.cancelActiveLocate();
        if (this.rebuildTimer !== null) {
            if (this.rebuildTimerKind === 'idle' && typeof window.cancelIdleCallback === 'function') {
                window.cancelIdleCallback(this.rebuildTimer);
            } else {
                window.clearTimeout(this.rebuildTimer);
            }
            this.rebuildTimer = null;
            this.rebuildTimerKind = null;
        }
        this.pendingRebuildReasons.clear();
        this.unsubscribeBookmarks?.();
        this.unsubscribeBookmarks = null;
        this.unsubscribeSurface?.();
        this.unsubscribeSurface = null;
        this.unsubscribeActivePosition?.();
        this.unsubscribeActivePosition = null;
        this.unbindGlobalScrollFallbacks();
        this.unsubscribeLocale?.();
        this.unsubscribeLocale = null;
        this.unsubscribeTimeline?.();
        this.unsubscribeTimeline = null;
        this.timelineSignature = null;
        this.timelineRounds = null;
        this.timelineConversationId = null;
        this.unbindViewportResizeSuspend();
        this.rail?.dispose();
        this.rail = null;
        this.renderedContentToken = null;
        this.directoryRoundsToken = null;
        this.directoryRounds = [];
        this.initialized = false;
    }

    setAppearance(snapshot: AppearanceSnapshot): void {
        if (areAppearanceSnapshotsEqual(this.appearance, snapshot)) return;
        this.appearance = snapshot;
        this.rail?.setAppearance(snapshot);
    }

    setEnabled(enabled: boolean): void {
        if (this.enabled === enabled) return;
        this.enabled = enabled;
        if (!this.initialized) return;
        if (enabled) {
            this.subscribeActivePositionTracker();
            void this.refresh();
        } else {
            this.unsubscribeActivePosition?.();
            this.unsubscribeActivePosition = null;
            this.reconcile();
        }
    }

    setDisplayMode(mode: ChatGPTDirectoryMode): void {
        if (this.displayMode === mode) return;
        this.displayMode = mode;
        this.timelineSignature = null;
        if (mode === 'grouped' && this.initialized && this.enabled) {
            const frame = this.surface.readFrame();
            this.syncDirectoryTimes(frame, this.readDirectoryRounds(frame));
        }
        this.rail?.setDisplayMode(mode);
    }

    setPromptLabelMode(mode: ChatGPTDirectoryPromptLabelMode): void {
        this.promptLabelMode = mode === 'headTail' ? 'headTail' : 'head';
        this.rail?.setPromptLabelMode(this.promptLabelMode);
    }

    setRightInsetPx(value: number): void {
        this.rail?.setRightInsetPx(value);
    }

    setPreviewAssistant(value: boolean): void {
        this.previewAssistant = value;
        this.rail?.setPreviewAssistant(value);
    }

    setScale(value: number): void { this.scale = value; this.rail?.setScale(value); }
    showSearchPreview(assistantMessageId: string, anchor: DOMRect): void {
        this.ensureRail();
        const round = this.readDirectoryRounds(this.surface.readFrame()).find(r => r.assistantMessageId === assistantMessageId);
        if (round) this.rail?.showExternalPreview(round, anchor);
        else this.rail?.hideExternalPreview();
    }
    hideSearchPreview(): void { this.rail?.hideExternalPreview(); }

    setPreviewFontSizePx(value: number): void {
        this.previewFontSizePx = value;
        this.rail?.setPreviewFontSizePx(value);
    }

    setPreviewMaxChars(value: number): void {
        this.previewMaxChars = value;
        this.rail?.setPreviewMaxChars(value);
    }

    setPreviewToolbarFactory(factory: ChatGPTDirectoryPreviewToolbarFactory | null): void {
        this.previewToolbarFactory = factory;
        this.rail?.setPreviewToolbarFactory(factory);
    }

    setPreviewActionsFactory(factory: ChatGPTDirectoryPreviewActionsFactory | null): void {
        this.previewActionsFactory = factory;
        this.rail?.setPreviewActionsFactory(factory);
    }

    private ensureRail(): void {
        if (this.rail) {
            const element = this.rail.getElement();
            if (!element.isConnected) {
                const connectedRail = document.getElementById('aimd-chatgpt-directory-rail');
                if (connectedRail && connectedRail !== element) {
                    this.rail.dispose();
                    this.rail = null;
                    this.renderedContentToken = null;
                    writeDebugState({ DirectoryHost: 'stale-disconnected' });
                    return;
                }
                this.rail.ensureAttached();
                writeDebugState({ DirectoryHost: 'reattached' });
            } else {
                this.rail.ensureAttached();
            }
            return;
        }
        this.rail = new ChatGPTDirectoryRail(this.appearance.theme, (round) => {
            void this.handleSelect(round);
        }, this.appearance.overrides);
        this.renderedContentToken = null;
        this.rail.setDisplayMode(this.displayMode);
        this.timelineSignature = null;
        this.rail.setPromptLabelMode(this.promptLabelMode);
        this.rail.setScale(this.scale);
        this.rail.setPreviewFontSizePx(this.previewFontSizePx);
        this.rail.setPreviewMaxChars(this.previewMaxChars);
        this.rail.setPreviewAssistant(this.previewAssistant);
        this.rail.setPreviewActionsFactory(this.previewActionsFactory);
        this.rail.setPreviewToolbarFactory(this.previewToolbarFactory);
        if (this.navigationControls) {
            const { previous, next, refresh } = this.navigationControls;
            this.rail.setNavigationControls(previous, next, refresh);
        }
        this.rail.ensureAttached();
        writeDebugState({ DirectoryHost: 'created' });
    }

    setNavigationControls(previous: HTMLButtonElement, next: HTMLButtonElement, refresh?: HTMLButtonElement): void {
        this.navigationControls = { previous, next, refresh };
        this.rail?.setNavigationControls(previous, next, refresh);
    }

    private async refresh(): Promise<void> {
        if (!this.reconcile()) return;
        const contentToken = this.surface.readFrame().contentToken;
        const bookmarkUrl = this.resolveBookmarkUrl();
        if (!bookmarkUrl) return;
        await (
            this.bookmarksState?.refreshPositionsForUrl?.(bookmarkUrl).catch(() => undefined)
            ?? Promise.resolve()
        );
        const currentToken = this.surface.readFrame().contentToken;
        if (currentToken === contentToken) {
            this.reconcile();
        }
    }

    private reconcile(): boolean {
        this.ensureRail();
        if (!this.rail) return false;
        // ChatGPT may replace body contents while hydrating a route. Keep the
        // fixed page-level host aligned with the same body portal used by the
        // lower-right controls before rendering the next list state.
        this.rail.ensureAttached();
        const frame = this.surface.readFrame();
        this.rail.setHistoryStatus(frame.snapshot?.historyStatus ?? 'unknown');
        const hasObtainedContent = frame.obtainedTurns.length > 0;
        if (!this.enabled || !hasObtainedContent) {
            this.firstRenderedPosition = 0;
            this.renderedContentToken = null;
            this.directoryRoundsToken = null;
            this.directoryRounds = [];
            this.rail.setRounds([]);
            this.syncDirectoryTimes(frame, []);
            writeDebugState({ DirectoryVisible: false, DirectoryReason: 'no-content' });
            return false;
        }

        this.firstRenderedPosition = frame.obtainedTurns[0]?.turn.ordinal ?? 0;
        const rounds = this.readDirectoryRounds(frame);
        const listToken = `${frame.projectionId}:${frame.contentToken ?? 'none'}`;
        if (listToken !== this.renderedContentToken) {
            this.rail.setRounds(rounds, listToken);
            this.renderedContentToken = listToken;
        }
        this.syncDirectoryTimes(frame, rounds);
        this.syncBookmarkedPositions(rounds);
        this.updateActivePosition();
        writeDebugState({
            DirectoryVisible: true,
            DirectoryReason: 'snapshot',
            DirectoryRounds: frame.obtainedTurns.length,
            DirectoryAnchors: frame.obtainedTurns.filter(entry => entry.materialization?.jumpAnchorElement instanceof HTMLElement).length,
        });
        return true;
    }

    private syncDirectoryTimes(frame: ConversationSurfaceFrameV1, rounds: readonly ChatGPTConversationRound[]): void {
        if (this.displayMode !== 'grouped' || !this.messageMetadata || !this.rail) return;
        const id = frame.document?.conversationId ?? null;
        if (this.timelineSignature !== null && this.timelineRounds === rounds && this.timelineConversationId === id) return;
        this.timelineRounds = rounds;
        this.timelineConversationId = id;
        const older = rounds.slice(0, Math.max(0, rounds.length - DIRECTORY_RECENT_ROUND_COUNT));
        const messageIds = older.flatMap(round => round.assistantMessageId ? [round.assistantMessageId] : []);
        const signature = JSON.stringify([id, messageIds]);
        if (signature === this.timelineSignature) return;
        this.timelineSignature = signature;
        const times = id && messageIds.length ? this.messageMetadata.readDirectoryTimes(id, messageIds) : new Map();
        this.rail.setRoundTimelineTimes(times);
    }

    /** @internal Synchronous test/debug entry; production is Surface-driven. */
    render(): void {
        this.reconcile();
    }

    private syncBookmarkedPositions(rounds: ChatGPTConversationRound[]): void {
        if (!this.rail) {
            return;
        }
        const url = this.resolveBookmarkUrl();
        if (!url) {
            this.rail.setBookmarkedPositions([]);
            return;
        }
        if (this.bookmarksState?.resolveConversationBookmarkPositions) {
            const positions = this.bookmarksState.resolveConversationBookmarkPositions(
                url,
                rounds.flatMap((round) => {
                    const assistantMessageId = round.assistantMessageId ?? round.messageId;
                    return assistantMessageId
                        ? [{ position: round.position, assistantMessageId }]
                        : [];
                }),
            );
            this.rail.setBookmarkedPositions(positions);
            return;
        }
        if (!this.bookmarksState?.isPositionBookmarked) {
            this.rail.setBookmarkedPositions([]);
            return;
        }
        const positions = rounds
            .filter((round) => this.bookmarksState!.isPositionBookmarked!(url, round.position))
            .map((round) => round.position);
        this.rail.setBookmarkedPositions(positions);
    }

    private handleViewportResizeIdle = () => {
        if (this.isViewportResizeSuspended()) return;
        this.updateActivePosition({ followRail: false });
    };

    private subscribeActivePositionTracker(): void {
        if (!this.enabled || this.unsubscribeActivePosition) return;
        this.unsubscribeActivePosition = this.activePositionTracker.subscribe((state) => {
            if (!this.enabled || !this.rail) return;
            this.activePosition = state.activePosition;
            this.rail.setActivePosition(state.activePosition);
        });
    }

    // Compatibility hooks retained for existing lifecycle tests. The shared
    // tracker owns the actual scroll listeners; binding this path merely
    // ensures a consumer subscription when invoked directly.
    private bindGlobalScrollFallbacks(): void {
        this.subscribeActivePositionTracker();
    }

    private unbindGlobalScrollFallbacks(): void {
        this.unsubscribeActivePosition?.();
        this.unsubscribeActivePosition = null;
    }

    private scheduleFrameReconcile(reason: string): void {
        this.pendingRebuildReasons.add(reason);
        if (this.rebuildTimer !== null) return;
        const run = () => {
            this.rebuildTimer = null;
            this.rebuildTimerKind = null;
            this.pendingRebuildReasons.clear();
            this.reconcile();
        };
        const ric = window.requestIdleCallback as ((cb: () => void, opts?: { timeout: number }) => number) | undefined;
        if (typeof ric === 'function') {
            this.rebuildTimer = ric.call(window, run, { timeout: 500 });
            this.rebuildTimerKind = 'idle';
        } else {
            this.rebuildTimer = window.setTimeout(run, 120);
            this.rebuildTimerKind = 'timeout';
        }
    }

    private bindViewportResizeSuspend(): void {
        if (this.viewportResizeSuspendBound) return;
        window.addEventListener(AIMD_VIEWPORT_RESIZE_IDLE_EVENT, this.handleViewportResizeIdle);
        this.viewportResizeSuspendBound = true;
    }

    private unbindViewportResizeSuspend(): void {
        if (!this.viewportResizeSuspendBound) return;
        window.removeEventListener(AIMD_VIEWPORT_RESIZE_IDLE_EVENT, this.handleViewportResizeIdle);
        this.viewportResizeSuspendBound = false;
    }

    private isViewportResizeSuspended(): boolean {
        return document.documentElement.dataset.aimdViewportResizing === '1';
    }

    private buildDirectoryRoundsFromFrame(frame: ConversationSurfaceFrameV1): ChatGPTConversationRound[] {
        return frame.obtainedTurns.map(({ turn }) => {
            let assistantContent = turn.assistantMarkdown;
            if (assistantContent.includes('aimd-rich:')) {
                const projected = projectRichContentMarkdown(assistantContent, turn.assistantRichBlocks ?? []);
                assistantContent = projected.status === 'ready' && 'markdown' in projected
                    ? projected.markdown : (turn.assistantRichBlocks ?? []).map(block => block.label).join('; ');
            }
            return {
                id: turn.identity.turnId,
                position: turn.ordinal,
                userPrompt: turn.userText,
                assistantContent,
                preview: turn.userText,
                messageId: turn.identity.assistantMessageId,
                userMessageId: turn.identity.userMessageId,
                assistantMessageId: turn.identity.assistantMessageId,
            };
        });
    }

    private readDirectoryRounds(frame: ConversationSurfaceFrameV1): ChatGPTConversationRound[] {
        const token = JSON.stringify([frame.document?.key ?? null, frame.projectionId, frame.contentToken]);
        if (token !== this.directoryRoundsToken) {
            this.directoryRounds = this.buildDirectoryRoundsFromFrame(frame);
            this.directoryRoundsToken = token;
        }
        return this.directoryRounds;
    }

    private updateActivePosition(options?: { followRail?: boolean }): void {
        if (!this.rail) return;
        if (this.isViewportResizeSuspended()) return;
        if (this.firstRenderedPosition === 0) {
            this.rail.setActivePosition(0, { follow: options?.followRail });
            return;
        }

        const tracked = this.activePositionTracker.refreshNow();
        const active = tracked.activePosition || this.firstRenderedPosition;
        if (active === this.activePosition && options?.followRail === undefined) return;
        this.activePosition = active;
        this.rail.setActivePosition(active, { follow: options?.followRail });
    }

    private async handleSelect(round: ChatGPTConversationRound): Promise<void> {
        this.cancelActiveLocate();
        const locateController = new AbortController();
        this.activeLocateAbortController = locateController;
        const signal = locateController.signal;
        try {
            // History can change ordinals before the scheduled rail redraw.
            const frame = this.surface.readFrame();
            const assistantMessageId = (round.assistantMessageId ?? round.messageId)?.trim();
            const matches = assistantMessageId
                ? frame.obtainedTurns.filter((candidate) => candidate.turn.identity.assistantMessageId === assistantMessageId)
                : [];
            if (matches.length !== 1) {
                this.renderedContentToken = null;
                this.reconcile();
                showConversationNavigationFailure({ ok: false, reason: matches.length > 1 ? 'identity-conflict' : 'source-unavailable' }, frame.document?.canonicalUrl ?? window.location.href);
                return;
            }
            const entry = matches[0]!;
            if (this.navigation) {
                const result = await this.navigation.navigate({
                    position: entry.turn.ordinal,
                    messageId: entry.turn.identity.assistantMessageId,
                    roundId: entry.turn.identity.turnId,
                    userMessageId: entry.turn.identity.userMessageId,
                    assistantMessageId: entry.turn.identity.assistantMessageId,
                    documentKey: entry.target.documentKey,
                    source: 'directory',
                }, { align: 'start', signal, timeoutMs: 15_000 });
                if (!result.ok && result.reason !== 'cancelled' && !signal.aborted) {
                    showConversationNavigationFailure(result, frame.document?.canonicalUrl ?? window.location.href, entry.turn.identity.assistantMessageId);
                }
                return;
            }
            if (!signal.aborted) showConversationNavigationFailure({ ok: false, reason: 'source-unavailable' }, frame.document?.canonicalUrl ?? window.location.href, entry.turn.identity.assistantMessageId);
        } catch {
            if (!signal.aborted) showConversationNavigationFailure({ ok: false, reason: 'source-unavailable' }, window.location.href);
        } finally {
            if (this.activeLocateAbortController === locateController) {
                this.activeLocateAbortController = null;
            }
        }
    }

    private cancelActiveLocate(): void {
        this.activeLocateAbortController?.abort();
        this.activeLocateAbortController = null;
    }

    private resolveBookmarkUrl(): string | null {
        const frame = this.surface.readFrame();
        if (!frame.document?.conversationId) return null;
        const url = frame.document.canonicalUrl?.trim();
        return url ? url.split('#')[0] || url : null;
    }
}
