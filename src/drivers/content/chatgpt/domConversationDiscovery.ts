import type { SiteAdapter } from '../adapters/base';
import { ChatGPTPageIndex } from './ChatGPTPageIndex';
import { resolveChatGPTActiveSurface } from './chatgptActiveSurface';

export type ChatGPTDomRoundRef = {
    id: string;
    identity: ChatGPTDomRoundIdentity;
    userRootEl: HTMLElement;
    userMessageEl: HTMLElement;
    anchorEl: HTMLElement;
    jumpAnchorEl: HTMLElement;
    assistantRootEl: HTMLElement;
    assistantMessageEl: HTMLElement;
    assistantContentRootEl: HTMLElement | null;
    groupEls: HTMLElement[];
    assistantIndex: number;
    isStreaming: boolean;
    /** Local proof survives a missing global stop control during regeneration. */
    isGeneratingLocally?: boolean;
    source: 'turn-wrapper' | 'legacy-container' | 'role-scan' | 'assistant-only';
};

export type ChatGPTDomRoundIdentity = {
    roundId: string | null;
    userMessageId: string | null;
    assistantMessageId: string | null;
    assistantTurnId: string | null;
};

export type ChatGPTResolvedDomTurnIdentity = Readonly<{
    turnId: string;
    userMessageId: string;
    assistantMessageId: string;
}>;

export type ChatGPTDomHostSlotRef = Readonly<{
    id: string;
    element: HTMLElement;
    identity: Readonly<{ userMessageId: string | null; assistantMessageId: string }> | null;
}>;

/** Resolve the one typed identity shared by host capture and materialization. */
export function resolveChatGPTDomRoundIdentity(
    round: ChatGPTDomRoundRef,
): ChatGPTResolvedDomTurnIdentity | null {
    const userMessageId = stableMessageId(round.identity.userMessageId);
    const assistantMessageId = stableMessageId(round.identity.assistantMessageId);
    if (!userMessageId || !assistantMessageId) return null;
    const turnId = stableSemanticTurnId(round, userMessageId, assistantMessageId);
    return turnId ? Object.freeze({ turnId, userMessageId, assistantMessageId }) : null;
}

/**
 * Resolve the identity available for a mounted assistant surface.
 *
 * Virtualized ChatGPT windows can keep the assistant turn mounted while its
 * preceding user turn is temporarily detached. A completed body can retain
 * its stable assistant identity; the absent prompt stays nullable until its
 * real user node remounts.
 */
export type ChatGPTDomRoundProjectionIdentity = Readonly<{
    turnId: string;
    userMessageId: string | null;
    assistantMessageId: string;
}>;

export function resolveChatGPTDomRoundProjectionIdentity(
    round: ChatGPTDomRoundRef,
): ChatGPTDomRoundProjectionIdentity | null {
    const assistantMessageId = stableMessageId(round.identity.assistantMessageId)
        || stableMessageId(round.identity.assistantTurnId);
    if (!assistantMessageId) return null;
    const userMessageId = stableMessageId(round.identity.userMessageId);
    const turnId = stableSemanticTurnId(round, userMessageId, assistantMessageId);
    return Object.freeze({ turnId, userMessageId, assistantMessageId });
}

function stableSemanticTurnId(round: ChatGPTDomRoundRef, userMessageId: string | null, assistantMessageId: string): string {
    const explicit = [round.identity.roundId, round.identity.assistantTurnId]
        .map(stableMessageId).find(Boolean);
    // Search keys are window-local display coordinates and may be reused
    // after hydration. Keep them on the DOM ref, never in semantic identity.
    return explicit || userMessageId || `chatgpt-turn:${assistantMessageId}`;
}

function stableMessageId(value: string | null | undefined): string | null {
    const id = value?.trim();
    // These are host window coordinates, including optimistic streaming IDs.
    // They cannot reserve an assistant identity in the persistent content pool.
    return id && id !== 'client-created-root' && !id.startsWith('fallback-turn-') ? id : null;
}

const ROLE_SELECTOR = '[data-message-author-role]';
const USER_ROLE_SELECTOR = '[data-message-author-role="user"]';
const TURN_ROOT_SELECTOR = '[data-turn-id-container], [data-testid^="conversation-turn-"], section[data-turn], article[data-turn], [data-turn]';
const TESTID_TURN_WRAPPER_SELECTOR = '[data-testid^="conversation-turn-"][data-turn]';
const FALLBACK_TURN_WRAPPER_SELECTOR = 'article[data-turn], section[data-turn]';
const LEGACY_TURN_CONTAINER_SELECTOR = '[data-turn-id-container]';

