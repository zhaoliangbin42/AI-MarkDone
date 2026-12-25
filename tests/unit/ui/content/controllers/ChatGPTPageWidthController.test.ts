import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatGPTPageWidthController } from '@/ui/content/controllers/ChatGPTPageWidthController';

const currentLayoutControllers: ChatGPTPageWidthController[] = [];

function appendConversationNode(maxWidth = '800px'): HTMLElement {
    const root = document.createElement('div');
    root.className = 'text-token-text-primary';
    const inner = document.createElement('div');
    const target = document.createElement('div');
    target.style.maxWidth = maxWidth;
    inner.appendChild(target);
    root.appendChild(inner);
    document.body.appendChild(root);
    return target;
}

function appendComposerWidthNode(maxWidth = '800px'): HTMLElement {
    const limiter = document.createElement('div');
    limiter.className = 'mx-auto max-w-(--thread-content-max-width)';
    limiter.style.maxWidth = maxWidth;
    const form = document.createElement('form');
    const composer = document.createElement('div');
    composer.id = 'prompt-textarea';
    form.appendChild(composer);
    limiter.appendChild(form);
    document.body.appendChild(limiter);
    return limiter;
}

afterEach(() => {
    for (const controller of currentLayoutControllers.splice(0)) controller.dispose();
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-aimd-chatgpt-page-width');
});

