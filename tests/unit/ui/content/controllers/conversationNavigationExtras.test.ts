import { afterEach, expect, it, vi } from 'vitest';
import { ChatGPTConversationSearchController } from '@/ui/content/controllers/ChatGPTConversationSearchController';
import { ChatGPTReplyOutlineController } from '@/ui/content/controllers/ChatGPTReplyOutlineController';
import type { ConversationSurfacePortV1, ConversationSurfaceFrameV1 } from '@/contracts/conversationSurface';
const disposers: Array<()=>void> = [];
vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
afterEach(()=>{disposers.splice(0).forEach(f=>f());document.body.replaceChildren();vi.restoreAllMocks();});
function fixture(){
 const root=document.createElement('article');root.innerHTML='<h2>Overview</h2><p>A matching paragraph</p><h3>Details</h3>';document.body.append(root);
 vi.spyOn(root,'getBoundingClientRect').mockReturnValue({left:300,top:40,bottom:800,right:900,width:600,height:760,x:300,y:40,toJSON:()=>({})});
 const turn={key:'a',ordinal:3,identity:{turnId:'t',assistantMessageId:'a',userMessageId:'u'},userText:'Question',assistantMarkdown:'## Overview\nA matching paragraph\n### Details'};
 const frame={document:{key:'d',platformId:'chatgpt',conversationId:'d'},snapshot:{turns:[turn]},obtainedTurns:[{turn,target:{documentKey:'d',...turn.identity},materialization:{assistantElement:root}}]} as unknown as ConversationSurfaceFrameV1;
 let listener: ((frame:ConversationSurfaceFrameV1)=>void)|undefined;
 const surface={readFrame:()=>frame,subscribeFrame:(fn:typeof listener)=>{listener=fn;return ()=>{};}} as ConversationSurfacePortV1;
 return {surface,root,frame,emit:()=>listener?.(frame)};
}
async function waitForSearchResults(root: ShadowRoot): Promise<void> {
 // Cold projection or concurrent test load can exhaust a search slice before results are committed.
 await vi.waitFor(()=>expect(root.querySelector('[role="dialog"]')?.getAttribute('aria-busy')).toBe('false'));
}
it('searches via input, previews through the directory and navigates by identity',async()=>{
 const f=fixture(),navigate=vi.fn(async()=>({ok:true} as any)),show=vi.fn(),hide=vi.fn(),reveal=vi.fn(()=>true);
 const ui=new ChatGPTConversationSearchController(f.surface,{navigate,cancelActive:vi.fn()},{showSearchPreview:show,hideSearchPreview:hide},{reveal});disposers.push(()=>ui.dispose());ui.open();
 const shadow=document.getElementById('aimd-conversation-search')!.shadowRoot!;const input=shadow.querySelector('input')!;
 input.value='matching';input.dispatchEvent(new Event('input'));
 await waitForSearchResults(shadow);
 const hit=shadow.querySelector<HTMLButtonElement>('.hit')!;expect(hit.textContent).toContain('Question');expect(hit.dataset.role).toBe('assistant');
 hit.dispatchEvent(new Event('pointerenter'));expect(show).toHaveBeenCalledWith('a',expect.anything());
 hit.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true}));hit.click();await vi.waitFor(()=>expect(reveal).toHaveBeenCalledOnce());expect(navigate).not.toHaveBeenCalled();
 await vi.waitFor(()=>expect(document.getElementById('aimd-conversation-search')).toBeNull());
});
it.each(['Enter', '.hit', '.close', '.backdrop'])('isolates the closing search event from ChatGPT (%s)', async action => {
    const f = fixture();
    const ui = new ChatGPTConversationSearchController(f.surface,
        { navigate: vi.fn(), cancelActive: vi.fn() },
        { showSearchPreview: vi.fn(), hideSearchPreview: vi.fn() }, { reveal: () => true });
    disposers.push(() => ui.dispose());
    ui.open();
    const shadow = document.getElementById('aimd-conversation-search')!.shadowRoot!;
    const input = shadow.querySelector('input')!;
    input.value = 'matching';
    input.dispatchEvent(new Event('input'));
    await waitForSearchResults(shadow);
    const leak = vi.fn();
    document.addEventListener('click', leak);
    document.addEventListener('keydown', leak);
    try {
        if (action === 'Enter') {
            input.dispatchEvent(new KeyboardEvent('keydown', { key: action, bubbles: true, composed: true, cancelable: true }));
        } else {
            const target = shadow.querySelector<HTMLElement>(action)!;
            target.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
            target.click();
        }
        expect(shadow.host.isConnected).toBe(false);
        expect(leak).not.toHaveBeenCalled();
    } finally {
        document.removeEventListener('click', leak);
        document.removeEventListener('keydown', leak);
    }
});
it('waits for composition and closes stale search on document change',async()=>{
 const f=fixture();const ui=new ChatGPTConversationSearchController(f.surface,{navigate:vi.fn(),cancelActive:vi.fn()},{showSearchPreview:vi.fn(),hideSearchPreview:vi.fn()});disposers.push(()=>ui.dispose());ui.open();
 const shadow=document.getElementById('aimd-conversation-search')!.shadowRoot!;const input=shadow.querySelector('input')!;
 input.dispatchEvent(new Event('compositionstart'));input.value='matching';input.dispatchEvent(new Event('input'));expect(shadow.querySelector('.hit')).toBeNull();input.dispatchEvent(new Event('compositionend'));
 await waitForSearchResults(shadow);expect(shadow.querySelector('.hit')).not.toBeNull();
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

it('tracks the page edge outside an open sidebar, or leaves a gap beside the reply', async () => {
    const f = fixture();
    const sidebar = document.createElement('aside'); document.body.append(sidebar);
    vi.spyOn(sidebar, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 240, width: 240, height: 900 } as DOMRect);
    let left = 480;
    vi.mocked(f.root.getBoundingClientRect).mockImplementation(() => ({ left, top: 40, bottom: 800, right: left + 600, width: 600, height: 760 } as DOMRect));
    const ui = new ChatGPTReplyOutlineController(f.surface); disposers.push(() => ui.dispose()); ui.init();
    const host = document.getElementById('aimd-reply-outline')!;
    const right = () => innerWidth - parseFloat(host.style.right);
    await vi.waitFor(() => expect(right()).toBe(240 + 16 + 32));
    ui.setSettings(true, 100, 'reply');
    await vi.waitFor(() => expect(right()).toBe(left - 32));
    ui.setSettings(true, 200, 'page');
    await vi.waitFor(() => expect(right()).toBe(240 + 16 + 64));
    left = 270; window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(host.hidden).toBe(true));
    sidebar.remove(); window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(right()).toBe(80));
    expect(host.hidden).toBe(false);
});