function readElementId(element: HTMLElement | null | undefined, attribute: string): string | null {
    const value = element?.getAttribute(attribute)?.trim();
    return value || null;
}

function readRoundId(...elements: Array<HTMLElement | null | undefined>): string | null {
    for (const element of elements) {
        const id = readElementId(element, 'data-turn-id');
        if (id) return id;
    }
    return null;
}

function readMessageId(...elements: Array<HTMLElement | null | undefined>): string | null {
    for (const element of elements) {
        const id = readElementId(element, 'data-message-id');
        if (id) return id;
    }
    return null;
}

function getDiscoveryRoot(adapter: SiteAdapter): ParentNode | null {
    return resolveChatGPTActiveSurface(adapter.getObserverContainer())?.contentRoot ?? null;
}

function listRoleNodes(root: ParentNode): HTMLElement[] {
    return Array.from(root.querySelectorAll(ROLE_SELECTOR)).filter(
        (node): node is HTMLElement => node instanceof HTMLElement,
    );
}

function listTurnWrappers(root: ParentNode): HTMLElement[] {
    const testIdTurns = Array.from(root.querySelectorAll(TESTID_TURN_WRAPPER_SELECTOR)).filter(
        (node): node is HTMLElement => node instanceof HTMLElement && rootContains(root, node),
    );
    if (testIdTurns.length > 0) return filterTopLevelTurns(testIdTurns);

    const fallbackTurns = Array.from(root.querySelectorAll(FALLBACK_TURN_WRAPPER_SELECTOR)).filter(
        (node): node is HTMLElement => node instanceof HTMLElement && rootContains(root, node),
    );
    return filterTopLevelTurns(fallbackTurns);
}

function listLegacyTurnContainers(root: ParentNode): HTMLElement[] {
    return Array.from(root.querySelectorAll(LEGACY_TURN_CONTAINER_SELECTOR)).filter(
        (node): node is HTMLElement => node instanceof HTMLElement && rootContains(root, node),
    );
}

export function collectChatGPTDomTurnSlots(adapter: SiteAdapter): HTMLElement[] {
    const root = getDiscoveryRoot(adapter);
    if (!root) return [];
    const containers = listLegacyTurnContainers(root);
    const groups = new Map<HTMLElement, HTMLElement[]>();
    for (const container of containers) {
        const parent = container.parentElement;
        if (!parent || !rootContains(root, parent)) continue;
        const group = groups.get(parent);
        if (group) group.push(container);
        else groups.set(parent, [container]);
    }
    const legacySlots = Array.from(groups.values()).sort((left, right) => right.length - left.length)[0] ?? [];
    const currentSlots = Array.from(root.querySelectorAll<HTMLElement>('[data-turn-key]')).filter((slot) => (
        !slot.parentElement?.closest('[data-turn-key], [data-turn-id-container]')
    ));
    return [...legacySlots, ...currentSlots].sort((left, right) => (
        left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
    ));
}

/** Read the host's outer display-slot topology without retaining DOM state. */
export function collectChatGPTDomHostSlots(adapter: SiteAdapter): readonly ChatGPTDomHostSlotRef[] {
    const seen = new Set<string>();
    const slots: ChatGPTDomHostSlotRef[] = [];
    for (const element of collectChatGPTDomTurnSlots(adapter)) {
        const identity = readOwnerMessageIdentity(element);
        const id = [readElementId(element, 'data-turn-id-container'), readElementId(element, 'data-turn-key')]
            .find(value => value && value !== 'client-created-root' && !value.startsWith('fallback-turn-'))
            || (identity ? `chatgpt-message-slot:${identity.userMessageId || identity.assistantMessageId}` : null);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        slots.push(Object.freeze({ id, element, identity }));
    }
    return Object.freeze(slots);
}

function readOwnerMessageIdentity(owner: HTMLElement): ChatGPTDomHostSlotRef['identity'] {
    const ids = { user: new Set<string>(), assistant: new Set<string>() };
    const selector = '[data-message-author-role], [data-chatgpt-search-unit-key]';
    const nodes = Array.from(owner.querySelectorAll<HTMLElement>(selector));
    if (owner.matches(selector)) nodes.push(owner);
    for (const node of nodes) {
        const role = node.getAttribute('data-message-author-role')
            || node.getAttribute('data-chatgpt-search-unit-key')?.split(':').pop();
        if (role !== 'user' && role !== 'assistant') continue;
        const tokens = ['data-message-id', 'data-chatgpt-search-message-ids']
            .flatMap(attribute => readElementId(node, attribute)?.split(/\s+/) ?? []);
        if (!tokens.length || new Set(tokens).size !== 1) return null;
        const id = stableMessageId(tokens[0]);
        if (id) ids[role].add(id);
    }
    if (ids.user.size > 1 || ids.assistant.size > 1) return null;
    // Only this owner's exact role nodes prove a logical position. A nearby
    // prompt or a window-local display number cannot establish ownership.
    const assistantMessageId = [...ids.assistant][0];
    return assistantMessageId ? Object.freeze({ userMessageId: [...ids.user][0] || null, assistantMessageId }) : null;
}

