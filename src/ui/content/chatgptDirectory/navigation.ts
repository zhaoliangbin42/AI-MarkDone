import type { SiteAdapter } from '../../../drivers/content/adapters/base';
import type { ScrollResult } from '../../../drivers/content/bookmarks/navigation';
import { highlightNavigationTarget } from '../../../drivers/content/conversation/highlight';
import { releaseChatGPTSendPositionRestore } from '../../../drivers/content/chatgpt/sendPositionRestoreEvents';
import {
    materializeChatGPTConversationTarget,
    getScrollBounds,
    resolveChatGPTCanonicalTarget,
    type ChatGPTCanonicalNavigationTarget,
    type ChatGPTMaterializationOptions,
} from '../../../drivers/content/chatgpt/ChatGPTConversationNavigation';
import type { ConversationSurfacePortV1 } from '../../../contracts/conversationSurface';
import type { ConversationNavigationFailureReasonV1, ConversationNavigationOptionsV1 } from '../../../contracts/conversationNavigation';

export type ChatGPTRoundPosition = {
    position: number;
    id: string | null;
    messageId: string | null;
    roundId: string | null;
    userMessageId: string | null;
    assistantMessageId: string | null;
    userPromptText: string | null;
    userPromptQuality?: 'real' | 'fallback';
    jumpAnchor: HTMLElement | null;
    userAnchor: HTMLElement | null;
    assistantRoot: HTMLElement | null;
    groupEls: HTMLElement[];
};

export type ChatGPTNavigationTarget = ChatGPTCanonicalNavigationTarget;

export type ChatGPTNavigationOptions = ChatGPTMaterializationOptions & {
    alignmentTimeoutMs?: number;
    alignmentQuietMs?: number;
    alignmentTolerancePx?: number;
    maxAlignmentAttempts?: number;
    resolvePassage?: ConversationNavigationOptionsV1['resolvePassage'];
};

type AlignmentDebugEvent = {
    stage: string;
    position: number;
    attempt: number;
    top?: number;
    delta?: number;
    aborted?: boolean;
    mutationCount?: number;
    resizeCount?: number;
};

type AlignmentResult =
    | { ok: true; anchor: HTMLElement }
    | { ok: false; message: string; reason?: ConversationNavigationFailureReasonV1 };

const DEFAULT_ALIGNMENT_TIMEOUT_MS = 900;
const DEFAULT_ALIGNMENT_QUIET_MS = 80;
const DEFAULT_ALIGNMENT_TOLERANCE_PX = 8;
const DEFAULT_MAX_ALIGNMENT_ATTEMPTS = 2;
const REMOUNT_WAIT_MS = 360;
const REMOUNT_SAMPLE_MS = 40;

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function isNavigationDebugEnabled(): boolean {
    try {
        return window.localStorage.getItem('aimd:nav-debug') === '1'
            || window.localStorage.getItem('aimd:debug') === '1';
    } catch {
        return false;
    }
}

function flushNavigationDebug(events: AlignmentDebugEvent[]): void {
    if (!events.length || !isNavigationDebugEnabled()) return;
    try {
        console.table(events);
    } catch {
        // Debug logging must never affect navigation.
    }
}

function getAnchorTop(anchor: HTMLElement): number {
    return anchor.getBoundingClientRect().top;
}

function getExpectedAnchorTop(adapter: SiteAdapter, anchor: HTMLElement, fallbackTop: number): number {
    const root = adapter.getConversationScrollRoot?.();
    if (!root?.contains(anchor)) return fallbackTop;
    const rootTop = root.getBoundingClientRect().top;
    if (!Number.isFinite(rootTop)) return fallbackTop;
    const scrollPadding = Number.parseFloat(window.getComputedStyle(root).scrollPaddingTop) || 0;
    const scrollMargin = Number.parseFloat(window.getComputedStyle(anchor).scrollMarginTop) || 0;
    return rootTop + scrollPadding + scrollMargin;
}

function scrollAnchor(anchor: HTMLElement): void {
    releaseChatGPTSendPositionRestore();
    anchor.scrollIntoView({ behavior: 'auto', block: 'start' });
}

function getAnchorForTarget(
    target: ChatGPTNavigationTarget,
    surface: ConversationSurfacePortV1,
): HTMLElement | null {
    return resolveChatGPTCanonicalTarget(surface, target)?.materialization?.jumpAnchorElement ?? null;
}

