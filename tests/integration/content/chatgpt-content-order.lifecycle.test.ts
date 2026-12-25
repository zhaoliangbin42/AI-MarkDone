import { afterEach, expect, it, vi } from 'vitest';
import { ChatGPTAdapter } from '@/drivers/content/adapters/sites/chatgpt';
import { ChatGPTConversationContentRuntime } from '@/runtimes/content/ChatGPTConversationContentRuntime';
import { ConversationNavigationCoordinator } from '@/services/content/ConversationNavigationCoordinator';
import { ChatGPTDirectoryController } from '@/ui/content/controllers/ChatGPTDirectoryController';
import { ChatGPTConversationReaderBinding } from '@/ui/content/controllers/ChatGPTConversationReaderBinding';
import type { ReaderPanelPort } from '@/ui/content/reader/ReaderPanelPort';
import { collectFreshReaderContent, readerItemsToChatTurns } from '@/services/reader/readerContentSource';
import { buildVisualMessageDocument } from '@/services/export/messageExportDocument';

const conversationId = '00000000-1111-2222-3333-444444444444';
const path = '/c/' + conversationId;
const bridge = 'aimd:chatgpt-conversation-bridge:';
const initialUrl = location.href;
const dispose: Array<() => void> = [];
const sequence = (length: number) => Array.from({ length }, (_, i) => i + 1);
const ids = (indices: number[]) => indices.map(i => `assistant-${i}`);
// Use production batching and let the queued Directory redraw settle.
const settle = () => vi.advanceTimersByTimeAsync(1500);

afterEach(() => {
    for (const stop of dispose.splice(0).reverse()) stop();
    history.replaceState({}, '', initialUrl);
    document.body.replaceChildren();
    vi.useRealTimers();
});

function round(index: number, localIndex: number): string {
    const key = `fallback-turn-${localIndex}`;
    return `
        <div data-turn-key="user-${index}">
            <div data-content-search-turn-key="${key}">
                <div data-chatgpt-search-unit-key="${key}:0:user" data-chatgpt-search-message-ids="user-${index}">Question ${index}</div>
                <div class="group flex flex-col pb-2 pt-2">
                    <div data-chatgpt-search-unit-key="${key}:2:assistant" data-chatgpt-search-message-ids="assistant-${index} assistant-${index}">
                        <div data-markdown-text-style="assistant-message">Answer ${index}</div>
                    </div>
                    <div class="turn-action-controls"><button aria-label="复制">Copy</button></div>
                </div>
            </div>
        </div>
    `;
}

function sourceTurn(i: number) {
    return {
        key: `user-${i}:assistant-${i}`,
        ordinal: i,
        identity: { turnId: `user-${i}`, userMessageId: `user-${i}`, assistantMessageId: `assistant-${i}` },
        userText: `Question ${i}`,
        assistantMarkdown: `Answer ${i}`,
        assistantProvenance: { authority: 'verified-derived', fidelity: 'normalized', producer: 'chatgpt-markdown-source-adapter' },
    };
}

type Initial = { previous?: number[]; reverse?: boolean; distance?: number; seed?: number; unmeasured?: boolean };