/** Bind one mounted round to the exact outer slot that currently contains it. */
export function resolveChatGPTDomRoundHostSlotId(
    round: ChatGPTDomRoundRef,
    slots: readonly ChatGPTDomHostSlotRef[],
): string | null {
    return createChatGPTDomHostSlotLookup(slots)(round)?.id ?? null;
}

/** Index this captured slot list once; callers still verify live owner identity after awaits. */
export function createChatGPTDomHostSlotLookup(
    slots: readonly ChatGPTDomHostSlotRef[],
): (round: ChatGPTDomRoundRef) => ChatGPTDomHostSlotRef | null {
    const slotsByElement = new Map(slots.map(slot => [slot.element, slot]));
    return round => {
        let current: HTMLElement | null = round.assistantRootEl;
        while (current) {
            const slot = slotsByElement.get(current);
            if (slot) return slot;
            current = current.parentElement;
        }
        return null;
    };
}

function rootContains(root: ParentNode, node: Node): boolean {
    return root === document || (root instanceof Node && root.contains(node));
}

function findPersistentTurnSlot(element: HTMLElement): HTMLElement | null {
    let nearestMarkedAncestor: HTMLElement | null = null;
    let current: HTMLElement | null = element;
    while (current) {
        if (current.matches(LEGACY_TURN_CONTAINER_SELECTOR)) {
            nearestMarkedAncestor ??= current;
            const previous = current.previousElementSibling;
            const next = current.nextElementSibling;
            if (
                previous?.matches(LEGACY_TURN_CONTAINER_SELECTOR)
                || next?.matches(LEGACY_TURN_CONTAINER_SELECTOR)
            ) {
                return current;
            }
        }
        current = current.parentElement;
    }
    return nearestMarkedAncestor;
}

type ConversationAdjacency = (previous: HTMLElement, next: HTMLElement) => boolean;
type StreamingState = (messageElement: HTMLElement) => boolean;

function createConversationAdjacency(): ConversationAdjacency {
    const childIndices = new WeakMap<HTMLElement, Map<Element, number>>();
    const listItems = new WeakMap<HTMLElement, { parent: HTMLElement; index: number } | null>();
    const childIndex = (parent: HTMLElement, child: HTMLElement): number => {
        let indices = childIndices.get(parent);
        if (!indices) {
            indices = new Map(Array.from(parent.children, (element, index) => [element, index]));
            childIndices.set(parent, indices);
        }
        return indices.get(child) ?? -1;
    };
    const getListItem = (element: HTMLElement): { parent: HTMLElement; index: number } | null => {
        if (listItems.has(element)) return listItems.get(element) ?? null;
        const persistentSlot = findPersistentTurnSlot(element);
        if (persistentSlot?.parentElement) {
            const item = {
                parent: persistentSlot.parentElement,
                index: childIndex(persistentSlot.parentElement, persistentSlot),
            };
            listItems.set(element, item);
            return item;
        }
        let current = element;
        while (current.parentElement && current.parentElement.children.length === 1) {
            current = current.parentElement;
        }
        const parent = current.parentElement;
        const item = parent ? { parent, index: childIndex(parent, current) } : null;
        listItems.set(element, item);
        return item;
    };
    return (previous, next) => {
        const previousItem = getListItem(previous);
        const nextItem = getListItem(next);
        return Boolean(
            previousItem
            && nextItem
            && previousItem.parent === nextItem.parent
            && nextItem.index === previousItem.index + 1,
        );
    };
}

function getTurnRoot(roleNode: HTMLElement, root: ParentNode): HTMLElement {
    const candidate = roleNode.closest(TURN_ROOT_SELECTOR);
    if (candidate instanceof HTMLElement && rootContains(root, candidate)) {
        return candidate;
    }
    return roleNode;
}

