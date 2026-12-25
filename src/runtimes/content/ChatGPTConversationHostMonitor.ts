import type { ConversationDocumentRefV1, ConversationTurnV1 } from '../../contracts/conversationContent';
import type { DiscoveryHostMonitorFactsV1 } from '../../contracts/conversationDiscoveryDiagnostics';
import type { RenderedContentCompilerV2 as RenderedContentCompilerPortV2 } from '../../contracts/conversationDiscoveryV2';
import type { SiteAdapter } from '../../drivers/content/adapters/base';
import type {
    ConversationContentRepository,
    ConversationHostBatchAdmissionV1,
    ConversationHostTailEvidenceV1,
    ConversationHostTurnObservationV1,
    ConversationHostAssistantReplacementV1,
} from '../../services/content/ConversationContentRepository';
import {
    DEFAULT_RENDERED_CONTENT_POLICY_V2,
    RenderedContentCompilerV2,
    createIdentityV2,
    createRenderedParserCapabilityV2,
} from '../../services/content/RenderedContentCompilerV2';
import {
    collectChatGPTDomHostSlots,
    createChatGPTDomHostSlotLookup,
    resolveChatGPTDomRoundProjectionIdentity,
    resolveChatGPTDomRoundHostSlotId,
    type ChatGPTDomHostSlotRef,
    type ChatGPTDomRoundRef,
} from '../../drivers/content/chatgpt/domConversationDiscovery';
import type { ChatGPTHostObservationBatch, ChatGPTPageIndex } from '../../drivers/content/chatgpt/ChatGPTPageIndex';
import { hasConfigurableLinks, normalizeChatGPTReaderMarkdown } from '../../core/content/chatgptMarkdownCleanup';

export type ChatGPTConversationHostMonitorOptions = Readonly<{
    adapter: SiteAdapter;
    index: ChatGPTPageIndex;
    repository: ConversationContentRepository;
    resolveDocument: () => ConversationDocumentRefV1 | null;
    settleDelayMs?: number;
    compiler?: RenderedContentCompilerPortV2;
}>;

const DEFAULT_SETTLE_DELAY_MS = 400;
const MAX_CAPTURE_COALESCE_MS = 1_000;

/**
 * Lightweight DOM capture coordinator backed by the shared ChatGPTPageIndex.
 *
 * The official action row is the readiness signal. Mutations only dirty IDs;
 * one page-level debounce scans the mounted rounds and compiles each eligible
 * body once. Missing readiness remains pending until another real host signal
 * or an explicit page-lifecycle scan arrives.
 */
export class ChatGPTConversationHostMonitor {
    private readonly compiler: RenderedContentCompilerPortV2 | null;
    private readonly parserCapability;
    private readonly elementTokens = new WeakMap<HTMLElement, string>();
    private readonly dirtyAssistantIds = new Set<string>();
    private readonly pendingReplacements = new Map<string, ConversationHostAssistantReplacementV1>();
    private pendingTail: {
        documentKey: string;
        hostSlotId: string;
        owner: WeakSet<HTMLElement>;
        pendingAssistantMessageId?: string;
        evidence?: ConversationHostTailEvidenceV1;
    } | null = null;
    private readonly capturedAssistantIdsByDocumentKey = new Map<string, Set<string>>();
    private readonly compileRejectionCounts = new Map<string, number>();
    private readonly admissionRejectionCounts = new Map<string, number>();
    private unsubscribe: (() => void) | null = null;
    private settleTimer: ReturnType<typeof setTimeout> | null = null;
    private captureWindowStartedAt: number | null = null;
    private capturePromise: Promise<void> | null = null;
    private captureRequested = false;
    private documentFence = 0;
    private elementSequence = 0;
    private stableCaptureCount = 0;
    private globalDirty = false;
    private readonly flushWaiters = new Set<() => void>();
    private initialized = false;
    private disposed = false;
    private lastDocument: ConversationDocumentRefV1 | null = null;

    constructor(private readonly options: ChatGPTConversationHostMonitorOptions) {
        const parserAdapter = options.adapter.getMarkdownParserAdapter();
        this.compiler = options.compiler ?? (parserAdapter
            ? new RenderedContentCompilerV2({
                markdownParserAdapter: parserAdapter,
                normalizeDOM: (root) => options.adapter.normalizeDOM(root),
                isNoiseNode: (node, context) => options.adapter.isNoiseNode(node, context),
                getArtifactPlaceholder: (node) => options.adapter.getArtifactPlaceholder(node),
                cleanMarkdown: (markdown) => options.adapter.cleanMarkdown(markdown),
                collectRichBlocks: (root) => options.adapter.collectRichBlocks(root),
            })
            : null);
        this.parserCapability = parserAdapter ? createRenderedParserCapabilityV2(parserAdapter) : null;
    }

