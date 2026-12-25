# Runtime Protocol (Content ↔ Background)

本文档定义 AI-MarkDone 当前 content runtime 与 background runtime 之间的协议边界。代码权威定义在 `src/contracts/protocol.ts`，本文档负责解释语义与约束。

---

## 1. Source Of Truth

- Code contract: `src/contracts/protocol.ts`
- Background entry: `src/runtimes/background/entry.ts`
- Content entry: `src/runtimes/content/entry.ts`

本文档不重复 `BLUEPRINT.md` 的高层架构原则，只描述协议本身。

---

## 2. Message Shape

每个 request 必须包含：

- `v`
  - 当前协议版本，必须等于 `PROTOCOL_VERSION`
- `id`
  - request id，用于追踪与响应匹配
- `type`
  - 消息类型
- `payload`
  - 仅在需要时出现，且必须是可序列化数据

每个 response 必须包含：

- `v`
- `id`
- `type`
- `ok`
- `data` 或 `error`

---

## 3. Serialization Rules

- 只允许传输可序列化数据
- 禁止传输 DOM 节点、函数、类实例
- payload 应保持最小，不把页面状态对象整体跨 runtime 传递

---

## 4. Error Model

当前协议错误码：

- `UNKNOWN_TYPE`
- `UNTRUSTED_SENDER`
- `INVALID_REQUEST`
- `INTERNAL_ERROR`
- `QUOTA_EXCEEDED`
- `INVALID_IMPORT`
- `MIGRATION_IN_PROGRESS`
- `NOT_FOUND`
- `INVALID_PATH`
- `CONFLICT`
- `AUTH_REQUIRED`
- `PERMISSION_DENIED`
- `RATE_LIMITED`
- `PROVIDER_UNAVAILABLE`
- `INTEGRITY_MISMATCH`
- `SNAPSHOT_CORRUPTED`
- `SCHEMA_UNSUPPORTED`
- `SOURCE_UNAVAILABLE`

规则：

- 对于已通过协议校验并进入 handler 的请求，background 必须返回稳定错误码
- 对于非法或非扩展消息，当前 background entry 采用静默忽略，而不是回发结构化 `INVALID_REQUEST` / `UNTRUSTED_SENDER`
- 对于面向 tab 的 Chrome 生命周期竞态（例如 `No tab with id`、`Receiving end does not exist`、`Could not establish connection`），background entry 采用 best-effort 静默降级，不把它们作为协议错误返回
- 调用方应基于错误码决定降级或提示；是否重试必须同时考虑请求是否为只读、是否幂等，以及消息是否可能已经送达
- 新增错误码时，必须同步更新本文档与代码契约

Background 先校验消息，再按请求类别分发到唯一 handler。反向发送给 tab 的应用层 RPC 经过 `backgroundBrowser.requestTab`，同样要求回执的 `v`、`id` 和 `type` 匹配。Chrome 的 callback `runtime.lastError` 与 Firefox 的 Promise rejection 在该驱动内处理。

### 4.1 Transport failures are not protocol errors

content/Reader 发起的 feature RPC 固定经过两层结果：

1. `src/drivers/shared/rpc.ts` 返回 `RpcCallResult`
   - `kind: "response"` 表示收到了与原请求 `v + id + type` 完全匹配、且 success/error envelope 合法的协议响应
   - `kind: "transport-failure"` 表示请求没有形成可信协议响应，错误码只属于 transport：`RUNTIME_UNAVAILABLE`、`CONTEXT_INVALIDATED`、`RECEIVER_UNAVAILABLE`、`REQUEST_TIMEOUT`、`INVALID_RESPONSE`、`TRANSPORT_FAILED`
2. `src/drivers/shared/clients/clientResult.ts` 把它投影为 `RuntimeClientResult<T>`
   - `ok: true` 才允许读取业务数据
   - `ok: false` 必须保留 `failure.kind: "protocol" | "transport"`；业务 client 和 UI 不得再从异常字符串或缺失的 `data` 反推“空数据”

合法 success envelope 仍必须经过对应 feature client 的 payload decoder。读取响应缺少必需字段、集合内记录结构错误，或 mutation 未返回约定 acknowledgement，都归为 `INVALID_RESPONSE`；presentation/cache 不得先行提交。toggle 交互必须先读取一次 canonical 状态，再执行显式 desired-state mutation，异步边界后复核当前 URL/source revision，禁止二次 toggle。

传输失败的 `delivery` 语义固定为：

- `not-sent`：当前调用方已知请求没有进入可信接收方，例如 content script 的扩展上下文已失效，或没有 receiving end
- `unknown`：请求可能已经送达并执行，但调用方没有拿到可信响应，例如 timeout 或通用 transport failure

重试规则：

- shared RPC driver 不做默认自动重试。设置初始化/唤醒读取、detached Reader 会话读取、书签列表/位置/文件夹列表读取显式启用 `recoverReadOnWake`：仅 allowlist 中的读取请求遇到确定未送达的 `RECEIVER_UNAVAILABLE` 时延迟 150ms 重试一次，仍共用原 deadline；不重试 timeout、无效响应、上下文失效或 mutation。
- mutation（书签保存/删除/移动、设置写入、Prompt 写入、发送、备份/恢复等）在 `delivery: "unknown"` 时禁止自动重放；除非未来为该 family 增加 background 端 operation id 与幂等去重契约
- 只读请求如需重试，必须由明确的用户动作或该 feature 的有界恢复策略触发；UI 不得递归重试或形成隐藏轮询
- `CONTEXT_INVALIDATED` 不能通过同一旧 content context 内重试修复，presentation 必须要求用户刷新当前页面

UI 状态规则：

- `loading`、真实业务 `empty`、`error` 必须是互斥且可观察的状态；只有成功响应里的空集合可以渲染“没有文件夹/没有记录”
- 读取失败时允许保留 last-good cache，但必须同时显示断连状态与恢复动作，不能用空数组覆盖 cache
- 设置读取失败时不得把 `DEFAULT_SETTINGS` 当成已加载的 canonical state，且设置管理面板必须锁定编辑；设置写入只有在 background 成功确认后才能提交，失败时回滚界面
- Reader 的全量 category 写入必须串行，并在队列中基于最新 confirmed state 合并 patch；任何持久化入口都必须消费 rejection、回滚对应 preview 并展示错误
- detached Reader 在 `readerSession:get` 返回 `NOT_FOUND` 或成功返回 `session: null` 时显示 session expired；权限拒绝、无效数据及读取失败分别提示，transport failure 不视为过期。启动错误附带 stage/code，日志不记录正文或原始错误文本。书签读取失败只禁用当前书签操作并提示，正文仍显示，刷新成功后恢复书签状态。