function filterTopLevelTurns(turns: HTMLElement[]): HTMLElement[] {
    return turns.filter((turn) => {
        const parent = turn.parentElement;
        if (!parent) return true;
        const nestedTurn = parent.closest(TESTID_TURN_WRAPPER_SELECTOR) ?? parent.closest(FALLBACK_TURN_WRAPPER_SELECTOR);
        return nestedTurn === null;
    });
}

function findAssistantMessage(adapter: SiteAdapter, assistantRootEl: HTMLElement): HTMLElement | null {
    try {
        if (assistantRootEl.matches(adapter.getMessageSelector())) return assistantRootEl;
        const message = assistantRootEl.querySelector(adapter.getMessageSelector());
        if (message instanceof HTMLElement) return message;
    } catch {
        // Invalid or drifting platform selector should not prevent role-backed discovery.
    }
    return null;
}

function findAssistantContentRoot(adapter: SiteAdapter, assistantMessageEl: HTMLElement | null): HTMLElement | null {
    if (!assistantMessageEl) return null;
    const selector = adapter.getMessageContentSelector();
    if (!selector) return assistantMessageEl;
    try {
        const content = assistantMessageEl.matches(selector)
            ? assistantMessageEl
            : assistantMessageEl.querySelector(selector);
        return content instanceof HTMLElement ? content : null;
    } catch {
        return null;
    }
}

export function createEmptyChatGPTAssistantMessageFallback(id: string | null): HTMLElement {
    const fallback = document.createElement('div');
    fallback.setAttribute('data-aimd-empty-assistant-message', 'true');
    if (id) fallback.setAttribute('data-message-id', id);
    return fallback;
}

function findUserMessage(userRootEl: HTMLElement): HTMLElement {
    const message = userRootEl.querySelector(USER_ROLE_SELECTOR);
    return message instanceof HTMLElement ? message : userRootEl;
}

function getTurnRootFromContainer(container: HTMLElement, role: 'user' | 'assistant'): HTMLElement | null {
    const selector = `section[data-turn="${role}"], article[data-turn="${role}"], [data-turn="${role}"]`;
    const turnRoot = container.matches(selector) ? container : container.querySelector(selector);
    return turnRoot instanceof HTMLElement ? turnRoot : null;
}

function pushUnique(nodes: HTMLElement[], node: HTMLElement | null | undefined): void {
    if (node && !nodes.includes(node)) nodes.push(node);
}

function createAssistantOnlyRoundRef(
    adapter: SiteAdapter,
    assistantRootEl: HTMLElement,
    assistantIndex: number,
    isStreaming: StreamingState,
): ChatGPTDomRoundRef {
    const realAssistantMessageEl = findAssistantMessage(adapter, assistantRootEl);
    const assistantMessageId = readMessageId(realAssistantMessageEl, assistantRootEl);
    const assistantTurnId = readRoundId(assistantRootEl);
    const id = assistantMessageId
        || assistantTurnId
        || readElementId(assistantRootEl, 'data-turn-id-container')
        || assistantRootEl.getAttribute('data-testid')
        || `chatgpt-assistant-round-${assistantIndex + 1}`;
    const assistantMessageEl = realAssistantMessageEl
        ?? createEmptyChatGPTAssistantMessageFallback(id);
    return {
        id,
        identity: {
            roundId: null,
            userMessageId: null,
            assistantMessageId,
            assistantTurnId,
        },
        // Keep the public ref shape stable for legacy adapter callers. The
        // source marker and one-element group make the missing user side
        // explicit to the canonical materialization layer.
        userRootEl: assistantRootEl,
        userMessageEl: assistantMessageEl,
        anchorEl: assistantRootEl,
        jumpAnchorEl: assistantRootEl,
        assistantRootEl,
        assistantMessageEl,
        assistantContentRootEl: findAssistantContentRoot(adapter, realAssistantMessageEl),
        groupEls: [assistantRootEl],
        assistantIndex,
        isStreaming: realAssistantMessageEl instanceof HTMLElement
            && isStreaming(realAssistantMessageEl),
        source: 'assistant-only',
    };
}

