import type { CloudBackupProviderId } from '../../../../contracts/protocol';
import type { CloudBackupSnapshotSummary } from '../../../../core/cloudBackup/types';
import {
    CLOUD_BACKUP_RPC_TIMEOUT_MS,
    cloudBackupClient,
} from '../../../../drivers/shared/clients/cloudBackupClient';
import type { ModalHost } from '../../components/ModalHost';
import { t } from '../../components/i18n';
import type { CloudBackupSettingsPanelActions } from '../ui/cloudBackup/CloudBackupSettingsPanel';
import { appendLibraryImportSummary, buildImportMergeReviewModalBody } from '../ui/importMergeReview';

type CloudBackupClient = typeof cloudBackupClient;

type CloudBackupProgressController = {
    close(): void;
};

type CloudBackupProgressOptions = {
    timeoutBudgetMs?: number;
};

function formatSnapshotCreatedAt(value: string): string {
    if (Number.isNaN(Date.parse(value))) return value || 'Unknown time';
    return new Date(value).toLocaleString();
}

function formatSnapshotSize(value: number): string {
    if (!Number.isFinite(value) || value <= 0) return t('cloudBackupSnapshotSizeUnknown');
    const units = ['B', 'KB', 'MB', 'GB'];
    let size = value;
    let unitIndex = 0;
    while (size >= 1024 && unitIndex < units.length - 1) {
        size /= 1024;
        unitIndex += 1;
    }
    const digits = unitIndex === 0 || size >= 10 ? 0 : 1;
    return `${size.toFixed(digits)} ${units[unitIndex]}`;
}

