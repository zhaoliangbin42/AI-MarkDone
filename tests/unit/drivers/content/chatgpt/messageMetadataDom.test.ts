import { afterEach, expect, it, vi } from 'vitest';
import { ChatGPTMessageMetadataReader } from '@/drivers/content/chatgpt/ChatGPTMessageMetadataReader';
const conversation = '12345678-abcd-4abc-8def-1234567890ab';
afterEach(() => { document.body.replaceChildren(); history.replaceState({}, '', '/'); });
it('reads only the matching turn timestamp and labels it as prompt time when cache is absent', () => {
    history.replaceState({}, '', `/c/${conversation}`);
    document.body.innerHTML = `<div data-turn-key="prompt-1"><div role="separator" data-markdown-copy="exclude"><time datetime="2026-10-21T11:12:20.354Z"></time></div><div data-dil-message-id="assistant-1"></div></div><div data-turn-key="prompt-2"><div data-dil-message-id="assistant-2"><time datetime="2026-01-01T00:00:00Z"></time></div></div>`;
    const reader = new ChatGPTMessageMetadataReader();
    expect(reader.read(conversation, 'assistant-1')).toEqual({ promptCreatedAt: Date.parse('2026-10-21T11:12:20.354Z') });
    expect(reader.read(conversation, 'assistant-2')).toBeNull();
    expect(reader.read('other', 'assistant-1')).toBeNull();
    document.querySelector('time')!.setAttribute('datetime', 'bad');
    expect(reader.read(conversation, 'assistant-1')).toBeNull();
});

it('scans mounted timestamps once per batch and retries missing or remounted values on the next frame', () => {
    history.replaceState({}, '', `/c/${conversation}`);
    document.body.innerHTML = `
      <div data-turn-key="first"><div role="separator" data-markdown-copy="exclude"><time datetime="2026-10-21T11:12:20Z"></time></div>
        <div data-chatgpt-search-message-ids="assistant-1 ambiguous"></div></div>
      <div data-turn-key="second"><div role="separator" data-markdown-copy="exclude"><time datetime="2026-10-22T05:01:00Z"></time></div>
        <div data-dil-message-id="assistant-2"></div><div data-dil-message-id="ambiguous"></div></div>`;
    const requested = ['assistant-1', 'assistant-2', 'assistant-1', 'ambiguous', 'absent'];
    const reader = new ChatGPTMessageMetadataReader();
    const query = vi.spyOn(document, 'querySelectorAll');
    try {
        expect(reader.readMany(conversation, requested)).toEqual(new Map([
            ['assistant-1', { promptCreatedAt: Date.parse('2026-10-21T11:12:20Z') }],
            ['assistant-2', { promptCreatedAt: Date.parse('2026-10-22T05:01:00Z') }],
        ]));
        expect(query).toHaveBeenCalledTimes(1);
        document.querySelector('[data-turn-key="first"] time')!.setAttribute('datetime', '2026-10-23T12:00:00Z');
        document.querySelector('[data-turn-key="second"] [data-dil-message-id="ambiguous"]')!.remove();
        expect(reader.readMany(conversation, requested).get('ambiguous')).toEqual({ promptCreatedAt: Date.parse('2026-10-23T12:00:00Z') });
        expect(reader.readMany('other', requested).size).toBe(0);
        expect(query).toHaveBeenCalledTimes(2);
    } finally {
        query.mockRestore();
    }
});
