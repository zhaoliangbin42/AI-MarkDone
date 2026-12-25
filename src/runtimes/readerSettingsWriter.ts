import { loadAndNormalize } from '../core/settings/migrations';
import { DEFAULT_SETTINGS, type AppSettings, type ReaderSettingsPatch } from '../core/settings/types';
import type { SettingsClient } from '../drivers/content/settings/settingsClient';
import { createInvalidResponseClientFailure, RuntimeClientRequestError } from '../drivers/shared/clients/clientResult';
import type { ReaderPanelPort } from '../ui/content/reader/ReaderPanelPort';

type ReaderSettings = AppSettings['reader'];

/** A preview is local to this window. Only the background merges edits into stored settings. */
export function createReaderSettingsWriter(
    client: SettingsClient,
    panel: ReaderPanelPort,
    initial?: ReaderSettings,
    isActive: () => boolean = () => true,
) {
    let confirmed = initial;
    let queue = Promise.resolve();
    const pending: ReaderSettingsPatch[] = [];

    const present = () => {
        const settings = pending.reduce<ReaderSettings>((current, patch) => ({
            ...current, ...patch,
            commentExport: { ...current.commentExport, ...patch.commentExport },
        }), confirmed ?? DEFAULT_SETTINGS.reader);
        panel.setReaderSettings(settings);
    };

    return {
        receive(settings: ReaderSettings): void {
            confirmed = settings;
            if (isActive()) present();
        },
        onChange(change: ReaderSettingsPatch): Promise<void> {
            const patch = structuredClone(change);
            pending.push(patch);
            const write = queue.then(async () => {
                try {
                    if (!isActive()) return;
                    if (!confirmed) {
                        const current = await client.getCategoryResult('reader');
                        if (!current.ok) throw new RuntimeClientRequestError(current.failure);
                        if (!current.data || typeof current.data !== 'object' || Array.isArray(current.data)) {
                            throw new RuntimeClientRequestError(createInvalidResponseClientFailure('Invalid Reader settings response').failure);
                        }
                        confirmed ??= loadAndNormalize({ version: DEFAULT_SETTINGS.version, reader: current.data }).reader;
                    }
                    if (!isActive()) return;
                    // SettingsClient publishes the authoritative snapshot before resolving this write.
                    const result = await client.setCategoryResult('reader', patch);
                    if (!result.ok) throw new RuntimeClientRequestError(result.failure);
                } finally {
                    pending.shift();
                    if (isActive()) present();
                }
            });
            queue = write.catch(() => undefined);
            return write;
        },
    };
}
