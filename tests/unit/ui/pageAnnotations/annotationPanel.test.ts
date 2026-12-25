import * as markdownRenderer from '@/services/renderer/renderMarkdown';
import * as i18n from '@/ui/content/components/i18n';
import { afterEach, expect, it, vi } from 'vitest';
import { AnnotationPanel, clampAnnotationPanelGeometry } from '@/ui/content/pageAnnotations/AnnotationPanel';
import type { AnnotationPanelState } from '@/contracts/annotationPanel';
const panels: AnnotationPanel[]=[];
afterEach(()=>{panels.splice(0).forEach(p=>p.dispose());document.body.replaceChildren();vi.restoreAllMocks();});
function setup(load=async():Promise<AnnotationPanelState>=>({preferences:null,session:null})){
 const save=vi.fn(async()=>undefined),act=vi.fn(async()=>undefined),recolor=vi.fn(async()=>undefined);
 const panel=new AnnotationPanel({act,recolor,retry:async()=>undefined},{load,save},async()=>markdown=>markdownRenderer.renderMarkdownToSanitizedHtml(markdown,{softBreaks:true,highlightCode:true}));panels.push(panel);panel.init();
 panel.update({documentKey:'a',failed:false,items:[{id:'h',kind:'blue',quote:'<img src=x onerror=alert(1)>',comment:'',position:1,updatedAt:1},{id:'n',kind:'notes',quote:'quote',comment:'my note',position:2,updatedAt:2}]});
 return {panel,save,act,recolor};
}
it('shows only highlights and never includes notes in counts or filters',()=>{
 const {panel}=setup();panel.open();const root=document.querySelector('#aimd-annotation-panel')!.shadowRoot!;
 expect(root.textContent).toMatch(/header strong\s*\{[^}]*font-size:\s*var\(--aimd-text-base\)/);
 expect(root.textContent).toMatch(/\.filters button\s*\{[^}]*font-size:\s*var\(--aimd-text-sm\)/);
 expect(root.querySelectorAll('article')).toHaveLength(1);expect(root.querySelector('img')).toBeNull();
 expect(root.querySelector('[data-filter="notes"]')).toBeNull();expect(root.querySelector('.count')!.textContent).toBe('1');
 expect(root.querySelector('.items')!.textContent).not.toContain('my note');
 root.querySelector<HTMLButtonElement>('[data-filter="blue"]')!.click();expect(root.querySelectorAll('article')).toHaveLength(1);
 panel.close();panel.open();expect(root.querySelectorAll('article')).toHaveLength(1);
 panel.update({documentKey:'b',items:[],failed:false});expect(root.querySelectorAll('article')).toHaveLength(0);
});
it('does not reopen after a late preference read when the user closed the panel',async()=>{
 let complete!:(s:AnnotationPanelState)=>void;const {panel}=setup(()=>new Promise(r=>{complete=r;}));panel.open();panel.close();complete({preferences:null,session:{open:true,documentKey:'a',filters:[]}});await Promise.resolve();expect(panel.isOpen()).toBe(false);
});
it('routes a real pointer click using the original document identity and preserves text on failure',async()=>{
 const {panel,act}=setup();panel.open();const root=document.querySelector('#aimd-annotation-panel')!.shadowRoot!;
 act.mockRejectedValueOnce(new Error('failed'));
 root.querySelector<HTMLButtonElement>('article [data-action=more]')!.click();
 const locate=root.querySelector<HTMLButtonElement>('article .actions button:first-child')!;
 locate.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,composed:true}));locate.click();await vi.waitFor(()=>expect(act).toHaveBeenCalledWith('locate','h','a'));
 expect(root.querySelectorAll('article')).toHaveLength(1);
});
it('clamps restored sizes to half the visual viewport and keeps the header reachable',()=>{
 for(const width of [390,800,1440]){const r=clampAnnotationPanelGeometry({left:5000,top:-100,width:900,height:2000},{left:12,top:20,width,height:600});expect(r.width).toBeLessThanOrEqual(width/2);expect(r.left).toBeGreaterThanOrEqual(12);expect(r.left+r.width).toBeLessThanOrEqual(12+width);expect(r.top).toBeGreaterThanOrEqual(20);expect(r.top+r.height).toBeLessThanOrEqual(620);}
});