it('requires intent on hover and can expand on click without jumping on first click', async () => {
    const f = fixture();
    const jump = vi.fn(); f.root.querySelector('h2')!.scrollIntoView = jump;
    const ui = new ChatGPTReplyOutlineController(f.surface); disposers.push(() => ui.dispose()); ui.init();
    const host = document.getElementById('aimd-reply-outline')!;
    const nav = host.shadowRoot!.querySelector('nav')!;
    await vi.waitFor(() => expect(nav.querySelector('button')).toBeTruthy());
    const button = nav.querySelector('button')!;
    vi.useFakeTimers();
    try {
        nav.dispatchEvent(new MouseEvent('pointerenter'));
        vi.advanceTimersByTime(60);
        nav.dispatchEvent(new MouseEvent('pointerleave'));
        vi.advanceTimersByTime(500);
        expect(nav.dataset.open).not.toBe('1');
        nav.dispatchEvent(new MouseEvent('pointerenter'));
        vi.advanceTimersByTime(350);
        expect(nav.dataset.open).toBe('1');
        document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape',bubbles:true}));
        expect(nav.dataset.open).not.toBe('1');
        ui.setSettings(true, 100, 'page', 'click');
        nav.dispatchEvent(new MouseEvent('pointerenter'));
        vi.advanceTimersByTime(500);
        expect(nav.dataset.open).not.toBe('1');
        button.dispatchEvent(new MouseEvent('pointerdown', { bubbles:true }));
        button.focus(); button.click();
        expect(jump).not.toHaveBeenCalled();
        expect(nav.dataset.open).toBe('1');
        button.click();
        expect(jump).toHaveBeenCalledOnce();
        expect(nav.dataset.open).not.toBe('1');
        button.focus(); expect(nav.dataset.open).toBe('1');
        document.body.dispatchEvent(new MouseEvent('pointerdown', {bubbles:true}));
        expect(nav.dataset.open).not.toBe('1');
    } finally { vi.useRealTimers(); }
});

