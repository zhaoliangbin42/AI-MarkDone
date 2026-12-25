# AI-MarkDone — Product Capabilities & Acceptance (Authoritative)

### 网页回复大纲与设置

- 网页回复大纲在左侧空间充足且当前回复含至少两个标题时显示。位置由 `chatgptDirectory.outlinePosition` 控制，默认 `page`，可选 `reply`。展开由 `outlineTrigger` 控制，默认 `hover`（悬停 240 ms），可选 `click`。两种位置均随回复滚动，停靠时距视口顶部至少 96 CSS 像素，并在可见顶栏下留至少 16 CSS 像素。回复接近末尾时缩短大纲条，放不下完整入口时隐藏。阅读器内的大纲保留独立控制。
- “默认折叠”由 `outlineCollapsed` 控制，默认关闭。开启后收起时只显示一个图标。鼠标移出、选择标题、按 Esc 或点击外部时收起。触屏轻点图标展开，再轻点标题跳转。
- “显示层级”由 `outlineLevels` 控制，默认 `all`，可选 `one` 或 `two`。每条回复按实际匹配到的标题级别从高到低去重，跳过缺失级别，保留选中级别的所有标题和原始顺序。先检查回复至少有两个标题，再筛选，即使筛选后只剩一个标题也显示。以上偏好均可随设置文件迁移。

### 2026-12-12 资料库搜索与编辑保护

- 书签显示标题、回复、提问或链接中的命中片段。注释、高亮和会话名沿用原有搜索范围，突出匹配的原文。只截取当前页的显示文本。输入法组合期间保留已确认的查询，提交后回到首页。
- 筛选及外部刷新保留正在编辑的注释。替换编辑对象、进入批量管理或关闭编辑器时，有改动才询问，默认继续编辑。草稿只在当前页面保留。发现版本变化时保留输入，拒绝覆盖。写入成功但列表刷新失败时，重试只读。
- 翻页保留勾选，改变筛选清空选择。取消勾选子项时解除祖先文件夹的递归删除范围。书签提交前复核所选内容和递归范围。注释和高亮刷新后剔除失效选择，确认删除时再次核对，执行时逐项检查版本，已成功的项目不重复执行。

### 2026-10-19 configurable keyboard shortcuts

设置 → **按钮与快捷键 → 快捷键** 是选区、阅读导航及提示词命令的统一配置入口；“按钮”页签继续配置按钮显隐与固定项。快捷键调用既有功能接口，不依赖按钮是否可见。能力范围仍为 ChatGPT 页面、页面内 Reader 与独立 Reader；提示词候选和提示词库在官网输入框或 Reader 既有发送框中生效，不为 Reader 新增聊天输入框。

| 命令 | macOS 默认 | Windows / Linux 默认 | 生效条件 |
|---|---|---|---|
| 蓝色 / 黄色 / 红色高亮 | `Ctrl+Shift+B/Y/R` | `Shift+B/Y/R` | 正文有可保存的有效选区；B=Blue、Y=Yellow、R=Red |
| 默认色高亮 | `Ctrl+Shift+H` | `Shift+H` | 同上；H=Highlight，当前默认色为黄色 |
| 添加注释 | `Ctrl+Shift+N` | `Shift+N` | 正文有可注释的有效选区；N=Note，C 留给复制 |
| 主动打开提示词候选 | `Ctrl+Shift+P` | `Alt+Shift+P` | ChatGPT 输入框可用；P=Prompt，可独立于自动联想使用 |
| 复制所选 Markdown | `Command+Shift+C` | `Ctrl+Shift+C` | 正文有可复制的有效选区 |
| 上一条 / 下一条消息 | `←` / `→` | `←` / `→` | 阅读场景，编辑文字或操作插件弹层时暂停 |
| 打开提示词库 | 未设置 | 未设置 | 用户可自行绑定；仅在 ChatGPT 输入框生效 |

macOS 的 `Ctrl` 是实际 Control（`⌃`）；Windows/Linux 不使用已被浏览器占用的 Ctrl+Shift+B/R/P 等组合。只有正文有效选区命令允许 Shift+字母，所有输入控件、输入法组合及插件弹层均让行。`Primary` 在 macOS 为 Command，在其他桌面平台为 Ctrl。按键身份使用物理 `KeyboardEvent.code`，不依赖 Shift 或键盘布局生成的字符。宿主声明同字母 accesskey 时，Alt+Shift 提示词命令让行，不抢占页面访问键。

- 设置版本 6 将旧 Markdown 复制偏好迁入同一命令：`mod-c` 保留为 `Primary+C`，`none` 保留为明确空绑定，`mod-shift-c` 沿用预设。旧导航关闭偏好迁为上一条、下一条命令均停用。保留旧设置字段的读写兼容，不重新开启用户已经关闭的复制或导航。
- `shortcuts.overrides` 缺少某项表示使用预设，`null` 表示明确清除该项。单项重置删除覆盖与停用状态，恢复真正的默认值；默认为空的提示词库恢复为未设置。停用使用 `disabled` 保留原组合，再启用时重新检查冲突。
- 新预设不覆盖自定义组合、明确空绑定或停用偏好；归一化先保留显式自定义，再安排未覆盖的预设。旧自定义占用新预设时，暂停新预设并保留用户原配置。
- 插件内生效范围重叠或跨平台按键重叠构成冲突；替换通过一次设置保存完成新绑定与原绑定停用，原组合仍保留。单项重置与重新启用走同样的冲突检查。已知保留按键不可录入；检查无法枚举全部系统、浏览器与其他扩展占用。
- 全局关闭快捷键保留所有组合和单项状态。反斜杠自动联想继续由 `chatgptBehavior.promptAutocomplete` 独立控制；关闭自动联想后，已启用的手动候选/提示词库命令仍可使用。恢复全部默认需要确认，只重置快捷键配置，不改变自动联想开关。
- 手动候选包含所有已启用提示词，允许按标题或触发词继续过滤，不要求先输入反斜杠；自动反斜杠联想继续按触发词前缀匹配。候选靠近当前光标，优先上方，空间不足时翻转或缩短内部列表；不盖住光标，跟随输入框及可视视口滚动。方向键让当前项保持可见，Esc 关闭并保留草稿与输入焦点。空库、无匹配或加载失败显示明确状态，并保留进入提示词库的入口。
- 录入等待组合释放后形成候选，IME 组字不录入、不执行；Esc 取消，Tab 离开，未完成录入在失焦或关闭时清理。保存期间禁止重复提交，失败保留旧绑定与候选；后台断开时使用现有重试入口恢复后继续保存。

默认配置与冲突规则的代码源为 `src/core/shortcuts/index.ts`；实际触发继续复用正文选区、注释、高亮、消息导航与提示词的既有所有者。组件预览、自动检查、双浏览器构建与真实安装的 Chrome / Firefox / 独立 Reader 验收各自保留证据，不能互相替代。

### 2026-10-14 shared message navigation

- Directory、前后箭头、书签、网页 Reader 和独立 Reader 统一走现有导航接口。真实 assistant message ID 是身份，序号只是提示；无法证明目标时不猜测、不误报成功。
- 跨会话书签、注释和高亮使用 `?messageId=<id>` 让官网加载目标，旧书签、存储键和备份格式不变。缺少可靠 ID 的旧记录只打开原会话。
- 同页仍使用已挂载 anchor → 可信 host slot → 有界 seek；官网定位依赖内部 React 引用，本轮不接入私有 API。source、加载、对齐共用至多 15 秒预算，用户操作、会话变化和新请求取消旧任务。
- 失败保持当前页，可主动选择“在新标签页打开消息”；不自动刷新。网页 Reader 成功后才关闭，失败保留未保存编辑。跨页 intent 结束即消费，不在后续内容更新时重新抢滚动。
- [实现与验证记录](plans/2026-10-14-message-navigation.md) 区分真实官网调研、组件回放和扩展重载后的安装验收。

### 2026-10-14 formula copy follow-up

- 已完整选中的公式按单个原子识别，不扫描内部生成的 KaTeX 节点或重读整棵视觉文本树；仍由同一 Adapter 提取可信 TeX，经原 Markdown 管线输出。
- 当 ChatGPT 的公式分隔符退化为纯文本时，统一正文清理只恢复有明确 TeX 证据的成对方括号、行内圆括号，或仅余闭合方括号的独立方程段。代码、已识别公式、链接目标和图像引用受保护。引用、列表和表格中的公式保留原有 Markdown 结构。
- 部分公式选择、外层 Markdown 结构、无源码拒绝和复制事件顺序不变；64ms / 5000 节点预算不放宽。功能回归使用可控时钟，大公式并发失败用真实快捷键/官网覆盖事件及可控扫描成本复现。

### 2026-10-08 ChatGPT rich-content implementation

- ChatGPT retains supported rendered visual blocks as revision-bound rich
  descriptions alongside canonical Markdown. Text, code, tables and TeX retain
  their existing semantics. DIL diagrams/charts/cards, visual-only replies and
  unknown visual placeholders share the current-message and pool compiler.
  Numeric DIL metric rows with at least two direct column boxes, each containing
  a tabular-number title and caption, are captured as one visual; numbers remain
  in text fallback, not the outline.
- Whole-message Markdown copy and default `.md` export contain readable visual
  labels and extractable chart data, without internal asset schemes or temporary
  URLs. Save Messages optionally emits safe HTTP(S) source-image links; these
  may expire and do not promise offline access. Formula delimiter/source format,
  links and code blocks can be selected per export without changing global copy.
  Markdown offline ZIP adds actual SVG/PNG files, relative image references and
  an included/placeholder manifest. A remote URL alone is not offline success.
- PDF, PNG and Markdown ZIP offer static images (default) or text placeholders
  regardless of the current selection. Placeholder mode also removes ordinary
  inline/reference images from both message roles while preserving code examples. This is an output choice, not a content/annotation
  mutation. Ordinary formula/code/table settings retain their independent roles.
  Placeholder mode starts no visual capture; one failed block keeps the rest usable.
- Resource preparation has cancellation and byte/node/pixel/time limits. Save
  Messages retains its selection/progress during preparation; PNG keeps its
  detailed rendering progress. PDF opens native print only after preparation.
- Toolbars need their own connected official action row and completed message,
  never full-history admission or image readiness. Directory includes admitted
  visual-only/assistant-only messages, projects readable previews and retains
  stable navigation identity through DOM unmount and supported replacement.
- Page Reader immediately displays readable fallback, then hydrates only its
  visual slots. Page and detached Reader prefer sanitized, self-contained SVG
  as an image. Complex cards still use PNG; if an SVG cannot decode, Reader
  tries its prepared PNG fallback before showing the block description.
  `reader.showImagesInReader` defaults on; turning it off preserves
  source text/anchors, releases images and skips acquisition. Inline reply images
  use the existing rich-block pipeline; user attachment resource capture is not
  added. Numeric Enter-to-jump and the hover/focus full pager use obtained order. Detached Reader uses the same document and session-bound asset
  references; source/Reader cancellation and teardown release resources.
- Acceptance is tracked in the dated execution plan: actual installed Chrome,
  Firefox and detached Blob partition/decoding proof are distinct from component
  previews, unit/integration tests and successful builds. Unsupported/cross-origin
  frames, origin-tainted media and unavailable/offscreen sources may remain
  descriptive placeholders. No arbitrary widget execution is supported.

目的：用 **一个** 权威文档固化当前产品能力、验收口径与测试映射，避免多份功能文档漂移。

范围：本文件定义“能力在支持的平台上应如何工作”，并持有当前平台支持状态与支持级别。当前落地运行时边界同步记录在 `docs/architecture/CURRENT_STATE.md`。

## 产品范围决策（2026-09-11，已确认）

- 产品后续所有功能仅面向 **ChatGPT**，包括官网页面、页面内 Reader 和 detached Reader。不再为 Gemini、Claude、DeepSeek 或任意网页设计、扩展设置或安排新功能验收。

- ChatGPT 的现有 verified conversation identity 与 exact-host 规则继续有效。平台范围收敛不改变 Chrome MV3 / Firefox MV2 的浏览器支持与构建门禁。
- 下面能力矩阵中其他平台的记录描述遗留实现，不构成后续产品支持与功能对齐要求。现存 adapter、manifest 权限、旧设置及旧数据尚未在本轮删除；其清理应单独实施，不得静默丢弃历史资料。
- 本轮升级：资料库统一管理书签、注释与三色高亮；设置分为八个可搜索分类。圆角浅色界面支持深色与跟随页面，高亮入口固定为选区弹窗中的色块。
- 输入增强的换行、加粗、列表、公式联想与公式预览能力保留。移除官方输入框中的增强按钮与设置弹层，将全部配置迁入统一管理面板的设置中心。此决策不授权删除增强编辑能力，也不等于移除注释入口。
- 界面文案同步精简：优先短名称与直接操作说明，删除重复提示、装饰性口号及无助于决策的防御性描述；保存范围、删除后果和实际定位失败原因在相关操作处说明。
- 2026-09-12 补充：本轮只实现已讨论能力。高亮与注释相互独立，不增加高亮转注释、重新关联、待定位队列或“等待原文加载”列表状态。两类记录保存来源页面信息，管理界面提供“打开原页”；精确滚动定位只作尽力而为，失败不阻止打开原页。统一搜索索引由持久化原始记录在内存中生成，不建立重复的资料库内容存储。
- 图标重绘仅覆盖本轮资料库、设置与右下角抽屉，采用统一 SVG 视觉规范，先在原型中评审。
- 2026-09-12 最新布局确认：左侧由“资料库”和“设置”两个轮流展开的区域组成。资料库展开时展示“书签 / 注释 / 高亮”与书签文件夹，将设置按钮推至底部；点击设置后，它连续上移并展开设置分类，资料库收成顶部按钮。切回资料库时反向展开，保留各模块的选中位置。右侧保留标题、搜索、单一圆角列表和有界分页，不再重复放类型标签、文件夹下拉框或设置分类。每次显示一种类型，列表只呈现摘要，已有管理动作收进详情或“更多”；减少动作不等于删除有用的导航层次。第一阶段仅改展示与入口，沿用旧书签的 key/index/格式/后台服务，不做书签数据迁移、重写或自动修复；稳定身份升级另行讨论。
- 2026-09-12 已批准分阶段实施：高亮改为选区弹窗内的三色色块，取消画笔模式；助手消息工具栏改为向左展开胶囊，右侧显示现有字符统计与网站真实可选时间。现有底层与数据格式保持不变，允许独立高亮存储及只读时间接口。执行进度见 [实施记录](plans/2026-09-12-library-ui-implementation.md)，不得将待执行项记为已交付。

术语：

- **Driver**：站点适配 + DOM 采集/注入 + browser APIs（不得依赖 UI/Service）
- **Service**：分为 pure/domain service 与 content-facing feature service（都不得依赖 UI；前者避免直接触碰 DOM/browser APIs，后者允许处理 DOM clone / parser node / content fragment）
- **UI**：Surface 渲染与交互，默认使用 Shadow DOM；catalog 中明确登记的 light-DOM host 与 extension page 是受控例外（不得直写存储；不得包含平台差异选择器）

---

### 2026-09-27 selection and interaction corrections

- `reader.selectionToolbar` stores the default-on `copy`, `annotation` and `highlight` choices shared by ChatGPT, in-page Reader and separate Reader. The `chatgptBehavior.showPageSelectionToolbar` switch hides only the page toolbar. All three choices remain editable for Reader. Changing one preserves the other two in the panel and in storage. Hiding an action leaves saved records and keyboard copy available.
- `chatgptBehavior.pinnedPageControls` stores unique page-action IDs and defaults to `[]`. Configure pins in Settings → Buttons & shortcuts → Buttons → Page buttons. Changes take effect after a successful save. Hiding an action preserves its pin preference. `showInputEnhancementControl` defaults to true and controls the drawer entry independently of whether enhancement is running. The popover and Settings edit the same `inputEnhancement` snapshot, preserving the availability/enabled gate and child preferences.
- The eight Settings categories include a shared Content rules dialog under Reading. Reader-only controls move to the Reader header panel without removing their stored preferences; the existing code option is labeled as syntax highlighting because it does not hide code. The default accent remains sapphire blue, and schema version 5 merges new fields with defaults.

### 2026-10-14 compact page controls and feedback cleanup

- Lower-right page controls use a 24px button target and 16px glyph, shared with the Buttons settings preview; the drawer, pinning and keyboard behavior are unchanged. Input Enhancement's Enter-to-newline row in both Settings and the page popover explains the native alternative: avatar → Settings → Keyboard → change Send message to Cmd/Ctrl+Enter, then turn off the extension option if desired. This is guidance only: existing preferences and key handling are unchanged.
- Feedback email subjects identify AI-MarkDone and the current Chrome/Firefox browser, using the shared browser detector. Unknown environments keep the generic subject; no conversation text, URL or email body is added automatically. The recipient and copy-email action are unchanged.
- Feedback offers email first, followed by the QQ group and product website. It omits the expired Xiaohongshu group invitation. About retains the author’s Xiaohongshu profile. Retired-target cleanup boundaries are defined in [BROWSER_COMPATIBILITY.md](architecture/BROWSER_COMPATIBILITY.md).

### 2026-10-07 annotation editing, content fidelity, and writing