function formatProgressRemaining(milliseconds: number): string {
    const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export class BookmarksCloudBackupWorkflow {
    private readonly client: CloudBackupClient;

    constructor(private readonly options: {
        getModalHost: () => ModalHost | null;
        onRestoreApplied?: () => Promise<void>;
        client?: CloudBackupClient;
    }) {
        this.client = options.client ?? cloudBackupClient;
    }

    createSettingsActions(): CloudBackupSettingsPanelActions {
        return {
            status: async (provider) => {
                const result = await this.client.status(provider);
                if (!result.ok) return { connected: false, lastError: result.message };
                return result.data ?? { connected: false };
            },
            connect: async (provider) => {
                const confirmed = await this.modalHost?.confirm({
                    kind: 'info',
                    title: t('cloudBackupConnectConfirmTitle'),
                    message: t('cloudBackupConnectConfirmDesc'),
                    confirmText: t('cloudBackupConnectConfirmAction'),
                    cancelText: t('btnCancel'),
                });
                if (!confirmed) return { connected: false };
                const result = await this.client.connect(provider);
                if (!result.ok) {
                    await this.showError(result.message);
                    return { connected: false };
                }
                return { connected: true };
            },
            disconnect: async (provider) => {
                const result = await this.client.disconnect(provider);
                if (!result.ok) {
                    await this.showError(result.message);
                    return { connected: true };
                }
                return { connected: false };
            },
            openSettings: async () => this.showGoogleDriveBackupSettings(),
            backupNow: async (provider) => this.backupToCloud(provider),
            restore: async (provider) => this.previewCloudRestore(provider),
        };
    }

    private get modalHost(): ModalHost | null {
        return this.options.getModalHost();
    }

    private async showError(message: string): Promise<void> {
        await this.modalHost?.alert({
            kind: 'error',
            title: t('cloudBackupErrorTitle'),
            message,
            confirmText: t('btnOk'),
        });
    }

    private async backupToCloud(provider: CloudBackupProviderId): Promise<void> {
        const progress = this.showCloudBackupProgress(
            t('cloudBackupProgressUploadingDrive'),
            t('cloudBackupProgressPreparingBookmarks'),
            { timeoutBudgetMs: CLOUD_BACKUP_RPC_TIMEOUT_MS.backupNow },
        );
        let result: Awaited<ReturnType<CloudBackupClient['backupNow']>>;
        try {
            result = await this.client.backupNow(provider);
        } finally {
            progress?.close();
        }
        await this.modalHost?.alert({
            kind: result.ok ? 'info' : 'error',
            title: result.ok ? t('cloudBackupCompleteTitle') : t('cloudBackupErrorTitle'),
            message: result.ok
                ? t('cloudBackupCompleteDesc')
                : result.message,
            confirmText: t('btnOk'),
        });
    }

    private async previewCloudRestore(provider: CloudBackupProviderId): Promise<void> {
        const listProgress = this.showCloudBackupProgress(
            t('cloudBackupRestore'),
            t('cloudBackupProgressReadingList'),
            { timeoutBudgetMs: CLOUD_BACKUP_RPC_TIMEOUT_MS.listSnapshots },
        );
        let list: Awaited<ReturnType<CloudBackupClient['listSnapshots']>>;
        try {
            list = await this.client.listSnapshots(provider);
        } finally {
            listProgress?.close();
        }
        if (!list.ok) {
            await this.showError(list.message);
            return;
        }
        const snapshots = list.data.snapshots ?? [];
        if (snapshots.length === 0) {
            await this.modalHost?.alert({
                kind: 'info',
                title: t('cloudBackupNoSnapshotsTitle'),
                message: t('cloudBackupNoSnapshotsDesc'),
                confirmText: t('btnOk'),
            });
            return;
        }
        const selected = await this.chooseCloudSnapshot(snapshots);
        if (!selected) return;
        const previewProgress = this.showCloudBackupProgress(
            t('cloudBackupRestore'),
            t('cloudBackupProgressBuildingPreview'),
            { timeoutBudgetMs: CLOUD_BACKUP_RPC_TIMEOUT_MS.previewRestore },
        );
        let preview: Awaited<ReturnType<CloudBackupClient['previewRestore']>>;
        try {
            preview = await this.client.previewRestore({ provider, snapshotId: selected.snapshotId, strategy: 'safeMerge' });
        } finally {
            previewProgress?.close();
        }
        if (!preview.ok) {
            await this.showError(preview.message);
            return;
        }
        if (!await this.confirmCloudBackupRestorePreview(preview.data)) return;

        const applyProgress = this.showCloudBackupProgress(
            t('cloudBackupApplyRestore'),
            t('cloudBackupProgressApplyingMerge'),
            { timeoutBudgetMs: CLOUD_BACKUP_RPC_TIMEOUT_MS.applyRestore },
        );
        let applied: Awaited<ReturnType<CloudBackupClient['applyRestore']>>;
        try {
            applied = await this.client.applyRestore({ provider, snapshotId: selected.snapshotId, strategy: 'safeMerge', payloadHash: preview.data.snapshot.payloadHash });
        } finally {
            applyProgress?.close();
        }
        if (!applied.ok) {
            await this.showError(applied.message);
            return;
        }
        await this.options.onRestoreApplied?.();
        const result = applied.data ?? {};
        await this.modalHost?.alert({
            kind: 'info',
            title: t('cloudBackupRestoreCompleteTitle'),
            message: result.library
                ? t('cloudBackupLibraryRestoreCompleteDesc', [
                    String(result.restored ?? 0), String(result.library.highlights?.added ?? 0),
                    String(result.library.annotations?.added ?? 0), String(Number(result.library.bookmarkFolders?.added ?? 0) + Number(result.library.folders?.added ?? 0)),
                ])
                : t('cloudBackupRestoreCompleteDesc', [
                    String(result.restored ?? 0), String(result.localOnly ?? 0),
                    String(result.skippedDuplicates ?? 0), String(result.conflicts ?? 0),
                ]),
            confirmText: t('btnOk'),
        });
    }

    private async confirmCloudBackupRestorePreview(previewData: any): Promise<boolean> {
        const modal = this.modalHost;
        if (!modal) return false;
        const plan = previewData?.plan ?? {};
        const warnings: string[] = [];
        const localOnly = Number(plan.localOnlyCount ?? 0);
        const conflicts = Number(plan.conflictCount ?? 0);
        if (localOnly > 0) {
            warnings.push(t('cloudBackupRestoreLocalOnlyWarning', [String(localOnly)]));
        }
        if (conflicts > 0) {
            warnings.push(t('cloudBackupRestoreConflictWarning', [String(conflicts)]));
        }
        const review = buildImportMergeReviewModalBody({
            imported: Array.isArray(plan.bookmarksToUpsert) ? plan.bookmarksToUpsert.length : 0,
            skippedDuplicates: Number(plan.duplicateCount ?? 0),
            warnings,
        }, 'preview');
        const library = previewData?.library;
        let libraryConflicts = 0;
        if (library) {
            libraryConflicts = appendLibraryImportSummary(review.body, library);
        } else {
            const note = document.createElement('p');
            note.textContent = t('cloudBackupLegacyScope');
            review.body.append(note);
        }

        return new Promise((resolve) => {
            void modal.showCustom({
                kind: warnings.length > 0 || libraryConflicts > 0 ? 'warning' : review.kind,
                title: t('cloudBackupRestorePreviewKind'),
                body: review.body,
                footer: (footer, close) => {
                    const cancel = document.createElement('button');
                    cancel.type = 'button';
                    cancel.className = 'mock-modal__button mock-modal__button--secondary';
                    cancel.textContent = t('btnCancel');
                    cancel.dataset.action = 'modal-cancel';
                    cancel.addEventListener('click', () => {
                        close();
                        resolve(false);
                    });

                    const apply = document.createElement('button');
                    apply.type = 'button';
                    apply.className = 'mock-modal__button mock-modal__button--primary';
                    apply.textContent = t('cloudBackupApplyRestore');
                    apply.dataset.action = 'modal-confirm';
                    apply.addEventListener('click', () => {
                        close();
                        resolve(true);
                    });

                    footer.append(cancel, apply);
                    window.setTimeout(() => apply.focus(), 0);
                },
                onDismiss: () => resolve(false),
            });
        });
    }

    private showCloudBackupProgress(
        title: string,
        initialMessage: string,
        options: CloudBackupProgressOptions = {},
    ): CloudBackupProgressController | null {
        const modal = this.modalHost;
        if (!modal) return null;

        const body = document.createElement('div');
        body.className = 'cloud-backup-progress';
        const status = document.createElement('p');
        status.className = 'cloud-backup-progress__status';
        status.dataset.role = 'cloud-backup-progress-status';
        status.textContent = initialMessage;
        const budget = document.createElement('p');
        budget.className = 'cloud-backup-progress__budget';
        budget.dataset.role = 'cloud-backup-progress-budget';

        const timeoutBudgetMs = options.timeoutBudgetMs;
        const startedAt = Date.now();
        const updateBudget = () => {
            if (!timeoutBudgetMs) return;
            const remaining = timeoutBudgetMs - (Date.now() - startedAt);
            budget.textContent = t('cloudBackupProgressTimeBudget', [formatProgressRemaining(remaining)]);
        };
        updateBudget();
        body.append(status, budget);

        let closeModal: (() => void) | null = null;
        const budgetTimer = timeoutBudgetMs ? window.setInterval(updateBudget, 1000) : null;
        void modal.showCustom({
            kind: 'info',
            title,
            body,
            footer: (footer, close) => {
                closeModal = close;
                const working = document.createElement('button');
                working.type = 'button';
                working.className = 'mock-modal__button mock-modal__button--secondary';
                working.textContent = t('cloudBackupProgressWorking');
                working.disabled = true;
                footer.appendChild(working);
            },
            onDismiss: () => {
                if (budgetTimer !== null) window.clearInterval(budgetTimer);
                closeModal = null;
            },
        });

        return {
            close: () => {
                const close = closeModal;
                closeModal = null;
                if (budgetTimer !== null) window.clearInterval(budgetTimer);
                window.setTimeout(() => close?.(), 0);
            },
        };
    }

    private async chooseCloudSnapshot(snapshots: CloudBackupSnapshotSummary[]): Promise<CloudBackupSnapshotSummary | null> {
        const modal = this.modalHost;
        if (!modal) return snapshots[0] ?? null;
        return new Promise((resolve) => {
            const body = document.createElement('div');
            body.className = 'cloud-backup-settings-modal';
            const description = document.createElement('p');
            description.textContent = t('cloudBackupChooseSnapshotDesc');
            let selectedId = snapshots[0]?.snapshotId ?? null;
            const list = document.createElement('div');
            list.className = 'cloud-backup-snapshot-list';
            list.dataset.role = 'cloud-backup-snapshot-list';
            const updateSelected = () => {
                Array.from(list.querySelectorAll<HTMLElement>('.cloud-backup-snapshot-option')).forEach((option) => {
                    const selected = option.dataset.snapshotId === selectedId;
                    option.dataset.selected = selected ? '1' : '0';
                    option.setAttribute('aria-checked', selected ? 'true' : 'false');
                });
            };
            snapshots.forEach((snapshot, index) => {
                const option = document.createElement('button');
                option.type = 'button';
                option.className = 'cloud-backup-snapshot-option aimd-material-choice';
                option.dataset.snapshotId = snapshot.snapshotId;
                option.dataset.selected = index === 0 ? '1' : '0';
                option.setAttribute('role', 'radio');
                option.setAttribute('aria-checked', index === 0 ? 'true' : 'false');
                const radio = document.createElement('span');
                radio.className = 'cloud-backup-snapshot-radio';
                radio.setAttribute('aria-hidden', 'true');
                const content = document.createElement('span');
                content.className = 'cloud-backup-snapshot-content';
                const createdAt = document.createElement('strong');
                createdAt.className = 'cloud-backup-snapshot-time';
                createdAt.textContent = formatSnapshotCreatedAt(snapshot.createdAt);
                const name = document.createElement('span');
                name.className = 'cloud-backup-snapshot-name';
                name.textContent = snapshot.name;
                name.title = snapshot.name;
                const size = document.createElement('span');
                size.className = 'cloud-backup-snapshot-size';
                size.textContent = formatSnapshotSize(snapshot.size);
                content.append(createdAt, name, size);
                option.append(radio, content);
                option.addEventListener('click', () => {
                    selectedId = snapshot.snapshotId;
                    updateSelected();
                });
                list.appendChild(option);
            });
            body.append(description, list);
            void modal.showCustom({
                kind: 'info',
                title: t('cloudBackupChooseSnapshotTitle'),
                body,
                footer: (footer, close) => {
                    const cancel = document.createElement('button');
                    cancel.type = 'button';
                    cancel.className = 'mock-modal__button mock-modal__button--secondary';
                    cancel.textContent = t('btnCancel');
                    cancel.dataset.action = 'modal-cancel';
                    cancel.addEventListener('click', () => {
                        close();
                        resolve(null);
                    });
                    const confirm = document.createElement('button');
                    confirm.type = 'button';
                    confirm.className = 'mock-modal__button mock-modal__button--primary';
                    confirm.textContent = t('cloudBackupRestore');
                    confirm.dataset.action = 'modal-confirm';
                    confirm.addEventListener('click', () => {
                        const selected = snapshots.find((snapshot) => snapshot.snapshotId === selectedId) ?? snapshots[0] ?? null;
                        close();
                        resolve(selected);
                    });
                    footer.append(cancel, confirm);
                    window.setTimeout(() => list.querySelector<HTMLElement>('.cloud-backup-snapshot-option')?.focus(), 0);
                },
                onDismiss: () => resolve(null),
            });
        });
    }

    private async showGoogleDriveBackupSettings(): Promise<void> {
        const modal = this.modalHost;
        if (!modal) return;
        const body = document.createElement('div');
        body.className = 'cloud-backup-settings-modal';
        const summary = document.createElement('div');
        summary.className = 'settings-label settings-item-info';
        const privacy = document.createElement('p');
        privacy.className = 'cloud-backup-settings-modal__privacy aimd-material-card';
        privacy.textContent = t('cloudBackupPrivacyNote');
        summary.append(privacy);
        body.appendChild(summary);
        const statusRow = document.createElement('div');
        statusRow.className = 'settings-row settings-item cloud-backup-settings-modal__status-card aimd-material-card';
        const statusInfo = document.createElement('div');
        statusInfo.className = 'settings-label settings-item-info';
        const statusTitle = document.createElement('strong');
        statusTitle.textContent = t('cloudBackupStatusLabel');
        const status = document.createElement('p');
        status.textContent = t('cloudBackupStatusChecking');
        const account = document.createElement('p');
        account.className = 'cloud-backup-settings-modal__account';
        account.hidden = true;
        statusInfo.append(statusTitle, status, account);
        statusRow.appendChild(statusInfo);
        body.appendChild(statusRow);
        const actions = document.createElement('div');
        actions.className = 'cloud-backup-settings-modal__actions';
        body.appendChild(actions);

        const formatAccount = (data: any): string => {
            const accountData = data?.connectedAccount && typeof data.connectedAccount === 'object' ? data.connectedAccount : data;
            const displayName = typeof accountData?.accountDisplayName === 'string' ? accountData.accountDisplayName.trim() : '';
            const email = typeof accountData?.accountEmail === 'string' ? accountData.accountEmail.trim() : '';
            return displayName && email ? `${displayName} · ${email}` : displayName || email;
        };
        const setStatus = async () => {
            const result = await this.client.status('googleDrive');
            if (!result.ok) {
                status.textContent = result.message;
                account.hidden = true;
                return;
            }
            const accountText = formatAccount(result.data);
            if (result.data?.connected) {
                status.textContent = t('cloudBackupConnectedStatus');
            } else {
                status.textContent = t('cloudBackupDisconnected');
            }
            account.hidden = !accountText;
            account.textContent = accountText;
            account.title = accountText;
        };
        const list = document.createElement('button');
        list.type = 'button';
        list.className = 'secondary-btn';
        list.textContent = t('cloudBackupTestConnection');
        list.addEventListener('click', () => void (async () => {
            list.disabled = true;
            status.textContent = t('cloudBackupProgressConfirmingAccess');
            try {
                const result = await this.client.listSnapshots('googleDrive');
                status.textContent = result.ok
                    ? t('cloudBackupSnapshotCount', [String(result.data.snapshots?.length ?? 0)])
                    : result.message;
            } finally {
                list.disabled = false;
            }
        })());
        const manage = document.createElement('button');
        manage.type = 'button';
        manage.className = 'secondary-btn';
        manage.textContent = t('cloudBackupManageBackups');
        manage.addEventListener('click', () => void this.showCloudBackupManager(setStatus));
        actions.append(list, manage);
        await setStatus();
        await modal.showCustom({
            kind: 'info',
            title: t('cloudBackupGoogleDriveSettingsTitle'),
            body,
        });
    }

    private async showCloudBackupManager(refreshStatus: () => Promise<void>): Promise<void> {
        const modal = this.modalHost;
        if (!modal) return;
        const body = document.createElement('div');
        body.className = 'cloud-backup-settings-modal';
        const description = document.createElement('p');
        description.textContent = t('cloudBackupManageBackupsDesc');
        const listRoot = document.createElement('div');
        listRoot.className = 'cloud-backup-manager-list';
        listRoot.dataset.role = 'cloud-backup-manager-list';
        body.append(description, listRoot);
        const loadSnapshots = async () => {
            listRoot.dataset.state = 'loading';
            listRoot.textContent = t('cloudBackupProgressConfirmingAccess');
            const result = await this.client.listSnapshots('googleDrive');
            if (!result.ok) {
                listRoot.dataset.state = 'error';
                listRoot.textContent = result.message;
                return;
            }
            const snapshots = result.data.snapshots ?? [];
            if (snapshots.length === 0) {
                listRoot.dataset.state = 'empty';
                listRoot.textContent = t('cloudBackupManageEmpty');
                return;
            }
            listRoot.dataset.state = 'ready';
            listRoot.replaceChildren(...snapshots.map((snapshot: CloudBackupSnapshotSummary) => {
                const row = document.createElement('article');
                row.className = 'cloud-backup-manager-item aimd-material-card';
                const info = document.createElement('div');
                info.className = 'cloud-backup-manager-info';
                const createdAt = document.createElement('strong');
                createdAt.textContent = formatSnapshotCreatedAt(snapshot.createdAt);
                const fileName = document.createElement('span');
                fileName.className = 'cloud-backup-manager-name';
                fileName.textContent = snapshot.name;
                fileName.title = snapshot.name;
                const size = document.createElement('span');
                size.className = 'cloud-backup-manager-size';
                size.textContent = formatSnapshotSize(snapshot.size);
                info.append(createdAt, fileName, size);
                const trash = document.createElement('button');
                trash.type = 'button';
                trash.className = 'secondary-btn secondary-btn--danger cloud-backup-manager-trash aimd-material-button--danger';
                trash.textContent = t('cloudBackupMoveToTrash');
                trash.addEventListener('click', () => void (async () => {
                    const confirmed = await modal.confirm({
                        kind: 'warning',
                        title: t('cloudBackupMoveToTrashConfirmTitle'),
                        message: t('cloudBackupMoveToTrashConfirmDesc', [snapshot.name]),
                        confirmText: t('cloudBackupMoveToTrash'),
                        cancelText: t('btnCancel'),
                        danger: true,
                    });
                    if (!confirmed) return;
                    trash.disabled = true;
                    trash.textContent = t('cloudBackupProgressConfirmingAccess');
                    const deleted = await this.client.deleteSnapshot({ provider: 'googleDrive', snapshotId: snapshot.snapshotId });
                    trash.disabled = false;
                    trash.textContent = t('cloudBackupMoveToTrash');
                    if (!deleted.ok) {
                        await this.showError(deleted.message);
                        return;
                    }
                    await Promise.all([loadSnapshots(), refreshStatus()]);
                })());
                row.append(info, trash);
                return row;
            }));
        };
        await loadSnapshots();
        await modal.showCustom({
            kind: 'info',
            title: t('cloudBackupManageBackups'),
            body,
        });
    }
}
