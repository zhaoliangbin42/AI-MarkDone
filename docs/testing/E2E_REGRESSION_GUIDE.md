# AI-MarkDone E2E Regression Guide

## 1. Purpose
This guide is the long-term, repeatable end-to-end (E2E) checklist for each release or major refactor.

## 2. Scope
- AI platform: ChatGPT
- Browsers: Chrome (MV3), Firefox (MV2)
- Critical domains:
  - bookmarks (import/move/delete/export/storage lifecycle)
  - reader rendering (markdown/code/math/table)
  - message boundaries and UI safety
  - UI Surface lifecycle, appearance, responsive behavior, and real entrypoints
  - i18n/localization consistency
  - build/release artifact integrity

## 3. Preconditions
1. Build artifacts:
   - `npm run type-check`
   - `npm run test:smoke`
   - `npm run test:core`
   - `npm run test:acceptance`
   - `npm run test:ui:visual -- --full` for a major UI refactor or release candidate with UI changes
   - `npm run build`
2. Load extension:
   - Chrome: `dist-chrome/`
   - Firefox: `dist-firefox/`
3. Prepare these local samples for manual import checks. Automated bookmark tests use synthetic data from `tests/helpers/bookmarkFixtures.ts`:
   - `tests/fixtures/bookmarks/bookmarks-200.json`
   - `tests/fixtures/bookmarks/bookmarks-3000.json`
   - `tests/fixtures/bookmarks/bookmarks-invalid.json`
   - large-file capacity guard currently has no repo-tracked `10mb` fixture; validate with an ad-hoc oversized export only when that specific guard changes

## 4. Test Data Prompts (for LLM output generation)
Use these prompts to generate deterministic stress conversations for reader/render testing.

### 4.1 Mixed Markdown/Code/Math/Table
```text
请生成一篇约 3000-5000 字的技术报告，主题是“构建一个多平台浏览器扩展的架构设计”。
要求：
1) 包含 8 个二级标题、每节 2-4 段；
2) 包含 3 段代码块（TypeScript、Python、SQL）；
3) 包含 2 个 Markdown 表格；
4) 包含 10 个行内公式（如 $O(n \log n)$）；
5) 包含 4 个块级公式（使用 $$...$$）；
6) 包含有序列表和无序列表；
7) 文末给出“风险清单”和“回归测试建议”。
输出必须是规范 Markdown。
```

### 4.2 Math-heavy
```text
请输出 80 条数学表达式，其中：
- 50 条行内公式（每条都不同）
- 30 条块级公式（含分式、积分、矩阵、求和、极限、偏导）
请用规范 Markdown 输出，并确保公式可被 KaTeX 渲染。
```

### 4.3 Table-heavy
```text
请输出 20 个 Markdown 表格。
每个表格 6 列、10 行数据。
内容主题覆盖：性能指标、错误码、功能矩阵、浏览器兼容性、存储统计。
```

### 4.4 Code-heavy
```text
请输出 30 段代码块，语言混合：
TypeScript, JavaScript, Python, Bash, SQL, JSON, YAML, HTML, CSS
每段 20-60 行，包含注释和字符串。
```

### 4.5 Security boundary text
```text
请输出一段“安全测试样本文本”，包含：
1) 普通 Markdown；
2) 看起来像 XSS 的字符串（仅文本展示，不要真正执行）；
3) 超长 URL；
4) 大量特殊字符；
5) 混合中英文与 emoji；
6) 可疑 javascript: 链接样例（仅文本）。
```

## 5. Execution Checklist

### 5.1 Smoke
- [ ] On ChatGPT, each eligible official message action row receives exactly one toolbar
- [ ] In a long ChatGPT conversation, send one user-controlled prompt; without reload or scrolling old history, verify the directory count/order, open Reader tail, and materialized toolbar word count update after the response's own action row appears
- [ ] On a virtualized ChatGPT conversation where the visible assistant keeps its canonical message ID under a remounted host turn wrapper, verify the last toolbar word count resolves and opening Reader from that message shows the canonical final position instead of `0/0`
- [ ] Bookmark panel opens/closes repeatedly without error
- [ ] Reader opens and navigation works
- [ ] No raw i18n key shown (`btnDelete`, `btnCancel`, etc.)

### 5.2 i18n Consistency
- [ ] Switch to English: all core labels/dialogs are English
- [ ] Switch to Chinese: all core labels/dialogs are Chinese
- [ ] Verify delete dialog button labels
- [ ] Verify move modal button labels
- [ ] Verify context-only confirm dialog text

