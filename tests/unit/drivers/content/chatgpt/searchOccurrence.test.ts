import { describe, expect, it } from 'vitest';
import { resolveChatGPTSearchOccurrence } from '@/drivers/content/chatgpt/searchOccurrence';

function fixture(html: string): HTMLElement {
    const root = document.createElement('div'); root.innerHTML = html; document.body.append(root); return root;
}
function resolve(root: HTMLElement, sourceText: string, needle: string, startAt = 0): Range | null {
    const start = sourceText.indexOf(needle, startAt);
    expect(start).toBeGreaterThanOrEqual(0);
    return resolveChatGPTSearchOccurrence(root, { sourceText, start, end: start + needle.length });
}

describe('resolveChatGPTSearchOccurrence', () => {
    it('maps the selected occurrence with matching full text, even with duplicate context and emoji', () => {
        const root=fixture('<p>😀 CAPA then CAPA and CAPA</p>');
        const source='😀 CAPA then CAPA and CAPA';
        const range=resolve(root,source,'CAPA',source.indexOf('CAPA')+1);
        expect(range?.toString()).toBe('CAPA');
        expect(range?.startOffset).toBe(source.indexOf('CAPA', source.indexOf('CAPA')+1));
        root.remove();
    });
    it('resolves a case-insensitive match split over text nodes and normalizes whitespace', () => {
        const root=fixture('<p> Talk \n<strong>ca</strong><em>pa</em>  system </p>');
        const range=resolve(root,'Talk CAPA system','CAPA');
        expect(range?.toString()).toBe('capa');
        expect(range?.startContainer.parentElement?.tagName).toBe('STRONG');
        root.remove();
    });
    it('ignores hidden, control, extension, and duplicate visual formula text', () => {
        const root=fixture('<p>Before <span hidden>CAPA</span><button>CAPA</button><span data-aimd-role="tool">CAPA</span><span style="display:none">CAPA</span><span class="katex"><span>CAPA</span></span><strong>CAPA</strong> after</p>');
        const range=resolve(root,'Before CAPA after','CAPA');
        expect(range?.toString()).toBe('CAPA'); expect(range?.startContainer.parentElement?.tagName).toBe('STRONG');
        root.remove();
    });
    it('finds a uniquely context-proven match when host content differs elsewhere', () => {
        const text='A'.repeat(30)+' CAPA '+'B'.repeat(30);
        const root=fixture('<p>Extra lead '+text+' extra tail</p>');
        const range=resolve(root,text,'CAPA');
        expect(range?.toString()).toBe('CAPA');root.remove();
    });
    it('refuses identical contexts when source and live text differ', () => {
        const part='A'.repeat(30)+' CAPA '+'B'.repeat(30);
        const root=fixture('<p>'+part+' '+part+'</p>');
        expect(resolve(root,part,'CAPA')).toBeNull();root.remove();
    });
    it('refuses mapping two indistinguishable source occurrences onto one remaining DOM occurrence', () => {
        const part='A'.repeat(40)+' CAPA '+'B'.repeat(40);
        const root=fixture('<p>'+part+'</p>');
        const source=part+' '+part;
        expect(resolve(root,source,'CAPA')).toBeNull();
        expect(resolve(root,source,'CAPA',source.indexOf('CAPA')+1)).toBeNull();
        root.remove();
    });
    it('does not trust a lone matching word without full text or surrounding evidence', () => {
        const root=fixture('<p>Completely unrelated CAPA content</p>');
        expect(resolve(root,'CAPA','CAPA')).toBeNull();root.remove();
    });
    it('does not mistake a link URL or excluded formula for visible content', () => {
        const root=fixture('<p>See <a href="https://example.test/CAPA">reference</a> and <span class="katex">CAPA</span>.</p>');
        expect(resolve(root,'See https://example.test/CAPA and CAPA.','CAPA')).toBeNull();
        root.remove();
    });
    it('preserves source offsets when case folding expands an earlier character', () => {
        const root=fixture('<p>İstanbul 😀 CAPA</p>');
        const source='İstanbul 😀 CAPA';
        const range=resolve(root,source,'CAPA');
        expect(range?.toString()).toBe('CAPA');
        expect(range?.startOffset).toBe(source.indexOf('CAPA'));
        root.remove();
    });
    it('resolves repeated matches across separate paragraphs only when the full normalized texts agree', () => {
        const root=fixture('<p>First <b>CAPA</b></p><p>Second <i>CAPA</i></p>');
        const source='First CAPA\n\nSecond CAPA';
        const range=resolve(root,source,'CAPA',source.indexOf('CAPA')+1);
        expect(range?.toString()).toBe('CAPA');expect(range?.startContainer.parentElement?.tagName).toBe('I');
        root.remove();
    });
    it('rejects a range that crosses excluded DOM text even if the visible fragments match', () => {
        const root=fixture('<p>Before ca<button>hidden control</button>pa after</p>');
        expect(resolve(root,'Before CAPA after','CAPA')).toBeNull();
        root.remove();
    });
    it('rejects oversized sources without scanning or guessing', () => {
        const root=fixture('<p>CAPA</p>');
        expect(resolveChatGPTSearchOccurrence(root,{sourceText:'x'.repeat(1_000_001),start:0,end:4})).toBeNull();
        root.remove();
    });
    it('rejects invalid UTF-16 boundaries and stale query offsets', () => {
        const root=fixture('<p>😀 CAPA</p>');
        expect(resolveChatGPTSearchOccurrence(root,{sourceText:'😀 CAPA',start:1,end:2})).toBeNull();
        expect(resolveChatGPTSearchOccurrence(root,{sourceText:'😀 CAPA',start:3,end:99})).toBeNull();
        expect(resolveChatGPTSearchOccurrence(root,{sourceText:'😀 CAPA',start:3,end:3})).toBeNull();
        root.remove();
    });
});
