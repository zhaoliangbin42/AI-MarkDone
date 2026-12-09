# 全插件性能调研：讨论稿

日期：2026-11-11。本文件保留实施前调研基线；用户随后已授权执行，见[性能与工具栏修复实施记录](2026-11-12-performance-implementation.md)。

## 范围与基线

用户希望改善安装扩展后的页面加载性能，以及左侧单条回复标题大纲跟随消息滚动时的明显延迟；其余 UI 与算法也在调研范围内。要求用户体验和功能保持不变，保留已有鲁棒性保护。发现链路目前总体工作良好，不预设需要重写。

用户补充：朋友使用的是**最新版插件、Chrome 浏览器**。因此真实性能验收优先覆盖最新版 Chrome 安装环境；具体安装包与当前含未提交修改的工作区之间的对应关系尚未核对，Firefox 构建与行为兼容要求仍保留。

- 调研分支：`codex/performance-investigation-20261111`。
- HEAD：`af9fc7be3e8233c5d3ffec6094f047d1815061dd`。
- 实际基线为 **HEAD 加当前全部未提交改动**，package version 为 6.4.0，不能只凭 HEAD 重现本次测量，也不能推定朋友使用的是这份代码。
- 调研阶段未修改产品实现、设置、协议、存储或保护措施；现有未提交工作原样保留。
- 本文是候选方案和证据记录，不改变 `CURRENT_STATE.md`、现行验收要求或现有架构决策。

## 结论与优先顺序

建议按“减少重复工作、恢复按需加载边界、缩小失效范围”推进，先处理滚动大纲和启动成本，再处理消费端与内容池。暂不全面重写算法、替换解析器或改发现架构。

| 顺序 | 工作 | 收益依据 | 风险与约束 |
| --- | --- | --- | --- |
| 0 | 补充真实启动、滚动和长内容基线 | 现有基准漏测大纲，不能代表真实 ChatGPT | 先固定版本、设置、输入、浏览器与设备；不以测试全绿代替性能证明 |
| 1 | 左侧回复大纲：减少每帧读取与写入，按范围失效 | 实际 Controller 计数探针确认重复工作 | 保留停靠、底部推出、跨回复交接和标题点击语义 |
| 1 | 工具栏启动：语言就绪时更新文案而非整批销毁重建 | 一轮浏览器 CPU 采样直接定位约 131ms 的 locale 重建链 | 所有文案、tooltip、可访问名称和打开状态都必须正确刷新 |
| 1 | 启动依赖：恢复重型渲染的按需边界 | 实际构建图确认 AnnotationPanel 静态带入完整渲染器 | 同时测首次打开面板、恢复已打开面板；不能把等待平移到首次点击 |
| 1–2 | 同步发现批次内复用邻接索引与生成控件事实 | 一轮浏览器采样定位邻接检查约 173ms 累计 self CPU | 仅在同批次复用；相邻性、身份和 retained-page 拒绝规则不变 |
| 2 | 消费端按单条内容失效 | 字数统计、目录、面板存在全量派生或重绘 | 保留顺序/书签身份刷新；焦点、滚动和选择不能丢失 |
| 2 | 内容池精确 digest 复用、批次 slot 索引 | Repository 合成微基准和源码均支持 | 不削弱身份/顺序/提交验证，不用可碰撞短 hash 代替精确相等 |
| 3 | 首次搜索、采集编译的可取消分片 | 搜索冷路径有实测 CPU 成本，采集 async 不等于让出渲染 | 不改变即时可用的工具栏动作；每次异步边界都重新验证来源 |
| 后置 | 更细 PageIndex/Surface 增量化、顺序算法、桥接预算 | 当前只有代码路径证据，尚无真实占比 | 使用差分测试和真实 trace 后再决定；保留未知变化的全量回退 |

## 1. 左侧单回复标题大纲

用户已明确：问题是**大纲的位置跟随消息滚动时落后**，并非右侧会话目录，也不只是 active 标题高亮。

当前路径见 `src/ui/content/controllers/ChatGPTReplyOutlineController.ts:51–128`：