async function openConversation({ previous = [], reverse = false, distance = 0, seed = 6, unmeasured = false }: Initial) {
    vi.useFakeTimers();
    history.replaceState({}, '', path);
    document.body.innerHTML = '<main style="display:flex; overflow-y:auto"></main>';
    const main = document.querySelector('main')!;
    main.style.flexDirection = reverse ? 'column-reverse' : 'column';
    if (!unmeasured) Object.defineProperties(main, { scrollHeight: { value: 4000 }, clientHeight: { value: 600 } });
    const setDistance = (pixels: number) => { main.scrollTop = unmeasured ? 0 : reverse ? -pixels : 3400 - pixels; };
    setDistance(distance);
    main.innerHTML = previous.map(round).join('');

    // Only the website's passive history and mounted DOM are synthesized.
    let captureSequence = 0;
    const respond = (event: Event) => {
        const detail = (event as CustomEvent).detail;
        const request = typeof detail === 'string' ? JSON.parse(detail) : detail;
        if (request.type !== 'peek') return;
        const ok = request.conversationId === conversationId && seed > 0;
        const snapshot = ok ? {
            conversationId, rounds: sequence(seed).map(sourceTurn), capturedAt: Date.now(),
            branchKey: 'active', captureSequence: ++captureSequence,
        } : undefined;
        window.dispatchEvent(new CustomEvent(bridge + 'response', {
            detail: JSON.stringify({ requestId: request.requestId, ok, snapshot }),
        }));
    };
    window.addEventListener(bridge + 'request', respond);
    dispose.push(() => window.removeEventListener(bridge + 'request', respond));
    async function offerHistory(count: number) {
        const before = captureSequence;
        seed = count;
        window.dispatchEvent(new CustomEvent(bridge + 'capture', { detail: { kind: 'graph', conversationId } }));
        await settle();
        expect(captureSequence).toBeGreaterThan(before);
    }

    const adapter = new ChatGPTAdapter();
    const runtime = new ChatGPTConversationContentRuntime(adapter);
    const execute = vi.fn(async () => ({ ok: true } as const));
    const navigation = new ConversationNavigationCoordinator({ source: runtime.source, execute });
    runtime.setNavigationPort(navigation);
    const directory = new ChatGPTDirectoryController(adapter, null, { surface: runtime.surface, navigation });
    dispose.push(() => adapter.dispose(), () => runtime.dispose(), () => directory.dispose());
    const published: string[][] = [];
    dispose.push(runtime.source.subscribe(state => {
        if (state.snapshot?.document.conversationId === conversationId) {
            published.push(state.snapshot.turns.map(t => t.identity.assistantMessageId));
        }
    }));
    runtime.init();
    directory.init('light');
    directory.setDisplayMode('expanded');
    await settle();

    const order = () => runtime.source.read().snapshot?.turns.map(t => t.identity.assistantMessageId);
    const content = () => collectFreshReaderContent(adapter, null, {
        conversationContentSource: runtime.source, conversationMaterialization: runtime.materialization,
    });
    const rail = document.getElementById('aimd-chatgpt-directory-rail')!.shadowRoot!;
    const buttons = () => [...rail.querySelectorAll<HTMLButtonElement>('.rail__item[data-position]')];
    const labels = () => buttons().map(button => button.querySelector('.rail__label')?.textContent);

    async function send(index: number, previous: number[] = [], noActions = false) {
        document.body.insertAdjacentHTML('beforeend', '<button data-testid="stop-button">Stop</button>');
        main.innerHTML = previous.map(round).join('')
            + round(index, previous.length).replace(`assistant-${index} assistant-${index}`, `pending-${index}`);
        if (noActions) main.firstElementChild!.querySelector('.turn-action-controls')!.remove();
        const owner = main.lastElementChild!;
        owner.setAttribute('data-talvt-turn-state', 'streaming');
        await settle();
        expect(order()).toEqual(ids(sequence(index - 1)));
        setDistance(0);
        owner.querySelector('[data-chatgpt-search-unit-key$=":assistant"]')!
            .setAttribute('data-chatgpt-search-message-ids', `assistant-${index} assistant-${index}`);
        owner.setAttribute('data-talvt-turn-state', 'complete');
        document.querySelector('[data-testid="stop-button"]')!.remove();
        await settle();
    }

    return { main, runtime, adapter, directory, execute, send, order, content, rail, buttons, labels, published, offerHistory, setDistance };
}

type Scenario = Initial & { name: string; keepSix?: boolean; noActions?: boolean; lateHistory?: boolean; reconnect?: boolean; switchAway?: boolean };
const cases: Scenario[] = [
    { name: 'existing tail remains mounted', previous: [6], keepSix: true, distance: 1200 },
    { name: 'only the new reply is mounted at the latest end' },
    { name: 'only the new reply is mounted in a reverse scroller', reverse: true },
    { name: 'previous reply has identity but no action row', keepSix: true, noActions: true },
    { name: 'distance exactly one viewport', previous: [3], distance: 600 },
    { name: 'one pixel beyond a viewport', previous: [3], distance: 601 },
    { name: 'reverse scroll away from bottom', previous: [3], reverse: true, distance: 1200 },
    { name: 'late full history', lateHistory: true },
    { name: 'return via SPA', switchAway: true },
    { name: 'reconnect 6 and 7', reconnect: true },
    { name: 'reconnect 6 and 7 after seeing 3', previous: [3], distance: 1200, reconnect: true },
    { name: 'DOM only at the latest end', seed: 0, previous: sequence(6) },
    { name: 'DOM only away during generation', seed: 0, previous: sequence(6), distance: 1200 },
    { name: 'DOM only before scroll dimensions are available', seed: 0, previous: sequence(6), unmeasured: true },
];