export function collectChatGPTRoundPositions(surface: ConversationSurfacePortV1): ChatGPTRoundPosition[] {
    return surface.readFrame().obtainedTurns.map(({ turn, materialization }) => {
        return {
            position: turn.ordinal,
            id: turn.identity.turnId,
            messageId: turn.identity.assistantMessageId,
            roundId: turn.identity.turnId,
            userMessageId: turn.identity.userMessageId,
            assistantMessageId: turn.identity.assistantMessageId,
            userPromptText: turn.userText,
            userPromptQuality: 'real',
            jumpAnchor: materialization?.jumpAnchorElement ?? null,
            userAnchor: materialization?.userElement ?? null,
            assistantRoot: materialization?.assistantElement ?? null,
            groupEls: materialization ? Array.from(materialization.groupElements) : [],
        };
    });
}

function getRoundViewportRange(round: ChatGPTRoundPosition): { top: number; bottom: number } | null {
    const nodes = round.groupEls.length
        ? round.groupEls
        : (round.jumpAnchor ? [round.jumpAnchor] : []);
    let top = Number.POSITIVE_INFINITY;
    let bottom = Number.NEGATIVE_INFINITY;
    const measure = (node: HTMLElement) => {
        if (!node.isConnected) return;
        const rect = node.getBoundingClientRect();
        // display:contents and hidden host markers have no viewport box.
        if (!Number.isFinite(rect.top) || !Number.isFinite(rect.bottom) || rect.bottom <= rect.top) return;
        top = Math.min(top, rect.top);
        bottom = Math.max(bottom, rect.bottom);
    };
    for (const node of nodes) measure(node);
    if (!Number.isFinite(top)) {
        for (const node of new Set([round.userAnchor, round.assistantRoot, round.jumpAnchor])) {
            if (node && !nodes.includes(node)) measure(node);
        }
    }
    if (!Number.isFinite(top) || !Number.isFinite(bottom)) return null;
    return { top, bottom };
}

export function resolveChatGPTActivePosition(
    rounds: ChatGPTRoundPosition[],
    referenceY: number,
    fallbackPosition = 0,
): number {
    if (rounds.length === 0) return 0;
    const ranges = rounds.map((round) => {
        const range = getRoundViewportRange(round);
        return range ? { position: round.position, ...range } : null;
    }).filter((range): range is { position: number; top: number; bottom: number } => range !== null);
    const visible = ranges.find((range) => range.top <= referenceY && range.bottom >= referenceY);
    if (visible) return visible.position;
    if (ranges.length > 0) {
        const getDistance = (range: { top: number; bottom: number }) => {
            if (referenceY < range.top) return range.top - referenceY;
            if (referenceY > range.bottom) return referenceY - range.bottom;
            return 0;
        };
        let nearest = ranges[0]!;
        let nearestDistance = getDistance(nearest);
        for (const range of ranges.slice(1)) {
            const distance = getDistance(range);
            if (distance < nearestDistance) {
                nearest = range;
                nearestDistance = distance;
            }
        }
        return nearest.position;
    }
    return fallbackPosition || rounds[0]?.position || 0;
}

type Landing = {
    anchor: HTMLElement;
    reply: HTMLElement;
    passage?: DOMRectReadOnly;
};

function viewportFor(adapter: SiteAdapter, element: HTMLElement): { top: number; bottom: number } {
    const root = adapter.getConversationScrollRoot?.();
    const viewport = root?.contains(element) ? root.getBoundingClientRect() : null;
    return viewport?.height ? viewport : { top: 0, bottom: window.innerHeight };
}

function isVisible(rect: DOMRectReadOnly, viewport: { top: number; bottom: number }): boolean {
    return rect.height > 0 && Math.min(rect.bottom, viewport.bottom) > Math.max(rect.top, viewport.top);
}

function isPassageVisible(rect: DOMRectReadOnly, viewport: { top: number; bottom: number }): boolean {
    const overlap = Math.min(rect.bottom, viewport.bottom) - Math.max(rect.top, viewport.top);
    return overlap > 0 && overlap >= Math.min(rect.height, viewport.bottom - viewport.top) - 1;
}

function isAtScrollLimit(adapter: SiteAdapter, anchor: HTMLElement, delta: number): boolean {
    const root = adapter.getConversationScrollRoot?.() ?? document.scrollingElement;
    if (!(root instanceof HTMLElement) || !root.contains(anchor)) return false;
    const { min, max } = getScrollBounds(root);
    return delta > 0 ? root.scrollTop >= max - 1 : root.scrollTop <= min + 1;
}

