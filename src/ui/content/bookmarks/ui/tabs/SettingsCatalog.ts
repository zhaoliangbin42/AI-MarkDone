import { createWorkspaceNavigationButton } from '../components/WorkspaceNavigationButton';
import { t } from '../../../components/i18n';
import { createIcon } from '../../../components/Icon';
import { sunIcon, bookOpenIcon, textCursorIcon, highlighterIcon, downloadIcon, keyboardIcon, databaseIcon, settingsIcon, searchIcon } from '../../../../../assets/workspaceIcons';

export const SETTINGS_CATEGORIES = [
    ['appearance', 'settingsCategoryAppearance', sunIcon, ['Theme', 'Interface', 'Page']],
    ['reading', 'settingsCategoryReading', bookOpenIcon, ['Directory', 'DirectoryPreview', 'Outline', 'Position', 'ContentRules']],
    ['input', 'settingsCategoryInput', textCursorIcon, ['Editing', 'Lists', 'FormulaAssistant', 'Prompts']],
    ['marks', 'settingsCategoryMarks', highlighterIcon, ['Marks', 'MarkTools']],
    ['export', 'settingsCategoryExport', downloadIcon, ['Markdown', 'FormulaImages', 'MessageImages']],
    ['controls', 'settingsCategoryControls', keyboardIcon, ['Controls']],
    ['data', 'settingsCategoryData', databaseIcon, ['LibraryData', 'Configuration', 'CloudBackup', 'LocalBackup']],
    ['advanced', 'settingsCategoryAdvanced', settingsIcon, ['Platform', 'Advanced']],
] as const;
export type SettingsCategoryId = typeof SETTINGS_CATEGORIES[number][0];
type GroupId = typeof SETTINGS_CATEGORIES[number][3][number];

// Navigation terminology has changed over time. Keep familiar searches working in both locales.
const searchAliases: Partial<Record<GroupId, string>> = {
    Directory: '目录条 右侧目录 右侧消息目录 消息导航 查找与跳转消息 directory rail right navigation',
    Outline: '大纲条 左侧大纲 左侧回复大纲 标题大纲 误触 reply outline left headings',
    DirectoryPreview: '目录预览 右侧目录 directory preview',
    Lists: '列表 自动续写 lists',
    Configuration: '设置文件 配置 导入 导出 恢复 import export restore settings',
};
export type SettingsRows = Record<GroupId, HTMLElement[]>;

type CatalogGroup = {
    root: HTMLElement;
    rows: HTMLElement[];
    label: string;
};

/** Reparents existing controls so category changes and search preserve field state. */
export class SettingsCatalog {
    readonly navigation = document.createElement('div');
    readonly header = document.createElement('header');
    readonly content = document.createElement('div');
    readonly search = document.createElement('input');
    private readonly title = document.createElement('h2');
    private readonly empty = document.createElement('p');
    private readonly sections = new Map<SettingsCategoryId, { root: HTMLElement; heading: HTMLElement; groups: CatalogGroup[]; label: string }>();
    private active: SettingsCategoryId = 'appearance';

    constructor(rowsByGroup: SettingsRows, private readonly onChange: () => void) {
        this.navigation.className = 'settings-category-navigation';
        this.navigation.addEventListener('aimd:settings-active', () => this.filter());
        this.header.className = 'settings-catalog-header';
        this.content.className = 'settings-catalog';
        this.search.type = 'search'; this.search.placeholder = t('settingsSearch'); this.search.setAttribute('aria-label', t('settingsSearch'));
        this.search.dataset.role = 'settings-search';
        this.search.className = 'aimd-field-control';
        const field = document.createElement('label'); field.className = 'search-field aimd-field-shell'; field.append(createIcon(searchIcon), this.search);
        this.header.append(field, this.title);
        for (const [id, key, icon, groupIds] of SETTINGS_CATEGORIES) {
            const label = t(key);
            const button = createWorkspaceNavigationButton(label, icon, () => this.showCategory(id));
            button.dataset.category = id;
            this.navigation.append(button);
            const section = document.createElement('section'); section.className = 'settings-catalog-section'; section.dataset.category = id;
            const heading = document.createElement('h3'); heading.textContent = label;
            section.append(heading);
            const groups: CatalogGroup[] = [];
            for (const groupId of groupIds) {
                const rows = rowsByGroup[groupId];
                if (!rows.length) continue;
                // The controls tablist already labels its content.
                const key = groupId === 'Controls' ? '' : `settingsGroup${groupId}`;
                const groupLabel = key ? t(key) : '';
                const subgroup = document.createElement('section');
                subgroup.className = 'settings-subgroup';
                subgroup.dataset.group = groupId;
                if (groupLabel) {
                    const title = document.createElement('h4');
                    title.id = 'aimd-settings-group-' + groupId;
                    subgroup.setAttribute('aria-labelledby', title.id);
                    title.textContent = groupLabel;
                    subgroup.append(title);
                }
                for (const row of rows) row.dataset.settingsGroup = key;
                const card = document.createElement('div');
                card.className = 'settings-card';
                card.append(...rows);
                subgroup.append(card);
                section.append(subgroup);
                groups.push({ root: subgroup, rows, label: `${groupLabel} ${searchAliases[groupId] ?? ''}` });
            }
            this.content.append(section);
            this.sections.set(id, { root: section, heading, groups, label });
        }
        this.empty.className = 'library-empty'; this.empty.textContent = t('settingsNoMatches'); this.content.append(this.empty);
        this.search.addEventListener('input', () => { onChange(); this.filter(); });
        this.filter();
    }

    showCategory(id: SettingsCategoryId): void {
        this.active = id;
        this.search.value = '';
        this.onChange();
        this.filter();
        this.navigation.dispatchEvent(new Event('aimd:settings-request', { bubbles: true }));
    }

    private filter(): void {
        const query = this.search.value.trim().toLocaleLowerCase();
        const terms = query.split(/\s+/u).filter(Boolean);
        let found = false;
        for (const [id, section] of this.sections) {
            let visible = false;
            for (const group of section.groups) {
                let matches = false;
                for (const row of group.rows) {
                    if (terms.length) {
                        // Nested settings views provide their text explicitly. Never index their CSS.
                        const content = row.dataset.searchText ?? row.textContent ?? '';
                        const text = `${section.label} ${group.label} ${content} ${row.querySelector('[data-role]')?.getAttribute('data-role') ?? ''}`.toLocaleLowerCase();
                        row.hidden = !terms.every(term => text.includes(term));
                    } else {
                        row.hidden = id !== this.active;
                    }
                    matches ||= !row.hidden;
                }
                group.root.hidden = !matches;
                visible ||= matches;
            }
            section.root.hidden = !visible;
            section.heading.hidden = !query;
            found ||= visible;
        }
        this.title.textContent = query ? t('settingsSearchResults') : this.sections.get(this.active)!.label;
        this.empty.hidden = found;
        this.navigation.querySelectorAll<HTMLButtonElement>('button').forEach(button => {
            const selected = !query && button.dataset.category === this.active;
            button.dataset.active = String(selected); button.setAttribute('aria-pressed', String(selected));
        });
    }
}
