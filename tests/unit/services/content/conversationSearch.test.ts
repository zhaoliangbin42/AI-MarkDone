import { describe, it, expect } from 'vitest';
import { collectConversationSearchHits, createConversationSearchTask, MAX_CONVERSATION_SEARCH_MATCHES, searchConversation } from '@/services/content/conversationSearch';
import type { ConversationTurnV1 } from '@/contracts/conversationContent';
const turn: ConversationTurnV1 = {key:'a',ordinal:3,identity:{turnId:'t',userMessageId:'u',assistantMessageId:'a'},userText:'研究问题',assistantMarkdown:'前文 '.repeat(80)+'误差上界\n后文'};
describe('conversation search',()=>{
 it('pages hits across roles and repeated terms with the exact original UTF-16 offsets', () => {
  const turns = Array.from({ length: 3 }, (_, i) => ({ ...turn, key: String(i), userText:'😀 Test test', assistantMarkdown:'a TEST' }));
  const task = createConversationSearchTask(turns, 'test', 2);
  expect(task.takeMore()).toEqual([]);
  const first = task.runSlice(Infinity)!;
  const all = [...first.hits];
  for (let i = 0; i < 4; i++) all.push(...task.takeMore());
  expect(first.total).toBe(9);
  expect(all).toEqual(searchConversation(turns, 'test'));
  expect(task.takeMore()).toEqual([]);
 });
 it('finds text beyond a directory preview and keeps identity',()=>{const [hit]=searchConversation([turn],'误差上界');expect(hit.turn.identity.assistantMessageId).toBe('a');expect(hit.snippet).toContain('误差上界');expect(hit.snippet.startsWith('…')).toBe(true);});
 it('searches both roles and treats query as literal text',()=>{expect(searchConversation([turn],'研究')[0].role).toBe('user');expect(searchConversation([turn],'[.*]')).toEqual([]);expect(searchConversation([turn],'  ')).toEqual([]);});
 it('returns every match in both roles in source order with the exact highlighted snippet position',()=>{
  const result=searchConversation([{...turn,userText:'match first MATCH',assistantMarkdown:'**match** then Match and [link](https://example.com/match)'}],'match');
  expect(result.map(x=>x.role)).toEqual(['user','user','assistant','assistant']);
  expect(result.map(x=>x.match)).toEqual(['match','MATCH','match','Match']);
  for(const hit of result){expect(hit.sourceText.slice(hit.start,hit.end)).toBe(hit.match);expect(hit.snippet.slice(hit.snippetMatchStart,hit.snippetMatchStart+hit.match.length)).toBe(hit.match);}
 });
 it('keeps correct UTF-16 offsets when casing changes length and text contains emoji',()=>{
  const result=searchConversation([{...turn,userText:'İ 😀 CAPA then capa',assistantMarkdown:''}],'capa');
  expect(result.map(hit=>hit.start)).toEqual([5,15]);
  expect(result.map(hit=>hit.sourceText.slice(hit.start,hit.end))).toEqual(['CAPA','capa']);
 });
 it('indexes readable rich-content fallbacks without adding another content store',()=>{
  const t={...turn,userText:'',assistantMarkdown:'Before ![Diagram](aimd-rich:rich-1-abc) after',assistantRichBlocks:[{id:'rich-1-abc',kind:'html',label:'Diagram',fallbackMarkdown:'> [Diagram]\n>\n> CAPA in the card',visualDigest:'digest',source:{kind:'dom-capture',surface:'html'}}]} as ConversationTurnV1;
  const hits=searchConversation([t],'CAPA');expect(hits).toHaveLength(1);expect(hits[0]!.snippet).toContain('CAPA in the card');
 });
 it('bounds high-volume result allocation and reports when the count is capped',()=>{
  const t={...turn,userText:'x '.repeat(MAX_CONVERSATION_SEARCH_MATCHES+1),assistantMarkdown:''};
  const result=collectConversationSearchHits([t],'x',12);
  expect(result.hits).toHaveLength(12);expect(result.total).toBe(MAX_CONVERSATION_SEARCH_MATCHES);expect(result.truncated).toBe(true);
 });
 it('refreshes the index if mutable test fixtures replace content' ,()=>{
  const t={...turn,userText:'A',assistantMarkdown:'alpha'};expect(searchConversation([t],'beta')).toHaveLength(0);t.assistantMarkdown='beta beta';expect(searchConversation([t],'beta')).toHaveLength(2);
 });
 it('keeps exact offsets and source order when independent queries are resumed in interleaved slices',()=>{
  const turns=[{...turn,userText:'İ 😀 CAPA then capa',assistantMarkdown:'**CAPA** and [CAPA](https://example.com/hidden)'}];
  const capa=createConversationSearchTask(turns,'capa',20),hidden=createConversationSearchTask(turns,'hidden',20);
  let first:ReturnType<typeof capa.runSlice>=null,second:ReturnType<typeof hidden.runSlice>=null;
  while(!first||!second){first??=capa.runSlice(0);second??=hidden.runSlice(0);}
  expect(first.total).toBe(4);expect(first.hits.map(hit=>hit.role)).toEqual(['user','user','assistant','assistant']);
  expect(first.hits.slice(0,2).map(hit=>hit.start)).toEqual([5,15]);
  expect(first.hits.every(hit=>hit.sourceText.slice(hit.start,hit.end)===hit.match)).toBe(true);
  expect(second).toEqual({hits:[],total:0,truncated:false});
 });
 it.each([MAX_CONVERSATION_SEARCH_MATCHES,MAX_CONVERSATION_SEARCH_MATCHES+1])('preserves the exact hard-cap semantics after yielding within a high-match source: %s',count=>{
  const task=createConversationSearchTask([{...turn,userText:'x '.repeat(count),assistantMarkdown:''}],'x',12);
  let result:ReturnType<typeof task.runSlice>=null,slices=0;
  while(!result){result=task.runSlice(0);slices++;}
  expect(slices).toBeGreaterThan(2);expect(result.hits).toHaveLength(12);
  expect(result.total).toBe(MAX_CONVERSATION_SEARCH_MATCHES);expect(result.truncated).toBe(count>MAX_CONVERSATION_SEARCH_MATCHES);
 });
});