- Page and Reader annotation editing share a nonmodal floating editor. Outside clicks continue reading; the title bar moves the editor; minimize/expand retain its input. Only explicit Save (or the existing Ctrl/Cmd+Enter shortcut) submits an annotation. Typing, blur, close, teardown and page exit do not read or write recovery drafts. Close/Escape and Discard edits discard unsaved changes; Delete remains a separate confirmed action. Failed saves retain the input for retry. Reader redraws retain the editor DOM; source changes close the editor without saving. Saved ChatGPT annotations with verified identity always persist to the local Library. The persistence switch is retired; explicit Save still submits the editor, while typing and closing do not.
- Code extraction and Markdown cleanup preserve code indentation, blank lines, language and inline-code delimiters. Fences grow when their contents contain backticks. Whole-message Copy, Reader, Markdown/PDF/PNG and the existing weighted character counter share regression samples. Partial code selections and Copy code retain their literal-source behavior.
- The October 7 feedback retest captured ChatGPT's current native code DOM: `data-markdown-copy="code-block"` may be a `div` containing CodeMirror or a plain `code`; `inline-code` may be a `span`. The ChatGPT driver maps those observed markers to code semantics in its clone, removes `exclude` controls, and preserves editor language metadata. Arbitrary unmarked containers are not guessed to be code blocks. Regression input includes the reduced live reply and native clipboard/Reader/export checks in Chromium and Firefox.
- Empty preserved source falls back to the readable body; source-only changes refresh Reader output. PDF uses wrapping code, non-scrolling tables, repeated table headers, heading/row pagination guidance, bounded image loading and print-document formula fitting. The isolated print iframe remains the host-print boundary.
- Chinese and English interface copy follows [WRITING.md](WRITING.md). Maintainer review concentrates on product positioning, first-use/long help, author content, integration instructions and data/storage promises. Directory failures provide a localized next step. Supported browser targets are defined in BROWSER_COMPATIBILITY.md.

### 2026-09-28 shared content cleanup

- Capture preserves the recoverable assistant Markdown source alongside the established default-cleaned body. The source is optional for older snapshots and omitted when identical to the default body. UI chrome removal and HTML safety sanitization remain fixed, never user-configurable.
- `content.preserveLinks` defaults to false and `content.includeCodeBlocks` defaults to true. The shared projection applies to Reader display, whole-message Markdown copy, and Save Messages Markdown/PDF/PNG export. Default settings read the existing cleaned body unchanged; non-default settings project from preserved source, so toggles do not recapture messages or mutate bookmarks, annotations, or explicit selection copy.
- The Reader header gear opens a compact, scrollable, anchored list for Reader-only display and annotation preferences. Global Settings no longer duplicates Reader-only rows; Reading provides a content-rules configuration dialog for the two cross-surface rules. The old `reader.renderCodeInReader` value keeps its syntax-highlighting behavior and is not reused to omit code blocks.

- ChatGPT page selection copy treats a selection entirely inside one code block as literal text when the block is incomplete. Preserve whitespace and formula-like source without fences or formula-format rewriting; complete code blocks retain Markdown fences. Both the shortcut and floating Copy action use the same snapshot. Other incomplete cross-block structures retain strict validation.
- Selecting part of a rendered formula copies its complete authoritative formula source. A one-glyph TextQuote must not take precedence over formula closure. The mounted formula still needs an adapter-proven source; visual glyphs are never used as TeX.
- Composer formula previews follow caret click, keyboard movement and input events; mouse movement no longer opens them. The floating preview uses the space above or below the editor and follows the current line in tall editors. Oversized equations support scrolling and Fit formula. A pending update may keep the prior image for up to 420 ms within the same formula, with export disabled. Recheck the active formula and token before accepting a suggestion or an export. Dismiss on focus leaving both the editor and preview. Ignore composition and stale results. A ready preview offers the enabled PNG/SVG/MathML copy and PNG/SVG save actions through the existing asset renderer; its preferences are independent of rendered-formula hover preferences. PNG copy/save default on, while SVG and MathML default off. Export uses authoritative TeX and the shared formula font-size setting, not a screenshot.
- Directory rail expansion and preview share a 400ms close delay and remain open while either surface owns pointer or keyboard focus. Sending position restore accepts negative positions in reverse-flex scroll containers.
- Directory Previous/Next controls dock vertically at the viewport bottom right above the brand button. Their existing `showMessageStepper` switch appears in Buttons → Directory; Left/Right keyboard navigation remains separately configurable. The lower-right drawer no longer contains these arrows.

### 2026-10-02 功能全览与管理面板

- 设置的八个分类和下方五个信息入口（功能全览、更新日志、常见问题、关于作者、反馈）共享一个侧栏滚动区域，二者之间以分隔线区分；好友迹与请我喝咖啡保留在底部固定区域。信息页仍在同一个管理面板中打开。
- 设置 → 输入与提示词是“输入反斜杠时联想提示词”的唯一编辑入口。快捷键页显示已确认的状态，点击“前往输入与提示词”会清空搜索、切换分类并聚焦开关。保存失败时恢复原值。
- 资料库批量管理中，“选择本页”只作用于当前页。“全选当前结果”和“反选当前结果”作用于当前筛选范围内的全部分页。
- 功能全览是完整的用户用法目录，不是原理说明、路线图或修复承诺。页面内的专业名词沿用统一术语；可复用指令称“提示词”，原对话用户消息称“提问”，两者不得混用。
- 全屏只改变管理面板的尺寸，不重建内容或清空当前状态。全屏状态只在本次打开期间保留，不进入配置文件、设置 schema 或资料数据。
- 界面及 FAQ 统一称管理面板、资料库、阅读器/独立阅读器、目录/标题大纲、提问/提示词、注释/高亮、摘录区/固定按钮；代码名称与存储字段保持兼容。书签摘要真实行为为提问和回复分别判断长度，超过 500 个字符时保留开头 250 和结尾 250 个字符；省略号为展示连接符，不宣称最终字符串恰好 500 字符。

## A) Product Decisions（产品决策）

这些决策属于当前稳定产品行为。改动必须更新本文件并补齐回归证据。

| Topic | Decision | Rationale |
|---|---|---|
| Platform support policy | Capability behavior and support level are defined here; implementation inventory lives in `CURRENT_STATE.md` | 把“产品能力/支持承诺”与“当前实现路径”分开治理，减少文档职责混叠。 |
| UI entrypoints | **No legacy global toolbar**; compact global page controls are allowed only for ChatGPT navigation, bookmarks, Prompts, and Detached Reader | 减少注入点与 UI 干扰；常规消息动作仍聚焦“每条消息工具栏 + ReaderPanel”，但右下角 ChatGPT message stepper 所在的页面级控制组可承载低频全局动作。ChatGPT 管理面板入口、Detached Reader 和 Prompts 不属于单条消息 toolbar 动作，应放在同组全局按钮中。 |
| Action icon click | Background sends `ping` → `ui:toggle_toolbar` → Content toggles **BookmarksPanel** | 扩展图标作为稳定入口；点击前先轻量确认当前 ChatGPT tab 的 content script 可达，失效 tab 静默降级，页面恢复后通过 `content:ready` 重新接回。 |
| Per-message toolbar placement | Official action bar row; verified Deep Research report-stack anchor only | 普通消息仍只进入官方 action row，缺失时不做正文 fallback；唯一例外是已验证的 Deep Research 报告锚点。ChatGPT 工具栏按直接 `assistantMessageId` 绑定当前 mounted DOM：官方 action row 已出现且消息非 streaming 即可挂载，不等待内容池。当前消息正文动作照常，跨消息列表与书签 position 后续由池补充；重挂保持单例。 |
| Injection algorithm | ChatGPT: one Page Monitor → 5.3 GET seed + DOM-local current actions + one accumulated pool | `ChatGPTPageIndex` 是唯一 DOM Observer。Chrome/Firefox document-start bridge 只观察宿主自己的 same-origin JSON GET，并通过同一 Repository 写入 `get` seed；Toolbar、当前消息 Copy/Reader/Export、选区复制与注释只处理用户正在操作的 mounted message；Host Monitor 每次合并 capture 读取一次完整外层槽位序列，并把 DOM 正文及所属 `hostSlotId` 汇入 Repository。空槽不转换正文，动态 `conversation-turn-N` 不参与排序。扩展不主动 conversation GET/POST，不新增第二 Observer、Repository、轮询或逐消息重试。 |
| Heavy feature loading | Reader, Bookmarks, Save dialogs, Copy PNG, and formula assets load only on first real use | 页面启动只加载工具栏、目录、路由与轻量 controller/port；打开 Reader/Bookmarks、保存消息/书签、执行 Copy PNG/公式资产动作或首次公式 SVG preview 时，才经同一个 lazy content-feature façade 从扩展自身 origin 加载对应 ES module chunks。模块失败可在下一次用户动作重试；不得从 ChatGPT origin 请求 chunk，也不得因 lazy loading 改变按钮、面板或导出语义。 |
| UI Surface system | One appearance value, explicit appearance scopes, shared Surface lifecycle, family-owned chrome, and executable coverage | 页面内 UI 统一接收不可变 `AppearanceSnapshot`，并通过 page、ShadowRoot 或已登记的 light-DOM `AppearanceScope` 应用 token；`SurfaceSession` 为 panel/modal/anchored/inline 提供 focus、dismiss、position、motion 和 teardown 合同，feature controller 只保留业务编排与 adapter-owned geometry。每个用户可见 Surface 都必须在 design catalog 与 test-only coverage manifest 中登记真实入口、owner、responsive contract、Chrome/Firefox 目标、trigger test 和真实组件 fixture。该收敛不改变用户 workflow、设置 schema、runtime protocol 或 heavy-feature lazy boundary。 |
| Image export architecture | Three user entries, two semantic inputs, one message-card profile | 当前消息 Copy PNG、Save Messages PNG 与单公式 PNG/SVG/MathML 保留原入口和交付行为。两个消息入口都提交 `ExportDocumentV1`，由 `message-card-v1` 在 content runtime 内编译为闭合静态 DOM，并通过同一个 `renderPngBlob()` 分段栅格化；消息导出不再依赖 iframe handshake。authoritative TeX 公式资产继续使用按需 extension-origin `export-renderer.html`，`dom-only` 公式 PNG 继续使用唯一 content-side compatibility adapter。所有 clipboard/download 副作用仍由 content driver 持有。 |
| Formula source output | Click-copy and Markdown source copy/export use the same 5-format model, with separate settings for single-formula clicks and whole-message Markdown exits | 保持 Reader/renderer 内部 Markdown canonical，只在剪贴板或 Markdown 文件写出前转换公式 wrapper；用户可以分别控制“点单个公式复制”和“复制/保存整段 Markdown 源码”的输出习惯。 |
| ChatGPT message navigation | Optional AI-MarkDone directory rail, on by default for new installations, plus lower-right controls | AI-MarkDone 目录条与 lower-right controls 继续由同一 Conversation Surface 驱动。Chrome/Firefox 普通进入先尝试 5.3 source seed；成功时进入可用的 `get` 状态，失败时保持 DOM partial。打开或切换对话时不自动刷新页面，仅通过右下角的“刷新消息目录”按钮手动刷新；书签跨会话使用真实 `?messageId=<id>`，同页失败不自动刷新。Directory、同页书签、Stepper、Reader 与跨页 bookmark restore 共用同一个 `ConversationNavigationCoordinator` 和 target materialization executor，以及 source/hydration/alignment 单次至多 15 秒预算；DOM correction 以稳定 assistant ID 覆盖 GET 正文，外层 DOM slot 骨架覆盖 provisional source order。目录内容更新保留列表位置和焦点，阅读时当前条目在目录内尽量居中；目录与 Stepper 的重复点击取消旧请求并重新寻址，临时 turn ID 或序号变化时按唯一 assistant ID 跟随当前消息。消息书签按 conversation ID + assistant message ID 定位，旧序号仅供显示；缺少可靠 ID 时只打开原会话并提示，不误跳到其他消息。官方导航隐藏继续由 `hideOfficialNavigation` 控制。字数统计、当前消息复制、Copy PNG 和公式动作仍只消费当前 DOM；Directory、Reader、Save Messages 消费同一 ordered snapshot。 |
| ChatGPT send position restore | Optional, default-on page behavior under `chatgptBehavior.restorePositionAfterSend` | 发送后恢复阅读位置默认开启，只在用户主动发送时短生命周期 arm：记录主滚动容器和顶部附近 turn anchor，ChatGPT 跳底或水合位移后尽快 instant restore；用户可在 ChatGPT Settings 关闭；当有效的 `chatgptBehavior.inputEnhancement.enterKeyNewline` 开启时，官方输入框普通 Enter 被视为换行而非发送，Cmd/Ctrl + Enter 仍按发送处理；用户手动滚动、触摸、指针/键盘导航、官方滚到底部或显式 Reader/Bookmark 导航会释放，不进入 Reader/Export/Copy/Bookmark 正文链路。 |
| ChatGPT Input Enhancement | Settings → Input & Prompts → native official-composer edits | 总开关展示 `available && enabled`。关闭保留旧偏好，主动开启才同时启用两项；换行、粗体、列表及公式增强分别配置。输入框中的配置按钮、弹层已移除；普通 Enter 换行在 document capture 阶段先于网页输入框外层发送监听处理，其他快捷键仍由输入框处理。现有范围编辑、CommonMark 列表、公式助手和发送快捷键逻辑保持不变。 |

---

### Shipped — Reader annotation persistence and manager v1

本节记录当前已交付的产品合同与边界。

| Capability | Shipped behavior | Acceptance boundary |
|---|---|---|
| ChatGPT annotation persistence | verified ChatGPT conversation 的注释在用户点击保存后写入 extension profile-local `storage.local`；官网 Reader 与 detached Reader 共用 durable 记录 | 仅支持 `chatgpt.com` / `chat.openai.com`；document identity 为 verified `conversationId`，不按 URL、host 或 workspace 分区。旧保存开关已移除，无法建立有效 document identity 的注释仍为页面内存行为；Gemini、Claude、DeepSeek 保持现有内存行为。 |
| ChatGPT page selection | 助手回复选区 → 复制、注释、雾蓝、奶油黄、浅珊瑚红，按主题显示圆角胶囊 | 复用唯一选区协调器。页面与 Reader 共用“选区含支持内容即提供色块”的资格规则，显示时只做有界 DOM 检查，保存时完整捕获并校验。正文、表格、部分行内代码和有可靠源码的完整公式可组合保存为一个 ID/颜色/修订；装饰图标、围栏代码及控件、图表、图片、嵌入、不透明块及不完整公式跳过，不因它们拒绝其他支持部分；纯空白/纯不支持内容不提供色块。新公式段按 TeX 源码、显示模式和前后文确认，文字段沿用既有过滤文字轴；任何段失配/歧义则保留记录但不猜位置。超限或无法证明的保存明确提示调整选区，不截断写入。摘录保留文字及公式源，不重建特殊块；复制/注释源码和旧记录格式保持不变。 |
| Annotation manager | 资料库 → 注释；Reader 和页面的原注释管理入口继续可用 | 保留编辑、删除、复制、当前会话插入及模板配置入口。资料库还合并当前页面与 Reader 的内存注释；读取失败单独显示，原页链接不依赖定位成功。 |
| Exact source navigation | 同会话直接定位；跨会话创建新 ChatGPT tab，验证 conversation/message identity 后自动打开 Reader 并聚焦注释 | 只能命中 exact assistant message 与注释；无法唯一重锚时保留并标记 `unanchored`，不得静默迁移到相似文本。 |
| Local storage boundary | Background 作为 durable 记录的唯一写入方，每 conversation 一个 versioned bundle，不建立第二个持久化 index | 已进入 bundle 的记录支持刷新、扩展 reload、浏览器重启恢复；扩展卸载或清除扩展数据后本地注释消失。当前不做实时云同步；已持久化注释可经完整资料库文件及 Google Drive 备份导入/恢复。 |

### Implemented — ChatGPT DOM-authoritative tab-local content pools

本能力已落地到生产 content runtime，但在真实 Chrome/Firefox 安装扩展验收完成前，不宣称 release-level fully shipped。ChatGPT 当前消息动作直接读取 mounted DOM；Repository 只维护跨消息累积内容。`data-message-id` 是稳定正文键，最外层 `data-turn-id-container` 是最终 DOM 位置键；5.3 GET mapping order 只作为初始 provisional order。Repository 内部保留空槽骨架，历史正文稍后加载时原位填充；公共 V1 仍只发布已获得正文的稠密 turns。会动态重编号的 `conversation-turn-N` 不作为 ordinal。SPA A→B→A 可恢复各自池，虚拟化不删除已获得内容。公式继续完全 DOM-local。普通进入保持 `historyStatus=partial`，GET seed 为 `get`；当前 runtime 不通过自动 sweep 发布 `complete`；扩展主动 conversation GET/POST 恒为零。

| Capability | Implemented contract | Acceptance boundary |
|---|---|---|
| Stable ChatGPT content port | Official action row + completed assistant DOM → one tab-local conversation pool with `idle/syncing/ready/unavailable` lifecycle; DOM materialization remains a separate content-runtime port | 初始化、相关 mutation、`pageshow`、`resume` 与重新可见时复用唯一 PageIndex 扫描；相同消息正文相同则忽略、变化则覆盖，虚拟化移除不删池；无逐消息 timer、轮询、主动历史请求、跨刷新持久化或新权限 |
| Provider-neutral semantic content | Canonical Markdown → `SemanticContentModuleV1.compile / resolve / project`; native Range → explicit-action selection resolver | 上层不暴露 mdast；拖选只定位 Range。复制/注释时优先复用匹配的 canonical projection，缓存缺失或陈旧时编译当前仍连接的 owning message DOM；跨消息、detached 或 streaming selection fail closed。 |

