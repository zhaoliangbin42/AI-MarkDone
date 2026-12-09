import { installVisualHarnessBridge } from '../visualHarnessBridge';
import { createMessageExportFixture } from '../message-export/fixture';

const fixture = await createMessageExportFixture(true);
installVisualHarnessBridge({
    applyVariant: fixture.applyVariant,
    prepareForAudit: fixture.prepareForAudit,
    getState: fixture.getState,
});
await fixture.open();
