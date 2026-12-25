# Current Test Gates

### Library search, selection and editing

- Open the panel from the page. Search near the end of a long question, reply, URL, note and highlight. Check narrow screens, text scaling, composition events and literal markup.
- Edit an annotation, filter, change folders and try Escape and a panel close. Cancel and discard separately. Repeat with a concurrent edit, a failed save and a confirmed save followed by a failed refresh.
- Exercise page and result selection, partial folder deselection, stale dialogs, concurrent folder changes and partial batch failure. Verify existing storage after safe merge with colliding legacy keys and distinct message IDs.

### Reader position and conversation search

- Exercise size and width through the Reader gear, then full screen, next and previous. Check a paragraph well below the fold, a tall block and the bottom of the reply. Verify the live body survives layout changes, an outside click still writes a Send draft back, and no action submits it.
- Test a deep outline jump and a replaced heading. Measure the number of live heading reads during scroll separately from elapsed time.
- Page through more than 200 search hits, then locate the second occurrence of a repeated term during a history update. Repeat with changed text, query, route and branch. Only the unchanged target may be revealed.

### Shared surfaces and activation (2026-12-12)

- Run `npx tsx scripts/harness-workspace-components.ts` in addition to the visual
  harness. Check the collapsed logo, high-contrast custom accents, keyboard
  focus on switches, short-window folder access and narrow information pages.
  Check the accent on all six Reader styles in both app themes at 125% UI size.
  Check keyboard focus on the Reader toggle and accessible names on the font
  stepper and width slider. The reading body retains its own font size.
- Switch from default blue to a preset, then to a custom HEX color and back
  through the real settings controls. Check the other open tab, page action,
  settings sidebar, popup and Reader. Test a late settings read and a forced
  theme while the host changes color. Keep a draft and text selection active.
- Open Send from the message toolbar before the first text-only answer joins the
  pool. Verify the same editor survives metadata completion. Exercise different
  messages, changed source, changed prompts and a different conversation.
- At 320px and large text, open both export menus from their triggers. Verify
  keyboard access to both ends, Escape, reopening, and prompt row hit targets.
- From the Library move dialog, create a folder with an IME, traverse the
  dialog in both directions, cancel and verify focus at each level. Check the
  same composition and focus rules for Rename, export format and search.
  Exercise search through both the shortcut and the collapsed drawer.
- Toggle theme repeatedly with several message toolbars mounted. Verify one
  token sheet per root, stable rule order and release on teardown. Repeat with
  constructed styles unavailable. During suspension, change unrelated settings
  and verify no host width or navigation styles return. Resume with a replaced
  composer and verify Prompt completion, formula preview and annotations.

### Runtime and build maintenance (2026-12-08)

- Disable and re-enable the ChatGPT platform setting in the same page. Verify listener teardown, fresh content edited while suspended, Directory and toolbar recovery, and terminal disposal with both normal and wrapped History methods. The existing legacy formula runtime remains independently covered.
- Send missing, mismatched and malformed responses through the browser action and detached Reader entrypoints. An incomplete ping cannot open the toolbar. A bad refresh cannot replace the last accepted Reader snapshot. Check Chrome callback errors and Firefox Promise-only tab creation separately.
- Check the actual generated Chrome and Firefox manifests and bridge bytes. Validate both lazy module graphs, callable facade exports, absence of benchmark-only artifacts, and the production layer imports with the TypeScript dependency test.

### Reliability regressions (2026-12-08)

- Click a real Directory entry, let the host move its question and reply above the viewport after the initial scroll, and verify the correction lands on the exact assistant message. Keep stale-route, wrong-identity, and user-cancellation checks.
- Use forward and backward native selections across nested renderers in one reply. Check pointer actions and keyboard copy, and invalidate selection evidence when the text or source revision changes without moving the range endpoints. Verify that a cross-message or editable selection remains host-owned.
- Paste several titled links into the themed ChatGPT editor through the normal event path. The extension must leave the links alone and still display tooltips on its own controls.
- Enter PDF export through both direct Save Messages and the Markdown draft. Verify inline, display, and chemistry math, including host print contexts that deny embedded fonts. Cover tables, emphasis, cancellation before the native dialog, and content on the final page of a long export.
- Exercise `\[...\]` matrix and boxed formulas plus `\(...\)` in prose and GFM tables through both PDF print triggers. Include original dollar-delimited math, escaped literals, link destinations, inline code, fenced code, and indented code. Use the native Chrome and Firefox PDF engines to check what the final pages display.

[Reliability audit and measured results](reports/2026-12-08-reliability-audit.md)

This document defines the **current executable test and verification gates** for day-to-day development. Use this file for what we must run now, not for future-state testing architecture.

For upper-layer performance changes, measure work through normal user entrypoints. The regression tests cover these behaviors.

- Open Reader from the message toolbar and publish an append-only batch. Check the new count and navigation, and preserve the current body node, scroll position, page input draft, and pending render.
- Block the lazy feature import and close or supersede its pending presentation. Check that Reader, Bookmarks, and Save Messages respect the latest intent. An import can be shared across later opens. Review runtime disable and the extension-action Bookmarks entry separately.
- Publish irrelevant settings snapshots and then change a relevant setting. Check preview toolbar and directory update counts and confirm the requested display change takes effect.
- Send overlapping Prompt queries and manager refreshes, including failure and retry. Check the count of storage requests, newest matching suggestions, and dismissal. For all four message export formats, compare selection order, numbering, raw source indices, and archive asset paths while asserting that preparation skips unchecked turns.
- Edit a visible formula preview with normal input events. Consecutive edits should render the latest value once per scheduled update. Check cold-open scheduling, IME, caret exit and stale output. Measure input to changed SVG with the bundled renderer in Chromium separately from the controlled-clock test.
- Replace the formula renderer iframe with an empty `srcdoc` while it is loading. Verify that the connector transfers no port, uses the existing bounded reconnect, and shows a localized connection error. When an unmodified frame becomes available, select Retry and verify the current formula's SVG, source draft, caret and focus. Also cover malformed renderer output and stale retry controls after newer input or dismissal.
- For an installed Chrome preview failure seen during browser control, run the same conversation and extension with native input in a fresh tab before attaching page control. Record visible preview output, consecutive edits and the renderer package hash. Keep the native result separate from any iframe substitution introduced when control attaches.
- Use the Directory button to jump to an unmounted target that drifts during host hydration. A delayed check can verify the same aligned anchor after the last correction. Verify that a drifting or replaced anchor, cancellation, stale identity and the shared deadline still prevent success.
- Select and highlight text from Reader while the page's highlight view is subscribed. Check one list request for a shared storage notification, both visible projections, latest revisions and retry after a failed read.
- Enter the Library through the page controls and Settings. Check recovery from a known-not-sent folder list request, a cached empty folder index, stand-alone folders with an unreadable legacy index, and the distinct Refresh and Retry actions for invalidated content and malformed responses.

### Runtime performance and toolbar recovery (2026-11-12)

- Toolbar regression coverage enters through Surface/DOM lifecycle and actual
  buttons: a native action row directly under its verified turn, a connected
  toolbar moved outside its anchor, and a replaced body with a retained action
  row. Copy/Reader must use the current body. Multiple rows, separate same-ID
  owners, mixed native/legacy identities and contradictory scope identities are
  rejected; a verified research frame inside the same body remains supported.
- An optional word-count failure must not prevent later toolbars mounting.
  Locale completion preserves toolbar/button identity, focus and expansion;
  active tooltip text must not remain in the previous language. Unchanged
  canonical bodies reuse exact numeric counts, with bounded derived retention.
- Discovery count regressions cover exact internal digest reuse, parent-child
  indices, dirty-round slot lookup and batch streaming capture. Preserve mutable
  input validation, content-token values, order, admission receipts and retained
  page ownership. A streaming predicate is valid only in its synchronous batch.
- Page/Reader outline tests cover unchanged frames, changed active headings,
  disable/re-enable, same-root heading replacement, late geometry changes,
  source-order precedence, original docking/bottom boundaries and disposal.
  Directory bookmark updates must not reproject unchanged content, and new
  content tokens must still update displayed text and ordering.
- AnnotationPanel's transitive startup graph must exclude the Markdown renderer.
  Its real open/recolor/filter path preserves complete rich content, node/focus/
  scroll state, failed-render fallback and latest open/document intent. Search
  slices retain exact Unicode offsets, order and count caps; input, IME, content,
  route, close and dispose cancel obsolete work. A per-message parse remains
  atomic; do not misrepresent the slice budget as its worst-case latency.
- `npm run perf:chatgpt -- --runs=3` retains the legacy DOM-local fixture for
  comparable measurements. It does not exercise an obtained content pool or a
  visible reply outline. Also run
  `npm run perf:chatgpt -- --obtained=1 --runs=3`; this mode requires the actual
  Repository to become ready with every expected turn and a visible multi-heading
  outline before collecting wheel-scroll and settled geometry evidence. Use
  `--extension=/absolute/path/dist-chrome` to compare saved baseline artifacts.
  Both modes load the real extension against intercepted synthetic local HTML.
  Settled geometry is not proof of compositor synchronization or physical-device
  scrolling. Keep installed Chrome/Firefox acceptance separate.

### Content discovery and consumer alignment (2026-10-20)

- Enter through the actual Runtime: two obtained native replies, a streaming tail
  with a window placeholder or temporary stable ID, then final identity and
  completion. Source, Surface, navigation, Reader bookmark metadata and `readTurn`
  must publish the same third turn/document/token; regeneration replaces it once.
- Test retained modern owner/child remount and reject whole-owner reuse, wrong
  document/user/slot, duplicate ownership and late superseded work. Pending and
  GET-seeded identity replacements remain atomic; retired dirty IDs are cleared.
