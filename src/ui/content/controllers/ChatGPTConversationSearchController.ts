import { resolveChatGPTSearchOccurrence } from '../../../drivers/content/chatgpt/searchOccurrence';
import type { ConversationSurfaceFrameV1, ConversationSurfacePortV1 } from '../../../contracts/conversationSurface';
import type { ConversationNavigationPortV1 } from '../../../contracts/conversationNavigation';
import { createConversationSearchTask, conversationSearchText, type ConversationSearchHit, type ConversationSearchResults } from '../../../services/content/conversationSearch';
import { AppearanceScope } from '../../../style/appearanceScope';
import { createAppearanceSnapshot, type AppearanceSnapshot } from '../../../style/appearance';
import { t } from '../components/i18n';
import { attachDialogKeyboardScope, type DialogKeyboardScopeHandle } from '../components/dialogKeyboardScope';
import { DEFAULT_INPUT_BOUNDARY_EVENT_TYPES, installInputEventBoundary, isCompositionKey } from '../components/inputEventBoundary';
import { SurfaceFocusLifecycle } from '../components/surfaceFocusLifecycle';
import { showConversationNavigationFailure } from '../components/conversationNavigationFeedback';
import { searchIcon, xIcon } from '../../../assets/workspaceIcons';
import { getSurfaceFrameCss } from '../components/styles/surfaceMaterialCss';
const SEARCH_SLICE_BUDGET_MS = 6;

function currentHitTurn(frame: ConversationSurfaceFrameV1, hit: ConversationSearchHit) {
    const id = hit.turn.identity;
    const turn = frame.snapshot?.turns.find(item => item.identity.assistantMessageId === id.assistantMessageId);
    return turn && turn.identity.turnId === id.turnId && turn.identity.userMessageId === id.userMessageId
        && conversationSearchText(turn, hit.role) === hit.sourceText ? turn : null;
}

function projection(frame: ConversationSurfaceFrameV1): string | null {
    return frame.projectionId ?? frame.snapshot?.projectionId ?? null;
}

