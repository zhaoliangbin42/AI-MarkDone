import { installVisualHarnessBridge } from '../visualHarnessBridge';
import { createMessageExportFixture } from './fixture';

const fixture = await createMessageExportFixture(false);
installVisualHarnessBridge({
    applyVariant: fixture.applyVariant,
    prepareForAudit: fixture.prepareForAudit,
    getState: fixture.getState,
});
await fixture.open();