## B) Capability Matrix（能力矩阵：Copy + Reader）

### B.1 Copy（Markdown + LaTeX click-to-copy）

| Capability | Entry / API | Key files | Tests | Acceptance |
|---|---|---|---|---|
| Copy Markdown for **current message** | MessageToolbar `Copy Markdown` → verified canonical current `ReaderItem` (pending: mounted DOM read-only) → shared canonical Markdown clipboard finalizer | `src/ui/content/controllers/MessageToolbarOrchestrator.ts`, `src/services/reader/readerMarkdownCopy.ts`, `src/services/copy/canonicalMarkdownCopy.ts`, `src/drivers/content/clipboard/clipboard.ts` | `tests/unit/ui/content/messageToolbarOrchestrator.fold-action.test.ts`, `tests/unit/ui/content/messageToolbarOrchestrator.copy-png.test.ts`, `tests/unit/ui/content/MessageToolbar.test.ts` | 已入池的当前消息复用共享 canonical `ReaderItem`；入池前只转换该 mounted message 供只读动作，不等待整页、不使用最后一条 fallback。Copy 与 Copy PNG 可在同一稳定消息 revision 内共享 Reader item；该消息正文 mutation 后精确失效。公式 wrapper 仍只在剪贴板出口按设置转换。书签是独立持久语义，继续要求 canonical identity 与 pool-proven position。 |
| Copy PNG for **current message** | MessageToolbar `Copy Markdown` hover action → fresh current `ReaderItem` → one-section `ExportDocumentV1` → content-side `renderPngBlob()` → image clipboard | `src/services/reader/readerContentSource.ts`, `src/services/copy/copy-turn-png.ts`, `src/services/export/messageExportDocument.ts`, `src/services/export/messagePngRenderer.ts`, `src/drivers/content/export/renderPng.ts`, `src/drivers/content/clipboard/copyImageToClipboard.ts`, `src/ui/content/MessageToolbar.ts` | `tests/unit/services/copy/copy-turn-png.test.ts`, `tests/unit/services/export/messageExportDocument.test.ts`, `tests/unit/services/export/messagePngRenderer.test.ts`, `tests/unit/drivers/content/export/renderPng.test.ts`, `tests/unit/drivers/content/clipboard/copyImageToClipboard.test.ts`, `tests/unit/ui/content/messageToolbarOrchestrator.copy-png.test.ts` | hover 次动作只提交当前消息；与 Markdown Copy 共享 fresh current `ReaderItem` source。消息通过闭合 `message-card-v1` profile 在 content runtime 内生成一张 PNG，不依赖 renderer iframe。普通剪贴板失败继续下载已生成的单图。 |
| Copy Markdown for **last message** (dev helper) | `copyMarkdownFromPage(adapter)` | `src/services/copy/copy-markdown.ts` | `tests/integration/copy/copy-markdown.chatgpt.test.ts` | 仅用于开发/调试；非 UI 验收入口。 |
| Rule-based conversion stability (whitespace/indent/newlines) | Copy pipeline | `src/services/markdown-parser/**` | `tests/parity/copy/*` + goldens | golden 对齐作为输出真值。 |
| Platform noise filtering (structural only) | `adapter.isNoiseNode()` + placeholder | `src/drivers/content/adapters/*`, `src/services/copy/copy-markdown.ts` | parity fixtures | 噪声过滤不基于文本，避免 i18n 漂移。 |
| Streaming guard (pending state) | `adapter.isStreamingMessage()` → disable actions | `src/ui/content/controllers/MessageToolbarOrchestrator.ts` | (covered by manual) | 流式阶段禁用按钮，不影响注入与后续重试。 |
| LaTeX click-to-copy | Enable on injected ChatGPT message containers, formula platform roots, or direct formula elements; Settings `formula.clickCopyMarkdown` gates click interception, `formula.clickCopyFormulaFormat` chooses the copied wrapper | `src/drivers/content/math/math-click.ts`, `src/drivers/content/adapters/parser/chatgpt.ts`, `src/core/latex/extractLatexSource.ts`, `src/runtimes/content/formulaOnlyRuntime.ts`, `src/runtimes/content/formulaPlatformParsers.ts`, `src/core/settings/formula.ts`, `src/core/math/formulaSourceFormat.ts` | `tests/unit/core/latex/extractLatexSource.test.ts`, `tests/unit/core/math/formulaSourceFormat.test.ts`, `tests/unit/drivers/math-click.test.ts`, `tests/unit/ui/content/FormulaAssetHoverController.test.ts`, `tests/unit/runtimes/content/entry.test.ts`, `tests/unit/runtimes/content/formulaOnlyRuntime.test.ts`, `tests/unit/services/settings/settingsService.test.ts`, `tests/unit/ui/bookmarks/settingsTabView.test.ts` | 默认开启，在不破坏页面交互的前提下复制公式源码；点击单公式可选择 Markdown `$...$` / `$$...$$`、LaTeX `\(...\)` / `\[...\]`、raw LaTeX、`equation` 或 `equation*`。`equation` / `equation*` 只用于 display math，inline math 仍输出 `\(...\)`。该设置不控制整段 Markdown 复制，整段复制/下载由 `formula.markdownCopyFormulaFormat` 单独控制。ChatGPT 的 parser Adapter 从当前 semantic wrapper（例如祖先 `data-math-source`）恢复 authoritative TeX，content composition root 必须把该 Adapter 同时注入 click 与 asset controller；UI 不猜 KaTeX visual text。关闭 `formula.clickCopyMarkdown` 后点击公式不复制、不拦截宿主事件，但不影响仍启用的公式图片 hover 动作。ChatGPT 由完整 message toolbar 注入链路启用，并由一个共享 document observer 服务所有已启用消息；重复 enable 与公式 gate 未变化的 settings update 不重扫消息，detached message 释放 listener，同页 reparent 保持交互。Gemini、Claude、DeepSeek 由 formula runtime 在 bounded formula roots 上启用平台 `MarkdownParserAdapter` 的公式子链路，使用各自 `isMathNode`、`extractLatex` 与 `isBlockMath` 完成识别、源码提取和块级判定。 |
| Formula PNG/SVG/MathML copy and save | Hover a formula → enabled subset of `Copy as PNG` / `Copy as SVG` / `Copy as MathML` / `Save as PNG` / `Save as SVG`; Settings `formula.assetActions` gates visibility and `formula.assetFontSizePx` controls single-formula assets | `src/drivers/content/math/math-click.ts`, `src/runtimes/content/formulaPlatformParsers.ts`, `src/ui/content/controllers/FormulaAssetHoverController.ts`, `src/services/math/formulaAssetActions.ts`, `src/services/export/exportRenderer.ts`, `src/runtimes/export-renderer/formulaAssetCapability.ts`, `src/drivers/content/export/renderFormulaDomAsset.ts`, `src/core/settings/formula.ts` | `tests/unit/drivers/math-click.test.ts`, `tests/unit/runtimes/content/formulaOnlyRuntime.test.ts`, `tests/unit/ui/content/FormulaAssetHoverController.test.ts`, `tests/unit/services/math/formulaAssetActions.test.ts`, `tests/unit/services/export/exportRenderHostProtocol.test.ts`, `tests/unit/services/export/exportRenderHostClient.test.ts` | 五个 hover 动作继续共用平台公式提取入口；PNG 复制和保存默认开启，其余默认关闭，已存 action 选择不丢。取得 authoritative TeX 时，MathJax 在统一 export renderer 内生成一次 standalone SVG；SVG 直接交付，PNG 从同一 SVG 等比栅格化，MathML 由同一 renderer 生成，并把页面字号、前景色、display mode 显式传入。平台只提供文本、`outerHTML` 或 heuristic source 时必须标记为 `dom-only`：PNG 只走唯一 DOM compatibility adapter，SVG/MathML 稳定返回 `SOURCE_UNAVAILABLE`，不得把猜测文本冒充 TeX。公式 PNG 始终保持完整单图，极端尺寸可低于 1x 等比缩放；SVG 是无损出口。 |
| Formula source format for Markdown exits | Toolbar Copy Markdown, Reader Copy, Reader selection source copy, ChatGPT native-selection copy, message bookmark Markdown copy, Detached Reader copy, and Save Messages Markdown download | `src/core/math/formulaSourceFormat.ts`, `src/services/copy/canonicalMarkdownCopy.ts`, `src/services/reader/readerMarkdownCopy.ts`, `src/services/export/saveMessagesMarkdown.ts`, `src/services/export/saveMessagesFacade.ts`, `src/ui/content/reader/ReaderPanel.ts`, `src/ui/content/bookmarks/BookmarksPanelController.ts`, `src/ui/content/export/SaveMessagesDialog.ts`, `src/runtimes/content/entry.ts`, `src/runtimes/content/formulaOnlyRuntime.ts`, `src/runtimes/reader/entry.ts` | `tests/unit/core/math/formulaSourceFormat.test.ts`, `tests/unit/services/reader/readerMarkdownCopy.test.ts`, `tests/unit/ui/reader/readerPanel.atomicSelection.test.ts`, `tests/unit/services/export/saveMessagesFacade.test.ts`, `tests/unit/ui/reader/readerPanel.presentation.test.ts`, `tests/unit/ui/export/saveMessagesDialog.test.ts`, `tests/unit/runtimes/content/entry.test.ts`, `tests/unit/runtimes/content/formulaOnlyRuntime.test.ts` | `formula.markdownCopyFormulaFormat` applies only at source-output exits. Clipboard exits share `canonicalMarkdownCopy`; the rewriter must use `remark-parse` + `remark-gfm` + `remark-math` positions instead of global regex, protect code spans/fences and non-math Markdown, force inline-safe output inside tables, and fall back to the original Markdown on parser failure. It must not affect Reader rendering, PDF/PNG export, bookmark storage, ReaderItem collection, or single-formula PNG/SVG/MathML asset actions. |

#### Copy goldens（回归策略）

- Goldens：`tests/fixtures/expected/copy/chatgpt/<fixture>.md`
- Parity tests：从 ChatGPT mocks 读取 fixture，跑 rewrite pipeline，对比 golden
- Golden 更新脚本：`scripts/update-copy-goldens.ts`（ChatGPT-only，用于“有意识更新 baseline”，不进入默认 test 流）

#### LaTeX click safety guard（必须落实，避免破坏宿主页面）

当 LaTeX click 默认开启或被用户重新开启时，必须满足：

- selection 非空（用户正在选择文本）时 **不触发复制**，不拦截事件链。
- 仅在确认要复制时才 `preventDefault/stopPropagation`（尽量不干扰宿主交互）。
- hover 公式时可以展示 Settings 允许的单公式 PNG/SVG 复制与保存动作；这些动作必须继续消费同一份平台公式提取结果及其 source confidence，不得增加第二套公式源码解析链路或把 heuristic 文本升级成 authoritative TeX。

---

### B.2 Reader（MVP）

