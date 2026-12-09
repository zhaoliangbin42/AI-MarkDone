import { beforeEach, expect, it, vi } from 'vitest';
import { isExtRequest, type ExtRequest } from '@/contracts/protocol';
let local:Record<string,unknown>,session:Record<string,unknown>;
const area=(store:()=>Record<string,unknown>)=>({get:async(key:string)=>({[key]:store()[key]}),set:async(p:object)=>Object.assign(store(),structuredClone(p)),remove:async(key:string)=>{delete store()[key];}});
beforeEach(()=>{vi.resetModules();local={keep:'untouched'};session={};vi.stubGlobal('browser',{runtime:{getManifest:()=>({manifest_version:3})},storage:{local:area(()=>local),session:area(()=>session)}});});
const prefs={version:1,x:.7,y:.1,width:.3,height:.6,locked:true};
const req=(type:string,payload?:unknown)=>({v:1,id:'panel-state',type,...(payload?{payload}:{})}) as ExtRequest;
const sender=(id:number)=>({tab:{id,url:'https://chatgpt.com/c/test'},url:'https://chatgpt.com/c/test'});
it('validates geometry and persists device preferences separately from per-tab visibility',async()=>{
 const {handleAnnotationPanelRequest:handle,removeAnnotationPanelTabState:remove}=await import('@/runtimes/background/handlers/annotationPanel');
 const state={preferences:prefs,session:{open:true,documentKey:'chat',filters:['blue']}};
 expect(isExtRequest(req('annotationPanel:set',state))).toBe(true);
 expect(isExtRequest(req('annotationPanel:set',{...state,preferences:{...prefs,width:.6}}))).toBe(false);
 await handle(req('annotationPanel:set',state),sender(1));
 expect((await handle(req('annotationPanel:get'),sender(1)))?.response.data).toEqual(state);
 expect((await handle(req('annotationPanel:get'),sender(2)))?.response.data).toEqual({preferences:prefs,session:null});
 await remove(1);expect((await handle(req('annotationPanel:get'),sender(1)))?.response.data).toEqual({preferences:prefs,session:null});expect(local.keep).toBe('untouched');
});
it('rejects non-ChatGPT callers without exposing persisted preferences',async()=>{const {handleAnnotationPanelRequest:handle}=await import('@/runtimes/background/handlers/annotationPanel');expect((await handle(req('annotationPanel:get'),{tab:{id:2,url:'https://evil.example'},url:'https://evil.example'}))?.response).toMatchObject({ok:false,error:{code:'PERMISSION_DENIED'}});});

it('drops retired note filters on read without discarding saved visibility or geometry', async () => {
 const {handleAnnotationPanelRequest:handle}=await import('@/runtimes/background/handlers/annotationPanel');
 await handle(req('annotationPanel:set',{preferences:prefs,session:{open:true,documentKey:'chat',filters:['blue']}}),sender(1));
 session['aimd:annotation-panel:tab:1']={open:true,documentKey:'chat',filters:['notes','blue']};
 expect((await handle(req('annotationPanel:get'),sender(1)))?.response.data).toEqual({preferences:prefs,session:{open:true,documentKey:'chat',filters:['blue']}});
 session['aimd:annotation-panel:tab:1']={open:true,documentKey:'chat',filters:['notes']};
 expect((await handle(req('annotationPanel:get'),sender(1)))?.response.data).toMatchObject({session:{open:true,filters:[]}});
 expect(isExtRequest(req('annotationPanel:set',{preferences:null,session:{open:true,documentKey:'chat',filters:['notes']}}))).toBe(false);
});

it('persists docking without invalidating legacy floating preferences and rejects invalid widths', async () => {
 const {handleAnnotationPanelRequest:handle}=await import('@/runtimes/background/handlers/annotationPanel');
 const state={preferences:{...prefs,mode:'docked',dockWidth:.4},session:null};
 expect(isExtRequest(req('annotationPanel:set',state))).toBe(true);
 await handle(req('annotationPanel:set',state),sender(1));
 expect((await handle(req('annotationPanel:get'),sender(1)))?.response.data).toEqual(state);
 for (const dockWidth of [0,-1,.51,NaN,Infinity,'0.3']) expect(isExtRequest(req('annotationPanel:set',{...state,preferences:{...prefs,mode:'docked',dockWidth}}))).toBe(false);
 expect(isExtRequest(req('annotationPanel:set',{...state,preferences:{...prefs,mode:'invalid'}}))).toBe(false);
});