1. 将 fixed host 挂在 body；捕获 document scroll，合并到一个 requestAnimationFrame。
2. 每帧读取所有已挂载回复的 rect，选择活动回复。
3. 读取左侧 gutter/aside 几何，写布局样式并按需重建按钮，再读 computed style。
4. 写 host.top/高度，再读全部活动标题 rect，最后为全部标题重设 active/aria-current。

位置没有 top/transform transition 或缓动。当前 `top` 公式是 `min(max(80, reply.top), reply.bottom - compactHeight)`，带有顶部停靠和回复底部推出行为；“始终跟消息平移”会改变现有体验。

**确认的工作量：**临时计数探针直接运行真实 Controller，20 个挂载回复 × 每条 20 个标题，1 项断言测试通过：

| 输入 | 观察 |
| --- | --- |
| 稳定滚动一次 rAF | 20 次回复 rect + 20 次活动标题 rect + 1 次 aside rect |
| 完全相同的 Surface frame 再发布 | 再扫描 20 个回复的标题 |
| 禁用大纲后滚动 | 仍读取 20 次回复 rect |
| 禁用大纲后收到 Surface 通知 | 仍扫描 20 个回复的标题 |

这是重复工作证明，不是实测 FPS 或用户延迟的复现。fixed 浮层由主线程 JavaScript 跟随，而宿主滚动可由合成线程先呈现，是待 trace/录屏验证的机制；读写交错是否在真实页面产生昂贵同步布局也需要浏览器证据。

**候选调整：**

- disabled 时跳过昂贵捕获与布局；重新启用时立刻重建当前状态。
- 将本帧全部几何读取放在样式写入前；只写变化值，只更新旧/新 active 标题。
- 主题、缩放、侧栏和视口不变时复用对应数据；按正文版本、DOM root 与布局变化失效标题引用。
- 同一 DOM root 内的标题节点或文本替换也必须触发失效，不能仅凭 root 身份或正文 token 不变就继续复用。
- Directory/Stepper 已共享 ActivePositionTracker。可研究共享原始几何读数，但左大纲 80px 参考点与目录的视口参考点不同，不能合并“当前项”语义。
- 不先直接换成 CSS sticky；它涉及宿主 React DOM、scroll owner、遮挡和布局 wrapper 合同。只换 transform 仍由 JS 驱动，也不等于消除同步延迟。

## 2. 页面启动与模块边界

Chrome/Firefox 当前构建均通过；Chrome `content.js` 为 **1,645,962 bytes raw / 451,618 bytes gzip**。这是体积事实，不是启动延迟归因；旧文档中的 bundle 大小上限为历史记录，不能据此判定当前 build 失败。

对 Vite 实际输出模块图做只读分析，确认 524 个模块进入 content.js，包括 KaTeX、highlight.js 与 Markdown 渲染图。直接路径为：

```text
content/entry.ts
  → ChatGPTPageAnnotationController.ts
  → pageAnnotations/AnnotationPanel.ts
  → services/renderer/renderMarkdown.ts
  → rehype-katex / rehype-highlight / Markdown pipeline
```

`AnnotationPanel.ts:1` 直接导入渲染器；即使面板尚未显示，这些代码也已经在 classic content entry 中。现有 `content-feature-boundary.test.ts` 主要检查入口文件的直接 import 名单，无法阻止新增间接路径把 renderer 带回启动图。后续应对**最终产物的传递依赖**建立边界验证，而非仅扩大文件名黑名单。

建议通过现有 extension-origin feature facade 调度面板/渲染能力，保留样式与渲染质量、用户状态恢复、重复打开复用及失败重试。应分别测第一次点击、面板已保存为打开状态、低性能设备、离线与扩展重载；不得仅凭包变小宣称 UX 不变。

另一个待测点：`lazyContentFeatures.ts:190–237` 的 Reader/export 预热在 verified snapshot 后使用 idle callback，设置 2 秒 timeout，回退为 1 秒 timer。代码没有检查剩余 idle 时间。timeout 并不保证执行时主线程空闲，需在真实页面测预热与首次滚动/输入是否争用；不能直接删除预热，否则首次打开可能退步。

