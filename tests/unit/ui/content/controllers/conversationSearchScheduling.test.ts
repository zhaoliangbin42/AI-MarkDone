import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConversationTurnV1 } from '@/contracts/conversationContent';
import type { ConversationSurfaceFrameV1, ConversationSurfacePortV1 } from '@/contracts/conversationSurface';
import { ChatGPTConversationSearchController } from '@/ui/content/controllers/ChatGPTConversationSearchController';
import { semanticContent } from '@/services/semantic-content/SemanticContent';
import { conversationSearchText } from '@/services/content/conversationSearch';

const disposers: Array<() => void> = [];
afterEach(() => {
    disposers.splice(0).forEach(dispose => dispose());
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

function turn(index: number, body = `old-match ${index}`): ConversationTurnV1 {
    return { key: `a${index}`, ordinal: index + 1, identity: { turnId: `t${index}`, userMessageId: `u${index}`, assistantMessageId: `a${index}` }, userText: `Question ${index}`, assistantMarkdown: body };
}

function fixture(turns = Array.from({ length: 30 }, (_, index) => turn(index)), mountedRoot?: HTMLElement) {
    let frame = { document: { key: 'd' }, snapshot: { contentToken: '1', turns }, obtainedTurns: mountedRoot ? turns.map(value => ({ turn: value, materialization: { assistantElement: mountedRoot } })) : [] } as unknown as ConversationSurfaceFrameV1;
    let listener: ((frame: ConversationSurfaceFrameV1) => void) | null = null;
    const surface = { readFrame: () => frame, subscribeFrame: (next: typeof listener) => { listener = next; return () => { listener = null; }; } } as ConversationSurfacePortV1;
    const ui = new ChatGPTConversationSearchController(surface, { navigate: vi.fn(), cancelActive: vi.fn() }, { showSearchPreview: vi.fn(), hideSearchPreview: vi.fn() });
    disposers.push(() => ui.dispose());
    const trigger = document.createElement('button'); trigger.addEventListener('click', () => ui.open()); document.body.append(trigger);
    trigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true })); trigger.click();
    const root = document.getElementById('aimd-conversation-search')!.shadowRoot!;
    const input = root.querySelector('input')!;
    return {
        ui, root, input,
        query(value: string) { input.value = value; input.dispatchEvent(new Event('input')); },
        replace(nextTurns: ConversationTurnV1[], key = 'd') {
            frame = { document: { key }, snapshot: { contentToken: '2', turns: nextTurns }, obtainedTurns: [] } as unknown as ConversationSurfaceFrameV1;
            listener?.(frame);
        },
    };
}

function useDeterministicBudget(): void {
    vi.useFakeTimers();
    let time = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => time += 10);
}