it('reserves the actual viewport height below the reply when wrapped headings expand', async () => {
    const f = fixture();
    const originalHeight = innerHeight;
    vi.stubGlobal('innerHeight', 800);
    vi.mocked(f.root.getBoundingClientRect).mockReturnValue({ left: 600, top: 300, bottom: 1400, right: 1200, width: 600, height: 1100 } as DOMRect);
    const ui = new ChatGPTReplyOutlineController(f.surface); disposers.push(() => ui.dispose());
    ui.setSettings(true, 200); ui.init();
    const host = document.getElementById('aimd-reply-outline')!;
    try {
        await vi.waitFor(() => expect(host.style.getPropertyValue('--_outline-height')).toBe('234px'));
    } finally {
        vi.stubGlobal('innerHeight', originalHeight);
    }
});

it('leaves the reply selectable when no safe gutter is available', async () => {
    const f=fixture(); const previous=innerWidth; vi.stubGlobal('innerWidth',390);
    vi.mocked(f.root.getBoundingClientRect).mockReturnValue({left:14,right:376,top:40,bottom:900,width:362,height:860} as DOMRect);
    const ui=new ChatGPTReplyOutlineController(f.surface);disposers.push(()=>ui.dispose());ui.init();
    try {
        const host=document.getElementById('aimd-reply-outline')!;
        await vi.waitFor(()=>expect(host.hidden).toBe(true));
    } finally { vi.stubGlobal('innerWidth',previous); }
});

it('keeps the reveal anchor stable when wrapping increases the outline height', async () => {
    const f=fixture();vi.mocked(f.root.getBoundingClientRect).mockReturnValue({left:300,top:-100,bottom:140,right:900,width:600,height:240} as DOMRect);
    const ui=new ChatGPTReplyOutlineController(f.surface);disposers.push(()=>ui.dispose());ui.init();
    const host=document.getElementById('aimd-reply-outline')!;
    await vi.waitFor(()=>expect(host.style.top).toBe('96px'));
    vi.spyOn(host.shadowRoot!.querySelector('nav')!,'getBoundingClientRect').mockReturnValue({height:400} as DOMRect);
    window.dispatchEvent(new Event('resize'));
    await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
    expect(host.style.top).toBe('96px');
});

it('retains the full heading hierarchy for indentation guides while keeping compact markers bounded', async () => {
 const f=fixture();
 f.root.insertAdjacentHTML('beforeend','<h4>Third level</h4><h6>Deep level</h6><h2>New section</h2>');
 (f.frame.obtainedTurns[0]!.turn as any).assistantMarkdown='## Overview\nText\n### Details\nText\n#### Third level\nText\n###### Deep level\nText\n## New section';
 const ui=new ChatGPTReplyOutlineController(f.surface);disposers.push(()=>ui.dispose());ui.init();
 const host=document.getElementById('aimd-reply-outline')!;
 await vi.waitFor(()=>expect(host.shadowRoot!.querySelectorAll('button')).toHaveLength(5));
 const buttons=Array.from(host.shadowRoot!.querySelectorAll<HTMLButtonElement>('button'));
 expect(buttons.map(b=>b.style.getPropertyValue('--depth'))).toEqual(['0','1','2','4','0']);
 expect(buttons.map(b=>b.style.getPropertyValue('--marker-depth'))).toEqual(['0','1','2','2','0']);
 expect(buttons[3]!.getAttribute('aria-label')).toBe('Deep level');
});

