import { describe, expect, it } from 'vitest';
import { createConversationDocumentKeyV1, type ConversationDocumentRefV1, type ConversationTurnV1 } from '@/contracts/conversationContent';
import { ConversationContentRepository } from '@/services/content/ConversationContentRepository';

const documentRef: ConversationDocumentRefV1 = {
    key: createConversationDocumentKeyV1('chatgpt', 'order-replay'),
    platformId: 'chatgpt',
    conversationId: 'order-replay',
    canonicalUrl: 'https://chatgpt.com/c/order-replay',
};

// Labels are opaque and every isolated DOM capture reports a local ordinal of 1.
const history = ['kiwi', 'plum', 'pear', 'apple', 'lime', 'fig'];
const tail = 'date';
const complete = [...history, tail];
const slot = (id: string) => `slot-${id}`;
const identity = (id: string, owner = id) => ({
    turnId: `turn-${owner}`, userMessageId: `user-${owner}`, assistantMessageId: id,
});
const proof = (id: string, owner = id) => ({ hostSlotId: slot(owner), ...identity(id, owner) });
const evidence = (owner: string) => ({
    documentKey: documentRef.key, hostSlotId: slot(owner), userMessageId: `user-${owner}`,
});
function turn(id: string, owner = id): ConversationTurnV1 {
    return { key: `key-${id}`, ordinal: 1, identity: identity(id, owner), userText: owner, assistantMarkdown: `DOM ${id}` };
}
const body = (id: string, owner = id) => ({ hostSlotId: slot(owner), turn: turn(id, owner) });

function fixture(initial: string[] = history) {
    const repository = new ConversationContentRepository({ resolveDocument: () => documentRef });
    let revision = 0;
    const seed = (order: string[]) => repository.ingestSourceCandidate({
        document: documentRef, origin: 'source', coverage: 'complete', sourceRevision: ++revision,
        turns: order.map((id, index) => ({ ...turn(id), ordinal: index + 1, assistantMarkdown: `GET ${id}` })),
    });
    if (initial.length) seed(initial);
    const mount = (order: string[], placement?: 'before' | 'after') => repository.admitHostBatch(
        order.map(id => body(id)), order.map(slot), [], placement,
    );
    const snapshot = () => repository.read().snapshot!;
    const expectOrder = (expected: string[]) => {
        expect(snapshot().turns.map(item => item.identity.assistantMessageId)).toEqual(expected);
        expect(snapshot().turns.map(item => item.ordinal)).toEqual(expected.map((_, index) => index + 1));
    };
    return { repository, seed, mount, snapshot, expectOrder };
}

