import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    createConversationDocumentKeyV1,
    type ConversationDocumentRefV1,
} from '@/contracts/conversationContent';
import type { RenderedContentCompilerV2 } from '@/contracts/conversationDiscoveryV2';
import { ChatGPTAdapter } from '@/drivers/content/adapters/sites/chatgpt';
import { ChatGPTConversationHostMonitor } from '@/runtimes/content/ChatGPTConversationHostMonitor';
import { getChatGPTPageIndex } from '@/drivers/content/chatgpt/domConversationDiscovery';
import { ConversationContentRepository } from '@/services/content/ConversationContentRepository';
import { richSvgBlock } from '../../../helpers/richContentFixtures';

function documentRef(id: string): ConversationDocumentRefV1 {
    return {
        key: createConversationDocumentKeyV1('chatgpt', id),
        platformId: 'chatgpt',
        conversationId: id,
        canonicalUrl: `https://chatgpt.com/c/${id}`,
    };
}

function roundHtml(index: number, answer: string, withAction = true): string {
    return `
        <div data-turn-id-container="user-slot-${index}">
            <section data-turn="user" data-turn-id="user-slot-${index}" data-turn-id-container="user-slot-${index}">
                <div data-message-author-role="user" data-message-id="user-${index}">
                    <div class="whitespace-pre-wrap">Question ${index}</div>
                </div>
            </section>
        </div>
        <div data-turn-id-container="assistant-slot-${index}">
            <section data-turn="assistant" data-turn-id="assistant-slot-${index}" data-turn-id-container="assistant-slot-${index}">
                <div data-message-author-role="assistant" data-message-id="assistant-${index}">
                    <div class="markdown prose">${answer}</div>
                </div>
                ${withAction ? '<div class="z-0 flex"><button data-testid="copy-turn-action-button">Copy</button></div>' : ''}
            </section>
        </div>
    `;
}

function assistantOnlyHtml(index: number, answer: string): string {
    return `
        <div data-turn-id-container="assistant-slot-${index}">
            <section data-turn="assistant" data-turn-id="assistant-slot-${index}" data-turn-id-container="assistant-slot-${index}">
                <div data-message-author-role="assistant" data-message-id="assistant-${index}">
                    <div class="markdown prose">${answer}</div>
                </div>
                <div class="z-0 flex"><button data-testid="copy-turn-action-button">Copy</button></div>
            </section>
        </div>
    `;
}

function compiler(): RenderedContentCompilerV2 {
    return {
        compile: vi.fn(async (request) => {
            const user = request.userRootClone.textContent?.trim() ?? '';
            const assistant = request.assistantRootClone.textContent?.trim() ?? '';
            return {
                kind: 'ready' as const,
                user: { markdown: user, text: user },
                assistant: { markdown: assistant, text: assistant },
                semanticDigest: `digest:${user}:${assistant}`,
                surfaceDigest: `surface:${assistant}`,
                manifest: {
                    nodeCount: 2,
                    formulaCount: 0,
                    codeBlockCount: 0,
                    tableCount: 0,
                    imageCount: 0,
                },
            };
        }),
    };
}

function createHarness(id: string, settleDelayMs = 20) {
    let currentDocument = documentRef(id);
    const adapter = new ChatGPTAdapter();
    const repository = new ConversationContentRepository({
        resolveDocument: () => currentDocument,
    });
    const renderedCompiler = compiler();
    const monitor = new ChatGPTConversationHostMonitor({
        adapter,
        index: getChatGPTPageIndex(adapter),
        repository,
        resolveDocument: () => currentDocument,
        settleDelayMs,
        compiler: renderedCompiler,
    });
    return {
        adapter,
        repository,
        renderedCompiler,
        monitor,
        setDocument(id: string) {
            currentDocument = documentRef(id);
        },
        dispose() {
            monitor.dispose();
            repository.dispose();
            adapter.dispose();
        },
    };
}

async function settle(delay = 20): Promise<void> {
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(delay);
    await Promise.resolve();
}

