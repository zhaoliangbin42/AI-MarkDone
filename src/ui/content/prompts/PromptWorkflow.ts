import { filterPromptRecords, type PromptRecord } from '../../../core/prompts/promptLibrary';
import { findPromptTriggerToken, type PromptTriggerToken } from '../../../core/prompts/slashTrigger';
import { findMarkdownMathAt } from '../../../core/sending/markdownMath';
import type { PromptLibraryClient } from '../../../drivers/content/prompts/promptLibraryClient';

export type PromptWorkflowMode = 'autocomplete' | 'manager' | 'edit' | null;
export type PromptDataState = 'idle' | 'ready' | 'error';

export type PromptWorkflowState = Readonly<{
    mode: PromptWorkflowMode;
    prompts: readonly PromptRecord[] | null;
    suggestions: readonly PromptRecord[];
    activeToken: PromptTriggerToken | null;
    selectedIndex: number;
    managerQuery: string;
    editPrompt: PromptRecord | null;
    statusMessage: string;
    dataState: PromptDataState;
    manualAutocomplete: boolean;
}>;

export type PromptAutocompleteRefreshResult = 'open' | 'close' | 'idle';

export type PromptEditorDraft = {
    title: string;
    triggerText: string;
    content: string;
};

function matchesManagerQuery(prompt: PromptRecord, query: string): boolean {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return true;
    return [prompt.triggerText, prompt.title, prompt.content]
        .some((value) => value.toLowerCase().includes(normalized));
}

function tokenKey(token: PromptTriggerToken): string {
    return `${token.start}:${token.end}:${token.token}`;
}