    init(): void {
        if (this.initialized || this.disposed || this.options.adapter.getPlatformId() !== 'chatgpt') return;
        this.initialized = true;
        this.lastDocument = this.options.resolveDocument();
        this.unsubscribe = this.options.index.subscribeObservations((batch) => this.observe(batch));
        const rounds = this.options.index.getSnapshot();
        if (this.lastDocument && rounds[rounds.length - 1]?.isGeneratingLocally) {
            this.observeTopology(this.lastDocument.key, collectChatGPTDomHostSlots(this.options.adapter), rounds);
        }
        if (rounds.length > 0) {
            this.globalDirty = true;
            this.scheduleCapture();
        }
    }

    notifyRouteChanged(captureCurrentSurface = false): void {
        if (!this.initialized) return;
        const nextDocument = this.options.resolveDocument();
        if (nextDocument?.key !== this.lastDocument?.key) {
            this.documentFence += 1;
            this.dirtyAssistantIds.clear();
            this.pendingReplacements.clear();
            this.pendingTail = null;
            this.globalDirty = captureCurrentSurface;
            if (this.settleTimer !== null) clearTimeout(this.settleTimer);
            this.settleTimer = null;
            this.captureWindowStartedAt = null;
        } else if (captureCurrentSurface) {
            this.globalDirty = true;
        }
        this.lastDocument = nextDocument;
        this.options.repository.bindCurrentDocument();
        if (this.globalDirty || this.dirtyAssistantIds.size > 0) this.scheduleCapture();
    }

    notifyPageShow(): void {
        if (!this.initialized) return;
        this.options.index.invalidate();
        this.options.repository.bindCurrentDocument();
        this.globalDirty = true;
        this.scheduleCapture();
    }

    async flushObserved(): Promise<void> {
        if (!this.initialized) return;
        await Promise.resolve();
        while (this.initialized && (this.settleTimer !== null || this.capturePromise !== null)) {
            await new Promise<void>((resolve) => this.flushWaiters.add(resolve));
        }
    }

    suspend(): void {
        if (!this.initialized) return;
        this.initialized = false;
        this.unsubscribe?.();
        this.unsubscribe = null;
        if (this.settleTimer !== null) clearTimeout(this.settleTimer);
        this.settleTimer = null;
        this.captureWindowStartedAt = null;
        this.documentFence += 1;
        this.capturePromise = null;
        this.captureRequested = false;
        this.dirtyAssistantIds.clear();
        this.pendingReplacements.clear();
        this.pendingTail = null;
        this.capturedAssistantIdsByDocumentKey.clear();
        this.globalDirty = false;
        this.lastDocument = null;
        for (const resolve of this.flushWaiters) resolve();
        this.flushWaiters.clear();
    }

    dispose(): void {
        this.suspend();
        this.disposed = true;
    }

