import { PROTOCOL_VERSION, type ExtRequest, type ExtResponse } from '../../../contracts/protocol';
import { isAnnotationPanelPreferences, normalizeAnnotationPanelSession } from '../../../contracts/annotationPanel';
import { isChatGPTPageUrl } from '../../../contracts/chatgptHosts';
import { browser } from '../../../drivers/shared/browser';
import { localStoragePort } from '../../../drivers/background/storage/localStoragePort';
import { backgroundStorageQueue } from '../../../drivers/background/storage/asyncQueue';
const PREFS = 'aimd:annotation-panel:preferences:v1';
const tabKey = (id: number) => `aimd:annotation-panel:tab:${id}`;
export async function handleAnnotationPanelRequest(request: ExtRequest, sender: any): Promise<{
    response: ExtResponse;
} | null> {
    if (request.type !== 'annotationPanel:get' && request.type !== 'annotationPanel:set')
        return null;
    if (!Number.isInteger(sender?.tab?.id) || !isChatGPTPageUrl(sender?.url ?? sender?.tab?.url ?? ''))
        return { response: { v: PROTOCOL_VERSION, id: request.id, type: request.type, ok: false, error: { code: 'PERMISSION_DENIED', message: 'Annotation panel requires a ChatGPT tab' } } };
    return backgroundStorageQueue.enqueue(async () => {
        const sessionArea = browser.storage.session;
        const key = tabKey(sender.tab.id);
        if (request.type === 'annotationPanel:set') {
            if (request.payload.preferences)
                await localStoragePort.set({ [PREFS]: request.payload.preferences });
            if (request.payload.session)
                await sessionArea?.set({ [key]: request.payload.session });
            return { response: { v: PROTOCOL_VERSION, id: request.id, type: request.type, ok: true, data: { saved: true } } };
        }
        const local = await localStoragePort.get(PREFS);
        const session = (await sessionArea?.get(key))?.[key];
        return { response: { v: PROTOCOL_VERSION, id: request.id, type: request.type, ok: true, data: { preferences: isAnnotationPanelPreferences(local[PREFS]) ? local[PREFS] : null, session: normalizeAnnotationPanelSession(session) } } };
    });
}
export async function removeAnnotationPanelTabState(id: number): Promise<void> { await backgroundStorageQueue.enqueue(async () => { await browser.storage.session?.remove(tabKey(id)); }); }