### 浏览器 CPU 采样补充：启动实际执行成本

随后在临时脚本中复用完整既有 benchmark，单独跑一轮 `--runs=1`，仅 cold/streaming 区间开启 CDP CPU Profiler（1ms 采样），完整流程通过。Vite 另以 write:false + sourcemap:true 生成临时映射，校验输出与当前产物前缀相同，再映射采样位置；没有替换基线 dist 或产品源码。

冷阶段代表性调用链：

| 调用链 | 该轮累计 inclusive CPU 样本 |
| --- | --- |
| 初始 Surface 通知 → 工具栏 reconcile/create | 约 168ms，其中 createToolbarRecord 约 159ms |
| locale catalog 就绪 → refreshExistingToolbarsForLocale | 约 131ms，其中 rebuildToolbarRecord 约 130ms |
| 后续 PageIndex 通知 → Surface → 工具栏派生 | 约 95ms，其中字数刷新约 84ms |

`MessageToolbarOrchestrator.ts:1499–1522` 确实 dispose/remove 后逐条重新 create；语言变化通知来自 `i18n.ts:90–118`。因此优先候选是保留现有节点、更新文案与可访问名称，而不是删除语言通知或延迟已就绪工具栏。字数路径还出现 DOM fallback → copyMarkdownFromMessage → compileRenderedBody，应进一步按单条内容缓存验证。

**这些嵌套样本不可相加，也不能替代无 profiler 的三轮基线。** bundle 顶层匿名函数被 sourcemap 映到首个 outlineRail 模块，不能据此把整个初始化成本归因给大纲。当前采样没有证明 KaTeX/highlight 加载是冷启动的主要耗时；静态依赖边界与实际运行热点分别成立。

## 3. 发现链路：保留架构，优化成本

### 3.1 内容池对未变化历史的重复序列化

`ConversationContentRepository.ts:914–969` 的 projection 相等比较重复序列化两侧每条 turn；发布时又序列化和散列整个会话。已有 per-turn digests，但该比较没有复用它们。

真实 Repository 合成探针：DOM-only pool，仅重新回报最后一条正文，mounted window 为末尾 20 个 slot。Node v22.22.0 / darwin-arm64，9 次中位数；无独立 warmup，包含 JSON.stringify 计数包装。

| 历史条数 | 每条正文字数（字符） | 单条无变化回报 | 单条正文变化 |
| --- | --- | --- | --- |
| 200 | 1,000 | 1.98 ms | 2.71 ms |
| 200 | 10,000 | 9.57 ms | 13.72 ms |
| 1,000 | 1,000 | 19.86 ms | 23.54 ms |
| 1,000 | 10,000 | 57.19 ms | 79.42 ms |

最后一组无变化回报：2,001 次 JSON.stringify，约 2,052 万序列化字符。说明局部输入承担了全池正文成本；不能把这些 Node 数值当作用户浏览器长任务。

候选：复用精确 per-turn digest、不可变对象和已验证状态，将正文比较与顺序/身份检查分开。不得用可碰撞短 hash 替代当前精确正文相等判断；contentToken 既有相等/失效关系必须保持。当前 contentToken 本身已使用 32-bit FNV，不能将“精确比较”误述为所有 token 都不存在碰撞。

### 3.2 批次索引与编译调度