it('refreshes an appended source array without depending on its object identity', () => {
 const {panel}=setup(); panel.open();
 const snapshot={documentKey:'a',failed:false,items:[{id:'first',kind:'blue' as const,quote:'first',comment:'',position:1,updatedAt:1}]};
 panel.update(snapshot);snapshot.items.push({id:'second',kind:'blue',quote:'second',comment:'',position:2,updatedAt:2});panel.update(snapshot);
 expect(document.querySelector('#aimd-annotation-panel')!.shadowRoot!.querySelectorAll('article')).toHaveLength(2);
});

it('reserves reading space instead of collapsing a narrow panel to its filter bar', () => {
 const rect=clampAnnotationPanelGeometry({left:10,top:10,width:150,height:50},{left:0,top:0,width:390,height:844});
 expect(rect.width).toBe(195);expect(rect.height).toBeGreaterThanOrEqual(400);
});

it('keeps item actions hidden until the top-right button opens them, and Escape returns focus', () => {
 const {panel}=setup();panel.open();const root=document.querySelector('#aimd-annotation-panel')!.shadowRoot!;
 panel.update({documentKey:'a',failed:false,items:[{id:'h',kind:'blue',quote:'first',comment:'',position:1,updatedAt:1},{id:'h2',kind:'red',quote:'second',comment:'',position:2,updatedAt:2}]});
 const cards=root.querySelectorAll('article');const trigger=cards[0]!.querySelector<HTMLButtonElement>('[data-action=more]')!;
 const actions=cards[0]!.querySelector<HTMLElement>('.actions')!;
 const reveal=vi.fn();actions.scrollIntoView=reveal;
 expect(actions.hidden).toBe(true);trigger.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,composed:true}));trigger.click();
 expect(actions.hidden).toBe(false);expect(trigger.getAttribute('aria-expanded')).toBe('true');expect(reveal).toHaveBeenCalledWith({block:'nearest',inline:'nearest',behavior:'auto'});
 const second=cards[1]!.querySelector<HTMLButtonElement>('[data-action=more]')!;second.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,composed:true}));expect(actions.hidden).toBe(false);second.click();
 expect(actions.hidden).toBe(true);expect(cards[1]!.querySelector<HTMLElement>('.actions')!.hidden).toBe(false);
 second.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,composed:true}));
 expect(panel.isOpen()).toBe(true);expect(cards[1]!.querySelector<HTMLElement>('.actions')!.hidden).toBe(true);expect(root.activeElement).toBe(second);
 trigger.click();document.body.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,composed:true}));expect(actions.hidden).toBe(true);expect(panel.isOpen()).toBe(true);
});

it('routes highlight deletion through the item menu', async () => {
 const {panel,act}=setup();panel.open();const root=document.querySelector('#aimd-annotation-panel')!.shadowRoot!;
 const card=root.querySelector('article')!;card.querySelector<HTMLButtonElement>('[data-action=more]')!.click();
 const remove=card.querySelectorAll<HTMLButtonElement>('.actions > button');remove[remove.length-1]!.click();
 await vi.waitFor(()=>expect(act).toHaveBeenCalledWith('delete','h','a'));
});

