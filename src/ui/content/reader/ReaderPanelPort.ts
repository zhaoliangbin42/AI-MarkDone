import type { Theme } from '../../../core/types/theme';
import type { AppSettings } from '../../../core/settings/types';
import type { ShortcutSettings } from '../../../core/shortcuts';
import type { ReaderItem } from '../../../services/reader/types';
import type { AppearanceSnapshot } from '../../../style/appearance';
import type { ReaderCommentRecord } from '../../../services/reader/commentSession';
import type {
    ReaderCommentExportContext,
    ReaderPanelPromptManagerController,
    ReaderPanelReplaceItemsOptions,
    ReaderPanelSettingsController,
    ReaderPanelShowOptions,
} from './ReaderPanelContracts';

export interface ReaderPanelPort {
    setShortcutSettings?(settings: ShortcutSettings): void;
    getLibraryAnnotations?(): ReaderCommentRecord[];
    updateLibraryAnnotation?(record: ReaderCommentRecord): void;
    removeLibraryAnnotation?(record: ReaderCommentRecord): void;
    setAppearance(snapshot: AppearanceSnapshot): void;
    setReaderSettings(settings: AppSettings['reader']): void;
    setContentCleanupSettings(settings: AppSettings['content']): void;
    setReaderSettingsController(controller: ReaderPanelSettingsController | null): void;
    setPromptManagerController(controller: ReaderPanelPromptManagerController | null): void;
    show(items: ReaderItem[], startIndex: number, theme: Theme, options?: ReaderPanelShowOptions): Promise<void>;
    hide(): void;
    isShowingConversationReader(): boolean;
    getItemsSnapshot(): ReaderItem[];
    focusAnnotation(annotationId: string, assistantMessageId?: string | null): Promise<boolean>;
    appendItem(item: ReaderItem): Promise<void>;
    /** Append a canonical suffix synchronously while keeping the current page mounted. */
    appendItems(items: readonly ReaderItem[]): void;
    replaceItems(items: ReaderItem[], options?: ReaderPanelReplaceItemsOptions): Promise<void>;
    getCommentExportContext(): ReaderCommentExportContext | null;
}
