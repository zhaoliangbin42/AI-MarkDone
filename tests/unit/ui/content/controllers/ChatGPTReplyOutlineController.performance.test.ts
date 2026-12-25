import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as locale from '@/ui/content/components/i18n';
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
    it('updates the compact icon and its accessible name on locale changes without rebuilding the list', () => {
        const dispose = vi.fn();
        const subscribe = vi.spyOn(locale, 'subscribeLocaleChange').mockReturnValue(dispose);
        const { controller } = fixture();
        controller.setSettings(true, 100, 'page', 'click', { outlineCollapsed: true });
        controller.init();
        flushFrame();
        const shadow = document.getElementById('aimd-reply-outline')!.shadowRoot!;
        const button = shadow.querySelector<HTMLButtonElement>('.outline-toggle')!;
        button.click();
        vi.spyOn(locale, 't').mockReturnValue('回复大纲');
        expect(subscribe).toHaveBeenCalledOnce();
        subscribe.mock.calls[0]![0]('zh_CN');
        expect(button.textContent).toBe('回复大纲');
        expect(button.getAttribute('aria-label')).toBe('回复大纲');
        expect(button.getAttribute('aria-expanded')).toBe('true');
        controller.dispose();
        expect(dispose).toHaveBeenCalledOnce();
    });

    it('ranks actual levels, skips gaps and keeps repeated headings mapped to their original targets', () => {
        const { controller, roots, frame, emit } = fixture();
        const root = roots[0]!;
        const turn = frame.obtainedTurns[0]!.turn;
        root.innerHTML = '<h4>Earlier</h4><h2>Same</h2><h6>Skip</h6><h4>Details</h4><h2>Same</h2>';
        Object.assign(turn, { assistantMarkdown: '#### Earlier\n## Same\n###### Skip\n#### Details\n## Same' });
        const target = root.lastElementChild as HTMLElement;
        target.scrollIntoView = vi.fn();
        controller.setSettings(true, 100, 'page', 'hover', {outlineLevels:'two'});
        controller.init();
        flushFrame();
        const shadow = document.getElementById('aimd-reply-outline')!.shadowRoot!;
        const rows = () => [...shadow.querySelectorAll<HTMLButtonElement>('.aimd-outline-item')];
        expect(rows().map(button => button.dataset.level)).toEqual(['4','2','4','2']);
        expect(rows().map(button => button.style.getPropertyValue('--depth'))).toEqual(['1','0','1','0']);
        controller.setSettings(true, 100, 'page', 'hover', {outlineLevels:'one'});
        flushFrame();
        expect(rows().map(button => button.dataset.level)).toEqual(['2','2']);
        rows()[1]!.click();
        expect(target.scrollIntoView).toHaveBeenCalledOnce();
        root.insertAdjacentHTML('beforeend', '<h1>New top</h1>');
        Object.assign(turn, {assistantMarkdown: turn.assistantMarkdown + '\n# New top'});
        emit(); flushFrame();
        expect(rows().map(button => button.getAttribute('aria-label'))).toEqual(['New top']);
        controller.setSettings(true, 100);
        flushFrame();
        expect(rows()).toHaveLength(6);
    });

    it('keeps a single remaining heading accessible and folds back on leave, jump and Escape', () => {
        const { controller, roots } = fixture();
        const target = roots[0]!.querySelector('h2')!;
        target.scrollIntoView = vi.fn();
        controller.setSettings(true, 100, 'page', 'click', {outlineLevels:'one', outlineCollapsed:true});
        controller.init();
        flushFrame();
        const host = document.getElementById('aimd-reply-outline')!;
        const nav = host.shadowRoot!.querySelector('nav')!;
        const toggle = nav.querySelector<HTMLButtonElement>('[data-action="toggle-outline"]')!;
        expect(host.hidden).toBe(false);
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        expect(nav.querySelectorAll('.aimd-outline-item')).toHaveLength(1);
        toggle.focus();
        expect(nav.dataset.open).toBeUndefined();
        toggle.click();
        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        expect(target.scrollIntoView).not.toHaveBeenCalled();
        nav.dispatchEvent(new MouseEvent('pointerleave'));
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        toggle.click();
        nav.querySelector<HTMLButtonElement>('.aimd-outline-item')!.focus();
        document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
        expect(host.shadowRoot!.activeElement).toBe(toggle);
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        toggle.click();
        nav.querySelector<HTMLButtonElement>('.aimd-outline-item')!.click();
        expect(target.scrollIntoView).toHaveBeenCalledOnce();
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        controller.setSettings(true, 100);
        flushFrame();
        expect(nav.querySelector('[data-action="toggle-outline"]')).toBeNull();
        expect(nav.querySelectorAll('.aimd-outline-item')).toHaveLength(2);
    });

    it('releases old buttons and observed reply nodes when disabled or disposed', () => {
        const observed = new Set<Element>();
        vi.stubGlobal('ResizeObserver', class {
            observe(element: Element) { observed.add(element); }
            disconnect() { observed.clear(); }
        });
        const { controller, roots } = fixture();
        controller.init();
        flushFrame();
        const host = document.getElementById('aimd-reply-outline')!;
        expect(observed.has(roots[0]!)).toBe(true);
        controller.setSettings(false, 100);
        expect(host.shadowRoot!.querySelector('button')).toBeNull();
        expect(observed.size).toBe(0);
        controller.setSettings(true, 100);
        flushFrame();
        expect(host.shadowRoot!.querySelector('button')).toBeTruthy();
        controller.dispose();
        expect(observed.size).toBe(0);
        expect(host.shadowRoot!.querySelector('button')).toBeNull();
    });

    it('bounds the reveal between the main workspace and a reserved right pane', () => {
        const { controller, roots } = fixture();
        const main = document.createElement('main');
        document.body.append(main);
        main.append(roots[0]!);
        vi.spyOn(main, 'getBoundingClientRect').mockReturnValue(rect(0, 800, 240));
        document.body.style.setProperty('--_aimd-page-right-reserved', String(innerWidth - 840) + 'px');
        try {
            controller.setSettings(true, 200);
            controller.init();
            flushFrame();
            const host = document.getElementById('aimd-reply-outline')!;
            expect(innerWidth - parseFloat(host.style.right)).toBe(320);
            expect(host.style.getPropertyValue('--_outline-width')).toBe('284px');
        } finally {
            document.body.style.removeProperty('--_aimd-page-right-reserved');
        }
    });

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
        const { controller, roots } = fixture();
        controller.init();
        flushFrame();
        const host = document.getElementById('aimd-reply-outline')!;
        const observer = new MutationObserver(() => undefined);
        observer.observe(host, { attributes: true });
        observer.observe(host.shadowRoot!, { subtree: true, attributes: true, childList: true });
        vi.mocked(roots[0]!.getBoundingClientRect).mockReturnValue(rect(-160, 600));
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

    it('keeps the top clear through approach, sticky hold, a shrinking reply and late layout growth', () => {
        const { controller, roots } = fixture();
        controller.init();
        flushFrame();
        const host = document.getElementById('aimd-reply-outline')!;
        for (const [top, bottom, expected] of [[300, 900, 300], [40, 900, 96], [-200, 132, 96], [-200, 300, 96]]) {
            vi.mocked(roots[0]!.getBoundingClientRect).mockReturnValue(rect(top!, bottom!));
            scroll();
            expect(host.style.top).toBe(`${expected}px`);
            expect(host.hidden).toBe(false);
        }
        vi.mocked(roots[0]!.getBoundingClientRect).mockReturnValue(rect(-200, 80));
        scroll();
        expect(host.hidden).toBe(true);
    });

    it.each(['page','reply'] as const)('reserves the live header and never pushes %s markers up into it', position => {
        const { controller, roots } = fixture();
        const header = document.createElement('header');
        header.style.position = 'sticky';
        document.body.prepend(header);
        let bottom = 112;
        vi.spyOn(header, 'getBoundingClientRect').mockImplementation(() => rect(0, bottom, 0));
        controller.setSettings(true, 100, position);
        controller.init();
        flushFrame();
        const host = document.getElementById('aimd-reply-outline')!;
        const nav = host.shadowRoot!.querySelector('nav')!;
        expect(host.style.top).toBe('128px');
        vi.mocked(roots[0]!.getBoundingClientRect).mockReturnValue(rect(-500, 164));
        scroll();
        expect(host.style.top).toBe('128px');
        expect(host.style.getPropertyValue('--_outline-compact-height')).toBe('36px');
        nav.querySelector('button')!.focus();
        expect(nav.dataset.open).toBe('1');
        bottom = 124;
        scroll();
        expect(host.hidden).toBe(true);
        expect(nav.dataset.open).toBeUndefined();
        bottom = 50;
        scroll();
        expect(host.hidden).toBe(false);
        expect(host.style.top).toBe('96px');
    });

    it('hides a scaled icon when it no longer fits and ignores unrelated headers', () => {
        const { controller, roots } = fixture();
        const sidebar = document.createElement('aside');
        const header = document.createElement('header');
        sidebar.append(header);
        document.body.append(sidebar);
        header.style.position = 'fixed';
        vi.spyOn(header, 'getBoundingClientRect').mockReturnValue(rect(0, 190, 0));
        controller.setSettings(true, 200, 'page', 'click', { outlineCollapsed: true });
        controller.init();
        flushFrame();
        const host = document.getElementById('aimd-reply-outline')!;
        expect(host.style.top).toBe('96px');
        vi.mocked(roots[0]!.getBoundingClientRect).mockReturnValue(rect(-40, 159));
        scroll();
        expect(host.hidden).toBe(true);
        vi.mocked(roots[0]!.getBoundingClientRect).mockReturnValue(rect(-40, 160));
        scroll();
        expect(host.hidden).toBe(false);
        expect(host.style.top).toBe('96px');
    });

    it('keeps the current marker in the remaining space at the end of a reply', () => {
        const { controller, roots } = fixture();
        controller.init();
        flushFrame();
        const nav = document.getElementById('aimd-reply-outline')!.shadowRoot!.querySelector('nav')!;
        vi.mocked(roots[0]!.getBoundingClientRect).mockReturnValue(rect(-200, 132));
        vi.mocked(roots[0]!.querySelector('h3')!.getBoundingClientRect).mockReturnValue(rect(62, 94));
        scroll();
        expect(nav.scrollTop).toBe(14);
        vi.mocked(roots[0]!.getBoundingClientRect).mockReturnValue(rect(-100, 232));
        scroll();
        expect(nav.scrollTop).toBe(0);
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