| Capability | Entry / API | Key files | Tests | Acceptance |
|---|---|---|---|---|
| Open ReaderPanel from a message toolbar | MessageToolbar `Reader` → current snapshot `readerContentSource` → `ReaderPanel.show(items, startIndex, theme, { profile, actions? })` | `src/ui/content/reader/ReaderPanel.ts`, `src/services/reader/readerContentSource.ts` | `tests/unit/services/reader/readerContentSource.test.ts`, `tests/unit/ui/content/messageToolbarOrchestrator.fold-action.test.ts`, `tests/integration/reader/reader-panel.test.ts` | 点击任意消息 Reader 立即读取已发布快照；ChatGPT Reader 打开入口消费共享 `ReaderItem[]`，不自行选择 DOM 正文来源。显式 clicked assistant element 的唯一 `data-message-id` 必须先映射到 canonical `assistantMessageId`，不能被 hydration 后变化的 host wrapper/turn ID 否定；无直接消息身份时才允许 materialized containment，无法唯一映射则 fail closed。Reader header refresh 只冲刷已观察到的本地 DOM 工作并重新读取同一 source，不触发网络或未加载历史获取；随后按 `roundId` / `assistantMessageId` / `userMessageId` 的唯一匹配保留当前页，只有完全缺少 canonical identity 的 legacy item 才允许唯一 position fallback。 |
| Open separate reader tab from the lower-right page controls | Lower-right Separate reader button → first-use experimental notice modal → confirm → current snapshot `readerContentSource` → `readerSession:create` → extension page `reader.html#sessionId=...` → shared fullscreen `ReaderPanel.show(...)` | `src/ui/content/controllers/ChatGPTMessageStepperController.ts`, `src/ui/content/controllers/MessageToolbarOrchestrator.ts`, `src/runtimes/background/handlers/readerSession.ts`, `src/runtimes/reader/entry.ts`, `src/services/reader/readerSessionSnapshot.ts` | `tests/unit/runtimes/background/readerSession-handler.test.ts`, `tests/unit/runtimes/content/entry.test.ts`, `tests/unit/runtimes/reader/entry.test.ts`, `tests/unit/services/reader/readerSessionSnapshot.test.ts`, `tests/unit/contracts/protocol.test.ts`, `tests/unit/ui/content/controllers/ChatGPTMessageStepperController.test.ts`, `tests/unit/ui/reader/readerPanel.presentation.test.ts` | Detached Reader 入口读取当前已发布快照，不为普通打开等待重新发现；显式 refresh/draft/send/locate 仍通过 extension runtime 回源 ChatGPT tab 执行。其余独立页、实验提示、session 绑定、渲染与安全约束保持不变。 |
| Reader display settings and resizing | Reader header gear → compact anchored settings list → default size, typography, content width, syntax highlighting, outline, annotation preferences; Reader panel resize handle persists panel ratios | `src/core/settings/types.ts`, `src/ui/content/reader/ReaderPanel.ts`, `src/ui/content/reader/readerPanelTemplate.ts`, `src/runtimes/reader/entry.ts` | `tests/unit/services/settings/settingsService.test.ts`, `tests/unit/ui/bookmarks/settingsTabView.test.ts`, `tests/unit/ui/reader/readerPanel.presentation.test.ts`, `tests/integration/reader/reader-panel.test.ts` | Reader header 的 settings icon 仍是完整 Reader 设置入口；全局 Settings 不再复制 Reader 专属项；Prompt Library 仍保留通用入口，内容保留规则在全局 Settings 单独管理。Reader 顶栏设置采用紧凑的 anchored 列表，包含 default open size（`fullscreen`/`panel`，默认 `fullscreen`）、Reader 正文字号 `bodyFontSizePx` 的 `- / +` 即时预览、正文最大宽度滑块、独立阅读器首次提示重置、代码语法高亮、outline、annotation prompt 位置、annotation sort mode、prompt 管理与 annotation copy template 管理，不展示额外 footer 说明。Fullscreen surface 占满可视区域；panel 模式居中显示。panel resize 从右下角 handle 触发中心对称缩放，`dx/dy` 同时扩大或缩小两侧，保存 viewport `widthRatio/heightRatio` 而非绝对 px；viewport 尺寸变化后按 ratio 重算并 clamp 在可视区内。拖拽只改变 Reader shell presentation，不改变 Markdown source、分页、复制、发送、注释、Sticky 或 runtime protocol 合同。 |
| Shared update notice in Reader | `ReaderPanel.show(..., { profile: 'conversation-reader' })` → shared changelog notice presenter → `bookmarks:changelogNotice:get/ack` | `src/ui/content/reader/ReaderPanel.ts`, `src/ui/content/changelog/ChangelogNoticePresenter.ts` | `tests/unit/ui/reader/readerPanel.presentation.test.ts`, `tests/unit/ui/bookmarks/bookmarksPanel.test.ts` | 更新后首次打开 Reader 也会展示更新日志提示；Reader 与管理面板共用同一条 ack 状态，因此同一版本只提示一次。 |
| Pagination (Prev/Next + index/total) | ReaderPanel internal state | `src/ui/content/reader/ReaderPanel.ts` | integration test + `tests/unit/ui/reader/readerPanel.navigation.test.ts` | 可翻页且 index/total 正确；页数超过 10 时，底部分页器最多显示 10 个页码点，中间页使用 `3 + ellipsis + 4 + ellipsis + 3` 的窗口，靠近开头/结尾时合并重叠窗口并保留当前页附近的前后页，避免长对话页码挤压或遮挡。 |
| ChatGPT open Reader canonical sync | `ConversationContentSourceV1` DOM snapshot → `readerContentSource` → `ReaderPanel.replaceItems()` | `src/services/content/ConversationContentRepository.ts`, `src/runtimes/content/ChatGPTConversationHostMonitor.ts`, `src/services/reader/readerContentSource.ts`, `src/ui/content/reader/ReaderPanel.ts` | `tests/unit/services/content/ConversationContentRepository.scenario.test.ts`, `tests/unit/ui/content/messageToolbarOrchestrator.fold-action.test.ts`, `tests/integration/content/chatgpt-content-discovery.lifecycle.test.ts`, `tests/integration/reader/reader-panel.test.ts` | Reader 已打开时直接消费同一 V1 semantic snapshot；Reader 不建立自己的正文 fallback。正文与页集合只包含当前标签页生命周期内已从完成消息 DOM 获得的 turns；消息 DOM 被虚拟化移除后，已入池正文继续保留。稳定内容增长时追加 ready tail 且不切走当前页；SPA 会话切换时恢复对应的标签页内池。所有异步结果在写入前校验 projection/content token，旧结果直接丢弃。 |
| Render Markdown + sanitize | `SemanticContentModuleV1` reader-structure projection + dedicated `renderMarkdown(markdown)` HTML pipeline | `src/services/semantic-content/SemanticContent.ts`, `src/services/renderer/renderMarkdown.ts`, `src/services/markdown-parser/rules/block/TableRule.ts`, `src/core/export/katexAssets.ts`, `src/ui/content/reader/ReaderRendering.ts`, `src/ui/content/reader/ReaderPanel.ts` | `tests/unit/services/semantic-content/SemanticContent.test.ts`, `tests/unit/services/renderer/renderMarkdown.test.ts`, `tests/unit/services/copy/copy-markdown.contract.test.ts`, `tests/unit/ui/reader/readerRendering.test.ts`, `tests/unit/ui/reader/readerPanel.presentation.test.ts` | Reader atomic units 与 outline 只来自 Semantic Content projection；HTML、KaTeX、highlight 与 sanitize 仍由独立 render Module 持有。XSS 清洗门禁必须存在；GFM 表格单元格里的标准 `$...$` 公式以及从页面 HTML 表格提取出的 KaTeX 公式都必须保留为可再次渲染的 Markdown math。Reader 渲染出 `.katex`/`.katex-display` 后必须挂载 KaTeX visual assets：Shadow DOM 内注入 KaTeX selector/layout CSS 并保留本地 `vendor/katex/katex.min.css` link fallback；KaTeX `@font-face` 必须在 document 层注册，以便 detached Reader 在没有 ChatGPT 页面全局字体的情况下仍能正确排版。该要求同时适用于官网内 Reader 与 detached Reader。Reader fenced code block chrome 提供每块代码独立的 word-wrap toggle；`latex`/`tex` 默认开启 wrap，其他语言默认保留横向滚动。Mermaid 图表渲染不属于 Reader 支持范围；Mermaid fenced code 只按普通代码块保留源码，不再接入独立 renderer、iframe 或预览层。 |
| Tokenized Markdown rendering | Reader uses the shared markdown theme and sanitize pipeline | `src/ui/content/reader/ReaderPanel.ts`, `src/ui/content/reader/readerPanelTemplate.ts`, `src/services/renderer/renderMarkdown.ts` | unit + governance + acceptance | Reader 正文始终使用默认 tokenized Markdown 主题；主题只影响正文视觉，不改变 Reader shell chrome。 |
| Reader heading outline navigation | `renderMarkdownForReader().outlineItems` → ReaderPanel right-side outline rail; Reader settings dialog `reader.showOutlineInReader` controls visibility | `src/services/renderer/renderMarkdown.ts`, `src/ui/content/reader/ReaderPanel.ts`, `src/ui/content/reader/readerPanelTemplate.ts` | `tests/unit/services/renderer/renderMarkdown.test.ts`, `tests/unit/services/settings/settingsService.test.ts`, `tests/unit/ui/reader/readerPanel.navigation.test.ts`, `tests/integration/reader/reader-panel.test.ts` | 当前 Reader 页有至少两个非空 Markdown heading 且设置开启时，右侧显示 tokenized compact outline rail；hover/focus 展开为 `H1/H2/H3` 前缀 + 单行截断标题的左对齐列表，并按 heading level 缩进；click 只在当前 Reader 页内跳转到对应 heading，不改变消息分页、copy/export 或 Markdown 渲染合同。 |
| Reader content width preference | Reader settings dialog → Reader content width slider | `src/core/settings/types.ts`, `src/ui/content/reader/ReaderPanel.ts` | `tests/unit/services/settings/settingsService.test.ts`, `tests/unit/ui/reader/readerPanel.presentation.test.ts` | Reader 正文最大宽度默认保持 1000px，可在 Reader 内 settings dialog 通过 480–1600px、step 20 的滑块调整；正文宽度必须继续 clamp 到当前 Reader shell 宽度内，不决定 shell 本身的 fullscreen/panel 模式，也不改变 Markdown 渲染链路。 |
| Copy current page markdown | ReaderPanel `Copy` | `src/ui/content/reader/ReaderPanel.ts`, `src/drivers/content/clipboard/clipboard.ts` | integration test | Reader 页内容与 Copy pipeline 对齐（同一条消息输出一致）。 |
| Surface-owned reader profiles | `ReaderPanel.show(..., { profile, actions[] })` | `src/ui/content/reader/ReaderPanel.ts`, `src/ui/content/reader/ReaderWorkflow.ts`, `src/ui/content/reader/ReaderViewModel.ts`, `src/ui/content/reader/ReaderRendering.ts`, `src/ui/content/reader/ReaderHostAdapter.ts`, `src/ui/content/reader/ReaderPanelContracts.ts` | `tests/unit/ui/reader/readerWorkflow.test.ts`, `tests/unit/ui/reader/readerViewModel.test.ts`, `tests/unit/ui/reader/readerRendering.test.ts`, `tests/unit/governance/uiReaderArchitecture.test.ts` | 同一 ReaderPanel 在多个入口下保持稳定 baseline chrome；入口差异通过命名 profile 和批准的 action rail 表达，不允许入口直接传 CSS 或低层 chrome flags。Panel 只编排 workflow、view model、rendering 与 host adapter；公开 `ReaderPanelPort` 不依赖具体实现。 |
| Message sending (composer sync + send) | ReaderPanel `Send` → shared `SendPopover` → content `SendPort` or detached reader-session `SendPort` | `src/ui/content/reader/ReaderPanel.ts`, `src/ui/content/sending/SendPopover.ts`, `src/services/sending/sendService.ts`, `src/drivers/content/sending/composerPort.ts`, `src/drivers/content/adapters/sites/chatgpt.ts`, `src/core/sending/contenteditable.ts` | `tests/unit/core/sending/*`, `tests/unit/drivers/content/sending/*`, `tests/unit/ui/sending/sendPopover.test.ts`, `tests/integration/sending/*` | 官网内 Reader 保持 composer draft read/write、发送前 position restore arm 与 `sendText(adapter, text)`；detached Reader 复用同一个 SendPopover UI 与完整 `SendPort` contract，打开时通过 `readerSession:draft` 读取源 composer 当前文本，关闭/取消时通过同一草稿桥写回源 composer，提交时先通过 `readerSession:beforeSend` 回源页执行发送前 position restore arm，再通过 `readerSession:send` 激活源 ChatGPT tab 并调用 `sendText(adapter, text)`。SendPopover 打开期间会把自己的 textarea 临时接入同一套 Prompt autocomplete；当 `chatgptBehavior.promptAutocomplete` 关闭时不显示 `\` 联想，但手动 Prompt manager 入口仍可用；联想框按 textarea caret mirror 定位，关闭浮层时解绑；插入注释时通过 shared Prompt Library provider 按需读取当前 enabled Reader prompts，不消费 reader settings 里的旧 Prompt 快照。多行文本换行保持一致；不会触发语音按钮；等待 send ready 后再点击发送。 |
| Atomic closed-unit source selection | Native text selection + Reader-only atomic unit highlighting + `Ctrl/Cmd+C` | `src/ui/content/reader/ReaderPanel.ts`, `src/services/reader/atomicSelection.ts`, `src/services/reader/atomicExport.ts`, `src/services/copy/canonicalMarkdownCopy.ts` | `tests/unit/services/reader/atomicSelection.test.ts`, `tests/unit/services/reader/atomicExport.test.ts`, `tests/unit/ui/reader/readerPanel.atomicSelection.test.ts`, `tests/integration/reader/reader-panel.test.ts` | 只允许 assistant markdown 正文选区触发 Reader selection actions；inline math / display math / inline code / code block / table / image 会整单元高亮并按源码复制，不改变普通文本选区手感。Reader 选区 action 与原生 `Ctrl/Cmd+C` 必须进入同一个 canonical Markdown clipboard finalizer，不能因入口不同绕过 `formula.markdownCopyFormulaFormat`。 |
| ChatGPT direct semantic source selection | Settings `ChatGPT Reading & Input` → `atomicMarkdownCopyShortcut` (`none` / `Ctrl/Cmd+C` / `Ctrl/Cmd+Shift+C`) → native Range → `ContentSurfaceAdapter` evidence → `SurfaceProjection` → canonical source fragment → configured keyboard exit | `src/drivers/content/adapters/ContentSurfaceAdapter.ts`, `src/services/semantic-content/SurfaceProjection.ts`, `src/ui/content/controllers/ChatGPTAtomicSelectionController.ts`, `src/services/copy/atomicSelectionMarkdown.ts`, `src/services/copy/canonicalMarkdownCopy.ts`, `src/ui/content/bookmarks/ui/tabs/SettingsTabView.ts` | `tests/unit/drivers/content/adapters/ContentSurfaceAdapter.test.ts`, `tests/unit/services/semantic-content/SurfaceProjection.test.ts`, `tests/unit/ui/content/controllers/ChatGPTAtomicSelectionController.test.ts`, `tests/unit/services/copy/atomicSelectionMarkdown.test.ts`, `tests/unit/runtimes/content/entry.test.ts`, `tests/unit/ui/bookmarks/settingsTabView.test.ts`, `tests/unit/governance/semanticContentArchitecture.test.ts` | 能力随 ChatGPT platform runtime 启用；设置只选择一个固定 Markdown 快捷键，关闭时完全交还宿主。同一条非流式 assistant 内的普通文本和结构化单 Range 都通过 typed identity、content/materialization/surface revision 与 TextQuote 映射到 Repository 中唯一的 canonical Markdown span；source-backed 与已封存的 `host-rendered` 正文都可使用，完整选中强调、链接、公式等结构时保留原 Markdown。官网视觉选框复用 Reader 的原子单元范围和选中效果：代码、公式、表格、图片、标题、列表、引用等按 Reader 规则处理，普通段落、粗体和链接 wrapper 不单独成为原子单元；这只影响视觉反馈，不改变 canonical Markdown 复制。Controller 在键盘出口前重新采样 Range/surface evidence；陈旧、跨消息、歧义、reconstructed 或 offset 不可证明时不得猜测。旧的 strict rendered-unit DOM clone→Markdown 只保留给没有 canonical content/materialization ports 的 legacy composition root；生产语义投影一旦拒绝就直接 fail open，不能重新启用 DOM reconstruction，也不能覆盖 canonical content。不创建选区按钮、HTML/MathML/Office payload，也不加载 renderer。`mod-c` 只在真实 `keydown → copy` 意图下写入纯 `text/plain`；`mod-shift-c` 只为有效用户选区阻止页面默认动作；其余情况 fail open。 |
| Reader excerpt tray | Selection action `Keep excerpt` → Reader-local excerpt tray blocks | `src/ui/content/reader/ReaderPanel.ts`, `src/ui/content/reader/readerPanelTemplate.ts` | `tests/integration/reader/reader-panel.sticky.test.ts` | 仅 `conversation-reader` profile 启用；选中正文后可把当前 selection Markdown 作为 sanitized Markdown block 暂存到 Reader 左侧工作区，翻页和关闭/重开 Reader 时保持不变；block 不使用卡片外框、不限高，左侧只保留拖拽与删除两枚纵向操作按钮；只允许页面刷新或 content runtime 重新初始化时丢失；不写入 background/storage，不进入导出、书签、发送或注释数据合同；宽屏下摘录区可拖拽调宽，最大为 Reader body 宽度的 2/3，最小保持可用宽度；窄屏不进入三栏，摘录区打开时作为 Reader 内部左侧 drawer 覆盖正文；展开入口位于 Reader footer 左侧 action cluster 前。 |
| Inline Reader annotations | Selection action → annotation popover → highlight + right gutter anchor + Reader annotation manager | `src/ui/content/reader/ReaderPanel.ts`, `src/ui/content/reader/ReaderCommentPopover.ts`, `src/ui/content/reader/ReaderAnnotationManagerPopover.ts`, `src/services/reader/commentSession.ts`, `src/services/reader/commentAnchoring.ts`, `src/drivers/shared/clients/readerAnnotationsClient.ts`, `src/runtimes/background/handlers/annotations.ts` | `tests/unit/services/reader/commentSession.test.ts`, `tests/unit/services/reader/commentAnchoring.test.ts`, `tests/unit/runtimes/background/annotations-handler.test.ts`, `tests/unit/ui/reader/readerAnnotationManagerPopover.test.ts`, `tests/integration/reader/reader-panel.comment.test.ts`, `tests/integration/reader/reader-panel.annotation-persistence.test.ts` | Reader 内选中 assistant markdown 正文后可添加注释；ChatGPT durable 注释写入 profile-local `storage.local`，官网 Reader 与 detached Reader 共享记录，刷新/重开后恢复。有效身份的 ChatGPT 新注释始终持久保存；旧 `reader.persistAnnotations` 统一归一为 true，不再展示开关或参与可移植设置；管理器支持当前会话/全部注释、按会话分组、搜索、批量删除确认和精确定位；Enter 保持换行、Ctrl/Cmd+Enter 保存。无法唯一重锚时保留并显示未定位；Gemini、Claude、DeepSeek 继续使用页面内存行为。Copy annotations 支持当前单条消息内的明确多选，默认不选；发送插入、模板和相关设置保持不变。 |
| Annotation export prompts | Unified Prompt Library + Reader settings prompt position/template/order; Reader header `Copy annotations` → annotation selection, optional Prompt, preview and copy in one window | `src/core/prompts/promptLibrary.ts`, `src/runtimes/background/handlers/prompts.ts`, `src/ui/content/controllers/ChatGPTPromptAutocompleteController.ts`, `src/ui/content/reader/ReaderCommentTemplateSettingsPopover.ts`, `src/ui/content/reader/ReaderCommentExportPopover.ts`, `src/services/reader/commentExport.ts`, `src/core/settings/readerCommentExport.ts` | `tests/unit/core/prompts/promptLibrary.test.ts`, `tests/unit/runtimes/background/prompts-handler.test.ts`, `tests/unit/runtimes/content/entry.test.ts`, `tests/unit/services/reader/commentExport.test.ts`, `tests/unit/ui/reader/readerCommentExportPopover.test.ts`, `tests/integration/reader/reader-panel.comment.test.ts` | 注释导出使用 `reader.commentExport.sortMode` 生成编号列表，默认按创建顺序，也可按正文位置排序；导出使用 `sourceMarkdown` 而不是渲染文本；Reader 注释导出 Prompt 来自同一个 unified Prompt Library，旧 Reader 自建/改过 prompts 会在首次读取 Prompt Library 时迁移，未改旧默认中只保留 `Point-by-Point Revision` 作为普通可管理 Prompt，其他未改旧默认跳过以避免重复；Reader picker 每次打开时通过 `prompts:list({ context: "readerComment" })` 按需读取当前 enabled Prompts，disabled Prompts 只在管理器中通过 `includeDisabled: true` 展示；`reader.commentExport.prompts` 仅是旧设置迁移/兼容字段，不作为运行时 Prompt 来源；Reader settings 仍只持有注释在 Prompt 顶部/底部的位置偏好、排序偏好以及唯一的 token-based copy template；Reader 在同一个窗口中明确多选当前单条消息的注释，默认全不选，不记忆选择；至少选中一条有效注释才可复制，可显式全选。Prompt 为可选，默认不附加，选择后也可清空；无可用 Prompt 或读取失败不阻断纯注释复制，不回退旧设置或默认 Prompt。预览与复制继续通过同一个 `buildCommentsExport` 生成，保留完整 `sourceMarkdown`、自定义模板和排序偏好；复制前校验会话/消息身份并重新按选中 ID 读取最新记录，已删除记录不进入输出。同一窗口常驻带数量的“复制所选”和“删除所选”：复制后保留勾选，删除需确认，确认与写入期间锁定选择；删除使用展示时的记录版本并在确认后重读持久数据，变化项保留供复核，成功或已不存在项移出列表，失败项刷新内容并保留勾选以便重试。复制不联动删除。复制范围不扩大至整个会话或全部历史，导出时仍移除 composer 专用的 `{{cursor}}` 标记。 |

#### Reader page-lifecycle reading position

Reader 的官方会话、detached Reader 和 bookmark preview 共用 `ReaderPanel` 的页面内存状态：`.reader-body` 的滚动位置按 `profile + platform + 稳定消息身份` 保存为 0–1 的近似进度，在翻页、消息切换、Reader 关闭重开、SPA 内容替换或布局高度变化后按当前正文高度恢复。该状态不写入 background/storage；刷新页面或 content runtime 重建后自然清空。显式 outline/注释定位优先于自动恢复，未完成布局最多补偿一次下一帧。

实现与回归：`src/ui/content/reader/readerScrollPosition.ts`、`src/ui/content/reader/ReaderPanel.ts`；`tests/unit/ui/reader/readerScrollPosition.test.ts`、`tests/integration/reader/reader-panel.scroll-position.test.ts`，以及 `tests/unit/ui/content/messageToolbarOrchestrator.fold-action.test.ts` 的真实 Reader 工具栏触发路径。

### B.2.C ChatGPT Conversation Directory（ChatGPT only）

| Capability | Entry / API | Key files | Tests | Acceptance |
|---|---|---|---|---|
| Deep Research report toolbar and content | Verified Deep Research DOM → shared PageIndex/Conversation Surface → standard message toolbar; completed mounted report DOM → shared `ReaderItem[]` | `src/drivers/content/adapters/sites/chatgpt.ts`, `src/drivers/content/chatgpt/ChatGPTPageIndex.ts`, `src/runtimes/content/ChatGPTConversationHostMonitor.ts`, `src/drivers/content/chatgpt/ChatGPTConversationSurface.ts`, `src/services/reader/readerContentSource.ts` | `tests/unit/drivers/content/chatgpt/ChatGPTPageIndex.test.ts`, `tests/unit/drivers/content/chatgpt-adapter-fold-groups.test.ts`, `tests/unit/runtimes/content/ChatGPTConversationHostMonitor.test.ts`, `tests/unit/ui/content/messageToolbarOrchestrator.fold-action.test.ts` | DOM 入口只接受精确 `internal://deep-research` iframe 与 ChatGPT screenshot root 的组合；延迟 hydration 时复用唯一 PageIndex 与 Conversation Surface 自动补挂，重复信号保持单例，未知或无锚点 iframe fail closed。正文只读取当前页面已经完成并挂载的 report DOM；未加载的隐藏报告不属于本阶段内容池。Reader、Copy、Save Messages、导出与书签继续消费同一 snapshot/normalizer 链路，不新增权限或浏览器分支。 |
| ChatGPT Input Enhancement | Settings → Input & Prompts | `src/core/settings/inputEnhancement.ts`, `src/ui/content/controllers/ChatGPTComposerEditingController.ts`, `src/ui/content/bookmarks/ui/tabs/SettingsTabView.ts` | `tests/unit/core/settings/inputEnhancement.test.ts`, `tests/unit/ui/bookmarks/settingsCatalog.test.ts`, `tests/unit/ui/content/controllers/ChatGPTComposerEditingController.test.ts` | 只迁移配置入口，保留全部编辑能力和原设置存储。 |
| Conversation content state | `5.3 GET mapping/current_node seed + mounted DOM correction → one Repository → ConversationContentSourceV1` | `src/drivers/content/chatgpt/ChatGPTConversationDiscoveryAdapter.ts`, `src/drivers/content/chatgpt/ChatGPTOfficialNavigation.ts`, `src/services/content/ConversationContentRepository.ts`, `src/runtimes/content/ChatGPTConversationContentRuntime.ts` | `tests/unit/drivers/content/chatgpt/ChatGPTConversationDiscoveryAdapter.test.ts`, `tests/unit/drivers/content/chatgpt/chatgptConversationBridge.test.ts`, `tests/unit/services/content/ConversationContentRepository.scenario.test.ts`, `tests/integration/content/chatgpt-content-discovery.lifecycle.test.ts` | Chrome/Firefox 5.3 bridge seed 与普通 DOM capture 共用一个 PageIndex、Host Monitor 和 Repository。GET turns 进入 `historyStatus=get`，DOM fallback 只作为同一池的 correction/provenance，不形成第二内容源；同 ID DOM 正文覆盖 GET，DOM slot 顺序覆盖 provisional source order。空 `?message=` 是目录刷新兼容入口，可手动触发或在打开符合条件的会话时触发一次；当前宿主不保证提供该骨架，不触发逐 slot 全量滚动。Directory、同页书签、Stepper、Reader 与跨页 bookmark restore 共用同一个 ConversationNavigationCoordinator 和 target materialization executor。 |
| Atomic ChatGPT conversation surface | `ConversationContentSourceV1 snapshot + ChatGPTPageIndex facts → ChatGPTConversationSurface` | `src/contracts/conversationSurface.ts`, `src/drivers/content/chatgpt/ChatGPTConversationSurface.ts`, `src/services/content/ConversationContentRepository.ts`, `src/drivers/content/chatgpt/ChatGPTPageIndex.ts` | `tests/unit/drivers/content/chatgpt/ChatGPTConversationSurface.test.ts`, `tests/unit/ui/content/controllers/ChatGPTDirectoryController.test.ts`, `tests/unit/ui/content/controllers/ChatGPTMessageStepperController.test.ts`, `tests/unit/ui/content/messageToolbarOrchestrator.official-anchor.test.ts`, `tests/unit/ui/content/chatgptDirectory.navigation.test.ts`, `tests/integration/content/chatgpt-content-discovery.lifecycle.test.ts` | Repository 独占累积 semantic order/content；PageIndex 只持有当前 anchors 与 host facts；Conversation Surface 以 typed identity 原子发布 obtained、pending-surface 与 unmounted。Directory、Stepper 和同页导航消费这一 Frame；Toolbar 复用其官方 anchor/streaming facts，但当前消息动作直接读取对应 mounted DOM，不等待 obtained turn。兼容 Materialization Port 由同一 Frame 派生。旧 Coordinator、Conversation Index 与独立 Materialization 已删除。DOM window 替换不得缩短 obtained count/order。 |
| Reader content source | `current snapshot read / observed-work wait → ConversationSnapshotV1 → cached ReaderItem[] → consumers` | `src/services/reader/readerContentSource.ts`, `src/services/reader/chatgptReaderItems.ts`, `src/ui/content/controllers/ChatGPTConversationReaderBinding.ts`, `src/ui/content/controllers/MessageToolbarOrchestrator.ts` | `tests/unit/services/reader/readerContentSource.test.ts`, `tests/unit/services/reader/conversationContentReaderProjection.test.ts`, `tests/unit/services/reader/readerMarkdownCopy.test.ts`, `tests/unit/drivers/content/chatgpt/chatgptReaderItems.test.ts`, `tests/unit/ui/content/controllers/ChatGPTConversationReaderBinding.test.ts`, `tests/unit/ui/reader/readerPanel.bookmarkAction.test.ts`, `tests/unit/ui/content/messageToolbarOrchestrator.fold-action.test.ts`, `tests/unit/runtimes/content/entry.test.ts` | `readCurrentReaderContent()` 无副作用；`collectFreshReaderContent()` 保留兼容名称并读取当前 snapshot。跨消息 Reader/Save Messages 使用累积 snapshot；消息工具栏在 pool 尚不可用时可从对应 mounted DOM 构造单条 `ReaderItem` 供当前消息 Copy/Reader/Export/词数使用。显式 Reader Refresh 只等待 Session 已观察工作，不启动网络。书签准备额外要求 canonical ID/URL 与 pool-proven position，否则不可用且不发请求。 |
| Save Messages Reader source | `readerContentSource -> current ReaderItem[] snapshot projection -> Save Messages export` | `src/services/reader/readerContentSource.ts`, `src/ui/content/export/SaveMessagesDialog.ts`, `src/services/export/saveMessagesFacade.ts` | `tests/unit/services/reader/readerContentSource.test.ts`, `tests/unit/services/reader/conversationContentReaderProjection.test.ts`, `tests/unit/ui/export/saveMessagesDialog.test.ts` | Save Messages 的正文条目与 Reader 来自同一份当前快照，再转换为 Markdown/PDF/PNG 导出 turns；已进入 cache 的消息直接导出，空快照才不可用。工具栏打开导出时默认只选中 Reader source 定位到的当前条目，全选仍由用户显式触发。 |
| Conversation directory rail | Optional ChatGPT right-side directory; enable under Settings → Reading & messages | `src/ui/content/controllers/ChatGPTDirectoryController.ts`, `src/ui/content/chatgptDirectory/ChatGPTDirectoryRail.ts`, `src/ui/content/controllers/ChatGPTOfficialNavigationVisibilityController.ts` | `tests/unit/runtimes/content/entry.test.ts`, `tests/unit/ui/content/controllers/ChatGPTDirectoryController.test.ts`, `tests/unit/ui/content/controllers/ChatGPTOfficialNavigationVisibilityController.test.ts`, `tests/unit/services/settings/settingsService.test.ts`, `tests/unit/ui/bookmarks/settingsTabView.test.ts` | AI-MarkDone 右侧目录条和 AI 回复预览对新安装及缺失字段默认开启；升级保留明确保存的选择。用户可在“阅读与消息”中调整；目录只订阅一个 Conversation Surface Frame，并在同一次 reconcile 中更新 obtained 条目、可见性、锚点、书签显示与 active geometry。Grouped/Expanded 共用同一条 canonical 显示文本；hover 预览支持 200–2000 字滑块、视口裁剪和 Reader/Export 工具栏动作。无 ID 时目录仍显示，书签显示跳过；虚拟窗口缩小不得删减条目，未挂载条目通过共享 navigation 精确定位。 |
| ChatGPT message stepper | Optional lower-right page controls + optional Left/Right keyboard navigation | `src/ui/content/controllers/ChatGPTMessageStepperController.ts`, `src/contracts/conversationSurface.ts`, `src/ui/content/chatgptDirectory/navigation.ts`, `src/runtimes/content/entry.ts`, `src/core/settings/types.ts` | `tests/unit/ui/content/controllers/ChatGPTMessageStepperController.test.ts`, `tests/unit/runtimes/content/entry.test.ts`, `tests/unit/services/settings/settingsService.test.ts`, `tests/unit/ui/bookmarks/settingsTabView.test.ts` | Previous/Next 与左右方向键继续消费 Conversation Surface；旧向上滚动控制和 `autoTopTimeoutMs` 已删除。“刷新消息目录”位于上一条／下一条上方，独立控制显示，通过 `?message=` 刷新兼容入口请求宿主载入目录，不启动逐 slot 滚动；页面收藏与消息书签的其他安全边界保持不变。 |
| ChatGPT prompt library | ChatGPT composer / Reader SendPopover `\` autocomplete or shared Prompt manager → text insertion / settings management | `src/core/prompts/promptLibrary.ts`, `src/core/prompts/slashTrigger.ts`, `src/drivers/content/sending/composerPort.ts`, `src/drivers/content/prompts/promptLibraryClient.ts`, `src/ui/content/controllers/ChatGPTPromptAutocompleteController.ts`, `src/runtimes/background/handlers/prompts.ts`, `src/runtimes/content/entry.ts`, `src/runtimes/reader/entry.ts` | `tests/unit/core/prompts/promptLibrary.test.ts`, `tests/unit/core/prompts/slashTrigger.test.ts`, `tests/unit/drivers/content/sending/composerPort.test.ts`, `tests/unit/runtimes/background/prompts-handler.test.ts`, `tests/unit/ui/content/controllers/ChatGPTPromptAutocompleteController.test.ts`, `tests/unit/ui/content/controllers/ChatGPTMessageStepperController.test.ts`, `tests/unit/runtimes/content/entry.test.ts`, `tests/unit/runtimes/reader/entry.test.ts`, `tests/unit/ui/sending/sendPopover.test.ts` | ChatGPT 官方 composer 或 Reader SendPopover textarea 内输入 `\` 后打开轻量 Prompt 联想；该自动联想由 `chatgptBehavior.promptAutocomplete` 控制，默认开启，关闭后不监听 composer / SendPopover 输入，也不会弹出候选框，但右下角、Settings、Reader 和 detached Reader 的手动 Prompt manager 入口仍可打开。Input Enhancement 的公式联想或公式预览有效且 ChatGPT caret 位于 `$...$` / `$$...$$` 时，Prompt controller 不查询 library、主动关闭 Prompt 候选并把 `\` token 让给公式助手；公式外仍保持 Prompt 行为，Reader SendPopover 不接入公式助手。ChatGPT composer 按 contenteditable caret rect 定位，Reader SendPopover 按 textarea caret mirror 定位，并在空间不足或光标矩形不可用时回退到输入框附近。SendPopover 只在打开期间通过 `attachExternalComposer` 临时接入同一个 autocomplete controller，关闭时解绑并回到官方 composer。继续输入按纯文本 triggerText 且 enabled 的 Prompt 过滤；完全无匹配时自动关闭，删除回匹配状态时重新显示，按 Escape 后当前 token 不会反弹。候选框打开时在 window capture 层优先接管 Enter、Tab、Escape 与上下键，因此 Enter 会确认当前候选，不依赖 Input Enhancement 的 Enter 换行设置；点击、Enter 或 Tab 选中项后只替换当前 trigger token，不拦截无选中项 Enter/Tab；鼠标移入候选项只原位更新高亮，不得替换即将接收 `pointerdown` / `click` 的候选 DOM，鼠标点击与键盘确认必须插入同一条 Prompt；IME composing、`keyCode === 229`、组合键和 AI-MarkDone 自有输入区保持原生行为。Prompt 内容支持 `{{cursor}}` 光标标记，编辑器的“Insert cursor/插入光标”按钮在内容已有该标记时禁用。首次读取会迁移到 4 条固定英文 v4 默认 Prompt（Humanize Text With a Skill、Turn Rough Ideas Into Prompts、Create a Reusable Skill、Translate Naturally），其中 Skill Creator 默认指向 OpenAI Codex `skill-creator` sample 目录，并要求最终输出一个自包含代码块 Prompt 来封装所有生成的 Skill 文件；默认 seed 不随界面语言切换；未修改过的默认 Prompt 由 `managedDefaultId` 继续接管，读取时会通过历史默认快照识别未编辑默认 Prompt，即使 `defaultPromptSetVersion` 未变化也会随当前默认 seed 升级；用户改过的默认 Prompt 会转为用户接管并不再覆盖；旧 `\`/`/` trigger 会规范化为纯文本；旧 Reader 自建/改过 prompts 会迁移，未改旧默认只保留 `Point-by-Point Revision`。右下角 Prompts 按钮使用 `messageSquareTextIcon`，位于独立阅读器与其他页面动作之间；Previous/Next 独立停靠在品牌按钮上方，打开同一个搜索/添加/编辑/删除管理浮层并允许启用/禁用 Prompt；所有入口都打开这一套管理器，列表主区域进入编辑；有可用输入框时可从管理器插入，也可通过 autocomplete 插入；插入不会删除提示词。Prompt manager 固定 520px 宽，manager 高度上限为 630px 并内部滚动，编辑页拥有独立滚动区和底部固定操作区；Prompt content textarea 可纵向拉高但必须有最大高度，不能撑破浮层或遮住底部操作区。Prompt manager 可从标题栏拖动，拖动后位置只在当前页面会话内保留，刷新、新 tab 或 extension runtime 重建后回到入口附近弹出；所有拖动位置都必须 clamp 在 viewport 内，窗口或 visual viewport 变化后也要重新 clamp。管理器不提供列表拖动重排；`prompts:list` 保持已有 storage 顺序，编辑原位更新，新建 Prompt 追加到末尾。`prompts:list` 默认排除 disabled；管理器使用 `includeDisabled: true` 展示全部；disabled Prompt 仍占用 trigger，避免重新启用时产生冲突。普通读取不刷新 `updatedAt`，`recordUse` 只更新 `lastUsedAt`；Reader picker 与 SendPopover 插入注释按需读取当前 library，不缓存 Prompt 列表到 reader settings。Prompt Library 还提供 portable JSON 模型和安全合并计划 helper，portable payload 只包含 id/title/content/triggerText/enabled/timestamps/lastUsedAt，并剥离 contexts、favorite、managed default、migration flags 等本地元数据；当前版本不提供 Prompt 导入/导出 UI，也不把 Prompt 纳入 Google Drive 备份。 |
| ChatGPT viewport resize suspend | `ViewportResizeSuspendController -> data-aimd-viewport-resizing -> aimd:viewport-resize-idle` | `src/ui/content/controllers/ViewportResizeSuspendController.ts`, `src/runtimes/content/entry.ts` | `tests/unit/ui/content/controllers/ViewportResizeSuspendController.test.ts`, `tests/unit/runtimes/content/entry.test.ts` | ChatGPT viewport 宽度变化超过 8px 时，AI-MarkDone action-row message toolbar chrome 会立即短暂隐藏并暂停子树渲染，让官方页面优先完成布局；该行为只由浏览器 resize + 宽度阈值驱动，不依赖 ChatGPT DOM/mutation；停止 resize 1 秒后恢复插件 chrome，不卸载 DOM、不重建 toolbar record、不折叠 action-row toolbar 布局、不改变 Reader、Save Messages 或书签数据合同。 |
| ChatGPT send position restore | `chatgptBehavior.restorePositionAfterSend` → `ChatGPTSendPositionRestoreController` | `src/ui/content/controllers/ChatGPTSendPositionRestoreController.ts`, `src/drivers/content/chatgpt/sendPositionRestoreEvents.ts`, `src/runtimes/content/entry.ts`, `src/ui/content/sending/SendPopover.ts` | `tests/unit/ui/content/controllers/ChatGPTSendPositionRestoreController.test.ts`, `tests/unit/runtimes/content/entry.test.ts`, `tests/unit/ui/sending/sendPopover.pendingSync.test.ts` | 默认开启；仅在官方 composer 或 AI-MarkDone Send popover 真正发送前 arm。若当前离底部不超过 160px 则不干预；否则记录主滚动容器、scrollTop 和顶部附近 turn anchor，短生命周期 MutationObserver / scroll listener / rAF 合并恢复，最长 90 秒后释放，不以成功恢复次数提前结束。发送按钮的 pointerdown 在焦点移动前捕获阅读位置，Cmd/Ctrl+Enter 的显式 arm 也发生在 composer focus 之前；同一滚动根的 click/submit/before-send 重复信号保留首个视觉锚点，不重新采样。仍连接、属于原滚动容器且具有非零布局高度的锚点按当前 top 差值计算恢复位置，包括差值为零时，保留浏览器已经完成的水合补偿；锚点不存在或不满足这些几何条件时回退：普通布局使用 savedTop，column-reverse 使用 savedTop - (currentScrollableExtent - savedScrollableExtent)，以补偿新回复改变负坐标范围。输入增强在已显式 arm 后派发的 synthetic Enter 不释放该会话。用户 wheel/touch、非发送 pointer/keyboard、官方滚到底部、Reader locate、Bookmark Go 与其他显式导航必须立即 release。该能力只负责发送后的阅读位置恢复，不读取正文、不触发 snapshot、不进入 Reader/Export/Copy/Bookmark 内容 SSOT。 |
| ChatGPT canonical navigation | `ChatGPTConversationNavigation.materializeTarget()` → `navigateChatGPTDirectoryTarget()` | `src/drivers/content/chatgpt/ChatGPTConversationNavigation.ts`, `src/drivers/content/chatgpt/ChatGPTConversationSurface.ts`, `src/ui/content/chatgptDirectory/navigation.ts`, `src/ui/content/controllers/MessageToolbarOrchestrator.ts`, `src/ui/content/bookmarks/BookmarksPanelController.ts` | `tests/unit/ui/content/chatgptDirectory.navigation.test.ts`, `tests/unit/drivers/content/bookmarks/navigation.test.ts`, `tests/unit/ui/reader/readerPanel.bookmarkAction.test.ts`, `tests/unit/ui/content/messageToolbarOrchestrator.fold-action.test.ts`, `tests/unit/ui/bookmarks/bookmarksPanelController.test.ts` | Reader locate、Bookmark Go、跨页 pending、directory 与 stepper 共用 exact typed-identity navigation。已挂载目标使用 Surface anchor；未挂载目标只允许有界、可取消、projection-safe 的 materialization seek，精确命中才成功。URL 文本不决定内容身份；document/projection 变化或用户操作取消旧任务。所有入口按唯一 assistant ID 定位，不用旧序号猜测；已知身份冲突拒绝。source/materialization/alignment 共用至多 15 秒 deadline，失败可提供显式新标签链接，不自动刷新；Reader 定位成功后才关闭。UI helper 只做短生命周期 re-align，不追加第二套算法。 |

---

### B.3 Bookmarks Core（Storage + Folders + Import/Export + Repair; no UI）

说明：本阶段只交付 **Bookmarks Core**（通用逻辑 + background write authority），不交付面板 UI。目标是保证：

- legacy 数据 **完全兼容**（key/schema/导入导出格式）
- 写入路径 **可审计**（background 统一落盘）
- 大数据下性能稳定（index）
- 中断可恢复（journal）
- repair 沿用旧行为，但删除前写入 quarantine（避免数据真正丢失）

| Capability | Entry / API | Key files | Tests | Acceptance |
|---|---|---|---|---|
| List bookmarks | `runtime.sendMessage({type:'bookmarks:list'})` | `src/runtimes/background/handlers/bookmarks.ts`, `src/services/bookmarks/bookmarksService.ts` | `tests/unit/runtimes/background/bookmarks-handler.test.ts` | 可列出所有书签（排序/筛选参数可用）。 |
| Save bookmark | `bookmarks:save` | `src/services/bookmarks/bookmarksService.ts`, `src/drivers/background/storage/*` | `tests/unit/runtimes/background/bookmarks-handler.test.ts` | 写入 key schema 与 legacy 一致（`bookmark:${urlWithoutProtocol}:${position}`）。 |
| Remove bookmark | `bookmarks:remove` | 同上 | unit tests | 删除后 index 同步更新。 |
| Export | `bookmarks:export` | `src/core/bookmarks/importExport.ts` | `tests/unit/core/bookmarks/importExport.test.ts` | 输出 v2.0 wrapper（支持 flat export）。 |
| Import | `bookmarks:import`（JSON text） | `src/core/bookmarks/merge.ts`, `src/services/bookmarks/bookmarksService.ts` | unit tests | 支持 array/v2 两格式；去重（url+position）；同 folder title 冲突自动 rename。 |
| Folder create/delete/list | `bookmarks:folders:*` | `src/services/bookmarks/bookmarksService.ts` | unit tests | `folderPaths` 与 `folder:*` 记录一致。 |
| Folder rename/move (relocate) | `bookmarks:folders:rename/move` | `src/runtimes/background/handlers/bookmarks.ts` | (covered by unit tests) | 递归更新子 folder 与 bookmarks.folderPath。 |
| Repair + Quarantine | `bookmarks:repair` | `src/core/bookmarks/repair.ts`, `src/drivers/background/storage/quarantineStore.ts` | `tests/unit/core/bookmarks/repair.test.ts` | 修复缺字段；不可修复项删除前写入 quarantine。 |
| Journal recovery | background startup `recoverJournalIfAny()` | `src/runtimes/background/entry.ts` | (covered by unit tests) | MV3 中断后可重放 relocate，最终一致。 |

---

### B.4 Bookmarks Panel（Content UI）

说明：BookmarksPanel 的职责是 **展示 + 交互 + intent 触发**，所有写入仍由 background handler 执行（MV3 可审计/可恢复边界不变）。

| Capability | Entry / API | Key files | Tests | Acceptance |
|---|---|---|---|---|
| Toggle panel via extension icon | Background action click → `ping` → `ui:toggle_toolbar`; content startup → `content:ready` | `src/runtimes/background/entry.ts`, `src/runtimes/content/entry.ts`, `src/ui/content/bookmarks/BookmarksPanel.ts` | `tests/unit/runtimes/background/entry.changelogNotice.test.ts`, `tests/unit/runtimes/content/entry.test.ts` | 在支持管理面板的平台页面点击扩展图标可打开/关闭面板；长时间休眠或 tab 恢复后的失效消息不产生 unchecked runtime error。 |
| List/search/sort/filter bookmarks | Panel controls → view model | `src/ui/content/bookmarks/BookmarksPanel.ts`, `src/ui/content/bookmarks/BookmarksPanelController.ts`, `src/services/bookmarks/panelModel.ts` | `tests/unit/services/bookmarks/panelModel.test.ts` | 面板内可搜索、排序，并可按全部/页面/消息筛选；列表可读且不污染宿主样式。 |
| Folder tree + CRUD | Panel buttons → `bookmarks:folders:*` | `src/ui/content/bookmarks/BookmarksPanel.ts`, `src/ui/content/bookmarks/BookmarksPanelController.ts` | manual | 文件夹可创建/重命名/移动/删除（删除需要空文件夹约束）。 |
| Preview (reuse ReaderPanel) | Click bookmark row → detail → Read preview → `ReaderPanel.show(items, startIndex, theme, { profile: 'bookmark-preview' })` | `src/ui/content/bookmarks/ui/tabs/BookmarksTabView.ts`, `src/ui/content/reader/ReaderPanel.ts` | `tests/unit/ui/bookmarks/bookmarksTabView.test.ts` | 列表行先展示完整详情，Reader 预览继续走原动作；分页范围沿用 legacy：有搜索词→按树顺序翻“全部可见书签”；无搜索词→仅在该 folder 内翻页。 |
| Row actions: Go / Copy / Delete | Panel row buttons → background intents | `src/ui/content/bookmarks/BookmarksPanelController.ts`, `src/drivers/content/bookmarks/navigation.ts`, `src/ui/content/chatgptDirectory/navigation.ts` | `tests/unit/ui/bookmarks/bookmarksPanelController.test.ts` | 消息书签 Go 能定位当前页 position（最佳努力重试）；页面书签 Go 只打开对应 URL，不触发消息级 pending navigation；Copy/删除可用。 |
| Batch ops (delete/move/export) | Selection → bulk handlers | `src/contracts/protocol.ts`, `src/runtimes/background/handlers/bookmarks.ts`, `src/ui/content/bookmarks/BookmarksPanel.ts` | `tests/unit/runtimes/background/bookmarks-handler.test.ts` | 批量删除/移动/导出支持页面/消息混合选择并一次落盘（非循环 sendMessage）。 |
| Import/Export/Repair | Panel buttons → handler | `src/ui/content/bookmarks/BookmarksPanel.ts`, `src/runtimes/background/handlers/bookmarks.ts`, `src/runtimes/background/handlers/libraryTransfer.ts` | `tests/unit/core/bookmarks/stress.test.ts`, `tests/unit/runtimes/background/bookmarks-handler.test.ts` | 完整本地导出为 4.0 资料库文件，含书签、空书签文件夹、已保存的高亮/注释及其组织目录；导入复用安全合并。旧数组、2.0、3.0 文件仍可导入且只影响书签；选中书签导出仍为书签文件。repair 会 quarantine 再移除。 |
| Info tabs | Settings navigation → Feature overview / Changelog / FAQ / About the author / Feedback; fixed Mappamory / Buy Me Coffee entries | `src/ui/content/bookmarks/BookmarksPanel.ts`, `src/ui/content/bookmarks/ui/tabs/FeedbackTabView.ts`, `src/ui/content/bookmarks/ui/tabs/AboutTabView.ts`, `src/ui/content/bookmarks/ui/tabs/MappamoryTabView.ts`, `src/ui/content/bookmarks/ui/tabs/SponsorTabView.ts` | `tests/unit/ui/bookmarks/bookmarksPanel.test.ts`, `tests/unit/ui/bookmarks/sponsorTabView.test.ts`, `tests/unit/ui/bookmarks/bookmarksWorkspaceResponsiveCss.test.ts` | 反馈页先显示发送邮件和复制邮箱地址，再显示 QQ 群号、二维码、公开资料提醒及官网入口。Mappamory 独立 tab 提供双语产品介绍、当前公开能力、App Store/官网入口与两张宣传图。About 保留作者与项目背景和小红书入口，Buy Me Coffee tab 提供赞助入口。 |
| Feature overview | 管理面板 → 设置导航下方 → 功能全览 | `src/ui/content/bookmarks/content/featureOverview.ts`, `src/ui/content/bookmarks/ui/tabs/FeatureOverviewTabView.ts`, `src/ui/content/bookmarks/BookmarksPanel.ts` | `tests/unit/ui/bookmarks/featureOverviewContent.test.ts`, `tests/unit/ui/bookmarks/featureOverviewTabView.test.ts`, `tests/unit/ui/bookmarks/bookmarksPanel.test.ts` | 复用现有信息页 tab，共八组 51 项：阅读器、目录与导航、复制与导出、输入与提示词、公式、书签与资料库、注释与高亮、个性设置与备份。每组使用一个两列表格，功能逐行从上到下排列：组标题使用独立背景区分表格正文；左列使用实际功能名词（如阅读器、独立阅读器、标题大纲），右列先解释功能用途，再列出具体功能入口、快捷键和必要边界。合并基础操作，不为全屏、调大小、关闭等显而易见的控件单独列功能；入口不以“右上角/右下角”代替具体工具或菜单名称。独立阅读器明确从 ChatGPT 网站右下角工具栏打开。保持单一纵向顺序，不将两项功能并排交错；窄屏按功能再入口/用法的顺序阅读，不裁切文字。支持功能/入口/快捷键搜索、组内跳转和相关设置跳转；中英文 key 对齐，不把内部原理、未提供的工作流或未验证的修复列作能力。目录和 AI 预览默认开启且明确保存的旧设置保留、已保存的注释进入本地资料库、摘录区刷新清空、独立阅读器依赖原页、明确说明备份范围和手动上传入口。 |
| Management panel full screen | 管理面板右上角 → 内嵌关闭旁的全屏按钮，无独立标题栏或页脚 | `src/ui/content/bookmarks/ui/BookmarksPanelShell.ts`, `src/ui/content/bookmarks/BookmarksPanel.ts`, `src/ui/content/bookmarks/ui/styles/libraryWorkspace.css` | `tests/unit/ui/bookmarks/bookmarksPanelShell.test.ts`, `tests/unit/ui/bookmarks/bookmarksPanel.test.ts`, `tests/unit/ui/bookmarks/bookmarksWorkspaceResponsiveCss.test.ts` | 全屏是覆盖当前可视区的面板布局，退出恢复窗口布局；不调用浏览器 Fullscreen API，不增加设置或持久化字段。切换保留已有 DOM、当前分类、搜索、选择和滚动状态，关闭后重开回到窗口模式；窄屏仍保证侧栏、内容及关闭/全屏操作可达。 |
| Google Drive backup | Settings → Data & backup → Google Drive → 备份设置 | `config/extension/cloudBackup.ts`, `src/ui/content/bookmarks/ui/cloudBackup/CloudBackupSettingsPanel.ts`, `src/drivers/shared/clients/cloudBackupClient.ts`, `src/runtimes/background/handlers/cloudBackup.ts`, `src/runtimes/background/handlers/libraryTransfer.ts`, `src/drivers/background/cloudBackup/googleDriveProvider.ts` | `tests/unit/core/cloudBackup/library.test.ts`, `tests/unit/ui/bookmarks/settingsTabView.test.ts`, `tests/unit/runtimes/background/cloudBackup-handler.test.ts`, `tests/unit/drivers/background/googleDriveProvider.test.ts` | 新云快照封装与本地导出相同的 4.0 资料库载荷，备份书签、空文件夹、已持久化的高亮/注释和组织目录，不备份临时注释、设置或 Prompt Library；旧云快照仍可恢复且只影响书签。安全合并先预览并保留本地冲突项，显式替换前保存应急快照。用户手动备份时新建独立文件，回读校验后才显示成功。旧文件仍可预览和恢复。 |
| Toolbar quick toggle (per message) | MessageToolbar `Bookmark` → existing `bookmarks:positions/save/remove` | `src/ui/content/controllers/MessageToolbarOrchestrator.ts`, `src/ui/content/MessageToolbar.ts`, `src/drivers/content/chatgpt/ChatGPTConversationSurface.ts` | `tests/unit/ui/content/messageToolbarOrchestrator.fold-action.test.ts`, `tests/integration/content/chatgpt-content-discovery.lifecycle.test.ts` | 有 canonical ID/URL 时，每条消息沿用既有协议一键保存/取消并反映 Bookmarked；clicked element 通过 Conversation Surface 唯一解析为 obtained typed round，再使用绝对 position。无 ID 时按钮禁用，不打开保存弹窗、不发送保存/删除请求、不构造缺字段数据；promotion 后原位恢复。书签类型、协议、存储字段与兼容数据不变。 |
| ChatGPT page bookmark toggle | Lower-right page-control cluster → existing `bookmarks:page:*` | `src/ui/content/controllers/ChatGPTMessageStepperController.ts`, `src/ui/content/bookmarks/BookmarksPanelController.ts`, `src/runtimes/background/handlers/bookmarks.ts` | `tests/unit/ui/content/controllers/ChatGPTMessageStepperController.test.ts`, `tests/unit/runtimes/background/bookmarks-handler.test.ts` | 有 canonical conversation identity 时可保存/取消当前页面收藏；无 ID 时不可用且不发送请求，promotion 后按原协议恢复。页面收藏仍只保存 URL、标题、平台、文件夹、时间等既有元数据，不保存完整对话内容，也不进入 `bookmarks:positions` 消息高亮链路；字段与协议不变。 |
| Message toolbar visibility setting | Settings `behavior.showMessageToolbar` → `MessageToolbarOrchestrator.setBehaviorFlags()` | `src/core/settings/types.ts`, `src/ui/content/bookmarks/ui/tabs/SettingsTabView.ts`, `src/runtimes/content/entry.ts`, `src/ui/content/controllers/MessageToolbarOrchestrator.ts` | `tests/unit/core/settings/migrations.test.ts`, `tests/unit/ui/bookmarks/settingsTabView.test.ts`, `tests/unit/ui/content/messageToolbarOrchestrator.official-anchor.test.ts`, `tests/unit/runtimes/content/entry.test.ts` | 总开关默认开启；关闭后必须清理已存在的 per-message toolbar host，并停止后续消息工具栏注入。`showSaveMessages` 与 `showWordCount` 只控制工具栏内的子能力，不等同于关闭整个 toolbar。 |

---

### B.5 Settings Core（storage.sync; legacy key `app_settings`）

说明：Settings Core（通用逻辑 + background write authority + sync 存储）仍是权威写入边界；当前用户入口位于 BookmarksPanel 的 Settings tab。

| Capability | Entry / API | Key files | Tests | Acceptance |
|---|---|---|---|---|
| Button configuration | Settings → Buttons → Page / Message / Formula / Selection / Directory | `ButtonsSettingsView.ts`, `MessageToolbar.ts`, `ChatGPTMessageStepperController.ts` | `buttonsSettingsView.test.ts`, `settingsCatalog.test.ts`, `messageToolbar.capsule.test.ts` | 五组设置；目录组无预览，其余复用生产视图。页面/消息主按钮独立显示和 Pin，关闭保留 Pin，Pin 仅在按钮开启时可编辑。Copy PNG 在 Copy 上方、提问＋回复在下方，分别配置显示并跟随 Copy；次级动作无独立工具栏/Pin 入口，旧次级 Pin 值保留。时间与字数分别配置；输入框增强入口已移除，注释入口有当前对话注释时自动出现。 |
| Copy question and reply | Message toolbar → hover Copy → lower Question + reply action | `MessageToolbarOrchestrator.ts`, `readerMarkdownCopy.ts` | `messageToolbarOrchestrator.official-anchor.test.ts`, `readerMarkdownCopy.test.ts` | 只复制当前配对，使用简短 `Question` / `AI Reply` 标题；提问原文保留，仅清理/格式化回复；提问缺失或配对未获证明时明确失败。 |
| Settings file export/import/recovery | Settings → Data; `settings:export`, `settings:previewImport`, `settings:applyImport`, `settings:getRecovery` | `portableSettings.ts`, `settingsTransfer.ts`, `SettingsTransferPanel.ts`, background `handlers/settings.ts` | `portableSettings.test.ts`, `settings-transfer.test.ts`, `settingsTransferPanel.test.ts` | UTF-8 JSON，独立格式版本 1；严格偏好白名单，不包含令牌、内容和自定义模板；预览差异/选择类别/确认后写入；冲突、配额、存储失败不自动重放；保留一个导入前的净化恢复点。收藏/注释/高亮/Prompt Library/认证记录保持独立。 |
| Read all settings (normalized) | `settings:getAll` | `src/core/settings/*`, `src/services/settings/settingsService.ts`, `src/runtimes/background/handlers/settings.ts` | `tests/unit/core/settings/migrations.test.ts`, `tests/unit/runtimes/background/settings-handler.test.ts` | 老用户升级后 `app_settings` 不丢；新字段 merge defaults。 |
| Set settings category | `settings:setCategory` | `src/services/settings/settingsService.ts`, `src/drivers/background/storage/syncStoragePort.ts` | unit tests | Service 只做 plan；background 统一落盘。 |
| ChatGPT Input Enhancement setting | Settings → Input + page input enhancement popover → `chatgptBehavior.inputEnhancement` | `src/core/settings/types.ts`, `src/core/settings/migrations.ts`, `src/core/settings/inputEnhancement.ts`, `src/ui/content/bookmarks/ui/tabs/SettingsTabView.ts`, `src/runtimes/content/entry.ts` | `tests/unit/core/settings/migrations.test.ts`, `tests/unit/core/settings/inputEnhancement.test.ts`, `tests/unit/services/settings/settingsService.test.ts`, `tests/unit/ui/bookmarks/settingsTabView.test.ts`, `tests/unit/runtimes/content/entry.test.ts` | `available`、`enabled`、Enter、粗体、列表父子项和两个公式项统一存入一个嵌套快照，设置版本为 v6。新安装保留 ChatGPT 原生 Enter 行为；旧 `markdownComposerEnabled` / `enterKeyNewline` 仅作为迁移输入，按四种组合无损映射且不再写回。两个入口保存字段级变更。当前标签页在收到后台确认后应用设置，其他页面通过存储通知更新。插件开关控制普通 Enter 的换行行为，Shift+Enter 保留 ChatGPT 原有行为。 |
| Formula preferences | Settings → Export + Buttons → Formula → Markdown click-copy toggle + two formula source format selects + PNG/SVG/MathML button group with separate reply/composer contexts + single-formula export font-size slider; legacy platform settings (new features remain ChatGPT-only) | `src/core/settings/formula.ts`, `src/core/settings/types.ts`, `src/core/math/formulaSourceFormat.ts`, `src/services/settings/settingsService.ts`, `src/services/copy/canonicalMarkdownCopy.ts`, `src/services/reader/readerMarkdownCopy.ts`, `src/ui/content/bookmarks/ui/tabs/SettingsTabView.ts`, `src/ui/content/controllers/FormulaAssetHoverController.ts`, `src/runtimes/content/formulaOnlyRuntime.ts`, `src/runtimes/content/entry.ts` | `tests/unit/services/settings/settingsService.test.ts`, `tests/unit/core/settings/migrations.test.ts`, `tests/unit/core/math/formulaSourceFormat.test.ts`, `tests/unit/services/reader/readerMarkdownCopy.test.ts`, `tests/unit/ui/bookmarks/settingsTabView.test.ts`, `tests/unit/runtimes/content/formulaOnlyRuntime.test.ts`, `tests/unit/ui/content/FormulaAssetHoverController.test.ts`, `tests/unit/runtimes/content/entry.test.ts` | 公式设置由 `formula` category 持久化；平台开关由 `platforms` category 持久化。`formula.clickCopyFormulaFormat` 控制点击单公式复制，`formula.markdownCopyFormulaFormat` 控制 Reader、toolbar、bookmark 和 ChatGPT 直选按钮/快捷键的全部 Markdown 源码出口；两者独立保存且默认都是 Markdown `$...$` / `$$...$$`。可选格式为 Markdown dollar、LaTeX brackets、raw LaTeX、`equation`、`equation*`，不提供 align/gather/multline。旧 `behavior.enableClickToCopy` 只作为迁移/兼容输入，旧 `formula.copyMarkdownDelimiters: false` 迁移为点击单公式 raw LaTeX；已移除的 `formula.richCopyFormulaFormat` 历史字段在设置归一化时丢弃。Markdown clipboard 格式替换由 `canonicalMarkdownCopy` 统一发生在源码输出出口，不改变 Reader 展示、PDF/PNG 渲染或单公式 PNG/SVG/MathML 导出。`formula.assetFontSizePx` 默认 36px，只影响单公式 PNG/SVG/MathML 资产导出字号；PNG 复制和保存默认开启，SVG 和 MathML 等动作默认关闭；已存 `formula.assetActions` 的用户选择必须保留；关闭 Markdown 点击复制不得关闭仍启用的公式图片动作；关闭全部图片动作不得影响 Markdown 点击复制。 |
| Export preferences | Settings `Copy, Formula & Export` → preset + custom-width slider + image-scale slider | `src/core/settings/export.ts`, `src/services/settings/settingsService.ts`, `src/ui/content/bookmarks/ui/tabs/SettingsTabView.ts`, `src/runtimes/content/entry.ts` | `tests/unit/services/settings/settingsService.test.ts`, `tests/unit/ui/bookmarks/settingsTabView.test.ts`, `tests/unit/runtimes/background/settings-handler.test.ts`, `tests/unit/drivers/content/export/renderPng.test.ts` | PNG 导出宽度与图片倍率仍由全局 settings 真相持有；宽度保留 mobile / tablet / desktop / custom，自定义宽度为 360–1200px、step 20；请求倍率保留 1x–3x、step 0.5。消息 PNG 超过保守 Canvas 预算时自动降低 effective ratio，以优先稳定生成一张完整长图，不新增设置。 |
| ChatGPT settings | Settings → eight searchable categories | `src/ui/content/bookmarks/ui/tabs/SettingsCatalog.ts`, `src/ui/content/bookmarks/ui/tabs/SettingsTabView.ts`, `src/ui/content/bookmarks/ui/tabs/ButtonsSettingsView.ts`, `src/ui/content/bookmarks/ui/tabs/KeyboardSettingsView.ts` | `tests/unit/ui/bookmarks/settingsCatalog.test.ts`, `tests/unit/ui/bookmarks/settingsTabView.test.ts`, `tests/unit/ui/bookmarks/keyboardSettings.integration.test.ts`, `tests/unit/ui/bookmarks/keyboardSettings.panelFailure.test.ts` | 八类导航依次为外观与布局、阅读与消息、输入与提示词、高亮与注释、复制与导出、按钮与快捷键、数据与备份、高级设置。`SettingsCatalog` 声明分类和组序，`SettingsTabView` 按组提供控件。阅读与消息中的共享内容规则适用于阅读器、复制和导出。高级设置保留平台开关、消息查找步长及诊断。 |
| Appearance preferences | Settings → Appearance & layout → theme, global font size, accent presets/custom HEX | `src/core/settings/types.ts`, `src/core/settings/appearance.ts`, `src/core/settings/migrations.ts`, `src/style/appearance.ts`, `src/style/appearanceScope.ts`, `src/ui/content/bookmarks/ui/tabs/SettingsTabView.ts` | `appearance.test.ts`, `migrations.test.ts`, `appearanceOverrides.test.ts`, `appearanceScope.test.ts`, `tokens.test.ts`, `settingsTabView.test.ts` | 全局字号默认 16px，12–20px stepper。appearance.accentColor 接受经过验证的六位 HEX，null 表示随明暗主题切换的默认蓝色。九个预设包括青绿和浅粉色，单个 RGB HEX 输入框自动去除 #、兼容大小写。移出预设的经典蓝/丁香紫继续作为自定义色保留。AppearanceSnapshot/AppearanceScope 继续按值传播；Reader 正文字号与宽度不进入全局 appearance。 |
| Advanced settings surface | Settings → Advanced category | `src/ui/content/bookmarks/ui/tabs/SettingsTabView.ts`, `src/ui/content/bookmarks/ui/tabs/SettingsCatalog.ts` | `settingsTabView.test.ts`, `settingsCatalog.test.ts` | 独立可搜索分类承载低频开关、键盘导航、seek 调参与诊断；实际设置仍写入对应 category，不新增 advanced 顶层配置域。 |
| Data Management surface | Settings → Data & backup → Configuration files / Library / Cloud backup / Local backup | `SettingsTabView.ts`, `SettingsCatalog.ts`, `SettingsTransferPanel.ts`, `CloudBackupSettingsPanel.ts` | `settingsTabView.test.ts`, `settingsTransferPanel.test.ts`, `settings-transfer.test.ts` | 四张独立标题卡片：配置文件只处理可移植偏好；资料库保留保存内容开头与排序；云端备份保留 Google Drive 认证/备份/恢复；本地备份保留存储占用及全部导出。沿用既有回调与存储权威，云端副作用必须经 runtime protocol，UI 不直连 provider。 |
| Reset to defaults | `settings:reset` | 同上 | unit tests | reset 后可再次读取并得到 defaults。 |
| Content-side cache + subscribe | `SettingsClient.subscribe()` | `src/drivers/content/settings/settingsClient.ts` | (covered by unit tests + TypeScript) | storage.onChanged 触发后可 best-effort 刷新缓存。 |

---

### B.6 Save Messages Export Core（Markdown + PDF + PNG）

PDF offers **Preview & edit** alongside direct export. The Markdown draft includes formatting and LaTeX tools, image insertion, and adjustable editing and preview widths. Prepared diagrams appear as image references when their captured assets are available. A live preview uses the selected PDF theme, paper size and page margin. The browser print preview determines final pagination. Closing print returns to the draft.

说明：本阶段交付 **导出核心能力**（采集/构建/副作用 drivers + 门禁测试）。为便于端到端回归，目前已提供一个“低耦合的 UI 入口”：

- MessageToolbar 打开 ReaderPanel 后，在 ReaderPanel footer 的 custom actions 中提供 `Export MD / Export PDF / Export PNG`（导出当前页对应消息）。

| Capability | Entry / API | Key files | Tests | Acceptance |
|---|---|---|---|---|
| Save Messages source | `SaveMessagesDialog -> current readerContentSource snapshot -> ReaderItem[] -> ChatTurn[]` | `src/services/reader/readerContentSource.ts`, `src/ui/content/export/SaveMessagesDialog.ts` | `tests/unit/services/reader/readerContentSource.test.ts`, `tests/unit/services/reader/conversationContentReaderProjection.test.ts`, `tests/unit/services/reader/collectReaderItems.test.ts`, `tests/unit/services/reader/collectReaderItems.thinking.test.ts`, `tests/unit/ui/export/saveMessagesDialog.test.ts` | Save Messages 的条目来源与 Reader 完全一致；导出层不自行从 adapter 收集 turns，只消费当前快照 `ReaderItem[]`，并用该 source 返回的 `startIndex` 作为默认选中项。已进入 cache 的 ChatGPT 消息直接导出，空快照才不可用。 |
| Export Markdown (download) | `exportTurnsMarkdown(turns, selectedIndices, metadata, {t})` | `src/services/export/saveMessagesFacade.ts`, `src/services/export/saveMessagesMarkdown.ts`, `src/drivers/content/export/downloadFile.ts` | `tests/unit/services/export/saveMessagesMarkdown.test.ts`, `tests/unit/services/export/saveMessagesFacade.test.ts`, `tests/unit/ui/export/saveMessagesDialog.test.ts` | 与 PDF/PNG 共用 buildMessageExportDocument：过滤无效位置、去重、按来源顺序输出，编号按 1..n 连续；selection 为空不下载；文件名 sanitize；标题 heading 归一化；公式源格式仅在 Markdown 出口改写。 |
| Export PDF (print) | `exportTurnsPdf(turns, selectedIndices, metadata, {t})` | `src/services/export/saveMessagesFacade.ts`, `src/services/export/saveMessagesPdf.ts`, `src/drivers/content/export/printPdf.ts` | `tests/unit/drivers/content/export/printPdf.test.ts`, `tests/unit/services/export/saveMessagesPdf.sanitization.test.ts`, `tests/unit/services/export/saveMessagesPdf.styleParity.test.ts`, `tests/integration/content/saveMessagesPdf.print.test.ts` | 与 Markdown/PNG 共用消息文档选取；在临时同源 iframe 中打印，不调用宿主 window.print，避开 ChatGPT beforeprint 与打印样式；KaTeX/字体在 frame 内准备；frame afterprint 或空闲 timeout 清理，打印预览仍活跃时保留文档；metadata/userPrompt escape；assistant HTML sanitize；导出 CSS 自持普通 Markdown list marker。 |
| Export PNG (one long image) | `exportTurnsPng(turns, selectedIndices, metadata, {t, onProgress, png})` → `ExportDocumentV1` → `message-card-v1` → content-side `renderPngBlob()` | `src/services/export/saveMessagesFacade.ts`, `src/services/export/messageExportDocument.ts`, `src/services/export/messageCardProfile.ts`, `src/services/export/messagePngRenderer.ts`, `src/drivers/content/export/htmlToImageCapture.ts`, `src/drivers/content/export/renderPng.ts`, `src/drivers/content/export/downloadBlob.ts` | `tests/unit/services/export/messageExportDocument.test.ts`, `tests/unit/services/export/messageCardProfile.test.ts`, `tests/unit/services/export/messagePngRenderer.test.ts`, `tests/unit/drivers/content/export/renderPng.test.ts`, `tests/unit/services/export/saveMessagesFacade.test.ts`, `tests/unit/ui/export/saveMessagesDialog.test.ts` | 所有已选消息按 source 顺序构成一个 `message-card-v1` 文档，并生成一张 PNG；文件名带选中的原消息编号，例如 `Title_7.png`、`Title_2-4,7.png`。长文档按 message section 与 Markdown 顶层 block 分组栅格化，每段之间 yield 并报告编译、布局、分段渲染、编码和完成进度。最终 Canvas 使用 16,384px 单边与 24,000,000 pixels 的保守预算自动降低倍率，优先稳定产出完整单图。 |

---

### B.7 Word Count Core（CJK aware; exclude code/math; no UI）

说明：本阶段只交付 **字数统计 Core**（纯逻辑）。为便于端到端回归，目前已提供一个“低耦合的 UI 入口”：

- MessageToolbar 打开 ReaderPanel 后，在 ReaderPanel footer 的 custom actions 中提供 `Word Count`（统计当前页对应 markdown 的 words/chars）。

| Capability | Entry / API | Key files | Tests | Acceptance |
|---|---|---|---|---|
| Count words/chars (CJK + Latin) | `new WordCounter().count(markdown)` | `src/core/text/wordCounter.ts` | `tests/unit/core/text/wordCounter.test.ts` | CJK=1 char→1 word + 2 chars；排除 fenced code 与 `$...$`/`$$...$$` math。 |
| Format result | `WordCounter.format(result)` | 同上 | unit tests | code-only 内容返回 `0 Words / 0 Chars`（避免 UI loading 卡住）。 |

---

## C) Non-goals（明确不做）

以下内容不作为本阶段验收目标：

- 新增 i18n 能力扩展（例如更多 locale 或整站文案重写）
- 独立 Settings 页面（当前沿用 BookmarksPanel Settings tab 入口）
- 超出本文件当前支持范围的平台承诺；Gemini、Claude、DeepSeek 当前保留公式复制 runtime

---

## D) Gates（门禁与验收）

### D.1 工程门禁（每次变更按风险选择）

当前日常开发的可执行门禁权威，以 `docs/testing/CURRENT_TEST_GATES.md` 为准。
图片导出的专项合同、fixture、性能与双端验收门槛，以 `docs/testing/IMAGE_EXPORT_GATES.md` 为准。

发布前或高风险跨模块改动的推荐全量门禁为：

- `npm run test:smoke`
- `npm run test:core`
- `npm run test:acceptance`（平台支持状态、release-level 文档/manifest 一致性）
- `npm run build`（Chrome MV3 + Firefox MV2）

### D.2 手工验收清单（在支持的平台上）

- 刷新 / 切换对话 / 连续生成：每条已出现官方 action bar 的 assistant 消息最终出现工具栏（不重复、不漂移）；ChatGPT 官网中 action row 后 hydrate 时应局部推进对应消息状态，而不是常规触发整页补扫
- Copy Markdown：复制当前消息内容
- Reader：打开/翻页/复制，关闭无残留
- LaTeX click：可用且不影响用户选择/复制公式文本（selection guard 生效）
# ChatGPT DOM discovery implementation note (2026-08-22)

ChatGPT content discovery uses one `ChatGPTPageIndex` observer and one page-level
coalescing timer: capture after 400ms of quiet or at most 1000ms of ongoing
mutations. This bounds publication latency, not how long discovery remains
available. Runtime initialization scans existing official action rows; relevant
DOM mutations and `pageshow`/`resume`/visible lifecycle wakes scan again. A
message is admitted only when it has an assistant message ID, non-empty
assistant DOM, a connected official action row, and no active generation state.
There is no fixed load deadline: a delayed official row triggers whenever it
actually appears.

The document-start bridge observes conversation GETs by their URL identity even
when ChatGPT fetches before updating the SPA route. A later matching route can
consume that captured source; a late source signal supplements the same pool
without a fixed deadline, polling, or extension-initiated conversation fetches.
Compilation keeps immutable bodies obtained within the same document when
unrelated hydration changes the PageIndex revision, then schedules another
capture. Route and disposal fences still reject stale-document work.

`ChatGPTConversationHostMonitor` clones the assistant root once and converts it
through the existing Markdown Adapter once. `ConversationContentRepository`
stores only IDs, prompt text, Markdown, order and digest in a
`Map<conversationKey, ConversationPool>`. Equal content is idempotent, changed
content for the same assistant ID replaces the old body, and DOM removal never
shrinks the pool. SPA navigation switches the active pool; a page reload clears
all pools naturally with the content Runtime. PageIndex submits the complete
observed outer host-slot sequence. The Repository retains it as a private
skeleton, accepts shared-anchor overlapping windows and interior insertion, and fills each
assistant body at its containing slot. Mounted subwindows cannot shrink the
skeleton, conflicts cannot reorder it, and mutable `conversation-turn-N` values
are never persisted as ordinals. Public V1 snapshots omit empty slots and keep
dense derived ordinals.
Ordinary entry remains `historyStatus=partial`; an accepted 5.3 source seed is
`historyStatus=get`. **Refresh message directory** uses the legacy empty
`?message=` query. It sits above Previous and Next with its own switch under
Buttons → Directory. Reading & messages → Directory offers automatic loading
(on by default). After page load and settings confirmation, an existing
conversation without a `message` parameter can reload once. Existing deep links,
pending bookmark navigation and an active composer draft or generation take
priority. A rapid same-tab redirect cannot trigger a second automatic reload.
Current hosts need not expose the former navigation skeleton.
It never runs a whole-page sweep; a new slot keeps the same `get`/`partial`
downgrade rules. Cross-conversation message links use `messageId` instead.

Reading & messages → Directory view offers Grouped (the default) and
Expanded. Former Accordion preferences in settings and imported files map to
Grouped. Grouped displays the most recent 20 obtained turns
individually and groups earlier turns by local date in runs of at most 15. Group times
come from existing host metadata, with an explicitly associated prompt time as
fallback. Contiguous unknown dates use a turn range. Groups are presentation
only, and message rows use the existing preview and exact navigation.

`ChatGPTConversationSurface` remains the accumulated-content join for Directory,
Stepper, navigation and multi-message consumers. Toolbar placement and
current-message Copy/Reader/Export/word count use the mounted message DOM and do
not wait for Repository admission. Selection copy and annotation re-read the
current Range on action; a matching canonical projection is preferred, with a
same-message DOM fallback when pool evidence is unavailable. Formula click,
PNG, SVG and MathML remain directly DOM-backed.

The production path has no active conversation request, Settings retry, polling
or synthetic scrolling. Chrome/Firefox use only the bounded 5.3 document-start
GET seed bridge for both supported browsers.
See [ADR-0024](adr/ADR-0024-chatgpt-dom-authoritative-content-pool.md) and
[ADR-0025](adr/ADR-0025-chatgpt-stable-message-identity-and-local-actions.md).

### Consumer interaction consistency

- Grouped and Expanded Directory modes share message summaries. Replacing a message at the same position also refreshes its Reader and Export actions.
- Message bookmark saving permits unrelated conversation updates while the dialog is open, after revalidating the selected message. It still rejects missing canonical content and changed message identity/content; partial-history saving policy is unchanged.
- Persistent ChatGPT annotations synchronize between the page and Reader using the same conversation/message identity. Opening Reader through the current-message fallback does not drop the annotation document. The former opt-in is retired: verified ChatGPT annotations are saved locally after explicit Save (ADR-0006).
- The composer annotation manager supports one-row insertion and deletion, multiple selection and selecting all search results. With no selection, batch insertion uses the current results. Changing the query or scope clears selection. Confirm deletion before removing anything. Insert and delete appends to the draft without sending, verifies the write and removes only matching versions. The All view supports review without cross-conversation writes.
- Markdown, offline ZIP, PNG and the suggested PDF print name use `messageExportFilename.ts` and the original one-based message numbers from the selected sections. Selecting 7, 3, 2, 4 produces `Title_2-4,7`. Long sparse sets use the endpoints, count and a short identifier. Unnumbered messages keep the title. A manually changed PDF heading takes precedence. The document heading and numbering inside the export stay independent of the filename.
- The lower-right page controls use one circular trigger with a left-expanding glass drawer, unchanged action order, keyboard access, reduced-motion support, and narrow-screen internal scrolling. This controller is currently mounted only for ChatGPT; no separate control implementations on other platforms are changed.

### 设置中心迁移（2026-09-12 实施）

- 资料库面板内的设置采用八类导航和跨分类搜索。公式导出、输入增强细项可直接操作，其他平台开关退出普通设置但保留旧存储值。
- 输入框不再挂载输入增强配置按钮、配置弹层与说明弹层；换行、列表、加粗与公式助手仍由原控制器执行。
- 主题支持跟随页面、浅色与深色；缺省跟随页面。不更改 Reader 正文、导出或 Prompt 管理的布局。

### 2026-09-12 高亮与消息工具栏

- 高亮的独立 `highlights:*` 协议和 `aimd:highlights:document:v1:` namespace 保存会话、助手消息身份、原页、引用、selectors、颜色和修订。书签与注释的持久化格式不变，打开资料库不会迁移或修复数据。
- 同一会话、消息与选区重复标记更新颜色；不同选区独立保存，重叠处显示最近修改的颜色。删除后剩余标记重新显示。绘制复用原锚点解析和矩形层，不包裹正文，也不创建第二内容观察器或空闲轮询。
- 资料库逐类型读取原始记录，在内存投影搜索结果；20 条分页，列表显示原记录日期。注释和高亮均保留原页入口：注释尽力定位，定位服务失败时仍尝试打开来源；高亮目前只打开会话，尚无跨页面精确定位。没有高亮转注释、重新关联或等待加载队列。该阶段云端及本地文件仍只处理书签；后续完整资料库备份见 2026-09-25 的能力更新。
- 页面助手工具栏沿用原消息识别与挂载条件，鼠标悬停向左展开；无悬停能力时仍可点击，外部点击或 Escape 收起，隐藏动作不可聚焦。字符统计继续使用原 Chars 算法；右侧第二行显示网站时间，优先 update_time、其次 create_time，日期与时间不含年份，按界面有效中英文语言格式化。时间缺失或读取失败只省略时间，不影响工具栏。目录预览工具栏保持原样。

### 2026-09-13 资料库对话筛选与批量管理（左侧对话导航已由下一节替代）

- 注释和高亮的左侧导航提供全部对话与各对话记录数量。分组按现有 document key / conversation ID，同名对话保持独立；导航搜索支持标题和会话 ID，长列表仅挂载当前窗口的最多 40 行。
- 两种类型支持批量删除，高亮支持批量改色。选择本页最多 20 条，翻页保留选择；切换类型、对话或内容搜索清空选择。退出批量模式恢复普通详情入口。
- 批量删除确认显示记录与对话数量。复用逐条 CRUD 和修订校验，成功项退出选择，失败项保留；缺失记录不会记为成功。写入完成但刷新失败仅重试读取，不重复提交。删除最后一个当前对话记录后回到全部对话。
- 上述索引和选择都是 UI 内存状态，不新增存储或改写旧书签、注释格式。视觉与验证进度见 [本轮记录](plans/2026-09-13-workspace-visual-conversations.md)。

### 2026-09-14 文件夹与对话归档

- 注释和高亮共用文件夹及自定义对话名称；书签保留自己的文件夹和存储格式。左侧按文件夹筛选，右侧对话横条可展开；同时最多展开一个对话，长对话按 20 条分页。消息目录每页 20 个，文件夹树最多挂载 40 行。
- 文件夹以稳定 ID 关联父级，沿用四级与同级重名限制。以整个对话移动，后续新增注释、高亮自动使用同一归属。两种类型只共享组织信息，删除某一种内容不会连带删除另一种。
- 自定义名称优先显示；清空后恢复来源名称。只在身份匹配的当前 ChatGPT 页面被动补读标题，没有标题时显示“未命名对话”。URL 保留用于原页跳转，不作为列表名称或身份。新增注释/高亮在保存时再次读取匹配页面的标题，复用 document.title 字段；成功写入时补齐已有 bundle 的标题，空值不覆盖已有标题。同色高亮重试可补齐标题而不修改高亮 revision。打开资料库不批量改写旧记录。
- 无组织目录的旧资料显示在未分类，打开不写入迁移。元数据保留对话别名和归属，因此删除最后一个条目后，已经归档的对话仍可移动；删除文件夹须先移出它的对话和子文件夹。
- 对话级选择提供批量移动及当前类型的删除/改色；条目级选择提供删除和高亮改色，两个模式互斥。删除确认固定本次记录集合，新增条目不自动加入；失败项保留重试，未知应答先重读核对。
- 右下角只保留一个品牌/设置入口：hover 或聚焦展开抽屉并显示设置图标，点击直达设置，已打开时切换到设置。设置侧栏展示信息页和好友迹、支持入口；相应入口与分类正确反映选中位置。2026-10-02 更新为信息页跟随设置分类共同滚动，只有好友迹和请我喝咖啡固定在底部。
- 当时的书签专用备份不包含组织目录；2026-09-25 的 4.0 本地资料库导出与云快照 v3 已扩展到已保存的高亮、注释及其组织目录，旧文件仍只按书签范围导入。

2026-09-21 可靠性补充：资料按“文件夹 → ChatGPT 网页/对话 → 当前类型的条目”展示，网页归类使用稳定的 conversation ID；普通链接、项目链接和查询参数不会把同一对话分成多页。目录与正文分别读取；目录异常时仍显示可读资料，禁用依赖目录的归档和命名，重试成功再恢复，不覆盖旧目录。正文读取失败保留错误，不能伪装成空资料。信息页可直接点击任一设置分类返回，搜索和控件状态继续复用。

Buttons has five groups. Input Enhancement is configured outside the composer.
The current-conversation annotation entry is automatic. Appearance offers nine
presets including adaptive blue and teal. The hexadecimal RGB
editor ignores case and strips hashes. Saved Classic blue and Lilac values are
still valid custom colors. Portable settings preserve valid colors and ignore
retired composer-entry fields.

2026-10-01 hydration correction: rolling virtual DOM windows merge by stable-ID order constraints in the existing content pool. Structure/identity observations retain topology before body coalescing; admission receipts, not compilation alone, acknowledge captures. Refused bodies remain dirty for a genuine host/lifecycle signal, with separate admission diagnostics. Source-only history keeps its established projection policy and late GET anchors allow newer DOM tails. Exact assistant identity and compatible user pairing preserve the same content through provisional/changed owner markers; unique contained message IDs can prove a logical slot before its marker stabilizes. Native assistant-only search units can enter before their Prompt remounts. Window-local fallback keys stay out of semantic identity; aliases and publication validate before private commit. A disjoint mounted window can use the existing scroll root to tentatively place its completed bodies before history or after the latest end; later mounted/shared order corrects that placement instead of discarding obtained bodies. No extra observer, polling, conversation request, consumer pool or storage change.


新回复生成时，即使用户正在上方阅读历史，目录、阅读器和跨消息导出也按同一会话顺序追加已完成的回复。分段加载的历史可校正暂排位置，重新生成旧回复保留原位置。详见 [ADR-0035](adr/ADR-0035-conversation-order.md)。

### Directory and Prompt manager additions (2026-10-28)

`chatgptDirectory.previewAssistant` defaults true for new or missing settings. When enabled, it displays both Prompt and AI reply as plain text, each bounded by `previewMaxChars`; explicit saved preferences are preserved. Width is
limited by 65% of the available page area and the space beside the rail, excluding space reserved for docked Sticky. No new content
source, navigation owner or discovery work is introduced.

Prompt manager exposes Insert while preserving the composer draft and cursor
marker. Inserting a Prompt never deletes the saved entry; deletion is available
only through the normal explicit delete action. Settings-only detached contexts
without a composer disable insertion while keeping editing and deletion available.


### Reader reading styles and formal PDF (2026-10-28)

`reader.readingStyle` accepts `modern`, `book`, `document`, `solarized-dark`, `nord`
or `dracula`, defaults to `modern`,
and round-trips through the existing Reader settings and portable configuration.
The selector is in Reader settings and applies to in-page and detached Reader.
Its six choices adapt GitHub Light/Dark, Solarized Light/Dark, Nord and Dracula.
Document backgrounds, glass toolbar colors, page inputs, full pager and code
colors use the same theme variables, independently of app appearance. The
continuous canvas preserves the existing controls and positions.
It changes presentation only; content, source spans, images and annotation
records are unchanged. Fonts use local system fallbacks, so exact metrics vary
across operating systems. PDF uses an independent formal report style with a
compact title block, neutral Prompt rules, explicit print typography and the
existing code/table/formula pagination safeguards. Other export formats retain
their current appearance and content choices.

### Defaults and message time (2026-10-29)

Page Directory and assistant previews default on; Enter-as-newline defaults off.
Both formula action surfaces default PNG copy/save on and SVG/MathML off.
These defaults apply to new installs and missing fields, preserving explicit
choices. Arrow navigation, link cleanup, button and selection defaults are unchanged.
Annotation persistence is a retired opt-out: verified ChatGPT annotations always
use the existing background-owned local Library store. No cloud upload is implied.

Message time prefers passive host-cache reply metadata. When absent, the driver
may use one official separator time within the exact matched `data-turn-key`,
with an explicit Prompt label. It never borrows time from preceding turns or
parses relative display strings. Missing/invalid/ambiguous time stays hidden.

### Directory preview text size

`chatgptDirectory.previewFontSizePx` adjusts hover-preview body text from 10px to
24px in 1px steps, defaulting to 13px. It is
saved and included in portable settings, without changing rail labels or the
underlying message. A missing value uses the default-theme 13px; previously
stored development percentages convert using that 13px baseline.

### In-page reply outline and conversation search

The page outline reads visible semantic heading elements only from mounted,
obtained assistant surfaces; hidden role headings and code examples are excluded.
It occupies the left gutter and is bounded by the reply's bottom. It hides for
headingless replies or insufficient space, and expands title levels on hover or
focus. `chatgptDirectory.outlineEnabled` defaults on; `outlineScale` and
`railScale` independently range from 50 to 200 in steps of 10, default 100.
Both scales and the outline switch use normal settings and portable transfer.

Search is available inside the lower-right drawer, hidden when collapsed. It
searches obtained questions and replies, including available readable rich-content
projections, and never initiates a history fetch. Each matching occurrence has a
separate result identifying its role, message and bounded context. The first 100
results render initially. Each request for more appends up to 100 results in
place. Keyboard focus continues at the first new row. Counting stops at 10,000
and the UI explicitly discloses the cap. Unobtained history is not represented.

Results use the existing Directory preview renderer and settings. A connected,
identity-matched message can be resolved directly; unmounted messages use the
shared navigator. The target range is accepted only after document, identity,
source text and rendered text evidence have been checked. Missing or ambiguous
matches are reported instead of guessing. Loading older turns may change the
ordinal during a jump. The jump can continue only for the same document,
branch, turn, question, reply and matching role text. Closing, changing the
query or leaving the conversation cancels pending navigation.
Query text is session-local. Desktop results occupy the
left-center area so previews fit beside them; narrow layouts reserve space below
results for the same preview.

Conversation search uses the shared shortcut registry as `navigation.search`,
default Cmd/Ctrl+Shift+F. It works on the page and in its composer, respects IME
and dialog scopes, and participates in conflict detection across both composer
and page commands. Native Cmd/Ctrl+F is unchanged.


### Current-conversation highlights panel

- Open the highlights panel from the ChatGPT page-tools drawer. Saved blue/yellow/red highlights
  appear automatically; creating a mark does not force a closed panel open.
- Filter by multiple colors, read full formatted selections, locate the original passage, recolor
  a highlight or delete its canonical record. Written notes remain available
  through the composer annotation chip and original manager.
- Locate checks for a unique passage across the verified reply's mounted content
  blocks. Directory and highlight locate each allow one short remount recovery
  within the existing navigation deadline. Directory confirms the exact reply
  is visible. Highlight locate resolves the saved excerpt again after scrolling
  and confirms it is visible. User input or a conversation or branch change
  stops the pending scroll.
- Header dragging, keyboard movement, both bottom-corner resize handles, position lock and close
  are supported. A header toggle switches between floating and right-docked layouts.
  Docking reserves page width; drag the left divider to resize. Width follows the
  viewport proportionally and never exceeds half the visible page. Floating geometry
  and dock width are remembered separately.
- Device-local geometry and lock preferences persist. Visibility belongs to the
  browser tab session; new tabs start closed. Filters are kept per conversation
  while the panel runtime lives; refresh restores the last conversation's filter.
- This view performs no automatic message sending, conversation fetch or upload.
  It operates within existing selection/anchoring support, not arbitrary website
  elements, and leaves original annotations, highlights and backup formats intact.

Sticky displays the complete saved selection using Reader Markdown and formula rendering, without collapsed previews. Its page-tools entry uses an icon with a tooltip. Docked Sticky stays below official page menus and dialogs.

Directory previews include the same enabled message actions, character count and timestamp as the message toolbar, without an outer toolbar frame. Message button settings apply to both. Sticky visibility and pinning are configurable under Buttons → Page. Below 900 CSS pixels the sidebar temporarily floats; widening restores docking unless the user chooses to keep floating. Reader transient feedback no longer participates in footer sizing.