function createPromptId(now: number): string {
    return `prompt_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Owns Prompt Library state transitions and persistence semantics. UI callers
 * consume one coherent snapshot instead of coordinating cache, filter, CRUD,
 * dismissal, and selection state independently.
 */
export class PromptWorkflow {
    private mode: PromptWorkflowMode = null;
    private promptsCache: PromptRecord[] | null = null;
    private suggestions: PromptRecord[] = [];
    private activeToken: PromptTriggerToken | null = null;
    private dismissedTokenKey: string | null = null;
    private selectedIndex = 0;
    private managerQuery = '';
    private editPrompt: PromptRecord | null = null;
    private statusMessage = '';
    private dataState: PromptDataState = 'idle';
    private requestId = 0;
    private promptReadRevision = 0;
    private pendingPromptRead: Promise<PromptRecord[]> | null = null;
    private manualContext: { start: number; prefix: string; suffix: string } | null = null;

    constructor(private readonly client: PromptLibraryClient) {}

    get state(): PromptWorkflowState {
        return {
            mode: this.mode,
            prompts: this.promptsCache,
            suggestions: this.suggestions,
            activeToken: this.activeToken,
            selectedIndex: this.selectedIndex,
            managerQuery: this.managerQuery,
            editPrompt: this.editPrompt,
            statusMessage: this.statusMessage,
            dataState: this.dataState,
            manualAutocomplete: this.mode === 'autocomplete' && this.manualContext !== null,
        };
    }

    get managerPrompts(): readonly PromptRecord[] {
        return (this.promptsCache ?? []).filter((prompt) => matchesManagerQuery(prompt, this.managerQuery));
    }

    async refreshAutocomplete(input: {
        text: string;
        caret: number;
        formulaAuthoringEnabled: boolean;
        automaticEnabled?: boolean;
    }): Promise<PromptAutocompleteRefreshResult> {
        if (this.mode === 'manager' || this.mode === 'edit') return 'idle';
        // Every refresh invalidates an earlier read, including refreshes that
        // leave the trigger. Otherwise a delayed library read can reopen it.
        const currentRequest = ++this.requestId;
        if (input.formulaAuthoringEnabled && findMarkdownMathAt(input.text, input.caret, { includeOpen: true })) {
            this.dismissedTokenKey = null;
            return this.closeAutocompleteIfOpen();
        }

        let manual = this.manualContext;
        const manualQuery = manual && input.caret >= manual.start
            && input.text.slice(0, manual.start) === manual.prefix
            && input.text.slice(input.caret) === manual.suffix
            ? input.text.slice(manual.start, input.caret) : null;
        if (manual && manualQuery === null) {
            this.manualContext = null;
            manual = null;
        }
        const token = manual && manualQuery !== null
            ? { start: manual.start, end: input.caret, token: manualQuery, query: manualQuery.toLowerCase() }
            : input.automaticEnabled !== false ? findPromptTriggerToken(input.text, input.caret) : null;
        if (!token) {
            this.dismissedTokenKey = null;
            return this.closeAutocompleteIfOpen();
        }

        const currentTokenKey = tokenKey(token);
        if (this.dismissedTokenKey === currentTokenKey) {
            return this.closeAutocompleteIfOpen();
        }
        if (this.dismissedTokenKey && this.dismissedTokenKey !== currentTokenKey) {
            this.dismissedTokenKey = null;
        }

        let prompts: PromptRecord[];
        let readRevision = this.promptReadRevision;
        try {
            const read = this.loadPrompts();
            readRevision = this.promptReadRevision;
            prompts = await read;
        } catch {
            if (currentRequest !== this.requestId || readRevision !== this.promptReadRevision) return 'idle';
            this.dataState = 'error';
            if (manual) {
                this.mode = 'autocomplete';
                this.activeToken = token;
                this.suggestions = [];
                this.selectedIndex = 0;
                return 'open';
            }
            return this.closeAutocompleteIfOpen();
        }
        if (currentRequest !== this.requestId || readRevision !== this.promptReadRevision) return 'idle';
        const query = token.query.trim();
        const nextSuggestions = manual
            ? filterPromptRecords(prompts).filter(prompt => !query || [prompt.title, prompt.triggerText].some(value => value.toLowerCase().includes(query)))
            : filterPromptRecords(prompts.filter(prompt => prompt.triggerText.trim()), { query, match: 'trigger' });
        if (nextSuggestions.length < 1 && !manual) return this.closeAutocompleteIfOpen();

        this.mode = 'autocomplete';
        this.activeToken = token;
        this.suggestions = nextSuggestions;
        this.selectedIndex = Math.max(0, Math.min(this.selectedIndex, nextSuggestions.length - 1));
        return 'open';
    }

    async openSuggestions(input: {
        text: string;
        caret: number;
        formulaAuthoringEnabled: boolean;
    }): Promise<PromptAutocompleteRefreshResult> {
        if (this.mode === 'manager' || this.mode === 'edit') return 'idle';
        const caret = Math.max(0, Math.min(input.text.length, input.caret));
        this.dismissedTokenKey = null;
        this.manualContext = { start: caret, prefix: input.text.slice(0, caret), suffix: input.text.slice(caret) };
        return this.refreshAutocomplete({ ...input, caret, automaticEnabled: false });
    }

    async openManager(): Promise<void> {
        this.mode = 'manager';
        this.requestId += 1;
        this.manualContext = null;
        this.activeToken = null;
        this.dismissedTokenKey = null;
        this.suggestions = [];
        this.managerQuery = '';
        this.statusMessage = '';
        this.editPrompt = null;
        await this.loadManagerPromptsSafely();
    }

    async retryManagerLoad(): Promise<void> {
        if (this.mode !== 'manager') return;
        await this.loadManagerPromptsSafely();
    }

    closeSurface(): void {
        this.requestId += 1;
        this.mode = null;
        this.manualContext = null;
        this.suggestions = [];
        this.activeToken = null;
        this.selectedIndex = 0;
        this.editPrompt = null;
        this.statusMessage = '';
    }

    dismissAutocomplete(): void {
        if (this.activeToken) this.dismissedTokenKey = tokenKey(this.activeToken);
        this.closeSurface();
    }

    moveSelection(delta: number): PromptRecord | null {
        if (this.suggestions.length < 1) return null;
        this.selectedIndex = (this.selectedIndex + delta + this.suggestions.length) % this.suggestions.length;
        return this.suggestions[this.selectedIndex] ?? null;
    }

    selectIndex(index: number): PromptRecord | null {
        const prompt = this.suggestions[index] ?? null;
        if (prompt) this.selectedIndex = index;
        return prompt;
    }

    setStatusMessage(message: string): void {
        this.statusMessage = message;
    }

    setManagerQuery(query: string): void {
        this.managerQuery = query;
    }

    beginCreate(title: string, now = Date.now()): PromptRecord {
        this.editPrompt = {
            id: createPromptId(now),
            title,
            content: '',
            triggerText: '',
            contexts: ['composer', 'readerComment'],
            favorite: false,
            enabled: true,
            createdAt: now,
            updatedAt: now,
            lastUsedAt: null,
        };
        this.mode = 'edit';
        return this.editPrompt;
    }

    beginEdit(id: string): PromptRecord | null {
        const prompt = this.findPrompt(id);
        if (!prompt) return null;
        this.editPrompt = { ...prompt, contexts: [...prompt.contexts] };
        this.mode = 'edit';
        return this.editPrompt;
    }

    cancelEdit(): void {
        this.mode = 'manager';
        this.editPrompt = null;
        this.statusMessage = '';
    }

    async toggleEnabled(id: string, enabled: boolean, fallbackMessage: string): Promise<boolean> {
        const prompt = this.findPrompt(id);
        if (!prompt) return false;
        try {
            await this.client.savePrompt({ ...prompt, enabled });
            await this.reloadManagerPrompts();
            this.statusMessage = '';
            return true;
        } catch (error) {
            this.statusMessage = error instanceof Error ? error.message : fallbackMessage;
            return false;
        }
    }

    async delete(id: string, fallbackMessage: string): Promise<boolean> {
        const prompt = this.findPrompt(id);
        if (!prompt) return false;
        try {
            await this.client.deletePrompt(prompt.id);
            await this.reloadManagerPrompts();
            this.statusMessage = '';
            return true;
        } catch (error) {
            this.statusMessage = error instanceof Error ? error.message : fallbackMessage;
            return false;
        }
    }

    async saveEditor(
        draft: PromptEditorDraft,
        messages: { required: string; failed: string },
    ): Promise<boolean> {
        if (!this.editPrompt) return false;
        if (!draft.content.trim()) {
            this.statusMessage = messages.required;
            return false;
        }
        try {
            await this.client.savePrompt({
                ...this.editPrompt,
                ...draft,
                contexts: ['composer', 'readerComment'],
                enabled: this.editPrompt.enabled,
                favorite: this.editPrompt.favorite,
            });
            await this.reloadManagerPrompts();
            this.mode = 'manager';
            this.editPrompt = null;
            this.statusMessage = '';
            return true;
        } catch (error) {
            this.statusMessage = error instanceof Error ? error.message : messages.failed;
            return false;
        }
    }

    recordUse(id: string): void {
        void this.client.recordUse(id).catch(() => undefined);
    }

    private closeAutocompleteIfOpen(): PromptAutocompleteRefreshResult {
        if (this.mode !== 'autocomplete') {
            this.manualContext = null;
            return 'idle';
        }
        this.closeSurface();
        return 'close';
    }

    private findPrompt(id: string): PromptRecord | null {
        return (this.promptsCache ?? []).find((prompt) => prompt.id === id) ?? null;
    }

    private async reloadManagerPrompts(): Promise<void> {
        await this.loadPrompts(true);
    }

    private async loadManagerPromptsSafely(): Promise<void> {
        const request = this.requestId;
        let readRevision = this.promptReadRevision;
        try {
            const read = this.loadPrompts(true);
            readRevision = this.promptReadRevision;
            await read;
            if (request === this.requestId && readRevision === this.promptReadRevision) this.statusMessage = '';
        } catch (error) {
            if (request !== this.requestId || readRevision !== this.promptReadRevision) return;
            this.dataState = 'error';
            this.statusMessage = error instanceof Error ? error.message : 'Prompts could not be loaded.';
        }
    }

    private loadPrompts(forceManagerRefresh = false): Promise<PromptRecord[]> {
        if (!forceManagerRefresh) {
            // A manager read includes all the records autocomplete can suggest.
            if (this.pendingPromptRead) return this.pendingPromptRead;
            if (this.promptsCache) return Promise.resolve(this.promptsCache);
        }
        const read = this.client.listPrompts({
            context: 'all',
            includeDisabled: forceManagerRefresh ? true : undefined,
        });
        const revision = ++this.promptReadRevision;
        this.pendingPromptRead = read;
        void read.then(prompts => {
            if (revision !== this.promptReadRevision) return;
            this.pendingPromptRead = null;
            this.promptsCache = prompts;
            this.dataState = 'ready';
        }, () => {
            if (revision === this.promptReadRevision) this.pendingPromptRead = null;
        });
        return read;
    }
}