const css = `
:host { position:fixed; inset:0; z-index:calc(var(--aimd-z-panel) + 1); font-family:var(--aimd-font-family-sans); }
${getSurfaceFrameCss()}
.backdrop { position:absolute; inset:0; background:var(--aimd-workspace-scrim); }
.dialog { box-sizing:border-box; position:absolute; top:12vh; left:50%; transform:translateX(-50%); width:min(38rem, calc(100vw - var(--aimd-space-6))); max-height:75vh; display:flex; flex-direction:column; padding:var(--aimd-space-4); gap:var(--aimd-space-3); }
/* Make space before hover so focusing a result cannot move it out from under the pointer. */
@media(max-width:999px) and (min-height:560px) {
  .dialog:has(.hit) { max-height:50dvh; }
}
@media(max-height:559px) {
  .dialog { top:var(--aimd-space-2); max-height:calc(100dvh - var(--aimd-space-4)); padding:var(--aimd-space-3); gap:var(--aimd-space-2); }
}
@media(min-width:1000px) { .dialog { left:8vw; transform:none; width:40vw; } }
header { display:flex; align-items:center; gap:var(--aimd-space-1); padding-inline:var(--aimd-space-3) var(--aimd-space-1); border:1px solid var(--aimd-workspace-border); border-radius:var(--aimd-radius-xl); }
header:focus-within { border-color:var(--aimd-focus-ring); box-shadow:var(--aimd-shadow-focus); }
svg { display:block; flex:none; width:var(--aimd-size-control-glyph-panel); height:var(--aimd-size-control-glyph-panel); color:var(--aimd-text-secondary); }
input { flex:1; min-width:0; border:0; outline:none; background:transparent; color:inherit; font:inherit; font-size:var(--aimd-text-lg); padding:var(--aimd-space-2); }
input::placeholder { color:var(--aimd-text-secondary); opacity:1; text-overflow:ellipsis; }
button { font:inherit; color:inherit; cursor:pointer; }
.close { background:transparent; border:0; padding:var(--aimd-space-2); border-radius:var(--aimd-radius-lg); }
.close:hover { background:var(--aimd-interactive-hover); }
button:focus-visible { outline:2px solid var(--aimd-focus-ring); outline-offset:-2px; }
.status { color:var(--aimd-text-secondary); font-size:var(--aimd-text-sm); line-height:var(--aimd-leading-normal); font-variant-numeric:tabular-nums; }
.results { overflow:auto; min-height:0; overscroll-behavior:contain; }
.hit { display:grid; grid-template-columns:minmax(0, 1fr); width:100%; gap:var(--aimd-space-1); padding:var(--aimd-space-3); border:0; border-bottom:1px solid var(--aimd-border-subtle); text-align:start; background:transparent; border-radius:var(--aimd-radius-md); }
.hit:hover { background:var(--aimd-interactive-hover); }
.hit:focus-visible { background:var(--aimd-interactive-selected); }
.hit:focus-visible .title { color:var(--aimd-text-accent); }
.title { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:var(--aimd-text-item); line-height:var(--aimd-leading-normal); font-weight:var(--aimd-font-semibold); }
.snippet { display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; overflow-wrap:anywhere; color:var(--aimd-text-secondary); font-size:var(--aimd-text-sm); line-height:var(--aimd-leading-normal); }
mark { background:var(--aimd-interactive-selected); color:var(--aimd-text-accent); font-weight:var(--aimd-font-semibold); }
`;
export class ChatGPTConversationSearchController {
    private host: HTMLElement | null = null;
    private input: HTMLInputElement | null = null;
    private list: HTMLElement | null = null;
    private status: HTMLElement | null = null;
    private dialog: HTMLElement | null = null;
    private scope: AppearanceScope | null = null;
    private unsubscribe: (() => void) | null = null;
    private query = '';
    private appearance = createAppearanceSnapshot('light');
    private pending: { controller: AbortController; hit: ConversationSearchHit; projection: string | null; checkedToken: string | null } | null = null;
    private documentKey: string | null = null;
    private contentToken: string | null = null;
    private searchTimer: number | null = null;
    private searchRevision = 0;
    private searching = false;
    private locating = false;
    private locationError = false;
    private summaryText = '';
    private readonly focus = new SurfaceFocusLifecycle();
    private keyboard: DialogKeyboardScopeHandle | null = null;
    private removeBoundary: (() => void) | null = null;
    constructor(private surface: ConversationSurfacePortV1, private navigation: ConversationNavigationPortV1,
        private preview: { showSearchPreview(id: string, rect: DOMRect): void; hideSearchPreview(): void },
        private options: { getScrollRoot?: () => HTMLElement | null; reveal?: (range: Range) => boolean } = {}) {}
    setAppearance(value: AppearanceSnapshot): void { this.appearance=value; this.scope?.apply(value); }
    open(opener?: HTMLElement): void {
        if (this.host) { this.input?.focus(); return; }
        const key=this.surface.readFrame().document?.key ?? null;
        if (key !== this.documentKey) this.query=''; this.documentKey=key;
        this.focus.capture(opener);
        const host=document.createElement('div'); host.id='aimd-conversation-search'; host.dataset.aimdRole='conversation-search';
        const shadow=host.attachShadow({mode:'open'}); this.scope=AppearanceScope.forShadowRoot(shadow);this.scope.apply(this.appearance);
        const style=document.createElement('style');style.textContent=css;
        // Closing detaches the host boundary before this event finishes bubbling.
        const dismiss = (event: Event) => {
            event.stopPropagation();
            this.close();
        };
        const backdrop = document.createElement('div');
        backdrop.className = 'backdrop';
        backdrop.addEventListener('click', dismiss);
        const dialog=document.createElement('section');dialog.className='dialog aimd-material-surface';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-label',t('conversationSearchLabel'));
        const header=document.createElement('header');const input=document.createElement('input');input.type='search';input.placeholder=t('conversationSearchLabel');input.setAttribute('aria-label',t('conversationSearchLabel'));input.value=this.query;
        dialog.setAttribute('aria-modal', 'true');
        const updateQuery = () => {
            this.query = input.value;
            this.render();
        };
        input.addEventListener('input', event => {
            if (this.composing || (event as InputEvent).isComposing || input.value === this.query) return;
            updateQuery();
        });
        input.addEventListener('compositionstart', () => {
            this.composing = true;
            this.cancelSearch();
            this.syncStatus();
        });
        input.addEventListener('compositionend', () => {
            this.composing = false;
            updateQuery();
        });
        header.innerHTML = searchIcon;
        const close = document.createElement('button');
        close.className = 'close';
        close.innerHTML = xIcon;
        close.setAttribute('aria-label', t('btnClose'));
        close.addEventListener('click', dismiss);
        header.append(input, close);
        this.status=document.createElement('div');this.status.className='status';this.status.setAttribute('role','status');
        this.list=document.createElement('div');this.list.className='results';dialog.append(header,this.status,this.list);shadow.append(style,backdrop,dialog);document.body.append(host);
        this.host=host;this.input=input;this.dialog=dialog;
        // Keep row focus events local to their targets so keyboard navigation can show the preview.
        this.removeBoundary = installInputEventBoundary(host,
            DEFAULT_INPUT_BOUNDARY_EVENT_TYPES.filter(type => type !== 'focus' && type !== 'focusin'));
        dialog.addEventListener('keydown', event => {
            if (this.composing || isCompositionKey(event)) {
                event.stopPropagation();
                return;
            }
            if (event.defaultPrevented || !this.list || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            if (event.key === 'Enter' && event.target === input) {
                event.preventDefault();
                event.stopPropagation();
                this.list.querySelector<HTMLButtonElement>('button')?.click();
                return;
            }
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            const active = shadow.activeElement;
            const row = active instanceof HTMLButtonElement && this.list.contains(active) ? active : null;
            const next = event.key === 'ArrowDown'
                ? (row ? row.nextElementSibling : this.list.querySelector('button'))
                : (row?.previousElementSibling ?? input);
            if (next instanceof HTMLElement) {
                event.preventDefault();
                next.focus();
            }
        });
        this.keyboard = attachDialogKeyboardScope({
            root: host, keydownTarget: shadow, trapTabWithin: dialog,
            focusFallback: () => input, onEscape: () => this.close(),
        });
        this.unsubscribe=this.surface.subscribeFrame(frame=>{
            if ((frame.document?.key ?? null) !== this.documentKey) { this.close(); return; }
            if (this.pending && this.pending.projection !== projection(frame)) { this.render(); return; }
            const token = frame.snapshot?.contentToken ?? frame.contentToken ?? null;
            if (token === (this.pending ? this.pending.checkedToken : this.contentToken)) return;
            // Revealing older turns can change ordinals and the pool revision mid-seek.
            // Keep only the exact selected source alive until navigation settles.
            if (this.pending && currentHitTurn(frame, this.pending.hit)) {
                this.pending.checkedToken = token;
                return;
            }
            this.render();
        });
        window.addEventListener('resize', this.clearPreview);
        this.render(); input.focus();
    }
    private clearPreview = () => this.preview.hideSearchPreview();
    private composing=false;
    private cancelSearch(): void {
        this.searchRevision++;
        if (this.searchTimer !== null) window.clearTimeout(this.searchTimer);
        this.searchTimer = null;
        this.searching = false;
        this.pending?.controller.abort();
        this.pending = null;
        this.locating = false;
    }
    private render(): void {
        if (!this.list || !this.status) return;
        this.cancelSearch();
        this.locationError = false;
        // Replacing a focused result otherwise sends the next key to ChatGPT.
        if (this.list.contains(this.host?.shadowRoot?.activeElement ?? null)) this.input?.focus({ preventScroll: true });
        this.preview.hideSearchPreview();
        const frame = this.surface.readFrame();
        this.contentToken = frame.snapshot?.contentToken ?? frame.contentToken ?? null;
        if (this.composing) { this.syncStatus(); return; }
        const revision = this.searchRevision, host = this.host, documentKey = this.documentKey, contentToken = this.contentToken;
        const task = createConversationSearchTask(frame.snapshot?.turns ?? [], this.query, 100);
        const current = () => {
            const next = this.surface.readFrame();
            return revision === this.searchRevision && this.host === host && !this.composing
                && (next.document?.key ?? null) === documentKey
                && (next.snapshot?.contentToken ?? next.contentToken ?? null) === contentToken;
        };
        const pump = () => {
            this.searchTimer = null;
            if (!current()) return;
            const result = task.runSlice(SEARCH_SLICE_BUDGET_MS);
            if (!current()) return;
            if (result) { this.searching = false; this.commitResults(result, task.takeMore); return; }
            if (!this.searching) {
                this.searching = true;
                this.summaryText = '';
                this.list?.replaceChildren();
                this.syncStatus();
            }
            this.searchTimer = window.setTimeout(pump, 0);
        };
        pump();
    }
    private commitResults(result: ConversationSearchResults, takeMore: () => ConversationSearchHit[]): void {
        if (!this.list || !this.status) return;
        this.summaryText = t('conversationSearchSummary', `${result.total}${result.truncated ? '+' : ''}`);
        if (result.truncated) this.summaryText += ` · ${t('conversationSearchLimit')}`;
        this.syncStatus();
        this.list.replaceChildren(...result.hits.map(hit => this.row(hit)));
        if (result.total > result.hits.length) {
            const more = document.createElement('button');
            more.type = 'button'; more.className = 'hit'; more.textContent = t('conversationSearchMore');
            let displayed = result.hits.length;
            more.addEventListener('click', () => {
                if (!more.isConnected || this.composing || this.locating) return;
                const rows = takeMore().map(hit => this.row(hit));
                const focused = this.host?.shadowRoot?.activeElement === more;
                more.before(...rows);
                displayed += rows.length;
                if (displayed >= result.total) more.remove();
                if (focused) rows[0]?.focus();
            });
            this.list.append(more);
        }
        if (result.total === 0) {
            const empty = document.createElement('div'); empty.className = 'status';
            empty.textContent = t(this.query.trim() ? 'conversationSearchEmpty' : 'conversationSearchHint'); this.list.append(empty);
        }
    }
    private row(hit: ConversationSearchHit): HTMLButtonElement {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'hit'; button.dataset.role = hit.role;
        const title = document.createElement('span'); title.className = 'title';
        const role = t(hit.role === 'user' ? 'conversationSearchQuestion' : 'conversationSearchReplyOnly');
        title.textContent = `#${hit.turn.ordinal} · ${role}  ${hit.turn.userText.trim() || ''}`;
        const snippet = document.createElement('span'); snippet.className = 'snippet';
        const index = hit.snippetMatchStart;
        snippet.append(document.createTextNode(hit.snippet.slice(0, index)));
        const mark = document.createElement('mark'); mark.textContent = hit.match;
        snippet.append(mark, document.createTextNode(hit.snippet.slice(index + hit.match.length)));
        button.append(title, snippet);
        const show = () => {
            if (!this.dialog || (window.innerWidth < 1000 && window.innerHeight < 560)) return;
            const bounds = this.dialog.getBoundingClientRect();
            const reserved = parseFloat(getComputedStyle(document.body).getPropertyValue('--_aimd-page-right-reserved')) || 0;
            // A docked highlight panel may take the entire preview column.
            if (reserved && window.innerWidth - reserved - bounds.right < 264) return;
            this.preview.showSearchPreview(hit.turn.identity.assistantMessageId, bounds);
        };
        button.addEventListener('pointerenter', show); button.addEventListener('focus', show);
        button.addEventListener('click', event => {
            event.stopPropagation();
            void this.select(hit);
        });
        return button;
    }
    private syncStatus(): void {
        if (!this.status) return;
        const kind = this.locating ? 'locating' : this.locationError ? 'unavailable' : '';
        if (kind) this.status.dataset.kind = kind; else delete this.status.dataset.kind;
        this.status.textContent = this.locating ? t('conversationSearchLocating') : this.locationError ? t('conversationSearchOccurrenceUnavailable') : this.summaryText;
        this.dialog?.setAttribute('aria-busy', String(this.locating || this.searching));
    }
    private occurrenceUnavailable(): void {
        const frame = this.surface.readFrame();
        if ((frame.snapshot?.contentToken ?? frame.contentToken ?? null) !== this.contentToken) this.render();
        this.locating = false;
        this.locationError = true;
        this.syncStatus();
    }
    private async select(hit: ConversationSearchHit): Promise<void> {
        const key = this.documentKey;
        this.pending?.controller.abort();
        this.pending = null;
        const abort = new AbortController();
        this.locating = true; this.locationError = false; this.syncStatus();
        const current = this.surface.readFrame();
        if (current.document?.key !== key) { this.occurrenceUnavailable(); return; }
        const turn = currentHitTurn(current, hit);
        if (!turn) { this.occurrenceUnavailable(); return; }
        const branch = projection(current);
        this.pending = { controller: abort, hit, projection: branch, checkedToken: current.snapshot?.contentToken ?? current.contentToken ?? null };
        try {
            const findEntry = () => {
                const frame = this.surface.readFrame();
                return frame.document?.key === key && projection(frame) === branch && currentHitTurn(frame, hit)
                    ? frame.obtainedTurns.find(item => item.turn.identity.assistantMessageId === turn.identity.assistantMessageId
                    && item.turn.identity.turnId === turn.identity.turnId && item.turn.identity.userMessageId === turn.identity.userMessageId) : undefined;
            };
            let entry = findEntry();
            const mountedRoot = hit.role === 'user' ? entry?.materialization?.userElement : entry?.materialization?.assistantElement;
            if (mountedRoot?.isConnected) this.navigation.cancelActive();
            else {
                const result = await this.navigation.navigate({ position:turn.ordinal, roundId:turn.identity.turnId,
                    userMessageId:turn.identity.userMessageId, assistantMessageId:turn.identity.assistantMessageId, documentKey:key!, source:'directory' }, { signal:abort.signal });
                if (abort.signal.aborted || !this.host) return;
                if (!result.ok) { this.occurrenceUnavailable(); showConversationNavigationFailure(result, location.href, turn.identity.assistantMessageId); return; }
                entry = findEntry();
            }
            if (!entry || conversationSearchText(entry.turn, hit.role) !== hit.sourceText) { this.occurrenceUnavailable(); return; }
            const root = hit.role === 'user' ? entry.materialization?.userElement : entry.materialization?.assistantElement;
            if (!root?.isConnected) { this.occurrenceUnavailable(); return; }
            const range = resolveChatGPTSearchOccurrence(root, { sourceText:hit.sourceText, start:hit.start, end:hit.end });
            if (!range) { this.occurrenceUnavailable(); return; }
            if (!(this.options.reveal ? this.options.reveal(range) : this.revealOccurrence(range))) { this.occurrenceUnavailable(); return; }
            this.close();
        } catch {
            if (!abort.signal.aborted && this.host) this.occurrenceUnavailable();
        } finally {
            if (this.pending?.controller === abort) { this.pending = null; this.locating = false; this.syncStatus(); }
        }
    }
    private revealOccurrence(range: Range): boolean {
        const rect = range.getBoundingClientRect();
        if (!Number.isFinite(rect.top) || (rect.width <= 0 && rect.height <= 0)) return false;
        const scrollRoot = this.options.getScrollRoot?.() ?? null;
        const viewport = scrollRoot?.getBoundingClientRect();
        const top = viewport?.top ?? 0, height = viewport?.height || window.innerHeight;
        const delta = rect.top + rect.height / 2 - top - height / 2;
        if (scrollRoot) {
            if (typeof scrollRoot.scrollBy === 'function') scrollRoot.scrollBy({ top:delta, behavior:'auto' });
            else scrollRoot.scrollTop += delta;
        } else window.scrollBy({ top:delta, behavior:'auto' });
        this.flashOccurrence(range);
        return true;
    }
    private flashOccurrence(range: Range): void {
        this.clearFlash?.();
        const host = document.createElement('div'); host.dataset.aimdRole = 'search-occurrence-flash'; host.setAttribute('aria-hidden', 'true');
        Object.assign(host.style, { position:'fixed', inset:'0', pointerEvents:'none', zIndex:'var(--aimd-z-panel)' });
        const shadow = host.attachShadow({ mode:'open' });
        const style = document.createElement('style');
        style.textContent = `.match { position:fixed; pointer-events:none; background:color-mix(in srgb, var(--aimd-interactive-primary) 25%, transparent); border-radius:var(--aimd-radius-sm); }`;
        shadow.append(style); document.body.append(host);
        const scope = AppearanceScope.forShadowRoot(shadow); scope.apply(this.appearance);
        const pieces: HTMLElement[] = [];
        let frame: number | null = null;
        let cleared = false;
        const draw = () => {
            if (cleared) return;
            if (!range.startContainer.isConnected || !range.endContainer.isConnected) { clear(); return; }
            let index = 0;
            for (const rect of Array.from(range.getClientRects()).slice(0, 100)) {
                if (rect.width <= 0 || rect.height <= 0) continue;
                let piece = pieces[index];
                if (!piece) { piece = document.createElement('div'); piece.className = 'match'; pieces.push(piece); shadow.append(piece); }
                piece.hidden = false;
                Object.assign(piece.style, { left:`${rect.left}px`, top:`${rect.top}px`, width:`${rect.width}px`, height:`${rect.height}px` });
                index++;
            }
            for (; index < pieces.length; index++) pieces[index]!.hidden = true;
        };
        const onScroll = () => {
            if (frame !== null || cleared) return;
            frame = window.requestAnimationFrame(() => { frame = null; draw(); });
        };
        const clear = () => {
            if (cleared) return;
            cleared = true;
            clearTimeout(timer);
            if (frame !== null) window.cancelAnimationFrame(frame);
            frame = null;
            document.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', onScroll);
            scope.dispose(); host.remove(); if (this.clearFlash === clear) this.clearFlash = null;
        };
        const timer = window.setTimeout(clear, 2000); this.clearFlash = clear;
        document.addEventListener('scroll', onScroll, true); window.addEventListener('resize', onScroll);
        draw();
    }
    private clearFlash: (() => void) | null = null;
    close(): void {
        if (!this.host) return;
        this.cancelSearch();
        this.unsubscribe?.();
        this.unsubscribe = null;
        window.removeEventListener('resize', this.clearPreview);
        this.keyboard?.detach();
        this.keyboard = null;
        this.removeBoundary?.();
        this.removeBoundary = null;
        this.preview.hideSearchPreview();
        this.scope?.dispose();
        this.scope = null;
        this.host.remove();
        this.host = null;
        this.input = null;
        this.list = null;
        this.status = null;
        this.dialog = null;
        this.composing = false;
        this.locationError = false;
        this.focus.restore();
    }
    dispose(): void {this.close();this.clearFlash?.();}
}