it('lists and navigates to individual matches in the question and reply', async()=>{
 const f=fixture();const user=document.createElement('p');user.textContent='CAPA question';document.body.append(user);
 const turn=f.frame.snapshot!.turns[0] as any;turn.userText='CAPA question';turn.assistantMarkdown='First CAPA then CAPA';f.root.innerHTML='<p>First CAPA then CAPA</p>';
 (f.frame.obtainedTurns[0]!.materialization as any).userElement=user;
 const navigate=vi.fn(async()=>({ok:true,phase:'already-mounted',resolvedBy:'identity'} as any));
 const reveal=vi.fn((_range:Range)=>true);
 const ui=new ChatGPTConversationSearchController(f.surface,{navigate,cancelActive:vi.fn()},{showSearchPreview:vi.fn(),hideSearchPreview:vi.fn()},{reveal});disposers.push(()=>ui.dispose());ui.open();
 const root=document.getElementById('aimd-conversation-search')!.shadowRoot!,input=root.querySelector('input')!;
 input.value='capa';input.dispatchEvent(new Event('input'));
 await waitForSearchResults(root);
 const rows=Array.from(root.querySelectorAll<HTMLButtonElement>('.hit'));expect(rows).toHaveLength(3);
 f.emit();expect(root.querySelectorAll('.hit')[2]).toBe(rows[2]);
 expect(rows.map(row=>row.dataset.role)).toEqual(['user','assistant','assistant']);
 expect(rows.map(row=>row.querySelector('mark')?.textContent)).toEqual(['CAPA','CAPA','CAPA']);
 rows[2]!.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,composed:true}));rows[2]!.click();
 await vi.waitFor(()=>expect(reveal).toHaveBeenCalledOnce());
 const range=reveal.mock.calls[0]![0] as Range;expect(range.toString()).toBe('CAPA');expect(range.startOffset).toBe(16);
 expect(navigate).not.toHaveBeenCalled();
 await vi.waitFor(()=>expect(document.getElementById('aimd-conversation-search')).toBeNull());
});

it('does not navigate to an unproven occurrence after the message changes', async()=>{
 const f=fixture();const turn=f.frame.snapshot!.turns[0] as any;turn.assistantMarkdown='alpha CAPA';f.root.innerHTML='<p>alpha CAPA</p>';
 const entry=f.frame.obtainedTurns[0] as any;const mounted=entry.materialization;entry.materialization=null;
 let finish!:(value:any)=>void;const navigate=vi.fn(()=>new Promise(resolve=>{finish=resolve;})),reveal=vi.fn(()=>true);
 const ui=new ChatGPTConversationSearchController(f.surface,{navigate,cancelActive:vi.fn()},{showSearchPreview:vi.fn(),hideSearchPreview:vi.fn()},{reveal});disposers.push(()=>ui.dispose());ui.open();
 const root=document.getElementById('aimd-conversation-search')!.shadowRoot!,input=root.querySelector('input')!;input.value='CAPA';input.dispatchEvent(new Event('input'));
 await waitForSearchResults(root);
 root.querySelector<HTMLButtonElement>('.hit')!.click();turn.assistantMarkdown='changed CAPA';entry.materialization=mounted;finish({ok:true});await Promise.resolve();await Promise.resolve();
 expect(reveal).not.toHaveBeenCalled();expect(root.querySelector('[role=status]')?.getAttribute('data-kind')).toBe('unavailable');expect(document.getElementById('aimd-conversation-search')).not.toBeNull();
});