it.each(cases)('keeps all consumers in order: $name', async scenario => {
    const h = await openConversation(scenario);
    expect(h.order()).toEqual(ids(sequence(6)));
    await h.send(7, scenario.keepSix ? [6] : [], scenario.noActions);
    if (scenario.lateHistory) await h.offerHistory(7);
    if (scenario.switchAway) {
        h.main.replaceChildren();
        history.pushState({}, '', '/c/11111111-2222-3333-4444-555555555555');
        await settle();
        history.pushState({}, '', path);
        h.main.innerHTML = round(7, 0);
        await settle();
    }
    if (scenario.reconnect) {
        h.main.innerHTML = [6, 7].map(round).join('');
        await settle();
    }

    const content = await h.content();
    const save = await readerItemsToChatTurns(content.items);
    const exportDoc = buildVisualMessageDocument(save, save.map(t => t.index), 'Order', key => key);
    const expected = ids(sequence(7));
    const snapshot = h.order()!;
    expect(new Set(snapshot).size).toBe(7);
    expect(h.runtime.source.read().snapshot!.turns.map(t => t.ordinal)).toEqual(sequence(7));
    expect(h.runtime.surface.readFrame().obtainedTurns.map(t => t.target.assistantMessageId)).toEqual(snapshot);
    expect(h.labels()).toEqual(snapshot.map(id => id.replace('assistant-', 'Question ')));
    expect(content.items.map(t => t.meta?.assistantMessageId)).toEqual(snapshot);
    expect(save.map(t => t.messageId)).toEqual(snapshot);
    expect(exportDoc!.sections.map(s => [s.userText, s.assistantMarkdown]))
        .toEqual(snapshot.map(id => [id.replace('assistant-', 'Question '), id.replace('assistant-', 'Answer ')]));
    expect(snapshot).toEqual(expected);
    // A later correct snapshot cannot excuse an earlier, visible rotation.
    for (const order of h.published) expect(order).toEqual(expected.slice(0, order.length));
});

it('appends twice to an open Reader and keeps both recent and grouped Directory targets clickable', async () => {
    const h = await openConversation({ seed: 25, previous: [3], distance: 1300 });
    const items = (await h.content()).items;
    const appendItems = vi.fn((suffix: typeof items) => { items.push(...suffix); });
    const replaceItems = vi.fn();
    const binding = new ChatGPTConversationReaderBinding({
        adapter: h.adapter, source: h.runtime.source, materialization: h.runtime.materialization,
        pageUrl: () => location.href,
        readerPanel: {
            getItemsSnapshot: () => items, isShowingConversationReader: () => true,
            appendItems, replaceItems, hide: vi.fn(),
        } as unknown as ReaderPanelPort,
    });
    binding.init();
    dispose.push(() => binding.dispose());
    h.directory.setDisplayMode('grouped');
    for (const index of [26, 27]) {
        h.setDistance(1300);
        h.main.innerHTML = `<div data-turn-key="user-${index}"></div>`;
        await settle();
        await h.send(index);
        expect(h.labels()).toEqual(sequence(index).slice(-20).map(n => `Question ${n}`));
        h.buttons().at(-1)!.click();
        await settle();
        expect(h.execute).toHaveBeenLastCalledWith(expect.objectContaining({
            position: index, assistantMessageId: `assistant-${index}`,
        }), expect.any(Object), 'directory');
    }
    expect(replaceItems).not.toHaveBeenCalled();
    expect(appendItems.mock.calls.map(([suffix]) => suffix.map(item => item.meta?.assistantMessageId)))
        .toEqual([['assistant-26'], ['assistant-27']]);
    expect(items.map(item => item.meta?.assistantMessageId)).toEqual(ids(sequence(27)));
    h.rail.querySelector<HTMLButtonElement>('.rail__group')!.click();
    const group = document.getElementById('aimd-chatgpt-directory-group')!;
    const rows = [...group.querySelectorAll<HTMLElement>('.aimd-chatgpt-directory-group__row')];
    expect(rows.map(row => Number(row.dataset.position))).toEqual(sequence(7));
    rows.at(-1)!.querySelector<HTMLButtonElement>('.aimd-chatgpt-directory-group__entry')!.click();
    await settle();
    expect(h.execute).toHaveBeenLastCalledWith(expect.objectContaining({
        position: 7, assistantMessageId: 'assistant-7',
    }), expect.any(Object), 'directory');
});

