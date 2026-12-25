import { getChatGPTConversationId, withChatGPTMessageNavigationTrigger } from '../../drivers/content/chatgpt/chatgptRoute';

export function refreshChatGPTMessageDirectory(window: Window, url: string): void {
    const destination = withChatGPTMessageNavigationTrigger(url);
    if (!getChatGPTConversationId(url)) return;
    if (destination === window.location.href) window.location.reload();
    else window.location.assign(destination);
}