it('cancels an earlier message navigation before revealing a mounted occurrence', async () => {
 const f=fixture();const turn=f.frame.snapshot!.turns[0] as any;
 turn.assistantMarkdown='before CAPA after';f.root.innerHTML='<p>before CAPA after</p>';
 const order:string[]=[];
 const cancelActive=vi.fn(()=>{order.push('cancel');});const navigate=vi.fn();
 const reveal=vi.fn((range:Range)=>{order.push('reveal');expect(range.toString()).toBe('CAPA');return true;});
 const ui=new ChatGPTConversationSearchController(f.surface,{navigate,cancelActive},{showSearchPreview:vi.fn(),hideSearchPreview:vi.fn()},{reveal});disposers.push(()=>ui.dispose());ui.open();
 const shadow=document.querySelector('#aimd-conversation-search')!.shadowRoot!;const input=shadow.querySelector('input')!;
 input.value='capa';input.dispatchEvent(new Event('input'));
 await waitForSearchResults(shadow);
 const hit=shadow.querySelector<HTMLButtonElement>('.hit')!;
 hit.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,composed:true}));hit.click();
 await vi.waitFor(()=>expect(reveal).toHaveBeenCalledOnce());
 expect(cancelActive).toHaveBeenCalledOnce();expect(navigate).not.toHaveBeenCalled();expect(order).toEqual(['cancel','reveal']);
 expect(document.querySelector('#aimd-conversation-search')).toBeNull();
});

it('materializes an unmounted reply through the coordinator before revealing the selected occurrence', async () => {
 const f=fixture();const turn=f.frame.snapshot!.turns[0] as any;
 turn.assistantMarkdown='first CAPA then CAPA';f.root.innerHTML='<p>first CAPA then CAPA</p>';
 const entry=f.frame.obtainedTurns[0] as any;const mounted=entry.materialization;entry.materialization=null;
 let finish!:(value:any)=>void;const navigate=vi.fn(()=>new Promise(resolve=>{finish=resolve;}));const cancelActive=vi.fn();const reveal=vi.fn((_range:Range)=>true);
 const ui=new ChatGPTConversationSearchController(f.surface,{navigate,cancelActive},{showSearchPreview:vi.fn(),hideSearchPreview:vi.fn()},{reveal});disposers.push(()=>ui.dispose());ui.open();
 const shadow=document.querySelector('#aimd-conversation-search')!.shadowRoot!;const input=shadow.querySelector('input')!;
 input.value='CAPA';input.dispatchEvent(new Event('input'));
 await waitForSearchResults(shadow);
 const hit=shadow.querySelectorAll<HTMLButtonElement>('.hit')[1]!;
 hit.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,composed:true}));hit.click();
 expect(navigate).toHaveBeenCalledWith(expect.objectContaining({position:3,roundId:'t',userMessageId:'u',assistantMessageId:'a',documentKey:'d'}),expect.objectContaining({signal:expect.any(AbortSignal)}));
 expect(shadow.querySelector('[role="dialog"]')?.getAttribute('aria-busy')).toBe('true');expect(reveal).not.toHaveBeenCalled();
 entry.materialization=mounted;finish({ok:true});
 await vi.waitFor(()=>expect(reveal).toHaveBeenCalledOnce());
 const range=reveal.mock.calls[0]![0];expect(range.toString()).toBe('CAPA');expect(range.startOffset).toBe(16);
 expect(cancelActive).not.toHaveBeenCalled();expect(document.querySelector('#aimd-conversation-search')).toBeNull();
});