function geometryHost() {
 const host=document.querySelector<HTMLElement>('#aimd-annotation-panel')!;
 vi.spyOn(host,'getBoundingClientRect').mockImplementation(()=>({left:parseFloat(host.style.left),top:parseFloat(host.style.top),width:parseFloat(host.style.width),height:parseFloat(host.style.height)}) as DOMRect);
 return host;
}
it('resizes from the bottom left while keeping the opposite edge fixed, including at the limit',()=>{
 const {panel}=setup();panel.open();const host=geometryHost(),root=host.shadowRoot!;
 const handle=root.querySelector<HTMLButtonElement>('[data-action="resize-left"]');expect(handle).not.toBeNull();
 const right=parseFloat(host.style.left)+parseFloat(host.style.width);
 handle!.dispatchEvent(new MouseEvent('pointerdown',{button:0,clientX:600,clientY:300,bubbles:true}));
 document.dispatchEvent(new MouseEvent('pointermove',{clientX:100,clientY:400}));document.dispatchEvent(new MouseEvent('pointerup'));
 expect(parseFloat(host.style.width)).toBe(innerWidth/2);
 expect(parseFloat(host.style.left)+parseFloat(host.style.width)).toBeCloseTo(right);
});
it('docks from the header, scales with the viewport, restores floating geometry and releases the page',()=>{
 const {panel}=setup();panel.open();const host=geometryHost(),root=host.shadowRoot!;
 const before=host.style.cssText;
 const dock=root.querySelector<HTMLButtonElement>('[data-action="dock"]');expect(dock).not.toBeNull();
 dock!.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,composed:true}));dock!.click();
 expect(host.dataset.mode).toBe('docked');expect(parseFloat(host.style.left)+parseFloat(host.style.width)).toBe(innerWidth);
 expect(parseFloat(host.style.top)).toBe(0);expect(parseFloat(host.style.height)).toBe(innerHeight);
 const ratio=parseFloat(host.style.width)/innerWidth;
 vi.spyOn(window,'innerWidth','get').mockReturnValue(800);window.dispatchEvent(new Event('resize'));
 expect(parseFloat(host.style.width)).toBeCloseTo(Math.max(280,800*ratio));expect(parseFloat(host.style.width)).toBeLessThanOrEqual(400);
 dock!.click();expect(host.dataset.mode).toBe('floating');
 vi.restoreAllMocks();window.dispatchEvent(new Event('resize'));expect(host.style.cssText).toBe(before);
});

it('keeps dock sizing independent, honors lock and persists a valid layout',async()=>{
 const {panel,save}=setup();panel.open();const host=geometryHost(),root=host.shadowRoot!;
 root.querySelector<HTMLButtonElement>('[data-action="dock"]')!.click();
 const divider=root.querySelector<HTMLButtonElement>('[data-action="dock-resize"]')!;
 const width=parseFloat(host.style.width);
 divider.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));expect(parseFloat(host.style.width)).toBe(width+8);
 root.querySelector<HTMLButtonElement>('[data-action="lock"]')!.click();
 divider.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));expect(parseFloat(host.style.width)).toBe(width+8);expect(divider.disabled).toBe(true);
 await vi.waitFor(()=>expect(save).toHaveBeenLastCalledWith(expect.objectContaining({preferences:expect.objectContaining({mode:'docked',locked:true,dockWidth:(width+8)/innerWidth})})));
 panel.close();panel.open();expect(parseFloat(host.style.width)).toBe(width+8);
});

it('renders the entire saved selection with formatting and no folding controls',async()=>{
 const {panel}=setup();panel.open();
 const markdown='## Heading\n\n**Bold** and *emphasis*\n\n- first\n- last\n\n'+('Full paragraph.\n\n'.repeat(12))+'END';
 panel.update({documentKey:'a',failed:false,items:[{id:'full',kind:'blue',quote:'fallback',sourceMarkdown:markdown,comment:'',position:1,updatedAt:1}]});
 const root=document.querySelector('#aimd-annotation-panel')!.shadowRoot!;
 await vi.waitFor(()=>expect(root.querySelector('.quote h2')?.textContent).toBe('Heading'));
 expect(root.querySelector('.quote strong')?.textContent).toBe('Bold');
 expect(root.querySelectorAll('.quote li')).toHaveLength(2);
 expect(root.querySelector('.quote')?.textContent).toContain('END');
 expect(root.querySelector('[data-folded]')).toBeNull();
 expect(root.textContent).not.toContain('-webkit-line-clamp');
});

it('sanitizes rendered selections and renders formulas instead of literal TeX',async()=>{
 const {panel}=setup();panel.open();
 panel.update({documentKey:'a',failed:false,items:[{id:'math',kind:'blue',quote:'fallback',sourceMarkdown:'$x^2$\n\n<script>alert(1)</script>\n\n[unsafe](javascript:alert(1))',comment:'',position:1,updatedAt:1}]});
 const root=document.querySelector('#aimd-annotation-panel')!.shadowRoot!;
 await vi.waitFor(()=>expect(root.querySelector('.quote .katex')).not.toBeNull());
 expect(root.querySelector('.quote script')).toBeNull();
 expect(root.querySelector('.quote a[href^="javascript:"]')).toBeNull();
});