function scrollPassage(adapter: SiteAdapter, landing: Landing): void {
    const rect = landing.passage!;
    const viewport = viewportFor(adapter, landing.anchor);
    if (isPassageVisible(rect, viewport)) return;
    const top = rect.top + Math.min(rect.height, viewport.bottom - viewport.top) / 2 - (viewport.top + viewport.bottom) / 2;
    const root = adapter.getConversationScrollRoot?.();
    releaseChatGPTSendPositionRestore();
    if (!root?.contains(landing.anchor)) window.scrollBy({ top, behavior: 'auto' });
    else if (typeof root.scrollBy === 'function') root.scrollBy({ top, behavior: 'auto' });
    else root.scrollTop += top;
}

function waitForRemount(
    surface: ConversationSurfacePortV1,
    read: () => Landing | null,
    invalid: () => boolean,
    signal: AbortSignal,
    deadlineMs: number,
): Promise<Landing | null> {
    return new Promise(resolve => {
        let timer: number | undefined;
        let unsubscribe: (() => void) | undefined;
        let finished = false;
        const finish = (landing: Landing | null) => {
            if (finished) return;
            finished = true;
            window.clearTimeout(timer);
            unsubscribe?.();
            signal.removeEventListener('abort', stop);
            resolve(landing);
        };
        const stop = () => finish(null);
        const check = () => {
            if (finished) return;
            if (signal.aborted || invalid() || Date.now() >= deadlineMs) { stop(); return; }
            const landing = read();
            if (landing) { finish(landing); return; }
            window.clearTimeout(timer);
            timer = window.setTimeout(check, Math.min(REMOUNT_SAMPLE_MS, deadlineMs - Date.now()));
        };
        signal.addEventListener('abort', stop, { once: true });
        unsubscribe = surface.subscribeFrame(check);
        if (finished) unsubscribe();
        else check();
    });
}

export async function navigateChatGPTDirectoryTarget(
    adapter: SiteAdapter,
    target: ChatGPTNavigationTarget,
    options: ChatGPTNavigationOptions,
): Promise<ScrollResult & { reason?: ConversationNavigationFailureReasonV1 }> {
    const initialFrame = options.surface.readFrame();
    options = {
        ...options,
        deadlineMs: Math.min(options.deadlineMs ?? Infinity, Date.now() + Math.max(1, Math.min(15_000, options.timeoutMs ?? 15_000))),
    };
    const mounted = options.resolvePassage ? resolveChatGPTCanonicalTarget(options.surface, target) : null;
    const materialized = mounted?.materialization?.messageElement.isConnected
        ? { ok: true as const, round: mounted }
        : await materializeChatGPTConversationTarget(adapter, target, options);
    if (!materialized.ok) return materialized;
    const exactTarget: ChatGPTNavigationTarget = {
        position: materialized.round.position,
        assistantMessageId: materialized.round.assistantMessageId,
        documentKey: initialFrame.document?.key,
    };
    const conversationChanged = () => {
        const frame = options.surface.readFrame();
        return frame.document?.key !== initialFrame.document?.key || frame.projectionId !== initialFrame.projectionId;
    };
    const alignment = await alignNavigationLanding(adapter, exactTarget, options, conversationChanged);
    if (!alignment.ok) return alignment;
    if (!options.resolvePassage) {
        window.setTimeout(() => {
            if (!options.signal?.aborted && !conversationChanged()
                && alignment.anchor.isConnected && getAnchorForTarget(exactTarget, options.surface) === alignment.anchor) {
                highlightNavigationTarget(alignment.anchor);
            }
        }, 40);
    }
    return { ok: true };
}