it('does not reveal a replaced turn after the coordinator resolves the old target', async () => {
 const f=fixture();const turn=f.frame.snapshot!.turns[0] as any;
 turn.assistantMarkdown='alpha CAPA omega';f.root.innerHTML='<p>alpha CAPA omega</p>';
 const entry=f.frame.obtainedTurns[0] as any;entry.materialization=null;
 let finish!:(value:any)=>void;const navigate=vi.fn(()=>new Promise(resolve=>{finish=resolve;}));const reveal=vi.fn(()=>true);
 const ui=new ChatGPTConversationSearchController(f.surface,{navigate,cancelActive:vi.fn()},{showSearchPreview:vi.fn(),hideSearchPreview:vi.fn()},{reveal});disposers.push(()=>ui.dispose());ui.open();
 const shadow=document.querySelector('#aimd-conversation-search')!.shadowRoot!;const input=shadow.querySelector('input')!;
 input.value='CAPA';input.dispatchEvent(new Event('input'));await waitForSearchResults(shadow);shadow.querySelector<HTMLButtonElement>('.hit')!.click();
 (f.frame as any).obtainedTurns=[{...entry,turn:{...turn,identity:{...turn.identity,turnId:'replacement'}},materialization:{assistantElement:f.root}}];
 finish({ok:true});await vi.waitFor(()=>expect(shadow.querySelector('[role="status"]')?.getAttribute('data-kind')).toBe('unavailable'));
 expect(reveal).not.toHaveBeenCalled();expect(document.querySelector('#aimd-conversation-search')).not.toBeNull();
});

it('abandons a pending hit when the query changes before navigation completes', async () => {
 const f=fixture();const turn=f.frame.snapshot!.turns[0] as any;
 turn.assistantMarkdown='CAPA then BETA';f.root.innerHTML='<p>CAPA then BETA</p>';
 const entry=f.frame.obtainedTurns[0] as any;const mounted=entry.materialization;entry.materialization=null;
 let finish!:(value:any)=>void;const navigate=vi.fn(()=>new Promise(resolve=>{finish=resolve;}));const reveal=vi.fn(()=>true);
 const ui=new ChatGPTConversationSearchController(f.surface,{navigate,cancelActive:vi.fn()},{showSearchPreview:vi.fn(),hideSearchPreview:vi.fn()},{reveal});disposers.push(()=>ui.dispose());ui.open();
 const shadow=document.querySelector('#aimd-conversation-search')!.shadowRoot!;const input=shadow.querySelector('input')!;
 input.value='CAPA';input.dispatchEvent(new Event('input'));await waitForSearchResults(shadow);shadow.querySelector<HTMLButtonElement>('.hit')!.click();
 const signal=navigate.mock.calls[0]![1].signal as AbortSignal;
 input.value='BETA';input.dispatchEvent(new Event('input'));expect(signal.aborted).toBe(true);
 entry.materialization=mounted;finish({ok:true});await Promise.resolve();await Promise.resolve();
 await waitForSearchResults(shadow);
 expect(reveal).not.toHaveBeenCalled();expect(shadow.querySelector('.hit mark')?.textContent).toBe('BETA');
 expect(shadow.querySelector('[role="dialog"]')?.getAttribute('aria-busy')).toBe('false');
});

it('does not scroll when a mounted occurrence no longer matches the captured context', async () => {
 const f=fixture();const turn=f.frame.snapshot!.turns[0] as any;
 turn.assistantMarkdown='alpha CAPA omega';f.root.innerHTML='<p>alpha CAPA changed</p>';
 const reveal=vi.fn(()=>true),cancelActive=vi.fn();
 const ui=new ChatGPTConversationSearchController(f.surface,{navigate:vi.fn(),cancelActive},{showSearchPreview:vi.fn(),hideSearchPreview:vi.fn()},{reveal});disposers.push(()=>ui.dispose());ui.open();
 const shadow=document.querySelector('#aimd-conversation-search')!.shadowRoot!;const input=shadow.querySelector('input')!;
 input.value='CAPA';input.dispatchEvent(new Event('input'));await waitForSearchResults(shadow);shadow.querySelector<HTMLButtonElement>('.hit')!.click();
 await vi.waitFor(()=>expect(shadow.querySelector('[role="status"]')?.getAttribute('data-kind')).toBe('unavailable'));
 expect(cancelActive).toHaveBeenCalledOnce();expect(reveal).not.toHaveBeenCalled();
});