describe('conversation search scheduling through the search input', () => {
    it('yields a cold search before projecting the whole conversation and publishes only complete results', async () => {
        useDeterministicBudget();
        const f = fixture(), compile = vi.spyOn(semanticContent, 'compile');
        f.query('old-match');
        expect(compile.mock.calls.length).toBeLessThan(30);
        expect(f.root.querySelector('.hit')).toBeNull();
        expect(f.root.querySelector('[role="dialog"]')?.getAttribute('aria-busy')).toBe('true');
        await vi.runAllTimersAsync();
        expect(f.root.querySelectorAll('.hit')).toHaveLength(30);
        expect(f.root.querySelectorAll('mark')).toHaveLength(30);
        expect(f.root.querySelector('[role="dialog"]')?.getAttribute('aria-busy')).toBe('false');
    });

    it('cancels the previous input before its queued slices can replace the new query', async () => {
        useDeterministicBudget();
        const f = fixture(Array.from({ length: 30 }, (_, index) => turn(index, index === 29 ? 'new-only' : 'old-match')));
        f.query('old-match');
        expect(f.root.querySelector('.hit')).toBeNull();
        f.query('new-only');
        await vi.runAllTimersAsync();
        expect(f.root.querySelectorAll('.hit')).toHaveLength(1);
        expect(f.root.querySelector('mark')?.textContent).toBe('new-only');
    });

    it('withdraws queued projections during composition and resumes from the completed input', async () => {
        useDeterministicBudget();
        const f = fixture(), compile = vi.spyOn(semanticContent, 'compile');
        f.query('old-match');
        expect(f.root.querySelector('.hit')).toBeNull();
        f.input.dispatchEvent(new Event('compositionstart'));
        const count = compile.mock.calls.length;
        f.query('Question');
        await vi.runAllTimersAsync();
        expect(compile).toHaveBeenCalledTimes(count);
        expect(f.root.querySelector('.hit')).toBeNull();
        f.input.dispatchEvent(new Event('compositionend'));
        await vi.runAllTimersAsync();
        expect(f.root.querySelectorAll('.hit')).toHaveLength(30);
        expect(f.root.querySelector('.hit')?.getAttribute('data-role')).toBe('user');
    });

    it.each(['escape', 'dispose', 'route'] as const)('withdraws pending work on %s', async mode => {
        useDeterministicBudget();
        const f = fixture(), compile = vi.spyOn(semanticContent, 'compile');
        f.query('old-match');
        expect(f.root.querySelector('[role="dialog"]')?.getAttribute('aria-busy')).toBe('true');
        const count = compile.mock.calls.length;
        if (mode === 'escape') f.input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
        else if (mode === 'dispose') f.ui.dispose();
        else f.replace([turn(0, 'new')], 'another-document');
        await vi.runAllTimersAsync();
        expect(compile).toHaveBeenCalledTimes(count);
        expect(document.getElementById('aimd-conversation-search')).toBeNull();
    });

    it('restarts on a content revision and cannot publish obsolete body matches', async () => {
        useDeterministicBudget();
        const f = fixture(); f.query('match');
        expect(f.root.querySelector('.hit')).toBeNull();
        f.replace([turn(40, 'current match')]);
        await vi.runAllTimersAsync();
        expect(f.root.querySelectorAll('.hit')).toHaveLength(1);
        expect(f.root.querySelector('.snippet')?.textContent).toBe('current match');
    });

    it('completes a small cached query in the input event without a scheduled delay', () => {
        const item = turn(0, 'warm match'); conversationSearchText(item, 'assistant');
        const f = fixture([item]); f.query('match');
        expect(f.root.querySelector('.snippet')?.textContent).toBe('warm match');
        expect(f.root.querySelector('[role="dialog"]')?.getAttribute('aria-busy')).toBe('false');
    });

    it('coalesces the selected occurrence flash on scroll and reuses its rectangles until cleanup', async () => {
        vi.useFakeTimers();
        const frames: FrameRequestCallback[] = [];
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frames.push(callback); return frames.length; });
        const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
        vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
        const rect = { left: 5, top: 5, right: 55, bottom: 25, width: 50, height: 20 };
        const getRects = vi.fn(() => [rect]);
        const createRange = document.createRange.bind(document);
        vi.spyOn(document, 'createRange').mockImplementation(() => Object.assign(createRange(), {
            getBoundingClientRect: () => rect, getClientRects: getRects,
        }));
        const mounted = document.createElement('article'); mounted.textContent = 'before match after'; document.body.append(mounted);
        const f = fixture([turn(0, mounted.textContent)], mounted); f.query('match');
        const hit = f.root.querySelector<HTMLButtonElement>('.hit')!;
        hit.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true })); hit.click();
        const flash = document.querySelector('[data-aimd-role="search-occurrence-flash"]')!.shadowRoot!;
        const piece = flash.querySelector('.match'); expect(piece).not.toBeNull(); expect(getRects).toHaveBeenCalledOnce();
        for (let index = 0; index < 20; index++) document.dispatchEvent(new Event('scroll'));
        window.dispatchEvent(new Event('resize'));
        expect(getRects).toHaveBeenCalledOnce(); expect(frames).toHaveLength(1);
        frames[0]!(0); expect(getRects).toHaveBeenCalledTimes(2); expect(flash.querySelector('.match')).toBe(piece);
        document.dispatchEvent(new Event('scroll'));
        await vi.advanceTimersByTimeAsync(2000);
        expect(cancel).toHaveBeenCalledWith(2);
        expect(document.querySelector('[data-aimd-role="search-occurrence-flash"]')).toBeNull();
    });
});
