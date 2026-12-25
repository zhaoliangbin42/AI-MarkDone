/**
 * Only adjacent slots seen together imply precedence. The flattened order also
 * contains guesses between virtualized windows and must never become evidence.
 * Empty slots participate in ordering, but never create a public turn.
 */
export type HostOrder = Readonly<{
    slots: readonly string[];
    parents: ReadonlyMap<string, ReadonlySet<string>>;
    before: ReadonlySet<string>;
    chains: ReadonlyMap<string, { start: number; index: number }>;
}>;

export function emptyHostOrder(): HostOrder {
    return { slots: [], parents: new Map(), before: new Set(), chains: new Map() };
}

export function hasObservedWindow(order: HostOrder, window: readonly string[]): boolean {
    return window.every((id, index) => {
        if (!index) return order.parents.has(id);
        const parent = window[index - 1]!;
        if (order.parents.get(id)?.has(parent)) return true;
        const from = order.chains.get(parent);
        const to = order.chains.get(id);
        return !!from && !!to && from.index >= to.start && from.index < to.index;
    });
}

export function stageHostOrder(
    previous: HostOrder,
    observed: readonly string[],
    aliases: ReadonlyMap<string, string>,
    sourceSlots: ReadonlySet<string>,
    placement?: 'before' | 'after',
    tail?: string,
): HostOrder | null {
    const resolve = (id: string) => aliases.get(id) ?? id;
    const retained = [...new Set(previous.slots.map(resolve))];
    const existing = new Set(retained);
    const parents = new Map<string, Set<string>>();
    for (const id of retained) parents.set(id, new Set());
    for (const [slot, predecessors] of previous.parents) {
        const id = resolve(slot);
        for (const parent of predecessors) {
            if (resolve(parent) !== id) parents.get(id)!.add(resolve(parent));
        }
    }
    const before = new Set([...previous.before].map(resolve));
    const insertions = new Map<string, string[]>();
    let pending: string[] = [];
    let anchor: string | undefined;
    for (const [index, id] of observed.entries()) {
        if (existing.has(id)) {
            if (pending.length) insertions.set(id, pending);
            pending = [];
            anchor = id;
        } else {
            pending.push(id);
            parents.set(id, new Set());
        }
        if (index) parents.get(id)!.add(observed[index - 1]!);
    }
    if (!anchor && pending.length && retained.length && !placement && !tail
        && !(retained.some(id => sourceSlots.has(id)) && pending.some(id => sourceSlots.has(id)))) return null;

    // A rolling historical window may expose its suffix in a later batch.
    if (anchor && before.has(anchor)) for (const value of pending) before.add(value);
    const preferred: string[] = [];
    if (!anchor && placement === 'before') {
        for (const id of pending) {
            preferred.push(id);
            before.add(id);
        }
    }
    for (const id of retained) {
        for (const value of insertions.get(id) ?? []) preferred.push(value);
        preferred.push(id);
        if (id === anchor) for (const value of pending) preferred.push(value);
    }
    if (!anchor && placement !== 'before') for (const value of pending) preferred.push(value);
    if (tail && !preferred.some(id => parents.get(id)?.has(tail))) {
        before.delete(tail);
        preferred.splice(preferred.indexOf(tail), 1);
        preferred.push(tail);
    }

    // Visit predecessors first, preserving the preferred order whenever it
    // already satisfies the facts. A real cycle rejects the entire staged batch.
    const slots: string[] = [];
    const done = new Set<string>();
    const active = new Set<string>();
    const stack: string[] = [];
    for (const id of preferred) {
        stack.push(id);
        while (stack.length) {
            const current = stack[stack.length - 1]!;
            if (done.has(current)) {
                stack.pop();
            } else if (active.has(current)) {
                stack.pop();
                active.delete(current);
                done.add(current);
                slots.push(current);
            } else {
                active.add(current);
                for (const parent of parents.get(current)!) {
                    if (active.has(parent)) return null;
                    if (!done.has(parent)) stack.push(parent);
                }
            }
        }
    }
    // Skipping over items in a long proven chain must not accumulate a new
    // edge per skip. A gap with no direct proof starts a separate chain.
    const chains = new Map<string, { start: number; index: number }>();
    let start = 0;
    for (const [index, id] of slots.entries()) {
        const incoming = parents.get(id)!;
        const prior = slots[index - 1];
        if (!prior || !incoming.has(prior)) start = index;
        else if (incoming.size > 1) {
            for (const parent of incoming) {
                if (parent !== prior && chains.get(parent)!.index >= start) incoming.delete(parent);
            }
        }
        chains.set(id, { start, index });
    }
    return { slots, parents, before, chains };
}

/**
 * Rank each slot immediately before its nearest proven GET successor. With no
 * successor, append after all source-only history unless the host observed an
 * older window. True predecessors override that tentative scroll hint.
 */
export function projectAssistantOrder(
    host: HostOrder,
    source: readonly string[],
    assistantBySlot: ReadonlyMap<string, string>,
    validateSource = false,
): readonly string[] | null {
    if (!host.slots.length) return source;
    if (!source.length) return host.slots.flatMap(slot => assistantBySlot.get(slot) ?? []);
    const indices = new Map(source.map((id, index) => [id, index]));
    const rank = new Map<string, number>();
    const anchored = new Set<string>();
    const mounted = new Set<string>();
    for (const slot of host.slots) {
        const id = assistantBySlot.get(slot);
        const index = id && indices.get(id);
        if (typeof index === 'number') {
            anchored.add(slot);
            mounted.add(id!);
            rank.set(slot, index);
        } else {
            for (const parent of host.parents.get(slot)!) {
                if (anchored.has(parent)) {
                    anchored.add(slot);
                    break;
                }
            }
            rank.set(slot, source.length);
        }
    }
    for (let i = host.slots.length - 1; i >= 0; i--) {
        const slot = host.slots[i]!;
        let position = rank.get(slot)!;
        if (position === source.length && host.before.has(slot) && !anchored.has(slot)) {
            position = -1;
            rank.set(slot, position);
        }
        for (const parent of host.parents.get(slot)!) {
            if (position >= rank.get(parent)!) continue;
            if (validateSource && mounted.has(assistantBySlot.get(parent)!)) return null;
            rank.set(parent, position);
        }
    }
    const groups = new Map<number, string[]>();
    for (const slot of host.slots) {
        const id = assistantBySlot.get(slot);
        if (!id) continue;
        const index = rank.get(slot)!;
        const group = groups.get(index);
        if (group) group.push(id);
        else groups.set(index, [id]);
    }
    const result: string[] = [];
    for (let i = -1; i <= source.length; i++) {
        for (const id of groups.get(i) ?? []) result.push(id);
        if (i >= 0 && i < source.length && !mounted.has(source[i]!)) result.push(source[i]!);
    }
    return result;
}
