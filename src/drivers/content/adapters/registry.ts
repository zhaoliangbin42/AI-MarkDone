import { ChatGPTAdapter } from './sites/chatgpt';

const chatGPTAdapter = new ChatGPTAdapter();

export function getAdapter(url: string = window.location.href): ChatGPTAdapter | null {
    return chatGPTAdapter.matches(url) ? chatGPTAdapter : null;
}
