import { describe, expect, it } from 'vitest';
import { JSDOM, VirtualConsole } from 'jsdom';
import { ChatGPTAdapter } from '@/drivers/content/adapters/sites/chatgpt';

function withDom(html: string, url: string, fn: () => void): void {
    const originalWindow = globalThis.window;
    const originalDocument = globalThis.document;
    const originalNode = globalThis.Node;
    const originalNodeFilter = globalThis.NodeFilter;
    const originalHTMLElement = globalThis.HTMLElement;
    const originalNavigator = globalThis.navigator;

    const virtualConsole = new VirtualConsole();
    virtualConsole.on('jsdomError', () => {
        // Ignore CSS parse warnings from captured production HTML mocks.
    });

    const dom = new JSDOM(html, { url, virtualConsole });
    globalThis.window = dom.window as any;
    globalThis.document = dom.window.document;
    globalThis.Node = dom.window.Node;
    globalThis.NodeFilter = dom.window.NodeFilter;
    globalThis.HTMLElement = dom.window.HTMLElement;
    globalThis.navigator = dom.window.navigator as any;

    try {
        fn();
    } finally {
        globalThis.window = originalWindow;
        globalThis.document = originalDocument;
        globalThis.Node = originalNode;
        globalThis.NodeFilter = originalNodeFilter;
        globalThis.HTMLElement = originalHTMLElement;
        globalThis.navigator = originalNavigator;
    }
}