    private observe(batch: ChatGPTHostObservationBatch): void {
        if (!this.initialized || batch.kinds.every((kind) => kind === 'surface')) return;
        this.options.repository.bindCurrentDocument();
        if (batch.surfaceRebased) this.pendingTail = null;
        // The local signal may follow a global stop control, so a page-wide
        // generation-start event alone misses short-lived owner evidence.
        const lifecycleRounds = batch.kinds.includes('lifecycle') ? this.options.index.getSnapshot() : null;
        const topologyChanged = batch.surfaceRebased || batch.kinds.includes('structure') || batch.kinds.includes('identity')
            || lifecycleRounds?.[lifecycleRounds.length - 1]?.isGeneratingLocally;
        const slots = topologyChanged || batch.assistantIdentityReplacements.length > 0
            ? collectChatGPTDomHostSlots(this.options.adapter) : [];
        const documentKey = this.options.resolveDocument()?.key;
        const obtained = this.options.repository.read().snapshot?.turns ?? [];
        for (const replacement of batch.assistantIdentityReplacements) {
            const pending = this.pendingReplacements.get(replacement.previousAssistantMessageId);
            this.pendingReplacements.delete(replacement.previousAssistantMessageId);
            this.dirtyAssistantIds.delete(replacement.previousAssistantMessageId);
            const previousAssistantMessageId = pending?.previousAssistantMessageId ?? replacement.previousAssistantMessageId;
            if (previousAssistantMessageId === replacement.nextAssistantMessageId) continue;
            const previous = obtained.find(turn => turn.identity.assistantMessageId === previousAssistantMessageId);
            const previousUserMessageId = previous?.identity.userMessageId
                ?? this.options.repository.readHostSlotIdentity(previousAssistantMessageId)?.userMessageId;
            const round = this.options.index.getSnapshot().find(round => round.identity.assistantMessageId === replacement.nextAssistantMessageId);
            const identity = round && resolveChatGPTDomRoundProjectionIdentity(round);
            const hostSlotId = round && resolveChatGPTDomRoundHostSlotId(round, slots);
            if (!documentKey || !previousUserMessageId || !identity?.userMessageId || !hostSlotId
                || previousUserMessageId !== identity.userMessageId) continue;
            this.pendingReplacements.set(identity.assistantMessageId, Object.freeze({
                documentKey, hostSlotId, previousAssistantMessageId,
                nextAssistantMessageId: identity.assistantMessageId,
                userMessageId: identity.userMessageId,
            }));
        }
        if (topologyChanged) {
            this.observeTopology(documentKey, slots, lifecycleRounds ?? this.options.index.getSnapshot());
        }
        if (batch.surfaceRebased || batch.assistantMessageIds.length === 0) this.globalDirty = true;
        const forceKnownCapture = batch.kinds.includes('content')
            || batch.kinds.includes('identity')
            || (batch.kinds.includes('lifecycle') && !batch.kinds.includes('structure'));
        const completedIds = new Set(batch.generationCompletedAssistantMessageIds);
        const retiredIds = new Set(batch.assistantIdentityReplacements.map(replacement => replacement.previousAssistantMessageId));
        for (const assistantMessageId of batch.assistantMessageIds) {
            const normalized = assistantMessageId.trim();
            if (
                normalized
                && !retiredIds.has(normalized)
                && (
                    forceKnownCapture
                    || completedIds.has(normalized)
                    || !this.wasCapturedForCurrentDocument(normalized)
                )
            ) {
                this.dirtyAssistantIds.add(normalized);
            }
        }
        this.scheduleCapture();
    }

    private observeTopology(
        documentKey: string | undefined,
        slots: readonly ChatGPTDomHostSlotRef[],
        rounds: readonly ChatGPTDomRoundRef[],
    ): void {
        // Preserve overlap and local generation while mounted. Body
        // compilation stays coalesced on the same PageIndex boundary.
        const tail = this.trackGeneratingTail(documentKey, slots, rounds);
        this.recordAdmission(this.options.repository.admitHostBatch([], slots.map(slot => slot.id),
            this.slotIdentities(slots), this.readHostPlacement(), [], tail));
    }

    private trackGeneratingTail(
        documentKey: string | null | undefined,
        slots: readonly ChatGPTDomHostSlotRef[],
        rounds: readonly ChatGPTDomRoundRef[],
    ): ConversationHostTailEvidenceV1 | undefined {
        const slot = slots[slots.length - 1];
        const round = rounds[rounds.length - 1];
        if (!documentKey || !slot || !round || !slot.element.contains(round.assistantMessageEl)) return;
        const pending = this.pendingTail?.documentKey === documentKey && this.pendingTail.hostSlotId === slot.id
            ? this.pendingTail : null;
        // A global stop control may be present while history is remounted.
        if (pending?.evidence) return;
        const sameOwner = pending?.owner.has(slot.element);
        if (!sameOwner && !round.isGeneratingLocally) return;
        const identity = resolveChatGPTDomRoundProjectionIdentity(round);
        const userMessageId = identity?.userMessageId;
        // Before the prompt hydrates the same mounted owner is required. Once
        // known, the exact user and slot survive an optimistic assistant ID swap.
        if (sameOwner && !userMessageId) return;
        const pendingAssistantMessageId = sameOwner ? pending?.pendingAssistantMessageId : identity?.assistantMessageId;
        const evidence = userMessageId ? {
            documentKey, hostSlotId: slot.id, userMessageId,
            ...(pendingAssistantMessageId ? { pendingAssistantMessageId } : {}),
        } : undefined;
        this.pendingTail = { documentKey, hostSlotId: slot.id, owner: new WeakSet([slot.element]), pendingAssistantMessageId, evidence };
        return evidence;
    }