- Cover initial page promotion and reject canonical A→B and A→home→B old-DOM
  contamination. Later New Chat still requires actual host evidence.
- Real Toolbar Bookmark/Export paths must share canonical content and raw-link
  sidecars; pending reply copy remains read-only. Reader rich-only source changes
  refresh its asset while equal sidecars do not rebuild it.
- Automated and installed Chrome execution evidence is in
  [the repair record](../plans/2026-10-20-content-discovery-consumer-alignment.md).
- Final core: 340 files / 3116 tests passed; Chrome/Firefox builds and boundary
  checks passed. Nine existing workflow failures were reproduced at isolated
  HEAD, then corrected without relaxing expected interactions. Reader Escape
  must enter from its real header, close only the top nested surface, retain
  focus-return semantics and ignore composing events. Installed Chrome confirmed
  the exact new script, Directory 1→2→3 on real mathematical follow-ups, successful
  third-reply bookmark save/readback, Reader 3/3 and no dirty/admission/compiler
  rejections. Export selected the correct third reply. OS clipboard/file delivery
  probes are separately unverified; do not turn them into a successful asset
  delivery or full PDF/PNG acceptance claim.

### Configurable keyboard shortcuts (2026-10-19)

- Run `tests/unit/core/shortcuts/`, the settings migration/portable/service and
  background handler gates, and `tests/unit/ui/bookmarks/keyboardSettings*`.
  Preserve old copy/navigation choices, default and empty resets, disabled
  bindings, cross-platform conflicts, quotas and imported unsupported chords.
- Defaults use B/Y/R/H/N/P with platform-specific modifiers. Cover preservation
  of explicit overrides, empty and disabled choices when a new default conflicts;
  implicit defaults must not displace user bindings. Reset/re-enable checks compare
  both platforms' actual configured bindings, without converting a platform default
  into a portable override. Windows Shift+letter commands require a body selection;
  Alt+Shift composer commands yield to a matching host accesskey.
- Open manual candidates with automatic suggestions disabled through the real
  shortcut dispatcher. Cover empty/multiline drafts, middle carets, IME/selection
  refusal, title/trigger search and triggerless enabled records. Empty/load-error
  states stay visible and offer the separate library entry. Arrow keydown+keyup
  preserves row identity and scrolls only the candidate list; Escape returns the
  same draft/caret to the composer. Geometry must fit above or below the caret in
  short visual viewports and follow native Shadow DOM composer scrolling.
- Enter Settings through the real Panel and send the complete pointerdown,
  pointerup and click sequence. Cover recording, replacement, failed writes,
  the existing Retry button and retained candidates. Include focus changes,
  missing main-key keyup, modifier release, IME, Escape, Tab and teardown.
- Run `tests/unit/ui/content/shortcuts/ChatGPTShortcutController.test.ts`,
  page annotation/atomic selection and both runtime entry tests. Reader coverage
  includes `reader-highlight-selection`, `reader-panel.comment`,
  `reader-panel` integration and `readerPanel.navigation`. Use real physical
  `code` values, including shifted digits, and exercise the actual key trigger.
  Hidden toolbar controls must not disable selection commands; active editors,
  nested dialogs and separate classic/lazy module graphs must not double-handle.
- Installed Chrome MV3 and Firefox MV2 checks require loading the new build and
  reloading the source tab. Distinguish page selections, automatic-off/manual
  prompt invocation, settings persistence and detached Reader launch from the
  detached Reader keyboard matrix. A tool blocked from extension-origin pages
  does not establish that the detached keyboard matrix passed; retain the
  component and standalone-runtime evidence and name the remaining live gate.

### Library search input (2026-10-16)

- Enter through the actual Bookmarks view input listener in a connected Shadow
  Root. Selection clearing must synchronously redraw before query submission.
  Preserve English, Chinese composition input, clearing and the focused input.
- Reproducer failed before the fix for both English and Chinese. Focused View /
  Panel tests passed (2 files / 53 tests), followed by full core (334 / 2927) and
  Chrome/Firefox builds. Installed Chrome acceptance remains pending; the separate
  composer-renderer investigation must not be counted as resolved by these gates.
- [Investigation and acceptance record](../plans/2026-10-16-composer-preview-and-bookmark-search.md).

### Highlight persistence and mixed selections (2026-10-15)

- Supported-subset follow-up: test both partial-formula endpoints, partial inline
  code, complete source-bearing math with unsupported content, math-only supported
  subsets, whitespace-only selections and visible colors before capture limits.
  Real page/Reader trigger tests must verify the persisted subset. Oversized
  saves must not write truncated records. Cover TeX-based restoration across glyph
  changes, duplicate formula rejection, optional-field validation/backup and old
  text-only fragments. Copy regressions remain mandatory; its atom policy does
  not change with highlight admission. Follow-up verification passed 334 files /
  2924 full-core tests and default `release:verify`; the later increment's installed
  Chrome reload was not repeated. Details are tracked in the plan.

- Recolor through Chrome storage key reordering; retain identity, source selectors
  and revision conflicts. Optional fragments must validate and survive complete
  Library/Drive backup/restore without migrating existing marks.
- Enter through actual page and Reader selection swatches, including pointerdown
  before click. Cover table cells, prose around opaque blocks, decorative SVG,
  code wrapper labels, whitespace/wrapper changes, repeated quotes, missing text,
  cross-root selections and fragment limits. Restore text-node rectangles only;
  do not fill table/visual bounding boxes or connect omitted blocks.
- Keep Copy/annotation/formula suites separate and unchanged. Chrome acceptance
  must use the reloaded extension and verify new/existing marks, recolor, refresh,
  mixed text, skipped blocks and Reader restoration. Execution evidence belongs
  in [the highlight plan](../plans/2026-10-15-highlight-selection.md).
- Final automated evidence: 334 files / 2906 core tests, default smoke 8 / 63,
  concurrent acceptance 34 / 497, both builds and diff check passed. Installed
  Chrome acceptance also passed on the verified final script: recoloring,
  decorative icons, partial table text, skipped code/SVG, textual rich fallback,
  page/Reader round trip and six-mark fresh-page persistence. Evidence is tracked
  separately in the plan; never infer browser acceptance from automated gates.

### Installed Chrome and parallel-gate follow-up (2026-10-14)

- Installed navigation acceptance now includes an existing cross-conversation
  bookmark, a Directory target absent from DOM and a Reader target absent from
  DOM while the real page scroll lock is active. Match the loaded script hash,
  activated button/assistant identity, final geometry and top-level navigation
  events. Use fresh native AX/keyboard activation if rail hover moves the mouse
  target; never count a neighboring button click as target navigation success.
- Formula copy correctness uses controlled-clock compaction plus a real keyboard
  → host clipboard write → final extension write regression with a 65ms scan
  cost. Closed math avoids the generated subtree; budget exhaustion in actual
  source extraction still fails open and collapsed empty math remains unselected.
- Reader fallback keyboard tests must also delay the actual annotation initial
  focus until after the fallback action gains focus. Shared focus lifecycle
  respects the newer transient root, including Shadow DOM and IME composition,
  while retaining normal initial focus inside its own surface.
