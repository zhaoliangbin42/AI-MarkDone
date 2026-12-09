import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatGPTReplyOutlineController } from '@/ui/content/controllers/ChatGPTReplyOutlineController';
import type { ConversationSurfaceFrameV1, ConversationSurfacePortV1 } from '@/contracts/conversationSurface';

type FrameListener = (frame: ConversationSurfaceFrameV1) => void;
const controllers: ChatGPTReplyOutlineController[] = [];
let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;

beforeEach(() => {
    frames = new Map();
    nextFrame = 0;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
        frames.set(++nextFrame, callback);
        return nextFrame;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});

afterEach(() => {
    controllers.splice(0).forEach(controller => controller.dispose());
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function flushFrame(): void {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach(callback => callback(0));
}

function rect(top: number, bottom: number, left = 400): DOMRect {
    return { top, bottom, left, right: left + 600, width: 600, height: bottom - top, x: left, y: top, toJSON: () => ({}) };
}

function fixture(replyCount = 1) {
    const roots = Array.from({ length: replyCount }, (_, index) => {
        const root = document.createElement('article');
        root.innerHTML = '<h2>Overview</h2><p>Body</p><h3>Details</h3>';
        document.body.append(root);
        vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(rect(index === 0 ? 40 : 1000 + index * 100, index === 0 ? 800 : 1100 + index * 100));
        root.querySelectorAll('h2,h3').forEach((heading, headingIndex) => {
            vi.spyOn(heading, 'getBoundingClientRect').mockReturnValue(rect(60 + headingIndex * 100, 90 + headingIndex * 100));
        });
        return root;
    });
    const frame = {
        obtainedTurns: roots.map((root, index) => ({
            turn: {
                key: `assistant-${index}`, ordinal: index + 1,
                identity: { turnId: `turn-${index}`, assistantMessageId: `assistant-${index}`, userMessageId: `user-${index}` },
                userText: 'Question', assistantMarkdown: '## Overview\nBody\n### Details',
            },
            materialization: { assistantElement: root },
        })),
    } as unknown as ConversationSurfaceFrameV1;
    let listener: FrameListener | undefined;
    const surface = {
        readFrame: () => frame,
        subscribeFrame: (callback: FrameListener) => { listener = callback; return () => { listener = undefined; }; },
    } as ConversationSurfacePortV1;
    const controller = new ChatGPTReplyOutlineController(surface);
    controllers.push(controller);
    return { controller, roots, frame, emit: () => listener?.(frame) };
}

function scroll(): void {
    document.dispatchEvent(new Event('scroll'));
    flushFrame();
}

describe('reply outline scroll work', () => {
    it('does no heading capture or geometry work while disabled and captures the latest root on re-enable', () => {
        const { controller, roots, frame, emit } = fixture(20);
        const queries = roots.map(root => vi.spyOn(root, 'querySelectorAll'));
        controller.setSettings(false, 100);
        controller.init();
        emit();
        scroll();
        expect(queries.every(query => query.mock.calls.length === 0)).toBe(true);
        expect(roots.every(root => vi.mocked(root.getBoundingClientRect).mock.calls.length === 0)).toBe(true);

        const replacement = document.createElement('article');
        replacement.innerHTML = '<h2>Overview</h2><h3>Details</h3>';
        document.body.append(replacement);
        vi.spyOn(replacement, 'getBoundingClientRect').mockReturnValue(rect(40, 800));
        (frame.obtainedTurns[0]!.materialization as { assistantElement: HTMLElement }).assistantElement = replacement;
        roots[0]!.remove();
        emit();
        controller.setSettings(true, 100);
        flushFrame();
        expect(document.getElementById('aimd-reply-outline')?.hidden).toBe(false);
        expect(replacement.getBoundingClientRect).toHaveBeenCalled();
        expect(document.getElementById('aimd-reply-outline')?.shadowRoot?.querySelectorAll('button')).toHaveLength(2);
    });

    it('stops reading later replies once the first containing reply is proven', () => {
        const { controller, roots } = fixture(20);
        controller.init();
        flushFrame();
        roots.forEach(root => vi.mocked(root.getBoundingClientRect).mockClear());
        scroll();
        expect(roots[0]!.getBoundingClientRect).toHaveBeenCalledOnce();
        expect(roots.slice(1).every(root => vi.mocked(root.getBoundingClientRect).mock.calls.length === 0)).toBe(true);
    });

    it.each([
        { boxes: [[200, 900], [40, 800]], active: 1 },
        { boxes: [[40, 800], [20, 850]], active: 0 },
        { boxes: [[350, 900], [100, 800]], active: 0 },
        { boxes: [[-300, 80], [80, 800]], active: 1 },
    ])('keeps source-order containing/upcoming precedence for $boxes', ({ boxes, active }) => {
        const { controller, roots } = fixture(boxes.length);
        const clickTargets = roots.map((root, index) => {
            vi.mocked(root.getBoundingClientRect).mockReturnValue(rect(boxes[index]![0]!, boxes[index]![1]!));
            const heading = root.querySelector('h2')!;
            heading.scrollIntoView = vi.fn();
            return heading.scrollIntoView;
        });
        controller.init();
        flushFrame();
        const button = document.getElementById('aimd-reply-outline')!.shadowRoot!.querySelector<HTMLButtonElement>('button')!;
        button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        button.click();
        clickTargets.forEach((target, index) => expect(target).toHaveBeenCalledTimes(index === active ? 1 : 0));
    });

    it('reads geometry before changing outline styles during reply movement', () => {
        const { controller, roots } = fixture();
        controller.init();
        flushFrame();
        const host = document.getElementById('aimd-reply-outline')!;
        const events: string[] = [];
        vi.mocked(roots[0]!.getBoundingClientRect).mockImplementation(() => { events.push('read'); return rect(200, 900); });
        roots[0]!.querySelectorAll('h2,h3').forEach(heading => {
            vi.mocked(heading.getBoundingClientRect).mockImplementation(() => { events.push('read'); return rect(220, 250); });
        });
        const getStyle = globalThis.getComputedStyle;
        vi.spyOn(globalThis, 'getComputedStyle').mockImplementation(element => { events.push('read'); return getStyle(element); });
        const setProperty = host.style.setProperty.bind(host.style);
        vi.spyOn(host.style, 'setProperty').mockImplementation((name, value, priority) => { events.push('write'); setProperty(name, value, priority); });
        scroll();
        expect(events).toContain('write');
        expect(events.slice(events.indexOf('write'))).not.toContain('read');
    });

    it('makes no DOM or style mutations when a scroll frame leaves the presentation unchanged', () => {
        const { controller } = fixture();
        controller.init();
        flushFrame();
        const host = document.getElementById('aimd-reply-outline')!;
        const observer = new MutationObserver(() => undefined);
        observer.observe(host, { attributes: true });
        observer.observe(host.shadowRoot!, { subtree: true, attributes: true, childList: true });
        scroll();
        const records = observer.takeRecords();
        observer.disconnect();
        expect(records).toHaveLength(0);
    });

    it('recaptures same-root heading replacements and uses the replacement in the real click path', () => {
        const { controller, roots, emit } = fixture();
        controller.init();
        flushFrame();
        const oldHeading = roots[0]!.querySelector('h3')!;
        const replacement = document.createElement('h3');
        replacement.textContent = 'Details';
        replacement.scrollIntoView = vi.fn();
        oldHeading.replaceWith(replacement);
        emit();
        flushFrame();
        const button = document.getElementById('aimd-reply-outline')!.shadowRoot!.querySelectorAll<HTMLButtonElement>('button')[1]!;
        button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
        button.click();
        expect(replacement.scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
    });

    it('keeps live reply bounds through approach, sticky hold, bottom push-out and late layout growth', () => {
        const { controller, roots } = fixture();
        controller.init();
        flushFrame();
        const host = document.getElementById('aimd-reply-outline')!;
        for (const [top, bottom, expected] of [[300, 900, 300], [40, 900, 80], [-200, 100, 70], [-200, 300, 80]]) {
            vi.mocked(roots[0]!.getBoundingClientRect).mockReturnValue(rect(top!, bottom!));
            scroll();
            expect(host.style.top).toBe(`${expected}px`);
            expect(host.hidden).toBe(false);
        }
        vi.mocked(roots[0]!.getBoundingClientRect).mockReturnValue(rect(-200, 80));
        scroll();
        expect(host.hidden).toBe(true);
    });

    it('updates only the former and next active heading when the active section changes', () => {
        const { controller, roots } = fixture();
        controller.init();
        flushFrame();
        const host = document.getElementById('aimd-reply-outline')!;
        const buttons = [...host.shadowRoot!.querySelectorAll<HTMLButtonElement>('button')];
        expect(buttons[0]!.getAttribute('aria-current')).toBe('location');
        const observer = new MutationObserver(() => undefined);
        observer.observe(host.shadowRoot!, { subtree: true, attributes: true, childList: true });
        vi.mocked(roots[0]!.querySelector('h3')!.getBoundingClientRect).mockReturnValue(rect(90, 120));
        scroll();
        const records = observer.takeRecords();
        observer.disconnect();
        expect(records).toHaveLength(4);
        expect(records.every(record => record.target === buttons[0] || record.target === buttons[1])).toBe(true);
        expect(buttons[0]!.getAttribute('aria-current')).toBeNull();
        expect(buttons[1]!.getAttribute('aria-current')).toBe('location');
        expect(host.shadowRoot!.querySelectorAll('button')[0]).toBe(buttons[0]);
    });

    it('cancels pending scroll work on dispose and ignores later host events', () => {
        const { controller, roots, emit } = fixture();
        controller.init();
        flushFrame();
        roots.forEach(root => vi.mocked(root.getBoundingClientRect).mockClear());
        document.dispatchEvent(new Event('scroll'));
        controller.dispose();
        emit();
        scroll();
        expect(roots[0]!.getBoundingClientRect).not.toHaveBeenCalled();
        expect(document.getElementById('aimd-reply-outline')).toBeNull();
    });
});