完整决策见 `docs/adr/ADR-0012-runtime-rpc-failure-semantics.md`。

---

## Page lifecycle recovery

- `SettingsClient` coalesces `resume`, persisted `pageshow`, and visible transitions into a bounded read. Live storage events and newer reads fence stale responses. Disposal removes its storage/page listeners, cancels retry timers, and ignores late reads. `CONTEXT_INVALIDATED` stops recovery attempts in that old context.
- Detached Reader and the rich-asset relay retain their UI/connection during persisted `pagehide` (BFCache), and clean up on real page teardown. Reader refresh completions cannot update a disposed panel. Source-side asset leases still release on pagehide and are reacquired on demand.
- Content discovery already coalesces wake signals into one host reconciliation. Recovery never automatically reloads a ChatGPT page or replays writes/sends; unsent composer drafts remain owned by the current page.
- Full browser restart, extension update/reload, and discarded-page reconstruction are distinct from a frozen page or background-worker restart. This change does not persist conversation snapshots to disk or promise restoration of transient Reader position/unsaved edits after a full page discard.

## 5. ChatGPT DOM content seam (page ↔ content runtime)

ChatGPT 内容获取使用 Chrome/Firefox document-start 的 5.3-compatible page bridge 作为初始 source seed，但不新增 content ↔ background runtime message。Bridge 只观察宿主自身的 same-origin JSON conversation GET，并通过事件/bridge memory 暴露 `peek/readBaseline`；扩展不主动发起 conversation GET/POST。唯一 `ChatGPTPageIndex` observer 继续提供当前页面的 message identity、assistant root、official action row 与 generation 状态；`ChatGPTConversationHostMonitor` 在 Runtime 初始化、相关 DOM mutation 以及 `pageshow`、`resume`、重新 visible 时，通过一个页面级短防抖扫描。

消息时间请求只从宿主当前页面已加载的查询缓存读取匹配的 assistant ID 和时间数字，不读取正文、不主动请求会话接口；缓存结构不可识别或时间缺失时返回空值。该可选元数据不得阻断 Toolbar、Directory 或 DOM fallback。

assistant message ID、非空正文、已连接的官方操作栏和非生成状态同时满足后，Monitor clone 正文一次并通过现有 Markdown Adapter 转换一次，再按 assistant message ID 写入 `ConversationContentRepository`。官方操作栏只是完成和挂载触发信号，不是正文来源。相同正文幂等忽略，变化正文覆盖；DOM 被虚拟化移除不删除已入池内容。

Repository 在当前标签页内维护 `Map<conversationKey, ConversationPool>`，SPA 切换只切换 active pool，返回旧会话时恢复旧池并用当前 DOM 更新。页面刷新或 content Runtime 重建后池自然清空。内容以稳定 `assistantMessageId` 为键；已有 GET `mapping/current_node` 顺序是 provisional source order，DOM 提供的外层 stable-ID slot sequence（旧版 `data-turn-id-container` 或新版 `data-turn-key`）在 identity overlap 后成为最终顺序，不按 UUID 或会动态重编号的 `conversation-turn-N` 排序。完全无重叠的窗口先按 ID 暂存，出现冲突证据后拒绝该批次。普通 DOM capture 的 `historyStatus` 为 `partial`，GET seed 为 `get`；空 `?message=` 是目录刷新兼容入口，由页面手动刷新或符合条件的入页补载触发，当前宿主不保证创建旧官方导航骨架；不触发逐 slot sweep，新增槽位会降回 `get` 或 `partial`。内容链路没有主动 conversation 请求、轮询、逐消息计时器、Settings retry 或第二 Repository。

目录、Stepper、Reader、书签统一通过 `ConversationNavigationPortV1` 按唯一 assistant message ID 重新解析；序号或 provisional turn/user 标签变化不否决同一消息，已知冲突仍拒绝。目录/Stepper 每次点击替换旧请求；Reader/书签仅复用同一 source、同一 target 的活动请求。一次请求的 source wait、materialization 和 alignment 共用至多 15 秒 absolute `deadlineMs` 与 AbortSignal，用户输入和 document/projection 变化取消旧工作。目录没有匹配消息时只重建当前列表，不按旧序号跳到其他消息。失败共用 UI 反馈及显式新标签链接，不自动刷新当前页。

公式点击复制与 PNG/SVG/MathML 动作直接从被操作的公式 DOM 经 math parser Adapter 解析，不依赖 Repository 是否已收录所属消息。Toolbar 及当前消息 Copy/Reader/Export/词数可直接从仍挂载的对应消息 DOM 工作；跨消息 Reader/Export、Directory 与 Stepper 使用 Repository/Surface，书签保存继续要求 canonical identity 与 pool-proven position。协议版本保持 v1；书签请求的兼容扩展见下文。

## 6. Current Request Families

### Connectivity

- `ping`
- `content:ready`

用途：

- content 与 background 之间的协议可用性确认
- content runtime 在 supported 页面完成初始化后向 background 发送 `content:ready`，payload 为 `{ platform, url }`
- background 以 `sender.tab.id` 为权威更新该 tab 的 action icon/popup 状态；没有 sender tab id 时返回 `{ ready: false }`，不记录长期 tab registry

### UI intent

- `ui:toggle_toolbar`

用途：

- background action click 对 supported hosts 发送 `ping`；收到匹配且含 `pong: true` 的成功回执后才发送 `ui:toggle_toolbar` 通知 content 切换主面板入口
- ChatGPT full runtime 处理该 intent 时打开完整 BookmarksPanel；Gemini、Claude、DeepSeek formula runtime 处理该 intent 时打开全局书签管理面板
- 如果 tab 已关闭、discard/freeze 恢复中，或 content script 暂不可达，background 将该次点击视为生命周期竞态并静默跳过；页面恢复后由 `content:ready` 重新接回

### Detached Reader session

Session store mutations share the background storage queue. Binding and refresh update only an existing record with the captured revision; they cannot resurrect a closed session or overwrite a newer refresh. Completed snapshots remain readable after a service-worker restart from `storage.session`; browser restart or extension reload may remove them and requires reopening from ChatGPT.

Creation and refresh use the same Reader snapshot validator. A missing or mismatched source reply, an invalid snapshot, or an over-budget rich-content payload leaves the last accepted snapshot intact and returns `SOURCE_UNAVAILABLE` on refresh.

Background tracks in-flight session creation until the Reader tab ID has been persisted. Requests for that session await this binding before reading storage and enforcing sender identity; waiting does not grant access to another tab. The barrier is released on both success and failure.

