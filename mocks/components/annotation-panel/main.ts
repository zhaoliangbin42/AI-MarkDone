import katexPreviewCss from 'katex/dist/katex.min.css?inline';
import { ChatGPTSidePanelLayout } from '../../../src/drivers/content/chatgpt/ChatGPTSidePanelLayout';
import { installVisualHarnessBridge, type VisualHarnessVariant } from '../visualHarnessBridge';
import '../browserExtensionMock';
import { AnnotationPanel, type AnnotationPanelItem } from '../../../src/ui/content/pageAnnotations/AnnotationPanel';
import { loadAnnotationPanelRenderer } from '../../../src/runtimes/content/contentFeatures';
import { createAppearanceSnapshot } from '../../../src/style/appearance';
import { setLocale } from '../../../src/ui/content/components/i18n';
import type { AnnotationPanelState } from '../../../src/contracts/annotationPanel';
const browserApi = (globalThis as typeof globalThis & { browser: { runtime: { getURL: (path: string) => string } } }).browser;
browserApi.runtime.getURL = (path: string) => path.startsWith('vendor/katex/')
    ? `/node_modules/katex/dist/${path.slice('vendor/katex/'.length)}`
    : `/${path}`;
const dark=new URLSearchParams(location.search).get('theme')==='dark';
await setLocale('zh_CN');document.body.classList.toggle('dark',dark);
let key='conversation-a'; let state:AnnotationPanelState={preferences:null,session:null};
let items:AnnotationPanelItem[]=[{id:'h1',kind:'yellow',sourceMarkdown:'## 完整阅读\n\n**重点**与 *强调*，公式 $E=mc^2$。\n\n- 条件一\n- 条件二\n\n| 项目 | 内容 |\n| --- | --- |\n| 状态 | 完整保留 |\n\n'+('这一段应当完整显示，不需要展开。\n\n'.repeat(8))+'最后一段',quote:'阅读长篇回复时，把前文的重要条件留在旁边，帮助理解后续推导。',comment:'',position:1,updatedAt:1},{id:'h2',kind:'blue',quote:'关键结论：保留来源、颜色与上下文。\nLongUnbrokenIdentifierMustWrapWithoutHorizontalScrolling',comment:'',position:2,updatedAt:2},{id:'n1',kind:'notes',quote:'不要为了展示批注而重新保存一份内容。',comment:'这里与后面的实现方案需要一起考虑。',position:3,updatedAt:3},{id:'h3',kind:'red',quote:'很长的摘录也应该能够展开完整阅读。'.repeat(30),comment:'',position:4,updatedAt:4}];
const layout=new ChatGPTSidePanelLayout();
let rendererRequest: ReturnType<typeof loadAnnotationPanelRenderer> | null = null;
const panel=new AnnotationPanel({dockWidthChanged:width=>layout.setWidth(width),act:async(action,id)=>{if(action==='delete'){items=items.filter(i=>i.id!==id);update();}},recolor:async(id,color)=>{items=items.map(i=>i.id===id?{...i,kind:color,updatedAt:Date.now()}:i);update();},retry:async()=>update()},{load:async()=>state,save:async next=>{state={preferences:next.preferences??state.preferences,session:next.session};}},()=>rendererRequest??=loadAnnotationPanelRenderer());
const mathPreviewStyle=document.createElement('style');mathPreviewStyle.textContent=katexPreviewCss;
function update(){panel.update({documentKey:key,items,failed:false});}
panel.setAppearance(createAppearanceSnapshot(dark?'dark':'light'));panel.init();update();
const previewMathObserver=new MutationObserver(()=>{const shadow=document.querySelector('#aimd-annotation-panel')?.shadowRoot;if(shadow&&!shadow.contains(mathPreviewStyle))shadow.append(mathPreviewStyle);});previewMathObserver.observe(document.body,{childList:true});
document.querySelector('#open')!.addEventListener('click',()=>panel.toggle());
document.querySelector('#add')!.addEventListener('click',()=>{items.push({id:`h${Date.now()}`,kind:'blue',quote:'新保存的蓝色高亮会自动出现在批注栏。',comment:'',position:5,updatedAt:Date.now()});update();});
document.querySelector('#route')!.addEventListener('click',()=>{key='conversation-b';items=[];update();});

let variant: VisualHarnessVariant = {theme:dark?'dark':'light',locale:'zh_CN'};
installVisualHarnessBridge({
    applyVariant: async next => {variant=next;await setLocale(next.locale);document.body.classList.toggle('dark',next.theme==='dark');panel.setAppearance(createAppearanceSnapshot(next.theme));},
    prepareForAudit: async () => {panel.open();await rendererRequest;await Promise.resolve();},
    getState: () => ({...variant,expectedOpenSurfaces:[{role:'annotation-panel',count:1}],localeEvidence:document.querySelector('#aimd-annotation-panel')?.shadowRoot?.textContent??''}),
});