- 浏览器诊断轮的 streaming 阶段中，captureMountedRounds → PageIndex.getSnapshot → discoverChatGPTDomRoundRefs 约 307/302ms 累计 inclusive CPU；其中 `areAdjacentConversationItems` 内 getListItem 的两条调用链合计约 **173ms self**。`domConversationDiscovery.ts:245–260` 对每次邻接证明重复 `Array.from(parent.children).indexOf(...)`，可复用本批次父节点顺序索引，保留完全相同的相邻性验证。
- 该 173ms 归因到整个 getListItem，还包含祖先查找等工作；尚未分离 Array.from/indexOf 的独立成本，173ms 不等于优化可回收收益。
- 同一采样中 `hasActiveGenerationControl` 两条调用链累计约 **114ms inclusive**，反复调用 active surface resolver。可以研究同一同步发现批次复用 active owner/generation 控件事实，但不能跨异步/epoch 缓存，或跳过 retained-page fail-closed 判断。以上 CPU 样本为带探针合成场景，不是用户真实会话的独立耗时承诺。
- `domConversationDiscovery.ts:211` 每次解析一个 round 的 host slot 都重建所有 slot 的 Map。HostMonitor 在 dirty 判断前逐轮调用，还执行 hostSlots.find。可用**仅限本批次**的索引，将重复构建/搜索改为一次建表，保留相同祖先链与 owner 验证。
- `RenderedContentCompilerV2.ts:23–99` 有 maxSliceMs 配置，但当前 compile 本体同步清理/解析。HostMonitor 对已完成 Promise 逐条 await，不保证浏览器在消息之间绘制。若 trace 证实是长任务来源，可在消息之间按预算让出主线程，并保留 document/owner/revision fences。
- 顺序合并有 includes/slice/find/splice 重复搜索，可用旧实现作为 oracle 做生成式差分测试后优化。不要将顺序证据简化成 arrival order 或数字位置。

### 3.3 更细失效与保留池

PageIndex 纯正文 mutation 可清空 round snapshot；HostMonitor 采集中 observation revision 改变会令下一次 globalDirty；Surface 结构通知仍重建大量历史 turn 的目标与 token。这些值得测，但缩小失效范围风险高于批次索引和精确 digest 复用。

桥接仍被动观察网站 GET，不应改成固定 endpoint 白名单、主动 API 拉取或生成流监听。其候选响应解析量与实际接纳量值得统计；缺失 Content-Length 时，现有 8 MB 头部判断不是实际读取字节硬上限。优先测成本，再决定是否需要兼容现有行为的读取预算。

当前 tab 内历史会话 pool 的恢复是现有功能。不能默默增加 LRU 淘汰，把返回会话后的内容丢失包装成内存优化；先做长时间 SPA 循环、GC 后存活对象和重复引用检查。

## 4. 其他 UI 与消费端

| 区域 | 当前证据 | 候选与不变约束 |
| --- | --- | --- |
| 工具栏字数 | global contentToken 改变时清空全部字数缓存；每条 derived key 含全局 token（Orchestrator:261、1768） | 按单条正文和统计设置缓存；顺序、身份、书签状态仍独立刷新；保留所有已就绪 action row 的即时按钮 |
| 会话搜索 | 首个查询同步编译所有未缓存正文；后续 WeakMap 命中非常快 | 共享按正文版本的纯文本投影，或可取消分片；保持 literal/Unicode/UTF-16 occurrence、结果顺序和源变化取消；不把全量预编译挪到启动 |
| 浮动高亮面板 | 隐藏时仍比较/复制完整 snapshot；可见单条变化时全部卡片重新渲染（AnnotationPanel:226、268） | 稳定 item identity、精确 revision、excerpt 缓存和按项更新；隐藏时只保留必要数据；焦点、列表滚动、筛选记忆不变 |
| 页面高亮 | materialization 变化可能全局清除 fragmented cache，但已有 Range/布局缓存和签名跳过 | 按已证明的 root 范围失效；不能因首段 Range 仍连接就保留失效的其他片段 |
| 右侧目录 | reconcile 在 token 判断前派生全部 rounds；内容变化重建列表，active 更新遍历全部按钮 | 复用单条派生、按 identity 更新；保留键盘焦点、用户操作时不自动居中、列表滚动 |
| Reader | 滚动帧重新查询标题并写全部 active；重复访问正文和 rich asset hydration 可能重复 Markdown 渲染 | 缓存当前 render epoch 的标题引用、差量 active、有限渲染产物缓存；保留资源 lease、sanitizer、token、图片和字体变化失效 |
| 搜索命中闪烁 | 短时定位提示捕获 scroll 后销毁/新建矩形节点 | 单 rAF 合并与矩形复用；低频路径，后置 |