    private slotIdentities(slots: readonly ChatGPTDomHostSlotRef[], successfulIds?: ReadonlySet<string>) {
        return slots.flatMap(slot => {
            const identity = slot.identity;
            if (!identity) return [];
            if (!successfulIds?.has(identity.assistantMessageId)) {
                if (this.pendingReplacements.has(identity.assistantMessageId)) return [];
                // Preserve the slot, but an optimistic ID cannot claim it:
                // the final answer may remount on a different DOM owner.
                if (slot.id === this.pendingTail?.hostSlotId) return [];
            }
            return [{ hostSlotId: slot.id, ...identity }];
        });
    }

    private scheduleCapture(): void {
        if (this.settleTimer !== null) clearTimeout(this.settleTimer);
        const quietDelay = Math.max(0, this.options.settleDelayMs ?? DEFAULT_SETTLE_DELAY_MS);
        const now = Date.now();
        this.captureWindowStartedAt ??= now;
        // Hydration may never provide a quiet window. Coalesce bursts, but
        // publish obtained messages before continued host changes starve it.
        const maxDelay = Math.max(quietDelay, Math.min(MAX_CAPTURE_COALESCE_MS, quietDelay * 4));
        const delay = Math.min(quietDelay, Math.max(0, maxDelay - (now - this.captureWindowStartedAt)));
        this.settleTimer = setTimeout(() => {
            this.settleTimer = null;
            this.captureWindowStartedAt = null;
            void this.startCapture().finally(() => this.resolveFlushWaiters());
        }, delay);
    }

    private resolveFlushWaiters(): void {
        if (this.settleTimer !== null || this.capturePromise !== null) return;
        for (const resolve of this.flushWaiters) resolve();
        this.flushWaiters.clear();
    }

    private startCapture(): Promise<void> {
        if (this.capturePromise) {
            this.captureRequested = true;
            return this.capturePromise;
        }
        const promise = this.captureMountedRounds().finally(() => {
            if (this.capturePromise !== promise) return;
            this.capturePromise = null;
            if (this.captureRequested && this.initialized) {
                this.captureRequested = false;
                this.scheduleCapture();
            }
        });
        this.capturePromise = promise;
        return promise;
    }