function collectTurnWrapperRoundRefs(
    adapter: SiteAdapter,
    root: ParentNode,
    areAdjacentConversationItems: ConversationAdjacency,
    isStreaming: StreamingState,
): ChatGPTDomRoundRef[] {
    const turnWrappers = listTurnWrappers(root);
    const rounds: ChatGPTDomRoundRef[] = [];
    let pendingUser: {
        root: HTMLElement;
        message: HTMLElement;
    } | null = null;

    for (const turnWrapper of turnWrappers) {
        const role = turnWrapper.getAttribute('data-turn');
        if (role === 'user') {
            const userMessage = findUserMessage(turnWrapper);
            pendingUser = {
                root: turnWrapper,
                message: userMessage,
            };
            continue;
        }

        if (role !== 'assistant') continue;

        if (!pendingUser) {
            const previousRound = rounds[rounds.length - 1];
            const previousGroupEl = previousRound?.groupEls[previousRound.groupEls.length - 1];
            if (previousGroupEl && areAdjacentConversationItems(previousGroupEl, turnWrapper)) {
                pushUnique(previousRound!.groupEls, turnWrapper);
                continue;
            }
            rounds.push(createAssistantOnlyRoundRef(adapter, turnWrapper, rounds.length, isStreaming));
            continue;
        }
        if (!areAdjacentConversationItems(pendingUser.root, turnWrapper)) {
            pendingUser = null;
            rounds.push(createAssistantOnlyRoundRef(adapter, turnWrapper, rounds.length, isStreaming));
            continue;
        }

        const realAssistantMessageEl = findAssistantMessage(adapter, turnWrapper);
        const hasRealAssistantMessage = realAssistantMessageEl instanceof HTMLElement;

        const groupEls: HTMLElement[] = [];
        pushUnique(groupEls, pendingUser.root);
        pushUnique(groupEls, turnWrapper);
        const id = (realAssistantMessageEl ? adapter.getMessageId(realAssistantMessageEl) : null)
            || realAssistantMessageEl?.getAttribute('data-message-id')
            || turnWrapper.getAttribute('data-turn-id')
            || turnWrapper.id
            || turnWrapper.getAttribute('data-testid')
            || `chatgpt-turn-round-${rounds.length + 1}`;
        const assistantMessageEl = hasRealAssistantMessage
            ? realAssistantMessageEl
            : createEmptyChatGPTAssistantMessageFallback(id);
        rounds.push({
            id,
            identity: {
                roundId: readRoundId(pendingUser.root),
                userMessageId: readMessageId(pendingUser.message, pendingUser.root),
                assistantMessageId: readMessageId(realAssistantMessageEl, turnWrapper),
                assistantTurnId: readRoundId(turnWrapper),
            },
            userRootEl: pendingUser.root,
            userMessageEl: pendingUser.message,
            anchorEl: pendingUser.root,
            jumpAnchorEl: pendingUser.root,
            assistantRootEl: turnWrapper,
            assistantMessageEl,
            assistantContentRootEl: findAssistantContentRoot(adapter, realAssistantMessageEl),
            groupEls,
            assistantIndex: rounds.length,
            isStreaming: hasRealAssistantMessage && isStreaming(assistantMessageEl),
            source: 'turn-wrapper',
        });
        pendingUser = null;
    }

    return rounds;
}

function collectLegacyContainerRoundRefs(
    adapter: SiteAdapter,
    root: ParentNode,
    areAdjacentConversationItems: ConversationAdjacency,
    isStreaming: StreamingState,
): ChatGPTDomRoundRef[] {
    const containers = listLegacyTurnContainers(root);
    const rounds: ChatGPTDomRoundRef[] = [];
    let pendingUser: {
        container: HTMLElement;
        root: HTMLElement;
        message: HTMLElement;
    } | null = null;

    for (const container of containers) {
        const userRootEl = getTurnRootFromContainer(container, 'user');
        const assistantRootEl = getTurnRootFromContainer(container, 'assistant');

        if (userRootEl && !assistantRootEl) {
            const userRoot = userRootEl;
            const userMessage = findUserMessage(userRoot);
            pendingUser = {
                container,
                root: userRoot,
                message: userMessage,
            };
            continue;
        }

        if (!assistantRootEl) continue;

        if (!pendingUser) {
            const previousRound = rounds[rounds.length - 1];
            const previousGroupEl = previousRound?.groupEls[previousRound.groupEls.length - 1];
            if (previousGroupEl && areAdjacentConversationItems(previousGroupEl, container)) {
                pushUnique(previousRound!.groupEls, container);
                continue;
            }
            rounds.push(createAssistantOnlyRoundRef(adapter, assistantRootEl, rounds.length, isStreaming));
            continue;
        }
        if (!areAdjacentConversationItems(pendingUser.container, container)) {
            pendingUser = null;
            rounds.push(createAssistantOnlyRoundRef(adapter, assistantRootEl, rounds.length, isStreaming));
            continue;
        }

        const resolvedAssistantRoot = assistantRootEl;
        const realAssistantMessageEl = findAssistantMessage(adapter, resolvedAssistantRoot);
        const hasRealAssistantMessage = realAssistantMessageEl instanceof HTMLElement;

        const roundId = readRoundId(pendingUser.root, pendingUser.container);
        const userMessageId = readMessageId(pendingUser.message, pendingUser.root, pendingUser.container);
        const assistantMessageId = readMessageId(realAssistantMessageEl, resolvedAssistantRoot);
        const assistantTurnId = readRoundId(resolvedAssistantRoot, container);
        const id = assistantMessageId || assistantTurnId || roundId || userMessageId;
        if (!id) continue;
        const assistantMessageEl = hasRealAssistantMessage
            ? realAssistantMessageEl
            : createEmptyChatGPTAssistantMessageFallback(id);
        const groupEls: HTMLElement[] = [];
        pushUnique(groupEls, pendingUser.container);
        pushUnique(groupEls, container);
        rounds.push({
            id,
            identity: {
                roundId,
                userMessageId,
                assistantMessageId,
                assistantTurnId,
            },
            userRootEl: pendingUser.root,
            userMessageEl: pendingUser.message,
            anchorEl: pendingUser.container,
            jumpAnchorEl: pendingUser.container,
            assistantRootEl: resolvedAssistantRoot,
            assistantMessageEl,
            assistantContentRootEl: findAssistantContentRoot(adapter, realAssistantMessageEl),
            groupEls,
            assistantIndex: rounds.length,
            isStreaming: hasRealAssistantMessage && isStreaming(assistantMessageEl),
            source: 'legacy-container',
        });
        pendingUser = null;
    }

    return rounds;
}

