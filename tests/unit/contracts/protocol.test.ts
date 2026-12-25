import { describe, expect, it } from 'vitest';
import {
    PROTOCOL_VERSION,
    createRequestId,
    isExtRequest,
    isExtResponseForRequest,
} from '@/contracts/protocol';

describe('protocol', () => {
    it.each(['bookmarks:bulkMove', 'bookmarks:bulkRemove', 'bookmarks:exportSelected', 'bookmarks:save', 'bookmarks:page:save'])(
        'rejects malformed selection hashes but accepts reviewed and unversioned %s requests', type => {
            const payload = { items: [], url: 'https://chatgpt.com/c/sample', options: { updateExisting: true } };
            const req = { v: PROTOCOL_VERSION, id: createRequestId(), type, payload };
            expect(isExtRequest(req)).toBe(true);
            expect(isExtRequest({ ...req, payload: { ...payload, expectedSelectionHash: 'sha256:' + 'a'.repeat(64) } })).toBe(true);
            expect(isExtRequest({ ...req, payload: { ...payload, expectedSelectionHash: 'wrong' } })).toBe(false);
        },
    );

    it('createRequestId returns stable prefix', () => {
        const id = createRequestId();
        expect(id.startsWith('req_')).toBe(true);
        expect(id.length).toBeGreaterThan(10);
    });

    it('validates an optional Prompt deletion revision', () => {
        const request = { v: PROTOCOL_VERSION, id: createRequestId(), type: 'prompts:delete', payload: { id: 'prompt', expectedUpdatedAt: 123 } };
        expect(isExtRequest(request)).toBe(true);
        for (const expectedUpdatedAt of [-1, NaN, Infinity, '123', null]) {
            expect(isExtRequest({ ...request, payload: { id: 'prompt', expectedUpdatedAt } })).toBe(false);
        }
    });

    it('isExtRequest validates version and type', () => {
        const ok = { v: PROTOCOL_VERSION, id: createRequestId(), type: 'ping' } as const;
        expect(isExtRequest(ok)).toBe(true);

        const badV = { v: 999, id: createRequestId(), type: 'ping' };
        expect(isExtRequest(badV)).toBe(false);

        const badType = { v: PROTOCOL_VERSION, id: createRequestId(), type: 'nope' };
        expect(isExtRequest(badType)).toBe(false);
    });

    it('accepts only a response correlated to the originating request', () => {
        const request = {
            v: PROTOCOL_VERSION,
            id: 'request-123456',
            type: 'bookmarks:folders:list',
        } as const;
        expect(isExtResponseForRequest({
            v: PROTOCOL_VERSION,
            id: request.id,
            type: request.type,
            ok: true,
            data: { folders: [] },
        }, request)).toBe(true);
        expect(isExtResponseForRequest({
            v: PROTOCOL_VERSION,
            id: 'different-request',
            type: request.type,
            ok: true,
            data: { folders: [] },
        }, request)).toBe(false);
        expect(isExtResponseForRequest({
            v: PROTOCOL_VERSION,
            id: request.id,
            type: 'settings:getAll',
            ok: true,
            data: { folders: [] },
        }, request)).toBe(false);
    });

    it('rejects malformed protocol error envelopes', () => {
        const request = {
            v: PROTOCOL_VERSION,
            id: 'request-123456',
            type: 'bookmarks:folders:list',
        } as const;
        expect(isExtResponseForRequest({
            v: PROTOCOL_VERSION,
            id: request.id,
            type: request.type,
            ok: false,
            error: { code: 'NOT_A_PROTOCOL_CODE', message: 'Nope' },
        }, request)).toBe(false);
        expect(isExtResponseForRequest({
            v: PROTOCOL_VERSION,
            id: request.id,
            type: request.type,
            ok: false,
            error: { code: 'INTERNAL_ERROR' },
        }, request)).toBe(false);
    });

    it('accepts the Google Drive backup diagnostics request', () => {
        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'cloudBackup:diagnostics',
            payload: { provider: 'googleDrive' },
        })).toBe(true);
    });

    it('rejects obsolete automatic-backup requests from an older tab', () => {
        const request = { v: PROTOCOL_VERSION, id: createRequestId(), type: 'cloudBackup:setAutomatic' };
        expect(isExtRequest({ ...request, payload: { provider: 'googleDrive', enabled: true, connectedAt: '2026-12-12T10:00:00.000Z' } })).toBe(false);
        expect(isExtRequest({ ...request, payload: { provider: 'googleDrive', enabled: false } })).toBe(false);
    });

    it('requires the previewed payload hash for a cloud restore request', () => {
        const request = { v: PROTOCOL_VERSION, id: createRequestId(), type: 'cloudBackup:applyRestore', payload: {
            provider: 'googleDrive', snapshotId: 'snapshot-1', strategy: 'safeMerge', payloadHash: `sha256:${'a'.repeat(64)}`,
        } };
        expect(isExtRequest(request)).toBe(true);
        expect(isExtRequest({ ...request, payload: { ...request.payload, payloadHash: '' } })).toBe(false);
        expect(isExtRequest({ ...request, payload: { provider: 'googleDrive', snapshotId: 'snapshot-1', strategy: 'safeMerge' } })).toBe(false);
    });

    it('accepts a valid content ready handshake and rejects malformed payloads', () => {
        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'content:ready',
            payload: { platform: 'chatgpt', url: 'https://chatgpt.com/c/mock' },
        })).toBe(true);

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'content:ready',
            payload: { platform: 'gemini', url: 'https://gemini.google.com/app' },
        })).toBe(true);

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'content:ready',
            payload: { platform: 'chatgpt' },
        })).toBe(false);
    });

    it('accepts detached reader session requests and rejects malformed create payloads', () => {
        const snapshot = {
            items: [{ id: 'item-1', userPrompt: 'Hello', content: 'World' }],
            startIndex: 0,
            sourceUrl: 'https://chatgpt.com/c/mock',
            theme: 'light',
            createdAt: Date.now(),
            updatedAt: Date.now(),
        };

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'readerSession:create',
            payload: { snapshot },
        })).toBe(true);

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'readerSession:get',
            payload: { sessionId: 'reader_1' },
        })).toBe(true);

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'readerSession:draft',
            payload: { sessionId: 'reader_1' },
        })).toBe(true);

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'readerSession:draft',
            payload: { sessionId: 'reader_1', text: 'Edited draft' },
        })).toBe(true);

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'readerSession:beforeSend',
            payload: { sessionId: 'reader_1' },
        })).toBe(true);

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'readerSession:send',
            payload: { sessionId: 'reader_1', text: 'Next prompt' },
        })).toBe(true);

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'readerSession:create',
            payload: { snapshot: { ...snapshot, items: 'bad' } },
        })).toBe(false);
    });

    it('requires versioned bounded detached asset requests and lease release', () => {
        const base = { v: PROTOCOL_VERSION, id: createRequestId(), type: 'readerSession:assets', payload: { version: 1, sessionId: 'reader_1', itemId: 'item-1', blockVersions: [{ blockId: 'block-1', visualDigest: 'visual-1' }] } };
        expect(isExtRequest(base)).toBe(true);
        expect(isExtRequest({ ...base, payload: { ...base.payload, version: 2 } })).toBe(false);
        expect(isExtRequest({ ...base, payload: { ...base.payload, itemId: '' } })).toBe(false);
        expect(isExtRequest({ ...base, type: 'readerSession:releaseAssets', payload: { version: 1, sessionId: 'reader_1', leaseId: 'lease-1' } })).toBe(true);
    });

    it('accepts detached locate with an omitted or non-empty document key', () => {
        const base = { v: PROTOCOL_VERSION, id: createRequestId(), type: 'readerSession:locate', payload: {
            sessionId: 'reader_1', position: 1, messageId: 'assistant-1',
        } };
        expect(isExtRequest(base)).toBe(true);
        expect(isExtRequest({ ...base, payload: { ...base.payload, documentKey: 'chatgpt:conversation:bound-12345678' } })).toBe(true);
    });

    it.each(['', '   ', '\n\t', null, 42, true, {}, []])('rejects an invalid optional detached locate document key: %j', (documentKey) => {
        expect(isExtRequest({ v: PROTOCOL_VERSION, id: createRequestId(), type: 'readerSession:locate', payload: {
            sessionId: 'reader_1', position: 1, messageId: 'assistant-1', documentKey,
        } })).toBe(false);
    });

    it('validates annotation CRUD and navigation messages', () => {
        const annotation = {
            id: 'a1',
            itemId: 'item-1',
            target: { assistantMessageId: 'assistant-1' },
            quoteText: 'Quote',
            sourceMarkdown: 'Quote',
            comment: 'Note',
            selectors: {
                textQuote: { exact: 'Quote', prefix: '', suffix: '' },
                textPosition: { start: 0, end: 5 },
                domRange: null,
                atomicRefs: [],
            },
            createdAt: 1,
            updatedAt: 1,
            revision: 1,
            lastKnownAnchorState: 'anchored',
        };
        const document = { platform: 'chatgpt', conversationId: 'conv-1' };
        expect(isExtRequest({ v: PROTOCOL_VERSION, id: createRequestId(), type: 'annotations:create', payload: { document, annotation } })).toBe(true);
        expect(isExtRequest({ v: PROTOCOL_VERSION, id: createRequestId(), type: 'annotations:update', payload: { document, annotation, expectedRevision: 1 } })).toBe(true);
        expect(isExtRequest({ v: PROTOCOL_VERSION, id: createRequestId(), type: 'annotations:navigate', payload: { document, annotationId: 'a1' } })).toBe(true);
        expect(isExtRequest({ v: PROTOCOL_VERSION, id: createRequestId(), type: 'annotations:focus', payload: { document, annotationId: '' } })).toBe(false);
    });

    it('accepts prompt library requests and rejects malformed save payloads', () => {
        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'prompts:list',
            payload: { context: 'composer' },
        })).toBe(true);

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'prompts:save',
            payload: {
                prompt: {
                    id: 'prompt-custom',
                    title: 'Summarize',
                    content: 'Summarize this.',
                    triggerText: '\\sum',
                    contexts: ['composer', 'readerComment'],
                    enabled: true,
                },
            },
        })).toBe(true);

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'prompts:delete',
            payload: { id: 'prompt-custom' },
        })).toBe(true);

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'prompts:reorder',
            payload: { ids: ['prompt-b', 'prompt-a'] },
        })).toBe(true);

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'prompts:reorder',
            payload: { ids: [] },
        })).toBe(false);

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'prompts:save',
            payload: { prompt: { id: 'missing-content', title: 'Bad' } },
        })).toBe(false);
    });

    it('does not expose portable prompt import or export as runtime protocol actions', () => {
        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'prompts:export',
        })).toBe(false);

        expect(isExtRequest({
            v: PROTOCOL_VERSION,
            id: createRequestId(),
            type: 'prompts:import',
            payload: {
                version: 1,
                prompts: [],
            },
        })).toBe(false);
    });
});
