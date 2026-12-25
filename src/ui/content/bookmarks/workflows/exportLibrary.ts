import { t } from '../../components/i18n';
import { showToast } from '../../../../utils/toast';
import type { BookmarksPanelController } from '../BookmarksPanelController';

/** Both entry points request the complete Library. Selection exports remain bookmark-only. */
export async function exportLibrary(
    controller: Pick<BookmarksPanelController, 'exportAll' | 'exportSelected' | 'setPanelStatus'>,
    reportError: (title: string, message: string) => Promise<void>,
    selected = false,
): Promise<void> {
    const title = t(selected ? 'exportSelected' : 'exportBookmarks');
    let url: string | undefined;
    try {
        const result = await (selected ? controller.exportSelected(true) : controller.exportAll(true));
        if (!result.ok) return reportError(title, result.message);
        const json = JSON.stringify(result.data.payload, null, 2);
        if (!json) throw new Error('Missing Library export');
        url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const anchor = document.createElement('a');
        anchor.download = selected ? 'ai-markdone-bookmarks-selected.json' : 'ai-markdone-library.json';
        anchor.href = url;
        anchor.click();
        controller.setPanelStatus(t('exportedStatus'));
        showToast({ text: t('exportedStatus'), tone: 'success' });
    } catch {
        await reportError(title, t('messageExportFailed'));
    } finally {
        if (url) window.setTimeout(URL.revokeObjectURL.bind(URL, url), 500);
    }
}