it('keeps every item readable when one rich-content render fails',async()=>{
 const {panel}=setup();panel.open();
 vi.spyOn(markdownRenderer,'renderMarkdownToSanitizedHtml').mockImplementationOnce(()=>{throw new Error('render failed');});
 expect(()=>panel.update({documentKey:'a',failed:false,items:[
 {id:'broken',kind:'blue',quote:'Complete fallback text',sourceMarkdown:'**fallback**',comment:'',position:1,updatedAt:1},
 {id:'next',kind:'yellow',quote:'next',sourceMarkdown:'**Next item**',comment:'',position:2,updatedAt:1}
 ]})).not.toThrow();
 const root=document.querySelector('#aimd-annotation-panel')!.shadowRoot!;
 await vi.waitFor(()=>expect(root.querySelectorAll('article')).toHaveLength(2));
 expect(root.querySelector('.quote')?.textContent).toBe('Complete fallback text');
 expect(root.querySelector('.quote strong')?.textContent).toBe('Next item');
});

it('keeps successful filtering quiet but explains an empty result',()=>{
 const {panel}=setup();panel.open();const root=document.querySelector('#aimd-annotation-panel')!.shadowRoot!;
 root.querySelector<HTMLButtonElement>('[data-filter="blue"]')!.click();expect(root.querySelector('.status')?.textContent).toBe('');
 root.querySelector<HTMLButtonElement>('[data-filter="blue"]')!.click();root.querySelector<HTMLButtonElement>('[data-filter="red"]')!.click();expect(root.querySelector('.status')?.textContent).not.toBe('');
});

it('temporarily floats on narrow windows, releases page space and restores docking when widened',()=>{
 const widths:number[]=[];
 const panel=new AnnotationPanel({act:async()=>undefined,recolor:async()=>undefined,retry:async()=>undefined,dockWidthChanged:width=>widths.push(width)}, {load:async()=>({preferences:null,session:null}),save:async()=>undefined});
 panels.push(panel);panel.init();panel.open();const host=geometryHost();const root=host.shadowRoot!;
 root.querySelector<HTMLButtonElement>('[data-action="dock"]')!.click();
 const dockWidth=parseFloat(host.style.width);
 expect(host.dataset.mode).toBe('docked');
 vi.spyOn(window,'innerWidth','get').mockReturnValue(700);window.dispatchEvent(new Event('resize'));
 expect(host.dataset.mode).toBe('floating');expect(widths.at(-1)).toBe(0);
 const left=parseFloat(host.style.left);
 root.querySelector('header')!.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));
 expect(parseFloat(host.style.left)).toBeLessThan(left);
 vi.restoreAllMocks();window.dispatchEvent(new Event('resize'));
 expect(host.dataset.mode).toBe('docked');expect(parseFloat(host.style.width)).toBeCloseTo(dockWidth);
});

it('loads rich rendering only through the panel trigger and commits the complete formatted content once ready', async () => {
 let finish!: (render: (markdown: string) => string) => void;
 const loadRenderer=vi.fn(()=>new Promise<(markdown: string) => string>(resolve=>{finish=resolve;}));
 const panel=new AnnotationPanel({act:async()=>undefined,recolor:async()=>undefined,retry:async()=>undefined},
  {load:async()=>({preferences:null,session:null}),save:async()=>undefined},loadRenderer);
 panels.push(panel);panel.init();
 panel.update({documentKey:'a',failed:false,items:[{id:'h',kind:'blue',quote:'fallback',sourceMarkdown:'**Full selection**',comment:'',position:1,updatedAt:1}]});
 expect(loadRenderer).not.toHaveBeenCalled();
 const trigger=document.createElement('button');trigger.addEventListener('click',()=>panel.toggle());document.body.append(trigger);
 trigger.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,composed:true}));trigger.click();
 expect(loadRenderer).toHaveBeenCalledOnce();expect(panel.isOpen()).toBe(false);
 expect(document.querySelector('#aimd-annotation-panel')).toBeNull();
 finish(markdown=>markdownRenderer.renderMarkdownToSanitizedHtml(markdown,{softBreaks:true,highlightCode:true}));
 await vi.waitFor(()=>expect(panel.isOpen()).toBe(true));
 expect(document.querySelector('#aimd-annotation-panel')!.shadowRoot!.querySelector('.quote strong')?.textContent).toBe('Full selection');
});

