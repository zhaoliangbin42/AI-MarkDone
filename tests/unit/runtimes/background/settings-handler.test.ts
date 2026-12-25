import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PROTOCOL_VERSION } from '../../../../src/contracts/protocol';
import { LEGACY_STORAGE_KEYS } from '../../../../src/contracts/storage';

function mockSyncStorage(initial: any = {}) {
    const state: Record<string, any> = { ...initial };
    const get = vi.fn(async (keys: any) => {
        if (keys === null || keys === undefined) return { ...state };
        if (typeof keys === 'string') return { [keys]: state[keys] };
        if (Array.isArray(keys)) {
            const out: Record<string, any> = {};
            for (const k of keys) out[k] = state[k];
            return out;
        }
        return { ...state };
    });
    const set = vi.fn(async (patch: any) => {
        Object.assign(state, patch || {});
    });
    const remove = vi.fn(async (keys: any) => {
        const list = Array.isArray(keys) ? keys : [keys];
        for (const k of list) delete state[k];
    });
    return { state, get, set, remove };
}

describe('background settings handler', () => {
    beforeEach(() => {
        vi.resetModules();
        vi.clearAllMocks();
        delete (globalThis as any).browser;
        delete (globalThis as any).chrome;
    });

    it('persists v6 shortcut categories and leaves settings intact after a rejected conflict', async () => {
        const sync = mockSyncStorage();
        (globalThis as any).browser = { runtime: { getManifest: () => ({ manifest_version: 3 }) }, storage: { sync } };
        const { handleSettingsRequest } = await import('../../../../src/runtimes/background/handlers/settings');
        const custom = { code: 'KeyM', primary: true, shift: true, alt: false };
        const saved = await handleSettingsRequest({ v: PROTOCOL_VERSION, id: 'shortcut-write', type: 'settings:setCategory', payload: { category: 'shortcuts', value: { overrides: { 'selection.annotate': custom } } } } as any);
        expect(saved?.response.ok).toBe(true);
        const original = structuredClone(sync.state[LEGACY_STORAGE_KEYS.appSettingsKey]);
        const rejected = await handleSettingsRequest({ v: PROTOCOL_VERSION, id: 'shortcut-conflict', type: 'settings:setCategory', payload: { category: 'shortcuts', value: { overrides: { 'selection.annotate': custom, 'selection.highlight': custom } } } } as any);
        expect(rejected?.response).toMatchObject({ ok: false, error: { code: 'INVALID_REQUEST' } });
        expect(sync.set).toHaveBeenCalledTimes(1);
        expect(sync.state[LEGACY_STORAGE_KEYS.appSettingsKey]).toEqual(original);
        const fetched = await handleSettingsRequest({ v: PROTOCOL_VERSION, id: 'shortcut-read', type: 'settings:getAll' } as any);
        expect(fetched?.response).toMatchObject({ ok: true, data: { settings: { version: 6, shortcuts: { overrides: { 'selection.annotate': custom } } }, capabilities: { settingsVersion: 6 } } });
    });

    it('commits interleaved Reader edits against the latest stored values and acknowledges canonical snapshots', async () => {
        const sync = mockSyncStorage();
        (globalThis as any).browser = { runtime: { getManifest: () => ({ manifest_version: 3 }) }, storage: { sync } };
        const { handleSettingsRequest } = await import('@/runtimes/background/handlers/settings');
        const update = (id: string, value: unknown) => handleSettingsRequest({
            v: PROTOCOL_VERSION, id, type: 'settings:setCategory', payload: { category: 'reader', value },
        });
        const [inline, detached] = await Promise.all([
            update('inline', { bodyFontSizePx: 200, commentExport: { promptPosition: 'bottom' } }),
            update('detached', { readingStyle: 'book', commentExport: { sortMode: 'position' } }),
        ]);
        const settings = sync.state[LEGACY_STORAGE_KEYS.appSettingsKey];
        expect(settings.reader).toMatchObject({
            bodyFontSizePx: 22, readingStyle: 'book', commentExport: { promptPosition: 'bottom', sortMode: 'position' },
        });
        expect(inline?.response).toMatchObject({ ok: true, data: { category: 'reader', settings: { reader: { bodyFontSizePx: 22 } } } });
        expect(detached?.response).toMatchObject({ ok: true, data: { category: 'reader', settings } });
    });

    it('returns the saved settings snapshot after an input enhancement write', async () => {
        const sync = mockSyncStorage();
        (globalThis as any).browser = { runtime: { getManifest: () => ({ manifest_version: 3 }) }, storage: { sync } };
        const { handleSettingsRequest } = await import('../../../../src/runtimes/background/handlers/settings');
        const saved = await handleSettingsRequest({
            v: PROTOCOL_VERSION,
            id: 'input-enhancement-write',
            type: 'settings:setCategory',
            payload: { category: 'chatgptBehavior', value: { inputEnhancement: { enterKeyNewline: true } } },
        });
        const settings = sync.state[LEGACY_STORAGE_KEYS.appSettingsKey];
        expect(settings.chatgptBehavior.inputEnhancement.enterKeyNewline).toBe(true);
        expect(saved?.response).toMatchObject({ ok: true, data: { category: 'chatgptBehavior', settings } });
    });

    it('checks sync quota before writing shortcut preferences', async () => {
        const sync = Object.assign(mockSyncStorage(), { QUOTA_BYTES_PER_ITEM: 20 });
        (globalThis as any).browser = { runtime: { getManifest: () => ({ manifest_version: 2 }) }, storage: { sync } };
        const { handleSettingsRequest } = await import('../../../../src/runtimes/background/handlers/settings');
        const result = await handleSettingsRequest({ v: PROTOCOL_VERSION, id: 'shortcut-quota', type: 'settings:setCategory', payload: { category: 'shortcuts', value: { enabled: false } } } as any);
        expect(result?.response).toMatchObject({ ok: false, error: { code: 'QUOTA_EXCEEDED' } });
        expect(sync.set).not.toHaveBeenCalled();
    });

    it('returns default settings when storage is empty', async () => {
        const sync = mockSyncStorage();
        (globalThis as any).browser = { runtime: { getManifest: () => ({ manifest_version: 3 }) }, storage: { sync } };
        (globalThis as any).chrome = undefined;

        const { handleSettingsRequest } = await import('../../../../src/runtimes/background/handlers/settings');
        const res = await handleSettingsRequest({ v: PROTOCOL_VERSION, id: 'req_1', type: 'settings:getAll' } as any);
        expect(res?.response.ok).toBe(true);
        const settings = (res?.response as any).data.settings;
        expect(settings.version).toBe(6);
    });

    it('sets and gets a category', async () => {
        const sync = mockSyncStorage();
        (globalThis as any).browser = { runtime: { getManifest: () => ({ manifest_version: 3 }) }, storage: { sync } };
        (globalThis as any).chrome = undefined;

        const { handleSettingsRequest } = await import('../../../../src/runtimes/background/handlers/settings');
        const setRes = await handleSettingsRequest({
            v: PROTOCOL_VERSION,
            id: 'req_2',
            type: 'settings:setCategory',
            payload: { category: 'behavior', value: { showWordCount: false } },
        } as any);
        expect(setRes?.response.ok).toBe(true);

        const raw = sync.state[LEGACY_STORAGE_KEYS.appSettingsKey];
        expect(raw.behavior.showWordCount).toBe(false);

        const getRes = await handleSettingsRequest({
            v: PROTOCOL_VERSION,
            id: 'req_3',
            type: 'settings:getCategory',
            payload: { category: 'behavior' },
        } as any);

        expect(getRes?.response.ok).toBe(true);
        expect((getRes?.response as any).data.value.showWordCount).toBe(false);
    });

    it('persists export settings through the protocol', async () => {
        const sync = mockSyncStorage();
        (globalThis as any).browser = { runtime: { getManifest: () => ({ manifest_version: 3 }) }, storage: { sync } };
        (globalThis as any).chrome = undefined;

        const { handleSettingsRequest } = await import('../../../../src/runtimes/background/handlers/settings');
        const setRes = await handleSettingsRequest({
            v: PROTOCOL_VERSION,
            id: 'req_export',
            type: 'settings:setCategory',
            payload: { category: 'export', value: { pngWidthPreset: 'custom', pngCustomWidth: 417 } },
        } as any);
        expect(setRes?.response.ok).toBe(true);

        const raw = sync.state[LEGACY_STORAGE_KEYS.appSettingsKey];
        expect(raw.export.pngWidthPreset).toBe('custom');
        expect(raw.export.pngCustomWidth).toBe(420);
    });

    it('persists ChatGPT restore-position behavior settings through the protocol', async () => {
        const sync = mockSyncStorage();
        (globalThis as any).browser = { runtime: { getManifest: () => ({ manifest_version: 3 }) }, storage: { sync } };
        (globalThis as any).chrome = undefined;

        const { handleSettingsRequest } = await import('../../../../src/runtimes/background/handlers/settings');
        const setRes = await handleSettingsRequest({
            v: PROTOCOL_VERSION,
            id: 'req_chatgpt_behavior',
            type: 'settings:setCategory',
            payload: { category: 'chatgptBehavior', value: { restorePositionAfterSend: true } },
        } as any);
        expect(setRes?.response.ok).toBe(true);

        const raw = sync.state[LEGACY_STORAGE_KEYS.appSettingsKey];
        expect(raw.chatgptBehavior.restorePositionAfterSend).toBe(true);
    });

    it('rejects retired ChatGPT settings category through the protocol', async () => {
        const sync = mockSyncStorage({
            [LEGACY_STORAGE_KEYS.appSettingsKey]: {
                version: 3,
                platforms: { chatgpt: true, gemini: true, claude: true, deepseek: true },
                chatgpt: {
                    showFoldDock: true,
                    foldingMode: 'all',
                    defaultExpandedCount: 8,
                    enableVirtualization: false,
                },
                behavior: {
                    showSaveMessages: true,
                    showWordCount: true,
                    enableClickToCopy: true,
                    saveContextOnly: false,
                    _contextOnlyConfirmed: false,
                },
                reader: { renderCodeInReader: true },
                bookmarks: { sortMode: 'time-desc' },
                language: 'auto',
            },
        });
        (globalThis as any).browser = { runtime: { getManifest: () => ({ manifest_version: 3 }) }, storage: { sync } };
        (globalThis as any).chrome = undefined;

        const { handleSettingsRequest } = await import('../../../../src/runtimes/background/handlers/settings');
        const setRes = await handleSettingsRequest({
            v: PROTOCOL_VERSION,
            id: 'req_chatgpt_cleanup',
            type: 'settings:setCategory',
            payload: { category: 'chatgpt', value: { showConversationDirectory: false } },
        } as any);
        expect(setRes?.response.ok).toBe(false);
        expect((setRes?.response as any).error.code).toBe('INVALID_REQUEST');

        const raw = sync.state[LEGACY_STORAGE_KEYS.appSettingsKey];
        expect(raw.chatgpt.showFoldDock).toBe(true);
    });

    it('rejects legacy performance category through the protocol', async () => {
        const sync = mockSyncStorage();
        (globalThis as any).browser = { runtime: { getManifest: () => ({ manifest_version: 3 }) }, storage: { sync } };
        (globalThis as any).chrome = undefined;

        const { handleSettingsRequest } = await import('../../../../src/runtimes/background/handlers/settings');
        const setRes = await handleSettingsRequest({
            v: PROTOCOL_VERSION,
            id: 'req_legacy_set',
            type: 'settings:setCategory',
            payload: { category: 'performance', value: { chatgptFoldingMode: 'all' } },
        } as any);

        expect(setRes?.response.ok).toBe(false);
        expect((setRes?.response as any).error.code).toBe('INVALID_REQUEST');
    });
});
