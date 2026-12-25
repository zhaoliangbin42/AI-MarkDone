import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConversationTurnV1 } from '@/contracts/conversationContent';
import type { ConversationSurfaceFrameV1, ConversationSurfacePortV1 } from '@/contracts/conversationSurface';
import { ChatGPTConversationSearchController } from '@/ui/content/controllers/ChatGPTConversationSearchController';
import { semanticContent } from '@/services/semantic-content/SemanticContent';
import { conversationSearchText } from '@/services/content/conversationSearch';
import { getDefaultShortcutBindings } from '@/core/shortcuts';
import { ChatGPTShortcutController } from '@/ui/content/shortcuts/ChatGPTShortcutController';
import { getTopDialogKeyboardScopeRoot } from '@/ui/content/components/dialogKeyboardScope';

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

function fixture(turns = Array.from({ length: 30 }, (_, index) => turn(index)), mountedRoot?: HTMLElement, shortcutTarget?: HTMLElement) {
    let frame = { document: { key: 'd' }, snapshot: { contentToken: '1', turns }, obtainedTurns: mountedRoot ? turns.map(value => ({ turn: value, materialization: { assistantElement: mountedRoot } })) : [] } as unknown as ConversationSurfaceFrameV1;
    let listener: ((frame: ConversationSurfaceFrameV1) => void) | null = null;
    const surface = { readFrame: () => frame, subscribeFrame: (next: typeof listener) => { listener = next; return () => { listener = null; }; } } as ConversationSurfacePortV1;
    const ui = new ChatGPTConversationSearchController(surface, { navigate: vi.fn(), cancelActive: vi.fn() }, { showSearchPreview: vi.fn(), hideSearchPreview: vi.fn() });
    disposers.push(() => ui.dispose());
    if (shortcutTarget) {
        const shortcuts = new ChatGPTShortcutController({
            search: () => { ui.open(); return true; },
            copy: () => false, selection: () => false, navigate: () => false,
            prompts: {
                hasKeyboardFocus: event => event.composedPath().includes(shortcutTarget),
                canOpenSuggestions: () => false, openSuggestions: async () => false, openManager: async () => undefined,
            },
        });
        shortcuts.init();
        shortcuts.setActive(true);
        disposers.push(() => shortcuts.dispose());
        vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
        const binding = getDefaultShortcutBindings()['navigation.search']!;
        const open = new KeyboardEvent('keydown', {
            key: 'f', code: binding.code, ctrlKey: binding.primary, shiftKey: binding.shift, altKey: binding.alt,
            bubbles: true, composed: true, cancelable: true,
        });
        shortcutTarget.dispatchEvent(open);
        expect(open.defaultPrevented).toBe(true);
    } else {
        const trigger = document.createElement('button'); trigger.addEventListener('click', () => ui.open()); document.body.append(trigger);
        trigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true })); trigger.click();
    }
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

function press(target: EventTarget, key: string, options: KeyboardEventInit = {}) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true, ...options });
    target.dispatchEvent(event);
    return event;
}

function useDeterministicBudget(): void {
    vi.useFakeTimers();
    let time = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => time += 10);
}

describe('conversation search scheduling through the search input', () => {
    it('appends more matches without dropping earlier rows or restarting keyboard navigation', async () => {
        const f = fixture([turn(0, 'match '.repeat(205))]);
        f.query('match');
        const rows = () => f.root.querySelectorAll<HTMLButtonElement>('.hit[data-role]');
        await vi.waitFor(() => expect(rows()).toHaveLength(100));
        const first = rows()[0]!;
        for (const [offset, count] of [[100, 200], [200, 205]] as const) {
            const more = f.root.querySelector<HTMLButtonElement>('.results button:last-child')!;
            more.focus();
            more.click();
            await vi.waitFor(() => expect(rows()).toHaveLength(count));
            expect(rows()[0] === first).toBe(true);
            expect(f.root.activeElement === rows()[offset]).toBe(true);
        }
        expect(f.root.querySelectorAll('.hit')).toHaveLength(205);
        f.query('other');
        await vi.waitFor(() => expect(rows()).toHaveLength(0));
    });
    it('wraps Tab after the real search shortcut and restores the shadow opener without scrolling', () => {
        const host = document.createElement('div');
        document.body.append(host);
        const shadow = host.attachShadow({ mode: 'open' });
        const opener = document.createElement('input');
        shadow.append(opener);
        opener.focus();
        const focus = vi.spyOn(opener, 'focus');
        const f = fixture([], undefined, opener);
        expect.soft(getTopDialogKeyboardScopeRoot() === f.root.host).toBe(true);
        const close = f.root.querySelector<HTMLButtonElement>('button.close')!;
        expect.soft(press(f.input, 'Tab', { shiftKey: true }).defaultPrevented).toBe(true);
        expect.soft(f.root.activeElement === close).toBe(true);
        expect.soft(press(close, 'Tab').defaultPrevented).toBe(true);
        expect.soft(f.root.activeElement === f.input).toBe(true);
        press(f.input, 'Escape');
        expect(getTopDialogKeyboardScopeRoot()).toBeNull();
        expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
        expect(shadow.activeElement === opener).toBe(true);
    });

    it('does not let a later dispose steal focus back to a previous opener', () => {
        const opener = document.createElement('button');
        const next = document.createElement('input');
        document.body.append(opener, next);
        opener.focus();
        const f = fixture([]);
        press(f.input, 'Escape');
        expect(document.activeElement === opener).toBe(true);
        next.focus();
        f.ui.dispose();
        expect(document.activeElement === next).toBe(true);
    });

    it('keeps IME and already handled Escape in the field and isolates input from the host', () => {
        const f = fixture([]);
        const leak = vi.fn();
        document.addEventListener('keydown', leak);
        document.addEventListener('input', leak);
        try {
            f.input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
            f.input.dispatchEvent(new Event('compositionstart'));
            expect(press(f.input, 'Escape').defaultPrevented).toBe(false);
            f.input.dispatchEvent(new Event('compositionend'));
            expect(press(f.input, 'Escape', { isComposing: true }).defaultPrevented).toBe(false);
            const ime = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true });
            Object.defineProperty(ime, 'keyCode', { value: 229 });
            f.input.dispatchEvent(ime);
            expect.soft(ime.defaultPrevented).toBe(false);
            f.input.addEventListener('keydown', event => event.preventDefault(), { once: true });
            press(f.input, 'Escape');
            expect.soft(f.root.host.isConnected).toBe(true);
            expect(leak).not.toHaveBeenCalled();
        } finally {
            document.removeEventListener('keydown', leak);
            document.removeEventListener('input', leak);
        }
    });

    it('moves back to the query from the first result and retains keyboard access after a content refresh', async () => {
        const f = fixture([turn(0)]);
        f.query('match');
        await vi.waitFor(() => expect(f.root.querySelector('.hit')).not.toBeNull());
        const first = f.root.querySelector<HTMLButtonElement>('.hit')!;
        press(f.input, 'ArrowDown');
        expect(f.root.activeElement === first).toBe(true);
        press(first, 'ArrowUp');
        expect.soft(f.root.activeElement === f.input).toBe(true);
        first.focus();
        f.replace([turn(1, 'another match')]);
        expect(f.root.activeElement === f.input).toBe(true);
    });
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
        expect(f.root.textContent).toMatch(/\.title\s*\{[^}]*font-size:\s*var\(--aimd-text-item\)/);
        expect(f.root.textContent).toMatch(/input::placeholder\s*\{[^}]*color:\s*var\(--aimd-text-secondary\)/);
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