it.each(['close','toggle','dispose'] as const)('does not show a delayed rich panel after %s', async action => {
 let finish!: (render: (markdown: string) => string) => void;
 const panel=new AnnotationPanel({act:async()=>undefined,recolor:async()=>undefined,retry:async()=>undefined},
  {load:async()=>({preferences:null,session:null}),save:async()=>undefined},()=>new Promise(resolve=>{finish=resolve;}));
 panels.push(panel);panel.init();panel.update({documentKey:'a',failed:false,items:[{id:'h',kind:'blue',quote:'fallback',sourceMarkdown:'**Old**',comment:'',position:1,updatedAt:1}]});
 panel.open();panel[action]();finish(()=>'<strong>Old</strong>');await new Promise(resolve=>setTimeout(resolve,0));
 expect(panel.isOpen()).toBe(false);expect(document.querySelector('#aimd-annotation-panel')).toBeNull();
});

it('reuses unchanged rich cards across recoloring, filtering and reopening without reparsing or losing focus', async () => {
 const {panel}=setup();panel.open();
 const render=vi.spyOn(markdownRenderer,'renderMarkdownToSanitizedHtml');
 const items=[{id:'one',kind:'blue' as const,quote:'first',sourceMarkdown:'**First**',comment:'',position:1,updatedAt:1},
  {id:'two',kind:'red' as const,quote:'second',sourceMarkdown:'**Second**',comment:'',position:2,updatedAt:2}];
 panel.update({documentKey:'a',failed:false,items});
 const root=document.querySelector('#aimd-annotation-panel')!.shadowRoot!;
 await vi.waitFor(()=>expect(root.querySelectorAll('.quote strong')).toHaveLength(2));
 const first=root.querySelector('article[data-id="one"]')!, second=root.querySelector('article[data-id="two"]')!;
 const trigger=second.querySelector<HTMLButtonElement>('[data-action="more"]')!;trigger.focus();
 const scroll=root.querySelector<HTMLElement>('.items')!;scroll.scrollTop=123;
 const before=render.mock.calls.length;
 panel.update({documentKey:'a',failed:false,items:[{...items[0]!,kind:'yellow',updatedAt:3},items[1]!]});
 expect(root.querySelector('article[data-id="one"]')).toBe(first);expect(root.querySelector('article[data-id="two"]')).toBe(second);
 expect(root.activeElement).toBe(trigger);expect(scroll.scrollTop).toBe(123);expect(render).toHaveBeenCalledTimes(before);
 root.querySelector<HTMLButtonElement>('[data-filter="red"]')!.click();root.querySelector<HTMLButtonElement>('[data-filter="all"]')!.click();
 panel.close();panel.open();expect(root.querySelector('article[data-id="one"]')).toBe(first);expect(render).toHaveBeenCalledTimes(before);
});

it('uses the latest document and content when a saved-open renderer finishes loading', async () => {
 let finish!: (render: (markdown: string) => string) => void;
 const render=vi.fn((markdown:string)=>`<strong>${markdown}</strong>`);
 const panel=new AnnotationPanel({act:async()=>undefined,recolor:async()=>undefined,retry:async()=>undefined},
  {load:async()=>({preferences:null,session:{open:true,documentKey:'a',filters:[]}}),save:async()=>undefined},()=>new Promise(resolve=>{finish=resolve;}));
 panels.push(panel);
 const item={id:'h',kind:'blue' as const,quote:'fallback',sourceMarkdown:'Old',comment:'',position:1,updatedAt:1};
 panel.update({documentKey:'a',failed:false,items:[item]});panel.init();
 await vi.waitFor(()=>expect(finish).toBeTypeOf('function'));
 panel.update({documentKey:'b',failed:false,items:[{...item,sourceMarkdown:'Current',updatedAt:2}]});
 finish(render);await vi.waitFor(()=>expect(panel.isOpen()).toBe(true));
 expect(render).toHaveBeenCalledOnce();expect(render).toHaveBeenCalledWith('Current');
 expect(document.querySelector('#aimd-annotation-panel')!.shadowRoot!.querySelector('.quote strong')?.textContent).toBe('Current');
});