describe('ChatGPTAdapter injection contract', () => {
    it('includes the action scope itself when rejecting a contradictory legacy owner', () => {
        withDom(`<main><div data-content-search-turn-key="fallback-turn-0">
            <div data-message-author-role="assistant" data-message-id="a2">
                <div id="target" data-chatgpt-search-unit-key="fallback-turn-0:1:assistant" data-chatgpt-search-message-ids="a1">Nested body</div>
                <div class="turn-action-controls"><button aria-label="Copy">Copy</button></div>
            </div>
        </div></main>`, 'https://chatgpt.com/c/mock', () => {
            expect(new ChatGPTAdapter().getToolbarAnchorElement(document.getElementById('target')!)).toBeNull();
        });
    });

    it('retains a verified embedded research surface inside the same native reply owner', () => {
        withDom(`<main><div data-content-search-turn-key="fallback-turn-0">
            <div id="target" data-chatgpt-search-unit-key="fallback-turn-0:1:assistant" data-chatgpt-search-message-ids="a1">
                <div data-conversation-screenshot-content><iframe title="internal://deep-research"></iframe></div>
            </div>
            <div class="turn-action-controls"><button aria-label="Copy">Copy</button></div>
        </div></main>`, 'https://chatgpt.com/c/mock', () => {
            const row = document.querySelector('.turn-action-controls');
            expect(new ChatGPTAdapter().getToolbarAnchorElement(document.getElementById('target')!)).toBe(row);
        });
    });

    it.each([
        '<div data-message-author-role="assistant" data-message-id="a2">Different legacy body</div>',
        '<div data-chatgpt-search-unit-key="fallback-turn-0:3:assistant" data-chatgpt-search-message-ids="a1">Duplicated detached owner</div>',
    ])('rejects a native action-row scope containing a second physical reply', (otherBody) => {
        withDom(`<main><article data-turn="assistant"><div data-content-search-turn-key="fallback-turn-0">
            <div id="target" data-chatgpt-search-unit-key="fallback-turn-0:1:assistant" data-chatgpt-search-message-ids="a1">First answer</div>
            ${otherBody}
            <div class="turn-action-controls"><button data-testid="copy-turn-action-button">Copy</button></div>
        </div></article></main>`, 'https://chatgpt.com/c/mock', () => {
            expect(new ChatGPTAdapter().getToolbarAnchorElement(document.getElementById('target')!)).toBeNull();
        });
    });

    it('does not fall back to a legacy button after rejecting ambiguous native action rows', () => {
        withDom(`<main><article data-turn="assistant"><div data-content-search-turn-key="fallback-turn-0">
            <div id="target" data-chatgpt-search-unit-key="fallback-turn-0:1:assistant" data-chatgpt-search-message-ids="a1">First answer</div>
            <div class="turn-action-controls"><button data-testid="copy-turn-action-button">Copy 1</button></div>
            <div class="turn-action-controls"><button data-testid="copy-turn-action-button">Copy 2</button></div>
        </div></article></main>`, 'https://chatgpt.com/c/mock', () => {
            expect(new ChatGPTAdapter().getToolbarAnchorElement(document.getElementById('target')!)).toBeNull();
        });
    });

    it('rejects a turn-level action row shared by different assistant identities', () => {
        withDom(`<main><div data-content-search-turn-key="fallback-turn-0">
            <div data-chatgpt-search-unit-key="fallback-turn-0:1:assistant" data-chatgpt-search-message-ids="a1">First answer</div>
            <div data-chatgpt-search-unit-key="fallback-turn-0:2:assistant" data-chatgpt-search-message-ids="a2">Different answer</div>
            <div class="turn-action-controls"><button aria-label="Copy">Copy</button></div>
        </div></main>`, 'https://chatgpt.com/c/mock', () => {
            const adapter = new ChatGPTAdapter();
            for (const message of document.querySelectorAll<HTMLElement>(adapter.getMessageSelector())) {
                expect(adapter.getToolbarAnchorElement(message)).toBeNull();
                expect(adapter.injectToolbar(message, document.createElement('div'))).toBe(false);
            }
        });
    });

    it('does not borrow another search turn or a user-message action row', () => {
        withDom(`<main>
            <div data-content-search-turn-key="fallback-turn-0">
                <div data-chatgpt-search-unit-key="fallback-turn-0:1:assistant" data-chatgpt-search-message-ids="a1">First answer</div>
                <div class="turn-action-controls"><button aria-label="Copy">Copy</button></div>
            </div>
            <div data-content-search-turn-key="fallback-turn-1">
                <div data-chatgpt-search-unit-key="fallback-turn-1:0:user" data-chatgpt-search-message-ids="u2">Prompt<div class="turn-action-controls"><button>Copy message</button></div></div>
                <div data-chatgpt-search-unit-key="fallback-turn-1:1:assistant" data-chatgpt-search-message-ids="a2">Second answer</div>
            </div>
        </main>`, 'https://chatgpt.com/c/mock', () => {
            const adapter = new ChatGPTAdapter();
            const message = document.querySelector<HTMLElement>('[data-chatgpt-search-message-ids="a2"]')!;
            expect(adapter.getToolbarAnchorElement(message)).toBeNull();
            expect(adapter.injectToolbar(message, document.createElement('div'))).toBe(false);
        });
    });

    it('fails closed for generation and scrolling when marked page owners nest', () => {
        const html = `<div data-app-shell-active-page="true"><main>
            <div data-message-author-role="assistant" data-message-id="current"><div class="markdown prose">Current answer</div></div>
            <div data-app-shell-active-page="false"><button data-testid="stop-button">Retained stop</button></div>
        </main></div>`;
        withDom(html, 'https://chatgpt.com/c/current', () => {
            const adapter = new ChatGPTAdapter();
            const current = document.querySelector<HTMLElement>('[data-message-id="current"]')!;
            expect(adapter.getLastMessageElement()).toBeNull();
            expect(adapter.getConversationScrollRoot()).toBeNull();
            expect(adapter.isComposerStreaming()).toBe(false);
            expect(adapter.isStreamingMessage(current)).toBe(false);
        });
    });

    it('keeps scroll and generation ownership inside the unique active app-shell page', () => {
        const html = `
            <div data-app-shell-active-page="true" id="current-page">
                <main id="current-main"><div data-message-author-role="assistant" data-message-id="current"><div class="markdown prose">Current answer</div></div></main>
            </div>
            <div data-app-shell-active-page="false" style="display:none !important">
                <main><div data-message-author-role="assistant" data-message-id="retained"><div class="markdown prose">Retained answer</div></div><button data-testid="stop-button">Stop</button></main>
            </div>`;
        withDom(html, 'https://chatgpt.com/c/current', () => {
            const adapter = new ChatGPTAdapter();
            const current = document.querySelector<HTMLElement>('[data-message-id="current"]')!;
            expect(adapter.getObserverContainer()).toBe(document.getElementById('current-page'));
            expect(adapter.getLastMessageElement()).toBe(current);
            expect(adapter.getConversationScrollRoot()).toBe(document.getElementById('current-main'));
            expect(adapter.isComposerStreaming()).toBe(false);
            expect(adapter.isStreamingMessage(current)).toBe(false);
            document.getElementById('current-page')!.insertAdjacentHTML('beforeend', '<button data-testid="stop-button">Stop</button>');
            expect(adapter.isComposerStreaming()).toBe(true);
            expect(adapter.isStreamingMessage(current)).toBe(true);
        });
    });

    it('injectToolbar inserts host into the action bar row when available', () => {
        const html = `
            <div data-testid="conversation-turn-1">
              <article data-turn="assistant">
                <div data-message-author-role="assistant" data-message-id="a1">
                  <div class="markdown prose">Hi</div>
                </div>
              </article>
              <div class="z-0 flex justify-end">
                <div class="official-actions">
                  <button data-testid="copy-turn-action-button">copy</button>
                </div>
              </div>
            </div>
        `;
        withDom(html, 'https://chatgpt.com/c/mock', () => {
            const adapter = new ChatGPTAdapter();
            const message = document.querySelector(adapter.getMessageSelector()) as HTMLElement | null;
            expect(message).toBeTruthy();
            if (!message) return;

            const turn = adapter.getTurnRootElement(message);
            expect(turn).toBeTruthy();
            if (!turn) return;

            const anchor = turn.querySelector(adapter.getActionBarSelector()) as HTMLElement | null;
            expect(anchor).toBeTruthy();
            if (!anchor) return;

            const row = anchor.closest('div.z-0.flex') as HTMLElement | null;
            expect(row).toBeTruthy();
            if (!row) return;

            const officialGroup = anchor.parentElement as HTMLElement | null;
            expect(officialGroup).toBeTruthy();
            if (!officialGroup) return;

            const host = document.createElement('div');
            host.id = 'aimd-test-toolbar';
            const ok = adapter.injectToolbar(message, host);
            expect(ok).toBe(true);
            expect(host.dataset.aimdPlacement).toBe('actionbar');
            // Host should be in the action bar row and adjacent to the official button group.
            expect(row.contains(host)).toBe(true);
            expect(host.previousElementSibling).toBe(officialGroup);
            expect(host.dataset.aimdPlacement).toBe('actionbar');
            expect(document.getElementById('aimd-test-toolbar')).toBe(host);
        });
    });

    it('fails closed when the official action bar is absent', () => {
        const html = `
            <article data-turn="assistant">
              <div data-message-author-role="assistant" data-message-id="a1">
                <div class="markdown prose">Hi</div>
              </div>
            </article>
        `;

        withDom(html, 'https://chatgpt.com/c/mock', () => {
            const adapter = new ChatGPTAdapter();
            const message = document.querySelector(adapter.getMessageSelector()) as HTMLElement | null;
            expect(message).toBeTruthy();
            if (!message) return;

            const host = document.createElement('div');
            const ok = adapter.injectToolbar(message, host);

            expect(adapter.getToolbarAnchorElement?.(message) ?? null).toBeNull();
            expect(ok).toBe(false);
            expect(host.isConnected).toBe(false);
        });
    });

    it('keeps the active generation target streaming from the locale-independent stop control', () => {
        const html = `
            <div data-testid="conversation-turn-1">
              <article data-turn="assistant">
                <div data-message-author-role="assistant" data-message-id="a1">
                  <div class="markdown prose">正在生成</div>
                </div>
              </article>
              <div class="z-0 flex justify-end">
                <button data-testid="copy-turn-action-button">copy</button>
                <button data-testid="stop-button">stop</button>
              </div>
            </div>
        `;

        withDom(html, 'https://chatgpt.com/c/mock', () => {
            const adapter = new ChatGPTAdapter();
            const message = document.querySelector(adapter.getMessageSelector()) as HTMLElement | null;
            expect(message).toBeTruthy();
            if (!message) return;

            expect(adapter.isStreamingMessage(message)).toBe(true);
            expect(adapter.isComposerStreaming()).toBe(true);
        });
    });

    it('does not infer generation state from localized control text', () => {
        const html = `
            <div data-testid="conversation-turn-1">
              <article data-turn="assistant">
                <div data-message-author-role="assistant" data-message-id="a1">
                  <div class="markdown prose">Complete answer</div>
                </div>
              </article>
              <button aria-label="Stop sharing">unrelated control</button>
            </div>
        `;

        withDom(html, 'https://chatgpt.com/c/mock', () => {
            const adapter = new ChatGPTAdapter();
            const message = document.querySelector(adapter.getMessageSelector()) as HTMLElement | null;
            expect(message).toBeTruthy();
            if (!message) return;

            expect(adapter.isStreamingMessage(message)).toBe(false);
            expect(adapter.isComposerStreaming()).toBe(false);
        });
    });

    it('finds and injects into an official action row that is a sibling of the assistant message container', () => {
        const html = `
            <div data-testid="conversation-turn-1">
              <article data-turn="assistant">
                <div data-message-author-role="assistant" data-message-id="a1">
                  <div class="markdown prose">Hi</div>
                </div>
              </article>
              <div class="z-0 flex justify-end">
                <div class="official-actions">
                  <button data-testid="copy-turn-action-button">copy</button>
                </div>
              </div>
            </div>
        `;

        withDom(html, 'https://chatgpt.com/c/mock', () => {
            const adapter = new ChatGPTAdapter();
            const message = document.querySelector(adapter.getMessageSelector()) as HTMLElement | null;
            expect(message).toBeTruthy();
            if (!message) return;

            const anchor = adapter.getToolbarAnchorElement(message);
            expect(anchor).toBeInstanceOf(HTMLElement);
            expect(anchor?.className).toContain('z-0 flex');

            const host = document.createElement('div');
            host.id = 'aimd-test-toolbar-sibling-anchor';
            const ok = adapter.injectToolbar(message, host);

            expect(ok).toBe(true);
            expect(anchor?.contains(host)).toBe(true);
            expect(host.dataset.aimdPlacement).toBe('actionbar');
        });
    });

    it('does not borrow the previous turn action row for an unfinished assistant message', () => {
        const html = `
            <div data-testid="conversation-turn-1">
              <article data-turn="assistant">
                <div data-message-author-role="assistant" data-message-id="a1">
                  <div class="markdown prose">Complete</div>
                </div>
              </article>
              <div class="z-0 flex justify-end">
                <button data-testid="copy-turn-action-button">copy</button>
              </div>
            </div>
            <div data-testid="conversation-turn-2">
              <article data-turn="assistant">
                <div data-message-author-role="assistant" data-message-id="a2">
                  <div class="markdown prose">Still streaming</div>
                </div>
              </article>
            </div>
        `;

        withDom(html, 'https://chatgpt.com/c/mock', () => {
            const adapter = new ChatGPTAdapter();
            const messages = document.querySelectorAll(adapter.getMessageSelector());
            const unfinished = messages[1] as HTMLElement | undefined;
            expect(unfinished).toBeInstanceOf(HTMLElement);
            if (!unfinished) return;

            expect(adapter.getToolbarAnchorElement(unfinished)).toBeNull();
        });
    });

});
