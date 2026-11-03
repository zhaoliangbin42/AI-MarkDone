import type { ConversationSurfacePortV1 } from '../../../contracts/conversationSurface';
import type { ConversationNavigationPortV1 } from '../../../contracts/conversationNavigation';
import { searchConversation, type ConversationSearchHit } from '../../../services/content/conversationSearch';
import { AppearanceScope } from '../../../style/appearanceScope';
import { createAppearanceSnapshot, type AppearanceSnapshot } from '../../../style/appearance';
import { t } from '../components/i18n';
import { showConversationNavigationFailure } from '../components/conversationNavigationFeedback';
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
    private returnFocus: HTMLElement | null = null;
    constructor(private surface: ConversationSurfacePortV1, private navigation: ConversationNavigationPortV1,
        private preview: { showSearchPreview(id: string, rect: DOMRect): void; hideSearchPreview(): void }) {}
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
        input.addEventListener('input',()=>{if(!this.composing){this.abort?.abort();this.query=input.value;this.limit=100;this.render();}});
        input.addEventListener('compositionstart',()=>{this.composing=true;});input.addEventListener('compositionend',()=>{this.composing=false;this.abort?.abort();this.query=input.value;this.limit=100;this.render();});
        const close=document.createElement('button');close.className='close';close.textContent='×';close.setAttribute('aria-label',t('btnClose'));close.addEventListener('click',()=>this.close());header.append(input,close);
        this.status=document.createElement('div');this.status.className='status';this.status.setAttribute('role','status');
        this.list=document.createElement('div');this.list.className='results';dialog.append(header,this.status,this.list);shadow.append(style,backdrop,dialog);document.body.append(host);
        this.host=host;this.input=input;this.dialog=dialog;
        shadow.addEventListener('keydown',raw=>{
            const event = raw as KeyboardEvent;
            if(event.isComposing)return;
            if(event.key==='Escape'){event.preventDefault();event.stopPropagation();this.close();return;}
            if(event.key==='ArrowDown'||event.key==='ArrowUp'){
                event.preventDefault();const buttons=Array.from(this.list!.querySelectorAll<HTMLButtonElement>('button'));const index=buttons.indexOf(shadow.activeElement as HTMLButtonElement);
                buttons[Math.max(0,Math.min(buttons.length-1,index+(event.key==='ArrowDown'?1:-1)))]?.focus();
            }
            if(event.key==='Enter'&&event.target===input){event.preventDefault();this.list?.querySelector<HTMLButtonElement>('button')?.click();}
        });
        this.unsubscribe=this.surface.subscribeFrame(frame=>{if(frame.document?.key!==this.documentKey)this.close();else this.render();});
        this.render(); input.focus();
    }
    private composing=false;
    private render(): void {
        if(!this.list||!this.status)return;this.preview.hideSearchPreview();if(this.host)delete this.host.dataset.preview;
        const frame=this.surface.readFrame();const hits=searchConversation(frame.snapshot?.turns ?? [],this.query);
        this.status.textContent=t('conversationSearchSummary', String(hits.length));
        this.list.replaceChildren(...hits.slice(0,this.limit).map(hit=>this.row(hit)));
        if(hits.length>this.limit){const more=document.createElement('button');more.type='button';more.className='hit';more.textContent=t('conversationSearchMore');more.addEventListener('click',()=>{this.limit+=100;this.render();});this.list.append(more);}
        if(hits.length===0){const empty=document.createElement('div');empty.className='status';empty.textContent=t(this.query.trim()?'conversationSearchEmpty':'conversationSearchHint');this.list.append(empty);}
    }
    private row(hit: ConversationSearchHit): HTMLButtonElement {
        const button=document.createElement('button');button.type='button';button.className='hit';
        const title=document.createElement('span');title.className='title';title.textContent=`#${hit.turn.ordinal}  ${hit.turn.userText.trim() || t('conversationSearchReplyOnly')}`;
        const snippet=document.createElement('span');snippet.className='snippet';
        const index=hit.snippet.toLocaleLowerCase().indexOf(hit.match.toLocaleLowerCase());
        if(index>=0){snippet.append(document.createTextNode(hit.snippet.slice(0,index)));const mark=document.createElement('mark');mark.textContent=hit.snippet.slice(index,index+hit.match.length);snippet.append(mark,document.createTextNode(hit.snippet.slice(index+hit.match.length)));}else snippet.textContent=hit.snippet;
        button.append(title,snippet);
        const show=()=>{if(this.host)this.host.dataset.preview='1';if(this.dialog)this.preview.showSearchPreview(hit.turn.identity.assistantMessageId,this.dialog.getBoundingClientRect());};
        button.addEventListener('pointerenter',show);button.addEventListener('focus',show);
        button.addEventListener('click',()=>void this.select(hit));return button;
    }
    private async select(hit: ConversationSearchHit): Promise<void> {
        const key=this.documentKey;this.abort?.abort();const abort=new AbortController();this.abort=abort;
        const current=this.surface.readFrame();
        if(current.document?.key!==key)return;
        const turn=current.snapshot?.turns.find(t=>t.identity.assistantMessageId===hit.turn.identity.assistantMessageId);if(!turn)return;
        const result=await this.navigation.navigate({position:turn.ordinal,assistantMessageId:turn.identity.assistantMessageId,documentKey:key!,source:'directory'},{signal:abort.signal});
        if(abort.signal.aborted||!this.host)return;
        if(result.ok)this.close();else showConversationNavigationFailure(result, location.href, turn.identity.assistantMessageId);
    }
    close(): void {this.abort?.abort();this.abort=null;this.unsubscribe?.();this.unsubscribe=null;this.preview.hideSearchPreview();this.scope?.dispose();this.scope=null;this.host?.remove();this.host=null;this.input=null;this.list=null;this.dialog=null;this.returnFocus?.isConnected&&this.returnFocus.focus();this.composing=false;}
    dispose(): void {this.close();}
}