it('shows the complete fallback only after renderer loading fails and retries on reopening', async () => {
 const loadRenderer=vi.fn().mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce((markdown:string)=>`<strong>${markdown}</strong>`);
 const panel=new AnnotationPanel({act:async()=>undefined,recolor:async()=>undefined,retry:async()=>undefined},
  {load:async()=>({preferences:null,session:null}),save:async()=>undefined},loadRenderer);
 panels.push(panel);panel.init();panel.update({documentKey:'a',failed:false,items:[{id:'h',kind:'blue',quote:'Complete fallback',sourceMarkdown:'Complete rich',comment:'',position:1,updatedAt:1}]});
 panel.open();expect(panel.isOpen()).toBe(false);await vi.waitFor(()=>expect(panel.isOpen()).toBe(true));
 const root=document.querySelector('#aimd-annotation-panel')!.shadowRoot!;
 expect(root.querySelector('.quote')?.textContent).toBe('Complete fallback');
 panel.close();panel.open();await vi.waitFor(()=>expect(root.querySelector('.quote strong')?.textContent).toBe('Complete rich'));
 expect(loadRenderer).toHaveBeenCalledTimes(2);
});

it('recolors through a real item-menu pointer click without rebuilding its formatted selection', async () => {
 const {panel,recolor}=setup();
 const item={id:'h',kind:'blue' as const,quote:'fallback',sourceMarkdown:'**Same selection**',comment:'',position:1,updatedAt:1};
 panel.update({documentKey:'a',failed:false,items:[item]});panel.open();
 await vi.waitFor(()=>expect(panel.isOpen()).toBe(true));
 const root=document.querySelector('#aimd-annotation-panel')!.shadowRoot!, card=root.querySelector('article')!, quote=card.querySelector('.quote')!;
 recolor.mockImplementationOnce(async()=>{panel.update({documentKey:'a',failed:false,items:[{...item,kind:'red',updatedAt:2}]});});
 const more=card.querySelector<HTMLButtonElement>('[data-action="more"]')!;
 more.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,composed:true}));more.click();
 const red=card.querySelector<HTMLButtonElement>('.aimd-highlight-swatch[data-color="red"]')!;
 red.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,composed:true}));red.click();
 await vi.waitFor(()=>expect(recolor).toHaveBeenCalledWith('h','red','a'));
 expect(root.querySelector('article')).toBe(card);expect(card.querySelector('.quote')).toBe(quote);
 expect(card.querySelector('.quote strong')?.textContent).toBe('Same selection');expect(card.getAttribute('data-color')).toBe('red');
 expect(red.getAttribute('aria-pressed')).toBe('true');expect(card.querySelector<HTMLElement>('.actions')!.hidden).toBe(true);
});

it('uses current locale labels when the first rich panel is still loading', async () => {
 let notifyLocale!: () => void, finish!: (render: (markdown: string) => string) => void;
 let locale='en';
 vi.spyOn(i18n,'subscribeLocaleChange').mockImplementation(listener=>{notifyLocale=()=>listener('zh_CN');return()=>undefined;});
 vi.spyOn(i18n,'t').mockImplementation(key=>`${locale}:${key}`);
 const render=vi.fn((markdown:string)=>`<strong>${markdown}</strong>`);
 const panel=new AnnotationPanel({act:async()=>undefined,recolor:async()=>undefined,retry:async()=>undefined},
  {load:async()=>({preferences:null,session:null}),save:async()=>undefined},()=>new Promise(resolve=>{finish=resolve;}));
 panels.push(panel);panel.init();panel.update({documentKey:'a',failed:false,items:[{id:'h',kind:'blue',quote:'fallback',sourceMarkdown:'Complete',comment:'',position:1,updatedAt:1}]});
 panel.open();locale='zh';notifyLocale();finish(render);await vi.waitFor(()=>expect(panel.isOpen()).toBe(true));
 const root=document.querySelector('#aimd-annotation-panel')!.shadowRoot!;
 expect(root.querySelector('header strong')?.textContent).toBe('zh:annotationPanelTitle');
 expect(root.querySelector('[data-action="more"]')?.getAttribute('aria-label')).toBe('zh:annotationPanelMoreActions');
 expect(render).toHaveBeenCalledOnce();
});