    private async captureMountedRounds(): Promise<void> {
        if (!this.initialized || !this.compiler || !this.parserCapability) return;
        this.stableCaptureCount += 1;
        const fence = this.documentFence;
        const revision = this.options.index.getObservationRevision();
        const documentKey = this.options.resolveDocument()?.key ?? null;
        const captureAll = this.globalDirty;
        const dirtyIds = new Set(this.dirtyAssistantIds);
        const hostSlots = collectChatGPTDomHostSlots(this.options.adapter);
        const resolveHostSlot = createChatGPTDomHostSlotLookup(hostSlots);
        const observedHostSlotOrder = hostSlots.map((slot) => slot.id);
        const hostPlacement = this.readHostPlacement();
        const rounds = this.options.index.getSnapshot();
        let tail = this.trackGeneratingTail(documentKey, hostSlots, rounds);
        const pendingTail = this.pendingTail;
        const observations: ConversationHostTurnObservationV1[] = [];
        const successfulIds = new Set<string>();
        this.globalDirty = false;

        for (const round of rounds) {
            const identity = resolveChatGPTDomRoundProjectionIdentity(round);
            if (!identity) continue;
            const assistantMessageId = identity.assistantMessageId;
            const shouldCapture = captureAll || dirtyIds.has(assistantMessageId);
            if (!shouldCapture) continue;
            const hostSlot = resolveHostSlot(round);
            if (!hostSlot) continue;
            const hostSlotId = hostSlot.id;
            const capturedOwner = hostSlot.element;

            const officialActionRow = this.options.adapter.getToolbarAnchorElement(round.assistantMessageEl);
            if (
                round.isStreaming
                || !officialActionRow?.isConnected
                || !round.assistantContentRootEl?.isConnected
            ) {
                this.dirtyAssistantIds.add(assistantMessageId);
                continue;
            }

            const observation = await this.compileRound(
                round,
                hostSlotId,
                revision,
            );
            if (
                !this.initialized
                || fence !== this.documentFence
                || documentKey !== (this.options.resolveDocument()?.key ?? null)
            ) {
                return;
            }
            if (this.ownerIdentityChanged(round, hostSlotId, capturedOwner, assistantMessageId)) {
                // A recycled owner invalidates this clone, while an ordinary
                // virtualized unmount does not invalidate obtained evidence.
                this.dirtyAssistantIds.delete(assistantMessageId);
                continue;
            }
            if (!observation) {
                this.dirtyAssistantIds.add(assistantMessageId);
                continue;
            }
            observations.push(observation);
            successfulIds.add(assistantMessageId);
            // Replay only with the completed body. Repeated streaming updates
            // and missing action rows keep the repository's topology fast path.
            if (pendingTail?.evidence && pendingTail.hostSlotId === hostSlotId
                && pendingTail.evidence.userMessageId === identity.userMessageId) tail = pendingTail.evidence;
        }

        const admission = this.options.repository.admitHostBatch(observations, observedHostSlotOrder,
            this.slotIdentities(hostSlots, successfulIds), hostPlacement,
            observations.flatMap(observation => {
                const proof = this.pendingReplacements.get(observation.turn.identity.assistantMessageId);
                return proof ? [proof] : [];
            }), tail);
        this.recordAdmission(admission);
        const admittedIds = new Set(admission.admittedAssistantMessageIds);
        for (const observation of observations) {
            const assistantMessageId = observation.turn.identity.assistantMessageId;
            if (!admittedIds.has(assistantMessageId)) {
                this.dirtyAssistantIds.add(assistantMessageId);
                continue;
            }
            this.pendingReplacements.delete(assistantMessageId);
            if (this.pendingTail === pendingTail && pendingTail?.hostSlotId === observation.hostSlotId) {
                this.pendingTail = null;
            }
            // An assistant-only capture can later regain its virtualized user
            // prompt, so only admitted complete pairs may be skipped on remount.
            if (observation.turn.identity.userMessageId) this.rememberCaptured(documentKey, assistantMessageId);
        }
        if (revision === this.options.index.getObservationRevision()) {
            for (const assistantMessageId of successfulIds) {
                if (admittedIds.has(assistantMessageId)) this.dirtyAssistantIds.delete(assistantMessageId);
            }
        } else {
            // Captured clones remain obtained evidence in this document.
            // New hydration invalidates the next pass, not unrelated bodies
            // already compiled during this pass.
            this.globalDirty = true;
            this.scheduleCapture();
        }
    }

    private wasCapturedForCurrentDocument(assistantMessageId: string): boolean {
        const documentKey = this.options.resolveDocument()?.key;
        return Boolean(documentKey && this.capturedAssistantIdsByDocumentKey.get(documentKey)?.has(assistantMessageId));
    }

    private ownerIdentityChanged(round: ChatGPTDomRoundRef, slotId: string, capturedOwner: HTMLElement | undefined, assistantId: string): boolean {
        if (round.assistantMessageEl.isConnected) {
            return this.options.adapter.getMessageId(round.assistantMessageEl) !== assistantId;
        }
        const owner = capturedOwner?.isConnected ? capturedOwner
            : collectChatGPTDomHostSlots(this.options.adapter).find(slot => slot.id === slotId)?.element;
        if (!owner?.isConnected) return false;
        const selector = this.options.adapter.getMessageSelector();
        const messages = Array.from(owner.querySelectorAll<HTMLElement>(selector));
        if (owner.matches(selector)) messages.push(owner);
        return messages.some(message => {
            if (this.options.adapter.isMessageContentAvailable?.(message) === false) return true;
            const currentId = this.options.adapter.getMessageId(message);
            return currentId !== null && currentId !== assistantId;
        });
    }

    private readHostPlacement(): 'before' | 'after' | undefined {
        const root = this.options.adapter.getConversationScrollRoot?.();
        if (!root || root.clientHeight <= 0 || root.scrollHeight <= root.clientHeight) return undefined;
        const reverse = window.getComputedStyle(root).flexDirection === 'column-reverse';
        const distanceFromLatest = reverse ? Math.abs(root.scrollTop)
            : Math.max(0, root.scrollHeight - root.clientHeight - root.scrollTop);
        // History belongs before obtained content; a newly generated reply at
        // the latest end belongs after it. This is a coarse fallback only.
        return distanceFromLatest <= root.clientHeight ? 'after' : 'before';
    }