搜索微基准使用真实 collectConversationSearchHits，正文为唯一标题 + 同一代表段落重复 100 次 + 唯一末尾 marker；每条约 5.6k 字符。Node 冷查询 100/500/1,000 条分别 **173.8 / 738.6 / 1,447.4 ms**，相同 immutable turn 上后续 5 次查询为约 **0.1–2.2 ms**。这证明冷投影成本与已有缓存效果，不证明页面初次加载或左大纲卡顿由搜索引起。

输入增强已有共享 composer observer、回复 mutation 过滤、debounce、过期任务取消和公式预览缓存。页面批注已有 Range/布局缓存、读写分批和签名跳过；普通滚动并不全量重新锚定。后台持久化使用队列、修订和文档验证。没有证据支持优先推翻这些设计。

## 5. 本轮执行的验证与局限

- `npm run build`：Chrome MV3、Firefox MV2 成功；entry-format 和 single-pool boundary 均通过。初次沙箱执行受 tsx IPC 限制，随后完整构建成功。
- 发现链路：6 文件、178 tests 通过。
- 大纲/目录/Stepper：3 文件、117 tests 通过。
- 搜索/高亮面板/页面批注/Composer binding：4 文件、89 tests 通过。
- 大纲临时计数探针：1 test 通过。
- `npm run perf:chatgpt -- --runs=3`：本地合成 Chromium、真实当前 Chrome 构建，脚本成功退出；并非已安装真实 ChatGPT 的验收。本轮未跑全量 test:core，也未做真实 Firefox 性能测量。

三轮中位数记录在 `docs/testing/reports/2026-11-11-performance-baseline.json`：

| 指标 | 本轮值 |
| --- | --- |
| 工具栏就绪 | 704.5 ms |
| 工具栏恢复 | 106.2 ms |
| 冷阶段长任务总计 / 最长 | 611 / 324 ms |
| 合成流式阶段长任务总计 / 最长 | 310 / 84 ms |
| GC 后 JS heap | 9,344,071 bytes |
| 工具栏 / 重复 action row | 200 / 0 |
| 选区帧 p95 增量 | 0.6 ms |
| 选区阶段长任务 | 0 |
| Bookmarks 触发后挂载 | 147.9 ms |

另附诊断轮 source-mapped CPU 摘要：`docs/testing/reports/2026-11-11-performance-cpu-attribution.json`。其中相同函数不同调用上下文保留分项；inclusive 项存在嵌套，不能相加。原始 cold/streaming profiles、临时脚本和日志保留于 `/private/tmp/aimd-perf-*`，不作为产品代码或永久测试门禁。

**成功退出不能理解成整体性能已达标。** 冷阶段与流式阶段仍有明显长任务；现有控制组主要测选区，没有 extension-off 的加载/滚动对照，不能把全部长任务直接归因给扩展某个模块。旧阶段的硬件/输入/协议不同，本轮不作历史百分比回归判断。

本次每轮 idle 后 diagnostics 均显示 repository syncing、turnCount=0；工具栏已存在。这说明该时点没有验证已发布的大历史内容池。fixture 第一条只含一个标题，其余正文很短，因而没有实际显示需要至少两个标题的左侧大纲。必须新增“内容池已接纳＋大纲已出现”的前置断言，才能用它验收该功能。

基准日志还含 ERR_UNKNOWN_URL_SCHEME，脚本未因此失败，尚未完成错误归因；不宣称控制台零错误。`PERFORMANCE_GATES.md` 前部关于 saveData/GET fixture 的描述与当前脚本、后续记录存在漂移，后续应按当前架构校准测量说明，不为满足旧数字削弱生产验证。

## 6. 如何证明更快且行为不变

### 测量矩阵

