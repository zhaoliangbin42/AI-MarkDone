import { getChatGPTConversationId, withChatGPTMessageNavigationTrigger } from '../../drivers/content/chatgpt/chatgptRoute';

const AUTO_LOAD_KEY = 'aimd:directory-auto-load';
const REDIRECT_WINDOW_MS = 30_000;

type DirectoryAutoLoadOptions = {
    window: Window;
    isBusy: (url: string) => boolean;
    activate: (url: string) => void;
};

function rememberAttempt(window: Window, conversationId: string): boolean {
    try {
        const previous: Record<string, number> = JSON.parse(window.sessionStorage.getItem(AUTO_LOAD_KEY) ?? '{}');
        const now = Date.now();
        const attempts = Object.fromEntries(Object.entries(previous).filter(([, time]) => (
            typeof time === 'number' && time <= now && now - time < REDIRECT_WINDOW_MS
        )));
        if (Object.prototype.hasOwnProperty.call(attempts, conversationId)) return false;
        window.sessionStorage.setItem(AUTO_LOAD_KEY, JSON.stringify({ ...attempts, [conversationId]: now }));
        return true;
    } catch {
        // The marker also protects against a host redirect that strips the query.
        return false;
    }
}

/** Applies the same directory-refresh URL for a button click or an eligible page entry. */
export function refreshChatGPTMessageDirectory(window: Window, url: string, automatic = false): void {
    const destination = withChatGPTMessageNavigationTrigger(url);
    if (!getChatGPTConversationId(url)) return;
    if (automatic) window.location.replace(destination);
    else if (destination === window.location.href) window.location.reload();
    else window.location.assign(destination);
}

export function createChatGPTDirectoryAutoLoad(options: DirectoryAutoLoadOptions) {
    const { window } = options;
    const hasMessageTarget = () => {
        const { searchParams } = new URL(window.location.href);
        return searchParams.has('message') || searchParams.has('messageId');
    };
    let conversationId = getChatGPTConversationId(window.location.href);
    let visited = hasMessageTarget();
    let enabled: boolean | null = null;
    let pendingLoad = false;

    const consider = () => {
        pendingLoad = false;
        const url = window.location.href;
        if (!conversationId || getChatGPTConversationId(url) !== conversationId || visited || enabled === null) return;
        visited = true;
        if (!enabled || hasMessageTarget() || options.isBusy(url)) return;
        if (rememberAttempt(window, conversationId)) options.activate(url);
    };

    const schedule = () => {
        if (!conversationId || visited || enabled === null || pendingLoad) return;
        if (window.document.readyState === 'complete') consider();
        else {
            pendingLoad = true;
            window.addEventListener('load', consider, { once: true });
        }
    };

    return {
        setEnabled(value: boolean): void {
            enabled = value;
            schedule();
        },
        enterConversation(id: string | null): void {
            if (conversationId !== id) { conversationId = id; visited = hasMessageTarget(); }
            schedule();
        },
        dispose(): void {
            window.removeEventListener('load', consider);
            pendingLoad = false;
        },
    };
}
