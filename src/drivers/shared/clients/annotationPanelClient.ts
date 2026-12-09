import { createRequestId, PROTOCOL_VERSION } from '../../../contracts/protocol';
import { isAnnotationPanelState, type AnnotationPanelState } from '../../../contracts/annotationPanel';
import { requestRuntimeClient, unwrapRuntimeClientResult } from './clientResult';
export const annotationPanelClient = {
    async load(): Promise<AnnotationPanelState> {
        const data = unwrapRuntimeClientResult(await requestRuntimeClient({ v: PROTOCOL_VERSION, id: createRequestId(), type: 'annotationPanel:get' }));
        if (!isAnnotationPanelState(data))
            throw new Error('Invalid annotation panel state');
        return data;
    },
    async save(state: AnnotationPanelState): Promise<void> {
        const data = unwrapRuntimeClientResult(await requestRuntimeClient<{
            saved: boolean;
        }>({ v: PROTOCOL_VERSION, id: createRequestId(), type: 'annotationPanel:set', payload: state }));
        if (data?.saved !== true)
            throw new Error('Annotation panel state was not saved');
    },
};
