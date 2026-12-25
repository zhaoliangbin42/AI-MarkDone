import { describe, expect, it, vi } from 'vitest';
import { SettingsTabView } from '@/ui/content/bookmarks/ui/tabs/SettingsTabView';
import { DEFAULT_SETTINGS } from '@/core/settings/types';
import { normalizeAppearanceSettings } from '@/core/settings/migrations';
import { resolveAppearanceTheme } from '@/style/appearance';

function fixture(settings = structuredClone(DEFAULT_SETTINGS)) {
    const actions = { setChatGptDirectorySettings: vi.fn(async () => true), setChatGptBehaviorSettings: vi.fn(async () => true), setFormulaSettings: vi.fn(async () => true), setReaderSettings: vi.fn(async () => true), setContentSettings: vi.fn(async () => true), setAppearanceSettings: vi.fn(async () => true), setBookmarksSettings: vi.fn(async () => true) };
    const modal = { confirm: vi.fn(), showCustom: vi.fn(async (_options: any) => undefined) };
    const view = new SettingsTabView({ modal: modal as any, actions });
    view.setState({ settings, storageUsage: null });
    const root = view.getElement();
    const search = root.querySelector<HTMLInputElement>('[data-role="settings-search"]')!;
    return { view, root, actions, modal, search, find: (value: string) => { search.value = value; search.dispatchEvent(new Event('input')); } };
}

