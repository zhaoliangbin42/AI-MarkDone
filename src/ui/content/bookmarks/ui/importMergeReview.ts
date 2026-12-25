import { t } from '../../components/i18n';
import type { LibraryRestoreCounts } from '../../../../core/cloudBackup/library';

export type ImportMergeReviewResult = {
    imported?: number;
    skippedDuplicates?: number;
    renamed?: number;
    warnings?: string[];
    folderCreateFailures?: number;
};

export type ImportMergeReviewModal = {
    body: HTMLElement;
    kind: 'info' | 'warning';
};

function addMergeNotice(body: HTMLElement, message: string): void {
    let notice = body.querySelector<HTMLElement>(':scope > .merge-entry');
    if (!notice) {
        notice = document.createElement('div');
        notice.className = 'merge-entry aimd-material-card';
        body.prepend(notice);
    }
    const line = document.createElement('p');
    line.textContent = message;
    notice.append(line);
}

export function buildImportMergeReviewModalBody(result: ImportMergeReviewResult, phase: 'preview' | 'result' = 'result'): ImportMergeReviewModal {
    const preview = phase === 'preview';
    const body = document.createElement('div');
    body.className = 'import-merge-review';
    const summarySection = document.createElement('section');
    summarySection.className = 'merge-section merge-section--summary';
    const summaryHeading = document.createElement('div');
    summaryHeading.className = 'merge-section__heading';
    summaryHeading.textContent = t(preview ? 'cloudBackupWillAdd' : 'importMergeSummaryHeading');
    const summary = document.createElement('div');
    summary.className = 'merge-summary';

    const items = [
        { label: t(preview ? 'bookmarks' : 'importMergeSummaryImported'), value: result.imported ?? 0 },
        ...(preview ? [] : [
            { label: t('importMergeSummarySkippedDuplicates'), value: result.skippedDuplicates },
            { label: t('importMergeSummaryRenamedTitles'), value: result.renamed },
            { label: t('importMergeSummaryFolderFallbacks'), value: result.folderCreateFailures },
        ].filter(item => item.value)),
    ];

    for (const item of items) {
        const article = document.createElement('article');
        article.className = 'merge-summary-item aimd-material-card';
        if (preview) article.dataset.role = 'planned-bookmarks';
        const label = document.createElement('span');
        label.className = 'merge-summary-item__label';
        label.textContent = item.label;
        const value = document.createElement('strong');
        value.textContent = String(item.value);
        article.append(label, value);
        summary.appendChild(article);
    }

    summarySection.append(summaryHeading, summary);
    body.appendChild(summarySection);

    if (preview) {
        const notes = [...(result.warnings ?? [])];
        if (result.skippedDuplicates) notes.push(t('cloudBackupWillSkip', String(result.skippedDuplicates)));
        if (notes.length) addMergeNotice(body, notes.join(' '));
        return { body, kind: 'info' };
    }

    const detailSection = document.createElement('section');
    detailSection.className = 'merge-section merge-section--detail';
    const detailHeading = document.createElement('div');
    detailHeading.className = 'merge-section__heading';
    detailHeading.textContent = t('importMergeDetailsHeading');
    const entries = document.createElement('div');
    entries.className = 'merge-entry-list';
    const warningMessages = Array.isArray(result.warnings) ? result.warnings : [];
    const rows = [
        {
            title: t('importMergeImportedBookmarksTitle'),
            detail: t('importMergeImportedBookmarksDetail', String(result.imported ?? 0)),
            status: 'import',
        },
        ...(result.skippedDuplicates ? [{
            title: t('importMergeDuplicateBookmarksTitle'),
            detail: t('importMergeDuplicateBookmarksDetail', String(result.skippedDuplicates ?? 0)),
            status: 'duplicate',
        }] : []),
        ...(result.renamed ? [{
            title: t('importMergeRenamedTitlesTitle'),
            detail: t('importMergeRenamedTitlesDetail', String(result.renamed ?? 0)),
            status: 'rename',
        }] : []),
        ...warningMessages.map((warning) => ({ title: t('importMergeWarningTitle'), detail: warning, status: 'normal' as const })),
    ];

    for (const row of rows) {
        const article = document.createElement('article');
        article.className = 'merge-entry aimd-material-card';
        const top = document.createElement('div');
        top.className = 'merge-entry__top';
        const title = document.createElement('strong');
        title.textContent = row.title;
        const status = document.createElement('span');
        status.className = 'merge-entry-status';
        status.dataset.status = row.status;
        status.textContent = row.status === 'import' ? t('importedStatus')
            : row.status === 'duplicate' ? t('importMergeStatusDuplicate')
                : row.status === 'rename' ? t('renamedStatus')
                    : t('importMergeStatusInfo');
        top.append(title, status);
        const detail = document.createElement('p');
        detail.textContent = row.detail;
        article.append(top, detail);
        entries.appendChild(article);
    }

    detailSection.append(detailHeading, entries);
    body.appendChild(detailSection);

    return {
        body,
        kind: warningMessages.length > 0 || (result.folderCreateFailures ?? 0) > 0 ? 'warning' : 'info',
    };
}

export function appendLibraryImportSummary(body: HTMLElement, counts: LibraryRestoreCounts): number {
    const summary = body.querySelector('.merge-summary');
    for (const [label, count] of [
        [t('libraryHighlights'), counts.highlights.added],
        [t('libraryAnnotations'), counts.annotations.added],
        [t('cloudBackupBookmarkFolders'), counts.bookmarkFolders.added],
        [t('cloudBackupMarkFolders'), counts.folders.added],
        [t('cloudBackupConversationNames'), counts.conversations.added],
    ] as const) {
        if (!count) continue;
        const item = document.createElement('article');
        item.className = 'merge-summary-item aimd-material-card';
        const name = document.createElement('span'); name.className = 'merge-summary-item__label'; name.textContent = label;
        const value = document.createElement('strong'); value.textContent = String(count);
        item.append(name, value);
        summary?.append(item);
    }
    const conflicts = counts.highlights.conflict + counts.annotations.conflict + counts.folders.conflict + counts.conversations.conflict;
    if (conflicts) addMergeNotice(body, t('cloudBackupLibraryConflicts', String(conflicts)));
    return conflicts;
}