function collectRoleRoundRefs(
    adapter: SiteAdapter,
    root: ParentNode,
    areAdjacentConversationItems: ConversationAdjacency,
    isStreaming: StreamingState,
): ChatGPTDomRoundRef[] {
    const roleNodes = listRoleNodes(root);
    const seenRoleRoots = new Set<HTMLElement>();
    const rounds: ChatGPTDomRoundRef[] = [];
    let pendingUser: {
        root: HTMLElement;
        message: HTMLElement;
        paired: boolean;
    } | null = null;

    for (const roleNode of roleNodes) {
        const role = roleNode.getAttribute('data-message-author-role');
        if (role !== 'user' && role !== 'assistant') continue;

        const roleRoot = getTurnRoot(roleNode, root);
        if (seenRoleRoots.has(roleRoot)) continue;
        seenRoleRoots.add(roleRoot);

        if (role === 'user') {
            pendingUser = {
                root: roleRoot,
                message: roleNode,
                paired: false,
            };
            continue;
        }

        if (!pendingUser || pendingUser.paired) {
            const previousRound = rounds[rounds.length - 1];
            const previousGroupEl = previousRound?.groupEls[previousRound.groupEls.length - 1];
            if (previousGroupEl && areAdjacentConversationItems(previousGroupEl, roleRoot)) {
                pushUnique(previousRound!.groupEls, roleRoot);
                continue;
            }
            rounds.push(createAssistantOnlyRoundRef(adapter, roleRoot, rounds.length, isStreaming));
            continue;
        }
        if (!areAdjacentConversationItems(pendingUser.root, roleRoot)) {
            pendingUser = null;
            rounds.push(createAssistantOnlyRoundRef(adapter, roleRoot, rounds.length, isStreaming));
            continue;
        }

        const assistantMessageEl = findAssistantMessage(adapter, roleRoot) ?? roleNode;

        const groupEls: HTMLElement[] = [];
        pushUnique(groupEls, pendingUser.root);
        pushUnique(groupEls, roleRoot);
        const id = adapter.getMessageId(assistantMessageEl)
            || assistantMessageEl.getAttribute('data-message-id')
            || roleRoot.getAttribute('data-turn-id')
            || roleRoot.getAttribute('data-testid')
            || `chatgpt-role-round-${rounds.length + 1}`;
        rounds.push({
            id,
            identity: {
                roundId: readRoundId(pendingUser.root),
                userMessageId: readMessageId(pendingUser.message, pendingUser.root),
                assistantMessageId: readMessageId(assistantMessageEl, roleRoot),
                assistantTurnId: readRoundId(roleRoot),
            },
            userRootEl: pendingUser.root,
            userMessageEl: pendingUser.message,
            anchorEl: pendingUser.root,
            jumpAnchorEl: pendingUser.root,
            assistantRootEl: roleRoot,
            assistantMessageEl,
            assistantContentRootEl: findAssistantContentRoot(adapter, assistantMessageEl),
            groupEls,
            assistantIndex: rounds.length,
            isStreaming: isStreaming(assistantMessageEl),
            source: 'role-scan',
        });
        pendingUser.paired = true;
    }

    return rounds;
}