- 相同浏览器/设备/版本/设置/数据，扩展关闭、当前版、优化版三组；分别测冷加载、暖加载和首次操作。主要启动场景至少 5 次，报告中位数、范围、最大阻塞和原始 trace；滚动 p95 来自每轮足够长的连续帧/事件分布并注明样本量，不用 5 个启动样本制造精确分位数。诊断采样与正式无探针基线分开。
- 50/200/1,000 条已获得消息，短/长正文；大历史池 + 约 20 条挂载窗口；公式/代码/表格/图片；有/无高亮；侧栏开关。
- 空页面首条生成、已有对话打开、长历史 prepend、连续流式输出、action row 替换、重新生成、虚拟化 remount、SPA 来回、BFCache/resume、30 次切换后的 GC heap。
- 滚动同时测扩展自己的 CPU/布局时间，以及**大纲与回复的相对位置误差和滞后帧数**。覆盖停靠前、停靠段、底部推出和跨回复交接，触控板连续滚动与 60/120Hz 分开测。不能仅在同一个 rAF 内读两个 top 值就宣称同步。

### 候选验收预算（讨论后冻结，尚不是现行门禁）

- 正常滚动扩展相关工作争取 p95 ≤2 ms、最大 ≤4 ms；60Hz 一帧约 16.7 ms，120Hz 约 8.3 ms，其余留给宿主与渲染。具体预算需要目标设备实测后冻结。
- 位置跟随无持续可见拖尾；相对延迟按帧数验收，分清 JS 耗时和合成线程不同步。如 JS 瘦身后仍有结构性滞后，再单独讨论保持几何语义的原生定位方案。
- 不以故意延长 debounce 或隐藏按钮换帧率；首个工具栏、首次面板打开、搜索首批结果、最终结果完整性同时记录。
- 调整单一区域后，其他代表场景不得有超出测量噪声的显著退步。不要只凭合并平均数掩盖最慢交互。

### 行为等价与鲁棒性

- 旧/新实现对同一事件序列的最终内容、身份、顺序、Markdown、rich fallback、coverage/historyStatus、拒绝原因和 token 稳定/变化关系作差分比较。
- 保留单 PageIndex observer、单 Repository、单 Surface、被动 GET＋DOM 权威；不新增轮询、主动 conversation 请求、全历史滚动或私有 React 状态读取。
- 官方 action row 与非 streaming 就绪条件、400ms 合并/1s 防饥饿、慢加载无固定失败窗、admission receipt 后才确认捕获，全部保留。
- 保留精确身份、重复文本歧义、同 owner 替换、route/ABA fence、异步取消、原子提交、parser 预算和 fallback。
- 保留普通卸载后的已获得内容、assistant-only 后补 prompt、page→canonical promotion、导航精确落点与失败语义。
- UI 验收覆盖焦点、键盘、IME、hover 展开、选择、缩放、字体/图片迟到、侧栏、重复启停、销毁；复制/导出内容与设置保持一致。
- 影响 overlay/panel/shared primitive 时，回归测试必须从真实按钮和真实 pointerdown→click 顺序进入；直接调用组件测试不足。
- 每个实施批次先写失败回归或计数/预算测试，再小步改动，执行相应 focused gates；阶段结束运行 core/smoke/acceptance 和双浏览器 build，并单独完成真实 Chrome/Firefox ChatGPT 验收。

## 7. 暂不建议做的事

- 全面重写发现链路或解析器；用短 hash、时间窗或弱身份替代现有验证。
- 增大滚动 debounce；视口外不挂载已就绪工具栏；替换消息 DOM 或引入会话虚拟化。
- 为压 heap 默默淘汰用户已获得的会话；删除 resource lease、sanitizer、失败重试、后台写队列。
- 提前编译全部搜索/Reader 内容来美化首次操作数字；或取消所有预热而忽略首次打开。
- 未经收益测量就引入 Worker。DOM 捕获无法直接迁移，纯计算迁移也有序列化、取消、双浏览器与 classic entry 成本。

## 浏览器机制参考

- [web.dev：先读布局再写样式，避免同步布局](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing)
- [Chromium：合成线程滚动与主线程滚动效果的同步问题](https://www.chromium.org/developers/how-tos/trace-event-profiling-tool/anatomy-of-jank/)
- [MDN：requestIdleCallback timeout 可能在非空闲时触发](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestIdleCallback)

这些资料解释机制，不替代本插件的实测归因。
