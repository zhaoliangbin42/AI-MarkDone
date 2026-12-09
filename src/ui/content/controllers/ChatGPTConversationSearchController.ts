import { resolveChatGPTSearchOccurrence } from '../../../drivers/content/chatgpt/searchOccurrence';
import type { ConversationSurfacePortV1 } from '../../../contracts/conversationSurface';
import type { ConversationNavigationPortV1 } from '../../../contracts/conversationNavigation';
import { createConversationSearchTask, conversationSearchText, type ConversationSearchHit, type ConversationSearchResults } from '../../../services/content/conversationSearch';
import { AppearanceScope } from '../../../style/appearanceScope';
import { createAppearanceSnapshot, type AppearanceSnapshot } from '../../../style/appearance';
import { t } from '../components/i18n';
import { showConversationNavigationFailure } from '../components/conversationNavigationFeedback';
const SEARCH_SLICE_BUDGET_MS = 6;
const css = `
:host { position:fixed; inset:0; z-index:calc(var(--aimd-z-panel) + 1); font-family:var(--aimd-font-family-sans); }
.backdrop { position:absolute; inset:0; background:var(--aimd-overlay-bg); }
.dialog { box-sizing:border-box; position:absolute; top:12vh; left:50%; transform:translateX(-50%); width:min(38rem, calc(100vw - var(--aimd-space-6))); max-height:75vh; display:flex; flex-direction:column; padding:var(--aimd-space-4); gap:var(--aimd-space-3); background:var(--aimd-bg-surface); color:var(--aimd-text-primary); border:1px solid var(--aimd-border-subtle); border-radius:var(--aimd-radius-xl); box-shadow:var(--aimd-shadow-lg); }
@media(max-width:999px) { :host([data-preview='1']) .dialog { max-height:35vh; } }
@media(min-width:1000px) { .dialog { left:8vw; transform:none; width:40vw; } }
header { display:flex; align-items:center; gap:var(--aimd-space-2); }
input { flex:1; min-width:0; border:0; outline:none; background:transparent; color:inherit; font:inherit; font-size:var(--aimd-text-lg); padding:var(--aimd-space-2); }
button { font:inherit; color:inherit; cursor:pointer; }
.close { background:transparent; border:0; padding:var(--aimd-space-2); }
.status { color:var(--aimd-text-secondary); font-size:var(--aimd-text-xs); }
.results { overflow:auto; min-height:0; }
.hit { display:grid; width:100%; gap:var(--aimd-space-2); padding:var(--aimd-space-3); border:0; border-bottom:1px solid var(--aimd-border-subtle); text-align:left; background:transparent; border-radius:var(--aimd-radius-md); }
.hit:hover,.hit:focus-visible { outline:none; background:var(--aimd-interactive-hover); }
.title { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:var(--aimd-font-semibold); }
.snippet { display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; overflow-wrap:anywhere; color:var(--aimd-text-secondary); font-size:var(--aimd-text-sm); line-height:var(--aimd-leading-normal); }
mark { background:var(--aimd-interactive-selected); color:var(--aimd-interactive-primary); }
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
    private limit = 100;
    private appearance = createAppearanceSnapshot('light');
    private abort: AbortController | null = null;
    private documentKey: string | null = null;
    private contentToken: string | null = null;
    private searchTimer: number | null = null;
    private searchRevision = 0;
    private searching = false;
    private locating = false;
    private locationError = false;
    private summaryText = '';
    private returnFocus: HTMLElement | null = null;
    constructor(private surface: ConversationSurfacePortV1, private navigation: ConversationNavigationPortV1,
        private preview: { showSearchPreview(id: string, rect: DOMRect): void; hideSearchPreview(): void },
        private options: { getScrollRoot?: () => HTMLElement | null; reveal?: (range: Range) => boolean } = {}) {}
    setAppearance(value: AppearanceSnapshot): void { this.appearance=value; this.scope?.apply(value); }
    open(): void {
        if (this.host) { this.input?.focus(); return; }
        const key=this.surface.readFrame().document?.key ?? null;
        if (key !== this.documentKey) this.query=''; this.documentKey=key;
        this.returnFocus=document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const host=document.createElement('div'); host.id='aimd-conversation-search'; host.dataset.aimdRole='conversation-search';
        const shadow=host.attachShadow({mode:'open'}); this.scope=AppearanceScope.forShadowRoot(shadow);this.scope.apply(this.appearance);
        const style=document.createElement('style');style.textContent=css;
        const backdrop=document.createElement('div');backdrop.className='backdrop';backdrop.addEventListener('click',()=>this.close());
        const dialog=document.createElement('section');dialog.className='dialog';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-label',t('conversationSearchLabel'));
        const header=document.createElement('header');const input=document.createElement('input');input.type='search';input.placeholder=t('conversationSearchLabel');input.setAttribute('aria-label',t('conversationSearchLabel'));input.value=this.query;
        input.addEventListener('input',()=>{if(!this.composing){this.abort?.abort();this.abort=null;this.locating=false;this.locationError=false;this.query=input.value;this.limit=100;this.render();}});
        input.addEventListener('compositionstart',()=>{this.composing=true;this.cancelSearch();this.abort?.abort();this.abort=null;this.locating=false;this.syncStatus();});input.addEventListener('compositionend',()=>{this.composing=false;this.abort?.abort();this.abort=null;this.locating=false;this.locationError=false;this.query=input.value;this.limit=100;this.render();});
        const close=document.createElement('button');close.className='close';close.textContent='×';close.setAttribute('aria-label',t('btnClose'));close.addEventListener('click',()=>this.close());header.append(input,close);
        this.status=document.createElement('div');this.status.className='status';this.status.setAttribute('role','status');
        this.list=document.createElement('div');this.list.className='results';dialog.append(header,this.status,this.list);shadow.append(style,backdrop,dialog);document.body.append(host);
        this.host=host;this.input=input;this.dialog=dialog;
        shadow.addEventListener('keydown',raw=>{
            const event = raw as KeyboardEvent;
            if(event.isComposing || this.composing)return;
            if(event.key==='Escape'){event.preventDefault();event.stopPropagation();this.close();return;}
            if(event.key==='ArrowDown'||event.key==='ArrowUp'){
                event.preventDefault();const buttons=Array.from(this.list!.querySelectorAll<HTMLButtonElement>('button'));const index=buttons.indexOf(shadow.activeElement as HTMLButtonElement);
                buttons[Math.max(0,Math.min(buttons.length-1,index+(event.key==='ArrowDown'?1:-1)))]?.focus();
            }
            if(event.key==='Enter'&&event.target===input){event.preventDefault();this.list?.querySelector<HTMLButtonElement>('button')?.click();}
        });
        this.unsubscribe=this.surface.subscribeFrame(frame=>{
            if (frame.document?.key !== this.documentKey) this.close();
            else if ((frame.snapshot?.contentToken ?? frame.contentToken ?? null) !== this.contentToken) this.render();
        });
        this.render(); input.focus();
    }
    private composing=false;
    private cancelSearch(): void {
        this.searchRevision++;
        if (this.searchTimer !== null) window.clearTimeout(this.searchTimer);
        this.searchTimer = null;
        this.searching = false;
    }
    private render(): void {
        if (!this.list || !this.status) return;
        this.cancelSearch();
        this.abort?.abort(); this.abort = null; this.locating = false; this.locationError = false;
        this.preview.hideSearchPreview();
        if (this.host) delete this.host.dataset.preview;
        const frame = this.surface.readFrame();
        this.contentToken = frame.snapshot?.contentToken ?? frame.contentToken ?? null;
        if (this.composing) { this.syncStatus(); return; }
        const revision = this.searchRevision, host = this.host, documentKey = this.documentKey, contentToken = this.contentToken;
        const task = createConversationSearchTask(frame.snapshot?.turns ?? [], this.query, this.limit);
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
            if (result) { this.searching = false; this.commitResults(result); return; }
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
    private commitResults(result: ConversationSearchResults): void {
        if (!this.list || !this.status) return;
        this.summaryText = t('conversationSearchSummary', `${result.total}${result.truncated ? '+' : ''}`);
        if (result.truncated) this.summaryText += ` · ${t('conversationSearchLimit')}`;
        this.syncStatus();
        this.list.replaceChildren(...result.hits.map(hit => this.row(hit)));
        if (result.total > result.hits.length) {
            const more = document.createElement('button');
            more.type = 'button'; more.className = 'hit'; more.textContent = t('conversationSearchMore');
            more.addEventListener('click', () => { this.limit += 100; this.render(); }); this.list.append(more);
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
        const show = () => { if (this.host) this.host.dataset.preview = '1'; if (this.dialog) this.preview.showSearchPreview(hit.turn.identity.assistantMessageId, this.dialog.getBoundingClientRect()); };
        button.addEventListener('pointerenter', show); button.addEventListener('focus', show);
        button.addEventListener('click', () => void this.select(hit)); return button;
    }
    private syncStatus(): void {
        if (!this.status) return;
        const kind = this.locating ? 'locating' : this.locationError ? 'unavailable' : '';
        if (kind) this.status.dataset.kind = kind; else delete this.status.dataset.kind;
        this.status.textContent = this.locating ? t('conversationSearchLocating') : this.locationError ? t('conversationSearchOccurrenceUnavailable') : this.summaryText;
        this.dialog?.setAttribute('aria-busy', String(this.locating || this.searching));
    }
    private occurrenceUnavailable(): void {
        this.locating = false;
        this.locationError = true;
        this.syncStatus();
    }
    private async select(hit: ConversationSearchHit): Promise<void> {
        const key = this.documentKey; this.abort?.abort(); const abort = new AbortController(); this.abort = abort;
        this.locating = true; this.locationError = false; this.syncStatus();
        const current = this.surface.readFrame();
        if (current.document?.key !== key) { this.occurrenceUnavailable(); return; }
        const turn = current.snapshot?.turns.find(item => item.identity.assistantMessageId === hit.turn.identity.assistantMessageId);
        if (!turn || turn.identity.turnId !== hit.turn.identity.turnId || turn.identity.userMessageId !== hit.turn.identity.userMessageId
            || conversationSearchText(turn, hit.role) !== hit.sourceText) { this.occurrenceUnavailable(); return; }
        try {
            const findEntry = () => {
                const frame = this.surface.readFrame();
                return frame.document?.key === key ? frame.obtainedTurns.find(item => item.turn.identity.assistantMessageId === turn.identity.assistantMessageId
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
            if (this.abort === abort) { this.abort = null; this.locating = false; this.syncStatus(); }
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
    close(): void {this.cancelSearch();this.abort?.abort();this.abort=null;this.unsubscribe?.();this.unsubscribe=null;this.preview.hideSearchPreview();this.scope?.dispose();this.scope=null;this.host?.remove();this.host=null;this.input=null;this.list=null;this.status=null;this.dialog=null;this.returnFocus?.isConnected&&this.returnFocus.focus();this.composing=false;this.locating=false;this.locationError=false;}
    dispose(): void {this.close();this.clearFlash?.();}
}