- `readerSession:create`
- `readerSession:get`
- `readerSession:refresh`
- `readerSession:draft`
- `readerSession:beforeSend`
- `readerSession:send`
- `readerSession:locate`
- `readerSession:close`
- `readerSession:assets`
- `readerSession:releaseAssets`

Rich-asset requests carry `version: 1`, the sender-bound `sessionId`, `itemId`,
optional `leaseId`, and exact block ID/visual-digest pairs. Background selects
the unique stored snapshot item and supplies `sourceItem/sourceUrl`; a Reader
cannot substitute arbitrary source content. Only the registered Reader tab may
request assets. The source accepts forwarded requests only from its own extension
background, retains session leases, and rejects stale document/item ownership.
Source close, Reader close/tab removal and runtime teardown release resources.
Late success after cancellation or session removal is released again safely.

Snapshots limit rich descriptions to 512 blocks and 2 MiB in aggregate; bitmap
data is never stored in `storage.session`. Loaded-image page URLs are redacted
to non-authoritative live-image descriptions. Asset replies contain only bounded,
white-list-copied extension-origin Blob refs, one primary per block. A primary
SVG ref may carry one PNG fallback with the same block ID. Both capabilities
count towards the same lease budgets; legacy single-ref replies remain valid.
SVG/PNG bytes cross the lightweight
extension iframe through the separate rich-asset relay V1 MessageChannel using
begin/chunk/commit/release, sequential transfer buffers and byte/pixel/lease limits.
Reader falls back to the prepared PNG if the SVG image cannot decode. Missing
or undecodable images leave readable placeholders. Cross-document Blob
partition behavior must pass actual Chrome/Firefox installation acceptance.

用途：

- ChatGPT content runtime 打开独立扩展页 `reader.html`，并把当前 fresh `ReaderItem[]` 序列化为 `ReaderSessionSnapshot`
- detached Reader 页按 `sessionId` 读取快照，复用现有 ReaderPanel 渲染、bookmark、复制、评论与 Sticky 基础能力
- detached Reader 页请求 refresh/draft/beforeSend/send/locate 时，background 按 session 记录把请求路由回原 `sourceTabId`，由源 content runtime 调用既有 `collectFreshReaderContent`、`readComposer(adapter)` / `writeComposer(adapter, text)`、发送前 position restore arm、`sendText(adapter, text)` 与 ChatGPT same-page navigation helper

关键语义：

- session identity 由 `sessionId + sourceTabId + readerTabId` 绑定；所有 reader 发起的 `get/refresh/draft/send/locate` 请求必须来自绑定的 `readerTabId`
- `readerSession:create` 只能由带有 `sender.tab.id` 的源 content runtime 发起；source tab id 以浏览器 sender 为准，不从 payload 信任
- `reader.html#sessionId=...` 中的 hash 只作为 Reader 页启动时的 session lookup key；它不能绕过 background 的 `readerTabId` sender 校验，不能单独授权读取 snapshot 或触发 refresh/draft/send/locate
- `readerSession:draft` 是 detached Reader 与源 ChatGPT composer 的草稿桥：不带 `text` 时读取源 composer 当前文本，带 `text` 时把 detached 发送浮层关闭/取消时的本地草稿写回源 composer；它不做实时双向同步
- `readerSession:beforeSend` 是 detached Reader SendPort 的发送前准备桥：只在源 content runtime arm 发送后位置恢复，不写 composer、不触发发送
- `readerSession:send` 在转发给源 content runtime 前会 best-effort 激活源 ChatGPT tab，让官方 composer 发送尽量匹配官网内 Reader 的可见/焦点条件；源 content runtime 随后调用 `sendText(adapter, text)`
- `readerSession:locate` 在转发给源 content runtime 前会 best-effort 激活源 ChatGPT tab；定位成功或失败都不得关闭 detached Reader tab，只有用户显式关闭 Reader tab 或 Reader 内 close action 才清理该 session
- `readerSession:locate` 的可选 `documentKey` 必须是非空字符串；background 根据已绑定 session 的 `sourceUrl` 派生 canonical key；官方首页/临时页使用可信 session snapshot 中已有的 page-scoped identity，保留原定位能力。两者都覆盖 caller key，不能信任 Reader payload。Reader item 新增可选 `meta.documentKey` 运行时/session 元数据，随 items 更新用于页内定位，旧项可回退其捕获 URL/文档，不涉及书签或备份迁移。源会话改变时 shared navigation 返回 stale。正常完成的 RPC 返回 `{ located: boolean }`，`ok: true` 只表示处理成功，Reader 仅将 `located === true` 视为定位成功。源页负责可恢复失败反馈，取消/stale 静默；transport 失败由 Reader 提供显式新标签兜底。Reader RPC timeout 为 20 秒，覆盖源页 15 秒定位预算。
- detached Reader bookmark 不新增 reader-session 私有协议；ChatGPT 会话从 `bookmarks:list` 按 assistant message ID 映射当前 Reader 序号，创建时复用 bookmark save dialog，再通过 `bookmarks:save` / `bookmarks:remove` 写入同一套 bookmarks storage/index。非规范旧页面仍可读取 `bookmarks:positions`。
- session 状态只写入 `chrome.storage.session` / `browser.storage.session`，不 fallback 到 `storage.local`，不依赖 MV3 service worker 全局变量；service worker 休眠后，下一次用户动作可从 session storage 重新读取并继续路由；如果当前浏览器目标不提供 session storage，`readerSession:create` 必须稳定失败，不能把对话快照持久化到 local storage
- v1 不做实时 tail sync、不强制保活、不设置 tab `autoDiscardable=false`；detached Reader 启动时拿一次 fresh snapshot，用户可手动 refresh
- source tab 关闭时，background 监听 `tabs.onRemoved(sourceTabId)`，删除 session 并 best-effort 关闭对应 `readerTabId`
- reader tab 关闭时，只删除 session，不关闭官方 ChatGPT 页；detached Reader 页内的 Reader close action 会发送 `readerSession:close` 并关闭当前扩展页
- source tab frozen/discarded、content script 不可达或扩展重载时，transport failure 必须展示 disconnected/reload 状态；只有可信协议响应确认 session 不存在时才展示 session expired，不抛 unchecked runtime error
- 当前合规边界接受 `src/contracts/protocol.ts` 对 `ReaderSessionSnapshot` 的外层结构校验配合 background sender-tab binding、Reader Markdown sanitize、extension session storage 共同作为 v1 防线；更细的 item-level schema/size validation 或 source URL 复核可以作为后续防御深度增强，但不是当前协议可用性的前置条件

