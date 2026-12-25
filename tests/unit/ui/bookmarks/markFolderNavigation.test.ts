import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyMarkCatalog, type MarkCatalog } from '@/contracts/markLibrary';
import { markLibraryClient } from '@/drivers/shared/clients/markLibraryClient';
import { LibraryMarksView } from '@/ui/content/bookmarks/ui/LibraryMarksView';
import { ModalHost } from '@/ui/content/components/ModalHost';

vi.mock('@/drivers/shared/clients/markLibraryClient', () => ({
    markLibraryClient: { get: vi.fn(), mutate: vi.fn(), subscribe: vi.fn(() => () => undefined) },
}));
vi.mock('@/drivers/shared/clients/highlightsClient', () => ({
    highlightsClient: { list: vi.fn(async () => []), subscribe: vi.fn(() => () => undefined) },
}));
vi.mock('@/ui/content/components/i18n', () => ({ t: (key: string) => key }));

const doc = (conversationId: string) => ({ platform: 'chatgpt' as const, conversationId });
let catalog: MarkCatalog;
let view: LibraryMarksView;
let shadow: ShadowRoot;
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

function press(selector: string) {
    const button = shadow.querySelector<HTMLButtonElement>(selector)!;
    expect(button, selector).toBeTruthy();
    button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
    button.focus();
    button.click();
}

async function refresh() {
    vi.mocked(markLibraryClient.subscribe).mock.calls.at(-1)![0]();
    await settle();
}

describe('Library organization dialogs bind to the reviewed catalog', () => {
    beforeEach(async () => {
        vi.clearAllMocks();
        catalog = {
            ...emptyMarkCatalog(), revision: 5,
            folders: ['source', 'target'].map(id => ({ id, name: id, parentId: null, createdAt: 1, updatedAt: 1 })),
            conversations: ['one', 'two'].map(id => ({ document: doc(id), folderId: null, customTitle: id, updatedAt: 1 })),
        };
        vi.mocked(markLibraryClient.get).mockImplementation(async () => structuredClone(catalog));
        vi.mocked(markLibraryClient.mutate).mockRejectedValue(new Error('Stale dialog sent a write'));
        shadow = document.body.appendChild(document.createElement('div')).attachShadow({ mode: 'open' });
        view = new LibraryMarksView({ modal: new ModalHost(shadow), openTemplates: vi.fn() });
        shadow.append(view.folders.root, view.root);
        view.activate('highlights');
        await settle();
    });
    afterEach(() => {
        view.destroy();
        document.body.replaceChildren();
    });

    it.each(['createFolder', 'renameFolder', 'deleteFolder', 'moveFolder', 'libraryRenameConversation'])(
        'rejects %s after another window moves a folder', async action => {
            if (action !== 'libraryRenameConversation') press('[data-folder-id="source"]');
            press(`button[aria-label="${action}"]`);
            const input = shadow.querySelector<HTMLInputElement>('.mock-modal__input');
            if (input) {
                input.value = '用户输入';
                input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }));
                expect(markLibraryClient.mutate).not.toHaveBeenCalled();
            }
            const confirm = action === 'moveFolder' ? '.mock-modal__footer button:last-child' : '[data-action="modal-confirm"]';
            if (action === 'moveFolder') press('.library-folder-picker__option[data-folder-id="target"]');
            catalog.revision++;
            catalog.folders[0]!.parentId = 'target';
            await refresh();
            press(confirm);
            await settle();
            expect(markLibraryClient.mutate).not.toHaveBeenCalled();
            expect(shadow.querySelector('.mock-modal-host')?.textContent).toContain('libraryCatalogChanged');
            if (input) {
                expect(input.isConnected).toBe(true);
                expect(input.value).toBe('用户输入');
            }
        },
    );

    it('does not rebase a rejected multi-conversation move when the same dialog is submitted again', async () => {
        press('[aria-label="libraryManage"]');
        press('[data-action="selection-scope-toggle"]');
        press('[data-action="select-all-results"]');
        press('[data-action="move-selected-conversations"]');
        press('.library-folder-picker__option[data-folder-id="target"]');
        catalog.revision++;
        catalog.conversations[0]!.folderId = 'source';
        press('.mock-modal__footer button:last-child');
        await settle();
        expect(markLibraryClient.mutate).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'move', folderId: 'target', documents: expect.any(Array) }), 5,
        );
        press('.mock-modal__footer button:last-child');
        await settle();
        expect(markLibraryClient.mutate).toHaveBeenCalledOnce();
        expect(shadow.querySelector('.mock-modal__error')?.textContent).toBe('libraryCatalogChanged');
    });

    it('keeps the editor usable after a transient error if the revision has not changed', async () => {
        press('[data-folder-id="source"]');
        press('[aria-label="renameFolder"]');
        const input = shadow.querySelector<HTMLInputElement>('.mock-modal__input')!;
        input.value = 'Research';
        press('[data-action="modal-confirm"]');
        await settle();
        expect(shadow.querySelector('.mock-modal__error')?.textContent).toBe('libraryFolderSaveFailed');
        vi.mocked(markLibraryClient.mutate).mockImplementationOnce(async () => {
            catalog.revision++;
            catalog.folders[0]!.name = 'Research';
            return structuredClone(catalog);
        });
        press('[data-action="modal-confirm"]');
        await settle();
        expect(markLibraryClient.mutate).toHaveBeenCalledTimes(2);
        expect(view.folders.catalog.folders[0]!.name).toBe('Research');
    });

    it('refuses writes while a catalog refresh failed', async () => {
        press('[data-folder-id="source"]');
        press('[aria-label="renameFolder"]');
        vi.mocked(markLibraryClient.get).mockRejectedValueOnce(new Error('Unreadable catalog'));
        await refresh();
        press('[data-action="modal-confirm"]');
        await settle();
        expect(markLibraryClient.mutate).not.toHaveBeenCalled();
        expect(view.folders.available).toBe(false);
    });
});
