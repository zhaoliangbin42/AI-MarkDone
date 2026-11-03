import { afterEach, expect, it, vi } from 'vitest';
import { ChatGPTConversationSearchController } from '@/ui/content/controllers/ChatGPTConversationSearchController';
import { ChatGPTReplyOutlineController } from '@/ui/content/controllers/ChatGPTReplyOutlineController';
import type { ConversationSurfacePortV1, ConversationSurfaceFrameV1 } from '@/contracts/conversationSurface';
const disposers: Array<()=>void> = [];
vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
afterEach(()=>{disposers.splice(0).forEach(f=>f());document.body.replaceChildren();vi.restoreAllMocks();});
function fixture(){
 const root=document.createElement('article');root.innerHTML='<h2>Overview</h2><p>Text</p><h3>Details</h3>';document.body.append(root);
 vi.spyOn(root,'getBoundingClientRect').mockReturnValue({left:300,top:40,bottom:800,right:900,width:600,height:760,x:300,y:40,toJSON:()=>({})});
 const turn={key:'a',ordinal:3,identity:{turnId:'t',assistantMessageId:'a',userMessageId:'u'},userText:'Question',assistantMarkdown:'## Overview\nA matching paragraph\n### Details'};
 const frame={document:{key:'d',platformId:'chatgpt',conversationId:'d'},snapshot:{turns:[turn]},obtainedTurns:[{turn,target:{documentKey:'d',...turn.identity},materialization:{assistantElement:root}}]} as unknown as ConversationSurfaceFrameV1;
 let listener: ((frame:ConversationSurfaceFrameV1)=>void)|undefined;
 const surface={readFrame:()=>frame,subscribeFrame:(fn:typeof listener)=>{listener=fn;return ()=>{};}} as ConversationSurfacePortV1;
 return {surface,root,frame,emit:()=>listener?.(frame)};
}
it('searches via input, previews through the directory and navigates by identity',async()=>{
 const f=fixture(),navigate=vi.fn(async()=>({ok:true} as any)),show=vi.fn(),hide=vi.fn();
 const ui=new ChatGPTConversationSearchController(f.surface,{navigate,cancelActive:vi.fn()},{showSearchPreview:show,hideSearchPreview:hide});disposers.push(()=>ui.dispose());ui.open();
 const shadow=document.getElementById('aimd-conversation-search')!.shadowRoot!;const input=shadow.querySelector('input')!;
 input.value='matching';input.dispatchEvent(new Event('input'));const hit=shadow.querySelector<HTMLButtonElement>('.hit')!;expect(hit.textContent).toContain('#3  Question');
 hit.dispatchEvent(new Event('pointerenter'));expect(show).toHaveBeenCalledWith('a',expect.anything());
 hit.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true}));hit.click();await vi.waitFor(()=>expect(navigate).toHaveBeenCalledWith(expect.objectContaining({assistantMessageId:'a',documentKey:'d'}),expect.anything()));
 await vi.waitFor(()=>expect(document.getElementById('aimd-conversation-search')).toBeNull());
});
it('waits for composition and closes stale search on document change',()=>{
 const f=fixture();const ui=new ChatGPTConversationSearchController(f.surface,{navigate:vi.fn(),cancelActive:vi.fn()},{showSearchPreview:vi.fn(),hideSearchPreview:vi.fn()});disposers.push(()=>ui.dispose());ui.open();
 const shadow=document.getElementById('aimd-conversation-search')!.shadowRoot!;const input=shadow.querySelector('input')!;
 input.dispatchEvent(new Event('compositionstart'));input.value='matching';input.dispatchEvent(new Event('input'));expect(shadow.querySelector('.hit')).toBeNull();input.dispatchEvent(new Event('compositionend'));expect(shadow.querySelector('.hit')).not.toBeNull();
 (f.frame as any).document={key:'other'};f.emit();expect(document.getElementById('aimd-conversation-search')).toBeNull();
});
it('shows heading hierarchy, responds to the switch and cleans up',async()=>{
 const f=fixture();const ui=new ChatGPTReplyOutlineController(f.surface);disposers.push(()=>ui.dispose());ui.init();
 const host=document.getElementById('aimd-reply-outline')!;
 await vi.waitFor(()=>expect(host.shadowRoot!.querySelectorAll('button')).toHaveLength(2));expect(host.hidden).toBe(false);
 ui.setSettings(false,200);await vi.waitFor(()=>expect(host.hidden).toBe(true));ui.setSettings(true,50);await vi.waitFor(()=>expect(host.style.transform).toBe('scale(0.5)'));
});

it('pushes the outline out with the reply and excludes hidden role headings', async () => {
    const f=fixture();f.root.insertAdjacentHTML('afterbegin','<h4 data-conversation-role="assistant">ChatGPT said</h4>');
    let bottom=800;
    vi.mocked(f.root.getBoundingClientRect).mockImplementation(()=>({left:300,top:-200,bottom,right:900,width:600,height:bottom+200,x:300,y:-200,toJSON:()=>({})}));
    const ui=new ChatGPTReplyOutlineController(f.surface);disposers.push(()=>ui.dispose());ui.init();
    const host=document.getElementById('aimd-reply-outline')!;
    await vi.waitFor(()=>expect(host.shadowRoot!.querySelectorAll('button')).toHaveLength(2));
    bottom=50;document.dispatchEvent(new Event('scroll'));await vi.waitFor(()=>expect(host.hidden).toBe(true));
});
