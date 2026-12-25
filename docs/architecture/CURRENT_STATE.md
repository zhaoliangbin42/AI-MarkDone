# Architecture Current State (As-Is)

### Library selection and editing (2026-12-12)

The Library owns transient selection, committed search text and the active
annotation editor. Search excerpts are DOM text projections of visible rows.
Bookmark selection identity is stricter than import deduplication. Content and
background share the selection digest in `core/bookmarks/selection.ts`.
The background validates it against current records in the storage queue.
Annotations and highlights retain per-record revisions. Folder dialogs capture
the catalog revision when opened. No draft, index or selection schema is added.

### ChatGPT runtime and surface ownership (2026-12-12)

Reader applies text size, reading width, full screen and panel geometry to the
mounted shell. During a layout change it temporarily anchors the first visible
Markdown block, preserving the fraction read inside a tall block or the gap
above the next block. A bottom-aligned view stays at the bottom. No DOM
references enter the per-item progress history. The outline uses document
order and live heading positions to locate the active section.

Conversation search retains source indices and UTF-16 offsets for later result
pages within the current search task and the existing 10,000-match cap.
While a hit is being located, revisions to unrelated turns defer the results
refresh. Navigation still validates document, projection, identities and the
selected role's text before resolving an occurrence in the mounted DOM.

`src/runtimes/runtimeAppearance.ts` resolves the effective theme and normalized
appearance for the ChatGPT and separate Reader runtimes. A fixed preference
wins over host theme detection. The page marker is repaired even on an
unchanged snapshot. Each owned ShadowRoot receives the effective theme marker
and scoped token sheet together. Async openings and Reader preference writes
must keep the latest accepted appearance.

An appearance broadcast updates Reader tokens in place. A size change also
repositions controls and annotations. When a local answer first acquires pool
metadata, the open Send editor can stay mounted only for the same confirmed
conversation, assistant identity, item ID, question, reply and source, with
no rich blocks. The workflow, actions, pager, scroll keys and annotations
still update. Other replacements keep the normal content lifecycle.

Settings and Library remain available during platform suspension. Only the
enabled runtime applies behavior and directory preferences to ChatGPT. Resume
uses the incoming snapshot, resets the applied-settings fingerprints and binds
annotation composition again. Editing and Prompt completion consume the same
input reference from `ChatGPTComposerBindingSource`. Replacement resets
composition state on both consumers. A non-default thread width waits for an
eligible element by inspecting changed ancestors and inserted subtrees, then
disconnects. None of these paths owns message discovery.

`AppearanceScope` reuses the most recent generated ShadowRoot token text.
`shadow.ts` replaces an adopted sheet in the original cascade slot. Missing
styles are reattached when requested again. Toolbar and overlay root owners
release registered styles on terminal teardown. Nested dialogs use their
panel's material sheet. See [surface contracts](../design.md) for composition
order, keyboard ownership and the standalone fallback. Reader session messages
and the single conversation pool are unchanged.

Reader preferences share one writer across the page and separate Reader.
Only changed fields are queued. Acknowledged settings are the base for local
previews and failed updates roll back to that base. Settings navigation uses
declared groups and one editor per preference. Page shortcuts yield to handled
events, native dialogs, editable fields outside the command scope and IME.
The Reader send box keeps its scoped shortcuts.

> **Content runtime performance and toolbar attachment (2026-11-12)**
>
> ChatGPT discovery retains the same PageIndex → HostMonitor → Repository →
> Surface authority and admission checks. One synchronous discovery batch now
> reuses parent/child adjacency indices and `SiteAdapter.captureStreamingState()`;
> the returned predicate must not be retained across events or awaits. Standalone
> streaming checks still read the current active page. HostMonitor resolves dirty
> rounds through one batch-local slot index and preserves post-compile owner/epoch
> checks. Repository reuses exact digests only for its own normalized immutable
> turns; content-token hashing, atomic validation and retention are unchanged.
>
> Native search-unit replies can use a unique official action row directly under
> their owning turn. That scope must contain only the same physical, exact-ID
> reply; mixed owners and multiple native rows fail closed. Toolbar reconciliation
> repairs a connected host outside its current anchor and rebinds actions when a
> message element is replaced. Optional word-count failure cannot interrupt later
> toolbar mounting. Locale refresh updates existing controls; exact-text numeric
> word counts have a bounded disposable cache separate from retained content.
>
> Page/Reader outlines retain their existing geometry and navigation semantics,
> batch layout reads before writes where applicable, and update only changed
> active controls. Directory display projection is cached by document/projection/
> content token while bookmark and materialization facts continue to refresh.
> AnnotationPanel loads sanitized Markdown rendering through the existing
> extension-origin feature facade when rich content is actually shown. Successful
> first opening waits for formatted cards; failure keeps the full quote fallback.
> Card reuse preserves focus and scroll, and late work is fenced by the latest
> open/document intent. Search uses cancellable time slices and commits the same
> complete ordered results; its 6ms slice budget is not a hard limit on one atomic
> semantic parse. No storage, settings schema or runtime protocol changes.

> **Closed formula copy (2026-10-14 follow-up)**
>
> Strict atomic selection treats rendered math as opaque. Once a non-collapsed
> Range fully covers the formula contents/node, endpoint proof avoids scanning
> generated descendants or collecting visual text. Formula TeX still comes from
> the existing parser Adapter and copy serializer; the 64ms / 5000-node bounds,
> partial-selection semantics and final window copy ownership are unchanged.
> See [performance regression gates](../testing/PERFORMANCE_GATES.md).

> **Shared message navigation (2026-10-14)**
>
> Directory, Stepper, bookmarks, in-page Reader and detached Reader all enter
> `ConversationNavigationPortV1` → `ConversationNavigationCoordinator` → the
> existing ChatGPT materialization/alignment executor. A unique assistant ID
> takes precedence over a changed ordinal or provisional turn/user label for
> every consumer; known contradictory identities still fail closed.
> Source wait, materialization and final alignment share one cancellable deadline
> of at most 15 seconds. User input, replacement requests and source/projection
> changes withdraw old work. Success requires current identity, a connected exact
> anchor and a verified landing; cancellation is never success.
>
> Cross-conversation bookmarks and Library marks derive `?messageId=<id>` through
> the pure `chatgptMessageUrl` contract, leaving stored records and backup formats
> unchanged. Pending bookmark restoration waits for both route and content pool,
> binds the target document, consumes every terminal intent and never restarts on
> a later source revision. Detached locate is bound by background to the saved
> session's source document, including its trusted page-scoped snapshot identity.
> Reader item `meta.documentKey` follows item replacement and page→canonical
> promotion; navigation cannot retain an obsolete action closure's identity.
> The in-page Reader closes only after successful locate.
>
> Navigation failure preserves the current page and can present an explicit
> new-tab message link through shared feedback; stale/cancelled work is quiet and
> identity conflicts never offer a guessed target. There is no automatic refresh,
> private React/virtualizer access, or new discovery source. The existing explicit
> Refresh message navigation control remains user-initiated and separate.
> See [the implementation record](../plans/2026-10-14-message-navigation.md).

> **Compact controls and feedback cleanup (2026-10-14)**
>
> Page controls and their Settings previews share one size/style owner; the native
> Keyboard guidance does not alter Input Enhancement preferences or key handling.
> Feedback subjects reuse `browserInfo.target`; unused About/Feedback visibility
> parameters are removed after verifying all existing callers use the visible default.
> No discovery, navigation, export, storage or messaging contract changes.
> See [feature behavior](../FEATURES.md), [design](../design.md), and
> [browser cleanup boundaries](BROWSER_COMPATIBILITY.md).

> **Verified mark identity through loading and history growth (2026-10-12)**
>
> Toolbar bookmark confirmation re-reads the unique assistant ID and requires
> the captured prompt/body and document/route to remain current. If obtained
> history prepends, the selected turn's canonical ordinal is refreshed before
> status interpretation and writing. Ordinal changes alone are not content loss;
> missing/ambiguous identities, changed text and route changes still fail closed.
>
> Annotation/highlight anchoring checks captured prefix/suffix even when a DOM
> path or text offset still spells the same quote. A stale positional shortcut
> cannot select a different repeated paragraph. Library highlights reuse the
> existing `highlight:<id>` anchor namespace and annotation navigation transport.
> Background reads the stored mark's assistant ID and asks the host to load it
> through `?messageId=<id>`. Content reuses the existing navigation coordinator's
> bounded source/materialization wait before Reader focus; no discovery observer,
> polling or conversation request is added. Page annotation/highlight reveal
> centers the proven range geometry in the current scroll root and preserves
> negative `column-reverse` coordinates. Failed location is reported, not treated
> as a successful approximate match. Installed acceptance is tracked separately
> in the 6.2.0 review record.

> **Retained ChatGPT page recovery (2026-10-12)**
>
> ChatGPT can retain multiple connected `main` trees while switching pages.
> `resolveChatGPTActiveSurface` is the single stateless resolver for discovery,
> adapter containers, current-message/streaming scope and conversation scrolling.
> When app-shell activity markers exist, only a unique
> `data-app-shell-active-page="true"` owner with one owned `main` is accepted.
> Missing, multiple or nested marked owners fail closed rather than reading a cached page.
> Without markers, the existing scoped legacy container/single-main fallback
> remains supported. Activity markers establish current DOM ownership, never
> semantic conversation or message identity.
>
> The existing document-level PageIndex observer observes this activity attribute
> as a structure fact. It invalidates mounted refs and publishes the current
> surface, including transitions through an empty or unavailable page. Runtime
> route fences, the tab-local Repository, delayed action-row admission and the
> shared Surface remain the sole lifecycle chain. Returning to a cached page
> works through attribute changes alone; no consumer observer, polling, fixed
> readiness deadline or active network request is introduced. See
> [the investigation record](../plans/2026-10-12-chatgpt-retained-page-recovery.md).

> **Unified surface materials (2026-10-08)**
>
> Prompt, formula preview/hover, export, Send, Reader subwindows, backup/import
> review and shared feedback chrome compose `getSurfaceMaterialCss()` after their
> feature layout. It consumes existing public tokens and owns no runtime state.
> Panel/modal geometry, focus, dismissal and resource lifetime keep their existing
> owners. ReaderSettingsDialogShell shares one template layout across Reader and
> Settings. The unsupported popup's CSS is generated from the same page tokens
> and material module during target preparation; its external script respects
> explicit saved theme and validates custom hexadecimal accents. Superseded
> shadow aliases and duplicate template/material recipes were removed.
> See ADR-0033 and the visual-upgrade plan for exact verification boundaries.

> **Rich content and pool lifecycle implementation (2026-10-08)**
>
> Current-message and pool capture share `compileRenderedBody`; thin compiler
> wrappers keep clone ownership and pair budgets. `assistantRichBlocks` is an
> immutable sidecar propagated to Reader items and export turns. Canonical
> `aimd-rich:` image nodes bind through existing SemanticContent source spans;
> plain Markdown/copy/Directory project readable fallback, never asset URLs.
> DIL diagrams, chart data and supported HTML cards are claimed as whole blocks
> before ordinary noise removal, so axes and card metrics do not become prose
> or article headings. Non-text GET/genui content has an opaque placeholder.
> Numeric DIL metric rows with at least two direct column boxes are one visual
> only when every box contains a tabular-number title and caption; ordinary
> prose rows stay semantic, and existing capture budgets still apply.
>
> Native action-row lifecycle and bounded visual attribute changes use the same
> PageIndex observer. Route epochs reset owner/generation evidence. A ready
> same-user/same-slot replacement is staged atomically with explicit proof;
> superseded GET identities cannot revive the old reply. Ordinary virtualized
> removal keeps immutable content. Asset readiness never gates admission/UI.
> Message-owned selection/DIL carrier IDs must agree with the outer identity;
> temporarily mixed IDs are rejected before current-message copy or admission.
>
> Output preparation freezes selection, applies bounded static-asset capture,
> and shares fallback across MD, offline ZIP, PDF/PNG and Copy PNG. The offline
> bundle contains relative image paths and actual bytes plus a manifest. PDF
> placeholder mode does not capture images; print-context cleanup owns its
> resource lease. Current production message PNG still renders in content
> runtime, not the legacy extension iframe message job.
>
> Page Reader hydrates only rich slots with render/identity fences. Both Reader
> views prefer a sanitized SVG image and can retry the prepared PNG after a
> decode failure. Detached Reader uses sender-bound versioned metadata requests and a lightweight
> extension-origin binary relay; runtime/session storage never carries bitmap
> base64, byte arrays or page-owned Blob URLs. Sources/assets stay transient.
> Its source-side asset manager is loaded only on an explicit asset RPC through
> the existing extension-origin content-feature facade; unused teardown does not
> load it or introduce dynamic chunk imports into the classic startup entry.
> Every `pagehide`, including after BFCache restoration, fences source asset
> work. The shared asset module registers one lightweight cleanup callback when
> loaded; Reader, export and Copy PNG cleanup do not depend on creating a detached
> session manager. Unused teardown does not load capture capabilities.
> Actual Chrome/Firefox extension-origin relay decoding remains a separately
> required installation acceptance gate. See ADR-0032 and its execution log;
> local component validation is not an installed-extension update claim.

本文描述 AI-MarkDone 当前仓库已经落地的结构事实，用于帮助开发者和 Codex 理解“现在是什么”。它不描述目标蓝图，也不描述未来计划。

> **Directory installation default (2026-10-08)**
>
> Only `runtime.onInstalled` with reason `install` may initialize an absent
> `app_settings` record with the Directory enabled. The existing background
> storage queue makes this initialization idempotent and preserves any existing
> record, including older/partial settings. Read-only settings requests await
> pending installation work; queued user writes do not await a later queued
> install operation. Update events and ordinary startup never opt users in.
> The shared fallback/migration/reset defaults remain disabled to preserve old
> installations that never saved settings. No schema or preference field changes.

> **Annotation drafts and content fidelity (2026-10-07)**
>
> Page and Reader share the nonmodal `ReaderCommentPopover`. Following the
> 2026-10-13 interaction correction, input remains only in the mounted textarea;
> no automatic draft read, write, recovery or exit flush occurs. Explicit Save
> (including the existing keyboard shortcut) invokes the owner mutation. Close,
> Escape, teardown and source changes discard unsaved edits. Outside clicks,
> minimize and expand retain the input; failed saves keep it available for retry.
> Saved ChatGPT annotations with verified identity always persist; the old opt-out is retired.
> Legacy draft storage/protocol helpers remain dormant for compatibility; editor
> callers no longer supply draft identities. Existing stored user data is not deleted.
>
> Markdown code source spans protect fenced, indented and inline code from
> cleanup. The parser selects safe fences and preserves internal whitespace;
> the weighted counter uses the same code boundaries while retaining its existing
> CJK/ASCII weighting. Reader/copy/export fall back from empty preserved source to
> the readable body, and source-only changes invalidate Reader projection.
> Current-message DOM and historical snapshot ownership are unchanged.
> The feedback-specific live retest additionally captured native semantic code
> markers without `pre`/`code` tags. The ChatGPT clone normalizer maps only the
> observed `code-block`/`inline-code` markers and excludes host controls; parser
> language extraction prefers explicit CodeMirror metadata. This adaptation is
> shared by current-message compilation and DOM pool capture.
>
> PDF retains the isolated frame and adds bounded image preparation, descriptive
> unavailable-image text, non-scrolling print code/tables, pagination hints and
> width fitting for display formulas. The frame prepares an A4-like printable
> width before the native print layout exists and remeasures on `beforeprint`;
> final paper selection remains the native print dialog's responsibility.