async function alignNavigationLanding(
    adapter: SiteAdapter,
    target: ChatGPTNavigationTarget,
    options: ChatGPTNavigationOptions,
    conversationChanged: () => boolean,
): Promise<AlignmentResult> {
    const duration = options.alignmentTimeoutMs ?? DEFAULT_ALIGNMENT_TIMEOUT_MS;
    const quietMs = Math.max(16, options.alignmentQuietMs ?? DEFAULT_ALIGNMENT_QUIET_MS);
    const tolerancePx = Math.max(0, options.alignmentTolerancePx ?? DEFAULT_ALIGNMENT_TOLERANCE_PX);
    const maxAttempts = Math.max(1, options.maxAlignmentAttempts ?? DEFAULT_MAX_ALIGNMENT_ATTEMPTS);
    const deadline = options.deadlineMs ?? Infinity;
    const diagnosticsEnabled = isNavigationDebugEnabled();
    const debugEvents: AlignmentDebugEvent[] = [];
    const userInput = new AbortController();
    const abort = () => userInput.abort();
    const userEvents: Array<keyof DocumentEventMap> = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    let mutationObserver: MutationObserver | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let mutationCount = 0;
    let resizeCount = 0;
    let attempts = 0;
    let recoveryUsed = false;
    let correctedToReply = false;
    let stableMeasurements = 0;
    let lastLandingTop: number | null = null;
    let alignedCorrectionAt: number | null = null;

    const boundaryFailure = (): AlignmentResult | null => {
        if (conversationChanged() || options.signal?.reason === 'stale-target') {
            return { ok: false, message: 'Conversation changed', reason: 'stale-target' };
        }
        if (Date.now() >= deadline || options.signal?.reason === 'hydration-timeout') {
            return { ok: false, message: 'Conversation hydration timeout', reason: 'hydration-timeout' };
        }
        if (userInput.signal.aborted || options.signal?.aborted) {
            return { ok: false, message: 'Navigation cancelled', reason: 'cancelled' };
        }
        const matches = options.surface.readFrame().obtainedTurns.filter(entry => entry.turn.identity.assistantMessageId === target.assistantMessageId);
        if (matches.length > 1) return { ok: false, message: 'Navigation identity conflict', reason: 'identity-conflict' };
        return null;
    };
    const read = (): Landing | null => {
        const mounted = resolveChatGPTCanonicalTarget(options.surface, target)?.materialization;
        if (!mounted) return null;
        if (options.resolvePassage) {
            const message = mounted.messageElement;
            const passage = message.isConnected ? options.resolvePassage(message) : null;
            return passage?.root.isConnected && message.contains(passage.root)
                ? { anchor: passage.root, reply: message, passage: passage.rect }
                : null;
        }
        const anchor = mounted.jumpAnchorElement;
        return anchor.isConnected && typeof anchor.scrollIntoView === 'function'
            ? { anchor, reply: mounted.messageElement }
            : null;
    };
    const unavailable = { ok: false as const, message: 'Navigation target did not remount', reason: 'slot-missing' as const };
    const recover = (localDeadline: number) => waitForRemount(
        options.surface, read, () => Boolean(boundaryFailure()), userInput.signal,
        Math.min(localDeadline, Date.now() + REMOUNT_WAIT_MS),
    );
    const scroll = (landing: Landing, useReply = false) => {
        if (landing.passage) scrollPassage(adapter, landing);
        else if (useReply && typeof landing.reply.scrollIntoView === 'function') {
            scrollAnchor(landing.reply);
            correctedToReply = true;
        } else scrollAnchor(landing.anchor);
    };

    const initialFailure = boundaryFailure();
    if (initialFailure) return initialFailure;
    options.signal?.addEventListener('abort', abort, { once: true });
    for (const name of userEvents) document.addEventListener(name, abort, { capture: true, passive: true });
    try {
        let current = read();
        if (!current) {
            recoveryUsed = true;
            current = await recover(Math.min(deadline, Date.now() + duration));
            const failure = boundaryFailure();
            if (failure) return failure;
            if (!current) return unavailable;
        }
        scroll(current);
        attempts = 1;
        const localDeadline = Math.min(deadline, Date.now() + duration);
        let targetTop = getAnchorTop(current.anchor);
        if (diagnosticsEnabled) debugEvents.push({ stage: 'scroll', position: target.position, attempt: attempts, top: targetTop });
        if (duration <= 0) return boundaryFailure() ?? { ok: true, anchor: current.anchor };
        const initialLanding = read();
        if (initialLanding?.anchor === current.anchor && initialLanding.reply === current.reply) {
            await sleep(Math.max(0, Math.min(quietMs, localDeadline - Date.now())));
        }
        if (diagnosticsEnabled) {
            const observerRoot = adapter.getObserverContainer?.() ?? document.body;
            if (observerRoot) {
                mutationObserver = new MutationObserver(() => { mutationCount++; });
                mutationObserver.observe(observerRoot, { childList: true, subtree: true, characterData: true });
            }
            if (typeof ResizeObserver !== 'undefined') {
                resizeObserver = new ResizeObserver(() => { resizeCount++; });
                resizeObserver.observe(current.anchor);
                const root = adapter.getConversationScrollRoot?.();
                if (root) resizeObserver.observe(root);
            }
        }

        while (true) {
            const failure = boundaryFailure();
            if (failure) return failure;
            let next = read();
            if (!next || next.anchor !== current.anchor || next.reply !== current.reply) {
                if (recoveryUsed) return unavailable;
                recoveryUsed = true;
                next ??= await recover(localDeadline);
                const interrupted = boundaryFailure();
                if (interrupted) return interrupted;
                if (!next || Date.now() >= localDeadline) return unavailable;
                resizeObserver?.unobserve(current.anchor);
                current = next;
                resizeObserver?.observe(current.anchor);
                stableMeasurements = 0;
                lastLandingTop = null;
                alignedCorrectionAt = null;
                const viewport = viewportFor(adapter, current.anchor);
                const anchorAligned = Math.abs(getAnchorTop(current.anchor) - getExpectedAnchorTop(adapter, current.anchor, targetTop)) <= tolerancePx
                    && isVisible(current.anchor.getBoundingClientRect(), viewport);
                const replyVisible = current.reply.isConnected && isVisible(current.reply.getBoundingClientRect(), viewport);
                if (current.passage || (correctedToReply ? !replyVisible : !anchorAligned)) {
                    scroll(current, correctedToReply);
                    attempts++;
                }
                targetTop = getAnchorTop(current.anchor);
                if (diagnosticsEnabled) debugEvents.push({ stage: 'remounted', position: target.position, attempt: attempts, top: targetTop });
                await sleep(Math.max(0, Math.min(quietMs, localDeadline - Date.now())));
                continue;
            }
            current = next;
            const top = getAnchorTop(current.anchor);
            const delta = top - getExpectedAnchorTop(adapter, current.anchor, targetTop);
            const directory = options.source === 'directory';
            const viewport = viewportFor(adapter, current.anchor);
            const replyRect = directory && current.reply.isConnected ? current.reply.getBoundingClientRect() : null;
            const replyVisible = !directory || (replyRect !== null && isVisible(replyRect, viewport));
            const atTop = Math.abs(delta) <= tolerancePx;
            const atBoundary = directory && isAtScrollLimit(adapter, current.anchor, delta);
            const correctionExhausted = directory && attempts >= maxAttempts;
            const aligned = current.passage ? isPassageVisible(current.passage, viewport)
                : (atTop || atBoundary || correctedToReply || correctionExhausted) && replyVisible;
            if (diagnosticsEnabled) debugEvents.push({ stage: 'measure', position: target.position, attempt: attempts, top, delta, mutationCount, resizeCount });
            if (aligned) {
                const landingTop = current.passage?.top ?? replyRect?.top ?? top;
                stableMeasurements = lastLandingTop !== null && Math.abs(landingTop - lastLandingTop) <= tolerancePx
                    ? stableMeasurements + 1
                    : 1;
                lastLandingTop = landingTop;
                const verifiedAfterDelay = atTop && alignedCorrectionAt !== null && Date.now() >= localDeadline
                    && Date.now() - alignedCorrectionAt >= quietMs * 2;
                if (stableMeasurements >= 2 || verifiedAfterDelay) return { ok: true, anchor: current.anchor };
            } else {
                stableMeasurements = 0;
                lastLandingTop = null;
                alignedCorrectionAt = null;
            }
            if (Date.now() >= localDeadline) break;
            if (!aligned && attempts < maxAttempts) {
                attempts++;
                // Virtualized history can move the whole round after the initial scroll.
                // An unpainted reply shell cannot anchor the correction; its prompt can.
                scroll(current, directory && !replyVisible && (replyRect?.height ?? 0) > 0);
                if (diagnosticsEnabled) debugEvents.push({ stage: 'realign', position: target.position, attempt: attempts, top, delta, mutationCount, resizeCount });
                if (attempts === maxAttempts && read()?.anchor === current.anchor
                    && Math.abs(getAnchorTop(current.anchor) - getExpectedAnchorTop(adapter, current.anchor, targetTop)) <= tolerancePx) {
                    alignedCorrectionAt = Date.now();
                }
                // Check the new mount before waiting for an alignment sample.
                if (!current.anchor.isConnected) continue;
            }
            await sleep(Math.max(0, Math.min(quietMs, localDeadline - Date.now())));
        }
        return { ok: false, message: 'Navigation target did not stabilize' };
    } finally {
        mutationObserver?.disconnect();
        resizeObserver?.disconnect();
        for (const name of userEvents) document.removeEventListener(name, abort, { capture: true });
        options.signal?.removeEventListener('abort', abort);
        if (diagnosticsEnabled) debugEvents.push({
            stage: 'done', position: target.position, attempt: attempts,
            aborted: userInput.signal.aborted, mutationCount, resizeCount,
        });
        flushNavigationDebug(debugEvents);
    }
}
