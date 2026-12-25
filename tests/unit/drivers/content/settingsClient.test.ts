import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/core/settings/types';
import { getEffectiveBinding, withShortcutBinding } from '@/core/shortcuts';
import { InputEnhancementPopover } from '@/ui/content/components/InputEnhancementPopover';
import { ChatGPTComposerEditingController } from '@/ui/content/controllers/ChatGPTComposerEditingController';

let storageListener: ((changes: any, areaName: string) => void) | null = null;
const sendExtRequest = vi.fn(async (request: any) => ({
    kind: 'response',
    response: {
        v: 1,
        id: request.id,
        type: request.type,
        ok: true,
        data: { settings: structuredClone(DEFAULT_SETTINGS) },
    },
}));

vi.mock('@/drivers/shared/browser', () => ({
    browser: {
        storage: {
            onChanged: {
                addListener: (listener: (changes: any, areaName: string) => void) => {
                    storageListener = listener;
                },
                removeListener: (listener: typeof storageListener) => {
                    if (storageListener === listener) storageListener = null;
                },
            },
        },
    },
}));

vi.mock('@/drivers/shared/rpc', () => ({
    sendExtRequest,
}));

describe('SettingsClient', () => {
    beforeEach(() => {
        storageListener = null;
        sendExtRequest.mockClear();
    });

    it('publishes the background-normalized Reader snapshot before resolving a write', async () => {
        const saved = structuredClone(DEFAULT_SETTINGS);
        saved.reader.bodyFontSizePx = 22;
        saved.reader.readingStyle = 'nord';
        sendExtRequest.mockImplementationOnce(async request => ({
            kind: 'response', response: { v: 1, id: request.id, type: request.type, ok: true, data: { category: 'reader', settings: saved } },
        }));
        const { SettingsClient } = await import('@/drivers/content/settings/settingsClient');
        const client = new SettingsClient();
        const listener = vi.fn();
        client.subscribe(listener);
        const result = await client.setCategoryResult('reader', { bodyFontSizePx: 200 });
        expect(result.ok).toBe(true);
        expect(listener).toHaveBeenCalledWith(expect.objectContaining({ settings: expect.objectContaining({ reader: saved.reader }) }));
        expect(sendExtRequest).toHaveBeenCalledOnce();
        client.dispose();
    });

    it('waits for a canonical read after a concurrent storage event or a legacy Reader acknowledgement', async () => {
        const { SettingsClient } = await import('@/drivers/content/settings/settingsClient');
        const client = new SettingsClient();
        const current = structuredClone(DEFAULT_SETTINGS);
        current.reader.readingStyle = 'nord';
        let confirm!: () => void;
        const reply = (request: any, data: any) => ({
            kind: 'response', response: { v: 1, id: request.id, type: request.type, ok: true, data },
        });
        sendExtRequest.mockImplementationOnce(async request => reply(request, { settings: DEFAULT_SETTINGS }));
        await client.init();
        try {
            for (const legacy of [false, true]) {
                sendExtRequest.mockImplementationOnce(async request => reply(request, {
                    category: 'reader', ...(!legacy ? { settings: DEFAULT_SETTINGS } : {}),
                })).mockImplementationOnce(request => new Promise(resolve => {
                    confirm = () => resolve(reply(request, { settings: current }));
                }));
                const finished = vi.fn();
                const pending = client.setCategoryResult('reader', { showOutlineInReader: true }).then(finished);
                if (!legacy) storageListener?.({ app_settings: { newValue: current } }, 'sync');
                await vi.waitFor(() => expect(sendExtRequest.mock.calls.at(-1)?.[0].type).toBe('settings:getAll'));
                expect(finished).not.toHaveBeenCalled();
                confirm();
                await pending;
                expect(client.getCached()?.reader.readingStyle).toBe('nord');
            }
        } finally { client.dispose(); }
    });

    it('applies a confirmed Enter policy to the open composer before storage or a second read arrives', async () => {
        const initial = structuredClone(DEFAULT_SETTINGS);
        initial.chatgptBehavior.inputEnhancement.enterKeyNewline = false;
        const updated = structuredClone(initial);
        updated.chatgptBehavior.inputEnhancement.enterKeyNewline = true;
        const originalRequest = sendExtRequest.getMockImplementation()!;
        sendExtRequest.mockImplementation(() => new Promise(() => {})).mockImplementationOnce(async request => ({
            kind: 'response',
            response: { v: 1, id: request.id, type: request.type, ok: true, data: { settings: initial } },
        })).mockImplementationOnce(async request => ({
            kind: 'response',
            response: {
                v: 1, id: request.id, type: request.type, ok: true,
                data: { category: 'chatgptBehavior', settings: updated },
            },
        }));
        const { SettingsClient } = await import('@/drivers/content/settings/settingsClient');
        const client = new SettingsClient();
        const composer = document.createElement('textarea');
        const trigger = document.createElement('button');
        document.body.append(composer, trigger);
        const editing = new ChatGPTComposerEditingController({ getComposerInputElement: () => composer } as any);
        let save: Promise<boolean> | undefined;
        const popup = new InputEnhancementPopover(patch => {
            save = client.setCategory('chatgptBehavior', { inputEnhancement: patch });
            return save;
        });
        client.subscribe(({ settings }) => {
            editing.setInputEnhancementSettings(settings.chatgptBehavior.inputEnhancement);
            popup.updateSettings(settings.chatgptBehavior.inputEnhancement);
        });
        trigger.addEventListener('click', () => popup.toggle(trigger));
        editing.init();
        const enter = (modifiers: KeyboardEventInit = {}) => composer.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...modifiers }),
        );
        try {
            await client.init();
            composer.value = 'Draft';
            composer.focus();
            composer.setSelectionRange(5, 5);
            expect(enter()).toBe(true);

            trigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            trigger.click();
            const toggle = popup.host.shadowRoot!.querySelector<HTMLInputElement>('[data-role="chatgptInputEnhancementEnterLabel"]')!;
            toggle.click();
            expect(save).toBeDefined();
            await expect(save).resolves.toBe(true);
            expect(enter({ shiftKey: true })).toBe(true);
            expect(enter({ isComposing: true })).toBe(true);
            expect(enter()).toBe(false);
            expect(composer.value).toBe('Draft\n');
            expect(sendExtRequest).toHaveBeenCalledTimes(2);
        } finally {
            popup.dispose();
            editing.dispose();
            client.dispose();
            composer.remove();
            trigger.remove();
            sendExtRequest.mockImplementation(originalRequest);
        }
    });

    it('hydrates v6 shortcut preferences and applies live sync changes without resetting overrides', async () => {
        const { SettingsClient } = await import('@/drivers/content/settings/settingsClient');
        const client = new SettingsClient();
        await client.init();
        const next = structuredClone(DEFAULT_SETTINGS);
        next.shortcuts = withShortcutBinding(next.shortcuts, 'selection.annotate', { code: 'KeyM', primary: true, shift: true, alt: false });
        storageListener?.({ app_settings: { newValue: next } }, 'sync');
        expect(client.getCached()?.version).toBe(6);
        expect(getEffectiveBinding(client.getCached()!.shortcuts, 'selection.annotate')?.code).toBe('KeyM');
        storageListener?.({ app_settings: { newValue: { version: 7 } } }, 'sync');
        expect(getEffectiveBinding(client.getCached()!.shortcuts, 'selection.annotate')?.code).toBe('KeyM');
    });

    it('accepts current settings updates from storage change events', async () => {
        const { SettingsClient } = await import('@/drivers/content/settings/settingsClient');
        const client = new SettingsClient();
        const listener = vi.fn();

        client.subscribe(listener);
        client.init();
        await Promise.resolve();

        const next = {
            ...structuredClone(DEFAULT_SETTINGS),
            formula: {
                clickCopyMarkdown: true,
                clickCopyFormulaFormat: 'markdown-dollar',
                markdownCopyFormulaFormat: 'markdown-dollar',
                assetFontSizePx: 36,
                assetActions: {
                    copyPng: true,
                    copySvg: false,
                    copyMathml: true,
                    savePng: false,
                    saveSvg: false,
                },
            },
        };
        storageListener?.({ app_settings: { newValue: next } }, 'sync');

        expect(listener).toHaveBeenLastCalledWith({ settings: { ...next, formula: { ...next.formula, composerAssetActions: { copyPng: true, copySvg: false, copyMathml: false, savePng: true, saveSvg: false } } } });
        expect(client.getCached()?.formula.assetActions.copyPng).toBe(true);
    });

    it('normalizes legacy v3 settings updates from storage change events', async () => {
        const { SettingsClient } = await import('@/drivers/content/settings/settingsClient');
        const client = new SettingsClient();
        const listener = vi.fn();

        client.subscribe(listener);
        client.init();
        await Promise.resolve();

        storageListener?.({
            app_settings: {
                newValue: {
                    version: 3,
                    behavior: { enableClickToCopy: false },
                    formula: { clickCopyMarkdown: true },
                },
            },
        }, 'sync');

        const latest = listener.mock.calls.at(-1)?.[0]?.settings;
        expect(latest.version).toBe(6);
        expect(latest.formula.clickCopyMarkdown).toBe(true);
        expect(latest.formula.assetActions).toEqual({
            copyPng: true,
            copySvg: false,
            copyMathml: false,
            savePng: true,
            saveSvg: false,
        });
        expect(latest.formula.assetFontSizePx).toBe(36);
    });

    it('returns normalized settings from refresh', async () => {
        sendExtRequest.mockResolvedValueOnce({
            kind: 'response',
            response: {
                v: 1,
                id: 'settings-request',
                type: 'settings:getAll',
                ok: true,
                data: {
                    settings: {
                        version: 3,
                        behavior: { enableClickToCopy: false },
                    },
                },
            },
        } as any);
        const { SettingsClient } = await import('@/drivers/content/settings/settingsClient');
        const client = new SettingsClient();

        const settings = await client.refresh();

        expect(settings?.version).toBe(6);
        expect(settings?.formula.clickCopyMarkdown).toBe(false);
        expect(settings?.formula.assetActions.copyPng).toBe(true);
        expect(settings?.formula.assetFontSizePx).toBe(36);
    });

    it('retries initial hydration once so persisted settings are applied after a transient startup failure', async () => {
        vi.useFakeTimers();
        try {
            const persisted = structuredClone(DEFAULT_SETTINGS);
            persisted.chatgptBehavior.pageWidthScale = 150;
            sendExtRequest
                .mockResolvedValueOnce({
                    kind: 'transport-failure',
                    failure: {
                        code: 'RECEIVER_UNAVAILABLE',
                        message: 'Background is not ready yet.',
                        delivery: 'unknown',
                    },
                } as any)
                .mockResolvedValueOnce({
                    kind: 'response',
                    response: {
                        v: 1,
                        id: 'settings-request-retry',
                        type: 'settings:getAll',
                        ok: true,
                        data: { settings: persisted },
                    },
                } as any);

            const { SettingsClient } = await import('@/drivers/content/settings/settingsClient');
            const client = new SettingsClient();
            const listener = vi.fn();
            client.subscribe(listener);

            const ready = client.init();
            await vi.advanceTimersByTimeAsync(500);

            await expect(ready).resolves.toEqual(persisted);
            expect(sendExtRequest).toHaveBeenCalledTimes(2);
            expect(listener).toHaveBeenLastCalledWith({ settings: persisted });
            expect(client.getCached()?.chatgptBehavior.pageWidthScale).toBe(150);
        } finally {
            vi.useRealTimers();
        }
    });

    it('preserves transport failure details when a category write is not confirmed', async () => {
        sendExtRequest.mockResolvedValueOnce({
            kind: 'transport-failure',
            failure: {
                code: 'CONTEXT_INVALIDATED',
                message: 'Extension context invalidated.',
                delivery: 'not-sent',
            },
        } as any);
        const { SettingsClient } = await import('@/drivers/content/settings/settingsClient');
        const client = new SettingsClient();

        const result = await client.setCategoryResult('reader', { showOutlineInReader: false });

        expect(result).toEqual(expect.objectContaining({
            ok: false,
            errorCode: 'CONTEXT_INVALIDATED',
            failure: expect.objectContaining({
                kind: 'transport',
                code: 'CONTEXT_INVALIDATED',
                delivery: 'not-sent',
            }),
        }));
    });

    it('rejects a successful category response whose payload is missing the canonical value', async () => {
        sendExtRequest.mockImplementationOnce(async (request: any) => ({
            kind: 'response',
            response: {
                v: 1,
                id: request.id,
                type: request.type,
                ok: true,
                data: {},
            },
        }));
        const { SettingsClient } = await import('@/drivers/content/settings/settingsClient');

        const result = await new SettingsClient().getCategoryResult('reader');

        expect(result).toEqual(expect.objectContaining({
            ok: false,
            errorCode: 'INVALID_RESPONSE',
            failure: expect.objectContaining({ kind: 'transport', code: 'INVALID_RESPONSE' }),
        }));
    });

    it('rejects category reads and writes acknowledged for a different category', async () => {
        sendExtRequest.mockImplementation(async (request: any) => ({
            kind: 'response',
            response: {
                v: 1,
                id: request.id,
                type: request.type,
                ok: true,
                data: request.type === 'settings:getCategory'
                    ? { category: 'formula', value: structuredClone(DEFAULT_SETTINGS.reader) }
                    : { category: 'formula' },
            },
        }));
        const { SettingsClient } = await import('@/drivers/content/settings/settingsClient');
        const client = new SettingsClient();

        await expect(client.getCategoryResult('reader')).resolves.toMatchObject({ ok: false, errorCode: 'INVALID_RESPONSE' });
        await expect(client.setCategoryResult('reader', DEFAULT_SETTINGS.reader)).resolves.toMatchObject({ ok: false, errorCode: 'INVALID_RESPONSE' });
    });
});