describe('Settings catalog', () => {
    it('links from marks to the actual selection controls and shortcut editor', () => {
        const f = fixture();
        document.body.append(f.root);
        try {
            const marks = f.view.getNavigationElement().querySelector<HTMLButtonElement>('[data-category="marks"]')!;
            marks.click();
            f.root.querySelector<HTMLButtonElement>('[data-destination="buttons"]')!.click();
            const buttons = f.root.querySelector<HTMLElement>('[data-role="settings-buttons"]')!;
            expect(buttons.closest('[hidden]')).toBeNull();
            expect(buttons.shadowRoot!.activeElement?.getAttribute('data-group')).toBe('Selection');
            marks.click();
            f.root.querySelector<HTMLButtonElement>('[data-destination="keyboard"]')!.click();
            const keys = f.root.querySelector<HTMLElement>('#aimd-settings-keyboard-panel')!;
            expect(keys.closest('[hidden]')).toBeNull();
            expect(keys.shadowRoot!.activeElement?.getAttribute('data-id')).toBe('selection.annotate');
        } finally { f.view.destroy(); f.root.remove(); }
    });

    it('names all sliders and announces their current display units', () => {
        const f = fixture();
        for (const input of f.root.querySelectorAll<HTMLInputElement>('input[type=range]')) {
            const label = input.getAttribute('aria-labelledby');
            expect(label).toBeTruthy();
            expect(f.root.querySelector('#' + label)?.textContent).toBeTruthy();
            expect(input.getAttribute('aria-valuetext')).toBe(input.nextElementSibling?.textContent);
        }
        f.view.destroy();
    });

    it('keeps page outline controls together and restores the selection when persistence fails', async () => {
        const f = fixture();
        f.view.getNavigationElement().querySelector<HTMLButtonElement>('[data-category="reading"]')!.click();
        document.body.append(f.root);
        const group = f.root.querySelector('[data-role="settings-directory-outline-enabled"]')!.closest('.settings-subgroup')!;
        const edge = group.querySelector<HTMLInputElement>('[name="outlinePosition"][value="page"]')!;
        const near = group.querySelector<HTMLInputElement>('[name="outlinePosition"][value="reply"]')!;
        expect(edge.checked).toBe(true);
        expect(group.querySelector('[data-role="settings-directory-outlineScale"]')).toBeTruthy();
        expect(group.querySelector('[data-role="settings-directory-railScale"]')).toBeNull();
        f.actions.setChatGptDirectorySettings.mockResolvedValueOnce(false);
        near.click();
        await vi.waitFor(() => expect(edge.checked).toBe(true));
        expect(f.actions.setChatGptDirectorySettings).toHaveBeenCalledWith({outlinePosition: 'reply'});
        f.find('大纲');
        expect(near.closest('[hidden]')).toBeNull();
        group.querySelector<HTMLInputElement>('[name="outlineTrigger"][value="click"]')!.click();
        expect(f.actions.setChatGptDirectorySettings).toHaveBeenCalledWith({outlineTrigger: 'click'});
        const compact = group.querySelector<HTMLInputElement>('[data-role="settings-directory-outline-collapsed"]')!;
        expect(compact.checked).toBe(false);
        expect(group.querySelector<HTMLInputElement>('[name="outlineLevels"]:checked')?.value).toBe('all');
        compact.click();
        expect(f.actions.setChatGptDirectorySettings).toHaveBeenCalledWith({outlineCollapsed: true});
        group.querySelector<HTMLInputElement>('[name="outlineLevels"][value="two"]')!.click();
        expect(f.actions.setChatGptDirectorySettings).toHaveBeenCalledWith({outlineLevels: 'two'});
        f.root.remove();
        f.view.destroy();
    });

    it('returns to the button category for a button-only search after opening shortcuts', () => {
        const f = fixture();
        f.view.getNavigationElement().querySelector<HTMLButtonElement>('[data-category="controls"]')!.click();
        f.root.querySelector<HTMLButtonElement>('[data-controls-tab="keyboard"]')!.click();
        f.find('wordCountLabel');
        expect(f.root.querySelector('[data-role="settings-buttons"]')!.closest('[hidden]')).toBeNull();
        f.view.destroy();
    });

    it('does not construct detached copies of the settings owned by Buttons and Keyboard shortcuts', () => {
        const created = vi.spyOn(document, 'createElement');
        const f = fixture();
        try {
            const duplicateRoles = new Set([
                'settings-show-message-toolbar', 'settings-show-save-messages', 'settings-show-word-count',
                'settings-chatgpt-show-page-bookmark-control', 'settings-chatgpt-show-detached-reader-control',
                'settings-chatgpt-show-prompt-control', 'settings-chatgpt-show-message-stepper',
                'settings-chatgpt-show-page-selection-toolbar', 'settings-chatgpt-atomic-markdown-copy-shortcut',
                'settings-chatgpt-arrow-key-message-navigation',
            ]);
            const roles = created.mock.results.flatMap(result => result.type === 'return' && result.value.dataset.role ? [result.value.dataset.role] : []);
            expect(roles).toContain('settings-chatgpt-directory-enabled');
            expect(roles.filter(role => duplicateRoles.has(role))).toEqual([]);
        } finally {
            created.mockRestore();
            f.view.destroy();
        }
    });

    it('keeps the shared selection actions editable for Reader even with page controls off', async () => {
        const settings = structuredClone(DEFAULT_SETTINGS);
        settings.chatgptBehavior.showPageSelectionToolbar = false;
        const f = fixture(settings);
        f.view.getNavigationElement().querySelector<HTMLButtonElement>('[data-category="controls"]')!.click();
        const shadow = f.root.querySelector('[data-role="settings-buttons"]')!.shadowRoot!;
        shadow.querySelector<HTMLButtonElement>('[data-group="Selection"]')!.click();
        expect(shadow.querySelector('.hint')?.textContent).toBe('settingsButtonsSelectionHint');
        expect(shadow.querySelector('.reader-comment-action')).toBeNull();
        const highlight = shadow.querySelector<HTMLButtonElement>('[data-path="reader.selectionToolbar.highlight"] [role="switch"]')!;
        expect(highlight.disabled).toBe(false);
        highlight.click();
        await vi.waitFor(() => expect(f.actions.setReaderSettings).toHaveBeenCalledWith({ selectionToolbar: { highlight: false } }));
        expect(f.actions.setChatGptBehaviorSettings).not.toHaveBeenCalled();
        f.view.destroy();
    });

    it('places the live controls in task groups and preserves the same input after searching', () => {
        const f = fixture();
        const groupFor = (role: string) => f.root.querySelector(`[data-role="${role}"]`)?.closest('[data-settings-group]')?.getAttribute('data-settings-group');
        expect(groupFor('settings-content-cleanup')).toBe('settingsGroupContentRules');
        expect(groupFor('settings-chatgpt-restore-position-after-send')).toBe('settingsGroupPosition');
        expect(groupFor('settings-input-formulaSuggestions')).toBe('settingsGroupFormulaAssistant');
        expect(groupFor('settings-export-png-width')).toBe('settingsGroupMessageImages');
        expect(groupFor('settings-reader-prompts')).toBe('settingsGroupPrompts');
        const row = f.root.querySelector('[data-role="settings-chatgpt-directory-prompt-label-mode"]')!.closest('.settings-item')!;
        expect(row.querySelector('p')).toBeNull();
        f.find('chatgptDirectoryPromptLabelModeLabel');
        expect(row.closest('[hidden]')).toBeNull();
        f.view.destroy();
    });
    it('keeps the saved theme and long title choice on failed writes and finds the row by its options', async () => {
        const f = fixture();
        document.body.append(f.root);
        try {
            const theme = f.root.querySelector('[data-role="settings-theme-mode"]')!;
            const radios = Array.from(theme.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
            expect(radios.map(item => item.value)).toEqual(['auto', 'light', 'dark']);
            f.actions.setAppearanceSettings.mockResolvedValueOnce(false);
            radios[2].click();
            expect(f.actions.setAppearanceSettings).toHaveBeenCalledWith({ themeMode: 'dark' });
            await vi.waitFor(() => expect(radios[0].checked).toBe(true));
            f.find('chatgptDirectoryTitleBothEnds');
            const titles = f.root.querySelector('[data-role="settings-chatgpt-directory-prompt-label-mode"]')!;
            expect(titles.closest('[hidden]')).toBeNull();
            f.actions.setChatGptDirectorySettings.mockRejectedValueOnce(new Error('offline'));
            titles.querySelector<HTMLInputElement>('[value=headTail]')!.click();
            await vi.waitFor(() => expect(titles.querySelector<HTMLInputElement>('[value=head]')!.checked).toBe(true));
        } finally { f.view.destroy(); f.root.remove(); }
    });

    it('omits automatic directory loading from reading settings', () => {
        const f = fixture();
        document.body.append(f.root);
        f.view.getNavigationElement().querySelector<HTMLButtonElement>('[data-category="reading"]')!.click();
        expect(f.root.querySelector('[data-role="settings-directory-auto-load"]')).toBeNull();
        f.view.destroy();
        f.root.remove();
    });

    it('configures page pins in the Buttons tab, waits for acknowledgement and preserves preferences after a failed write', async () => {
        const f = fixture(); const shadow = f.root.querySelector('[data-role="settings-buttons"]')!.shadowRoot!;
        f.view.getNavigationElement().querySelector<HTMLButtonElement>('[data-category="controls"]')!.click();
        f.actions.setChatGptBehaviorSettings.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        shadow.querySelector<HTMLButtonElement>('[data-pin="open-input-enhancement"]')!.click();
        await vi.waitFor(() => expect(shadow.querySelector('[role="status"]')?.textContent).toBeTruthy());
        expect(shadow.querySelector('[data-pin="open-input-enhancement"]')!.getAttribute('aria-pressed')).toBe('false');
        shadow.querySelector<HTMLButtonElement>('[data-pin="open-input-enhancement"]')!.click();
        await vi.waitFor(() => expect(shadow.querySelector('[data-pin="open-input-enhancement"]')!.getAttribute('aria-pressed')).toBe('true'));
        expect(f.actions.setChatGptBehaviorSettings).toHaveBeenLastCalledWith({pinnedPageControls:['open-input-enhancement']}); f.view.destroy();
    });
    it('keeps output parameters outside Buttons and writes shared selection controls independently', async () => {
        const f = fixture(); const shadow = f.root.querySelector('[data-role="settings-buttons"]')!.shadowRoot!;
        shadow.querySelector<HTMLButtonElement>('[data-group="Selection"]')!.click();
        expect(f.root.querySelector('[data-role="settings-formula-asset-font-size"]')!.closest('[data-category="export"]')).toBeTruthy();
        for (const field of ['copy','annotation','highlight']) { shadow.querySelector<HTMLButtonElement>(`[data-path="reader.selectionToolbar.${field}"] [role="switch"]`)!.click(); await vi.waitFor(()=>expect(shadow.querySelector(`[data-path="reader.selectionToolbar.${field}"] [role="switch"]`)!.getAttribute('aria-checked')).toBe('false')); }
        expect(f.actions.setReaderSettings).toHaveBeenLastCalledWith({selectionToolbar:{highlight:false}}); f.view.destroy();
    });
    it('exposes eight categories and preserves the Buttons host across navigation and search', () => {
        const f = fixture();const nav=f.view.getNavigationElement();expect(nav.querySelectorAll('button')).toHaveLength(8);
        const host=f.root.querySelector('[data-role="settings-buttons"]')!;nav.querySelector<HTMLButtonElement>('[data-category="controls"]')!.click();expect(host.closest('[hidden]')).toBeNull();
        f.find('wordCountLabel');expect(host.closest('[hidden]')).toBeNull();expect(f.root.querySelector('[data-role="settings-buttons"]')).toBe(host);
        f.find('does not exist');expect(f.root.querySelector<HTMLElement>('.library-empty')!.hidden).toBe(false);f.view.destroy();
    });
    it('reads the effective enhancement switch without rewriting disabled legacy preferences', () => {
        const settings = structuredClone(DEFAULT_SETTINGS);
        settings.chatgptBehavior.inputEnhancement.enabled = false;
        settings.chatgptBehavior.inputEnhancement.boldShortcut = false;
        const f = fixture(settings); f.find('inputEnhancement');
        const toggle = f.root.querySelector<HTMLInputElement>('[data-role="settings-chatgpt-input-enhancement"]')!;
        expect(toggle.checked).toBe(false); expect(f.actions.setChatGptBehaviorSettings).not.toHaveBeenCalled();
        toggle.checked = true; toggle.dispatchEvent(new Event('change'));
        expect(f.actions.setChatGptBehaviorSettings).toHaveBeenCalledWith({ inputEnhancement: { available: true, enabled: true } });
        f.view.destroy();
    });
    it('preserves list siblings and the master state when editing a child', () => {
        const f = fixture(); f.find('OrderedList');
        const toggle = f.root.querySelector<HTMLInputElement>('[data-role="settings-input-lists-ordered"]')!;
        toggle.checked = false; toggle.dispatchEvent(new Event('change'));
        expect(f.actions.setChatGptBehaviorSettings).toHaveBeenCalledWith({ inputEnhancement: { lists: { ordered: false } } });
        f.view.destroy();
    });
    it('makes formula buttons searchable and writes the selected field', async () => {
        const f=fixture();f.find('settingsFormulaButtonCopySvg');const host=f.root.querySelector('[data-role="settings-buttons"]')!;expect(host.closest('[hidden]')).toBeNull();
        const shadow=host.shadowRoot!;shadow.querySelector<HTMLButtonElement>('[data-path="formula.assetActions.copySvg"] [role="switch"]')!.click();expect(f.actions.setFormulaSettings).toHaveBeenCalledWith({assetActions:{copySvg:true}});f.view.destroy();
    });
    it('finds formula PNG controls when searching by group and format', () => {
        const f=fixture();f.find('formula png');const shadow=f.root.querySelector('[data-role="settings-buttons"]')!.shadowRoot!;
        expect((shadow.querySelector('[data-path="formula.assetActions.copyPng"]') as HTMLElement).hidden).toBe(false);
        expect((shadow.querySelector('[data-path="formula.assetActions.copySvg"]') as HTMLElement).hidden).toBe(true);f.view.destroy();
    });
    it('keeps shared content rules in Settings and moves Reader-only controls into Reader', () => {
        const f = fixture();
        for (const role of ['settings-reader-bodyFontSizePx', 'settings-reader-contentMaxWidthPx', 'settings-comment-sort', 'settings-reset-reader-notice']) expect(f.root.querySelector(`[data-role="${role}"]`)).toBeNull();
        expect(f.root.querySelector('[data-role="settings-bookmark-sort"]')).toBeTruthy();
        const button = f.root.querySelector<HTMLButtonElement>('[data-role="settings-content-cleanup"]')!;
        expect(button.closest('[data-category="reading"]')).toBeTruthy();
        button.click();
        expect(f.modal.showCustom).toHaveBeenCalledWith(expect.objectContaining({ title: 'settingsContentCleanupTitle' }));
        f.view.destroy();
    });
    it('normalizes an absent theme preference to following the page', () => {
        expect(normalizeAppearanceSettings({ fontSizePx: 18 }).themeMode).toBe('auto');
        expect(resolveAppearanceTheme('dark', undefined)).toBe('dark');
        expect(resolveAppearanceTheme('dark', 'light')).toBe('light');
        expect(resolveAppearanceTheme('light', 'dark')).toBe('dark');
        expect(resolveAppearanceTheme('dark', 'auto')).toBe('dark');
        expect(normalizeAppearanceSettings({ themeMode: 'unsupported' }).themeMode).toBe('auto');
    });
});

it('finds Pin preferences through the Settings search and exposes their row controls',()=>{
    const f=fixture();f.find('settingsPin');const host=f.root.querySelector('[data-role="settings-buttons"]')!;expect(host.closest('[hidden]')).toBeNull();expect((host.shadowRoot!.querySelector('[data-path="chatgptBehavior.showPromptControl"]') as HTMLElement).hidden).toBe(false);f.view.destroy();
});