it('uses the identity of a still-visible Directory row during a history prepend', async () => {
    const h = await openConversation({ seed: 0, previous: [4, 5, 6] });
    const oldButton = h.buttons()[2]!;
    expect(oldButton.dataset.position).toBe('3');
    const stop = h.runtime.source.subscribe(state => {
        if (state.snapshot?.turns.length === 6 && oldButton.isConnected) oldButton.click();
    });
    dispose.push(stop);
    await h.offerHistory(6);
    expect(h.execute).toHaveBeenCalledWith(expect.objectContaining({
        position: 6, assistantMessageId: 'assistant-6',
    }), expect.any(Object), 'directory');
    expect(h.order()).toEqual(ids(sequence(6)));
});

it('uses a later complete history to correct a disjoint older window observed at the bottom', async () => {
    const h = await openConversation({ seed: 0, previous: [4, 5, 6] });
    h.main.innerHTML = [1, 2, 3].map(round).join('');
    await settle();
    expect(new Set(h.order())).toEqual(new Set(ids(sequence(6))));
    await h.offerHistory(6);
    expect(h.order()).toEqual(ids(sequence(6)));
    expect(h.labels()).toEqual(sequence(6).map(i => `Question ${i}`));
});

it('keeps an older regenerated reply in place across a stale history response and a new send', async () => {
    const h = await openConversation({ previous: [3], distance: 1200 });
    const row = h.main.firstElementChild!;
    const unit = row.querySelector('[data-chatgpt-search-unit-key$=":assistant"]')!;
    row.setAttribute('data-talvt-turn-state', 'streaming');
    unit.setAttribute('data-chatgpt-search-message-ids', 'pending-3');
    await settle();
    expect(h.order()).toEqual(ids(sequence(6)));
    unit.setAttribute('data-chatgpt-search-message-ids', 'regenerated-3 regenerated-3');
    unit.querySelector('[data-markdown-text-style]')!.textContent = 'Regenerated answer';
    await settle();
    expect(h.order()).toEqual(ids(sequence(6)));
    // Only the local completion marker changes, with no stop control or text mutation.
    row.setAttribute('data-talvt-turn-state', 'complete');
    await settle();
    const expected = ids(sequence(6));
    expected[2] = 'regenerated-3';
    expect(h.order()).toEqual(expected);
    await h.offerHistory(6);
    expect(h.order()).toEqual(expected);
    h.main.innerHTML = round(7, 0);
    h.setDistance(0);
    await settle();
    expect(h.order()).toEqual([...expected, 'assistant-7']);
    const saved = await readerItemsToChatTurns((await h.content()).items);
    expect(saved[2]).toMatchObject({ user: 'Question 3', assistant: 'Regenerated answer', messageId: 'regenerated-3' });
});

async function openPendingTail(lateMarker: boolean) {
    const h = await openConversation({ previous: [3], distance: 1200 });
    h.main.innerHTML = round(7, 0).replace('assistant-7 assistant-7', 'pending-7');
    const row = h.main.firstElementChild!;
    const actions = row.querySelector('.turn-action-controls')!;
    if (lateMarker) {
        actions.remove();
        await settle();
    }
    row.setAttribute('data-talvt-turn-state', 'streaming');
    if (lateMarker) row.querySelector('.group')!.append(actions);
    await settle();
    expect(h.order()).toEqual(ids(sequence(6)));
    return { h, row };
}

it.each([false, true])('accepts a final ID learned from history ahead of the DOM (late local marker: %s)', async lateMarker => {
    const { h, row } = await openPendingTail(lateMarker);
    await h.offerHistory(7);
    expect(h.order()).toEqual(ids(sequence(7)));
    const unit = row.querySelector('[data-chatgpt-search-unit-key$=":assistant"]')!;
    unit.setAttribute('data-chatgpt-search-message-ids', 'assistant-7 assistant-7');
    unit.querySelector('[data-markdown-text-style]')!.textContent = 'Final DOM answer';
    row.setAttribute('data-talvt-turn-state', 'complete');
    await settle();
    expect(h.order()).toEqual(ids(sequence(7)));
    expect(h.runtime.source.read().snapshot!.turns.at(-1)?.assistantMarkdown).toBe('Final DOM answer');
    expect(h.labels()).toEqual(sequence(7).map(i => `Question ${i}`));
});

it.each([false, true])('accepts the final tail after its pending ID is virtualized away (late local marker: %s)', async lateMarker => {
    const { h } = await openPendingTail(lateMarker);
    h.main.innerHTML = [2, 3].map(round).join('');
    await settle();
    h.setDistance(0);
    h.main.innerHTML = round(7, 0);
    await settle();
    expect(h.order()).toEqual(ids(sequence(7)));
    expect(h.labels()).toEqual(sequence(7).map(i => `Question ${i}`));
});