    private recordAdmission(admission: ConversationHostBatchAdmissionV1): void {
        if (!admission.rejectionReason) return;
        const reason = admission.rejectionReason;
        this.admissionRejectionCounts.set(reason, (this.admissionRejectionCounts.get(reason) ?? 0) + 1);
    }

    private rememberCaptured(documentKey: string | null, assistantMessageId: string): void {
        if (!documentKey) return;
        let capturedIds = this.capturedAssistantIdsByDocumentKey.get(documentKey);
        if (!capturedIds) {
            capturedIds = new Set<string>();
            this.capturedAssistantIdsByDocumentKey.set(documentKey, capturedIds);
        }
        capturedIds.add(assistantMessageId);
    }

    private async compileRound(
        round: ChatGPTDomRoundRef,
        hostSlotId: string,
        captureRevision: number,
    ): Promise<ConversationHostTurnObservationV1 | null> {
        const identityParts = resolveChatGPTDomRoundProjectionIdentity(round);
        const assistantRoot = round.assistantContentRootEl;
        if (!identityParts || !assistantRoot?.isConnected) return null;
        const { turnId, userMessageId, assistantMessageId } = identityParts;

        const userContentRoot = resolveUserContentRoot(round);
        const compilerUserId = userMessageId ?? `chatgpt-user:${assistantMessageId}`;
        const identity = createIdentityV2(turnId, compilerUserId, assistantMessageId);
        if (!identity) return null;
        const result = await this.compiler!.compile({
            identity,
            userRootClone: userContentRoot.cloneNode(true) as HTMLElement,
            assistantRootClone: assistantRoot.cloneNode(true) as HTMLElement,
            userSurfaceToken: this.surfaceToken(userContentRoot, 'user', captureRevision),
            assistantSurfaceToken: this.surfaceToken(assistantRoot, 'assistant', captureRevision),
            parser: this.parserCapability!,
            policy: DEFAULT_RENDERED_CONTENT_POLICY_V2,
        });
        if (result.kind !== 'ready') {
            this.compileRejectionCounts.set(
                result.reason,
                (this.compileRejectionCounts.get(result.reason) ?? 0) + 1,
            );
            return null;
        }

        const assistantSourceMarkdown = result.assistantSourceMarkdown && hasConfigurableLinks(result.assistantSourceMarkdown)
            ? normalizeChatGPTReaderMarkdown(result.assistantSourceMarkdown, {
                stripMarkdownLinks: false,
                stripBareUrls: false,
            }) : result.assistant.markdown;
        const turn: ConversationTurnV1 = Object.freeze({
            key: `${turnId}:${assistantMessageId}`,
            ordinal: round.assistantIndex + 1,
            identity: Object.freeze({ turnId, userMessageId, assistantMessageId }),
            userText: result.user.text,
            assistantMarkdown: result.assistant.markdown,
            ...(result.assistantRichBlocks !== undefined ? { assistantRichBlocks: result.assistantRichBlocks } : {}),
            ...(assistantSourceMarkdown !== result.assistant.markdown
                ? { assistantSourceMarkdown }
                : {}),
            assistantProvenance: Object.freeze({
                authority: 'host-rendered' as const,
                fidelity: 'normalized' as const,
                producer: 'chatgpt-dom-fallback',
            }),
        });
        return Object.freeze({
            turn,
            hostSlotId,
        });
    }

    private surfaceToken(root: HTMLElement, role: 'user' | 'assistant', revision: number): string {
        let token = this.elementTokens.get(root);
        if (!token) {
            token = `chatgpt-surface:${role}:${++this.elementSequence}`;
            this.elementTokens.set(root, token);
        }
        return `${token}:revision:${revision}`;
    }

    readDiagnosticsFacts(): DiscoveryHostMonitorFactsV1 {
        return {
            stableCaptureCount: this.stableCaptureCount,
            dirtyAssistantCount: this.dirtyAssistantIds.size,
            compileRejections: Object.freeze(Object.fromEntries(this.compileRejectionCounts)),
            admissionRejections: Object.freeze(Object.fromEntries(this.admissionRejectionCounts)),
        };
    }
}

function resolveUserContentRoot(round: ChatGPTDomRoundRef): HTMLElement {
    if (round.source === 'assistant-only' || !round.userMessageEl.isConnected) {
        return document.createElement('div');
    }
    const prompt = round.userMessageEl.querySelector('.whitespace-pre-wrap');
    return prompt instanceof HTMLElement ? prompt : round.userMessageEl;
}