it('materializes the matching user message before revealing a question occurrence', async () => {
 const f=fixture();const turn=f.frame.snapshot!.turns[0] as any;
 turn.userText='question CAPA end';turn.assistantMarkdown='a response without the term';
 const user=document.createElement('article');user.innerHTML='<p>question CAPA end</p>';document.body.append(user);
 const entry=f.frame.obtainedTurns[0] as any;entry.materialization=null;
 const reveal=vi.fn((_range:Range)=>true);
 const navigate=vi.fn(async()=>{entry.materialization={assistantElement:f.root,userElement:user};return {ok:true,phase:'hydrated',resolvedBy:'identity'} as any;});
 const ui=new ChatGPTConversationSearchController(f.surface,{navigate,cancelActive:vi.fn()},{showSearchPreview:vi.fn(),hideSearchPreview:vi.fn()},{reveal});disposers.push(()=>ui.dispose());ui.open();
 const shadow=document.querySelector('#aimd-conversation-search')!.shadowRoot!;const input=shadow.querySelector('input')!;
 input.value='CAPA';input.dispatchEvent(new Event('input'));await waitForSearchResults(shadow);const hit=shadow.querySelector<HTMLButtonElement>('.hit')!;
 expect(hit.dataset.role).toBe('user');hit.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,composed:true}));hit.click();
 await vi.waitFor(()=>expect(reveal).toHaveBeenCalledOnce());
 const range=reveal.mock.calls[0]![0];expect(user.contains(range.startContainer)).toBe(true);expect(range.toString()).toBe('CAPA');
 expect(navigate).toHaveBeenCalledOnce();expect(document.querySelector('#aimd-conversation-search')).toBeNull();
});

it.each(['unrelated', 'target', 'branch'] as const)('handles %s changes while locating a duplicate in virtualized history', async change => {
    const f = fixture();
    const turn = f.frame.snapshot!.turns[0]!;
    const text = 'Start CAPA then CAPA end';
    const active = { ...turn, assistantMarkdown: text };
    const entry = { ...f.frame.obtainedTurns[0], turn: active };
    f.root.innerHTML = '<p>' + text + '</p>';
    Object.assign(f.frame, {
        projectionId: 'original', snapshot: { turns: [active], contentToken: 'first' },
        obtainedTurns: [{ ...entry, materialization: null }],
    });
    let finish!: (result: any) => void;
    const navigate = vi.fn((_target: unknown, _options?: { signal?: AbortSignal }) => new Promise<any>(resolve => { finish = resolve; }));
    const reveal = vi.fn((_range: Range) => true);
    const ui = new ChatGPTConversationSearchController(f.surface, { navigate, cancelActive: vi.fn() },
        { showSearchPreview: vi.fn(), hideSearchPreview: vi.fn() }, { reveal });
    disposers.push(() => ui.dispose());
    ui.open();
    const shadow = document.getElementById('aimd-conversation-search')!.shadowRoot!;
    const input = shadow.querySelector('input')!;
    input.value = 'CAPA';
    input.dispatchEvent(new Event('input'));
    await waitForSearchResults(shadow);
    const hit = shadow.querySelectorAll<HTMLButtonElement>('.hit')[1]!;
    hit.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
    hit.click();
    const signal = navigate.mock.calls[0]![1]!.signal!;
    const updated = { ...active, ordinal: 4, assistantMarkdown: change === 'target' ? 'A different answer' : text };
    const older = { ...turn, identity: { turnId: 'older', userMessageId: 'u0', assistantMessageId: 'a0' } };
    Object.assign(f.frame, {
        projectionId: change === 'branch' ? 'other' : 'original',
        snapshot: { turns: [older, updated], contentToken: 'more-history' },
        obtainedTurns: [{ ...entry, turn: updated }],
    });
    f.emit();
    expect(signal.aborted).toBe(change !== 'unrelated');
    finish({ ok: true });
    await Promise.resolve();
    if (change === 'unrelated') {
        expect(reveal).toHaveBeenCalledOnce();
        expect(reveal.mock.calls[0]![0].startOffset).toBe(text.lastIndexOf('CAPA'));
    } else {
        expect(reveal).not.toHaveBeenCalled();
        expect(shadow.host.isConnected).toBe(true);
    }
});