- Current evidence and gate results are in the
  [follow-up record](../plans/2026-10-14-message-navigation.md#installed-chrome-follow-up-2026-10-14).
- Final evidence: 7 / 105 focused, 333 / 2894 full core, default parallel
  `release:verify` (smoke 8 / 63, acceptance 34 / 497, both builds) and diff check
  passed. The loaded final Chrome content script hash was verified. Copy-button
  output and full-sequence event replay passed; the tool's copy-only synthetic
  shortcut and physical keyboard sign-off are recorded separately.

### Shared navigation regression (2026-10-14)

- Bookmarks, Directory, Stepper and both Readers must enter the same navigation
  port; missing ports fail safely without direct driver fallback or page refresh.
- Cover changed ordinals/provisional labels, duplicate/conflicting identity,
  detached/disconnected anchors, late hydration, document/projection changes,
  repeated clicks and user takeover. Source wait + hydration + alignment share
  one 15-second deadline; a hung executor cannot keep the request alive.
- Reader item identity must survive session cloning and update through real
  ReaderBinding on cached conversation replacement or page→canonical promotion,
  including unchanged message text/IDs. URL query cleanup alone must not redraw
  the body. Failure links cannot mix a captured document with another route URL.
- Pending bookmark restoration must wait for both route and source document,
  cancel on user input, consume terminal intents, preserve replacements and
  never restart after timeout on a later source revision.
- Safe `messageId` URL tests include current/legacy/project paths, stale query
  cleanup, synthetic/no-ID records and encoding; stored data/backup formats stay
  unchanged. Detached Reader document binding comes from saved session source,
  never a caller key. Only `located === true` means successful navigation.
- Real Directory/arrow/Reader/bookmark trigger tests must exercise failure and
  success. Reader locate failure keeps its unsaved comment and selection. Shared
  feedback stays actionable, keyboard reachable and within 320px viewports;
  link activation opens a new tab, not the current page.
- Run focused navigation suites, smoke, acceptance, full core with one worker,
  then both builds. Component browser replay and live host-link research do not
  prove installed-extension acceptance after source changes; record that boundary
  in [the implementation record](../plans/2026-10-14-message-navigation.md).
- Final frozen-source evidence: core 332 files / 2886 checks, smoke 8 / 63,
  single-worker acceptance 34 / 495 and both builds passed. The earlier default
  parallel acceptance attempt failed its existing large-formula copy case;
  its log and the serial rerun are retained separately. Do not report that
  default parallel release command as green or infer installed acceptance.

### Compact controls and feedback regression (2026-10-14)

- Check 24px page-control targets and 16px glyphs on the real controller and both
  expanded/collapsed Buttons previews. Keep drawer/pin/focus behavior; cover desktop,
  390px and 320px viewports, both locales/themes, and wait for entry animation to finish.
- Both Enter-to-newline entrypoints must show the inline Keyboard guidance without
  changing their settings write path. Keep text readable and surfaces within the viewport.
- Enter through Settings → Feedback to verify Chrome/Firefox email subjects, the
  original recipient, unchanged copy-email action and visible community/social cards.
  Unknown browser identity retains the generic subject; do not add conversation data.
- Latest evidence: 330 files / 2719 core checks, 63 final cleanup checks, 102 focused
  compact-control checks and both builds passed. The production-component replay
  covers both browser identities; Firefox identity is emulated, not a native run.
  Installed Chrome must be reloaded before claiming acceptance of this branch.

### Shared surface material upgrade (2026-10-08)

The same material owner must be exercised through Prompt manager/editor,
SaveMessages/Send, Reader Settings/template/picker/copy preview, backup settings/
snapshot/merge review, settings transfer and the static popup fixture. Keep the
existing token graph, style inventory, Reader architecture and real overlay trigger
tests. Popup packaging must emit its stylesheet from canonical page tokens and
materials. `uiModalGeometryOwnership` is part of smoke and acceptance and prevents
families from repeating shared viewport-gutter calculations. Unsafe popup accent
strings remain rejected. Reader and global Settings must
open the same component-owned template layout. Backup fixtures are preview-only.
Verify actual CSS viewport dimensions when browser zoom changes the capture size;
320/390 widths, short height, dark/Chinese, keyboard cancellation and reduced motion
cannot be inferred from screenshots at one desktop size. See the dated upgrade
plan for executed checks and installed-browser limits.

For long-term testing direction, see `docs/testing/TESTING_BLUEPRINT.md`.
For full manual regression, see `docs/testing/E2E_REGRESSION_GUIDE.md`.
For ChatGPT runtime performance work and historical bundle measurements, see `docs/testing/PERFORMANCE_GATES.md`.
For message PNG and formula asset export, see `docs/testing/IMAGE_EXPORT_GATES.md`.

---

## 1. Document Roles

- `CURRENT_TEST_GATES.md`
  - current required verification for active development
- `TESTING_BLUEPRINT.md`
  - long-lived testing architecture and extension rules
- `E2E_REGRESSION_GUIDE.md`
  - full manual regression checklist for release or major refactor
- `IMAGE_EXPORT_GATES.md`
  - executable image-export correctness, visual, budget, performance, bundle, and three-browser contract

### ChatGPT DOM content pool current override (2026-08-26)

The active gate follows [ADR-0024](../adr/ADR-0024-chatgpt-dom-authoritative-content-pool.md)
and [ADR-0030](../adr/ADR-0030-chatgpt-get-seed-dom-completion.md). Chrome and
Firefox first use the bounded 5.3 document-start bridge seed when available;
the normal DOM-only path remains `partial`, while a validated source seed is
`get`. The legacy explicit `?message=` fixture covers structural skeleton
detection, not a guarantee that the current host mounts that rail. It must not
start a whole-history slot sweep or force page scrolling.
Tests must prove the official action row is the readiness trigger, DOM is the
only assistant body authority, and one PageIndex observer plus one page-level
debounce drives the pool. Startup-existing and arbitrarily delayed action rows,
generation end, assistant-only first messages, append/update/idempotency,
virtualized unmount retention, SPA A→B→A pool restoration, and coalesced
`pageshow`/`resume`/visible recovery are mandatory. Formula click/copy and
PNG/SVG/MathML actions must work directly from mounted formula DOM even when
the containing message has not entered the Repository. Static/runtime gates
must reject active conversation network requests, credential access, polling,
retry ladders, per-message timers, second observers, second pools, and a
Settings discovery retry action. The 5.3 bridge must remain bounded to
website-owned same-origin JSON GET observation. A single-target Directory,
Stepper, Reader or bookmark navigation may use bounded materialization, but
page entry must not iterate persistent slots or call `scrollIntoView()` for
every message. Directory and same-page/cross-page bookmark restore must enter
the same navigation coordinator and target executor. Failure preserves a
partial or get pool; message bookmarks without a unique assistant ID never
fall back to a stored position, even with a complete snapshot.

---

## 2. Minimum Automated Gates

### ChatGPT retained-page switching

Keep the real Runtime/Adapter/Directory/MessageToolbar composition regression in
`chatgpt-directory-feedback.test.ts` alongside the lifecycle and PageIndex suites.
Fixtures must retain old `main` elements as connected siblings and switch only
the host activity attribute, including an empty new page, delayed body/action
rows, A→B→A restoration and single toolbar ownership. Route input must also be
tested with the original History method saved before Runtime initialization,
so the content script's own wrapper cannot mask host-world navigation gaps.
Zero/multiple active owners and nested marked owners must expose no cached-page refs; legacy single-main
fixtures, streaming isolation and scroll-root ownership remain covered.
Installed-browser acceptance must repeat sidebar switches after loading the
current build; JSDOM does not prove host app-shell behavior.
Navigation fixtures using fake adapters must dispose their shared PageIndex as
well as their Surface. Surface disposal does not own the Runtime/adapter index;
leaving it alive makes later large-page cases observe every prior fixture.

### ChatGPT rich content and asset lifetime

Run the shared compiler/sidecar/projection, current-message Copy/Copy PNG,
native lifecycle and Repository replacement suites together. Rich fixtures must
cover mixed/visual-only/assistant-only bodies, chart data, card outline isolation,
escaped labels, code literals, stale spans and delayed sibling action rows.
Required asset tests include hostile SVG/URL rejection, local SVG definitions,
zero resource fetch, aggregate capture budgets, fresh pixel captures, cache/lease
eviction, cancellation and exact live message ownership. The relay/client/Reader
session suites must reject wrong senders, forged source snapshots, wrong block
versions, oversized/truncated/out-of-order chunks and late cancelled successes.
Reader rendering must preserve surrounding text/annotation nodes on hydration.
PDF keeps asset leases until actual print-context cleanup; placeholder mode must
start zero visual preparation. ZIP must contain real bytes, local relative paths
and a manifest matching its files. All outputs must share selection and order.

Run `npm run test:core`, smoke, acceptance, discovery, type checks and both builds.
Record isolated reruns and concurrency limits if the existing 200-round navigation
test times out; never turn that first failure into an unqualified green claim.
Inspect the real Save Messages component at `mocks/components/message-export`
in both languages and constrained widths. Installed Chrome/Firefox relay decoding,
refresh/close/partitioning and native PDF preview remain separate acceptance gates;
an HTTP fixture or Node MessageChannel test cannot prove extension isolation.

### Code Changes

Default minimum gate:

- `npm run build`

This is the repository-wide required proof for repo-tracked code changes unless the user explicitly waives it.

`docs/FEATURES.md` 定义的是能力真相与 release-level acceptance；本文件定义的是当前实际要运行的命令门禁。若两者表述有差异，以本文件作为日常 gate 选择权威。

### Version preparation

Align the package version, lockfile, static/built manifests, release notes,
README references and both in-app changelogs. Latest-release notice fixtures must
follow the package version and still assert current release content, one-time
acknowledgment and shared Reader/Library dismissal. Keep older-version migration
and unsupported-import fixtures independent; they are historical inputs.

Before marking bookmark/passage feedback fixed, exercise the real toolbar save
button while older history prepends: the same assistant/text must save at the
new ordinal, while changed selected text must remain rejected. Anchoring tests
must shift DOM paths and text offsets onto another identical quote and recover
only through the captured context. Library highlight source clicks, background
target URL/intent, delayed content focus and Reader highlight reveal are tested
through their actual triggers. Page-manager reveal must move the selected range
and retain valid negative reverse-layout scroll positions. These explicit
navigation waits reuse the existing coordinator and must add no passive polling.

### Contract, Runtime, Or Boundary Changes

If the change affects protocol, storage, adapter contracts, runtime boundaries, or release/build gates, run:

- `npm run test:smoke`
- `npm run test:acceptance`
- `npm run build`

### Broad Behavior Changes Or Risky Refactors

If the change touches multiple modules, user-visible flows, or high-risk paths, run:

- `npm run test:core`
- `npm run build`

Use targeted tests in addition when the failure mode is local and well defined.

For performance refactors, use the current correctness and runtime checks described in `PERFORMANCE_GATES.md`. Its dated bundle limits are historical measurements, not active build gates.

### Reader annotation persistence and manager

For ChatGPT Reader annotation persistence, storage, anchoring, or manager changes, run the focused annotation contract/repository/client/anchor/Reader-manager tests, then:

- `npm run test:core`
- `npm run test:smoke`
- `npm run test:acceptance`
- `npm run build`
- `npm run perf:chatgpt`
- `git diff --check`

The focused gate must cover per-conversation bundle isolation, malformed-bundle skipping, CRUD and revision conflicts, exact ChatGPT host checks, refresh/reopen hydration, duplicate-text and ambiguous-anchor handling, current/all manager projections, 50/50 source excerpts, bulk selection/deletion, and exact cross-conversation tab navigation. Persistence-preference coverage must prove that durable annotations stay visible and durably editable/deletable while the preference is off, the global durable collection remains queryable, and only newly created annotations remain runtime-only. Manual release acceptance still covers installed Chrome MV3 and Firefox MV2 flows, refresh/restart persistence when enabled, saved-record visibility plus runtime-only creation when disabled, detached Reader sharing, branch/source loss, and the required light/dark, locale, narrow-width, zoom, reduced-motion, and keyboard states.

If the change affects lazy content feature loading, also run `tests/unit/governance/content-feature-boundary.test.ts`, `tests/unit/runtimes/content/lazyContentFeatures.test.ts`, the affected real trigger-path tests, `npm run build`, and `npm run perf:chatgpt`. The benchmark must prove no feature module request before a real trigger, a successful BookmarksPanel mount after the lower-right button click, and zero host-origin feature chunk requests. Build verification must execute `content-features.js` and retain all callable facade exports.

If the change affects message PNG, formula assets, the export renderer protocol/lifecycle, renderer build resources, PNG worker, ZIP compression, or image-export settings delivery, apply the complete gate in `IMAGE_EXPORT_GATES.md`. At minimum, run the focused semantic document/profile/planner/protocol/client/encoder/host/delivery tests, the real Toolbar Copy PNG and Save Messages triggers, formula hover tests, `npm run test:core`, `npm run test:smoke`, `npm run test:acceptance`, and `npm run build`. The closeout must prove budget-safe multi-selection produces one long PNG, message effective ratio never drops below 1x, only hard overflow produces the minimum-part ZIP, no final full-height canvas exists, startup loads no renderer capability, and artifact chunks decode exactly.

For PNG progress changes, the Save Messages trigger must preserve both the detailed image-rendering bar and the total-export bar. Renderer phases must reach the UI without being renamed as delivery work, alternating rasterize/encode updates must never move progress backward, and finalization must arrive before the terminal artifact completes. Toolbar Copy PNG remains a single compact progress bar that uses the same phase projection.

For large structural refactors, the minimum acceptable closing gate is:

- affected feature family tests
- `npm run test:acceptance`
- `npm run build`

For ChatGPT content discovery, directory, or bookmark-position changes, targeted verification must prove every entrypoint agrees on the same Content Port V1 semantic snapshot and atomic Conversation Surface, including obtained count/order, typed identity, pending/mounted/unmounted state, and page→canonical promotion:

- directory rail click
- Reader locate / jump-to-message
- toolbar bookmark save/highlight
- bookmarks panel Go and cross-page pending navigation
- Save Messages export source, when the change touches Reader content source, conversation snapshot fallback, or export turn conversion

If those entrypoints intentionally share a ChatGPT-only helper, include one targeted test for each caller instead of only testing the helper in isolation. For ChatGPT bookmark-position or directory-navigation work, the focused set should cover `tests/unit/ui/content/chatgptDirectory.navigation.test.ts`, `tests/unit/ui/content/messageToolbarOrchestrator.fold-action.test.ts`, `tests/unit/ui/bookmarks/bookmarksPanelController.test.ts`, and `tests/unit/runtimes/content/entry.test.ts`. If the work changes the lower-right ChatGPT message stepper, its Settings visibility toggle, or arrow-key navigation, also cover `tests/unit/ui/content/controllers/ChatGPTMessageStepperController.test.ts`, `tests/unit/services/settings/settingsService.test.ts`, and `tests/unit/ui/bookmarks/settingsTabView.test.ts`. Configurable navigation must additionally cover the 1000–5000px range with 400px steps and the real Settings write path. If the work changes the directory rail settings surface, also cover `tests/unit/services/settings/settingsService.test.ts` and `tests/unit/ui/bookmarks/settingsTabView.test.ts`; if it changes official ChatGPT navigation hiding, also cover `tests/unit/ui/content/controllers/ChatGPTOfficialNavigationVisibilityController.test.ts`.

The message-navigation gate covers the stepper's
`chatgpt-refresh-message-navigation` trigger, empty `message` URL construction,
full-page reload, official navigation skeleton, and the shared directory/
bookmark navigation entrypoints in
`tests/unit/drivers/content/chatgpt/ChatGPTOfficialNavigation.test.ts`,
`tests/unit/ui/content/chatgptDirectory.navigation.test.ts`,
`tests/unit/ui/bookmarks/bookmarksPanelController.test.ts`, and
`tests/unit/runtimes/content/entry.test.ts`.

For ChatGPT content-discovery or conversation-root replacement changes, the real trigger path must prove: the 5.3 document-start bridge observes only website-owned same-origin JSON GETs; no extension conversation GET/POST, credential access, POST/SSE observation or second source is introduced; source turns enter `get`; no pool compile occurs before an official action row or while stop/generation state is active; one compile occurs after readiness; first and assistant-only messages enter the pool; same ID same Markdown causes no publication; same ID DOM Markdown replaces a GET body once; new messages retain old loaded turns; shared anchors admit prefix/tail, partial-overlap and interior insertion; competing interior ranges preserve obtained order and insert before their next shared neighbour; direct reducer contradictions without a host placement hint are refused; real mounted order may correct tentative placement while exact identity conflicts remain refused; an initial ten-slot suffix remains ordered after a direct jump to 62 slots; a historical empty slot hydrates in place; empty-slot-only growth causes no compile or token churn; mounted subwindows cannot shrink retained topology; reordered/unrelated sequences and conflicting assistant-slot bindings preserve the last authority; mutable `conversation-turn-N` and window-local `fallback-turn-*` rebasing never changes semantic identity; private count, published snapshot and Surface/Directory must stay aligned after each rolling window; invalid duplicate turn/user identities are refused before private state changes; virtualized unmount never deletes content; refused admission stays dirty without polling, idempotent admission is acknowledged without publication, transient topology is recorded before body debounce, and a recycled owner cannot admit a stale clone; page→canonical promotion preserves token; SPA A→B→A restores separate pools; wake signals coalesce to one rescan; and dispose/full reload clears runtime memory. One Conversation Surface continues to drive Directory and Stepper, and provides Toolbar host facts. An official row plus non-streaming mounted DOM must mount Toolbar before Repository publication; current-message Copy/Reader/Export/word count and connected same-message selection/annotation must remain usable from that DOM when pool evidence is absent or stale. Cross-message Reader/export and bookmarks continue to use the same GET/DOM-corrected pool, with bookmarks requiring canonical identity and pool-proven position. Formula actions consume mounted formula DOM directly. Static/runtime coverage must prove zero extension conversation GET/POST, no active conversation request, no credential access, no polling/retry ladder/per-message timers, no second observer/repository/join, and no Settings Retry.

Both the discovery and acceptance gates include `ConversationContentRepository.order.test.ts` and `chatgpt-content-order.lifecycle.test.ts`. Verify every published order through streaming, remount, late history and SPA restoration. Check dense ordinals, unchanged tokens on replay, prompt ownership, conflicting batches, Directory click targets, open Reader appends and export contents. A later correct projection cannot excuse a transient rotation during a confirmed append.

Incremental Runtime regressions additionally cover native assistant-only search units, immediate admission of disjoint historical windows with normal/reverse scroll-root placement, new tail insertion, and later shared-order correction without automatic scrolling. Identity-continuity regressions additionally cover exact contained message IDs before a stable outer marker, owner-marker promotion and remount, assistant-only Prompt enrichment, stable semantic identity and token idempotence, contradictory exact-ID attributes, competing owner aliases, and alias-induced order cycles without private-state mutation.

The message-navigation extension of this gate additionally covers the empty
`message` query, official navigation count, no automatic slot sweep, shared
navigation execution, GET-to-DOM correction, and position-only bookmark
fallback being rejected until complete.

For Semantic Content, surface selection, or source-quality changes, run `tests/unit/services/semantic-content/SemanticContent.test.ts`, `tests/unit/services/semantic-content/SurfaceProjection.test.ts`, `tests/unit/drivers/content/adapters/ContentSurfaceAdapter.test.ts`, `tests/unit/services/reader/conversationContentReaderProjection.test.ts`, `tests/unit/services/reader/readerMarkdownCopy.test.ts`, `tests/unit/governance/semanticContentArchitecture.test.ts`, and the affected real consumer trigger tests, then `npm run test:chatgpt-discovery`, `npm run test:core`, `npm run test:smoke`, `npm run test:acceptance`, and `npm run build`. Coverage must prove immutable project-owned nodes, UTF-16 half-open source spans, complete provenance/coverage cache isolation, context-based duplicate disambiguation, rejection of unproven decoded offsets, wrapper-insensitive TextQuote evidence, content/materialization invalidation in `SurfaceProjection`, surface-token/Range invalidation at the interaction trigger, and one canonical projection shared by ordinary and structured selections. Governance must reject DOM/browser/platform imports in the Semantic Module, DOM handles in surface evidence, parser-library AST leakage, and any second source/surface join.

For ChatGPT message-toolbar injection or official action-row hydration changes, focused verification must enter through `ConversationSurface` in `tests/unit/ui/content/messageToolbarOrchestrator.official-anchor.test.ts` and the real first-turn lifecycle test. It must cover delayed/replaced action rows, removal of an extension-owned host, pending content that leaves official controls untouched, one obtained toolbar identity, and numeric word count. Do not test the retired ChatGPT private scanner or recovery timer. Changes to the shared non-ChatGPT DOM scheduler additionally require `tests/unit/ui/content/messageToolbarOrchestrator.scheduler.test.ts`, then `npm run build`.
Optional website timestamp reads and subscriptions must fail open: absent or failing metadata hides only the time row and must not interrupt toolbar injection or replacement.

For Copy hover-surface changes, `tests/unit/ui/content/messageToolbar.tooltip.test.ts` preserves the PNG-only sequence: the PNG action opens above after 100ms, the main Copy tooltip appears below after 150ms without rebuilding or moving that action, the overlap-tolerant bridge survives the trigger-to-action pointer transition, and the PNG tooltip appears above its own button. With Prompt+Reply enabled, Copy uses one portal with PNG above and the paired-conversation action below; move the main tooltip to the side. `messageToolbarOrchestrator.official-anchor.test.ts` must enter through the actual Copy trigger, complete browser-like `pointerdown` then `click` on the lower action exactly once, preserve pairing/clipboard guards, and prove no standalone secondary toolbar button. Cover independent switches, parent Copy visibility, focus retention, dismissal and the shared Settings preview.

For ChatGPT Input Enhancement or formula-assistant changes, focused verification must include the unified setting normalizer/effective-state resolver, pure `markdownAuthoring`, `markdownMath`, LaTeX snippets, native composer range edits, `ChatGPTComposerEditingController`, Prompt autocomplete formula ownership, the real content-runtime settings sync path, and manifest consistency. Migration coverage must prove new installs enable every item, all four legacy Markdown/Enter combinations map correctly, old fields are not written back, and the Settings master preserves child preferences. UI tests must enter through Settings → Input & Prompts, prove the effective `available && enabled` state and child controls, verify ordinary Enter is handled before host form capture when newline is enabled, and preserve IME, Prompt autocomplete, modifier shortcuts, theme, and locale behavior.

List tests must cover independent ordered/unordered capability gates plus Lezer-confirmed list levels; Enter at item end, body start, and body middle; middle insertion/splitting with following continuous sibling renumbering; empty-item exit; first-marker exit; non-first marker-to-equal-width continuation; second-Backspace direct join; delimiters, spacing, tabs, indentation, digit-width transitions, nested subtrees, blockquotes, continuations, discontinuities, loose-list siblings, and whole-line deletion. Negative coverage must include indented/nested/fenced code, invalid markers, selected ranges, disabled list types, IME, modifiers, failed native edits, and ordinary host fallback. Formula tests must prove suggestions-only never renders, preview-only never loads the catalog, both-off schedules no formula work, `$...$` and `$$...$$` remain distinct, `\` never opens outside math, no `@` trigger exists, stale results cannot replace newer state, and snippet tab stops restore selection. UI work must use the real tokenized mocks at `mocks/components/bookmarks-workspace/` and `mocks/components/formula-composer-assistant/`, checking light/dark, English/Chinese, open/closed/disabled/pending, two-instance isolation, reduced motion, narrow viewport clamp, and console errors. Run focused Vitest, `npm run test:core`, `npm run test:smoke`, `npm run test:acceptance`, `npm run build`, and `git diff --check` before completion.

Input Enhancement lifecycle coverage must replace the entire observed hydration shell through the real body mutation boundary, then prove the new composer keeps its effective Enter/list behavior without restoring the removed configuration button. The shared composer mount remains in use by the annotation chip: its fixture must reflect the live ChatGPT leading-action structure and prove the chip is a sibling rather than a descendant of the official plus-button container. Page-width coverage must prove the shared ChatGPT thread-width limiter expands the composer together with the conversation and returns cleanly to 100%.

For manual Drive backups, verify that both manifests omit the alarms permission, requests from obsolete scheduling controls are rejected, and opening the gear cannot upload data. Include `tests/unit/ui/bookmarks/bookmarksCloudBackupWorkflow.test.ts`. Verify reading historical rotated files, stale selection rejection, explicit trash acknowledgement and sign-out during a manual upload. Use isolated profiles with synthetic data for browser tests and identify simulated services.

For complete Library transfer and Google Drive backup changes, focused verification must include `tests/unit/contracts/protocol.test.ts`, `tests/unit/governance/manifest-generation.test.ts`, `tests/unit/core/cloudBackup/library.test.ts`, `tests/unit/core/cloudBackup/snapshot.test.ts`, `tests/unit/core/cloudBackup/restorePlan.test.ts`, `tests/unit/runtimes/background/bookmarks-handler.test.ts`, `tests/unit/runtimes/background/cloudBackup-handler.test.ts`, `tests/unit/drivers/background/googleDriveProvider.test.ts`, `tests/unit/ui/bookmarks/settingsTabView.test.ts`, and Google Drive lifecycle UI coverage in `tests/unit/ui/bookmarks/bookmarksPanel.test.ts`, then `npm run test:smoke`, `npm run test:acceptance`, and `npm run build`. Transfer coverage must prove 4.0 local round-trip, old arrays/2.0/3.0 files, old cloud snapshots with bookmark-only scope, new cloud round-trip, malformed bundle refusal, empty-folder restoration, local-wins conflicts, incomplete-index refusal, occupied-key protection for old formats, preview-hash binding, complete Drive pagination, duplicate-folder and duplicate-ID refusal, and read-back verification of emergency snapshots before replacement. UI changes must prove Settings exposes Data Management with Google Drive Backup (Experimental) and Local Backup cards without exposing unfinished providers or sync wording. OAuth changes must cover manifest `oauth2` SSOT for Google Chrome `getAuthToken`, WebAuth-compatible browser fallback, Firefox/WebAuth fallback, sanitized diagnostics, invalid OAuth request mapping, exact `identity.getRedirectURL()` usage, access-token expiry caching, Firefox allizom-to-loopback redirect handling, connected account display/clear behavior, and connect-before-OAuth confirmation.

For Save Messages source changes, verification must prove the dialog enters through the fresh `readerContentSource`, does not call legacy adapter-based export collection, and does not choose its own ChatGPT body source. ChatGPT source changes must also prove Reader / Save Messages / toolbar copy item counts stay aligned with the shared DOM-derived `ReaderItem[]` source for all messages already in the tab-local pool, even when their assistant DOM is no longer mounted. Keep at least one real `SaveMessagesDialog` trigger-path test plus service-level coverage for `ReaderItem[]` to `ChatTurn[]` conversion. If the source change touches formulas, also prove the Markdown branch applies `formula.markdownCopyFormulaFormat` only at clipboard or Markdown-file exits, while PDF/PNG rendering and Reader canonical content stay untouched.

For ChatGPT direct semantic-selection changes, focused verification must cover ordinary paragraph text plus every supported structured unit. The primary path must capture one same-message, non-streaming Range as typed target + content/materialization/surface tokens + TextQuote, resolve exactly one canonical Markdown span from either source-backed or sealed `host-rendered` content, preserve Markdown wrappers when a whole semantic node is selected, and share one canonical Markdown snapshot across the configured keyboard exits. Repeated quotes need context disambiguation; stale content/materialization tokens, remounted surface roots, changed Range endpoints, reconstructed source, decoded offsets without a proven source map, cross-message selection, streaming content, and unsupported input must fail open. The strict rendered-unit DOM converter remains a bounded compatibility path only for legacy composition roots without canonical content/materialization ports: its existing partial/full, nested-unit, KaTeX, ordered-list, noise-removal, parser-budget, and clone-cleanup tests stay required, but a production semantic rejection must never revive it or publish back into content source/persistence. Formula coverage must prove a sealed host-rendered turn can recover canonical formula Markdown through injected surface atoms and the real shortcut path, while visual glyph text is never promoted to authoritative TeX. The real shortcut path must cover document `selectionchange` → evidence/snapshot → configured `keydown`, `mod-c` finalization, `mod-shift-c` direct clipboard, host handlers before and after the extension phase, runtime settings delivery, repeated init/dispose, editable-target guards, and invalidation when tokens or Range change. `none` leaves host copy untouched; successful exits write only canonical `text/plain` and never load the Reader/export renderer graph. Run the Semantic Content focused gate above plus `tests/unit/core/latex/extractLatexSource.test.ts`, `tests/unit/drivers/math-click.test.ts`, `tests/unit/services/copy/atomicSelectionMarkdown.test.ts`, `tests/unit/ui/content/controllers/ChatGPTAtomicSelectionController.test.ts`, `tests/unit/ui/content/FormulaAssetHoverController.test.ts`, `tests/unit/runtimes/content/entry.test.ts`, and affected settings/performance governance tests, then the repository-wide gates required for a broad behavior change.

The legacy direct-selection compact-fragment compatibility gate applies only to composition roots without canonical content/materialization ports. It must prove that only Range-intersecting content is cloned, formatting ancestors are re-closed, ordered-list numbering is retained, and large KaTeX visual trees are replaced with authoritative TeX atoms before entering the shared DOM normalization, noise removal, rendered-whitespace normalization, parser, and cleaner path. Include a host-like copy-event case where visual formula text is written first and a formula larger than the former 5000-node ancestor budget still finishes as canonical Markdown-only `text/plain`. Parser aborts must escape local error boundaries and be rejected before cleaner output; inline and display formula delimiters must remain balanced across mixed selections. This gate does not describe the production ChatGPT path, which must use `SurfaceProjection` over sealed Repository content.

If the change affects Detached Reader, `readerSession:*` protocol, Reader extension page entry, or cross-tab session routing, focused coverage must include `tests/unit/contracts/protocol.test.ts`, `tests/unit/runtimes/background/readerSession-handler.test.ts`, `tests/unit/runtimes/content/entry.test.ts`, `tests/unit/runtimes/reader/entry.test.ts`, `tests/unit/services/reader/readerSessionSnapshot.test.ts`, `tests/unit/ui/content/controllers/ChatGPTMessageStepperController.test.ts`, and `tests/unit/ui/reader/readerPanel.presentation.test.ts`, then `npm run test:smoke` and `npm run build`. The tests must prove `sessionId + sourceTabId + readerTabId` isolation, reader/source tab close cleanup, session-storage-only snapshots, source-unavailable errors, first-use notice acknowledgement only after successful session creation, Split View remaining available when Previous/Next buttons are hidden, detached bookmark parity through the shared bookmark save dialog and bookmarks protocol, detached SendPopover parity through the full SendPort draft/write/submit contract, and detached locate activating the source ChatGPT tab without closing the detached Reader tab. If the change affects KaTeX rendering in Reader, also prove the detached page has local KaTeX stylesheet/font coverage without relying on ChatGPT page-global styles.

If the change affects a shared surface with 2+ entrypoints, verification must also prove that production callers route through the surface-owned profile contract instead of directly shaping low-level chrome flags.

If the change affects shared overlay / modal motion, verification must also prove:

- surfaces enter `opening/open/closing` in the expected order
- close paths do not immediately unmount the surface before exit motion completes
- ESC / outside-click dismiss still fire once
- focus restore still happens after the close pipeline completes
- reduced-motion fallback does not reintroduce geometry or lifecycle regressions

Do not assume `npm run test:acceptance` covers this contract by itself. Shared motion changes require:

- affected shared motion unit suite
- affected surface-owner tests
- manual browser verification of open/close feel on the touched surface families

### UI System Gate

The delivered UI system has executable appearance, token, Surface, coverage, style-value, architecture-closure, and visual-harness contracts. Any change to UI lifecycle, chrome, token ownership, responsive behavior, or a cataloged Surface must run the affected feature/trigger tests plus the relevant focused suites:

- appearance and injection: `tests/unit/style/appearance.test.ts`, `appearanceOverrides.test.ts`, `appearanceScope.test.ts`, `pageTokens.test.ts`, and `tokens.test.ts`
- Surface lifecycle: `tests/unit/ui/components/surfaceRuntime.test.ts` and the affected owner/real-trigger tests
- catalog and style governance: `tests/unit/governance/uiSurfaceCoverage.test.ts`, `uiTokenGraph.test.ts`, `uiStyleBoundaries.test.ts`, and `uiVisualHarnessContract.test.ts`
- closure after shared-boundary or long-chain changes: `tests/unit/governance/uiLegacySurfaceClosure.test.ts`, `uiReaderArchitecture.test.ts`, and `uiReaderStyleClosure.test.ts`

The governance contract currently enforces:

- auto-discovery of shipped style-bearing source rather than a historical file allowlist
- one coverage entry per user-visible Surface with production owner/entry, profile, DOM scope, responsive contract, Chrome/Firefox targets, real trigger test, and tracked direct or family real-component fixture
- token closure for undefined references, duplicate non-isolated owners, cycles, unconsumed Public aliases, unreachable foundation tokens, direct component consumption of Reference/System tokens, and registered Family-token ownership
- raw color, spacing, radius, shadow, z-index, motion, and non-print `!important` checks across discovered shipped UI; only exact popup and static export/render-output signatures with an owner and reason are exceptions
- absence of the production-dead Send modal, generic Tabs, Markdown compatibility shims, empty Bookmarks overlay subclass, and redrawn Panel Studio fixture
- real-component geometry checks for switch-thumb centering plus Bookmarks filter clipping and bookmark type/title/date collisions

`npm run test:ui:visual` is executable. The default run is a small Chromium smoke matrix over registered direct real-component fixtures. Use `npm run test:ui:visual -- --full` for the full registered matrix, or `npm run test:ui:visual -- --mock=<fixture-name>` for one direct fixture. The harness mounts real Modules with production token/Shadow DOM paths, applies variants through the visual bridge, stores evidence under the untracked `output/ui-visual/` directory, and fails on page/console errors, horizontal overflow, or fixed Surface viewport escape. Before capturing the matrix, Chromium also performs a production-host pointer hit test: an empty full-screen Shadow host must pass page clicks through, while its real surface must remain clickable.

On a clean checkout, install the Playwright Chromium binary once with `npx playwright install chromium`; `npm install` installs the Playwright package but not that browser binary.

The full UI visual matrix is:

- widths: 320, 390, 768, 1024, and 1440 CSS pixels
- heights: 568 and 900 CSS pixels where the Surface can be height-constrained
- zoom: 100% and 200%
- appearance: light and dark
- locale: English, Chinese, and representative long labels
- motion: default and reduced motion
- state: default, hover, active, focus-visible, disabled, pending, error, empty, and two simultaneous instances

Automated and manual evidence must reject horizontal overflow, clipped controls, overlapping metadata, unreachable actions, double scrolling, viewport escape, console errors, stale hosts after destroy, and duplicate hosts after hydration replacement. The Chromium visual harness does not replace the Chrome MV3 / Firefox MV2 installed-extension manual matrix.

For a broad UI-system or multi-family refactor, the closing gate is:

- focused suites above and affected real trigger-path tests
- `npm run test:core`
- `npm run test:smoke`
- `npm run test:acceptance`
- `npm run test:ui:visual -- --full`
- `npm run build`
- Chrome MV3 and Firefox MV2 manual checks from `E2E_REGRESSION_GUIDE.md`
- `git diff --check`

### Bug Fixes

For testable bugs:

- add a failing reproducer test first
- run the relevant targeted test until it fails for the expected reason
- fix the implementation
- rerun the targeted test
- finish with `npm run build`

For overlay, modal, popover, panel, or shared-primitive regressions, targeted verification must include at least one real trigger-path test in addition to direct surface tests.
When outside-dismiss, transient popovers, or nested overlays are involved, that trigger-path test must exercise the browser-like event sequence (`pointerdown` before `click`) instead of relying only on `.click()`.

Examples:

- `lower-right AI-MarkDone entry -> bookmarks panel toggle -> panel open`
- `toolbar action -> reader popover open`
- `settings trigger -> modal/dialog open`

If the bug affects shared behavior or a critical path, also run `npm run test:smoke` or `npm run test:core` as appropriate.

---

## 3. Manual Gates

Manual regression is required when:

- preparing a release
- adding or expanding platform support
- changing UI injection, toolbar behavior, reader behavior, bookmarks flows, or browser compatibility boundaries
- changing image-export rendering, clipboard/download fallback, visual output, long-image budgets, formula assets, or renderer lifecycle
- changing style-system rules, external style-library boundaries, or overlay/toolbar UI architecture

Use:

- `docs/testing/E2E_REGRESSION_GUIDE.md`

For new UI modules or major UI refactors, manual regression now also includes the mock-first visual gate:

- build a real mounted mock in `mocks/components/<module>/index.html`
- open it in a browser and validate light/dark, key interaction states, dual-instance rendering, and live `shadowRoot` style nodes
- keep screenshot or snapshot evidence before merging the implementation into `src/ui/**`
- if the change introduces or modifies an overlay host/runtime boundary, also validate:
  - backdrop / surface / modal layering
  - repeated open/close stability
  - modal stacking and ESC routing
  - open/close motion state transitions and delayed unmount behavior
  - both Chromium-style shared stylesheet and Firefox-style fallback paths

---

## 4. Recommended Gate Selection

- Docs-only changes
  - no automated test gate required unless a test/document contract changes
  - architecture or testing SSOT changes require the focused docs-governance test, `npm run test:acceptance`, and `git diff --check`
- UI workflow or style-system policy changes
  - update the relevant docs and call out the new mock-first/browser validation expectation explicitly
- Localized implementation change
  - targeted tests + `npm run build`
- Shared contract or boundary change
  - `npm run test:smoke` + `npm run build`
- Shared overlay / modal motion change
  - affected motion unit suite + affected surface-owner tests + `npm run build`
  - add `npm run test:acceptance` when the change also updates governance/docs about the active gate
- High-risk or cross-module change
  - `npm run test:core` + `npm run build`
- Image-export architecture or output change
  - the full focused/visual/performance/browser matrix in `docs/testing/IMAGE_EXPORT_GATES.md`
  - `npm run test:core` + `npm run test:smoke` + `npm run test:acceptance` + `npm run build`
- Release preparation
  - `npm run release:verify` + Chrome/Firefox release packages + checksums + relevant manual regression
  - add `npm run test:core` for broad behavior changes, risky refactors, or release-candidate hardening runs where the full fixture set is available

### Acceptance / Release Governance

Use `npm run test:acceptance` when the change affects:

- supported hosts / platform coverage declarations
- manifest/build artifact consistency
- release-level compatibility statements in `docs/**`

Current acceptance gate includes:

- `tests/unit/governance/manifest-resource-consistency.test.ts`
- `tests/unit/governance/manifest-generation.test.ts`
- `tests/unit/governance/release-scripts.test.ts`
- `tests/unit/governance/supported-hosts-consistency.test.ts`
- `tests/unit/governance/i18n-keys.test.ts`
- `tests/unit/governance/uiSurfaceCoverage.test.ts`
- `tests/unit/governance/uiTokenGraph.test.ts`
- `tests/unit/governance/uiStyleBoundaries.test.ts`
- `tests/unit/governance/uiVisualHarnessContract.test.ts`
- `tests/unit/governance/uiLegacySurfaceClosure.test.ts`
- `tests/unit/governance/uiReaderArchitecture.test.ts`
- `tests/unit/governance/uiReaderStyleClosure.test.ts`
- `tests/unit/ui/i18n/i18n.test.ts`
- `tests/unit/drivers/shared/browserApi.test.ts`
- `tests/unit/services/content/ConversationContentRepository.scenario.test.ts`
- `tests/unit/drivers/content/chatgpt/ChatGPTConversationSurface.test.ts`
- `tests/unit/drivers/content/chatgpt/ChatGPTConversationSurface.test.ts`
- `tests/unit/ui/content/chatgptDirectory.navigation.test.ts`
- `tests/unit/ui/content/messageToolbarOrchestrator.official-anchor.test.ts`
- `tests/unit/ui/content/controllers/ChatGPTDirectoryController.test.ts`
- `tests/unit/ui/reader/readerPanel.bookmarkAction.test.ts`
- `tests/unit/runtimes/content/entry.test.ts`

---

## 5. Done Criteria

Verification is complete only when:

- the selected automated gates actually ran
- the results are stated explicitly
- any required manual regression is called out
- remaining edge cases and recommended follow-up tests are made explicit

For ChatGPT discovery, the selected gate must prove that a completed mounted
assistant enters the tab-local pool only after its official action row exists.
An unfinished assistant is omitted. A delayed row may arrive at any later time
and wake the single debounced scan; there is no retry deadline. Existing pool
content remains consumable after DOM virtualization and SPA navigation.

# Current ChatGPT discovery gate (DOM-authoritative tab-local pools)

## 6.2.5 release preparation closeout (2026-10-20)

- Final frozen-source core: 340 files / 3116 tests passed. The subsequent
  `release:verify` passed smoke 63, acceptance 506 and Chrome/Firefox builds,
  entry-format and single-pool boundaries. Type checking passed. This supersedes
  the earlier nine-failure width checkpoint; the fixes are recorded in the
  content-discovery consumer-alignment plan.
- Chromium and Firefox each have 574 effective visual cases including explicit
  Library and Settings matrices. There were 1271 executions including reruns;
  the initial Firefox Reader failure had a local 404/no bridge state and its
  complete 41-case page rerun passed. The annotation fixture now initializes the
  shared locale, and both browsers' 41-case reruns plus screenshot review passed.
- The performance driver now uses `ControlOrMeta+Shift+C` for the current native
  platform. Its original clipboard/MIME, projection and drag budgets are intact.
  200 turns, 200 mutations and three control/enabled runs passed; drag p95/max
  deltas were approximately 0.6ms.
- Each release ZIP has 111 runtime files matching final dist bytes, excluding
  Finder `.DS_Store` metadata. Versions, declared resources and SHA-256 match.
- Installed Chrome 6.2.5 confirmed the update notice, Library records, saved
  mathematical bookmark Reader, formulas/table and Escape close. Fresh official
  conversation pages failed to load; they do not prove new-reply admission or
  native printing. Native Firefox extension/print acceptance was not rerun.
  Automated Firefox fixtures are separate from installed-extension evidence.
- Candidate preparation is complete locally; main merge, push, tag, public
  release and store submission require the maintainer's pending confirmation.
  Evidence and manual limits: `release/AI-MarkDone-v6.2.5-PREPARATION.md` and
  `output/release-6.2.5/verification-summary.json`.

## ChatGPT page width (2026-10-20)

- Controller regressions use the current `max-w-(--thread-body-max-width)`
  conversation/composer structure and assert computed max-width at 50, 75, 125,
  200, 300 and 500, reset to 100, late mounting, node replacement and disposal.
- Settings tests exercise the actual number field and +/- buttons, 25-point
  steps, range limits, empty input, Enter/Escape, blur and IME composition.
  Migration/service tests cover clamping and rounding; portable settings retain
  old 100–200 values in 5-point steps by normalizing them on import.
- Installed Chrome acceptance verified Settings entry and both rendered widths:
  50 = 404px, 75 = 606px, 100 = 808px, 200 = 1616px. At 300/500 the native parent
  containers constrain actual width without document horizontal overflow;
  a narrow 480 CSS-pixel viewport also has no document overflow. Component checks
  cover the numeric control in English/light and Chinese/dark narrow layouts.
  Firefox build verification is separate from installed Firefox UI acceptance.
- At the width-fix checkpoint the full core run had 3075 passes and 9 failures
  in four existing Reader/Send/Save Messages suites; all nine reproduced on the
  unchanged `c3cf00fb` baseline. The width/settings/runtime-entry gate passed 204
  tests. This intermediate result is superseded by the 6.2.5 closeout below.

## First-install Directory default (2026-10-08)

First-install Directory defaults are covered through the actual background
`onInstalled` event in `settings-first-install.test.ts`: fresh install,
update/ordinary reads without a settings key, v1–v5 partial records, explicit
on/off, existing null/undefined records, duplicate install events, delayed
storage, in-flight reads, user writes ahead of installation and storage failure.
Only fresh-install initialization enables the Directory; legacy reads and
migrations remain unchanged. Settings transfer tests preserve their existing
missing-field/import semantics.

## Annotation drafts and content fidelity (2026-10-07)

- Annotation editing must enter through native selection → Page/Reader Annotate, not only direct editor construction. Cover outside reading, close/reopen without restoring unsaved input, minimize/expand, drag containment, IME, formal save failure, pending destructive actions, source changes and Reader redraws. The production `reader-comments` fixture remains the visual source. The maintainer's 2026-10-13 explicit-save decision supersedes the earlier automatic-draft UI requirements; legacy draft helper tests do not establish an active editor workflow.
- Draft contract/session/background tests cover canonical versus page-only identity, target isolation, late reads, old-session ownership, revision conflicts, deletion/recreation, corrupt/future storage, retention, count/text/byte limits and unavailable storage without truncating input. Drafts must remain separate from formal annotation preferences, counts and backups.
- Content fixtures cover code language, indentation, repeated blank lines, embedded backticks, tilde/long fences, inline code and code-viewer line breaks. Verify the real toolbar Copy trigger, Reader rendering, weighted counts and Markdown/PDF/PNG source projection; retain partial-selection literal behavior.
- PDF checks include delayed/failed images and localized alt descriptions through the real export trigger, plus actual browser layout/output for long code, wide tables, long formulas and cross-page text. CSS-string assertions alone do not prove that overflow or pagination is correct.
- Locale and hardcoded fallback checks cover key/substitution parity, image-action accessibility names, independent Reader startup errors and popup guidance. Review long Chinese/English content at narrow widths and 200% reflow.
- The runtime performance harness samples selected atomic units before annotation-editor focus, checks clearing after the focus transition, and closes the real editor before steady-state metrics. Missing editor/close controls fail the harness; selector timeouts are not swallowed. Selection, long-task, MIME and deferred-projection budgets remain unchanged.

The normal core, smoke, acceptance, type-check and Chrome/Firefox build gates remain required. Component/browser fixtures and generated PDF evidence do not replace installed-extension ChatGPT or native Firefox print acceptance.

The active production contract is ADR-0024:

- `ChatGPTPageIndex` is the only Page Monitor; no second observer is allowed.
- `ChatGPTConversationHostMonitor` requires assistant ID, non-empty body,
  connected official action row and non-generating state, then clones and
  compiles the body once through the existing Markdown Adapter.
- One page-level debounce coalesces initialization, relevant mutation,
  `pageshow`, `resume` and visible wakes. There are no per-message timers,
  polling or retry ladders.
- Typed user-message character/child-list hydration is a relevant content
  mutation and reuses that same coalesced capture; it does not add an observer
  or change the public snapshot contract.
- `ConversationContentRepository` maintains one in-memory pool per conversation
  key. Equal bodies are idempotent, changed bodies replace in place, DOM removal
  does not delete, and SPA A→B→A restores each pool.
- Ordinary entry reports `historyStatus=partial`; an accepted 5.3 source seed
  reports `get`; the current runtime does not manufacture `complete` through
  an empty `?message=` page-entry sweep, and new topology downgrades an
  existing proven state to `get` or `partial`.
- Formula click/copy and PNG/SVG/MathML actions parse mounted formula DOM
  directly and do not wait for Repository admission.
- Cross-message Reader/export and bookmarks keep the Content Port; Directory
  and Stepper keep the atomic Conversation Surface. Toolbar uses Surface host
  facts but current-message actions read the corresponding mounted DOM.
- The production path has no active conversation request, Settings retry,
  React-private-state access or synthetic scroll. Chrome/Firefox use only the
  bounded 5.3 document-start GET seed bridge for both supported browsers.
- Chrome MV3 and Firefox MV2 manifests contain the bridge resource without any
  added permission. Extension conversation GET/POST remains zero.

The focused command is `npm run test:chatgpt-discovery`. It must be followed by
the repository test ladder, `npm run type-check`, `npm run perf:chatgpt`,
`npm run build`, and `git diff --check`. Installed Chrome MV3 and Firefox MV2
acceptance is recorded separately and is never inferred from Vitest/build
output. The runtime must remain free of cookies, storage-token/auth-header
reads, extension conversation GET/POST, generation response parsing, React
internals, permanent polling and synthetic discovery scroll.

### Library / highlights UI refactor (2026-09-12)

- Production-trigger coverage: `libraryWorkflow.test.ts` enters through BookmarksPanel; selection swatches enter through `ChatGPTPageAnnotationController.test.ts`; `messageToolbar.capsule.test.ts` covers expand/click/collapse and operation state.
- Storage coverage: `highlights-handler.test.ts` verifies isolated namespace, repeat creation, recolor, revisions, missing deletion, quota and corrupt-bundle preservation. The passive bridge test checks capture-only timestamp reads and invalidation without extra fetches.
- Local browser fixtures run actual highlight/annotation handlers against the explicitly disposable `AIMD_VISUAL_HIGHLIGHTS_DISPOSABLE:` localStorage prefix. Reader and library fixtures share it for cross-entry creation, reload, recolor and removal; production has no fixture imports.
- Static CSS remains covered by the style inventory after moving Reader/picker styles to `.css?inline`. Export tests assert scoped token values without relying on declaration order.

- Cross-browser highlight workflow: `npx tsx scripts/harness-highlights.ts` runs native text selection, storage restore, library recolor, original URL and synchronized removal in Chromium/Firefox, light/dark, against disposable fixture data. `npm run test:ui:visual -- --browser=firefox` selects Firefox; `--full --mock=<path>` runs 41 responsive variants. Browser name is recorded with the evidence.
- The performance fixture leaves its initial `lang` unset and waits for the existing locale initialization before sampling unchanged toolbar identities. Locale initialization remains inside cold-start collection. This avoids mistaking the initial language refresh for host-message rebinding; stability assertions and performance budgets are unchanged.
- For the two redesigned primary views, run the bookmarks-workspace fixture with `--workspace-view=library` and `--workspace-view=settings` separately, together with `--full` and each browser. The fixture clicks and verifies the actual module button; without this override, its legacy responsive variants also cover secondary information pages. The requested view is recorded in the summary. Manual preview uses `index.html?view=library` or `?view=settings`.

### Workspace materials and conversation management (2026-09-13)

- `libraryWorkflow.test.ts` covers same-title conversations with distinct identities, cross-page selection, scope changes, cancellation, partial batch writes, and failed writes followed by failed reads. The September 14 organization change replaces the conversation navigation window with folder navigation (see below). Successful records leave the selection; failed records remain retryable. Read retries must not repeat writes or claim an unsuccessful batch was saved.
- `npx tsx scripts/harness-highlights.ts` creates two same-title conversations through Reader selection and verifies independent recolor, batch recolor, delete cancellation and synchronized deletion in Chromium/Firefox, light/dark. The current harness additionally covers the folder and custom-title workflow below.
- `npx tsx scripts/harness-workspace-components.ts` opens all eight Settings categories, the annotation template editor through the Reader gear menu, bookmark action menu and folder picker through their visible triggers in Chromium/Firefox, light/dark. Reader-specific template controls remain in Reader. It checks readable navigation, primary-button contrast, menu containment and the absence of a second search-field border. Menu measurements wait for the disclosure's positioning event. These checks supplement the 41-variant matrices for each primary view and browser.
- Actual rendered components are the visual acceptance source; a matching prototype alone is insufficient. Check hidden controls, selected/hover/focus/disabled states, nested dialogs, and the completed sidebar transition. Installed-extension ChatGPT acceptance remains separate from disposable browser fixtures.

### Shared mark folders and direct Settings entry (2026-09-14)

- `markLibrary-handler.test.ts` covers read-only opening of old data, stable folder/conversation identities, shared custom titles and folder assignments, revision conflicts, sibling-name validation, cycles, four-level depth, occupied-folder deletion, malformed catalogs and protocol validation. Original bookmark and mark stores must remain unchanged by organization operations.
- `libraryWorkflow.test.ts` enters through BookmarksPanel and covers 500 folders with at most 40 mounted rows, 500 conversation groups with 20 per page, 3000 records with at most 20 mounted bodies, shared annotation/highlight names and folders, retryable edits, lost acknowledgments, and conversation/item batch scopes. Root-folder renames must preserve their null parent; folder moves must expand the new ancestor path and retain the visible selection. Group moves must not rewrite source records. A retained empty conversation remains manageable after its last record is removed.
- `readMarkDocumentTitle.test.ts` covers passive current-conversation title capture and rejection of mismatched or generic source titles. `lazyContentFeatures.test.ts` verifies that the real lazy panel proxy forwards an explicit Settings destination; entry, shell and stepper tests cover the visible trigger, duplicate-icon removal, and selection restoration.
- `harness-highlights.ts` exercises native selection → reload → rename conversation → create/move to folder → reopen → batch recolor/delete across both browsers and themes. Its narrow-window assertions include each folder action's bounds, not only overall panel overflow.
- `harness-workspace-components.ts` also checks one Settings navigation scroll owner for the eight categories and five information links, their divider, and fixed bottom links containing only Mappamory and Buy Me Coffee. Feature overview coverage includes 50 visible items in eight groups, `{{cursor}}` search reducing the list to one item, clearing the search, full-screen entry/exit, returning through a related Settings category while preserving feature search and full-screen mode, narrow 760/390px layouts, and the embedded upper-right Close and full-screen icons without a separate title bar or footer. It also clears/restores the selected Settings category and hovers/clicks the right-bottom brand/Settings trigger; direct panel-method calls alone are insufficient.
- Native send-position browser coverage uses the disposable local fixture `http://127.0.0.1:5173/mocks/components/send-position-restore/index.html` (with `?layout=reverse&remount=1` for negative-scrollTop and replaced-history-anchor cases). It exercises the production editing and position controllers with native send-button, Cmd/Ctrl+Enter and Reader before-send triggers, a simulated host jump, 30 placeholder streaming updates, and restore-on/off cases. This fixture does not send requests to ChatGPT and does not prove installed-extension behavior on the official website; record that acceptance separately.
- Full Library and Settings visual matrices remain required for both browsers. Bundle size is no longer a build gate; the old budget script is available only for historical comparison. Keep lazy feature loading and extension-origin chunk checks in the build and performance gates. Run performance gates without other concurrent build/browser matrix workloads to avoid contention in timing measurements.
- The ChatGPT performance fixture must reproduce the official action row's Flex layout. Its `flex` class alone has no effect without the website stylesheet; omitting the rule incorrectly left-aligns a right-aligned capsule and makes its actions unreachable. Keep real toggle/Copy clicks in the gate, with no forced clicks or skipped hit testing.

### Library recovery and typography regression (2026-09-21)

- Exercise FAQ / Changelog / About → a Settings **category**, then assert the Settings body and heading are visible and the information page is hidden. Clicking only the top-level Settings module does not cover this path.
- Fail the folder service for both annotations and highlights while their source services succeed. Existing items must stay readable; folder navigation, conversation naming and moves remain unavailable until a read retry succeeds; no fallback writes or empty-catalog replacement are allowed.
- Group a normal ChatGPT URL and a project URL with parameters under the same conversation identity. Keep the existing large-list, two-level pagination, folder-depth and batch scope regressions.
- The component browser harness clicks message capsule controls at desktop and 375px widths, checks every action fits the expanded drawer when space is available, verifies Escape collapse, and checks a closed Directory preview cannot intercept clicks. Its standalone progress demonstration must have its own layout space.
- During installed unpacked-extension acceptance, reload the extension **and** refresh its ChatGPT page after a build. A newer lazy UI module with an older resident background may support highlight/annotation requests but ignore the new organization request. Verify the read-only source and folder responses separately; fixture mocks and a successful build cannot prove installation parity.

### Installed send-position acceptance (2026-10-02)

- After reloading the development extension, an independent Chrome ChatGPT conversation verified official Send and Cmd+Enter while reading the first reply. The website used its actual column-reverse scroll container. Two further 40-paragraph replies preserved the original content through generation and completion: button-send drift was 2px and Cmd+Enter drift was 0px. Native wheel input during a subsequent reply immediately released the restore session while generation was still active and moved the viewport with the user.
- This live check covers Chrome official button and keyboard sending. Reader before-send, normal layouts, and replaced or hidden anchors retain their local-fixture and unit coverage; installed Firefox acceptance remains separate.


### 6.2.0 consolidated checkpoint (2026-10-12)

- Core: 327 files / 2713 tests passed with one worker. Release verification:
  smoke 54, acceptance 471, Chrome MV3 / Firefox MV2 production builds and entry /
  single-pool boundary checks passed. Release-notice/copy/relay closeout: 77 passed.
- Safari is permanently retired. The target registry accepts Chrome/Firefox only;
  the retirement guard rejects obsolete build/packaging files and UI compile flags.
  Removed Safari-only suites explain the reduced suite count; supported-browser
  contracts remain covered, including unknown-runtime and relay-origin rejection.
- Installed Chrome: Library highlight original-page navigation selected reply 2/4
  and revealed its exact paragraph-37 highlight after reload. Actual Save Messages
  PDF produced four nonempty pages with all 60 selected paragraphs and no other
  reply; extracted text and all four rendered pages were inspected. Toolbar save
  succeeded; history-prepend/changed-body save-dialog races have failing-first
  real-trigger regressions.
- Native Firefox print/UI and a fresh complete visual matrix remain distinct,
  unrun acceptance boundaries. Do not convert local build/fixture evidence into
  those claims. See the [release review](../reviews/2026-10-12-6.2.0-release-readiness.md).


### Chrome visual follow-up and Firefox waiver (2026-10-12)

- The user narrowed release acceptance to Chrome and explicitly waived Firefox
  UI/native PDF tests. Stop those runs; keep Firefox build parity and label its
  incomplete acceptance accurately. This is a per-release waiver, not a change
  to the supported browser targets.
- Chrome full visual: 492 cases across 12 fixtures plus explicit Library 41 and
  Settings 41, all passed. Screenshot review found a dark fixture background
  problem; its 41 cases were rerun after correction. Inspect screenshots alongside
  geometry/console checks; passing layout bounds cannot prove text contrast.
- The meaningful-page probe must traverse open ShadowRoots and count rendered
  text. Exclude stylesheet/script/hidden/aria-hidden content and text without
  boxes; preserve the minimum-content and Vite-overlay failures. Test nested
  roots, truly blank/hidden content and ordinary visible controls.
- Fixture locale changes must update all displayed surfaces, including labels
  resolved at construction. Theme variants must also update their containing
  page through canonical tokens. Dispose replaced fixture components; derive
  generated settings-file versions from package.json.
- Actual Chrome 200% zoom passed on the installed management panel at 886x586 CSS
  pixels with no horizontal overflow and a reachable Close button. This is
  separate from the 320x568 zoom-equivalent automated reflow cases. Restore native
  zoom and confirm the target tab title/URL before sending native input.
- Core 329 files / 2717 tests; post-theme-repair focused 23; smoke 54; acceptance
  471; both builds/entry/content boundaries passed. The earlier genuine Chrome
  PDF was revalidated; no fresh Firefox print or universal rich-content claim.
- Release ZIP checks must compare every entry with current dist bytes, validate
  static/built manifests and declared resources, and record SHA-256 sums. Current
  6.2.0 Chrome/Firefox archives each contain 111 files. Preparation remains separate
  from merging, tagging, pushing and publication.