function collectSearchUnitRoundRefs(adapter: SiteAdapter, root: ParentNode, isStreaming: StreamingState): ChatGPTDomRoundRef[] {
    const rounds: ChatGPTDomRoundRef[] = [];
    for (const turn of root.querySelectorAll<HTMLElement>('[data-content-search-turn-key]')) {
        const roundId = turn.getAttribute('data-content-search-turn-key')?.trim();
        if (!roundId) continue;
        const units = Array.from(turn.querySelectorAll<HTMLElement>('[data-chatgpt-search-unit-key]'));
        const inRound = (unit: HTMLElement, role: 'user' | 'assistant') => {
            const key = unit.getAttribute('data-chatgpt-search-unit-key') ?? '';
            return key.startsWith(`${roundId}:`) && key.endsWith(`:${role}`);
        };
        const users = units.filter((unit) => inRound(unit, 'user'));
        const assistants = units.filter((unit) => inRound(unit, 'assistant'));
        if (users.length > 1 || assistants.length !== 1) continue;
        const assistant = assistants[0]!;
        if (assistant.closest('[data-message-author-role]')) continue;
        // Native units must prove one exact message identity; the adapter's
        // DOM-position fallback cannot repair contradictory search tokens.
        const assistantIds = assistant.getAttribute('data-chatgpt-search-message-ids')?.trim().split(/\s+/).filter(Boolean);
        const assistantMessageId = assistantIds?.[0];
        if (!assistantMessageId || assistantIds!.some(id => id !== assistantMessageId)) continue;
        const explicitAssistantId = assistant.getAttribute('data-message-id')?.trim();
        if (explicitAssistantId && explicitAssistantId !== assistantMessageId) continue;
        if (users.length === 0) {
            rounds.push({
                ...createAssistantOnlyRoundRef(adapter, assistant, rounds.length, isStreaming),
                id: assistantMessageId,
                identity: { roundId, userMessageId: null, assistantMessageId, assistantTurnId: null },
            });
            continue;
        }
        const user = users[0]!;
        const userMessageId = user.getAttribute('data-chatgpt-search-message-ids')?.trim();
        if (!userMessageId || /\s/.test(userMessageId)) continue;
        rounds.push({
            id: assistantMessageId,
            identity: { roundId, userMessageId, assistantMessageId, assistantTurnId: null },
            userRootEl: user,
            userMessageEl: user,
            anchorEl: user,
            jumpAnchorEl: user,
            assistantRootEl: assistant,
            assistantMessageEl: assistant,
            assistantContentRootEl: findAssistantContentRoot(adapter, assistant),
            groupEls: [user, assistant],
            assistantIndex: rounds.length,
            isStreaming: isStreaming(assistant),
            source: 'role-scan',
        });
    }
    return rounds;
}

function roundCandidateScore(round: ChatGPTDomRoundRef): number {
    const sourceScore = round.source === 'turn-wrapper'
        ? 30
        : round.source === 'legacy-container'
            ? 20
            : round.source === 'role-scan'
                ? 10
                : 0;
    // Complete typed identity outranks a preferred structural strategy. A
    // wrapper-shaped assistant-only projection must not win over a role scan
    // that can pair the same mounted assistant with its user message.
    return sourceScore
        + (round.identity.userMessageId ? 100 : 0)
        + (round.identity.roundId || round.identity.assistantTurnId ? 10 : 0)
        + (round.assistantContentRootEl ? 2 : 0);
}

function sameMountedRound(left: ChatGPTDomRoundRef, right: ChatGPTDomRoundRef): boolean {
    return left.assistantMessageEl === right.assistantMessageEl
        || left.assistantRootEl === right.assistantRootEl;
}

