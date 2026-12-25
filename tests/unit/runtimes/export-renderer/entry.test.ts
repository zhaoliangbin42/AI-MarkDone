import { afterEach, describe, expect, it, vi } from 'vitest';

describe('export renderer entry', () => {
    afterEach(() => {
        vi.resetModules();
        vi.restoreAllMocks();
    });

    it('rejects malformed requests and benchmark-only PNG jobs in the installed renderer', async () => {
        await import('@/runtimes/export-renderer/entry');
        const channel = new MessageChannel();
        const messages: unknown[] = [];
        const response = new Promise<unknown[]>((resolve) => {
            channel.port1.addEventListener('message', (event) => {
                messages.push(event.data);
                if (messages.length === 3) resolve(messages);
            });
            channel.port1.start();
        });

        window.dispatchEvent(new MessageEvent('message', {
            source: null,
            data: { v: 1, type: 'aimd:export-render-host:connect' },
            ports: [channel.port2],
        }));
        channel.port1.postMessage({
            v: 1,
            type: 'start',
            jobId: 'invalid-job',
            job: { kind: 'message-png', document: null, options: null },
        });
        channel.port1.postMessage({
            v: 1,
            type: 'start',
            jobId: 'benchmark-job',
            job: {
                kind: 'message-png',
                document: {
                    schemaVersion: 1,
                    profile: 'message-card-v1',
                    title: 'Conversation',
                    labels: { user: 'You', assistant: 'Assistant' },
                    sections: [{ sourceIndex: 1, heading: 'Message 1', userText: 'Question', assistantMarkdown: 'Answer' }],
                },
                options: { widthCssPx: 480, requestedPixelRatio: 1 },
            },
        });

        await expect(response).resolves.toMatchObject([{ v: 1, type: 'aimd:export-render-host:ready' }, {
            type: 'failed',
            jobId: 'invalid-job',
            code: 'INVALID_REQUEST',
        }, {
            type: 'failed',
            jobId: 'benchmark-job',
            code: 'INVALID_REQUEST',
        }]);
        channel.port1.close();
    });
});