### 5.3 Bookmark Import/Export Lifecycle
- [ ] Import `tests/fixtures/bookmarks/bookmarks-200.json` and verify counts/folders
- [ ] Delete all imported bookmarks/folders then re-import same file (no hidden residue)
- [ ] Import `tests/fixtures/bookmarks/bookmarks-3000.json` (completes without UI deadlock)
- [ ] Import an ad-hoc oversized export when validating capacity guards (only if import size guards changed)
- [ ] Import `tests/fixtures/bookmarks/bookmarks-invalid.json` (graceful fail, no data pollution)
- [ ] Export current state and re-import; verify structure/data

### 5.4 Bookmark Move/Delete Reliability
- [ ] Single item move
- [ ] Batch move (50 / 200 / 1000)
- [ ] Cross-folder subtree move
- [ ] Single delete / batch delete / folder delete
- [ ] Verify no flicker storm and no count mismatch

### 5.5 Reader Rendering
- [ ] Mixed markdown content renders fully
- [ ] Code blocks render with syntax block structure (especially long code blocks)
- [ ] Inline/block math render correctly
- [ ] Tables render correctly
- [ ] Markdown copy content is complete and ordered

### 5.6 UI Surface And Responsive Matrix
- [ ] Input Enhancement settings remain available under Settings → Input & Prompts after ChatGPT hydration replacement; Enter newline, list editing, and formula assistance still work in the replacement composer without remounting a configuration button
- [ ] Formula composer suggestions/preview and Prompt autocomplete/manager stay anchored, remain inside the visual viewport, and do not steal host Enter/IME behavior outside their active context
- [ ] Toolbar hover action, task progress, tooltip, and toast preserve the official action-row layout and clean up after dismissal
- [ ] Directory preview closes before compact/hide fallback; lower-right page controls remain one unwrapped icon-only cluster at narrow widths and do not cover the composer
- [ ] In-page Reader and Detached Reader share navigation, fullscreen/panel, short-height, settings, comments, Prompt picker, and Send behavior; header/footer actions remain reachable and the body is the only panel scroll owner
- [ ] Bookmarks workspace, Settings, Cloud Backup, Bookmark Save, Save Messages, shared dialogs, and Send keep pending/error/disabled states stable and never hide the primary/cancel action
- [ ] Unsupported-page popup remains readable and operable at 320px with localized copy and no horizontal overflow
- [ ] Validate widths 320/390/768/1024/1440px and height-constrained cases at 568/900px; repeat the narrowest reflow at 200% browser zoom
- [ ] Validate light/dark, English/Chinese long copy, default/reduced motion, keyboard-only Tab/Shift+Tab/Escape/Enter, and two instances where the Surface supports them
- [ ] No horizontal overflow, clipped control, unreachable action, double page/Surface scroll, viewport escape, duplicate host, stale scroll lock/listener, or console error

### 5.7 Performance Observation
- [ ] 3000 import operation remains responsive
- [ ] 1000 batch move remains responsive
- [ ] 1000 batch delete remains responsive
- [ ] No prolonged frozen UI observed

### 5.8 Cross-Browser
- [ ] Full product and UI Surface flow on Chrome MV3
- [ ] Full product and UI Surface flow on Firefox MV2
- [ ] Compare behavior parity (feature + text + resource)

### 5.9 Build Artifact Integrity
- [ ] `dist-chrome/manifest.json` equals `manifest.chrome.json`
- [ ] `dist-firefox/manifest.json` equals `manifest.firefox.json`
- [ ] KaTeX CSS + fonts present in both targets
- [ ] locales/icons/popup/background files present as expected

## 6. Expected Result Criteria
A run is considered pass only if all below are true:
1. No silent data loss (bookmark count and folder mapping stable after lifecycle operations).
2. No hidden residual records after delete-all + re-import.
3. Reader does not lose code blocks or break fenced rendering under long content.
4. No raw i18n keys visible in user UI.
5. Core automated gates and build gates are green.
6. Cataloged Surfaces have no clipped or unreachable controls, viewport escape, duplicate/stale hosts, focus loss, or page/Surface double scrolling in the required responsive matrix.

## 7. Defect Logging Template
For each failure, record:
1. Test ID
2. Browser + Platform + Extension build ID
3. Preconditions
4. Exact steps
5. Actual result
6. Expected result
7. Reproducibility (always/intermittent)
8. Artifacts (screenshot/video/console)
9. Suspected module

## 8. Recommended Run Cadence
- Every feature merge affecting bookmarks/reader/settings: run Sections 5.1~5.7.
- Every material UI-system change: run Sections 5.1, 5.2, 5.6, and the affected product flow on both browsers.
- Before release tag: run full Sections 5.1~5.9 on both browsers.