> **Message export boundary (2026-10-03)**
>
> Save Messages projects one captured Reader source into `ChatTurn[]` and applies
> the same content-cleanup preferences for Markdown, PDF and PNG. All three
> formats use `buildMessageExportDocument` to validate selection positions,
> deduplicate them and preserve source order; format-specific formula rewriting
> stays at the Markdown output boundary. PDF renders those sections into a
> temporary same-origin iframe and prints that frame. It never prints the host
> window: ChatGPT's `beforeprint` handler creates its own print root and hides
> sibling body content, which would otherwise hide the extension's document.
> KaTeX assets and font readiness belong to the frame, and frame `afterprint`
> owns cleanup. The timeout fallback retains the frame while print media is active.

> **产品范围更新（2026-09-11）**：后续产品工作仅面向 ChatGPT，权威决策见 [FEATURES.md](../FEATURES.md#产品范围决策2026-09-11已确认)。本文保留其他平台运行时的事实记录，以准确描述仍然存在的遗留代码；它们不再构成新功能适配要求。三色高亮、统一资料库及八类设置中心已在 ChatGPT 落地；它们沿用已记录的独立存储与组织合同，打开管理面板不会自动迁移历史资料。

> **ChatGPT discovery current boundary (2026-08-26)**
>
> Production has one source-seeded, DOM-corrected lifecycle. The 5.3-compatible
> document-start bridge observes ChatGPT's own same-origin conversation GET and
> exposes validated `mapping/current_node` data through
> `ChatGPTConversationDiscoveryAdapter`; it never issues a conversation
> request. That source seed enters the same `ConversationContentRepository` as
> the DOM Host Monitor and publishes usable `historyStatus=get` content.
> Stable exact message ID is the body key; containing host slots and their
> verified message-owned aliases supply DOM order evidence because ChatGPT's
> display keys can be renumbered. The Repository and
> the single `ChatGPTPageIndex` are joined by
> `ChatGPTConversationSurface` for Directory, Reader and multi-message Export.
> The directory uses an empty `?message=` for manual refresh or once on eligible
> conversation entry. Current host versions need not expose its former navigation skeleton. It never starts a
> whole-history DOM sweep. Toolbar and
> current-message actions use mounted PageIndex facts and current DOM directly,
> without waiting for source or full-history admission. Formula actions remain
> DOM-local. See [ADR-0024](../adr/ADR-0024-chatgpt-dom-authoritative-content-pool.md),
> [ADR-0030](../adr/ADR-0030-chatgpt-get-seed-dom-completion.md) and
> [ADR-0025](../adr/ADR-0025-chatgpt-stable-message-identity-and-local-actions.md).
>
> Every Runtime begins with a page-scoped identity. Therefore a stable first
> message is published even when no canonical URL ever appears. A later
> canonical identity promotes the same projection without changing turns,
> bodies, projection ID or content token. Only canonical A→B creates a new
> projection. Canonical A→B switches the active tab-local pool; returning to A
> restores its previously loaded turns. A full page reload destroys all pools.
> The bridge only observes the website-owned GET response and keeps bounded
> in-memory source evidence. The extension issues no conversation GET or POST,
> reads no Cookie/Storage/Token/Authorization data, and never observes POST or
> SSE generation traffic. Chrome and Firefox share this bridge boundary.
>
> `pending-surface` is mounted host geometry, not accumulated content. A
> non-streaming message with an official action row can mount its toolbar and
> serve current-message Copy/Reader/Export or selection/annotation from live DOM
> before Repository publication. It does not enter Directory or multi-message
> output until its stable ID is admitted into the shared pool. Exact anchors or
> coarse batch viewport placement supply order without claiming complete history. The shared
> snapshot reports `historyStatus=partial` for DOM-only content and
> `historyStatus=get` for an accepted 5.3 source seed. Both are usable by
> Directory, Reader and Export. The current runtime does not prove `complete`
> by forcing a page-entry sweep; DOM corrections remain authoritative for
> existing identities.
>
> **Message navigation update (2026-08-26)**
>
> Normal ChatGPT entry remains partial and does not reload automatically. The
> lower-right manual refresh trigger retains its empty `message` query.
> Cross-conversation bookmarks now derive a real `messageId` link; same-page
> fallback never refreshes. The runtime does not iterate every slot or scroll
> the page during ordinary entry. GET
> remains the usable source seed; mounted DOM observations correct bodies and
> order opportunistically. Directory clicks, same-page bookmarks, stepper
> navigation and post-route bookmark restoration all enter the same
> `ConversationNavigationCoordinator` and target materialization executor.
> Position-only bookmark fallback remains fail-closed, including a complete
> snapshot. Current-message copy, word count, Copy PNG
> and formula actions remain DOM-local.

> **Page lifecycle wake boundary (2026-08-21)**
>
> `ChatGPTConversationContentRuntime` also listens for document `resume`.
> `resume`, `pageshow`, and transition to visible share one private 50 ms wake
> reconciliation, so a frozen-page/BFCache lifecycle burst performs one Host
> Monitor DOM rescan and one Surface refresh.
> The timer is cleared on dispose; there is no heartbeat, polling, active
> conversation request, or new public protocol. A discarded page follows the
> normal document reload and initial DOM scan path.

> **Discovery diagnostics boundary (2026-08-13)**
>
> `DiscoveryDiagnostics` aggregates read-only facts from the Repository
> (basis and turn count) and the Host Monitor (stable captures, pending IDs and
> compiler rejection counts). It publishes
> one `DiscoveryDiagnosticsSnapshotV1` and never carries message bodies,
> prompts, tokens, or personal content. The Settings panel shows a compact
> status line with a copy-diagnostics action, and
> `window.__AIMD_DISCOVERY_DIAGNOSTICS__` exposes the same snapshot for
> troubleshooting. There is no Graph retry button or bridge diagnostics state.

> **Bookmark boundary (unchanged storage and protocol)**
>
> Bookmark types, storage fields, keys, save/remove protocol, migrations, old
> records and import/export are unchanged. Message-bookmark highlighting still
> uses the read-only canonical resolver. Without a canonical conversation ID
> and URL, bookmark controls are unavailable and no save/remove request or
> incomplete bookmark object is created. Identity promotion re-enables the
> existing chain during the next Surface reconciliation.

> **ChatGPT route identity audit (2026-08-10)**
>
> On the exact content hosts `chatgpt.com` and `chat.openai.com`, the route
> parser finds a semantic `c` or `conversation` path segment at any depth and
> reads the following safe URL token without assuming UUID or hexadecimal
> syntax. Therefore `/c/<id>`, `/conversation/<id>`,
> `/g/<scope>/c/<id>` and equivalent future prefixes use the same rule.
> `/g/<id>`, `/share/<id>`, query-only identities and unsafe tokens are not
> canonical Conversation Document identities. A URL-stable anonymous page uses
> its Runtime-owned page identity instead.
> Route parsing only binds identity and epochs; it never proves content,
> emptiness, login state, or endpoint shape. The executable rule is
> [`chatgptRoute.ts`](../../src/drivers/content/chatgpt/chatgptRoute.ts).

---

## 1. 当前代码分层

仓库当前主要按以下目录分层：

- `src/runtimes/*`
  - 运行时入口
- `src/drivers/*`
  - 浏览器 API、站点适配、注入、主题、导出、存储等基础设施
- `src/services/*`
  - 用例编排与跨站共享逻辑
- `src/ui/*`
  - 页面内 UI、控制器与 Shadow DOM UI foundation
- `src/contracts/*`
  - runtime 协议、平台契约、存储契约
- `src/core/*`
  - 更偏纯逻辑的数据与算法能力
- `src/style/*`
  - token、页面级 token 注入、Shadow DOM 样式入口

当前主线已经不再沿用旧的 `src/content/*` / `src/background/*` 目录组织，权威实现路径应以 `src/runtimes/*`、`src/drivers/*`、`src/services/*`、`src/ui/*` 为准。

---

## 2. 当前运行时入口

### Content runtime

- 入口：`src/runtimes/content/entry.ts`
- 当前职责：
  - 先按 URL 分流：ChatGPT 进入完整 content runtime；Gemini、Claude、DeepSeek 进入 formula runtime；未知 host 不启动页面能力
  - 在完整 ChatGPT runtime 里装配唯一的 ChatGPT adapter、PageIndex、Host Monitor、Repository 和 Conversation Surface。运行时设置停用暂停活跃采集和恢复监听，重新启用接回同一会话池。页面真正卸载时释放 runtime。
  - 初始化 theme、math click、send controller，以及 Reader / Bookmarks / export / Copy PNG 的轻量 lazy ports
  - 初始化 bookmarks controller 与 message toolbar orchestrator；重型 panel / dialog / renderer 实现不进入页面启动图
  - ChatGPT 完整 runtime 与 Gemini/Claude/DeepSeek formula runtime 都监听 background 发来的 `ui:toggle_toolbar`；ChatGPT 切换完整 BookmarksPanel，formula runtime 允许复用全局书签管理面板作为扩展图标入口
  - 启动后向 background 发送一次 `content:ready`，让长时间休眠/恢复后的 service worker 能重新识别当前 supported tab
  - 处理 best-effort 的书签跳转恢复

当前 content feature 加载边界：

- `content.js` 是 manifest 声明的 classic 启动脚本，通过固定扩展地址加载 `content-runtime.js`。Reader、Bookmarks、Save Messages、Bookmark Save、Copy PNG 和公式资产动作的实现保持在启动静态闭包之外。构建会检查启动闭包的模块归属。
- `src/runtimes/content/lazyContentFeatures.ts` 通常在真实用户动作首次调用对应 port 时，通过 `browser.runtime.getURL(extensionAssets.contentFeaturesEntry)` 动态导入扩展自身的 `content-features.js`；ChatGPT 在已有 verified snapshot、页面可见且空闲时允许对 Reader/export 做一次受控预热。两条路径共享 module promise；加载失败会清空 promise，允许下一次用户动作重试。
- `content-features.js` 保留按用户动作分别加载功能的 ES module interface。`content-runtime.js`、这个入口和 detached `reader.js` 共用一个 Rollup graph，因此共享依赖在同一个扩展包中只编译一次。
- `content-features.js` 与 `content-feature-chunks/*.js` 只作为受控 web-accessible extension resources 暴露给受支持 host。chunk preload 必须用 `import.meta.url` 解析到扩展 origin，禁止退化为 ChatGPT host-origin 请求。
- `ContentFeatureModuleLoader` 仍等待已保存语言应用完成后再创建界面。页面启动和延迟模块可共用同一页面的 i18n 实例，detached Reader 在自己的扩展文档内独立初始化。
- Pending Reader, Bookmarks, and Save Messages presentation tracks the latest open/close intent independently of the shared module import. A close or a superseding open invalidates the old presentation. Runtime disable closes Reader and Save Messages. The extension-action Bookmarks entry remains available while the page runtime is disabled. Pure SVG conversion can use the imported feature module before UI locale synchronization and checks cancellation on both sides of loading.
- 快捷键规则与默认值统一在纯 `src/core/shortcuts/*`；settings schema 6 的 `shortcuts` 保存总开关、用户覆盖与停用列表。缺省覆盖恢复平台默认，`null` 表示空绑定，单项停用保留原组合；旧复制和方向键偏好迁移保留。`ChatGPTShortcutController` 只负责页面分发，复制、注释/高亮与导航仍由既有 owner 执行；Reader 在自己的 document/selection 上执行同一命令，lazy port 缓存并重放最新配置。
- 页面快捷键在编辑控件、输入法组合、录制器或已有弹层拥有键盘时让行。`attachDialogKeyboardScope` 在 light-DOM host 标记 `data-aimd-keyboard-scope`，卸载时按 token 移除，使 classic 页面 controller 也能识别 lazy Reader / modal 的键盘所有权，不依赖跨 module graph 共享内存栈。
- 原生主修饰键 `C` 仍通过 `keydown → copy` 意图交给 Atomic Selection 的最终 clipboard writer；其他已绑定复制组合走显式用户手势下的 canonical Markdown 写入。调度器只有在功能 owner 确认可执行后才认领按键，不模拟按钮点击，也不新增选区监听、内容池或浏览器 `commands`。
- `export-renderer.html` 是 authoritative TeX 公式资产的 extension-origin 渲染宿主，只在真实公式资产动作后按需创建。消息 PNG 在首次相关动作时加载 content feature chunk，并走 content-side 闭合 profile；Reader/export 的普通 feature chunk 可在 verified snapshot 后的受控 idle 预热中加载，但不创建 UI、不挂载 DOM、不预加载 export-renderer 或 MathJax capability。
  - 右下角真实 Bookmarks 按钮是当前自动化 trigger-path gate：无 verified snapshot 的合成基准必须证明启动、idle、streaming 与 toolbar recovery 阶段没有 feature module 请求；真实 ChatGPT 页面允许 verified snapshot 后的一次 Reader/export idle 预热。点击后 facade 导出可调用、面板可挂载，且没有 host-origin chunk 请求。

### Background runtime

- 入口：`src/runtimes/background/entry.ts`
- 当前职责：
  - 响应 content 发起的 protocol request
  - 协议校验通过后直接分发到对应请求类别的 handler
  - 通过 `src/drivers/background/browserOperations.ts` 统一使用 Chrome callback 和 Firefox Promise 调用，校验 background 发给 tab 的回执
  - 处理 action icon/popup 状态：supported hosts 保持 active/no-popup 并通过 `ping -> ui:toggle_toolbar` 路由到 content runtime；其它页面显示 unsupported popup
  - 通过 `readerSession:*` protocol 为 detached Reader extension page 维护 `sessionId + sourceTabId + readerTabId` 绑定，并把 refresh/draft/beforeSend/send/locate 请求路由回源 ChatGPT content runtime
  - 对已关闭、discard/freeze 恢复中、content script 暂不可达的 tab 做 best-effort 静默降级
  - 在启动时执行 best-effort journal recovery

---

## 3. 当前协议与契约

- runtime 协议：`src/contracts/protocol.ts`
- 平台契约：`src/contracts/platform.ts`
- 存储契约：`src/contracts/storage.ts`
- 当前（2026-09-25）完整本地导出是 4.0 资料库文件：保留原书签字段，并加入含空目录的书签文件夹路径、已持久化高亮/注释 bundle、共享组织目录。`bookmarks:export/import` 的完整资料库入口与新云快照 v3 共用 `captureLibraryExport`、4.0 校验和 `applyLibraryExport` 安全合并；旧数组、2.0/3.0 本地书签文件及旧云快照仍可读取，旧格式只影响书签。新云快照在 background storage queue 中捕获一致数据，云端保留原有 Drive 路径与授权链路；显式替换先保存完整本地应急快照。运行时临时注释、设置及 Prompt Library 不在备份范围内。决策边界见 `docs/adr/ADR-0031-complete-library-cloud-backup.md`。
- 「设置 → 数据与备份」提供本地导出和 Google Drive。每次手动备份新建独立文件。后台通过 `cloudBackup:*` 协议和共享 Drive 操作队列串行处理手动请求，保留旧快照的读取、预览与确认合并。详见 [ADR-0034](../adr/ADR-0034-manual-library-backup.md)。
- 连接前先显示确认。Chrome 使用 manifest `oauth2` 和浏览器身份缓存，WebAuth 回退与 Firefox 共用扩展重定向。仅用户主动操作可弹出登录流程。连接摘要和本地短期令牌不进入偏好同步或资料库文件。详见 [运行时协议](RUNTIME_PROTOCOL.md)。

当前 content ↔ background 协议已经具备：

- 固定版本字段 `v`
- request id `id`
- type-based request/response
- 统一错误码
- Supported content runtime 通过 `content:ready` 进行轻量恢复握手；extension action click 使用 `ping -> ui:toggle_toolbar`，不保活 MV3 service worker，也不新增动态注入权限。ChatGPT full runtime 打开完整 BookmarksPanel；Gemini、Claude、DeepSeek formula runtime 允许打开全局书签管理面板，但这只是扩展 UI 入口复用，不代表恢复这些平台的 Reader、消息 toolbar、发送、整条消息复制/导出或完整 adapter 适配。
- detached Reader session 只使用 `chrome.storage.session` / `browser.storage.session` 保存 snapshot 与 tab 绑定，不 fallback 到 persistent local storage，避免依赖 MV3 service worker 全局变量且避免把对话快照持久化；它不做强保活或实时 tail sync。当前合规/安全边界以浏览器提供的 `sender.tab.id` 和 `sessionId + sourceTabId + readerTabId` 绑定为权威：URL hash 只用于让 Reader 页声明要读取哪个 session，不能单独授予读取、刷新、发送或定位权限。

当前协议语义说明已经以 `docs/architecture/RUNTIME_PROTOCOL.md` 为权威；阅读时应以它和 `src/contracts/protocol.ts` 共同作为当前真相。

---

## 4. 当前已稳定的能力边界

### Platform adapter

- 2026-10-20 内容准入收口：`fallback-turn-*` / `client-created-root` 只作宿主观察坐标，不得写入语义 message identity 或 slot owner proof。现代 `data-turn-key` 外层元素保留时，子 assistant unit 重挂仍可证明同一 owner；整个 owner 被替换则不能仅凭相同 key 推断身份连续。
- 流式占位已有身份证明但尚无正文时，也可通过同一文档、同一 user、同一 slot、独占旧 owner 和唯一新正文的事务校验完成身份替换；GET-seeded 正文可使用已证的 slot 身份，不必等待一次旧正文 DOM 编译。producer-only `readHostSlotIdentity` 读取同一 Repository 的私有事实，不新增公共消费源或 observer。退休身份必须从 dirty 集合清理，不因 removed-node batch 再次加入。
- 当前消息操作在可验证 canonical turn 就绪后复用 `collectFreshCurrentReaderItem`，包括 normalized 正文、原始链接 sidecar、richBlocks 和 source revision；尚未入池时保留现有 DOM 只读行为，position 为 0、bookmarkable 为 false。Directory、书签、Reader 与 Export 继续消费同一 Source/Surface；Reader 相等判断必须覆盖 richBlocks，不能只比 Markdown 占位文字。
- 初始 page 身份晋升 canonical 时，Runtime 恢复被 epoch fence 取消的采集，并保留 PageIndex 的同 owner 身份证据；进入过 canonical 后，路由本身不得授权采集旧 DOM，后续 New Chat 由原有新 host 观察推进。验收与边界见 [本轮记录](../plans/2026-10-20-content-discovery-consumer-alignment.md)。

- 当前生产完整页面 adapter 为 `src/drivers/content/adapters/sites/chatgpt.ts`
- Gemini、Claude、DeepSeek 当前保留公式复制 runtime，用于单公式 LaTeX 点击复制与用户启用的公式 PNG/SVG/MathML copy/save；旧书签中的平台字符串仍作为用户历史数据保留。formula runtime 可以构造/打开全局书签管理面板以支持扩展图标入口和设置入口，但不得恢复这些平台的 Reader、消息 toolbar、发送、整条消息复制/导出、定位或完整 adapter 链路。
- ChatGPT 内容发现采用 **5.3 GET seed + 官方 action row/DOM fallback + `?message=` 官方导航骨架 + 标签页内多会话池 + 原子 Surface**。`ChatGPTConversationContentRuntime` 统一处理初始化、PageIndex 事实、会话身份、History 事件、`pageshow`、`resume` 与 visible 恢复。Chrome/Firefox 的 document-start bridge 只观察宿主自己的 same-origin GET；扩展主动 conversation GET/POST 恒为零，不恢复旧 Settings Retry 或 Graph UI。
  - `ChatGPTConversationHostMonitor` 只订阅唯一 `ChatGPTPageIndex` observer。普通启动和 `?message=` 触发都只捕获当前已挂载且具备非空 assistant DOM、旧版 `data-message-id` 或新版 `data-chatgpt-search-message-ids` 稳定身份、已连接官方复制 action row、且不在生成状态的消息。不会为了补全历史逐条滚动页面；缺少官方导航或正文时保持 partial/get，不轮询、不建立第二 source。400ms quiet coalescing 最多延后 1000ms，持续 hydration 不能无限阻止已取得正文发布；这是发布延迟上界，不是 discovery 截止时间。同一 document 内的 immutable clones 不因无关消息造成 PageIndex revision 改变而整批丢弃，而是在发布后安排下一次 capture；route/dispose fence 仍拒绝旧 document 工作。
  - 每条首次获得或真实变化的消息只 clone 当前 user/assistant 根一次，经既有 Adapter 规范化并各转换一次 Markdown。完整 user/assistant pair 成功编译后，同一稳定 assistant ID 的纯结构虚拟化重挂只更新 mounted 顺序与 host surface，不重复 clone/compile；content/identity mutation、late user-body hydration、generation completion、页面生命周期重扫仍重读。assistant-only capture 因后续可能恢复 user prompt，不进入这项跳过条件。user prompt 是 best-effort，可为空或未挂载；assistant ID 与非空正文是最低准入条件。公式/代码不做预扫描，编译器不做第二次全文语义签名比对，只保留基础节点、输入、输出和执行时间预算。
  - Repository 按 `assistantMessageId` 维护一个共享正文 Map，同时保留 provisional GET source order 与 DOM 旧版 `data-turn-id-container` 或新版 `data-turn-key` slot 骨架：GET order 提供初始可用投影，DOM identity overlap 可校正顺序；缺少重叠时，当前 scroll root 的批次位置提示可把完整正文暂放在已获得内容之前或之后，后续真实 mounted 顺序继续校正。按 [ADR-0035](../adr/ADR-0035-conversation-order.md) 保留同窗先后约束，局部生成证据可校正末条位置。身份、配对、同时存在的 owner、已证实的先后关系冲突或不可发布的 V1 投影均整批拒绝。正文按所属 `hostSlotId` 原位填充，同 ID 同 Markdown 不发布，DOM body 覆盖 GET body，late user/assistant body 按原绑定更新。公共 V1 只投影已获得正文并重新稠密化 ordinal，空槽增长本身不改变 `contentToken`。`conversation-turn-N` 只属于宿主当前状态，不作为 identity 或排序数字；DOM 虚拟化移除不删槽位或正文。内部 `Map<conversationKey, ConversationPool>` 支持 SPA A→B→A 恢复，刷新页面后清空。普通 DOM 快照为 `partial`，GET seed 为 `get`；当前 runtime 不通过自动全量 DOM sweep 发布 `complete`，新槽位按是否仍有有效 GET seed 降回 `get` 或 `partial`。
  - 当前消息 Toolbar、word count、whole-message Copy、Reader fallback 与单消息 Export fallback 在用户动作时读取对应已挂载 DOM，不等待 Repository。跨消息 Reader、Save Messages、Directory 和后续目录能力仍消费 `ConversationContentSourceV1` 有序池；书签提交继续要求 canonical identity 与已证明 position。公式点击复制及 PNG/SVG/MathML 直接使用公式 DOM 与 parser Adapter。
  - `src/contracts/semanticContent.ts` + `src/services/semantic-content/SemanticContent.ts` 是 provider-neutral Semantic Content Module：输入 canonical Markdown、revision、coverage 与 provenance，输出 AI-MarkDone 自有不可变节点、UTF-16 半开 source spans、plain text、Reader units/outline 与 canonical/fragment projections。unified/remark 只属于实现；DOM、Range、browser global、platform id、host selector、clipboard 与 UI 不进入该 Module。
  - `ContentSurfaceAdapter` 只在拖选阶段定位同一非流式 assistant message 的原生 Range。复制或注释动作发生时，`PageMarkdownSelectionResolver` 优先使用可用的 canonical `SurfaceProjection`；若池尚未收录、token 已变化或缓存正文不可用，则从仍连接的 owning message DOM 构建当前 Markdown。跨消息、detached 或 streaming selection 仍 fail closed；拖选期间不编译 Markdown。
  - Chrome MV3 / Firefox MV2 Manifest 在 ChatGPT 页面以 document_start 注入 bridge bootstrap，并通过 web-accessible resource 加载 bridge；Bridge 只包装宿主 `fetch` 的观察路径，按 GET URL 中的 conversation ID 捕获 SPA route 更新前的宿主预取，供后续匹配 route 消费；迟到 source 与 DOM 增量持续补充同一个池，无固定截止时间。读取成功 same-origin JSON GET 的受限 clone，不读取 Cookie、Token、Storage 或认证 header，不观察 POST/SSE，也不构造任何 conversation 请求。消息时间单独从宿主已加载的当前会话内存缓存按 assistant ID 只读提取；缓存不可识别时不显示时间，不主动触发请求或打开宿主菜单。
  - `ChatGPTPageIndex` 是唯一 Page Monitor observer，监听消息结构、identity、官方 action/stop 生命周期和 assistant 内容变化；扩展自有 mutation 被忽略。Host Monitor 在既有结构/identity 事件中立即读取槽位身份，正文扫描仍复用页面级短防抖；批次编译前读取现有 scroll root 提供粗略位置提示，不新增 listener、observer 或自动滚动。官方 action row 只作为就绪触发，不作为正文来源。
  - Deep Research 等特殊消息只有在其当前挂载 DOM 能提供非空 assistant 正文和官方完成锚点时才进入池；不再从网络 payload 或内部 widget state 提取未渲染正文。
  - `ChatGPTConversationSurface` 仍以 `assistantMessageId` 连接池和当前挂载窗口。已加载后虚拟化卸载的消息保留在池；assistant-only DOM 也可直接建立正文 turn，user prompt 缺失时保存空字符串。
  - ChatGPT Message toolbar 不再维护 mounted-surface inventory、MutationObserver、route watcher、scan scheduler 或 recovery timer。它复用共享 Surface 中由 PageIndex 提供的 mounted facts；只要消息非 streaming 且官方 action row 已连接，即使 Repository 尚无 snapshot 也立即挂载。词数和正文动作直接读取当前消息 DOM；后续池 admission 只补充 canonical ordinal、跨消息列表和书签上下文。它不移动、删除或替换官方工具栏、停止按钮或其父节点，虚拟化卸载/重挂保持单例。非 ChatGPT adapter 暂时保留旧 DOM-local toolbar lifecycle。
  - `ChatGPTConversationNavigation` 的 off-screen 主路径使用 ChatGPT 持久化的 sibling turn slots，而不是按总高度推算目标像素：它只用当前已挂载且 identity 唯一的 user/assistant anchors 校准 canonical sequence 与宿主 slot sequence 的单一 offset，不读取 React/Fiber、私有 virtualizer 或 `conversation-turn-N` 数字。宿主可能在外层持久 slot 与内层 `section[data-turn]` 上重复 `data-message-id`/`data-turn-id-container`；PageIndex 的相邻性必须先归一到有同类 sibling 的外层 slot，不能把最近的重复 marker 当作列表项。一次导航只扫描一次 slot group并复用同一 target slot；精确 slot 首次滚动后若仍在滚动视口外，最多再重试两次，已到视口内则等待宿主水合。若没有可信 target slot，则在显式 Directory/Stepper/Reader locate/Bookmark Go/pending action 内，以 Surface 稳定 ID 顺序和 scroll-root 中心游标执行有界单调寻迹：目标 ordinal 与游标 ordinal 的符号决定上下方向，符号翻转即越界并缩小步长。每步重新读取 Surface/DOM，寻迹最多 200 步；滚动边界按宿主普通 `[0, max]` 或 `column-reverse` 的 `[-max, 0]` 坐标范围判断；用户在 Settings 中配置初始步长为 1000–5000 CSS 像素、400 像素递进，运行中仍按越界和停滞自适应减半，缺少配置时才使用 120–2000 CSS 像素的兼容默认范围，并继续受现有总 timeout、停滞次数和滚动边界限制；不使用全局比例、像素插值或私有 virtualizer。精确 anchor 的最终滚动必须在 bounded alignment window 内连续两次保持 tolerance；anchor 断开或持续漂移要 fail closed，用户主动滚动则立即停止自动纠偏。普通导航不新增全页 `MutationObserver`、`ResizeObserver` 或常驻 timer，诊断 observer 仅在显式 debug 模式短暂启用。
  - 右下角旧的 `ChatGPTTopScrollController` 已删除。`ChatGPTMessageStepperController` 复用原有 lower-right host，提供“刷新消息导航”按钮；点击后通过共享 route helper 设置空 `message` 参数并刷新当前 ChatGPT conversation。旧 `autoTopTimeoutMs` 设置、滑块和到顶采样逻辑不再存在。
  - ChatGPT conversation route 识别只由共享 route helper 定义；内容发现的路由生命周期只由 `ChatGPTConversationContentRuntime` 持有。Directory、Toolbar、Stepper 与 Conversation Surface 信任 Runtime 已绑定的 page/canonical document，不再各自重解析 URL 来判断内容是否可用；内容链路没有 500 ms RouteWatcher。其它非内容功能若仍使用共享 RouteWatcher，不构成正文发现输入。
  - `ChatGPTDirectoryController` + `ChatGPTDirectoryRail` 是新安装默认开启、现有用户保留开关状态的 ChatGPT right-side surface，由 `chatgptDirectory.enabled` 控制。目录宿主在 Runtime 初始化时独立挂载到 `document.body`，使用与 lower-right controls 相同的 page-level fixed portal；body 尚未创建时才暂挂到 `document.documentElement`。Directory 生产路径只订阅一个 Surface Frame，并在一次 `reconcile(frame)` 中同时更新条目、可见性、DOM geometry、书签投影与 active observer，因此不存在“Shadow DOM 已有条目但 rail 仍隐藏”的独立状态。所有 obtained turns 都进入目录；未挂载项保留条目，挂载项使用完整 message group 计算高亮。当前 DOM hydration window 变小不得缩短目录。无 canonical ID 时目录仍工作，但不读取消息书签状态。rail/preview 几何与官方导航隐藏规则保持原有 tokenized、fail-open 边界，不修改官方 DOM，也不影响 Reader、Save Messages、复制或书签存储。
  - `ChatGPTMessageStepperController` 是独立于 directory rail 的轻量 lower-right surface：它以单个圆形品牌按钮收起，悬停、焦点或点击向左展开玻璃抽屉，内部按原顺序提供管理面板入口、当前页面收藏、独立阅读器、Prompts 及 Input Enhancement；刷新消息目录、上一条与下一条仍由该 controller 管理行为与状态，但交由 Directory 在右下角品牌按钮上方依次竖排，不进入抽屉或 pin 选项。Escape/外部点击收起，内部焦点保持展开，窄屏可横向滚动，减少动画设置关闭过渡。刷新消息目录按钮调用共享 `?message=` route helper 并刷新，不执行滚动寻迹；其余按钮和左右键导航保持现有设置与安全边界。
  - `ChatGPTComposerEditingController` 继续持有官方 composer 绑定、键盘优先级、列表删除和公式助手，观察与编辑链路不变。配置入口已迁入 Settings 的 Input & Prompts 分类；总开关显示 `available && enabled`，主动开启才使两项都满足，关闭保留子项值。不再挂载加号旁增强按钮、配置弹层或单独语法弹层。
  - composer 事件优先级固定为 IME/重入放行 → 已打开公式联想 → Cmd/Ctrl + Enter 发送与 Shift + Enter 宿主行为 → 已启用列表类型的 Backspace/Delete → 已启用粗体快捷键 → 普通 Enter。Enter 换行关闭时，普通文本 Enter 交还 ChatGPT，只有命中已启用真实列表类型才拦截。行前缀只做廉价候选检查，`markdownListEditing` 继续以 Lezer CommonMark AST 确认 `OrderedList` / `BulletList → ListItem`；有序/无序开关分别关闭对应类型全部规则。续写、拆分、空项退出、连续 sibling 重编号、loose list、引用、嵌套、等宽 marker 删除、二次合并和完整中间行删除继续共用纯规则与一个 native range edit；代码块、伪 marker、跳号边界、IME 和失败编辑交还宿主，不允许 `replaceChildren` 重建 ProseMirror。
  - Cmd/Ctrl + B 仍只写入或移除可见 `**`。公式联想和公式预览是独立能力：只开联想时只按需加载 `vendor/latex-workshop/formula-snippets.json` 且不调用 renderer；只开预览时只渲染 `$...$` / `$$...$$` 浮层且不加载目录；两者都关时不调度 scanner、目录或 renderer。目录继续来自固定 LaTeX Workshop upstream commit 的 1,250 条离线筛选项，不读取 `at-suggestions.json`、不实现 `@` 语法；候选和 Prompt autocomplete 复用 `ComposerSuggestionList`，公式插入只走 native range port。当前不接入 Reader，也不提供输入框内富文本、表格辅助、`\\(...\\)` / `\\[...\\]` 或用户宏。
  - composer observer 必须覆盖 ChatGPT 对任意嵌套 hydration shell 的替换，因为观察 adapter container 或其直接父级都无法感知该被观察节点自身从文档脱离；coalesced rebind 后必须把键盘监听迁移到当前 composer，并保留注释入口的重挂载；已移除的 composer Input Enhancement 按钮不再恢复，替换时关闭旧 popover。
  - `ChatGPTPromptAutocompleteController` 默认绑定 ChatGPT 官方 composer，并可在 Reader `SendPopover` 打开期间通过 `attachExternalComposer` 临时绑定当前 textarea：当前 token 以 `\` 开头且位于词边界时打开 Prompt 联想，按有纯文本 triggerText 且 enabled 的 Prompt 过滤；自动联想由 `chatgptBehavior.promptAutocomplete` 控制，默认开启，关闭后停止自动弹出并收起当前候选，保留手动 Prompt manager 和 `prompts.openSuggestions` 快捷键；controller 继续监听当前 composer，使主动候选仍可搜索、插入和关闭。Input Enhancement 的公式联想或公式预览有效且 ChatGPT caret 位于 dollar math environment 时，Prompt controller 不查询 library、主动关闭 Prompt 候选并把 `\` token 让给公式助手；公式外仍保持 Prompt 行为，Reader SendPopover 不接入公式助手。ChatGPT composer 按 contenteditable caret rect 定位，Reader SendPopover 按 textarea caret mirror 定位，上方空间不足或光标矩形不可用时回退到输入框附近。SendPopover 关闭时必须 detach 临时 composer 并回到官方 composer 监听。无匹配自动关闭，Backspace 恢复匹配时重新显示，按 Escape 后当前 token 不会反弹。候选框打开时会在 window capture 层优先接管 Enter、Tab、Escape 与上下键，确保 Enter 确认当前候选，不依赖 Input Enhancement 的 Enter 换行设置；点击、Enter 或 Tab 会用 Prompt 内容替换当前 trigger token，并在 `{{cursor}}` 标记处恢复光标，否则落在插入内容末尾；无可选项时不拦截 Enter/Tab。候选列表 DOM/CSS 与公式助手复用 `ComposerSuggestionList`。Prompt Library 存在 `browser.storage.local`，由 background `prompts:*` protocol 管理；已规范化 library 的普通读取不写回 storage，不刷新 `updatedAt`；首次读取会迁移到 4 条固定英文 v4 默认 Prompt（Humanize Text With a Skill、Turn Rough Ideas Into Prompts、Create a Reusable Skill、Translate Naturally），其中 Skill Creator 默认指向 OpenAI Codex `skill-creator` sample 目录，并要求最终输出一个自包含代码块 Prompt 来封装所有生成的 Skill 文件；默认 seed 不随界面语言切换；未修改过的默认 Prompt 由 `managedDefaultId` 继续接管，读取时会通过历史默认快照识别未编辑默认 Prompt，即使 `defaultPromptSetVersion` 未变化也会随当前默认 seed 升级；用户改过的默认 Prompt 会转为用户接管并不再覆盖；旧 `\`/`/` trigger 会规范化为纯文本；`prompts:list` 默认排除 disabled，管理器用 `includeDisabled: true` 展示全部并允许直接启用/禁用；disabled Prompt 仍占用 trigger，避免重新启用时产生冲突。Prompt 本身统一，Reader 注释导出和 Reader SendPopover 通过 shared Prompt Library provider 按需读取当前 enabled prompts，不把 Prompt 列表缓存回 reader settings；旧 Reader 自建/改过 prompts 会迁移，未改旧默认只保留 `Point-by-Point Revision` 作为普通可管理 Prompt，其他未改旧默认跳过；Reader settings 只继续持有 promptPosition 和 annotation template；右下角、书签 Settings、Reader 设置与 detached Reader 设置的 Prompt 列表入口完全复用同一管理器，列表主区域和编辑按钮都进入编辑，文本插入通过自动或快捷键主动唤起的 autocomplete 完成；用户可见摘要不得从旧 `reader.commentExport.prompts` 推导标题或数量。Prompt manager 是固定 520px 宽的浮层，manager 高度上限为 630px，使用内部列表滚动和 viewport clamp；编辑页中间内容独立滚动且底部操作区保持可见，正文 textarea 保留纵向 resize 但必须有最大高度，不能撑破浮层或遮住底部操作区。Prompt manager 可通过标题栏拖动，拖动位置只在当前页面会话内保留，不写入 settings 或 storage；再次从任一入口打开时可复用同一会话位置，刷新、新 tab 或 extension runtime 重建后回到入口附近弹出；拖动、窗口 resize 与 visual viewport resize 后都必须 clamp 在 viewport 内。Prompt 管理器不再提供列表拖动重排；现有 storage 顺序保留，编辑原位更新，新建追加末尾，autocomplete 与 Reader picker 保持同一顺序。`prompts:reorder` 协议仅作为兼容接口保留，不再有 UI 调用。Prompt Library 另有 core-only portable JSON helpers，用于未来手动导入/导出或云同步规划；portable payload 只携带 id、title、content、triggerText、enabled、createdAt、updatedAt 与 lastUsedAt，不携带默认集接管、迁移状态或 UI-only 字段；当前 Google Drive backup 不读取或写入 Prompt Library。
  - Reader annotation settings 的当前准确枚举为 `promptPosition + comment template + sortMode`；其中 `sortMode` 只由 Reader 内 settings dialog 提供入口，不进入全局 Settings。此项取代上一条中仍只列出 `promptPosition + comment template` 的旧枚举。
  - `ChatGPTPageWidthController` 是 ChatGPT-only 页面宽度调节层：`chatgptBehavior.pageWidthScale` 默认 100，表示不改变官方页面；Settings 使用百分比数字输入框与加减按钮，范围 50–500，步进 25，输入提交时归到最近档位并限制范围，空值恢复原设置。设置迁移、controller 与 portable settings 使用同一范围；旧文件中 100–200 的 5% 档位导入时归到新档位。controller 识别当前对话与 composer 共用的 `--thread-body-max-width` 限制器，并保留 `--thread-content-max-width` 与旧对话节点 fallback；它读取浏览器实际计算出的原始像素 `max-width`，再注入按比例计算后的绝对像素 `max-width`，50/75 缩窄，100 清除覆盖，其余扩大上限；实际宽度继续受 viewport 与父容器约束。唯一的 controller-owned style 直接作用于目标节点，不依赖可被页面生命周期清掉的 `html[data-aimd-chatgpt-page-width]` 选择器前缀，因此正文和输入条同步调整，延迟挂载的同语义节点也自动命中同一 CSS 规则。该能力只调整页面可视宽度，不进入内容发现、Reader、Save Messages、书签定位或目录条发现链路。
  - `ChatGPTDirectoryRail` hover accordion 与 compact preview 只能属于 rail UI 热路径：已渲染条目和轮次可在组件内缓存，鼠标移动时只允许更新旧/新 hover 邻近范围内的少量视觉状态，并复用已存在的 page-root preview style；rail host 与 preview 直接挂在 `document.body`，使用 fixed positioning，不依赖 ChatGPT 内容元素；body 尚未创建时才使用 documentElement 作为早期 fallback，后续 refresh 迁移回 body，不注册常驻 portal observer。不得在 hover 时全量扫描 `.rail__item`、按轮次线性查找 preview 内容、重写 token style、读取 layout rect 定位 preview，或触发目录发现、snapshot、Reader、toolbar、bookmark、resize suspend 等下层链路。Previous/Next 的 DOM 控件在 rail 底部同一行展示，状态与导航仍由 Stepper controller 持有；rail 复用控件且不新增导航算法。
  - `ViewportResizeSuspendController` 是 ChatGPT content runtime 的轻量 viewport 宽度拖拽保护层：它只消费浏览器 `window.resize` 信号和宽度变化阈值，不依赖 ChatGPT DOM/mutation；宽度变化超过 8px 时立即通过页面级 `data-aimd-viewport-resizing` 标记让 ChatGPT action-row toolbar chrome 暂时隐藏并暂停子树渲染，停止 resize 1 秒后派发一次恢复事件。该链路只影响插件 chrome 的临时可见性，不卸载 DOM、不重建 toolbar record、不折叠 action-row toolbar 布局、不改变 snapshot、Reader、Save Messages 或书签语义。
  - `ChatGPTDirectoryRail` 的滚动与展开样式归组件 Shadow DOM 持有；长目录仍由 rail 内部列表滚动，但原生滚动条必须视觉隐藏，不保留额外滚动槽。expanded 条目必须用明确的 grid 列分配编号、可收缩文案和右侧短线，避免 hover/active 状态被裁切。expanded label 的可见宽度应优先由 CSS intrinsic sizing 与字符宽度预算表达，而不是固定像素宽度、一次性宽度 token 或 JS 测量补偿。
  - `ChatGPTConversationNavigation` 是 ChatGPT 同页定位的 driver interface：Reader locate、Bookmark Go、跨页 pending navigation、directory 与 stepper 都提交 typed identity。已挂载目标直接使用 Conversation Surface anchor；未挂载目标只允许有界、可取消、projection-safe 的 materialization seek，并在精确 identity 命中后成功。URL 文本本身不决定内容身份；document/projection 变化、用户操作和替换请求 fence 旧任务。所有入口均按唯一 assistant ID 定位，旧序号仅作显示提示。source wait、materialization 与 alignment 共用至多 15 秒 deadline。失败只提供显式新标签链接，不自动刷新；Reader 成功后才关闭。`src/ui/content/chatgptDirectory/navigation.ts` 只负责命中后的视觉对齐；识别到目标所属的滚动容器时，以容器顶部及 CSS scroll padding/margin 验证落点并在首次滚动停短时重试，无法识别容器则保留原有稳定位置判定；用户主动滚动、触摸、指针或键盘导航会中止短生命周期 re-align。
  - `ChatGPTSendPositionRestoreController` 是 ChatGPT-only page-behavior 层能力，由 `chatgptBehavior.restorePositionAfterSend` 默认开启地控制。它只负责发送后的阅读位置恢复，不进入正文发现链路；仅在用户主动发送前记录主滚动容器、scrollTop 与顶部附近 turn anchor，发送后用短生命周期 MutationObserver / scroll listener / rAF 合并做 instant restore。关闭时没有 observer/rAF/额外 scroll listener；开启但未发送时只有少量 capture 事件监听；发送 pointerdown 和输入增强 before-focus arm 先记录视觉锚点；同一滚动根后续 click/submit/before-send 不重新记录或续期。仍连接、属于原滚动容器且具有非零布局高度的锚点使用当前 top 差值（包括零差值）计算恢复位置，避免反向覆盖官网已有的水合滚动补偿；锚点不存在或不满足这些几何条件时回退：普通布局使用 savedTop，column-reverse 使用 savedTop 减去发送后可滚动范围的变化量（当前范围减去发送前范围）。armed 后会在用户 wheel/touch、非发送 pointer/keyboard、官方滚到底部、Reader locate、Bookmark Go 或 90 秒超时时释放；成功恢复不计次数，不在第 20 次提前结束。输入增强在已有发送会话里派发的 synthetic Enter 保留会话；IME/修饰键和关闭开关仍按原边界处理。
  - 跨消息 Reader 与 Save Messages 导出通过 `readerContentSource` 共享唯一累积 `ReaderItem[]` 投影。消息工具栏的当前消息 Copy Markdown / Copy PNG、单消息 Reader、词数和空池时的单消息导出直接读取点击时仍挂载的对应消息 DOM，不等待 Repository 发布；若 pool 已有累积内容，Reader/Save Messages 仍优先使用 pool。`collectFreshReaderContent()` 保留为兼容名称，只委托无副作用的当前读取。显式 Reader Refresh 只冲刷已观察的本地 DOM 工作，不发起网络请求，也不重新扫描隐藏历史。`pageshow`、`resume` 和 visible 恢复只触发一次当前 DOM 重扫。书签事务继续额外要求 canonical conversation ID 与 pool-proven position。
  - ChatGPT 当前消息 Copy Markdown 与 Copy PNG 只共享同一事务中尚未完成的 Reader item promise；完成后移除，下一次显式动作重新读取当前挂载正文与图块。Legacy adapter 保留既有 resolved cache 行为。该 identity 只用于异步事务校验，不进入书签、导出或存储 schema。Token 变化或 route/document replacement 清空 promise；DOM mutation 只能使当前元素映射失效，不能绕过 cache 创造第二正文来源。普通入口不主动 refresh；Route/dispose 同样清空，禁止跨 token 返回旧正文。
  - 官网 conversation Reader 由 `ChatGPTConversationReaderBinding` 订阅 Source state：cache 新增尾项时追加，缓存中已有 typed identity 时保持其内容，内容不变不更新；没有 snapshot 时关闭该跨消息 binding。消息工具栏只在用户显式执行当前消息动作时转换该消息 DOM，不维护第二内容缓存或触发消费者 flush；空池时可用这一条不可变 DOM-local `ReaderItem` 打开单消息 Reader/Export。Detached Reader 继续采用不可变快照与手动 Refresh；Refresh snapshot 构造完成后必须再次校验 content token，annotation focus 在 Reader show 与 focus 两个异步提交点后也必须复核，迟到结果关闭旧 Reader 并 fail closed。
  - Save Messages 使用 pool 时，打开期间任何 ChatGPT source revision 变化都会关闭弹窗；空池时只持有点击时构造的一条 DOM-local 不可变 `ReaderItem`。书签保存弹窗返回后必须再次校验点击时的 source revision，不一致则拒绝写入。Copy/PNG 以点击时确认的当前消息快照为原子输入，不在执行中途切换正文。局部选择优先使用 canonical `SurfaceProjection`；其 source 证据缺失、重建或变旧时，可在显式 Copy/Annotation 动作上回退转换仍 connected 且仍包含该 Range 的同一消息 DOM。跨消息、detached 与 streaming 选择继续 fail closed。
  - ChatGPT snapshot 正文进入 `ReaderItem[]` 前必须经过 `normalizeChatGPTReaderMarkdown()`：引用/file citation 噪声继续移除；ChatGPT 内部 annotation token 不能裸露到 Reader/Copy/Export/Bookmark。已知 `entity` token 归一成正文显示名，已知 GenUI math widget 归一成 Markdown inline/block math，未知 GenUI 动态内容保留可读占位说明；其余未知 annotation token 安全丢弃。
  - ChatGPT Reader 的 `jump to message`、管理面板 Go 与跨页 pending navigation 都复用同一条 canonical navigation interface。
  - ChatGPT Toolbar 与 Reader 的消息书签动作共享当前消息 `ReaderItem` 与同一个 canonical writer；Toolbar 不再调用独立的元素 preparation seam。DOM-only fallback 仍可用于只读 Reader 展示，但没有 canonical identity、稳定 position 或当前 snapshot 校验时，两条入口都禁用/拒绝书签写入，并不改变底层类型、协议、存储 schema、迁移或兼容数据。
  - ChatGPT adapter 的 observer container 契约由唯一 `ChatGPTPageIndex` 持有；conversation root 替换、typed identity、完成 action anchor、Deep Research hydration 与当前 DOM anchor 都从这一个 Page Monitor 投影。`MessageToolbarOrchestrator` 在 ChatGPT 生产组合中不创建 `MutationObserver`、`RouteWatcher`、`ScanScheduler` 或 targeted recovery timer，只订阅 `ChatGPTConversationSurface`。只要 assistant 已退出 streaming、官方 action row 与消息 DOM 仍 connected，即使 Repository 尚未发布该 turn，也立即在该官方 anchor 挂载工具栏；词数和当前消息动作按需读取该消息 DOM。无 canonical ID 或 pool-proven position 时正文操作继续可用，书签 action 被禁用；identity promotion 后原位恢复。anchor 卸载时移除、稳定重挂时保持单例。`dirtyMessages + incremental reconcile` 仅为非 ChatGPT adapter 的现有兼容生命周期。
  - ChatGPT toolbar record 以 logical turn 的 `primaryMessageEl` 为唯一 identity；同一回复内多个 assistant segment 共享一个官方 action row 时，full 与 incremental reconcile 都必须先归一到该 turn，不能各自创建并争抢 toolbar host。
  - 每条 `MessageToolbar` 的常态 Shadow DOM 只保留立即可用的动作与状态结构；仅 Copy PNG 等次级任务真正开始时，才按需创建 `TaskProgressPanel` 子树和对应 CSS。`TooltipDelegate` 在调用方明确 `upgradeTitles: false` 时只保留事件委托，不创建无效 `MutationObserver`。这些延迟资源不得改变 hover 入口、取消、进度、完成反馈、主题 token 或 dispose 行为。
  - 旧实验的 DOM placeholder、subtree compaction、流式隔离与对应启动入口已移除。现用的宿主虚拟化适配仍由 PageIndex、Host Monitor 和 Surface 处理。

ChatGPT 内容发现与页面交互必须保持一个内容池、一个 PageIndex、一个原子 Conversation Surface，以及一个独立的局部选择证明：

```mermaid
flowchart TD
    Action["Official ChatGPT action row<br/>completion signal"]
    HostMonitor["Host Monitor<br/>debounce + clone + Markdown Adapter"]
    Repository["ConversationContentRepository<br/>tab-local conversation pools"]
    DOM["Current materialized DOM window"]
    PageIndex["ChatGPTPageIndex<br/>connected anchors / surface projections"]
    ConversationSurface["ChatGPTConversationSurface<br/>obtained + pending + unmounted"]
    SurfaceConsumers["Directory / Stepper / Navigation"]
    LocalActions["Toolbar / Current-message Copy<br/>Single-message Reader / Export / Word count"]
    ReaderSource["readerContentSource"]
    BodyConsumers["Reader / Whole-message Copy<br/>Export / Word count"]
    FormulaConsumers["Formula Copy / PNG / SVG / MathML"]
    SurfaceAdapter["Content Surface Adapter<br/>Range -> neutral evidence"]
    SurfaceProjection["Semantic SurfaceProjection<br/>Range + canonical Markdown proof"]
    SelectionConsumers["Local Markdown selection"]
    Bookmark["Existing bookmark chain<br/>canonical ID required"]

    DOM --> PageIndex
    DOM -. "pending read-only" .-> LocalActions
    Repository --> LocalActions
    Action --> PageIndex
    PageIndex --> HostMonitor
    HostMonitor --> Repository
    Repository --> ConversationSurface
    PageIndex --> ConversationSurface
    ConversationSurface --> SurfaceConsumers
    Repository --> ReaderSource --> BodyConsumers
    DOM --> FormulaConsumers
    DOM --> SurfaceAdapter
    SurfaceAdapter --> SurfaceProjection
    Repository --> SurfaceProjection
    ConversationSurface --> SurfaceProjection
    SurfaceProjection --> SelectionConsumers
    Repository -. "canonical identity" .-> Bookmark
```

- 跨消息 Reader/Save Messages 使用 Repository 投影的同一份累积 `ReaderItem[]`；消息工具栏和当前消息 Copy/Copy PNG/Reader/Export/词数则直接从仍挂载的对应消息 DOM 构造一次性 `ReaderItem`，不等待 pool。显式 Reader Refresh 只冲刷本地已观察工作；普通点击不得等待 refresh。页面局部 Markdown 复制与注释优先使用 `ContentSurfaceAdapter -> SurfaceProjection`；若 pool/source 证明尚未发布或已变旧，可在显式动作时转换仍 connected 且仍包含该 Range 的同一消息 DOM。不得跨消息、读取 detached DOM、接受 streaming 正文或退回纯 `Range.toString()`。书签继续要求 canonical identity 与 pool-proven position。
- ChatGPT 已获得正文、当前顺序与 typed message identity 只由 `ConversationContentRepository` 的 V1 snapshot 负责；React props、内部 store 与消费者侧独立缓存不得恢复成第二套正文池。当前已观察 DOM 消息可消费，未挂载、未加载的隐藏历史不属于当前池，也不得被伪称为已获得。
- ChatGPT snapshot 可能包含官方页面渲染层已经消化掉的内部 annotation token，例如 entity metadata 或 GenUI math widget；这些 token 必须在 snapshot Markdown normalizer 层转换/清理，而不是依赖 Reader renderer 或 DOM fallback 后处理。
- Directory、Stepper 与同页 Navigation 只消费 `ChatGPTConversationSurface`；Frame 把冻结的 V1 order 与当前 connected anchors/assistant-only projections 按 typed identity 原子连接。Toolbar 只消费同一 Frame 的官方 anchor/streaming facts，并在显式当前消息动作时读取该 anchor 对应 DOM，不另建内容池。Reader locate、Bookmark Go 与 pending navigation 复用由同一 Frame 投影的 Materialization/Navigation ports。旧 `ChatGPTConversationIndex`、独立 `ChatGPTConversationMaterialization` 与 Discovery Coordinator 已删除；任何消费者都不得重新建立累积 Content/PageIndex join。Prompt 文本、URL 文本和 DOM-local position 永远不是消息 identity。
- An append-only Reader update commits one validated suffix synchronously and updates pagination without replacing the current body. Replacement continues through the existing identity-preserving render path. Directory display settings and preview toolbar configuration are applied only when their effective inputs change.
- Directory、Stepper 与消息工具栏 host 使用统一 Surface consumer marker。ChatGPT hydration 若移除这些扩展自有节点，唯一 `ChatGPTPageIndex` observer 只发布一次 surface lifecycle fact，由消费者从当前 Frame 重建；不得为自愈增加消费者 Observer、重新读取正文或改变 content token。逐字符 content mutation 只进入 Host Monitor dirty 合并，不触发 Surface 重建或 PageIndex topology 重扫。
- ChatGPT Reader 打开后的内容页集来自当前 Repository snapshot。已经进入池但后来未挂载的轮次仍属于 Reader；新加载或同 ID 更新的 DOM 正文通过同一池发布。异步结果写入前仍校验 route token、projection 与 content token。
- 四个职责固定：V1 Repository/Source 回答“当前已获得内容是什么”；`ChatGPTConversationSurface` 回答“这些内容当前如何挂载以及有哪些 pending UI surfaces”；Semantic Content Module 回答“这份 Markdown 的稳定语义与 source span 是什么”；语义 `SurfaceProjection` 回答“这次 Range 是否唯一对应当前 canonical Markdown”。PageIndex 只是 host facts 输入，不是第三个内容源。
- ChatGPT send position restore 与上述内容/定位 SSOT 平行：它只消费发送事件与页面滚动位置，不读取正文、不刷新 snapshot、不改变 Reader/Save Messages/Copy/Bookmark 内容语义。
  - 该链路的变更边界必须局限在 ChatGPT 内容发现、Reader/Save Messages 正文供给、目录/定位投影及其测试/SSOT；不得改变书签存储 schema、导出 formatter、Reader 渲染主题、平台开关或发送链路。

### Bookmarks

- background 负责写入和恢复
- content UI 负责意图触发与界面交互
- `BookmarksPanel` 现在主要承担 shell / overlay lifecycle / tab orchestration
- `BookmarksTabView`、`SettingsTabView`、`FeedbackTabView`、`MappamoryTabView`、`SponsorTabView` 是 bookmarks family 的主内容真相；`SponsorTabView` 只进入 Chrome/Firefox target surface
- Library 搜索输入先捕获本次事件值，再执行会同步重绘的 selection/query callbacks；重绘通过输入自身 Document/ShadowRoot 的 `activeElement` 判断焦点，不能用顶层 `document.activeElement` 覆盖仍在编辑的草稿。搜索模型与存储格式保持不变。
- bookmarks 信息页职责已经拆开：`FeedbackTabView` 是设置分类下方信息组内的反馈入口，Chrome/Firefox 提供完整不裁切的 QQ 与小红书群聊邀请图、邀请有效期说明，以及关注小红书账号后从账号加入群聊的 fallback；`AboutTabView` 持有个人介绍、项目背景与 About 小红书入口；`MappamoryTabView` 独立持有好友迹的双语产品介绍、公开能力、App Store/官网入口与宣传图；`SponsorTabView` 持有付款二维码、GitHub 支持入口与感谢赞助名单
- 书签树渲染与 virtualization 已收口到 `LibraryBookmarkPresentation`
- `src/ui/content/overlay/OverlaySession.ts` 现在是通用 overlay session wrapper，负责组合 overlay host、keyboard scope、input boundary 与 modal slot
- `BookmarksPanel`、`BookmarkSaveDialog` 与 `SaveMessagesDialog` 已直接复用通用 `OverlaySession`；Bookmarks family 不再保留独立 overlay wrapper
- `Deep Research` 仅在当前完成态 DOM 能提供可读 assistant 正文和官方 action row 时进入 ChatGPT snapshot；不读取网络 payload 或内部 widget state
- `src/ui/content/components/transientUi.ts` 现在是共享 outside-click / transient-root contract；Bookmarks family 只保留对它的 family-level 组合，而不再拥有私有实现
- Bookmarks family 内部的 inline select / number-stepper 目前仍保持为 family-scoped primitive，并通过统一 transient-ui contract 与 panel shell 协作
- `ModalHost` 现在只承担 dialog render、topmost modal ownership 与 focus restore；shared host boundary 与 keyboard scope 由 `OverlaySession` 负责
- `ModalHost`、`BookmarksPanel`、`BookmarkSaveDialog`、`SaveMessagesDialog`、`ReaderPanel` 与 `SendPopover` 现在都使用共享 motion contract：surface 先进入 `opening/open/closing` 状态，再在关闭动画结束后卸载，而不是立即从 DOM 移除
- 全屏 `OverlaySession` host 本身始终不接管 pointer；只有真实 backdrop 与 surface opt in。任何 close motion 无法启动时，owner 必须立即卸载 session 并释放 scroll lock；关闭中重开必须取消当前 close 并复用唯一 host，避免透明层、重复 host 或滚动锁残留导致宿主页面不可点击。
- 当前 motion contract 明确分成两族：
  - `panel-window`
  - `modal-dialog`
- 共享 backdrop fade 已从各 surface CSS 中抽离成单一 shared contract；surface owner 只保留各自 family 的 shell motion
- `ReaderPanel`、`SaveMessagesDialog`、`BookmarkSaveDialog` 与 `BookmarksPanel` 现在都通过 stable shell/backdrop ownership 保持首次 mount 的外层节点；后续内容刷新只更新内部内容区，不再重建进入动画绑定的外层 DOM
- `ModalHost` 现在和 `panel-window` 家族一样遵守单次 dismiss/close 提交；已进入 `closing` 的 surface 不再重复触发 dismiss 回调或恢复逻辑
- `ModalHost` 与 `panel-window` 家族现在都使用共享 focus lifecycle：打开前捕获 opener，打开稳定后把焦点移入 surface，关闭后再恢复焦点
- Settings tab 中的公式配置写入独立 `formula` category；平台开关写入 `platforms` category。`platforms.chatgpt` 控制 ChatGPT 完整 runtime；`platforms.gemini` / `platforms.claude` / `platforms.deepseek` 控制对应平台公式复制 runtime。`formula.clickCopyFormulaFormat` 是点击单公式复制的唯一格式设置，`formula.markdownCopyFormulaFormat` 是整段 Markdown 源码复制/下载的唯一格式设置；两个字段共享同一组 formula source format model，但互不覆盖。旧 `behavior.enableClickToCopy` 只作为设置迁移/兼容输入，不再作为公式交互的运行时 SSOT；旧 `formula.copyMarkdownDelimiters` 只作为迁移输入，`false` 会迁移为点击单公式 raw LaTeX，且不会改变整段 Markdown 源码输出默认值
- Settings 由外观与布局、阅读与导航、输入与 Prompt、标记与注释、复制与导出、按钮与快捷键、数据与备份、高级与诊断八类组成。`SettingsCatalog` 重用原控件 DOM，跨分类搜索可直接操作；原 category RPC 与设置字段保持兼容。
  - 输入增强总开关和细项由 Settings 管理，公式助手仍由 composer 消费现有设置。主题新增可选 `appearance.themeMode`，缺省 auto；页面探测保持驱动所有权，固定浅/深色仅覆盖本轮 AppearanceSnapshot。
- 更新日志的一次性提示由 background 的 `bookmarks:changelogNotice:get/ack` 状态持有；BookmarksPanel 与 Reader conversation profile 都通过共享 presenter 读取并确认同一条 pending notice，因此同一版本只提示一次，不新增 Reader 私有计数或存储字段
- `ToolbarHoverActionPortal` 是消息工具栏 hover 次动作与公式 hover 图片动作的共享 anchored portal；它负责 viewport clamp、anchor bridge 定位与顶部空间不足时的下翻，不允许调用方各自实现一次性边界补偿。该 portal 的 action row 以 `transform` 持有上下方锚定几何，因此明确保留既有的无动效 outside-pointer / resize / scroll 生命周期，避免通用 opening motion 覆盖定位并造成 hover 闪烁。
- 消息工具栏 Copy 主按钮的 `Copy Markdown` label tooltip 固定优先显示在按钮下方，避免遮挡其上方展开的 Copy PNG 次动作；移入 Copy PNG 按钮后，次动作自己的 label tooltip 仍按标准规则优先显示在按钮上方。

### Reader / Copy / Sending

- `pure/domain service` 负责纯逻辑与规则
- `content-facing feature service` 负责数据准备和行为编排
- content driver 负责 DOM 采集、剪贴板、导出、发送桥接
- UI 层负责 DOM / Shadow DOM 呈现；仓库当前不以 React 作为 UI runtime
- `ReaderPanel` 当前通过 surface-owned named profiles 收口多入口差异；消息工具栏与书签预览不再直接传 low-level chrome flags，而是分别选择 `conversation-reader` 与 `bookmark-preview`
- `readerContentSource` 是 Reader 正文供给的共享 service 入口；Reader、Save Messages 导出、当前消息 Copy Markdown / Copy PNG 与书签保存正文均消费同一份 snapshot-backed `ReaderItem[]` 语义。普通入口直接读取当前投影；同一 immutable snapshot 与规范化页面 URL 命中 projection cache，不重新解析 Markdown；Reader header Refresh 只执行一次本地 DOM flush 后重读当前投影。detached Reader 通过 `readerSession:refresh` 回源页执行同一 local-flush/read，并按 canonical typed identity 的唯一匹配保留当前页，仅对完全缺少 identity 的 legacy snapshot 使用唯一 position fallback。Reader Copy、Reader 选区源码复制、工具栏 Copy Markdown、消息书签 Markdown copy 与 ChatGPT 官网直选共同进入 `canonicalMarkdownCopy`；只在写入剪贴板前按 `formula.markdownCopyFormulaFormat` 重写公式 wrapper，默认 Markdown-dollar 不重复解析已经 canonical 的 Markdown。Reader 选区 action 与 Shadow DOM 原生 copy handler 不得各自决定公式格式。导出将 `ReaderItem` 的默认正文及可选来源一起 resolve 为 `ChatTurn[]`，并在 Markdown/PDF/PNG formatter 前应用同一个内容保留规则；只有 Markdown formatter 会在写出文件前应用 formula source format model；已经进入 DOM pool 的 host 投影可导出，reconstructed canonical output 仍 fail closed。
- ChatGPT 官网正文直选是一条严格限定的 selection exit，不是新的消息正文来源：只要 ChatGPT platform runtime 开启，唯一的 `ChatGPTAtomicSelectionController` 就保持一个 document `selectionchange` listener、一个 window `keydown/keyup` listener 和一个 window bubbling `copy` listener；`chatgptBehavior.atomicMarkdownCopyShortcut` 只选择 `none`、`mod-c` 或 `mod-shift-c`。controller 只接受同一条非流式 assistant `.markdown.prose` 内的单 Range，并用 `requestAnimationFrame` 合并 selection churn；视觉 atomic candidate 只按当前 Range 的公共祖先收集并按祖先缓存，普通段落不会为远处公式、代码、表格或图片扫描整条回复；`ContentSurfaceAdapter` 把它收敛成 typed target、content/materialization/surface token、TextQuote 与可靠 formula atoms，`SurfaceProjection` 再从 Repository 当前封存的 source-backed 或 `host-rendered` Markdown 中解析唯一 canonical span。DOM 不生成正文，也不负责 Markdown 序列化；官网的视觉原子选区复用 Reader 的已定义 unit 范围、完整覆盖规则与选中效果，普通段落/inline wrapper 不被额外扩展为原子。controller 在快捷键出口重新采样 Range 与 surface evidence；token 陈旧、选区变化、重复文本无法唯一消歧、跨消息、流式、reconstructed、正文空白或 unsupported atom 时 fail open，不得恢复 DOM→Markdown。`mod-c` 只在真实 `keydown → copy` 意图下清空宿主 clipboard types 并写入 canonical `text/plain`；`mod-shift-c` 在合法用户手势中直接写入；`none` 完全交还宿主。公式 wrapper 只在最终剪贴板出口经共享 `canonicalMarkdownCopy` 应用。该入口不创建选区按钮、HTML/MathML/Office payload、第二个 observer、逐消息 listener 或持久缓存，也不加载 Reader/export renderer。旧的 strict rendered-unit DOM converter 仅保留给缺少 canonical content/materialization ports 的非 ChatGPT legacy composition，不得被生产 ChatGPT 的投影失败重新启用。
- Detached Reader 是独立扩展页入口，不新增 ChatGPT 正文发现模型：当前 v1 由右下角页面抽屉中的独立阅读器按钮触发，首次打开前显示复用现有 modal/notice family 的实验性提示；确认后通过同一条 `readerContentSource` 创建 fresh snapshot，再由 background 建立 `sessionId + sourceTabId + readerTabId` 绑定。独立页复用 ReaderPanel 渲染、Reader 内部 bookmark、copy/annotation/Sticky/prompt/settings 能力，以及 conversation Reader action service；refresh/draft/beforeSend/send/locate 都经 `readerSession:*` protocol 回到源 ChatGPT content runtime 执行既有 fresh content、composer draft read/write、sending 与 navigation helper；locate 与 send 会激活源 ChatGPT tab，但不关闭 detached Reader tab。发送按钮复用同一个 tokenized `SendPopover`，由完整 `SendPort` contract 把官网内 content adapter 发送与 detached session 发送分开；detached 页打开发送弹框时读取源 ChatGPT composer 当前草稿，关闭/取消发送弹框时把未发送草稿写回源 ChatGPT composer，点击发送时先通过 `readerSession:beforeSend` 在源页 arm 同一条发送后位置恢复，再通过 `readerSession:send` 激活源 ChatGPT tab 并调用 `sendText(adapter, text)`。v1 不做实时双向同步或强保活；源 ChatGPT tab 关闭时 background 会 best-effort 关闭对应 Reader tab，Reader tab 关闭时只清理 session。Detached Reader 的安全审查结论是：当前实现不新增外部传输、不新增 host permission、不持久化对话快照；协议 payload 更严格 schema 校验和 source URL 复核属于后续防御深度增强，不是当前合并阻断项。
- `saveMessagesFacade` 只保留 `exportTurnsMarkdown` / `exportTurnsPdf` / `exportTurnsPng` 这组格式化与副作用入口；它不再从 adapter 收集 turns，也不再拥有 ChatGPT snapshot refresh fallback
- Reader Markdown 正文恢复为单一默认主题；正文样式继续由共享 tokenized markdown contract 持有，入口不能直接传 preset、CSS 或 theme object
- Reader Markdown 支持边界固定为 sanitized GFM、KaTeX math、syntax-highlighted fenced code 与 tokenized reader typography；fenced code chrome 只提供 copy 与每块代码独立 word-wrap toggle，`latex`/`tex` 默认 wrap，其他语言默认横向滚动；Mermaid 图表渲染已退出产品路线，Mermaid fences 只作为普通代码源码展示，不再接入 renderer iframe、SVG 替换、预览层或相关设置项
- Reader 正文最大宽度由 `reader.contentMaxWidthPx` 设置驱动，默认保持 1000px；该设置只影响 Reader content inner width，并必须继续 clamp 到 Reader panel 宽度内，不改变 panel shell、fullscreen 或 Markdown 渲染链路

说明：

- `src/services/copy/*`
- `src/services/reader/*`
- `src/services/markdown-parser/*`
- `src/services/export/*`

当前都属于 `content-facing feature service`，不是严格意义上的“纯 service”。
- `src/services/export/saveMessagesPdf.ts` 属于明确例外：它负责构建最终导出文档，并消费样式 token 生成 PDF/打印用 CSS。
- `SendPopover` 仍是 anchored popover，而不是 overlay surface；它保留 textarea-level `inputEventBoundary` 作为 intentional local boundary，不视为 shared overlay contract 的例外缺口。`SendPopover` 的提交副作用通过完整 `SendPort` 注入：content runtime 端口继续读取/写回官方 composer、发送前 arm 位置恢复并调用 `sendText(adapter)`；detached Reader 端口通过 `readerSession:draft` 回源页读写当前 composer draft，通过 `readerSession:beforeSend` 回源页执行发送前 position restore arm，并通过 `readerSession:send` 激活源 ChatGPT tab 后调用 `sendText(adapter, text)`。发送浮层打开期间可临时接入共享 Prompt autocomplete controller；当 `chatgptBehavior.promptAutocomplete` 开启时，官网内 Reader 与 detached Reader 的 textarea 支持 `\` 联想；关闭浮层时解绑，避免长期抢占 ChatGPT 官方 composer 监听。
- Reader 当前已经拥有两条稳定的“只在 Reader 内部生效”的扩展链路：
  - atomic closed-unit source selection：普通文本保留原生选区，closed unit 按整单元高亮与源码复制
  - inline annotations：ChatGPT 的 verified conversation 注释由 `ReaderAnnotationDocument` / `ReaderAnnotationTarget` 绑定到 conversation 与 assistant message identity；background 以每会话 `storage.local` bundle 作为 durable 记录的唯一写入权威。有效身份的 ChatGPT 注释始终进入本地 bundle；旧 persistAnnotations 字段仅兼容读取并归一为 true，不再提供开关。官网内 Reader、detached Reader 与 Reader 注释管理模态框通过 typed annotation client 共享 durable 记录，并把当前会话的 runtime-only 记录合并进当前/全部视图。当前会话/全部注释、固定按会话分组、搜索、50/50 原文摘录、批量选择删除和跨会话精确回源均在 Reader family 内完成；无法唯一重锚的记录保留并显示 `unanchored`。Gemini、Claude、DeepSeek 以及没有 verified document identity 的入口仍保持页面内存行为。annotation export 的 prompt/template/prompt-position/sort-mode 配置继续位于 settings 域，Copy annotations、Reader export popover 和 Reader Send 插入注释保持原有语义，不属于新的持久化查询或导出能力
- Reader conversation profile 还拥有一条临时摘录区链路：选区浮层的 `Stick` action 只消费现有 atomic selection Markdown export，将内容在当前页面生命周期内渲染为 sanitized Markdown block；Sticky block 保存在 `ReaderPanel` 实例内存状态中，翻页和关闭/重开 Reader 时保持不变，只有页面刷新或 content runtime 重新初始化才允许丢失。block 自身不限高且不使用卡片外框，左侧只保留拖拽与删除两枚纵向操作按钮。该链路不进入 bookmark-preview profile，不写入 background/storage，也不改变 Reader 内容采集、导出、书签、发送或注释合同。宽屏时 Sticky 是左侧 rail，宽度可拖拽且最大 clamp 到 Reader body 宽度的 2/3；窄屏时只允许作为 Reader 内部 drawer 覆盖，不形成三栏布局；展开入口位于 Reader footer 左侧 action cluster 前。
- Reader 不再新增专用图表渲染扩展链路；需要展示图表时保持 fenced code 源码，避免把重型渲染库重新带入 content runtime 或额外 overlay 生命周期
- Reader reading position is a page-lifecycle memory state: `ReaderPanel` stores normalized `.reader-body` progress by `profile + platform + stable item identity`, restores it after item rendering and replacement, and keeps official, detached, and bookmark-preview profiles isolated. It is intentionally not written to background/storage and is discarded with page refresh or content-runtime reinitialization; explicit locate/annotation focus remains authoritative over an automatic restore.
- 公式点击复制与单公式 PNG/SVG/MathML hover 动作由 `FormulaAssetHoverController` 统一承载，运行时消费 `formula` settings、`platforms` settings 与 build-time target surface policy 做 gating；hover 动作默认全部关闭，既有 `formula.assetActions` 选择继续保留。ChatGPT 与 Gemini/Claude/DeepSeek 仍通过各自现有公式识别入口取得 source 与 display mode，但资产链路必须把来源区分为 authoritative TeX 与 `dom-only`，不能把平台文本、`outerHTML` 或 heuristic source 冒充 TeX。authoritative TeX 进入共用 `export-renderer.html`：MathJax 生成一次 standalone SVG，SVG 直接交付，PNG 从同一 SVG 等比栅格化，MathML 由同一 renderer 输出，并显式带入页面前景色、字号和 display mode。`dom-only` 只允许通过唯一 DOM compatibility adapter 生成 PNG；SVG/MathML 稳定返回 `SOURCE_UNAVAILABLE`，不得输出错误资产。公式 PNG 保持完整单图，极端尺寸允许低于 1x 等比缩放，SVG 始终保留无损出口。Toolbar Copy Markdown、Reader Copy、Reader 选区源码复制、Detached Reader copy、消息书签 Markdown copy 与 Save Messages Markdown 下载仍只在源码出口按 `formula.markdownCopyFormulaFormat` 重写 wrapper，不改变 Reader canonical Markdown 或消息 PNG 语义。
- `MathClickHandler` 同时拥有 bounded content-root discovery 与公式节点监听，并只建立一个 document-level `MutationObserver`；ChatGPT 和 formula-only runtime 只注册 root + selector，不得再借用 toolbar 注入回调或建立第二条 observer/discovery pipeline。新增节点先按已启用容器过滤，再通过单次合并 selector 扫描公式候选；重复 enable 不得重扫，公式交互 gate 未变化的 settings update 不得 teardown/re-enable。真正离开文档的 message 必须释放公式 listener 与容器引用，同页 reparent 的 message 则继续保持公式交互。
- Reader shell chrome 与正文排版都继续由 tokenized panel/template contract 持有，不再额外接入开源 Markdown 主题 preset
- Reader 与管理面板的 fullscreen 切换属于 surface state change，不复用 centered panel 的 open/close transform；fullscreen panel 只保留更轻的 fade-style motion。管理面板改变窗口尺寸前会结束尚未完成的 opening motion，关闭期间不再切换全屏状态

### Image Export Renderer

- 直接 PDF、PDF 草稿、Copy PNG 和 Save PNG 共用文档准备入口。它负责选取、正文投影、标签和图片资源的释放；PDF 与 PNG 直接渲染 `ExportDocumentV1` section。Markdown 文本和二进制附件共用 Blob 下载驱动。
- 当前保留三个用户入口：当前消息 Copy PNG、Save Messages PNG、单公式 PNG/SVG/MathML；语义输入只有 fresh `ReaderItem[] -> ChatTurn[] -> ExportDocumentV1` 与公式 source 两类。Markdown 文件导出、PDF 交付、Reader 展示和现有宽度/倍率 settings schema 不变。
- 当前消息 Copy PNG 与 Save Messages PNG 都先构建 `ExportDocumentV1`，再由 `message-card-v1` 生成闭合 HTML/CSS，最终统一进入 content-side `renderPngBlob()`。调用方不传 renderer function，clipboard/download 仍留在 content driver。
- 消息栅格化不复制 ChatGPT 宿主计算样式；导出 profile 自持 Markdown、highlight、KaTeX 和静态图片规则。PNG 会移除不可见 MathML 树、将超宽 display formula 等比收敛、让代码与表格在配置宽度内换行，避免滚动条和横向裁切。
- 超过 2,000 CSS px 或节点、复杂节点、文本预算时，renderer 按 message section 与 `.reader-markdown` 顶层 block 分组调用 `html-to-image`，每个分段之间主动 yield，并恢复多段进度；最终使用一个安全倍率下的 stitched Canvas 编码为一张 PNG。倍率按 16,384 单边与 24,000,000 pixels 的保守预算自动降低，优先稳定产出。
- authoritative TeX 公式 SVG/PNG/MathML 由 lazy `export-renderer.html`、私有 `MessageChannel` 与 bounded cache 处理。`dom-only` 公式 PNG 使用 content-side compatibility adapter。发布版渲染宿主只接收公式任务，旧带状消息 PNG 实验及 Worker 由图像基准命令在临时目录构建。

### ChatGPT Directory And Stepper

- ChatGPT right-side directory rail 仅在首次安装且缺少设置记录时默认开启；现有用户不会因升级被开启。content runtime 会创建 `ChatGPTDirectoryController`，实际显示由 `chatgptDirectory.enabled` 与 perf kill switch 控制。
- `ChatGPTDirectoryController` / `ChatGPTDirectoryRail` 必须继续共享 active position、round discovery 与 `navigateChatGPTDirectoryTarget(...)`，不得新增第二套定位模型。
- Directory 点击在当前 Surface 中按 turn/assistant identity 重新读取 ordinal，避免历史补齐后、rail 延迟重绘前的旧序号误拒绝。仅 `directory` / `stepper` 来源允许在其他 round 缺少 user identity 时定位目标自身的唯一 typed host slot；按序号校准仍要求完整身份，Reader / Bookmark 与未标记来源保持原有校验和滚动行为。
- Directory / Stepper 向旧消息寻址并到达当前滚动顶部时，最多等待 1.2 秒供 ChatGPT 补载历史；期间仍只依靠已有 Surface 更新和短暂定时复查，不引入额外内容发现或网络请求。等待无进展即按原失败结果结束，Reader / Bookmark 保持原有边界行为。
- Directory rail 必须把 `window.innerWidth - document.documentElement.clientWidth` 测得的 classic scrollbar 宽度与 `chatgptDirectory.rightInsetPx` 用户边距相加后作为 right offset；默认用户边距为 0px，用于在 overlay scrollbar 或浏览器滚动条视觉入侵时手动兜底。该设置只调整 rail/preview 的右侧定位，不改变条目长度、目录发现、active following 或导航模型。
  - 右下角 page-control cluster 由独立 `ChatGPTMessageStepperController` 持有，不属于 directory rail；它承载管理面板入口、当前页面收藏、独立阅读器、Prompts 和 Input Enhancement；刷新消息目录和 Previous/Next DOM 控件复用同一 controller 并依次停靠在右下角品牌按钮上方。管理面板入口使用 AI-MarkDone 品牌 Logo、固定在页面底部，并替代 ChatGPT header 注入入口；刷新消息目录按钮和默认开启的会话入页补载共用空 `?message=` 兼容入口，不保证当前宿主提供旧官方导航骨架，不启动全量 DOM discovery；页面收藏与消息书签的其他安全边界保持不变。`chatgptBehavior.showPageBookmarkControl` 只控制页面收藏按钮；`chatgptBehavior.showDetachedReaderControl` 只控制 Split View；`chatgptBehavior.showPromptControl` 只控制 Prompts；`chatgptBehavior.showMessageStepper` 只控制右下角 Previous/Next 按钮显示，设置入口位于 Buttons 的 Directory 分组；`chatgptBehavior.enableArrowKeyMessageNavigation` 只控制左右方向键监听。
- Rail hover preview 与 accordion 的历史约束保留：只能更新 UI 层缓存和邻近 marker 状态，preview 内容从 rail 内轮次缓存读取，preview 位置保持固定 page-root surface，避免 hover 期间触发 layout measurement 或 portal style 重写。
- 浏览器 viewport 宽度变化超过 8px 时，页面级 resize suspend 会立即保护 action-row message toolbar chrome，并临时隐藏 directory rail、directory preview 与 lower-right message stepper；停止 resize 1 秒后恢复。

### ChatGPT Send Position Restore

- 2026-09-27：同时支持普通滚动和 `column-reverse` 的负 `scrollTop`。反向布局以 0 为底部；恢复位置交由浏览器按实际滚动范围限制，不再强制非负。沿用原有锚点和有限恢复生命周期。

- 该能力属于 ChatGPT-only UI/page-behavior 层，设置为 `chatgptBehavior.restorePositionAfterSend`，默认开启。
- 发送前 arm 的入口为官方 composer 的 Enter / send-button pointerdown、click / form submit，输入增强发送前的显式事件，以及 AI-MarkDone `SendPopover` 在调用 `sendText()` 前派发的同一 arm event。pointerdown 和输入增强 arm 均先于焦点变化；同一滚动根的后续发送信号保留最初的采样，不重启计时。
- controller 只在 armed 后挂 MutationObserver、scroll listener 与 rAF schedule。锚点仍连接、属于原滚动容器且具有非零布局高度时按其当前 top 差值恢复视觉位置，包括零差值，以尊重浏览器已完成的水合补偿；锚点不存在或不满足这些几何条件时 fallback：普通布局使用 saved `scrollTop`，反向布局使用 savedTop - (currentScrollableExtent - savedScrollableExtent)，补偿新回复造成的负坐标范围变化。
- 用户主动滚动、触摸、非发送指针/键盘交互、官方滚到底部、Reader locate、Bookmark Go 或原有 90 秒超时都会 release；成功恢复不消耗固定次数预算。已显式 arm 的输入增强 synthetic Enter 保留该会话。该链路只使用短生命周期 observer / rAF 恢复阅读位置，不读取消息正文，也不触发 snapshot。

### Style system

当前 token 与 appearance 链路是：

1. `src/style/reference-tokens.ts` 生成 light/dark Reference token；`src/style/system-tokens.ts` 映射产品语义并应用全局 override；`src/style/public-tokens.ts` 单独暴露组件可消费的 Public alias；`src/style/tokens.ts` 负责三层组合。
2. `UserThemeOverrides` 只包含 `accentColor` 与 `baseFontScale`。Reader content width 与 Reader body font size 由 Reader state 和 Reader family CSS 持有，不进入全局 appearance。
3. `src/style/appearance.ts` 把 theme 与归一化 overrides 固化为带 fingerprint 的不可变 `AppearanceSnapshot`；content runtime 在生成首个 snapshot 前完成主题探测，避免暗色启动先广播浅色。formula-only runtime 通过可销毁的 `ThemeManager` 与 settings 订阅保持同步；detached Reader 通过 `SettingsClient` 实时回流 locale/appearance，同时保留 session theme。三条 runtime 都只在 fingerprint 改变时向已创建 Surface 广播一次 `setAppearance(snapshot)`，并在销毁时解除 observer、media-query 与 storage listener。
4. `src/style/appearanceScope.ts` 统一 page、ShadowRoot 与 light-DOM portal 三类 scope。page CSS 只有 base-light 与 dark override；ShadowRoot 对相同 `id + cssText` 共享 constructed stylesheet，能力不可用时由 `src/style/shadow.ts` 回退为 root-local `<style>`，adoption 失败且尚无消费者的 shared cache entry 会立即释放；light-DOM portal 使用唯一 host/selector 和同一套 Public token 输出。
5. `src/style/pageTokens.ts` 通过 page `AppearanceScope` 保留 `ensurePageTokens()` 合同；Message Toolbar、Directory preview 和 lower-right controls 分别使用 ShadowRoot 或 light-DOM scope，不再自行拼接另一套 token CSS。

当前 Surface/runtime ownership 是：

- `src/ui/content/components/SurfaceRuntime.ts` 定义 `panel`、`modal`、`anchored`、`inline` profile，以及 `ResponsiveProfile`、`SurfaceMotionProfile` 和 `SurfaceSession`。session 组合 appearance/locale binding、focus、Escape、outside dismiss、positioner、open/close/reduced-motion timing 与 destroy；CSS 与 JS close timing 由同一个 motion profile 驱动。
- `OverlaySession` 是 modal/panel 路径的共享 adapter，继续组合 `OverlaySurfaceHost + ModalHost`；结构 CSS 在 host mount 时写入一次，后续 appearance/locale/内容更新不重复生成同一结构样式。Bookmarks、Reader、Bookmark Save、Save Messages、workflow dialogs 不建立第二套 overlay stack。
- Formula Composer Assistant、Prompt autocomplete/manager、SendPopover 与 Reader annotation/template settings 复用 anchored `SurfaceSession`。Toolbar hover portal 是明确的 transform-owned geometry 例外，保留已验证的手动 pointer boundary 与 resize/scroll teardown；host selector、caret rect、rail geometry 等站点差异仍由 adapter 或 family geometry owner 提供。
- `tests/support/uiSurfaceCoverage.ts` 是 `docs/design.md` catalog 的可执行镜像：每个用户可见 Surface 都登记 owner、production entry、profile、DOM scope、lifecycle owner、responsive contract、Chrome/Firefox 目标、真实 trigger test 与 tracked real-module fixture；family coverage 必须说明通过哪个真实 owner 触发。
- `tests/support/uiStyleInventory.ts` 自动发现 shipped style source。token graph gate 阻止未定义引用、重复 non-isolated owner、循环、未消费 Public alias 与不可达的 foundation token；family token 由显式 registry 限定定义 owner 和消费者。style-value gate 同时检查 raw color、spacing、radius、shadow、z-index、motion 与非 print `!important`，静态 popup/export 例外按精确 signature、owner 与理由登记。
- unsupported-page popup 是静态 extension document；Detached Reader 复用同一 `ReaderPanel` family 但拥有独立 extension-page runtime；隐藏的 export/formula renderer 是渲染基础设施，不进入产品 Surface catalog。

当前长链职责拆分是：

- Prompt：`PromptWorkflow` 持有数据/模式状态，`PromptGeometryAdapter` 持有 caret/anchor 定位，`PromptSurfaceRenderer` 持有 DOM 渲染，`ChatGPTPromptAutocompleteController` 只做 orchestration。
- Reader：`ReaderWorkflow` 持有 profile/workflow state，`ReaderViewModel` 构造展示模型，`ReaderRendering` 负责渲染，`ReaderHostAdapter` 隔离 window/document/browser 行为，`ReaderPanel` 编排这些模块并继续实现 `ReaderPanelPort`。
- Bookmarks：`BookmarksPanelTabWorkflow` 与 `BookmarksCloudBackupWorkflow` 持有相应流程，`bookmarksWorkspaceResponsiveCss` 持有 family responsive contract；`BookmarksPanel` 保留 shell、overlay、tab orchestration 与 snapshot wiring。
- Bookmarks 的 phone contract 不复用桌面 overlay geometry：工具栏从 leading edge 换行，类型、标题、日期按可用宽度堆叠，行操作只在选中、hover 或 keyboard focus 后进入独立操作行；不得用绝对定位操作组覆盖 bookmark metadata，也不得通过隐藏操作来解决窄屏碰撞。
- Markdown display CSS 的唯一 owner 是 `src/services/renderer/markdownTheme.ts`。生产中不存在并行的 UI compatibility shim。
- production-dead `SendModal`、generic `Tabs`、no-op Markdown enhancer、空 `BookmarksOverlaySession` 与重绘型 Panel Studio 均已删除；Reader Send 只走 `SendController + SendPopover`。

**ChatGPT page annotation boundary（2026-08）**

- `ChatGPTPageAnnotationController` 是 ChatGPT-only 页面级注释入口，复用 `ContentSurfaceAdapter → SurfaceProjection` 的 canonical Markdown（与局部复制共享 `buildPageMarkdownSelectionSnapshot`，严格同源），并通过 `PageAnnotationStore` + `readerAnnotationsClient` 与 Reader 注释共用同一 `storage.local` bundle 与始终保存语义。
- 页面选区工具条复用原 page annotation overlay。复制与注释保留源码规则；高亮复用相同的 selection owner 和 verified message identity，通过共享 `highlightSelection` / `highlightRecord` 保存支持的选中部分。资格检查找到支持文字/完整可靠公式即可结束，不因后续不支持块或捕获片段上限隐藏色块；点击后才完整捕获，超限/歧义明确失败而不截断。部分行内代码作为文字，半个公式跳过；可靠完整公式始终保存源码锚点，混入特殊块不改变资格。装饰图标、代码块及外壳、编辑器、图表、图片和不透明富块跳过；host 边界仍由 adapter 的既有 rich-block 分类提供，不抓取资产。工具条按实际按钮宽度定位；注释框仍复用 `ReaderCommentPopover`。
- 注入节点带 `AIMD_CONVERSATION_SURFACE_CONSUMER_ATTRIBUTE`，由 `contentSource`/`materialization` 订阅 + rAF 节流 resize 对账重建，不新增全局 MutationObserver；重锚经 domRange→textPosition→textQuote 回退，`unanchored` 记录不静默误绑。
- 注释与高亮矩形以 per-message 零高度 host 就地绘制，随页面滚动；高亮按会话/助手消息分配到已挂载 root。引用等宿主控件的矩形不参与正文高亮；有标记的 root 由单个 `ResizeObserver` 在重排时触发合帧重测。右侧窄色块与注释按钮共用避让槽位，空间不足时不覆盖正文；点击色块会突出对应高亮，并通过现有高亮存储接口改色或删除。颜色先按更新时间覆盖，再与文字合成（浅色 multiply、深色 screen）。同一 materialization/布局版本不重复解析，未挂载消息不扫描正文；Reader 沿用自己的选区入口和重绘生命周期。
- 当前会话有注释且注释功能启用时，输入框注释入口挂在官方加号按钮旁，兼容旧 `composer-plus-btn` 与新版 `data-composer-navigation-target="add-context"`；没有注释时隐藏。注释弹窗支持逐条操作、勾选和筛选结果全选。删除要求确认并校验会话和版本。插入只追加到当前草稿，“插入并删除”还需验证写入成功。
- 高亮读写失败沿用统一运行时错误提示；扩展更新后旧页面的内容脚本失去连接时，提示用户刷新当前页面，不自动刷新或重放写入。
  - 普通页面选区由唯一 `ChatGPTPageSelectionCoordinator` 持有一个 `document.selectionchange` listener 与一个 selection rAF；Atomic Selection 与 Page Annotation 只订阅同一轻量 frame。`ContentSurfaceAdapter.locateSelection()` 只验证 Range、message/root 与 revision，不调用 `Range.toString()`、公式全树扫描或 Markdown projection；`materializeSelection()` 仍保留原有 `SurfaceProjection` 证据链，但只在明确的 Copy/Annotation 动作中调用。`PageMarkdownSelectionResolver` 按 selection revision 复用一次 materialization/projection，collapse、跨消息、断开 root、stale token 与关闭时立即丢弃 DOM/Range 引用。页面注释复用已挂载 message→content-root 映射，Reader 内容重新渲染只执行一次持久 anchor pass；selection 变化只更新 transient layer。
- Reader 的 selectionchange 只执行单 rAF 的视觉 pass，持久注释层与瞬时选区层分离；Markdown/export 只在 Copy/Annotation/Stick 等明确动作中生成。页面注释 overlay 仅在功能启用时创建，关闭后解绑 selection/pointer 订阅并清理 anchor/Range cache。Toolbar 使用 frame-local `ChatGptToolbarFrameIndex`，Directory/Stepper 共享 `ChatGPTActivePositionTracker`，二者均为可丢弃的派生缓存而非新的内容 SSOT。
- 公式交互采用根级事件委托与引用计数 tooltip delegate，不建立公式级 listener、公式 MutationObserver 或初始全树扫描；Composer Editing 与 Prompt Autocomplete 共享一个 binding source 与合帧 observer。上述消费者改造不改变 Bridge、PageIndex、HostMonitor、Repository、ConversationSurface、content token 或 discovery admission。

---

## 5. 历史文档边界

- `docs/antigravity/*` 仍是活跃文档路径的一部分，但它表示历史命名空间，不代表当前依赖任何旧工具链
- 已归档或较老的架构描述可能保留当时的目录或实现形态；当前事实以本文件和实际代码路径为准
- 文档体系已经迁移到 `AGENTS.md` + `.codex/*` + `docs/*`，旧规范目录不再是活跃规范来源

---

## 6. 与其它文档的边界

- 想看目标架构：读 `docs/architecture/BLUEPRINT.md`
- 想看依赖方向：读 `docs/architecture/DEPENDENCY_RULES.md`
- 想看 runtime 协议：读 `docs/architecture/RUNTIME_PROTOCOL.md`
- 想看全 UI 收敛的阶段历史与 Phase 7 closeout：读 `docs/refactor/UI_SYSTEM_REFACTOR_PLAN.md`
- 想看更早的通用重构 checklist：读 `docs/refactor/REFACTOR_CHECKLIST.md`

### Consumer consistency fixes (2026-09)

- Directory preview and expanded labels use the same text resolver. When the round signature changes, the preview action toolbar is rebuilt alongside its text; an unchanged ordinal cannot retain an old message action.
- Message bookmark writes revalidate document/route, unique exact message ID, prompt and body after asynchronous work. The current canonical ordinal may change when older history is admitted and is re-read before status interpretation and writing. An unrelated content-token update is accepted only when the selected content still matches; missing/ambiguous canonical identity, changed selected content and route changes fail closed. Discovery, partial-history admission and storage schemas are unchanged.
- Page annotations and all conversation Reader entrypoints share the annotation document projection, including the DOM-local Reader fallback. Subscription and late-read rules, persistence opt-in, and view-local anchor state follow ADR-0006. Page insertion appends without sending; the composer annotation manager also provides an explicit insert-and-delete action that removes only the captured current-conversation records after successful insertion, with revision-checked failures retained.
- Passage anchors validate captured context before accepting old DOM paths or text offsets. Quote fallback keeps selected text literal, ignores rendering-only whitespace in surrounding context across page/Reader projections, and requires a unique match. Missing/ambiguous anchors remain unanchored. Page passage reveal uses relative scrolling so negative column-reverse scroll positions are preserved; stored ordinals do not override exact assistant identity.

### 高亮与资料库投影（2026-09-12）

- `contracts/highlights.ts` 定义独立记录；`handlers/highlights.ts` 复用 storage port 和后台串行队列，以每会话 bundle 保存，CRUD 校验修订，损坏 bundle 不被空值覆盖。`highlightsClient` 验证成功 payload。
- 2026-10-15：锚点比较按字段值而非 JSON 键顺序，兼容 Chrome storage 往返。新混合高亮可在原记录内保存 1–128 个 `fragments`；每段保存引用与上下文，在过滤特殊块和空白后的同消息文字轴唯一匹配，绘制只使用恢复后的文字节点矩形。任一段失配/歧义则不猜位置，记录仍保留。旧记录、注释与书签格式无迁移；Library/Drive 保留可选字段。页面 anchor cache 保存所有文字 Range，并在 materialization 变化时使分段缓存失效。没有第二套内容池、Observer、存储 owner 或复制链路。实现与验收见 [高亮记录](../plans/2026-10-15-highlight-selection.md)。
- 同日的 supported-subset 补充：`fragments[].formula?` 保存可靠 TeX 与 display 标志，复用原公式可见覆盖证明，仅完整选择才进入保存；恢复需要源码、模式和相邻正文唯一匹配，不靠字形文本或公式序号猜测。文字轴仍排除公式，旧文字段不因新能力改变。公式采用整单元矩形，文字继续按叶节点范围绘制，页面缓存同时保留并失效化两者。普通无公式文字保留原路径，复制与注释不改资格规则。
- `ui/content/highlights/HighlightSession.ts` 是视图内存投影，拥有加载代次与 storage 订阅；其位置属于 UI，服务层不依赖 runtime client。页面和 Reader 复用已有 selection / commentAnchoring，存储协议与注释不混用。
- `LibraryMarksView` 按类型加载原数据，合并原页面/Reader 内存注释。书签仍由原 controller/service 处理；书签、注释、高亮以类型、会话身份和记录 ID 区分，不写 aggregate library。
- 组织目录读取与原始资料读取并行且独立处理失败；目录不可用时保留来源资料及已读名称，回到全部范围并暂停目录写入。按网页缓存一次展示标题解析，单次列表投影不为每条标记重复查询宿主标题。`SettingsCatalog` 的分类激活显式请求 shell 切回设置内容，不能只更新选中样式。
- `MarkFolderNavigation` 管理独立的 `aimd:mark_library:catalog:v1` 组织目录：高亮和注释共用稳定 folder ID、自定义对话名称及整段对话归属；不保存条目副本，不修改书签文件夹或原标记包。`LibraryMarksView` 以 document key 生成可重建的对话折叠列表，对话每页 20 个，展开正文最多 20 条，文件夹树窗口最多 40 行。对话级批量移动仅修改目录；条目级删除、改色仍复用既有修订接口。
- `MessageMetadataSource` 是独立只读接口。bridge 仅从已捕获图缓存建立消息时间索引；读取不触发 fetch。现有内容快照、发现、定位协议不变。

### Shared interaction preferences (2026-09-27)

`reader.selectionToolbar` is the single Copy/Annotation/Highlight visibility snapshot consumed by page annotations and both Reader runtimes through their existing Reader settings paths. `chatgptBehavior.pinnedPageControls` and `showInputEnhancementControl` govern the lower-right controls. Pin selection is edited and saved through the Settings surface; the drawer only consumes the preference. Input Enhancement popover writes go through the existing SettingsClient/background category authority. Composer preview asset actions call the existing lazy formula façade; no startup renderer import, new background message, or DOM screenshot export path is added. Settings search reparents existing controls into labeled subgroups without duplicating their state.

The 2026-09-28 content-cleanup addition preserves `assistantSourceMarkdown` when the captured Markdown differs from the established normalized `assistantMarkdown`. Graph-backed and host-rendered ChatGPT capture both populate this optional source. Existing snapshot consumers keep receiving the default-cleaned body; Reader items and detached Reader sessions additionally carry source content for non-default output projection. `content` is the shared persisted preference category (`preserveLinks: false`, `includeCodeBlocks: true`). Reader display, whole-message Markdown copy, and Save Messages Markdown/PDF/PNG export use one content projection, while explicit selection copy, bookmarks, annotations, and content identity keep their existing contracts. Default projection returns the existing body without reparsing. Reader-only controls live under the Reader header gear as an anchored list; global Settings owns cross-surface content rules and no longer duplicates Reader-only rows.


### Buttons settings and portable configuration (2026-09-30)

- `behavior.messageControls`, `pinnedMessageControls`, `showMessageTimestamp` and `showCopyPng` extend the v5 preference schema. `showSaveMessages` remains a compatible export gate; the Message Export row updates both export visibility fields. Page controls add an independent refresh visibility preference. The composer Input enhancement entry is removed; its editing capability is retained. The annotation entry appears automatically when page annotations are enabled and current-conversation annotations exist; there is no independent entry-visibility preference. Disabling a control never deletes its pin or user content.
- Primary message action nodes move between the pinned strip and expanded drawer, keeping one node/listener per action. Copy owns one hover portal: Copy PNG above and Question + reply below, with independent visibility switches that follow Copy visibility. Secondary actions do not create standalone toolbar or Pin entries; old secondary pin preferences remain stored. Settings previews reuse this layout without instantiating host discovery/navigation controllers. Question + reply copy uses the clicked assistant's canonical user identity or an explicitly real local pairing, refuses incomplete pairs, preserves question text, and applies output cleanup/formula formatting only to the reply.
- `formula.assetActions` and `formula.composerAssetActions` remain separate snapshots: old reply defaults stay off and composer defaults stay on. Runtime updates refresh mounted controls through existing subscriptions. The automatic annotation entry retains the shared, reference-counted composer layout mount; the retired Input Enhancement entry no longer mounts a button.
- Composer preview work uses a latest-only pipeline with one active and one pending request, an in-memory LRU capped at 16 assets/2 MiB, and immediate input-generation invalidation. Unchanged caret movement only repositions the surface; completion selection patches classes/ARIA without replacing its SVG. Font size participates in rendering/cache identity. SVG exports reuse the clicked prepared asset, while PNG shares the bounded MathJax SVG cache in the existing renderer; export jobs retain the existing queue and result cache. Closing/disposal cancels pending work and suppresses stale results.
- `portableSettings` is a strict field whitelist of bounded booleans, numbers, enums and known action IDs. Free-form templates, Prompts, tokens, account/confirmation fields and content are excluded. `settingsTransfer` produces an opaque SHA-256 comparison fingerprint; raw current settings never become an import preview payload.
- Files support forward upgrade only; newer exporter/format versions and unknown fields reject the entire file. Future stored schemas are protected from read/write/reset normalization. New settings controls depend on `settings:getAll` capabilities and show a reload notice for missing or mismatched runtime versions.
- Background exports/previews/recovery reads are read-only. Import serializes on the existing settings write queue, checks the preview fingerprint and selected categories, applies present whitelisted fields, checks native sync quota where available, saves one portable pre-import recovery point to `aimd:settings:recovery:v1`, writes only `app_settings`, then verifies read-back. Native storage errors stop the operation; an ambiguous completion never triggers automatic replay or destructive rollback. Bookmark, annotation, highlight, Prompt Library and provider credential records are not read or written by settings transfer.

The 2026-09-30 interaction correction keeps a completed composer formula active at the closing-delimiter boundary and refreshes prefilled formulas on focus. Other Markdown math callers retain content-only boundaries. Directory viewport scans discard zero-size host markers and fall back to real message anchors when needed. A changed rail order follows the already-published active position after rows become visible; content-only redraws keep the existing list scroll/focus contract. The navigation dock owns its viewport-bottom geometry independently from the centered list, without introducing a second active-position or navigation owner.

The custom accent preference remains `appearance.accentColor`, now accepting validated six-digit hex. Nine presets include adaptive blue and teal. Classic blue and Lilac remain valid as custom colors. Settings → Data has separate configuration-file, Library-preference, cloud-backup and local-backup cards. Retired composer-entry fields remain accepted for old settings files but are excluded from new exports and ignored during import; runtime visibility no longer consumes them. No content storage schema changes.

### Rolling hydration and admission (2026-10-01)

The Repository keeps GET order separate from its projection. Only jointly observed slots establish precedence. The private order helper validates cycles, compacts redundant edges within proven chains and places bodies relative to shared source identities. A disconnected window can use the normal or reverse scroll root for provisional placement. A later compatible GET or shared window can correct the guess without replacing DOM text. See [ADR-0035](../adr/ADR-0035-conversation-order.md).

PageIndex observes local generation state on the existing observer. A matching document, last slot and user can mark a new tail even when the reader is away from the bottom. A global stop control alone cannot. The Repository may release an uncompiled optimistic ID on matching evidence while reserving the prompt. A regenerated historical answer retains its original position. Streaming work waits for completion even when an old action row is still mounted.

The existing PageIndex structure/identity boundary records topology immediately; body work retains its bounded page-level coalescing. Native search-unit assistant-only messages enter under one exact assistant ID and the existing completion guard; a missing Prompt stays nullable and may hydrate later. The placement hint is sampled once per batch before asynchronous compilation and adds no state, listener or lifecycle. `admitHostBatch` returns admitted assistant IDs and a rejection reason; compatibility `ingestHostBatch` still returns Content State V1. Only acknowledged complete pairs enter remount-skip bookkeeping; rejected IDs remain dirty for a real host/lifecycle wake, with no self-retry or new acquisition path. A changed connected assistant owner invalidates only its own in-flight clone. Window-local fallback-turn-* search keys never become semantic IDs; stable message identity prevents collisions after window rebasing. Both source and host input validate the full proposed V1 projection before changing private state, so rejected publication cannot be acknowledged as capture. Optional `admissionRejections` diagnostics contain reason counts only. Empty topology stays private, unmount never removes obtained content, and current `partial/get` status does not claim complete history or exact order for a provisionally placed run.

Identity is layered: conversation/document scope contains an assistant-ID keyed body; user ID validates or enriches its pair, and the exact containing owner supplies position evidence. If outer markers are temporary, the driver's unique exact contained assistant ID proves a logical slot; its contained user ID names that paired position when available. User-only provisional owners, empty placeholders and ambiguous multiple IDs remain unproven. Exact topology identity facts enter the existing Repository before body readiness, so marker continuity does not depend on compilation. The Repository stages owner aliases only for the same assistant and compatible user, preserves semantic turn ID/key, and keeps known Prompt text through empty/unmounted observations. Simultaneous competing owners and conflicting pairs reject without changing identity facts, aliases or content. Only tentative placement can be repaired by later evidence. Conflicting proven precedence rejects the batch. These are plain per-conversation pool data, cleared with Runtime disposal; no additional observer, cache of DOM nodes or discovery mechanism is added.


### Feature overview and workspace presentation (2026-10-02)

- `featureOverview.ts` is a read-only localized catalogue with stable group/item IDs. It supplies eight groups and 50 currently available user functions, with basic actions consolidated. Actual function names occupy the left table column; the right explains their purpose first, then lists the semantic entry, optional shortcut and necessary availability/saving note. `FeatureOverviewTabView` renders the existing `features` information tab, filters plain text, provides group jumps and routes related settings through the existing category navigation. It owns no content discovery, browser calls, storage writes or settings copy. Displayed terms follow `CONTEXT.md`; stored user prompts and custom templates are untouched.
- `BookmarksPanelShell` places the eight Settings categories and five information links in one `.settings-navigation-scroll`, with a divider before Feature overview, Changelog, FAQ, About the author and Feedback. Only Mappamory and Buy Me Coffee remain in the fixed featured footer. Information tabs and Settings keep the existing active-module, focus and node-reuse lifecycle.
- The shell embeds full screen immediately before Close in the panel's upper-right corner, without a separate title bar or footer. Hidden title metadata retains the existing dialog-label and workflow references; adjacent content headings or search fields reserve only the needed icon clearance. `data-fullscreen` changes the tokenized panel geometry within the current viewport; it does not call the browser Fullscreen API. `BookmarksPanel` retains the mode only while open and clears it in `finishHide`. Toggling preserves mounted tabs, category, search, selection and scroll state; no preference schema, runtime protocol, storage key or portable-file format changes.
- The catalogue records Directory's first-install default-on behavior and preserved existing settings, plus opt-in annotation saving, temporary excerpts and separate-reader dependencies. The original catalogue addition did not change defaults; the 2026-10-08 installation initializer applies only to a fresh installation with no stored settings record. Branch/regeneration discovery and delayed official action-bar admission remain separate concerns; the overview does not represent them as resolved. Browser acceptance evidence remains a separate task and cannot be inferred from the catalogue or component tests.