### Reader annotations

- `annotations:list`
- `annotations:create`
- `annotations:update`
- `annotations:remove`
- `annotations:navigate`
- `annotations:draftRead`
- `annotations:draftWrite`
- `annotations:draftRemove`
- background → content `annotations:focus`

用途：

- ChatGPT Reader 注释按已验证的 `conversationId` 分 bundle 写入 `browser.storage.local`；background 是唯一写入方，官网 Reader 与 detached Reader 复用同一协议客户端
- `reader.persistAnnotations` 只 gate `annotations:create`：关闭时新建注释留在当前页面 runtime；`annotations:list` 仍读取并展示已有 durable 记录，已有记录的 `annotations:update` / `annotations:remove` 也不受该偏好影响
- `annotations:list` 不建立持久化全局索引；省略 document 时由 background 扫描 annotation key 前缀，UI 在内存中完成搜索、会话分组与时间线排序
- 同一扩展上下文内已订阅的页面批注和 Reader 共享同一文档正在进行的读取。存储变更使该请求失效并触发新读取，各视图仍独立处理文档切换、选区锚点和临时批注。
- create/update/remove 每次只读写一个会话 bundle；update 携带 `expectedRevision`，版本不一致返回 `CONFLICT`，不做自动合并
- `annotations:navigate` 只接受 ChatGPT exact-host document。`annotationId` 保留原注释 ID；资料库高亮复用已有 `highlight:<id>` anchor namespace，不改变存储 ID 或新增高亮私有导航通道。background 只读对应存储记录，解析真实 assistant ID，通过纯 `buildChatGPTMessageUrl` contract 创建带 `?messageId=<id>` 的源对话 tab，并把一次性 `{ document, annotationId, assistantMessageId? }` intent 放入 `storage.session`。网页自身加载目标回复，扩展不构造 conversation GET。无法取得可靠目标 ID 的旧调用保留原会话打开兼容行为。
- 新页面通过 `content:ready` 校验当前 conversationId 后收到 `annotations:focus`。可选 `assistantMessageId` 必须为非空字符串；提供时先复用同一 ConversationNavigationCoordinator 的有界 source/materialization 等待，再打开 Reader 并聚焦精确注释或高亮。Reader 在高亮加载、切页和定位前后保留 document/assistant 校验；验证失败显示无法定位反馈，不把近似位置当作成功。
- annotation payload 只传可序列化的 document、target、quote、selectors、comment、timestamps 和 revision，不传 DOM、Range 或页面运行时对象
- Draft requests use canonical document/message/selection identity and a separate local recovery bundle. Write/remove require an expected revision; the background storage queue is authoritative. Draft recovery does not gate on `reader.persistAnnotations` and does not create a saved annotation. Synthetic page targets use runtime memory instead of these durable requests. Unsupported/corrupt stored versions reject writes, and quota/conflict failures preserve the editor input. This family is separate from `readerSession:draft`, which bridges the ChatGPT composer.

### Prompt library

- `prompts:list`
- `prompts:save`
- `prompts:delete`
- `prompts:restoreDefaults`
- `prompts:reorder`
- `prompts:recordUse`

用途：