describe('ConversationContentRepository order evidence', () => {
    it('places a disjoint new tail after a GET-only history and preserves subsequent appends', () => {
        const f = fixture();
        f.mount([tail], 'after');
        f.expectOrder(complete);
        f.mount([tail, 'berry'], 'after');
        f.expectOrder([...complete, 'berry']);
    });

    it('uses the preceding GET identity as an anchor before its DOM body is ready', () => {
        const f = fixture();
        const window = [slot('fig'), slot(tail)];
        f.repository.admitHostBatch([], window, [proof('fig'), proof(tail)], 'before');
        f.expectOrder(history);
        f.repository.admitHostBatch([body(tail)], window, [], 'before');
        f.expectOrder(complete);
        expect(f.snapshot().turns.at(-2)?.assistantMarkdown).toBe('GET fig');
        f.repository.admitHostBatch([body('fig')], window);
        f.expectOrder(complete);
        expect(f.snapshot().turns.at(-2)?.assistantMarkdown).toBe('DOM fig');
    });

    it('lets a late full history correct a tentative prefix without overwriting DOM content', () => {
        const f = fixture();
        f.mount(['pear']);
        f.mount([tail], 'before');
        f.expectOrder([tail, ...history]);
        const provisional = f.snapshot().contentToken;
        f.seed(complete);
        f.expectOrder(complete);
        expect(f.snapshot().turns.at(-1)?.assistantMarkdown).toBe('DOM date');
        expect(f.snapshot().contentToken).not.toBe(provisional);
        f.mount([tail], 'before');
        f.expectOrder(complete);
    });

    it('accepts the first source capture when only the order between windows was guessed', () => {
        const f = fixture([]);
        f.mount(['pear', 'apple']);
        f.mount(['fig', tail], 'before');
        f.expectOrder(['fig', tail, 'pear', 'apple']);
        f.seed(complete);
        f.expectOrder(complete);
        expect(f.snapshot().historyStatus).toBe('get');
        expect(f.snapshot().turns.map(t => t.assistantMarkdown)).toEqual([
            'GET kiwi', 'GET plum', 'DOM pear', 'DOM apple', 'GET lime', 'DOM fig', 'DOM date',
        ]);
    });

    it('uses a partial reconnect to correct the new tail without rotating unrelated history', () => {
        const f = fixture();
        f.mount(['pear']);
        f.mount([tail], 'before');
        f.mount(['fig', tail], 'after');
        f.expectOrder(complete);
        f.mount(['pear', 'apple', 'lime', 'fig', tail], 'before');
        f.expectOrder(complete);
        expect(f.snapshot().turns.at(-1)?.identity).toEqual(identity(tail));
    });

    it('retains a real older prefix when a disjoint anchored tail arrives', () => {
        const f = fixture(['plum', 'pear']);
        f.mount(['kiwi'], 'before');
        f.expectOrder(['kiwi', 'plum', 'pear']);
        f.mount(['pear', 'apple'], 'after');
        f.expectOrder(['kiwi', 'plum', 'pear', 'apple']);
        f.mount(['kiwi', 'plum']);
        f.expectOrder(['kiwi', 'plum', 'pear', 'apple']);
    });

    it('keeps an older window together when its last slot appears after the first', () => {
        const f = fixture(['pear', 'apple']);
        f.mount(['kiwi'], 'before');
        f.expectOrder(['kiwi', 'pear', 'apple']);
        f.mount(['kiwi', 'plum'], 'before');
        f.expectOrder(['kiwi', 'plum', 'pear', 'apple']);
        f.mount(['plum', 'pear']);
        f.expectOrder(['kiwi', 'plum', 'pear', 'apple']);
    });

    it('protects a jointly observed pair against reversed late source evidence and conflicting owners', () => {
        const f = fixture([]);
        f.mount(['lime', 'fig']);
        const before = f.snapshot();
        f.seed(['fig', 'lime', tail]);
        expect(f.snapshot()).toBe(before);
        const rejected = f.repository.admitHostBatch(
            [body(tail)], [slot('fig'), slot(tail)], [proof('wrong', 'fig')], 'after', [], evidence(tail),
        );
        expect(rejected.rejectionReason).toBe('identity-conflict');
        expect(f.snapshot()).toBe(before);
        expect(f.repository.readHostSlotIdentity(tail)).toBeNull();
        f.mount([tail], 'before');
        f.expectOrder([tail, 'lime', 'fig']);
    });

    it('keeps strong DOM ordering when the first seed itself was reversed', () => {
        const f = fixture(['fig', 'lime']);
        f.mount(['lime', 'fig']);
        f.mount([tail], 'after');
        f.expectOrder(['lime', 'fig', tail]);
    });

    it('allows an expanded seed to follow the proven DOM correction of an earlier seed', () => {
        const f = fixture(['fig', 'lime']);
        f.mount(['lime', 'fig']);
        f.expectOrder(['lime', 'fig']);
        f.seed(['lime', 'fig', tail]);
        f.expectOrder(['lime', 'fig', tail]);
        expect(f.snapshot().turns.map(t => t.assistantMarkdown)).toEqual(['DOM lime', 'DOM fig', 'GET date']);
    });

    it('rejects a source owner conflict before the proven DOM body is ready', () => {
        const f = fixture();
        const before = f.snapshot();
        f.repository.admitHostBatch([], [slot(tail)], [proof(tail)], 'after');
        f.repository.ingestSourceCandidate({
            document: documentRef, origin: 'source', coverage: 'complete', sourceRevision: 2,
            turns: complete.map((id, index) => ({
                ...turn(id, id === tail ? 'other-user' : id), ordinal: index + 1, assistantMarkdown: `GET ${id}`,
            })),
        });
        expect(f.snapshot()).toBe(before);
        expect(f.mount([tail], 'after').rejectionReason).toBeNull();
        f.expectOrder(complete);
        expect(f.snapshot().turns.at(-1)?.identity).toEqual(identity(tail));
    });

    it('updates a previously empty slot with tail evidence and keeps it through final ID promotion', () => {
        const f = fixture([]);
        f.mount(history);
        const before = f.snapshot();
        f.repository.admitHostBatch([], [slot(tail)], [], 'before');
        const pending = proof('placeholder', tail);
        f.repository.admitHostBatch([], [slot(tail)], [pending], 'before');
        f.repository.admitHostBatch([], [slot(tail)], [pending], 'before', [], evidence(tail));
        expect(f.snapshot()).toBe(before);
        const replacement = {
            ...evidence(tail), previousAssistantMessageId: 'placeholder', nextAssistantMessageId: tail,
        };
        const result = f.repository.admitHostBatch([body(tail)], [slot(tail)], [], 'before', [replacement]);
        expect(result.rejectionReason).toBeNull();
        f.expectOrder(complete);
        const committed = f.snapshot();
        f.repository.admitHostBatch([body(tail)], [slot(tail)], [], 'before', [], evidence(tail));
        expect(f.snapshot()).toBe(committed);
        expect(f.repository.readHostSlotIdentity('placeholder')).toBeNull();
    });

    it('does not take a GET answer already proved on a different slot during final ID promotion', () => {
        const f = fixture();
        f.repository.admitHostBatch([], [slot(tail)], [proof('placeholder', tail)], 'after');
        f.seed(complete);
        const elsewhere = { ...proof(tail), hostSlotId: 'other-slot' };
        expect(f.repository.admitHostBatch([], [elsewhere.hostSlotId], [elsewhere], 'after').rejectionReason).toBeNull();
        const before = f.snapshot();
        const replacement = {
            ...evidence(tail), previousAssistantMessageId: 'placeholder', nextAssistantMessageId: tail,
        };
        const result = f.repository.admitHostBatch([body(tail)], [slot(tail)], [], 'after', [replacement]);
        expect(result.rejectionReason).toBe('identity-conflict');
        expect(f.snapshot()).toBe(before);
        expect(f.repository.readHostSlotIdentity(tail)?.hostSlotId).toBe('other-slot');
    });

    it('can hydrate the prompt of an uncompiled temporary identity when local generation starts late', () => {
        const f = fixture();
        const window = [slot(tail)];
        const pending = { ...proof('placeholder', tail), userMessageId: null };
        f.repository.admitHostBatch([], window, [pending], 'before');
        f.repository.admitHostBatch([], window, [], 'before', [], {
            ...evidence(tail), pendingAssistantMessageId: 'placeholder',
        });
        expect(f.repository.readHostSlotIdentity('placeholder')).toBeNull();
        const unrelated = { ...body('other'), hostSlotId: slot(tail) };
        expect(f.repository.admitHostBatch([unrelated], window, [], 'before').rejectionReason).toBe('identity-conflict');
        expect(f.mount([tail], 'before').rejectionReason).toBeNull();
        f.expectOrder(complete);
    });

    it.each(['documentKey', 'hostSlotId', 'userMessageId'] as const)('ignores tail evidence with a different %s', field => {
        const f = fixture([]);
        f.mount(history);
        const mismatch = { ...evidence(tail), [field]: 'other' };
        const result = f.repository.admitHostBatch([body(tail)], [slot(tail)], [], 'before', [], mismatch);
        expect(result.rejectionReason).toBeNull();
        f.expectOrder([tail, ...history]);
    });

    it('keeps an explicitly replaced historical answer in place even with a tail signal', () => {
        const f = fixture();
        f.mount(history);
        const replacement = {
            ...evidence('pear'), previousAssistantMessageId: 'pear', nextAssistantMessageId: 'revised',
        };
        const result = f.repository.admitHostBatch(
            [body('revised', 'pear')], [slot('pear')], [], 'after', [replacement], evidence('pear'),
        );
        expect(result.rejectionReason).toBeNull();
        f.expectOrder(['kiwi', 'plum', 'revised', 'apple', 'lime', 'fig']);
        f.seed(history);
        f.expectOrder(['kiwi', 'plum', 'revised', 'apple', 'lime', 'fig']);
    });
});

it('compacts repeated sparse observations of an already proven chain', async () => {
    const { emptyHostOrder, stageHostOrder, hasObservedWindow } = await import('@/services/content/conversationOrder');
    const slots = Array.from({ length: 500 }, (_, index) => slot(String(index)));
    let order = stageHostOrder(emptyHostOrder(), slots, new Map(), new Set())!;
    for (let stride = 2; stride <= 20; stride++) {
        const sparse = slots.filter((_, index) => index % stride === 0);
        order = stageHostOrder(order, sparse, new Map(), new Set())!;
        expect(hasObservedWindow(order, sparse)).toBe(true);
        expect(hasObservedWindow(order, sparse.slice().reverse())).toBe(false);
    }
    expect(Array.from(order.parents.values()).reduce((sum, parents) => sum + parents.size, 0)).toBe(slots.length - 1);
    expect(stageHostOrder(order, [slots[499]!, slots[0]!], new Map(), new Set())).toBeNull();
});
