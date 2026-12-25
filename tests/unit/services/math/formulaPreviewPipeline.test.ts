import {describe,it,expect,vi} from 'vitest';
import {FormulaPreviewPipeline} from '@/services/math/formulaPreviewPipeline';
const asset=(source:string)=>({source,displayMode:false,fontSizePx:36,width:30,height:20,viewBox:'0 0 30 20',svg:'<svg xmlns="http://www.w3.org/2000/svg"/>'});
it('keeps one active render plus only the latest pending request',async()=>{
    const pending:Array<(value:ReturnType<typeof asset>)=>void>=[];const render=vi.fn(()=>new Promise<ReturnType<typeof asset>>(resolve=>pending.push(resolve)));const pipeline=new FormulaPreviewPipeline(render);
    const first=pipeline.request({source:'x',displayMode:false}).catch(()=>null);const second=pipeline.request({source:'y',displayMode:false}).catch(()=>null);const third=pipeline.request({source:'z',displayMode:false});expect(render).toHaveBeenCalledTimes(1);pending[0](asset('x'));await first;await second;await vi.waitFor(()=>expect(render).toHaveBeenCalledTimes(2));pending[1](asset('z'));expect((await third).source).toBe('z');
});
it('reuses identical assets and bounds the cache by entry count',async()=>{const render=vi.fn(async(options:any)=>asset(options.source));const pipeline=new FormulaPreviewPipeline(render,{maxEntries:2,maxBytes:1024});await pipeline.request({source:'x',displayMode:false});await pipeline.request({source:'x',displayMode:false});expect(render).toHaveBeenCalledOnce();for(const source of ['y','z'])await pipeline.request({source,displayMode:false});expect(pipeline.getStats().cacheEntries).toBe(2);pipeline.clear();expect(pipeline.getStats().cacheEntries).toBe(0);});

it('releases the active slot when a renderer fails synchronously and can retry the same source', async () => {
    const render = vi.fn(async () => asset('x')).mockImplementationOnce(() => { throw new Error('renderer unavailable'); });
    const pipeline = new FormulaPreviewPipeline(render);
    const input = {source: 'x', displayMode: false};
    await expect(pipeline.request(input)).rejects.toThrow('renderer unavailable');
    expect(pipeline.getStats()).toMatchObject({active: 0, pending: 0, cacheEntries: 0});
    await expect(pipeline.request(input)).resolves.toEqual(asset('x'));
});

it('settles cancelled callers promptly while allowing only one underlying render', async () => {
    let finish!: (value: ReturnType<typeof asset>) => void;
    const render = vi.fn(() => new Promise<ReturnType<typeof asset>>(resolve => { finish = resolve; }));
    const pipeline = new FormulaPreviewPipeline(render);
    const firstFailure = vi.fn();
    const secondFailure = vi.fn();
    const abort = new AbortController();
    const first = pipeline.request({source: 'x', displayMode: false}).catch(firstFailure);
    const pending = pipeline.request({source: 'xy', displayMode: false, signal: abort.signal}).catch(secondFailure);
    abort.abort();
    await Promise.resolve();
    expect(firstFailure).toHaveBeenCalledWith(expect.objectContaining({name: 'AbortError'}));
    expect(secondFailure).toHaveBeenCalledWith(expect.objectContaining({name: 'AbortError'}));
    expect(pipeline.getStats()).toMatchObject({active: 1, pending: 0});
    const latest = pipeline.request({source: 'xyz', displayMode: false});
    expect(render).toHaveBeenCalledOnce();
    finish(asset('x'));
    await Promise.all([first, pending]);
    await vi.waitFor(() => expect(render).toHaveBeenCalledTimes(2));
    expect(pipeline.getStats().cacheEntries).toBe(0);
    finish(asset('xyz'));
    await expect(latest).resolves.toEqual(asset('xyz'));
});

it('does not cache a late render after clear, an oversized SVG or a different display mode', async () => {
    const render = vi.fn(async ({source, displayMode}) => ({...asset(source), displayMode}));
    const pipeline = new FormulaPreviewPipeline(render, {maxEntries: 4, maxBytes: 256});
    const late = pipeline.request({source: 'x', displayMode: false});
    pipeline.clear();
    await expect(late).rejects.toMatchObject({name: 'AbortError'});
    expect(pipeline.getStats().cacheEntries).toBe(0);
    await pipeline.request({source: 'x'.repeat(512), displayMode: false});
    expect(pipeline.getStats().cacheEntries).toBe(0);
    await pipeline.request({source: 'x', displayMode: false});
    await expect(pipeline.request({source: 'x', displayMode: true})).resolves.toMatchObject({displayMode: true});
    expect(render).toHaveBeenCalledTimes(4);
});