describe('ChatGPTPageWidthController', () => {
    it.each([50, 75, 125, 200, 300, 500])('scales the current ChatGPT body and composer limiters to %i percent', (scale) => {
        const hostStyle = document.createElement('style');
        hostStyle.textContent = '[class*="max-w-(--thread-body-max-width)"] { max-width: 808px; }';
        document.head.appendChild(hostStyle);
        const conversation = document.createElement('div');
        conversation.className = 'transcriptContent mx-auto w-full max-w-(--thread-body-max-width)';
        const composer = document.createElement('div');
        composer.className = 'mx-auto w-full max-w-(--thread-body-max-width)';
        composer.innerHTML = '<div contenteditable="true" role="textbox"></div>';
        document.body.append(conversation, composer);
        const controller = new ChatGPTPageWidthController();
        currentLayoutControllers.push(controller);

        controller.setScale(scale);

        const expected = `${Math.round(808 * scale / 100)}px`;
        expect(getComputedStyle(conversation).maxWidth).toBe(expected);
        expect(getComputedStyle(composer).maxWidth).toBe(expected);
        controller.setScale(100);
        expect(getComputedStyle(conversation).maxWidth).toBe('808px');
        expect(getComputedStyle(composer).maxWidth).toBe('808px');
        controller.dispose();
    });

    it('leaves the page untouched at the normal 100% scale', () => {
        appendConversationNode();
        const controller = new ChatGPTPageWidthController();

        controller.init();

        expect(document.getElementById('aimd-chatgpt-page-width-style')).toBeNull();
        expect(document.documentElement.dataset.aimdChatgptPageWidth).toBeUndefined();
    });

    it('expands ChatGPT conversation max-width from the measured original width', () => {
        appendConversationNode('720px');
        const controller = new ChatGPTPageWidthController();

        controller.setScale(125);

        const style = document.getElementById('aimd-chatgpt-page-width-style');
        expect(style?.textContent).toContain('max-width: 900px');
        expect(style?.textContent).not.toContain('calc(');
        expect(style?.textContent).not.toContain('!important');
        expect(document.documentElement.dataset.aimdChatgptPageWidth).toBe('1');
    });

    it('expands the composer limiter with the same page-width scale', () => {
        appendConversationNode('768px');
        appendComposerWidthNode('768px');
        const controller = new ChatGPTPageWidthController();

        controller.setScale(150);

        const css = document.getElementById('aimd-chatgpt-page-width-style')?.textContent ?? '';
        expect(css).toContain('[class*="max-w-(--thread-content-max-width)"]');
        expect(css).toContain('max-width: 1152px');
        expect(css).not.toContain('calc(');
    });

    it('keeps the width rule effective when the page root flag is lost', () => {
        appendConversationNode('768px');
        const controller = new ChatGPTPageWidthController();

        controller.setScale(200);
        document.documentElement.removeAttribute('data-aimd-chatgpt-page-width');

        const css = document.getElementById('aimd-chatgpt-page-width-style')?.textContent ?? '';
        expect(css).toContain('max-width: 1536px');
        expect(css).not.toContain('html[data-aimd-chatgpt-page-width="1"]');
    });

    it('clears the override when scale returns to normal', () => {
        appendConversationNode();
        const controller = new ChatGPTPageWidthController();

        controller.setScale(130);
        controller.setScale(100);

        expect(document.getElementById('aimd-chatgpt-page-width-style')?.textContent).toBe('');
        expect(document.documentElement.dataset.aimdChatgptPageWidth).toBeUndefined();
    });

    it('retries after ChatGPT mounts the conversation nodes later', async () => {
        const controller = new ChatGPTPageWidthController();

        controller.setScale(140);
        expect(document.getElementById('aimd-chatgpt-page-width-style')?.textContent).toBe('');

        appendConversationNode('900px');
        await Promise.resolve();

        expect(document.getElementById('aimd-chatgpt-page-width-style')?.textContent).toContain('max-width: 1350px');
    });

    it('limits late discovery to newly mounted subtrees instead of rescanning the page while replies stream', async () => {
        const controller = new ChatGPTPageWidthController();
        currentLayoutControllers.push(controller);
        const stream = document.createElement('article');
        document.body.append(stream);
        controller.setScale(150);
        const scans = vi.spyOn(document, 'querySelectorAll');
        const measures = vi.spyOn(window, 'getComputedStyle');
        for (let i = 0; i < 20; i++) {
            stream.append(document.createElement('span'));
            await Promise.resolve();
        }
        expect(scans).not.toHaveBeenCalled();
        expect(measures).not.toHaveBeenCalled();

        appendConversationNode('740px');
        await Promise.resolve();
        expect(document.getElementById('aimd-chatgpt-page-width-style')?.textContent).toContain('max-width: 1110px');
        expect(scans).not.toHaveBeenCalled();
        expect(measures).toHaveBeenCalledOnce();
    });

    it('ignores detached additions, picks up the live limiter itself and leaves identical settings untouched', async () => {
        const controller = new ChatGPTPageWidthController();
        currentLayoutControllers.push(controller);
        controller.setScale(125);
        appendComposerWidthNode('888px').remove();
        appendComposerWidthNode('800px');
        await Promise.resolve();
        const style = document.getElementById('aimd-chatgpt-page-width-style')!;
        expect(style.textContent).toContain('max-width: 1000px');
        const rendered = style.firstChild;
        controller.setScale(125);
        expect(style.firstChild).toBe(rendered);
    });

    it.each([false, true])('recognizes a late limiter when ChatGPT populates a shell (nested: %s)', async nested => {
        const shell = document.createElement('div');
        const child = document.createElement('div');
        shell.append(child);
        document.body.append(shell);
        const controller = new ChatGPTPageWidthController();
        currentLayoutControllers.push(controller);
        controller.setScale(125);
        shell.className = 'max-w-(--thread-body-max-width)';
        shell.style.maxWidth = '720px';
        (nested ? child : shell).append(document.createElement('article'));
        await Promise.resolve();
        expect(document.getElementById('aimd-chatgpt-page-width-style')?.textContent).toContain('max-width: 900px');
    });

    it('removes injected state on dispose', () => {
        appendConversationNode();
        const controller = new ChatGPTPageWidthController();

        controller.setScale(150);
        controller.dispose();

        expect(document.getElementById('aimd-chatgpt-page-width-style')).toBeNull();
        expect(document.documentElement.dataset.aimdChatgptPageWidth).toBeUndefined();
    });

    it('applies a saved reduced width after late mounting and to replacement composer nodes', async () => {
        const hostStyle = document.createElement('style');
        hostStyle.textContent = '[class*="max-w-(--thread-body-max-width)"] { max-width: 808px; }';
        document.head.appendChild(hostStyle);
        const controller = new ChatGPTPageWidthController();
        currentLayoutControllers.push(controller);
        controller.setScale(50);
        const conversation = document.createElement('div');
        conversation.className = 'max-w-(--thread-body-max-width)';
        document.body.appendChild(conversation);
        await Promise.resolve();
        expect(getComputedStyle(conversation).maxWidth).toBe('404px');
        const replacement = conversation.cloneNode() as HTMLElement;
        conversation.replaceWith(replacement);
        document.documentElement.removeAttribute('data-aimd-chatgpt-page-width');
        expect(getComputedStyle(replacement).maxWidth).toBe('404px');
        controller.setScale(900);
        expect(getComputedStyle(replacement).maxWidth).toBe('4040px');
        controller.dispose();
        expect(getComputedStyle(replacement).maxWidth).toBe('808px');
    });
});