describe('ChatGPTConversationHostMonitor DOM readiness', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        history.replaceState({}, '', '/');
        document.documentElement.innerHTML = '<head></head><body><main></main></body>';
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it.each([
        ['same mounted unit', 'assistant-pending-3'],
        ['replacement unit', 'assistant-pending-3'],
        ['same mounted unit', 'fallback-turn-2'],
        ['replacement unit', 'fallback-turn-2'],
    ] as const)(
        'admits the final native tail in the %s after pending identity %s', async (replacement, pendingId) => {
            const nativeRound = (index: number, assistantMessageId = `assistant-${index}`) => `
                <div data-turn-key="user-${index}" data-talvt-turn-state="complete">
                    <div data-content-search-turn-key="fallback-turn-${index - 1}">
                        <div data-chatgpt-search-unit-key="fallback-turn-${index - 1}:0:user" data-chatgpt-search-message-ids="user-${index}">Question ${index}</div>
                        <div>
                            <div data-chatgpt-search-unit-key="fallback-turn-${index - 1}:1:assistant" data-chatgpt-search-message-ids="${assistantMessageId}">
                                <div data-markdown-text-style="assistant-message">Answer ${index}</div>
                            </div>
                            <div class="turn-action-controls"><button>Copy</button></div>
                        </div>
                    </div>
                </div>`;
            const main = document.querySelector('main')!;
            main.innerHTML = nativeRound(1) + nativeRound(2);
            const id = `native-pending-${replacement}`;
            const harness = createHarness(id);
            const admission = vi.spyOn(harness.repository, 'admitHostBatch');
            const evidence = {
                documentKey: documentRef(id).key, hostSlotId: 'user-3', userMessageId: 'user-3',
                ...(pendingId !== 'fallback-turn-2' ? { pendingAssistantMessageId: pendingId } : {}),
            };

            try {
                harness.monitor.init();
                await settle();
                expect(harness.repository.read().snapshot?.turns.map(turn => turn.identity.assistantMessageId))
                    .toEqual(['assistant-1', 'assistant-2']);

                document.body.insertAdjacentHTML('beforeend', '<button data-testid="stop-button">Stop</button>');
                main.insertAdjacentHTML('beforeend', nativeRound(3, pendingId));
                const owner = main.querySelector<HTMLElement>('[data-turn-key="user-3"]')!;
                owner.setAttribute('data-talvt-turn-state', 'streaming');
                await settle();
                if (pendingId !== 'fallback-turn-2') {
                    expect(admission.mock.calls.some(([observations, , , , , tail]) =>
                        observations.length === 0 && tail?.userMessageId === 'user-3')).toBe(true);
                }
                expect(harness.repository.readHostSlotIdentity(pendingId)).toBeNull();
                expect(harness.repository.read().snapshot?.turns.map(turn => turn.identity.assistantMessageId))
                    .toEqual(['assistant-1', 'assistant-2']);

                const pendingUnit = owner.querySelector<HTMLElement>('[data-chatgpt-search-unit-key$=":assistant"]')!;
                const finalUnit = replacement === 'replacement unit'
                    ? pendingUnit.cloneNode(true) as HTMLElement
                    : pendingUnit;
                finalUnit.setAttribute('data-chatgpt-search-message-ids', 'assistant-3');
                finalUnit.querySelector('[data-markdown-text-style]')!.textContent = 'Final answer 3';
                if (finalUnit !== pendingUnit) pendingUnit.replaceWith(finalUnit);
                owner.setAttribute('data-talvt-turn-state', 'complete');
                document.querySelector('[data-testid="stop-button"]')!.remove();
                await settle(60);

                expect(admission.mock.calls.find(([observations]) => observations.some(
                    observation => observation.turn.identity.assistantMessageId === 'assistant-3'))?.[5]).toEqual(evidence);
                expect.soft(harness.repository.read().snapshot?.turns.map(turn => turn.identity.assistantMessageId))
                    .toEqual(['assistant-1', 'assistant-2', 'assistant-3']);
                const target = {
                    documentKey: documentRef(id).key,
                    turnId: 'user-3',
                    userMessageId: 'user-3',
                    assistantMessageId: 'assistant-3',
                };
                expect.soft(harness.repository.readTurn(target)).toMatchObject({
                    kind: 'ready', turn: { assistantMarkdown: 'Final answer 3' },
                });
                expect.soft(harness.repository.readTurn({ ...target, assistantMessageId: pendingId }).kind)
                    .toBe('unavailable');
                expect(harness.monitor.readDiagnosticsFacts().admissionRejections?.['identity-conflict'] ?? 0).toBe(0);
                expect(harness.monitor.readDiagnosticsFacts().dirtyAssistantCount).toBe(0);
            } finally {
                harness.dispose();
            }
        },
    );

    it('retains local legacy generation evidence through a failed compilation and consumes it on admission', async () => {
        const harness = createHarness('legacy-tail');
        const admission = vi.spyOn(harness.repository, 'admitHostBatch');
        try {
            harness.monitor.init();
            const main = document.querySelector('main')!;
            main.innerHTML = roundHtml(7, 'Next answer');
            main.querySelector('[data-turn="assistant"]')!.insertAdjacentHTML(
                'beforeend', '<button data-testid="stop-button">Stop</button>');
            await settle();
            expect(harness.renderedCompiler.compile).not.toHaveBeenCalled();
            for (let index = 0; index < 3; ++index) {
                main.querySelector('.markdown')!.textContent = `Streaming ${index}`;
                await settle();
            }
            expect(admission.mock.calls.filter(([, , , , , tail]) => !!tail)).toHaveLength(1);
            vi.mocked(harness.renderedCompiler.compile).mockResolvedValueOnce({ kind: 'rejected', reason: 'empty-content' });
            main.querySelector('[data-testid="stop-button"]')!.remove();
            await settle();
            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(1);
            harness.monitor.notifyPageShow();
            await settle();
            expect(admission.mock.calls.find(([observations]) => observations.length)?.[5]).toEqual({
                documentKey: documentRef('legacy-tail').key, hostSlotId: 'assistant-slot-7', userMessageId: 'user-7',
                pendingAssistantMessageId: 'assistant-7',
            });
            admission.mockClear();
            harness.monitor.notifyPageShow();
            await settle();
            expect(admission.mock.calls.some(([observations]) => observations.length)).toBe(true);
            expect(admission.mock.calls.find(([observations]) => observations.length)?.[5]).toBeUndefined();
        } finally { harness.dispose(); }
    });

    it.each(['same owner', 'different owner', 'route changed', 'suspended'])(
        'requires owner continuity when the prompt hydrates after local generation starts (%s)', async mode => {
            const harness = createHarness('late-prompt');
            const admission = vi.spyOn(harness.repository, 'admitHostBatch');
            try {
                harness.monitor.init();
                const main = document.querySelector('main')!;
                main.innerHTML = assistantOnlyHtml(7, 'Pending').replace('data-message-id="assistant-7"', 'data-message-id="pending-7"');
                const owner = main.querySelector('[data-turn="assistant"]')!;
                owner.setAttribute('data-talvt-turn-state', 'streaming');
                await settle();
                expect(harness.renderedCompiler.compile).not.toHaveBeenCalled();
                expect(harness.repository.readHostSlotIdentity('pending-7')).toBeNull();
                expect(admission.mock.calls.every(([, , , , , tail]) => !tail)).toBe(true);
                if (mode === 'route changed') {
                    harness.setDocument('new-route');
                    harness.monitor.notifyRouteChanged();
                    harness.setDocument('late-prompt');
                    harness.monitor.notifyRouteChanged();
                }
                if (mode === 'suspended') harness.monitor.suspend();
                if (mode === 'different owner') {
                    main.innerHTML = roundHtml(7, 'Answer');
                } else {
                    main.insertAdjacentHTML('afterbegin', '<div data-turn-id-container="user-slot-7"><section data-turn="user"><div data-message-author-role="user" data-message-id="user-7">Prompt</div></section></div>');
                    owner.querySelector('[data-message-id]')!.setAttribute('data-message-id', 'assistant-7');
                    owner.setAttribute('data-talvt-turn-state', 'complete');
                }
                if (mode === 'suspended') {
                    await settle();
                    harness.monitor.init();
                }
                await settle(60);
                expect(harness.repository.read().snapshot?.turns[0]?.identity).toMatchObject({
                    assistantMessageId: 'assistant-7', userMessageId: 'user-7',
                });
                const final = admission.mock.calls.find(([observations]) => observations.length);
                expect(final?.[5]).toEqual(mode === 'same owner'
                    ? {
                        documentKey: documentRef('late-prompt').key,
                        hostSlotId: 'assistant-slot-7', userMessageId: 'user-7', pendingAssistantMessageId: 'pending-7',
                    }
                    : undefined);
            } finally { harness.dispose(); }
        },
    );

    it('releases an uncompiled assistant-only ID when both local state and the prompt hydrate late', async () => {
        const harness = createHarness('late-both');
        try {
            harness.monitor.init();
            const main = document.querySelector('main')!;
            main.innerHTML = assistantOnlyHtml(7, 'Answer').replace('data-message-id="assistant-7"', 'data-message-id="pending-7"');
            const owner = main.querySelector('[data-turn="assistant"]')!;
            const actions = owner.querySelector('.z-0')!;
            actions.remove();
            await settle();
            expect(harness.repository.readHostSlotIdentity('pending-7')?.hostSlotId).toBe('assistant-slot-7');
            owner.setAttribute('data-talvt-turn-state', 'streaming');
            await settle();
            main.insertAdjacentHTML('afterbegin', '<div data-turn-id-container="user-slot-7"><section data-turn="user"><div data-message-author-role="user" data-message-id="user-7">Prompt</div></section></div>');
            owner.querySelector('[data-message-id]')!.setAttribute('data-message-id', 'assistant-7');
            owner.setAttribute('data-talvt-turn-state', 'complete');
            owner.append(actions);
            await settle(60);
            expect(harness.repository.readHostSlotIdentity('pending-7')).toBeNull();
            expect(harness.repository.read().snapshot?.turns[0]?.identity).toMatchObject({
                assistantMessageId: 'assistant-7', userMessageId: 'user-7',
            });
        } finally { harness.dispose(); }
    });

    it('does not promote a remounted history window solely because the page has a global stop button', async () => {
        const harness = createHarness('history-while-streaming');
        const admission = vi.spyOn(harness.repository, 'admitHostBatch');
        try {
            harness.monitor.init();
            document.body.insertAdjacentHTML('beforeend', '<button data-testid="stop-button">Stop</button>');
            document.querySelector('main')!.innerHTML = roundHtml(1, 'Historical answer');
            await settle();
            document.querySelector('[data-testid="stop-button"]')!.remove();
            await settle();
            expect(admission.mock.calls.some(([observations]) => observations.length)).toBe(true);
            expect(admission.mock.calls.every(([, , , , , tail]) => !tail)).toBe(true);
        } finally { harness.dispose(); }
    });

    it('notices a brief local generation signal after a global stop control already appeared', async () => {
        const harness = createHarness('late-local');
        const admission = vi.spyOn(harness.repository, 'admitHostBatch');
        try {
            harness.monitor.init();
            document.body.insertAdjacentHTML('beforeend', '<button data-testid="stop-button">Stop</button>');
            document.querySelector('main')!.innerHTML = roundHtml(7, 'New answer');
            await settle();
            expect(admission.mock.calls.every(([, , , , , tail]) => !tail)).toBe(true);
            const owner = document.querySelector('[data-turn="assistant"]')!;
            owner.setAttribute('data-talvt-turn-state', 'streaming');
            await settle(0);
            expect(admission.mock.calls.some(([, , , , , tail]) => tail?.pendingAssistantMessageId === 'assistant-7')).toBe(true);
            owner.setAttribute('data-talvt-turn-state', 'complete');
            document.querySelector('[data-testid="stop-button"]')!.remove();
            await settle();
            expect(admission.mock.calls.find(([observations]) => observations.length)?.[5]?.userMessageId).toBe('user-7');
        } finally { harness.dispose(); }
    });

    it('does not replay generation evidence on every update while waiting for an action row', async () => {
        const harness = createHarness('late-action-row');
        const admission = vi.spyOn(harness.repository, 'admitHostBatch');
        try {
            harness.monitor.init();
            const main = document.querySelector('main')!;
            main.innerHTML = roundHtml(7, 'Streaming', false);
            const owner = main.querySelector('[data-turn="assistant"]')!;
            owner.setAttribute('data-talvt-turn-state', 'streaming');
            await settle();
            owner.setAttribute('data-talvt-turn-state', 'complete');
            for (let i = 0; i < 3; ++i) {
                owner.querySelector('.markdown')!.textContent = `Answer ${i}`;
                await settle();
            }
            expect(harness.renderedCompiler.compile).not.toHaveBeenCalled();
            expect(admission.mock.calls.filter(([, , , , , tail]) => !!tail)).toHaveLength(1);
            owner.insertAdjacentHTML('beforeend', '<div class="z-0 flex"><button data-testid="copy-turn-action-button">Copy</button></div>');
            await settle();
            expect(admission.mock.calls.find(([observations]) => observations.length)?.[5]?.userMessageId).toBe('user-7');
        } finally { harness.dispose(); }
    });

    it('refuses a recycled slot with another prompt without blocking the original prompt on recovery', async () => {
        const harness = createHarness('recycled-pending');
        try {
            harness.monitor.init();
            const main = document.querySelector('main')!;
            main.innerHTML = roundHtml(7, 'Pending');
            main.querySelector('[data-turn="assistant"]')!.setAttribute('data-talvt-turn-state', 'streaming');
            await settle();
            main.innerHTML = roundHtml(8, 'Wrong prompt').replaceAll('assistant-slot-8', 'assistant-slot-7');
            await settle();
            expect(harness.repository.read().snapshot?.turns.length ?? 0).toBe(0);
            expect(harness.repository.readHostSlotIdentity('assistant-8')).toBeNull();
            main.innerHTML = roundHtml(7, 'Final answer');
            await settle();
            expect(harness.repository.read().snapshot?.turns[0]?.identity).toMatchObject({
                userMessageId: 'user-7', assistantMessageId: 'assistant-7',
            });
        } finally { harness.dispose(); }
    });

    it('retains the first generated position when another send starts before its body is captured', async () => {
        const harness = createHarness('back-to-back');
        const main = document.querySelector('main')!;
        Object.defineProperties(main, { clientHeight: { value: 500 }, scrollHeight: { value: 2500 } });
        vi.spyOn(harness.adapter, 'getConversationScrollRoot').mockReturnValue(main);
        main.innerHTML = roundHtml(1, 'First') + roundHtml(2, 'Second');
        const order = () => harness.repository.read().snapshot?.turns.map(turn => turn.identity.assistantMessageId);
        try {
            harness.monitor.init();
            await settle();
            for (const id of [3, 4]) {
                main.innerHTML = roundHtml(id, 'Pending');
                main.querySelector('[data-turn="assistant"]')!.setAttribute('data-talvt-turn-state', 'streaming');
                await settle(0);
            }
            expect(order()).toEqual(['assistant-1', 'assistant-2']);
            main.innerHTML = roundHtml(4, 'Fourth');
            await settle();
            expect(order()).toEqual(['assistant-1', 'assistant-2', 'assistant-4']);
            main.innerHTML = roundHtml(3, 'Third');
            await settle();
            expect(order()).toEqual(['assistant-1', 'assistant-2', 'assistant-3', 'assistant-4']);
        } finally { harness.dispose(); }
    });

    it('keeps a local generation seen on startup when it ends before the first debounce', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(3, 'Already generating');
        const owner = main.querySelector('[data-turn="assistant"]')!;
        owner.setAttribute('data-talvt-turn-state', 'streaming');
        const harness = createHarness('startup');
        const admission = vi.spyOn(harness.repository, 'admitHostBatch');
        try {
            harness.monitor.init();
            owner.setAttribute('data-talvt-turn-state', 'complete');
            await settle(60);
            expect(admission.mock.calls.find(([observations]) => observations.length)?.[5]?.userMessageId).toBe('user-3');
        } finally { harness.dispose(); }
    });

    it('replaces an already obtained assistant after same-owner regeneration finishes streaming', async () => {
        document.querySelector('main')!.innerHTML = roundHtml(1, 'Original answer');
        const harness = createHarness('regeneration');
        try {
            harness.monitor.init();
            await settle();
            expect(harness.repository.read().snapshot?.turns[0]?.identity.assistantMessageId).toBe('assistant-1');
            document.body.insertAdjacentHTML('beforeend', '<button data-testid="stop-button">Stop</button>');
            const message = document.querySelector('[data-message-author-role="assistant"]')!;
            message.setAttribute('data-message-id', 'assistant-new');
            message.querySelector('.markdown')!.textContent = 'Regenerated answer';
            await settle();
            expect(harness.repository.read().snapshot?.turns[0]?.identity.assistantMessageId).toBe('assistant-1');
            document.querySelector('[data-testid="stop-button"]')!.remove();
            await settle(60);
            expect(harness.repository.read().snapshot?.turns.map(turn => turn.identity.assistantMessageId)).toEqual(['assistant-new']);
            expect(harness.repository.read().snapshot?.turns[0]?.assistantMarkdown).toBe('Regenerated answer');
        } finally { harness.dispose(); }
    });

    it('lets the compiler decide meaningful content for a body with no text nodes', async () => {
        document.querySelector('main')!.innerHTML = roundHtml(1, '<img src="data:image/png;base64,AA==" alt="Diagram">');
        const harness = createHarness('visual-body');
        vi.mocked(harness.renderedCompiler.compile).mockImplementation(async request => {
            const result = await compiler().compile(request);
            if (result.kind !== 'ready') return result;
            return { ...result, assistant: { markdown: '[Visual block: Diagram]', text: 'Diagram' }, assistantRichBlocks: [richSvgBlock()] };
        });
        try {
            harness.monitor.init();
            await settle();
            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(1);
            expect(harness.repository.read().snapshot?.turns[0]?.assistantMarkdown).toBe('[Visual block: Diagram]');
            expect(harness.repository.read().snapshot?.turns[0]?.assistantRichBlocks).toEqual([richSvgBlock()]);
        } finally { harness.dispose(); }
    });

    it('carries same-owner proof through successive unfinished A to B to C regenerations', async () => {
        document.querySelector('main')!.innerHTML = roundHtml(1, 'Answer A');
        const harness = createHarness('successive-regeneration');
        try {
            harness.monitor.init();
            await settle();
            document.body.insertAdjacentHTML('beforeend', '<button data-testid="stop-button">Stop</button>');
            const message = document.querySelector('[data-message-author-role="assistant"]')!;
            message.setAttribute('data-message-id', 'assistant-b');
            message.querySelector('.markdown')!.textContent = 'Unfinished B';
            await settle();
            message.setAttribute('data-message-id', 'assistant-c');
            message.querySelector('.markdown')!.textContent = 'Answer C';
            await settle();
            expect(harness.repository.read().snapshot?.turns[0]?.identity.assistantMessageId).toBe('assistant-1');
            document.querySelector('[data-testid="stop-button"]')!.remove();
            await settle(60);
            expect(harness.repository.read().snapshot?.turns.map(turn => turn.identity.assistantMessageId)).toEqual(['assistant-c']);
            expect(harness.repository.read().snapshot?.turns[0]?.assistantMarkdown).toBe('Answer C');
        } finally { harness.dispose(); }
    });

    it('does not infer regeneration from a remounted slot with the same user and a different assistant', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(1, 'Original answer');
        const harness = createHarness('unproved-owner-reuse');
        try {
            harness.monitor.init();
            await settle();
            const before = harness.repository.read().snapshot;
            main.innerHTML = roundHtml(1, 'Different assistant').replace('data-message-id="assistant-1"', 'data-message-id="assistant-other"');
            await settle(60);
            expect(harness.repository.read().snapshot).toBe(before);
            expect(harness.repository.read().snapshot?.turns.map(turn => turn.identity.assistantMessageId)).toEqual(['assistant-1']);
        } finally { harness.dispose(); }
    });

    it('retains an immutable completed clone when virtualization unmounts its owner during compilation', async () => {
        document.querySelector('main')!.innerHTML = roundHtml(1, 'Obtained before unmount');
        const harness = createHarness('ordinary-unmount');
        const delegate = compiler().compile;
        vi.mocked(harness.renderedCompiler.compile).mockImplementationOnce(async request => {
            document.querySelector('main')!.replaceChildren();
            return delegate(request);
        });
        try {
            harness.monitor.init();
            await settle(60);
            expect(harness.repository.read().snapshot?.turns[0]?.assistantMarkdown).toBe('Obtained before unmount');
        } finally { harness.dispose(); }
    });

    it('rejects the first A clone after A to B to A before compilation resolves', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(1, 'Obsolete A');
        const harness = createHarness('aba-a');
        let release!: () => void;
        const blocked = new Promise<void>(resolve => { release = resolve; });
        const delegate = compiler().compile;
        vi.mocked(harness.renderedCompiler.compile).mockImplementationOnce(async request => { await blocked; return delegate(request); });
        try {
            harness.monitor.init();
            await settle();
            harness.setDocument('aba-b');
            harness.monitor.notifyRouteChanged(true);
            harness.setDocument('aba-a');
            main.innerHTML = roundHtml(1, 'Current A');
            harness.monitor.notifyRouteChanged(true);
            release();
            await settle(80);
            expect(harness.repository.read().snapshot?.turns.map(turn => turn.assistantMarkdown)).toEqual(['Current A']);
        } finally { release(); harness.dispose(); }
    });

    it('captures official-action messages already present at initialization', async () => {
        document.querySelector('main')!.innerHTML = roundHtml(1, 'Initial answer');
        const harness = createHarness('initial');

        try {
            harness.monitor.init();
            await settle();

            expect(harness.repository.read().snapshot?.turns).toMatchObject([
                {
                    userText: 'Question 1',
                    assistantMarkdown: 'Initial answer',
                    identity: { assistantMessageId: 'assistant-1' },
                },
            ]);
        } finally {
            harness.dispose();
        }
    });

    it('keeps slot indexing bounded per capture batch and recompiles only the changed body', async () => {
        document.querySelector('main')!.innerHTML = Array.from({ length: 30 }, (_, index) => (
            roundHtml(index + 1, `Answer ${index + 1}`)
        )).join('');
        const harness = createHarness('batch-slot-work');
        const map = vi.spyOn(Array.prototype, 'map');
        const slotPasses = () => map.mock.contexts.filter(value => (
            Array.isArray(value) && value.length === 60
            && value.every(slot => slot?.element instanceof HTMLElement && typeof slot.id === 'string')
        )).length;

        try {
            harness.monitor.init();
            await settle();

            expect(harness.repository.read().snapshot?.turns).toHaveLength(30);
            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(30);
            expect(slotPasses()).toBeLessThanOrEqual(3);

            map.mockClear();
            document.querySelector('[data-message-id="assistant-30"] .markdown')!.textContent = 'Changed last answer';
            await settle();

            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(31);
            expect(harness.repository.read().snapshot?.turns[29]?.assistantMarkdown).toBe('Changed last answer');
            expect(slotPasses()).toBeLessThanOrEqual(3);
        } finally {
            map.mockRestore();
            harness.dispose();
        }
    });

    it('captures the current one-slot-per-round page when the GET graph is unavailable', async () => {
        document.querySelector('main')!.innerHTML = `
          <div data-turn-key="user-1">
            <div data-content-search-turn-key="round-1">
              <div data-chatgpt-search-unit-key="round-1:0:user" data-chatgpt-search-message-ids="user-1">Question 1</div>
              <div class="group flex flex-col pb-2 pt-2">
                <div data-chatgpt-search-unit-key="round-1:2:assistant" data-chatgpt-search-message-ids="assistant-1 assistant-1">
                  <div data-markdown-text-style="assistant-message">Initial answer</div>
                </div>
                <div class="turn-action-controls"><button aria-label="复制">Copy</button></div>
              </div>
            </div>
          </div>`;
        const harness = createHarness('current-dom');
        try {
            harness.monitor.init();
            await settle();
            expect(harness.repository.read().snapshot?.turns).toMatchObject([{
                userText: 'Question 1',
                assistantMarkdown: 'Initial answer',
                identity: { turnId: 'round-1', userMessageId: 'user-1', assistantMessageId: 'assistant-1' },
            }]);
        } finally { harness.dispose(); }
    });

    it.each(['data-chatgpt-selection-message-id', 'data-dil-source-message-id', 'data-dil-message-id'])(
        'does not bind a new inner body to the old outer identity when %s updates first', async attribute => {
            document.querySelector('main')!.innerHTML = `<div data-turn-key="slot"><div data-content-search-turn-key="round">
              <div data-chatgpt-search-unit-key="round:0:user" data-chatgpt-search-message-ids="question">Question</div>
              <div><div data-chatgpt-search-unit-key="round:2:assistant" data-chatgpt-search-message-ids="answer-A">
                <div data-chatgpt-selection-message-id="answer-A"><div data-markdown-text-style="assistant-message">
                  <div data-dil-source-message-id="answer-A"><div data-dil-message-id="answer-A"><p>Original A</p></div></div>
                </div></div>
              </div><div class="turn-action-controls"><button>Copy</button></div></div>
            </div></div>`;
            const harness = createHarness('inner-identity');
            try {
                harness.monitor.init();
                await settle();
                expect(harness.repository.read().snapshot?.turns[0]?.assistantMarkdown).toBe('Original A');
                const message = document.querySelector<HTMLElement>('[data-chatgpt-search-unit-key$=":assistant"]')!;
                message.querySelector(`[${attribute}]`)!.setAttribute(attribute, 'answer-B');
                message.querySelector('p')!.textContent = 'New B body';
                await settle();
                expect(harness.repository.read().snapshot?.turns[0]?.assistantMarkdown).toBe('Original A');
                expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(1);
                expect(harness.adapter.getToolbarAnchorElement(message)).toBeNull();
                message.querySelector(`[${attribute}]`)!.setAttribute(attribute, 'answer-A');
                await settle();
                expect(harness.repository.read().snapshot?.turns[0]?.assistantMarkdown).toBe('New B body');
            } finally { harness.dispose(); }
        },
    );

    it('waits indefinitely for the official action row and reacts to its mutation once', async () => {
        document.querySelector('main')!.innerHTML = roundHtml(1, 'Delayed answer', false);
        const harness = createHarness('delayed');

        try {
            harness.monitor.init();
            await vi.advanceTimersByTimeAsync(30_000);
            expect(harness.renderedCompiler.compile).not.toHaveBeenCalled();

            document.querySelector('[data-turn="assistant"]')!.insertAdjacentHTML(
                'beforeend',
                '<div class="z-0 flex"><button data-testid="copy-turn-action-button">Copy</button></div>',
            );
            await settle();

            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(1);
            expect(harness.repository.read().snapshot?.turns).toHaveLength(1);
        } finally {
            harness.dispose();
        }
    });

    it('does not read while generation is active and reads after generation ends', async () => {
        document.querySelector('main')!.innerHTML = roundHtml(1, 'Streaming answer');
        document.body.insertAdjacentHTML('beforeend', '<button data-testid="stop-button">Stop</button>');
        const harness = createHarness('generation');

        try {
            harness.monitor.init();
            await settle();
            expect(harness.renderedCompiler.compile).not.toHaveBeenCalled();

            document.querySelector('[data-testid="stop-button"]')?.remove();
            await settle();

            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(1);
            expect(harness.repository.read().snapshot?.turns[0]?.assistantMarkdown).toBe('Streaming answer');
        } finally {
            harness.dispose();
        }
    });

    it('accepts an assistant-only mounted message', async () => {
        document.querySelector('main')!.innerHTML = assistantOnlyHtml(1, 'Assistant only');
        const harness = createHarness('assistant-only');

        try {
            harness.monitor.init();
            await settle();

            expect(harness.repository.read().snapshot?.turns[0]).toMatchObject({
                userText: '',
                assistantMarkdown: 'Assistant only',
                identity: { userMessageId: null, assistantMessageId: 'assistant-1' },
            });
        } finally {
            harness.dispose();
        }
    });

    it('adds a later message and retains a virtualized earlier message', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(1, 'Answer 1');
        const harness = createHarness('append-retain');

        try {
            harness.monitor.init();
            await settle();
            main.insertAdjacentHTML('beforeend', roundHtml(2, 'Answer 2'));
            await settle();
            main.querySelector('[data-turn="user"]')?.remove();
            main.querySelector('[data-turn="assistant"]')?.remove();
            await settle();

            expect(harness.repository.read().snapshot?.turns.map((item) => item.assistantMarkdown)).toEqual([
                'Answer 1',
                'Answer 2',
            ]);
        } finally {
            harness.dispose();
        }
    });

    it('does not recompile an unchanged completed message after a pure virtualized remount', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(1, 'Answer 1');
        const harness = createHarness('remount-idempotent');

        try {
            harness.monitor.init();
            await settle();
            const initialToken = harness.repository.read().snapshot?.contentToken;

            main.innerHTML = '';
            await settle();
            main.innerHTML = roundHtml(1, 'Answer 1');
            await settle();

            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(1);
            expect(harness.repository.read().snapshot?.contentToken).toBe(initialToken);
            expect(harness.repository.read().snapshot?.turns[0]?.assistantMarkdown).toBe('Answer 1');

            document.querySelector<HTMLElement>('.markdown.prose')!.textContent = 'Updated answer';
            await settle();

            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(2);
            expect(harness.repository.read().snapshot?.contentToken).not.toBe(initialToken);
            expect(harness.repository.read().snapshot?.turns[0]?.assistantMarkdown).toBe('Updated answer');
        } finally {
            harness.dispose();
        }
    });

    it('keeps a rejected capture retryable across remounts until a connecting topology admits it', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(1, 'Answer 1');
        const harness = createHarness('rejected-remount');

        try {
            harness.monitor.init();
            await settle();
            main.innerHTML = roundHtml(3, 'Answer 3');
            await settle();

            expect(harness.repository.read().snapshot?.turns.map((turn) => turn.identity.assistantMessageId)).toEqual([
                'assistant-1',
            ]);
            expect(harness.monitor.readDiagnosticsFacts().dirtyAssistantCount).toBe(1);
            const refusedCaptureCount = vi.mocked(harness.renderedCompiler.compile).mock.calls.length;
            await settle(5_000);
            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(refusedCaptureCount);

            main.innerHTML = '';
            await settle();
            main.innerHTML = roundHtml(3, 'Answer 3');
            await settle();
            expect(harness.monitor.readDiagnosticsFacts().dirtyAssistantCount).toBe(1);

            main.innerHTML = roundHtml(1, 'Answer 1') + roundHtml(2, 'Answer 2') + roundHtml(3, 'Answer 3');
            await settle();
            expect(harness.repository.read().snapshot?.turns.map((turn) => turn.identity.assistantMessageId)).toEqual([
                'assistant-1', 'assistant-2', 'assistant-3',
            ]);
            expect(harness.monitor.readDiagnosticsFacts().dirtyAssistantCount).toBe(0);
            const token = harness.repository.read().snapshot?.contentToken;
            const captureCount = vi.mocked(harness.renderedCompiler.compile).mock.calls.length;

            main.innerHTML = roundHtml(1, 'Answer 1') + roundHtml(2, 'Answer 2') + roundHtml(3, 'Answer 3');
            await settle();
            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(captureCount);
            expect(harness.repository.read().snapshot?.contentToken).toBe(token);
        } finally {
            harness.dispose();
        }
    });

    it('recompiles an assistant-only capture when its user prompt remounts', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = assistantOnlyHtml(1, 'Answer 1');
        const harness = createHarness('remount-prompt');

        try {
            harness.monitor.init();
            await settle();
            expect(harness.repository.read().snapshot?.turns[0]?.userText).toBe('');

            main.innerHTML = roundHtml(1, 'Answer 1');
            await settle();

            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(2);
            expect(harness.repository.read().snapshot?.turns[0]?.userText).toBe('Question 1');
        } finally {
            harness.dispose();
        }
    });

    it('fills the real prompt once when an exact assistant entity outlives its provisional outer marker', async () => {
        const main = document.querySelector('main')!;
        const assistant = `
            <section data-turn="assistant">
                <div data-message-author-role="assistant" data-message-id="assistant-1">
                    <div class="markdown prose">Answer 1</div>
                </div>
                <div class="z-0 flex"><button data-testid="copy-turn-action-button">Copy</button></div>
            </section>
        `;
        main.innerHTML = `<div data-turn-key="fallback-turn-0">${assistant}</div>`;
        const harness = createHarness('provisional-assistant-owner');

        try {
            harness.monitor.init();
            await settle();
            const initial = harness.repository.read().snapshot;
            expect(initial?.turns).toMatchObject([{
                identity: { userMessageId: null, assistantMessageId: 'assistant-1' },
                userText: '', assistantMarkdown: 'Answer 1',
            }]);
            expect(initial?.turns).toHaveLength(1);
            const turnId = initial!.turns[0]!.identity.turnId;

            main.innerHTML = `<div data-turn-key="opaque-stable-slot">
                <section data-turn="user">
                    <div data-message-author-role="user" data-message-id="user-1">
                        <div class="whitespace-pre-wrap">Question 1</div>
                    </div>
                </section>
                ${assistant}
            </div>`;
            await settle();

            const current = harness.repository.read().snapshot;
            expect(current?.turns).toHaveLength(1);
            expect(current?.turns[0]).toMatchObject({
                identity: { turnId, userMessageId: 'user-1', assistantMessageId: 'assistant-1' },
                userText: 'Question 1', assistantMarkdown: 'Answer 1',
            });
            expect(harness.repository.readDiagnosticsFacts().turnCount).toBe(1);
            expect(harness.monitor.readDiagnosticsFacts().admissionRejections?.['identity-conflict'] ?? 0).toBe(0);
        } finally {
            harness.dispose();
        }
    });

    it('recompiles a complete pair when its mounted user message hydrates later', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(1, 'Answer 1');
        const prompt = main.querySelector<HTMLElement>('[data-message-author-role="user"]');
        if (!prompt) throw new Error('fixture prompt is missing');
        prompt.textContent = '';
        const harness = createHarness('late-prompt-hydration');

        try {
            harness.monitor.init();
            await settle();
            expect(harness.repository.read().snapshot?.turns[0]?.userText).toBe('');

            prompt.textContent = 'Question 1 loaded after the pair mounted';
            await settle();

            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(2);
            expect(harness.repository.read().snapshot?.turns[0]?.userText).toBe(
                'Question 1 loaded after the pair mounted',
            );
        } finally {
            harness.dispose();
        }
    });

    it('keeps stable message order when historical loading renumbers host turn test ids', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(3, 'Answer 3') + roundHtml(4, 'Answer 4');
        Array.from(main.querySelectorAll<HTMLElement>('[data-turn]')).forEach((element, index) => {
            element.dataset.testid = `conversation-turn-${index + 5}`;
        });
        const harness = createHarness('renumbered-history');

        try {
            harness.monitor.init();
            await settle();

            main.insertAdjacentHTML('afterbegin', roundHtml(1, 'Answer 1') + roundHtml(2, 'Answer 2'));
            Array.from(main.querySelectorAll<HTMLElement>('[data-turn]')).forEach((element, index) => {
                element.dataset.testid = `conversation-turn-${index + 1}`;
            });
            await settle();

            expect(harness.repository.read().snapshot?.turns.map((item) => item.identity.assistantMessageId)).toEqual([
                'assistant-1',
                'assistant-2',
                'assistant-3',
                'assistant-4',
            ]);
        } finally {
            harness.dispose();
        }
    });

    it('preserves transient overlap before coalesced body capture sees a disjoint historical window', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = [4, 5, 6].map((index) => roundHtml(index, `Answer ${index}`)).join('');
        const harness = createHarness('transient-overlap');

        try {
            harness.monitor.init();
            await settle();
            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(3);

            main.innerHTML = [2, 3, 4].map((index) => roundHtml(index, `Answer ${index}`)).join('');
            await Promise.resolve();
            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(3);
            main.innerHTML = [1, 2, 3].map((index) => roundHtml(index, `Answer ${index}`)).join('');
            await settle();

            expect(harness.repository.read().snapshot?.turns.map((turn) => turn.identity.assistantMessageId)).toEqual([
                'assistant-1', 'assistant-2', 'assistant-3', 'assistant-4', 'assistant-5', 'assistant-6',
            ]);
            expect(harness.repository.read().snapshot?.turns.map((turn) => turn.assistantMarkdown)).toEqual([
                'Answer 1', 'Answer 2', 'Answer 3', 'Answer 4', 'Answer 5', 'Answer 6',
            ]);
        } finally {
            harness.dispose();
        }
    });

    it('fills a previously empty historical host slot at its original position', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = `
            <div data-turn-id-container="user-slot-1"></div>
            <div data-turn-id-container="assistant-slot-1"></div>
            ${roundHtml(2, 'Answer 2')}
            ${roundHtml(3, 'Answer 3')}
        `;
        const harness = createHarness('empty-history-slot');

        try {
            harness.monitor.init();
            await settle();
            expect(harness.repository.read().snapshot?.turns.map((item) => item.identity.assistantMessageId)).toEqual([
                'assistant-2',
                'assistant-3',
            ]);

            main.querySelector<HTMLElement>('[data-turn-id-container="user-slot-1"]')!.innerHTML = `
                <section data-turn="user" data-turn-id="user-slot-1" data-turn-id-container="user-slot-1">
                    <div data-message-author-role="user" data-message-id="user-1">
                        <div class="whitespace-pre-wrap">Question 1</div>
                    </div>
                </section>
            `;
            main.querySelector<HTMLElement>('[data-turn-id-container="assistant-slot-1"]')!.innerHTML = `
                <section data-turn="assistant" data-turn-id="assistant-slot-1" data-turn-id-container="assistant-slot-1">
                    <div data-message-author-role="assistant" data-message-id="assistant-1">
                        <div class="markdown prose">Answer 1</div>
                    </div>
                    <div class="z-0 flex"><button data-testid="copy-turn-action-button">Copy</button></div>
                </section>
            `;
            await settle();

            expect(harness.repository.read().snapshot?.turns.map((item) => item.identity.assistantMessageId)).toEqual([
                'assistant-1',
                'assistant-2',
                'assistant-3',
            ]);
        } finally {
            harness.dispose();
        }
    });

    it('updates an empty-slot topology without recompiling mounted bodies', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(1, 'Answer 1');
        const harness = createHarness('empty-slot-only');
        const admission = vi.spyOn(harness.repository, 'admitHostBatch');

        try {
            harness.monitor.init();
            await settle();
            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(1);
            admission.mockClear();

            main.insertAdjacentHTML('afterbegin', '<div data-turn-id-container="historical-empty-slot"></div>');
            await settle();

            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(1);
            expect(admission).toHaveBeenCalledWith([], [
                'historical-empty-slot',
                'user-slot-1',
                'assistant-slot-1',
            ], [{ hostSlotId: 'assistant-slot-1', assistantMessageId: 'assistant-1', userMessageId: null }], undefined, [], undefined);
            expect(admission.mock.calls.every(([observations]) => observations.length === 0)).toBe(true);
            expect(admission.mock.results.every((result) => (
                result.type === 'return' && result.value.admittedAssistantMessageIds.length === 0
            ))).toBe(true);
        } finally {
            harness.dispose();
        }
    });

    it('updates changed DOM content and leaves identical content token-stable', async () => {
        document.querySelector('main')!.innerHTML = roundHtml(1, 'Answer');
        const harness = createHarness('update');

        try {
            harness.monitor.init();
            await settle();
            const initialToken = harness.repository.read().snapshot?.contentToken;
            const content = document.querySelector<HTMLElement>('.markdown.prose')!;
            content.textContent = 'Answer';
            await settle();
            expect(harness.repository.read().snapshot?.contentToken).toBe(initialToken);

            content.textContent = 'Updated answer';
            await settle();
            expect(harness.repository.read().snapshot?.contentToken).not.toBe(initialToken);
            expect(harness.repository.read().snapshot?.turns[0]?.assistantMarkdown).toBe('Updated answer');
        } finally {
            harness.dispose();
        }
    });

    it('coalesces a large mutation burst into one capture', async () => {
        document.querySelector('main')!.innerHTML = roundHtml(1, 'token-0');
        const harness = createHarness('coalesced');
        const content = document.querySelector<HTMLElement>('.markdown.prose')!;

        try {
            harness.monitor.init();
            for (let index = 1; index <= 1_000; index += 1) content.textContent = `token-${index}`;
            await settle();

            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(1);
            expect(harness.repository.read().snapshot?.turns[0]?.assistantMarkdown).toBe('token-1000');
        } finally {
            harness.dispose();
        }
    });

    it('publishes obtained messages while hydration keeps producing mutations', async () => {
        document.querySelector('main')!.innerHTML = roundHtml(1, 'Ready answer');
        const harness = createHarness('continuous-hydration');
        const content = document.querySelector<HTMLElement>('.markdown.prose')!;
        try {
            harness.monitor.init();
            for (let index = 0; index < 12; index += 1) {
                content.textContent = `Hydration ${index}`;
                await Promise.resolve();
                await vi.advanceTimersByTimeAsync(10);
            }
            expect(harness.repository.read().snapshot?.turns).toHaveLength(1);
            expect(harness.renderedCompiler.compile).toHaveBeenCalled();
        } finally {
            harness.dispose();
        }
    });

    it('keeps obtained clones when a different message mounts during compilation', async () => {
        document.querySelector('main')!.innerHTML = roundHtml(1, 'Ready 1') + roundHtml(2, 'Ready 2');
        const harness = createHarness('progressive-capture');
        const delegate = compiler().compile;
        vi.mocked(harness.renderedCompiler.compile).mockImplementationOnce(async request => {
            document.querySelector('main')!.insertAdjacentHTML('beforeend', roundHtml(3, 'Ready 3'));
            return delegate(request);
        });
        try {
            harness.monitor.init();
            await settle();
            expect(harness.repository.read().snapshot?.turns).toHaveLength(2);
            await settle();
            expect(harness.repository.read().snapshot?.turns).toHaveLength(3);
        } finally {
            harness.dispose();
        }
    });

    it('does not bind an obsolete assistant clone when its connected owner changes identity during compilation', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(1, 'Obsolete answer');
        const harness = createHarness('owner-identity-change');
        let releaseCompilation!: () => void;
        const blockedCompilation = new Promise<void>((resolve) => { releaseCompilation = resolve; });
        const delegate = compiler().compile;
        vi.mocked(harness.renderedCompiler.compile).mockImplementationOnce(async (request) => {
            await blockedCompilation;
            return delegate(request);
        });

        try {
            harness.monitor.init();
            await settle();
            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(1);
            expect(harness.repository.read().snapshot).toBeNull();

            const owner = main.querySelector<HTMLElement>('[data-message-author-role="assistant"]')!;
            owner.setAttribute('data-message-id', 'assistant-2');
            owner.querySelector<HTMLElement>('.markdown.prose')!.textContent = 'Replacement answer';
            await Promise.resolve();
            expect(owner.isConnected).toBe(true);
            releaseCompilation();
            await settle(60);

            expect(harness.repository.read().snapshot?.turns).toMatchObject([{
                identity: { assistantMessageId: 'assistant-2' },
                assistantMarkdown: 'Replacement answer',
            }]);
            expect(harness.repository.read().snapshot?.turns).toHaveLength(1);
        } finally {
            releaseCompilation();
            harness.dispose();
        }
    });

    it('does not bind an obsolete detached clone when the connected host slot contains a replacement message', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(1, 'Obsolete answer');
        const harness = createHarness('slot-owner-replacement');
        let releaseCompilation!: () => void;
        const blockedCompilation = new Promise<void>((resolve) => { releaseCompilation = resolve; });
        const delegate = compiler().compile;
        vi.mocked(harness.renderedCompiler.compile).mockImplementationOnce(async (request) => {
            await blockedCompilation;
            return delegate(request);
        });

        try {
            harness.monitor.init();
            await settle();
            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(1);
            expect(harness.repository.read().snapshot).toBeNull();

            const slot = main.querySelector<HTMLElement>('[data-turn-id-container="assistant-slot-1"]')!;
            const originalMessage = slot.querySelector<HTMLElement>('[data-message-author-role="assistant"]')!;
            const replacement = document.createElement('div');
            replacement.setAttribute('data-message-author-role', 'assistant');
            replacement.setAttribute('data-message-id', 'assistant-2');
            replacement.innerHTML = '<div class="markdown prose">Replacement answer</div>';
            originalMessage.replaceWith(replacement);
            await Promise.resolve();
            expect(originalMessage.isConnected).toBe(false);
            expect(slot.isConnected).toBe(true);
            releaseCompilation();
            await settle(60);

            expect(harness.repository.read().snapshot?.turns).toMatchObject([{
                identity: { assistantMessageId: 'assistant-2' },
                assistantMarkdown: 'Replacement answer',
            }]);
            expect(harness.repository.read().snapshot?.turns).toHaveLength(1);
        } finally {
            releaseCompilation();
            harness.dispose();
        }
    });

    it('rejects an obsolete detached clone when the reused slot has a contradictory inner owner', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(1, 'Obsolete answer');
        const harness = createHarness('slot-inner-conflict');
        let releaseCompilation!: () => void;
        const blocked = new Promise<void>(resolve => { releaseCompilation = resolve; });
        const delegate = compiler().compile;
        vi.mocked(harness.renderedCompiler.compile).mockImplementationOnce(async request => {
            await blocked;
            return delegate(request);
        });
        try {
            harness.monitor.init();
            await settle();
            const oldMessage = main.querySelector<HTMLElement>('[data-message-author-role="assistant"]')!;
            const replacement = document.createElement('div');
            replacement.setAttribute('data-message-author-role', 'assistant');
            replacement.setAttribute('data-message-id', 'assistant-1');
            replacement.innerHTML = '<div class="markdown prose"><div data-dil-source-message-id="assistant-2">New body</div></div>';
            oldMessage.replaceWith(replacement);
            await Promise.resolve();
            releaseCompilation();
            await settle(60);
            expect(harness.repository.read().snapshot).toBeNull();
            expect(harness.adapter.getMessageId(replacement)).toBeNull();
        } finally { releaseCompilation(); harness.dispose(); }
    });

    it('fences a compiled observation when its document changes before compilation finishes', async () => {
        const main = document.querySelector('main')!;
        main.innerHTML = roundHtml(1, 'Answer from A');
        const harness = createHarness('route-a');
        let releaseCompilation!: () => void;
        const blockedCompilation = new Promise<void>((resolve) => { releaseCompilation = resolve; });
        const delegate = compiler().compile;
        vi.mocked(harness.renderedCompiler.compile).mockImplementationOnce(async (request) => {
            await blockedCompilation;
            return delegate(request);
        });

        try {
            harness.monitor.init();
            await settle();
            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(1);
            expect(harness.repository.read().snapshot).toBeNull();

            harness.setDocument('route-b');
            main.innerHTML = roundHtml(2, 'Answer from B');
            harness.monitor.notifyRouteChanged(true);
            releaseCompilation();
            await settle(60);

            expect(harness.repository.read().document?.key).toBe(documentRef('route-b').key);
            expect(harness.repository.read().snapshot?.turns.map((turn) => turn.assistantMarkdown)).toEqual([
                'Answer from B',
            ]);
        } finally {
            releaseCompilation();
            harness.dispose();
        }
    });

    it('does not admit a compiled observation after the monitor is disposed', async () => {
        document.querySelector('main')!.innerHTML = roundHtml(1, 'Late answer');
        const harness = createHarness('dispose-inflight');
        let releaseCompilation!: () => void;
        const blockedCompilation = new Promise<void>((resolve) => { releaseCompilation = resolve; });
        const delegate = compiler().compile;
        vi.mocked(harness.renderedCompiler.compile).mockImplementationOnce(async (request) => {
            await blockedCompilation;
            return delegate(request);
        });

        try {
            harness.monitor.init();
            await settle();
            expect(harness.renderedCompiler.compile).toHaveBeenCalledTimes(1);
            harness.monitor.dispose();
            releaseCompilation();
            await settle();

            expect(harness.repository.read().snapshot).toBeNull();
            expect(harness.monitor.readDiagnosticsFacts().dirtyAssistantCount).toBe(0);
        } finally {
            releaseCompilation();
            harness.dispose();
        }
    });

    it('rescans mounted content on a page lifecycle wake', async () => {
        document.querySelector('main')!.innerHTML = roundHtml(1, 'Wake answer');
        const harness = createHarness('wake');

        try {
            harness.monitor.init();
            await settle();
            harness.monitor.notifyPageShow();
            await settle();

            expect(harness.repository.read().snapshot?.turns[0]?.assistantMarkdown).toBe('Wake answer');
            expect(harness.monitor.readDiagnosticsFacts().stableCaptureCount).toBe(2);
        } finally {
            harness.dispose();
        }
    });
});