- background 持有 Prompt Library 的 local-storage 写入权，正文存储在 `browser.storage.local` 的 `aimd:prompts:library:v1`
- content runtime 和 Reader 只通过 `prompts:*` protocol 读取或修改 Prompt，不直接访问 storage
- 首次读取时会 seed 4 条固定英文 v4 默认 Prompt（Humanize Text With a Skill、Turn Rough Ideas Into Prompts、Create a Reusable Skill、Translate Naturally），其中 Skill Creator 默认指向 OpenAI Codex `skill-creator` sample 目录，并要求最终输出一个自包含代码块 Prompt 来封装所有生成的 Skill 文件；默认 seed 不随界面语言切换；未修改过的默认 Prompt 由 `managedDefaultId` 继续接管，读取时会通过历史默认快照识别未编辑默认 Prompt，即使 `defaultPromptSetVersion` 未变化也会随当前默认 seed 升级；用户改过的默认 Prompt 会转为用户接管并不再覆盖；真实持久化过的 Reader 旧 `commentExport.prompts` 会迁移进同一个 shared library，其中旧 Reader 未改默认只保留 `Point-by-Point Revision` 作为普通可管理 Prompt，其余未改旧默认跳过；Reader 的 `promptPosition` 和 comment template 仍保留在 reader settings 中
- `prompts:list` 继续兼容 `context: "composer" | "readerComment" | "all"`、`query` 与 `includeDisabled` 参数，但 Prompt 本身不再按场景分库；Reader 与 ChatGPT manager 读取同一套 prompts
- `prompts:list`/library load 是纯读取：已规范化的 library 不会因读取被写回，已有 `updatedAt` 不会被刷新；只有默认集迁移、旧 Reader prompt 迁移或坏数据修复需要落盘
- `prompts:save` 会规范化 title、纯文本 triggerText（保存时去掉旧 `\`/`/` 前缀）、兼容字段与 timestamps；空正文返回 `INVALID_REQUEST`；同一非空 triggerText 在不同 prompt 之间冲突时返回 `CONFLICT`
- `prompts:delete` 保留对旧 `expectedUpdatedAt` 字段的协议解析，但携带该字段的旧版组合删除请求始终返回 `CONFLICT`，不会删除提示词。正常显式删除不携带该字段，沿用原有语义；插入提示词不会触发删除。
- `prompts:reorder` 接收 Prompt id 顺序并写回 library 数组顺序；`prompts:list` 不再按 last-used 时间重排，manager、autocomplete 与 Reader picker 消费同一 storage 顺序
- `prompts:restoreDefaults` 只补回缺失的内置 Prompt，不删除用户 Prompt，也不覆盖用户改过的默认 Prompt
- `prompts:recordUse` 只记录 `lastUsedAt`，不上传、不同步、不改变 prompt 内容，也不刷新 `updatedAt`
- `reader.commentExport.prompts` 只作为旧设置迁移输入和兼容字段；Reader picker、SendPopover、Settings、Reader 设置和 detached Reader 设置中的 Prompt 管理入口不得再把它当作运行时 Prompt 来源、数量来源或旧 Reader-only 编辑器入口
- portable Prompt JSON import/export helpers 属于 `src/core/prompts/promptLibrary.ts` 的 core-only 合同，不新增 runtime protocol，不让 UI 直连 storage，也不改变 `prompts:*` 作为唯一运行时读写入口

关键语义：

- Prompt Library 是私有、本地能力；v1 不做云同步、团队共享、公共市场、文件夹或 prompt chain
- 当前本地资料库导出和 Google Drive backup 处理已保存的书签、高亮、注释及其文件夹，不读取或写入 `aimd:prompts:library:v1`；未来如增加 Prompt 导入/导出或 Drive 同步，应消费其 portable JSON 模型，而不是直接暴露完整 local storage record
- Prompt 本身统一；ChatGPT 官方 composer 使用 Prompt 时只插入 Prompt 内容，Reader picker 与 Reader SendPopover 按需通过 `prompts:list({ context: "readerComment" })` 获取当前 enabled Prompt，再按 Reader comment template 与 `promptPosition` 拼接注释
- triggerText 以纯文本保存和展示，用于 ChatGPT composer 与 Reader SendPopover textarea 的 `\` 联想匹配；没有 triggerText 的 Prompt 仍可在 Reader 中使用，也会出现在 Prompt manager 中；是否自动打开 `\` 联想由 settings 的 `chatgptBehavior.promptAutocomplete` 控制，不属于 Prompt Library record 或 `prompts:*` 协议状态
- Prompt 内容里的 `{{cursor}}` 是 content runtime 本地插入标记，写入 ChatGPT composer 或 Reader SendPopover textarea 时会被移除并用于设置光标位置；Reader 导出会清理该标记；background 不解释该标记

### Settings

- `settings:getAll`
- `settings:getCategory`
- `settings:setCategory`
- `settings:reset`
- `settings:export` → `{ file: SettingsFile }`
- `settings:previewImport({ fileText })` → `{ preview: SettingsImportPreview }`
- `settings:applyImport({ fileText, expectedFingerprint, categories })` → `{ applied: boolean }`
- `settings:getRecovery` → `{ file: SettingsFile | null }`

用途：

- settings 读取、分类更新、重置
- 两种 Reader 和设置页通过 `settings:setCategory` 发送 `reader` 变更字段。后台按存储队列中最新值合并 `selectionToolbar` 和 `commentExport` 子字段，再校验、持久化并返回 `{ category, settings }`。页面只在已确认值上叠加尚未完成的本地预览，写入失败撤回对应变更。
- 当前存储 schema / `settingsVersion` 为 `6`；`SettingsCategory` 新增 `shortcuts`。该分类为 `{ enabled, overrides, disabled }`，覆盖表以稳定命令 ID 为键，值为 `{ code, primary, shift, alt, control? }` 或 `null`；`code` 是物理 `KeyboardEvent.code`，不传 DOM 或原始事件。缺省键使用平台默认，`null` 清空绑定，`disabled` 暂停命令并保留组合。分类更新若携带 `overrides`，它是完整替换表，删除键即恢复默认；v1–v5 迁移保留既有复制/方向键偏好。旧面板完整 behavior 快照或配置导入中未变化的兼容镜像不视为新快捷键编辑，避免关闭总开关期间清空保留的组合。
- 快捷键分类写入严格校验命令、组合与作用范围冲突；冲突检查涵盖 Mac 与其他平台映射。设置文件白名单只接受 `shortcuts.enabled`、有界的整个 `shortcuts.overrides` 表和 `shortcuts.disabled`，导入合并后再次校验有效配置；普通分类写入与导入均在持久化前检查 sync quota。页面与独立 Reader 通过规范化 settings / storage change 同步配置，动作执行不引入新的跨 runtime 快捷键协议。
- settings UI 只把成功读取的规范化结果视为 canonical state；断连时保留 last-good、锁定编辑并显示恢复动作，不能用默认值伪装成功，也不能在写入失败时保留 optimistic state
- `chatgptBehavior` 是 ChatGPT page-behavior / input-behavior 类开关的 settings SSOT；普通设置更新通过 `settings:setCategory`，经确认的白名单配置导入通过 `settings:applyImport` 持久化该 category，content runtime 与 Reader runtime 读取规范化后的 settings，并把 `chatgptBehavior.promptAutocomplete` 与 `chatgptBehavior.showPageSelectionToolbar` 分别同步给对应的页面消费者
- 全局设置与快捷面板通过 `settings:setCategory` 发送 `inputEnhancement` 的字段级变更。后台在当前设置上合并字段与 `lists` 子字段，再规范化和保存。这类写入的成功回执附带已保存的设置快照，当前标签页收到后同步输入框。并发更新时重新读取最新快照，其他标签页仍通过存储通知更新。完整配置导入仍走配置导入流程。
- `chatgptBehavior.promptAutocomplete` 默认开启，只控制 ChatGPT composer 与 Reader SendPopover 输入 `\` 时是否自动显示候选；关闭后不读取或写入 Prompt Library，不改变 Prompt 启用状态、triggerText、排序或手动 Prompt manager 入口

配置文件协议（formatVersion 1）：

- UTF-8 `.json`；`format: "ai-markdone-settings"`、独立的 `formatVersion: 1`、有效数值段 `appVersion` / ISO `exportedAt` 元数据和白名单 `settings`。当前文件上限 128 KiB。只支持向前升级：导出端比当前应用更新、未来格式版本、未知根字段/偏好、非法值、非法 Pin ID、危险原型键或其他文件格式均整份拒绝，不部分导入。
- 不接收自由文本模板、Prompt migration 输入、凭据、内容记录或确认标记。缺省字段保持当前值，用户只选择需要应用的 category；不把局部文件当成全配置重置。
- Preview 返回已校验 file、白名单 changes、恒为 0 的兼容字段 ignoredCount 和当前配置的 SHA-256 fingerprint；读取不写盘。apply 进入既有串行队列后重新校验 fingerprint 与 category；不一致返回 `CONFLICT`，要求重新预览。
- 真正有变更时，先检查配置配额并保存净化的恢复点，随后单次写 `app_settings` 并读回校验；恢复点位于独立 local key `aimd:settings:recovery:v1`。恢复操作也必须经过 preview/apply。失败或读回不一致不自动重放、不调用全存储清空，也不进行破坏性回滚。
- UI RPC client 验证导出/恢复文件与 preview 的字段、值、fingerprint 和回执；拒绝缺失或不匹配的成功 payload。导出前展示包含/排除范围，导入前展示差异与类别选择。
- `settings:getAll` 附带 appVersion、settingsVersion、settingsFileFormatVersion、buttonsPreferences capabilities。新设置页面遇到缺失或不同版本 capabilities 时锁定新按钮/快捷键配置与配置文件操作并提示重新加载。后台遇到未来存储 schema 时拒绝读取、分类写入、重置及配置传输，不用默认值覆盖原数据。

### Bookmarks

- `bookmarks:list`
- `bookmarks:positions`
- `bookmarks:save`
- `bookmarks:remove`
- `bookmarks:bulkRemove`
- `bookmarks:bulkMove`
- `bookmarks:export`
- `bookmarks:exportSelected`
  - 资料库对所选书签的导出、移动、删除和重命名（`bookmarks:bulkMove`、`bookmarks:bulkRemove`、`bookmarks:save` 更新和 `bookmarks:page:save` 更新）可在 payload 内附带 `expectedSelectionHash`。该 SHA-256 摘要由共享的选择模块计算，覆盖排序后的书签身份和内容，递归删除时还包含所选文件夹及全部后代路径。后台在同一存储队列内按当前数据重算，范围或内容变化返回 `CONFLICT`。旧请求缺少此字段时沿用原行为。摘要不持久化。
- `bookmarks:import`
- `bookmarks:repair`
- `bookmarks:folders:list`
- `bookmarks:folders:create`
- `bookmarks:folders:delete`
- `bookmarks:folders:rename`
- `bookmarks:folders:move`
- `bookmarks:storageUsage`
- `bookmarks:uiState:get`
- `bookmarks:uiState:set`
- `bookmarks:changelogNotice:get`
- `bookmarks:changelogNotice:ack`
- `cloudBackup:status`
- `cloudBackup:diagnostics`
- `cloudBackup:connect`
- `cloudBackup:disconnect`
- `cloudBackup:backupNow`
- `cloudBackup:listSnapshots`
- `cloudBackup:previewRestore`
- `cloudBackup:applyRestore`
- `cloudBackup:deleteSnapshot`

用途：

- 书签数据读写、批量操作、folder 操作、storage usage 读取、UI state 持久化
- ChatGPT 消息书签仍使用既有记录字段。新保存使用 `bookmark:message:v3:<conversationId>:<assistantMessageId>` 键；旧 URL+position 键留在原位，`bookmarksIndexV1` 与协议版本不变。后台按消息 ID 读取和去重，旧记录的管理操作按原键写入或删除；位置只作为显示提示，不作为当前消息身份。项目路径和普通 `/c/` 路径按 conversation ID 归属同一会话；页面书签继续按 URL 判断。
- `bookmarks:remove` / 批量项可携带 `messageId`。消息 ID 唯一匹配才允许工具栏取消；同一消息有多条旧记录时工具栏返回 `CONFLICT`，管理面板使用记录保存时的 URL+position 选择具体旧键。缺少 ID 或当前分支找不到 ID 时不按旧位置标记或跳转。
- 跨会话消息书签在点击时派生 `?messageId=<id>`，不改存储 URL、键、索引或备份格式。URL builder 只允许官方 HTTPS 会话页及可靠 message ID，清除旧定位参数/hash，保留无关 query；无 ID 的旧书签只打开原会话。同页失败不执行 location assignment。pending restore 的 route/source 等待计入同一 15 秒 deadline，等待用户操作即取消；成功、失败、超时、取消都消费对应 intent，新 intent 不被旧回执清除，后续 source 更新不自动重试。
- 本地完整导出载荷为 4.0：原有书签字段、含空目录的书签文件夹路径、已持久化高亮/注释 bundle 与共享组织目录。云快照 v3 包装同一载荷。导入继续接受旧数组、2.0 和 3.0 书签文件，旧文件只影响书签；选中书签导出仍为 3.0。修复工具保留 `messageId` 并识别旧键与 v3 键。无启动迁移或双写，新增书签不保证旧扩展降级后可见。
- 完整导出先核对实际存储键与书签/文件夹索引；索引缺项、记录不可读或标记数据损坏时返回错误，不生成缺项文件。旧格式导入也按实际存储键避让本地书签，不能因旧索引缺项覆盖记录。
- folder/list 请求只有在成功返回空集合时才能进入真实 empty state；transport/protocol failure 必须进入 error state，保留 last-good tree，并根据 failure 提供 Retry 或 Refresh page
- page/message 保存与删除只有在 payload decoder 验证 `warnings` / `removed` acknowledgement 后才能更新本地 bookmark state；用户意图通过显式 save/remove 表达，不允许在确认弹窗后再次读取并 toggle
- changelog install/update notice 的本地读取与确认
- Google Drive 资料库备份/恢复；Settings/UI 只能发送协议请求，不能直接调用 Google Drive provider、Chrome identity 或 WebExtension identity
- Google Drive Backup UI 使用 operation-specific RPC timeout：`status`/`diagnostics` 8s，`connect` 300s，`disconnect` 60s，`backupNow` 180s，`listSnapshots`/`deleteSnapshot` 60s，`previewRestore` 120s，`applyRestore` 180s。`connect` 必须覆盖用户完成 Google OAuth 测试/授权页的交互时间，不能复用通用 8s timeout。
- Google Drive OAuth 的账号隔离边界：OAuth client ID 是 AI-MarkDone 的公开应用标识，不是开发者账号凭据；runtime 不请求 `identity.email`，不把 OAuth token 写入协议响应或 snapshot。连接成功后可返回/保存 Drive `about.get` 的账号摘要（邮箱、显示名、头像 URL）供用户确认，不能保存 refresh token、cookie 或 Google account id。Chromium build 以 manifest `oauth2` 作为 `getAuthToken` 的 SSOT，浏览器 identity cache 管理长期授权体验；WebAuth fallback 使用 Web application OAuth client 与 `identity.getRedirectURL()`；provider 只把短期 access token 缓存在 extension local storage，过期前用于抗 service worker 重启。用户安装后授权的是当前浏览器/profile 中自己的 Google 账号。

关键语义：

- `cloudBackup:status`
  - 仅查询连接和最近手动备份状态。状态查询不触发登录、上传或恢复。
  - 返回本地保存的连接/最近备份状态，并附带 provider 的只读配置诊断；其中 `connectedAccount` 表示用户曾连接的 Google Drive 账号摘要，`sessionState` 表示当前 provider 策略是否可继续执行用户触发的 Drive 操作
  - `sessionState` 可为 `unknown`、`readyInThisSession`、`needsConfirmation`、`error`。UI 不应把 `connected=true` 解读为长期 token 可用；当 `connectedAccount` 存在但 session 未 ready 时，下一次用户触发的 Drive 操作可以自然进入 Google 确认流程
  - Google Drive provider 会在不触发登录的前提下检查当前认证策略：Chromium build 要求 `identity` permission、manifest `oauth2.client_id/scopes`、Web OAuth client ID、Google API host permission、`getAuthToken` 或 `launchWebAuthFlow/getRedirectURL` 与稳定 extension ID；Firefox 要求 `launchWebAuthFlow`、`getRedirectURL` 与已配置 Web OAuth client ID；Firefox allizom redirect 会转成 MDN 允许的 loopback redirect 后再传给 Google OAuth
  - 缺少当前认证策略配置、Client ID 格式明显错误、或 identity API 不可用时，UI 应显示配置错误，不应直接触发 Google 授权
- `cloudBackup:diagnostics`
  - 返回当前 extension ID、期望的 Chrome Web Store Item ID、ID 是否匹配、`browserFamily`、identity permission、Google API host permission、manifest OAuth client/scope 检查、`getAuthToken` 可用性、`launchWebAuthFlow/getRedirectURL` 可用性、WebAuth redirect URL、OAuth client ID、sanitized OAuth request preview、`usesManifestOAuthClient`、`usesWebOAuthClient`、`authStrategy` 与 `ready`
  - `browserFamily` 使用能力语义：`googleChrome`、`webAuthCompatible`、`firefox` 或 `unsupported`；不按具体浏览器品牌维护授权分支
  - `authStrategy` 可为 `browserManagedGoogleIdentity`、`webExtensionAccessToken` 或 `unsupported`
  - 不返回 OAuth token、cookie、Drive 文件内容或浏览器 profile 数据
  - 该协议保留为开发者/错误排障能力；用户常规设置面板不常驻展示诊断按钮
- `cloudBackup:connect`
  - 只能由用户显式点击连接/重新连接触发 interactive auth；provider 先复用未过期本地 token，再尝试 `getAuthToken({ interactive: false })`，需要确认时调用 `getAuthToken({ interactive: true })`；若 browser-managed identity 不可用或失败，再使用 Web OAuth client 调用 `launchWebAuthFlow({ interactive: true })`
  - 成功后调用 Drive `about.get?fields=user(displayName,emailAddress,photoLink)`，返回并保存账号摘要、`connectedAccount`、`sessionState=readyInThisSession`、`authStrategy` 与 `lastVerifiedAt`
- `cloudBackup:backupNow` / `cloudBackup:listSnapshots` / `cloudBackup:previewRestore` / `cloudBackup:applyRestore` / `cloudBackup:deleteSnapshot`
  - 这些请求来自用户显式点击的备份、恢复或管理操作；provider 先复用未过期本地 token，再按能力调用 `getAuthToken({ interactive: false })` / `getAuthToken({ interactive: true })`，最后 fallback 到 `launchWebAuthFlow({ interactive: true })`；Drive 401 时移除 browser cached token 和本地 token cache 后重试一次
  - 该 fallback 不适用于 `status` / `diagnostics`，避免设置页渲染或只读诊断触发登录
- `cloudBackup:disconnect`
  - 必须清除 background 保存的连接状态和账号摘要，并尽量取得当前 token 调用 Google OAuth revoke endpoint 取消服务器侧授权；若浏览器提供 `clearAllCachedAuthTokens` 或 `removeCachedAuthToken`，可 best-effort 清理 identity 缓存
- `bookmarks:bulkRemove`
  - payload 现在支持：
    - `expectedSelectionHash?` 与上述选择校验约定一致
    - `items`
      - 需要删除的 bookmark 选中项
    - `folderPaths?`
      - 可选；需要一并删除的 folder path 列表
  - 语义是“批量删除选中项”，而不再只是“批量删除书签”
  - background handler 负责：
    - 删除显式选中的书签
    - 递归删除命中的 folder 与其后代
    - 删除这些 folder 下的书签
    - 修正相关 folder index 与 bookmarks UI state

- `cloudBackup:backupNow`
  - 在 `backgroundStorageQueue` 中捕获一致的 4.0 资料库载荷，与本地完整导出共用 `captureLibraryExport`；索引缺项、损坏的 bundle 或组织目录使备份失败，不能上传缺项快照
  - 包装为 schemaVersion 3 snapshot，上传到 Google Drive 原有可见文件夹 `AI-MarkDone/Backups/bookmarks`；校验和恢复仍接受 schemaVersion 1/2 的书签专用快照
  - 使用 Drive resumable upload，上传成功后回读并校验 `snapshotId` 与 `payloadHash`
- `cloudBackup:listSnapshots`
  - 历史轮换文件按修改时间显示。移入回收站前重新核对目标文件及快照身份，并检查 Drive 回执。
  - 读取全部 Drive 分页；重复备份目录名或 snapshot ID 返回冲突，不能任选一个同名目录或文件用于恢复或删除
- `cloudBackup:previewRestore`
  - 下载并校验 snapshot
  - 新快照复用本地 4.0 资料库载荷验证与标记合并计划；旧快照复用 `parseImportData` 解析书签
  - 返回 snapshot 的 `payloadHash` 与各类资料新增量及冲突量；不写本地 storage，不传播删除。旧快照同样按实际本地存储键判断占用
- `cloudBackup:applyRestore`
  - 支持 `safeMerge` 和显式 `replaceLocal`；当前设置界面只提供安全合并入口
  - 必须由 UI 在 `previewRestore` 后经用户明确确认触发，并携带预览返回的 `payloadHash`；下载内容的 ID 或 hash 改变时不写入
  - 新快照与本地 4.0 导入共用 `applyLibraryExport`；显式替换先创建、读回并验证本地 emergency snapshot，预检容量后才写入 extension local storage
  - 在 `backgroundStorageQueue` 中合并各域；书签按消息身份并检查实际存储键冲突，高亮/注释按会话与记录 ID 判重，文件夹按父级与名称映射，本地冲突保持不变。显式替换先核对旧索引与可读记录、持久化应急快照，再写新键、移除过期键。旧快照只恢复书签，不触碰标记与组织目录。
- `cloudBackup:deleteSnapshot`
  - 将用户选中的云端 snapshot 移到 Google Drive 回收站，返回 `{ trashed: true }`；不会永久删除 Drive 文件夹，也不会修改本地书签

---

## 7. Compatibility Rules

- `v` 变化代表协议版本变化，不能悄悄修改 shape
- 增加新的 `type`、错误码、payload 语义时，必须同步：
  - `src/contracts/protocol.ts`
  - 本文档
  - 对应 handler
  - 相关测试

---

## 8. Ownership Boundaries

- content runtime 负责收集用户意图和页面上下文
- background runtime 负责敏感副作用与持久化
- UI 不应绕过协议直接变成敏感副作用的权威执行者

---

## 8. Related Documents

- `docs/architecture/CURRENT_STATE.md`
- `docs/architecture/BLUEPRINT.md`
- `docs/architecture/BROWSER_COMPATIBILITY.md`
- `docs/testing/TESTING_BLUEPRINT.md`

## Highlights and passive message time (2026-09-12)

- `highlights:list` accepts an optional ChatGPT annotation document and returns `{ entries: [{ document, highlight }] }`.
- Concurrent reads for the same watched document share one in-flight response within a content runtime. An exact-key storage notification or a successful mutation invalidates that pending read for subsequent callers. Each view still validates the current document and rejects stale results before rendering.
- `highlights:create` accepts `{ document, highlight }` and returns the canonical entry. A repeat for the same assistant identity and text selectors recolors the existing record; an identical-color retry is idempotent.
- `highlights:update` requires `{ document, highlight, expectedRevision }`. The target/selectors cannot change; stale revisions return `CONFLICT`.
- Selector equality compares field values, never JSON property order: Chrome
  storage may reorder keys during a round trip. Optional `fragments` carries
  1–128 `{ quoteText, selectors }` entries on the existing highlight record.
  Their exact quotes/context use the shared whitespace-independent eligible-text
  axis, excluding opaque blocks and controls. All fragments belong to the parent
  assistant identity, are immutable during recoloring and survive the existing
  Library/Drive snapshot path. Absent fragments retain legacy anchor semantics;
  no bundle, bookmark or annotation migration runs. Invalid fragments reject the
  record/bundle instead of being silently dropped.
- A fragment may additionally carry `formula: { latex, display }`. The LaTeX
  string must be nonempty and at most `MAX_HIGHLIGHT_FORMULA_LENGTH`; display is
  boolean. Its exact selector is authoritative TeX, and surrounding context
  remains on the existing ordinary-text axis (its text-position interval is
  zero-width). Restoring requires unique source/mode/context agreement. Text-only
  fragments retain their existing meaning. Formula fields are immutable on
  recolor and preserved by the same Library backup; no schema migration or new
  protocol family is introduced. Partial glyph selections never expand into a
  complete saved formula.
- `highlights:remove` requires `{ document, highlightId, expectedRevision }` and acknowledges `{ deleted: true, highlightId }`. Missing entries return `NOT_FOUND` rather than successful removal.
- The independent `aimd:highlights:document:v1:` bundle namespace uses the existing storage port and write queue. Invalid bundles return `SNAPSHOT_CORRUPTED` and are never replaced by empty bundles. Quota failures remain errors. Bookmark and annotation record schemas and migration behavior are unchanged; complete Library transfer now includes durable highlight bundles.
- Highlight clients validate returned entries and deletion acknowledgements before view state changes. `storage.onChanged` drives cross-entry refresh; each view rejects obsolete asynchronous reads.
- Message time is not a background RPC. `MessageMetadataSource` reads optional millisecond timestamps through the existing page bridge's `type: metadata` request. The bridge only indexes graphs already captured from website-owned responses. It converts website seconds to milliseconds and ignores non-displayable/non-assistant entries. No active request, polling, React inspection or snapshot mutation is introduced. The UI prefers update time, then creation time, and omits missing values.

### Mark library organization (2026-09-14)

- `markLibrary:get` returns `{ catalog }`; an absent namespace returns an empty schema-v1 catalog with revision 0 without writing storage.
- Folder and conversation dialogs retain the catalog revision from opening through submission. A refresh during editing cannot silently advance the expected revision.
- `markLibrary:mutate` accepts `{ expectedRevision, operation }` and returns the acknowledged catalog. Operations are `folder-put` (explicit `create` for new stable IDs), `folder-remove`, `move` (whole conversation documents and target folder ID), and `rename` (document and nullable custom title).
- `aimd:mark_library:catalog:v1` contains `schemaVersion`, `revision`, `folders` and `conversations`. Folder records hold stable `id`, `parentId`, `name` and timestamps. Conversation records hold the existing ChatGPT document identity/source metadata, `folderId`, `customTitle` and `updatedAt`.
- The background writer uses the shared queue and reads the latest revision before validation. Reject stale revisions, duplicate siblings, missing parents, cycles, depth beyond four and deletion of occupied folders. Folder updates cannot recreate a concurrently deleted ID. A malformed catalog is preserved and reported as corrupted.
- Moving a conversation changes both annotation and highlight organization; it never rewrites either source bundle or bookmark data. Source record deletion/recolor retains its existing per-record CRUD protocol. There is no cross-store transaction claim.
- The UI reconciles unknown delivery through a fresh read before retrying. A matching acknowledged target is treated as complete; otherwise inputs and targets remain for correction. The UI never writes extension storage directly.

Portable appearance colors are bounded six-digit hex values. Retired `showComposerInputEnhancementControl` / `showComposerAnnotationControl` fields are recognized for file compatibility, omitted from new exports and ignored on import; other unknown fields still reject the whole file.


### Annotation panel view state

`annotationPanel:get` and `annotationPanel:set` serve the ChatGPT annotation
floating panel. The set payload has nullable `preferences` (version 1, normalized
x/y/width/height and locked, optional mode floating/docked and dockWidth in (0, .5]) and `session` (open, documentKey, filters). Only
ChatGPT tab senders are accepted. Background serializes writes, storing preferences
in `aimd:annotation-panel:preferences:v1` in local extension storage and session
state under `aimd:annotation-panel:tab:<tabId>` in session storage. Tab removal
removes the session key. Geometry never travels through ChatGPT page localStorage
or sync storage and contains no quote or annotation text. Runtime panel closure
wins over a late preference load; failed preference writes retain the readable UI.

The panel projects only the current `HighlightSession`; written notes remain in
`PageAnnotationStore` and their original manager. Legacy session filters containing
`notes` are stripped on read while preserving visibility and geometry.
Record CRUD retains existing protocols and revision checks. Document identity is
checked before actions and after navigation; stale loads cannot render records
from the previous conversation. Partial load failure retains available content.


### Settings compatibility for additive reading controls

The app settings schema remains **6** and the portable settings file format remains
**1**. Directory scales, outline visibility, px preview size and conversation-search
shortcut overrides are additive preferences with defaults and explicit portable
validation. No field type, interpretation or file envelope was changed, so a schema
bump is unnecessary. Export/parse/merge roundtrips cover these fields, invalid ranges
and older v6 objects missing them. Application-version guards still reject a file
from a newer released app. Future incompatible structures or semantics require a
schema migration rather than just a version-number edit.

Floating-window geometry/lock are device-local view preferences, and visibility/
color filters are tab-session state. They are intentionally outside portable app
settings. Neither their exclusion nor hiding written notes deletes any Library data.
