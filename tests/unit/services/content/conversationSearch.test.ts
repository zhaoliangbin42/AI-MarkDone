import { describe, it, expect } from 'vitest';
import { searchConversation } from '@/services/content/conversationSearch';
import type { ConversationTurnV1 } from '@/contracts/conversationContent';
const turn: ConversationTurnV1 = {key:'a',ordinal:3,identity:{turnId:'t',userMessageId:'u',assistantMessageId:'a'},userText:'研究问题',assistantMarkdown:'前文 '.repeat(80)+'误差上界\n后文'};
describe('conversation search',()=>{
 it('finds text beyond a directory preview and keeps identity',()=>{const [hit]=searchConversation([turn],'误差上界');expect(hit.turn.identity.assistantMessageId).toBe('a');expect(hit.snippet).toContain('误差上界');expect(hit.snippet.startsWith('…')).toBe(true);});
 it('searches both roles and treats query as literal text',()=>{expect(searchConversation([turn],'研究')[0].role).toBe('user');expect(searchConversation([turn],'[.*]')).toEqual([]);expect(searchConversation([turn],'  ')).toEqual([]);});
 it('returns each message once even if both roles match',()=>{expect(searchConversation([{...turn,userText:'Match',assistantMarkdown:'MATCH match'}],'match')).toHaveLength(1);});
});
