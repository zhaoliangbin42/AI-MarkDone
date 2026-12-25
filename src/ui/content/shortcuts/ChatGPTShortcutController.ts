import { SHORTCUT_COMMANDS, getEffectiveBinding, normalizeShortcutSettings, shortcutChordFromEvent, shortcutChordsEqual, type ShortcutCommandId, type ShortcutSettings } from '../../../core/shortcuts';
import { getShortcutPlatform, isShortcutEventEligible } from './shortcutEventScope';

export class ChatGPTShortcutController {
    private settings = normalizeShortcutSettings(undefined);
    private active = false;
    private initialized = false;

    constructor(private readonly actions: {
        copy(event: KeyboardEvent): boolean;
        selection(command: ShortcutCommandId): boolean;
        navigate(delta: -1 | 1): boolean;
        search?(): boolean;
        prompts: {
            hasKeyboardFocus(event: KeyboardEvent): boolean;
            canOpenSuggestions(event?: KeyboardEvent): boolean;
            openSuggestions(): Promise<boolean>;
            openManager(): Promise<void>;
        } | null;
    }) {}

    setSettings(settings: ShortcutSettings): void { this.settings = normalizeShortcutSettings(settings); }
    setActive(active: boolean): void { this.active = active; }
    init(): void {
        if (this.initialized) return;
        this.initialized = true;
        // Only the Reader send box isolates keydown inside its shadow root.
        // Page commands must yield to handlers on the actual ChatGPT target first.
        window.addEventListener('keydown', this.onReaderKeyDown, true);
        window.addEventListener('keydown', this.onKeyDown);
    }
    dispose(): void {
        this.initialized = false;
        window.removeEventListener('keydown', this.onReaderKeyDown, true);
        window.removeEventListener('keydown', this.onKeyDown);
    }

    private readonly onReaderKeyDown = (event: KeyboardEvent): void => {
        if (event.target instanceof Element && event.target.id === 'aimd-reader-panel-host') this.onKeyDown(event);
    };

    private readonly onKeyDown = (event: KeyboardEvent): void => {
        if (!this.active || !this.settings.enabled || event.defaultPrevented) return;
        const platform = getShortcutPlatform();
        const candidate = shortcutChordFromEvent(event, platform);
        if (!candidate) return;
        for (const command of SHORTCUT_COMMANDS) {
            const binding = getEffectiveBinding(this.settings, command.id, platform);
            if (!binding || !shortcutChordsEqual(binding, candidate)) continue;
            if (command.id === 'navigation.search') {
                const composer = this.actions.prompts?.hasKeyboardFocus(event) ?? false;
                if (!isShortcutEventEligible(event, { allowEditable: composer }) || !this.actions.search?.()) continue;
                event.preventDefault(); event.stopPropagation(); return;
            }
            if (command.scope === 'composer') {
                const readerOwner = event.composedPath().find((node): node is HTMLElement => node instanceof HTMLElement && node.id === 'aimd-reader-panel-host');
                if (!this.actions.prompts?.canOpenSuggestions(event)
                    || !isShortcutEventEligible(event, { owner: readerOwner, allowEditable: true })) continue;
                event.preventDefault(); event.stopPropagation();
                // Managers and candidates retain their own loading/error UI.
                const operation = command.id === 'prompts.openLibrary'
                    ? this.actions.prompts.openManager()
                    : this.actions.prompts.openSuggestions();
                void operation.catch(() => undefined);
                return;
            }
            if (!isShortcutEventEligible(event)) continue;
            if (command.id === 'selection.copyMarkdown') {
                // Native Mod+C must reach the copy event, whose final clipboard
                // writer lives in the existing atomic-selection owner.
                if (this.actions.copy(event)) {
                    if (event.defaultPrevented) event.stopPropagation();
                    return;
                }
                continue;
            }
            const handled = command.scope === 'navigation'
                ? this.actions.navigate(command.id === 'navigation.previous' ? -1 : 1)
                : this.actions.selection(command.id);
            if (!handled) continue;
            event.preventDefault(); event.stopPropagation();
            return;
        }
    };
}
