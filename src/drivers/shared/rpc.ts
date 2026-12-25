import { isExtResponseForRequest, type ExtRequest, type ExtResponse } from '../../contracts/protocol';
import { browser } from './browser';

export type RpcOptions = {
    timeoutMs?: number;
    recoverReadOnWake?: boolean;
};

export type RpcTransportFailureCode =
    | 'RUNTIME_UNAVAILABLE'
    | 'CONTEXT_INVALIDATED'
    | 'RECEIVER_UNAVAILABLE'
    | 'REQUEST_TIMEOUT'
    | 'INVALID_RESPONSE'
    | 'TRANSPORT_FAILED';

export type RpcTransportFailure = {
    code: RpcTransportFailureCode;
    message: string;
    delivery: 'not-sent' | 'unknown';
};

export type RpcCallResult =
    | { kind: 'response'; response: ExtResponse }
    | { kind: 'transport-failure'; failure: RpcTransportFailure };

function transportFailure(
    code: RpcTransportFailureCode,
    message: string,
    delivery: RpcTransportFailure['delivery'],
): RpcCallResult {
    return {
        kind: 'transport-failure',
        failure: { code, message, delivery },
    };
}

function classifyTransportError(error: unknown): RpcTransportFailure {
    const message = error instanceof Error ? error.message : String(error ?? '');
    if (/extension context invalidated/i.test(message)) {
        return { code: 'CONTEXT_INVALIDATED', message: message || 'Extension context invalidated', delivery: 'not-sent' };
    }
    if (/receiving end does not exist|could not establish connection/i.test(message)) {
        return { code: 'RECEIVER_UNAVAILABLE', message: message || 'Extension receiver is unavailable', delivery: 'not-sent' };
    }
    return { code: 'TRANSPORT_FAILED', message: message || 'sendMessage failed', delivery: 'unknown' };
}

// Only snapshot reads can recover a cold background receiver.
// Never replay writes or requests whose delivery is unknown.
const WAKE_RETRY_READS = new Set<ExtRequest['type']>([
    'settings:getAll', 'settings:getCategory', 'readerSession:get',
    'bookmarks:list', 'bookmarks:positions', 'bookmarks:folders:list',
]);

export async function sendExtRequest<T extends ExtRequest>(request: T, options?: RpcOptions): Promise<RpcCallResult> {
    const timeoutMs = options?.timeoutMs ?? 8000;

    const send = async (): Promise<RpcCallResult> => {
        try {
            const runtime: any = (browser as any)?.runtime;
            if (!runtime?.sendMessage) {
                return transportFailure('RUNTIME_UNAVAILABLE', 'runtime.sendMessage is unavailable', 'not-sent');
            }
            const res = await runtime.sendMessage(request);
            if (!isExtResponseForRequest(res, request)) {
                return transportFailure('INVALID_RESPONSE', 'Invalid response', 'unknown');
            }
            return { kind: 'response', response: res };
        } catch (e) {
            return { kind: 'transport-failure', failure: classifyTransportError(e) };
        }
    };

    let timer: ReturnType<typeof globalThis.setTimeout> | null = null;
    let retryTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
    let finishRetryWait: () => void = () => undefined;
    let finished = false;
    const deadline = Date.now() + timeoutMs;
    const sendWithWakeRecovery = async (): Promise<RpcCallResult> => {
        const first = await send();
        if (finished || !options?.recoverReadOnWake || !WAKE_RETRY_READS.has(request.type)
            || first.kind !== 'transport-failure' || first.failure.code !== 'RECEIVER_UNAVAILABLE'
            || first.failure.delivery !== 'not-sent'
            || deadline - Date.now() <= 150) return first;
        await new Promise<void>(resolve => {
            finishRetryWait = resolve;
            retryTimer = globalThis.setTimeout(resolve, 150);
        });
        if (finished || Date.now() >= deadline) return first;
        return send();
    };
    try {
        const timeout = new Promise<RpcCallResult>((resolve) => {
            timer = globalThis.setTimeout(() => resolve(
                transportFailure('REQUEST_TIMEOUT', 'Request timed out', 'unknown'),
            ), timeoutMs);
        });
        return await Promise.race([sendWithWakeRecovery(), timeout]);
    } finally {
        finished = true;
        if (timer !== null) globalThis.clearTimeout(timer);
        if (retryTimer !== null) globalThis.clearTimeout(retryTimer);
        finishRetryWait();
    }
}