function compareRoundDocumentOrder(left: ChatGPTDomRoundRef, right: ChatGPTDomRoundRef): number {
    if (left.assistantRootEl === right.assistantRootEl) return 0;
    const relation = left.assistantRootEl.compareDocumentPosition(right.assistantRootEl);
    if (relation & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
    if (relation & Node.DOCUMENT_POSITION_PRECEDING) return 1;
    return 0;
}

/**
 * ChatGPT can hydrate older turns through a structural wrapper while a newly
 * generated turn is temporarily exposed only as adjacent role nodes. Keep all
 * discovery strategies as evidence inputs and merge equivalent mounted nodes;
 * selecting one strategy for the whole page silently drops the new tail.
 */
function mergeChatGPTDomRoundRefs(candidates: readonly ChatGPTDomRoundRef[]): ChatGPTDomRoundRef[] {
    const merged: ChatGPTDomRoundRef[] = [];
    for (const candidate of candidates) {
        const existingIndex = merged.findIndex((round) => sameMountedRound(round, candidate));
        if (existingIndex < 0) {
            merged.push(candidate);
            continue;
        }
        const existing = merged[existingIndex]!;
        if (roundCandidateScore(candidate) > roundCandidateScore(existing)) {
            merged[existingIndex] = candidate;
        }
    }
    return merged
        .sort(compareRoundDocumentOrder)
        .map((round, index) => ({ ...round, assistantIndex: index }));
}

function hasUncoveredAssistantSurface(
    adapter: SiteAdapter,
    root: ParentNode,
    rounds: readonly ChatGPTDomRoundRef[],
): boolean {
    const covered = new Set(rounds.map((round) => round.assistantMessageEl));
    try {
        return Array.from(root.querySelectorAll(adapter.getMessageSelector())).some((node) => (
            node instanceof HTMLElement && !covered.has(node)
        ));
    } catch {
        return false;
    }
}

function discoverChatGPTDomRoundRefs(adapter: SiteAdapter): ChatGPTDomRoundRef[] {
    const root = getDiscoveryRoot(adapter);
    if (!root) return [];
    // Every strategy runs synchronously over one host window. Discard these
    // indices before the next observation so reordering cannot reuse old proof.
    const areAdjacent = createConversationAdjacency();
    const isStreaming = adapter.captureStreamingState?.() ?? (element => adapter.isStreamingMessage(element));
    const available = (round: ChatGPTDomRoundRef) => adapter.isMessageContentAvailable?.(round.assistantMessageEl) !== false;
    const turnWrapperRounds = collectTurnWrapperRoundRefs(adapter, root, areAdjacent, isStreaming).filter(available);
    if (!hasUncoveredAssistantSurface(adapter, root, turnWrapperRounds)) return turnWrapperRounds;

    // A changed ChatGPT subtree can mix a stable historical wrapper with a
    // newly generated role-shaped turn. Only pay for the compatibility
    // strategies when the primary wrapper pass proves that it missed a real
    // assistant surface.
    return mergeChatGPTDomRoundRefs([
        ...turnWrapperRounds,
        ...collectLegacyContainerRoundRefs(adapter, root, areAdjacent, isStreaming),
        ...collectRoleRoundRefs(adapter, root, areAdjacent, isStreaming),
        ...collectSearchUnitRoundRefs(adapter, root, isStreaming),
    ]).filter(available);
}

const pageIndexByAdapter = new WeakMap<SiteAdapter, ChatGPTPageIndex>();

export function getChatGPTPageIndex(adapter: SiteAdapter): ChatGPTPageIndex {
    const existing = pageIndexByAdapter.get(adapter);
    if (existing) return existing;

    const index = new ChatGPTPageIndex({
        // Observe the stable document element so body/main replacement is a
        // signal instead of a missed mutation on a detached host root.
        resolveRoot: () => document.documentElement ?? document,
        resolveSurfaceRoot: () => getDiscoveryRoot(adapter),
        discover: () => discoverChatGPTDomRoundRefs(adapter),
    });
    pageIndexByAdapter.set(adapter, index);
    return index;
}

export function collectChatGPTDomRoundRefs(adapter: SiteAdapter): ChatGPTDomRoundRef[] {
    return getChatGPTPageIndex(adapter).getSnapshot();
}

export function subscribeChatGPTDomRoundChanges(adapter: SiteAdapter, listener: () => void): () => void {
    return getChatGPTPageIndex(adapter).subscribe(listener);
}

export function invalidateChatGPTDomRoundSnapshot(adapter: SiteAdapter): void {
    getChatGPTPageIndex(adapter).invalidate();
}

export function disposeChatGPTPageIndex(adapter: SiteAdapter): void {
    const index = pageIndexByAdapter.get(adapter);
    index?.dispose();
    pageIndexByAdapter.delete(adapter);
}

export function collectChatGPTDomRoundAnchors(adapter: SiteAdapter): Array<{ identity: ChatGPTDomRoundIdentity; anchorEl: HTMLElement }> {
    return collectChatGPTDomRoundRefs(adapter).map((round) => ({
        identity: round.identity,
        anchorEl: round.anchorEl,
    }));
}
