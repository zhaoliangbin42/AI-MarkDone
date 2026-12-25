# Changelog

All notable changes to AI-MarkDone will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [6.5.5] - 2026-12-25

### Changed
- Insert or delete annotations one at a time or in batches from the message box. Search to narrow the selection. Click the trash icon again to confirm deletion.
- Include message numbers in export filenames so batches from the same conversation are easier to tell apart. Thanks to Xiaohongshu user @Jesse.
- Refresh Reader, Library and Settings with clearer layouts and controls that fit smaller windows.
- Group related settings and show choices such as theme and directory mode side by side.
- Place the reply outline beside the reply or at the left edge of the page. Open it on click, collapse it to an icon or show just the top one or two heading levels. Thanks to Xiaohongshu users @岁月不言 and @花花有点坏.

### Fixed
- Keep new replies in order in the Directory, Reader and exports as conversation history loads.
- Keep formula previews steady while typing and clear of the cursor. Scroll through large equations or fit them in the preview.
- Opening or switching conversations no longer reloads the page. Use Refresh message directory to load more history. Thanks to Xiaohongshu user @夜间光合作用.
- Keep your place in Reader when resizing text or switching to full screen. Improve navigation and search in long conversations.
- Fix issues with bookmark selection, backup merges and unfinished edits in annotations and PDF drafts.
- Improve keyboard navigation and prevent accidental actions while typing with an input method.

## [6.5.0] - 2026-12-09

### Added
- The Directory now groups older turns by date by default and keeps the latest 20 directly accessible. Open a group to scan timestamps and two-line summaries, preview a message or jump to the original. Existing Expanded preferences are preserved. Thanks to Xiaohongshu user @花花有点坏.
- Ask ChatGPT to load the full message history for the directory when opening a conversation. The page may reload once. This can be turned off in Reading & messages.
- Edit PDF drafts as Markdown with LaTeX and images, and preview PDF themes, paper size and margins before printing. Thanks to QQ user @                      .

### Changed
- Add grouped Markdown and formula controls and resizable panes to the PDF draft editor.
- Place Refresh message directory above Previous and Next, with its own visibility switch in Buttons → Directory.
- Simplify bookmark folder selection, align the Library window controls, and group bookmark import and export under More.
- Show a subtle AI-MarkDone credit on expanded previews and completion lists when space permits.
- Reduce page startup work and repeated processing of unchanged conversation content.
- Keep reply outlines, Reader navigation and highlight panels responsive with fewer repeated layout and rendering updates.
- Keep long-conversation searches responsive while preserving complete results and exact passage navigation.
- Update Reader pagination without redrawing the current message when new replies are appended.
- Show safe SVG diagrams at full vector quality in both Reader views. Complex cards appear as static images when capture succeeds and retain a description when it fails. Thanks to Xiaohongshu user @Jesse.
- Reduce duplicate work while typing Prompt triggers and preparing selected messages for export.
- Refresh an open formula preview sooner during edits and share in-flight highlight reads between the page and Reader.
- Explain when a formula preview cannot connect to its renderer and offer a retry for the current formula.
- Update the in-extension help to match current shortcuts, Settings, and export options.
- Speed up sorting and searching large Libraries, and reduce page stalls when ChatGPT displays or updates many message toolbars.

### Fixed
- Restore ChatGPT message discovery when the extension is turned back on without refreshing the page.
- Keep the current detached Reader content when the source tab returns an incomplete or outdated refresh response.
- Open annotation and highlight sources through Firefox's native tab API.
- Keep Directory and highlight jumps on the intended reply when ChatGPT remounts it during scrolling.
- Jump directly to the exact highlighted passage in ChatGPT, including replies with multiple content blocks.
- Apply changes to Enter-to-newline in the current ChatGPT composer as soon as the save is confirmed.
- Keep bookmark titles and destinations available for retry when saving fails.
- Disable folder destinations that would exceed the Library nesting limit and support arrow-key navigation in both folder pickers.
- Apply the same link and code settings when copying or saving message PNGs.
- Preserve other input enhancement preferences when changing a single setting.
- Share annotation refreshes when the page and Reader are open on the same conversation.
- Fit very long message PNGs to the canvas limits using the rendered segment sizes.
- Restore message tools when ChatGPT moves their toolbar or replaces a reply while keeping its action row.
- Recognize verified reply action rows at the conversation-turn level without borrowing another reply's controls.
- Keep message tools available when optional character counting fails, and preserve focused controls when interface language changes.
- Honor closing Reader, Bookmarks, or Save Messages during feature loading.
- Keep directory previews open when unrelated settings change.
- Recover formula preview when the renderer fails to connect, and let a later interaction retry the same formula.
- Recognize a verified landing after a long conversation jump when ChatGPT delays the final alignment check.
- Recover the Library when its background connection is briefly unavailable on open and reuse saved empty folder indexes.
- Keep the selected Directory reply in view when ChatGPT repositions its virtual conversation during a jump.
- Restore selection actions across nested reply content and prevent copying stale text after ChatGPT updates the reply. Thanks to Xiaohongshu user @章鱼哥今天也忙着宠爱自己.
- Keep an early Reader text selection from being cleared by opening focus.
- Keep the Reader heading outline legible when collapsed and match its expanded panel to the selected reading theme.
- Render chemistry equations and keep formulas readable when the browser blocks embedded print fonts. Cancel PDF exports while the print document is preparing.
- Typeset LaTeX bracket delimiters in direct PDF export and the PDF editor, including matrices and formulas inside tables. Thanks to Jingrui for the report.
- Recover clearly delimited TeX that ChatGPT displays as plain text, and preserve formulas in lists, quotes and tables across Reader and exports.

## [6.4.0] - 2026-11-10

### Added
- View current-conversation highlights in a Sticky panel with color filters, source navigation, recoloring and deletion. Float or dock the panel on the right and adjust its size; narrow windows temporarily return it to floating mode.
- Browse the current ChatGPT reply's heading outline beside the conversation. Reader and page outlines share hierarchy guides and responsive styling.
- Search obtained questions and replies in the current conversation, see separate results for matching occurrences, and locate passages when their positions can be verified. The search shortcut can be customized.
- Adjust directory preview text size independently. Thanks to Chrome user @Alex Wang.
- Use the message toolbar, character count and available timestamp in directory previews, with the same button settings as the original message.
- Configure Sticky visibility and pinned placement in Buttons settings.

### Changed
- Make text-selection toolbars more compact and use a highlighter icon for the Sticky entry.
- Refine navigation, selection and highlight controls, with consistent expanded surfaces and less redundant guidance.

### Fixed
- Keep Reader navigation steady when operation feedback appears or disappears.
- Keep preview copy menus open across pointer transitions and wrap preview tools within narrow layouts.
- Keep reply outlines below page menus and improve expansion with long headings on narrow screens.
- Explain when an old ChatGPT tab needs a refresh after the extension updates instead of silently failing to open Reader.
- Improve settings recovery after page wake and prevent Reader sessions from being lost or reopened after closing.
- Improve first-open detached Reader handling and keep reading available when bookmark loading fails.

## [6.3.0] - 2026-10-30

### Added
- Move and resize the annotation window beside the ChatGPT input; its position and size are remembered during the current page session. Insert current-conversation annotations and optionally delete them after insertion succeeds. Thanks to Xiaohongshu user @章鱼哥今天也忙着宠爱自己.
- Choose six Reader themes, enter a number to jump to a message, and hover the folded pager to browse all messages with previews. Thanks to QQ user @成长！ for the page-number suggestion.
- Choose whether to display captured images and charts within AI replies in Reader.
- Preview AI replies alongside questions in the page directory, with adjustable preview length. Thanks to Xiaohongshu user @舟遥遥以轻飏.
- Insert a saved Prompt into the input box from its manager.
- Choose links, code blocks, formula format and image links for Markdown exports; choose images or text placeholders for PDF, PNG and offline Markdown ZIP.

### Changed
- Refresh the Reader interface and improve PDF layout.
- In ChatGPT conversations with a verified identity, save new annotations to the local Library by choosing Save, without a separate persistence switch.
- Default the page directory and AI reply previews on, Enter-to-newline off, and formula PNG copy/save on while preserving existing preferences for these controls.
- Limit directory preview width on narrow pages and make selection highlight swatches smaller.

### Fixed
- Group AI reply preview settings with the page directory settings.
- Show the associated prompt time with a label when reply time is unavailable and the prompt time can be determined.

## [6.2.5] - 2026-10-21

### Added
- Configure keyboard shortcuts in Settings, with recording, conflict checks, per-command disable and clear controls, and restore-to-default actions. Existing copy and message-navigation preferences are preserved. Thanks to Xiaohongshu user @短片.
- Use mnemonic B/Y/R highlight shortcuts, H for highlighting, N for notes and P for prompt candidates, with platform-specific modifiers. Automatic backslash suggestions can be disabled independently.

### Changed
- Adjust ChatGPT conversation and input width from 50% to 500% with a numeric field and 25% decrease/increase buttons; 100% keeps the original layout. Thanks to @neuromaancer for the expanded-range contribution in PR #22.
- Further simplified annotation, Prompt, bookmark-saving, Send, and Reader settings windows, keeping common actions directly available and revealing less-used options on demand.
- Simplify the annotation editor by folding full source and secondary window actions away from the writing area. Choose Save to submit the annotation. Thanks to email user @qds19100.
- Choose individual annotations before copying, with no initial selection and an optional Prompt. Keep the selection after copying and delete it from the same window with confirmation; failed deletions stay selected for retry. Removed duplicate annotation settings, the timeline view, automatic deletion after insertion, and manual Prompt reordering while preserving saved records and custom templates.
- Improved the message export window with clearer grouping for message selection and export options, using Settings-style controls and dropdowns for format and rich content.
- Highlight supported text and complete formulas across table cells and mixed layouts, skipping unsupported visual blocks and controls. Partial inline code can also be marked. Thanks to email user @qds19100.
- Open saved ChatGPT messages with a direct message link when switching conversations; existing bookmarks and backups stay compatible.
- Identify Chrome or Firefox in feedback email subjects while keeping the same contact address and copy-email action.
- Reduce the lower-right page controls and icons to leave more room for ChatGPT’s own buttons. Thanks to Xiaohongshu user @Jar Sin.
- Explain how to enable ChatGPT’s native Enter-to-newline behavior through the avatar’s Settings → Keyboard menu, and when the extension option can be turned off.

### Fixed
- Keep new ChatGPT replies available to bookmarks and the directory when streaming placeholders acquire their final message identities.
- Keep current-message exports and Reader visual assets aligned with the published conversation content.
- Close the correct Reader window with Escape from its header while preserving nested dialogs and text composition.
- Restore page-width adjustments for ChatGPT's current conversation and input-box layout, including widths below 100%. Thanks to Xiaohongshu user @Serein.
- Keep manually opened Prompt candidates near the caret, visible while scrolling and usable when automatic suggestions are off. Include title search and clear empty/loading-error states.
- Keep Library search text intact while typing, including Chinese input, when selection changes refresh the panel.
- Keep highlight colors available for supported content beside partial formulas. Empty selections no longer offer colors, and unsafe saves explain how to retry without silently dropping selected parts.
- Change saved highlight colors without deleting and selecting the text again. Thanks to email user @qds19100.
- Keep decorative icons from disabling highlights for surrounding text.
- Keep Reader fallback links accessible by keyboard while annotation windows open.
- Improve Markdown copying for complex rendered formulas.
- Keep directory, bookmark and Reader navigation on the same verified message target as history loads or positions change. Interrupted and timed-out requests no longer jump later.
- Offer an explicit new-tab link when a message cannot be located, without refreshing the current page. Keep the in-page Reader open until location succeeds.

## [6.2.0] - 2026-10-13

### Added
- Save supported ChatGPT diagrams, charts and cards in an offline Markdown ZIP with image attachments and explanations for unavailable content.
- Choose static images or text placeholders for rich blocks in PDF and PNG exports.

### Changed
- Write annotations in a movable window with minimize, expand and explicit close controls. Clicking outside no longer closes it; annotations submit only when you choose Save. Thanks to email user @qds19100.
- Bring Prompt, export, Send, Reader settings, annotation tools, backup review and the popup into the shared workspace appearance, with clearer Chinese and English guidance.
- Show the message directory by default on new installations while preserving existing settings.

### Fixed
- Save toolbar bookmarks when older messages load and reply numbers change while the save dialog is open.
- Locate the correct annotation or highlight passage after content or layout changes, including marks opened from Library. Thanks to Xiaohongshu user @三分钟热度.
- Restore the directory and reply controls after conversation switches and delayed loading, and keep regenerated replies attached to their current content.
- Preserve code fences, language identifiers, indentation, blank lines and inline code in ChatGPT's updated code display; keep following paragraphs outside code blocks and exclude Run controls from copied text. Thanks to email user @oxwo277.
- Fix blank message PDFs caused by a conflict with ChatGPT's print view. Thanks to QQ user @成长！
- Improve PDF layout for wide tables, long code and formulas, and wait briefly for images before printing.
- Keep selected messages in source order without duplicates across Markdown, PDF and PNG exports.
- Include visual-only replies in the directory, preserve available chart data in Markdown, and keep numeric metric cards out of the heading outline.
- Keep Reader and exports readable when preserved source is empty, and refresh Reader when source links change.
- Apply saved theme and accent choices to the popup, label compact Prompt actions, and keep long choices and Send controls usable in narrow windows.
- Stop cancelled image preparation, retain images while printing, and release temporary image resources when their views close.
- Explain when a directory jump cannot locate its reply instead of failing silently.

## [6.1.0] - 2026-10-02

### Added
- Added a searchable Feature overview with grouped function names and explanations, including entry points and useful shortcuts.
- Added full-screen mode beside Close in the management panel's top-right corner, without a separate title bar.
- Added Cherry pink, Bay blue, Light pink, and a custom RGB hex color editor; removed duplicate blue and purple presets while preserving saved colors.
- Added shared options to keep links and omit code blocks in Reader, Markdown copy, and message exports.
- Added shared Copy, Annotation, and Highlight visibility switches for page and Reader selections.
- Added a dedicated Buttons settings page with live previews, individual visibility switches, and page/message button pins.
- Copy the matching question and AI reply together with short role headings.
- Export and import settings as JSON, review changes by category, and restore the previous configuration without including saved content or credentials.
- Copy or save formula assets directly from composer previews, with separate button preferences for replies and composer formulas.

### Fixed
- Hovering pinned message actions no longer expands the toolbar drawer; hover More to open it.
- Keep the Directory growing as older replies load, even when ChatGPT temporarily hides their prompts or switches the visible message window.
- Corrected Settings card padding, group dividers, configuration-transfer spacing, and pin alignment.
- Keep formula previews visible after closing delimiters and when focusing a saved draft; show whether Input enhancement is enabled in its page control.
- Follow the current Directory entry after history loads and ignore host markers without a visible box when tracking scroll position.
- Keep keyboard focus while switching button groups and tighten their navigation spacing.
- Recover full conversation data fetched before a ChatGPT route change, and update the Directory while messages continue loading.
- Copy selected code fragments without adding code fences or altering formula-like text, and keep partially selected formulas complete.
- Capture the reading position before sending and preserve it through focus changes and repeated ChatGPT scrolling updates.
- Keep the Directory expanded while moving between its entries and preview, and close both after leaving the interaction area.
- Keep lower-right page controls floating if ChatGPT replaces extension styles during a page update.

### Changed
- Grouped Feature overview, Changelog, FAQ, About the author, and Feedback below Settings in the same scrolling list; kept Mappamory and Buy Me Coffee at the bottom.
- Unified labels for questions, reusable prompts, annotations, excerpts, and the separate reader, and corrected bookmark-excerpt descriptions.
- Hover over Copy to copy an image above or the matching question and reply below; use the same layout and distinct conversation icon in Settings.
- Separate configuration files, Library preferences, cloud backups, and local backups into clear settings groups.
- Removed the composer Input enhancement button and its button-settings group; the annotation entry is enabled automatically when annotations exist.
- Control message time and character counts independently, and configure Copy PNG without moving its secondary action.
- Docked Previous/Next arrows above the bottom-right brand button, with the existing visibility switch and keyboard shortcuts preserved.
- Show the complete formula assistant in Settings, including inline, display, and completion examples; remove misleading Directory and composer-entry previews.
- Reuse formula renders, limit pending preview work, and disable stale exports immediately when input changes.
- Reject newer or unknown settings files before import and protect newer stored settings from older clients.
- Moved Reader-only preferences into a compact panel under the Reader header and clarified the existing code syntax highlighting option.
- Composer formula previews now follow the text caret instead of mouse hover.
- Grouped Settings controls by purpose and clarified where each option appears and what it changes, including formula buttons, image exports, selection actions, annotations, and page navigation.
- Refreshed the default accent with sapphire blue while preserving existing color choices.

## [6.0.0] - 2026-09-25

### Added
- Added persistent blue, yellow, and coral highlights for selected ChatGPT and Reader text, with shared management in the Library.
- Added direct ChatGPT page annotations and an “Insert and delete” action that removes a note only after insertion succeeds.
- Expanded local Library import/export and Google Drive backups to include saved bookmarks, highlights, annotations, and folders; older bookmark-only files and snapshots remain readable.
- Added select-all and invert actions to shared Library batch selection.

### Changed
- Reworked most of the Library and Settings interface, organized Settings into searchable categories, and moved Input Enhancement options into Settings because they are usually configured once and reused.
- Message actions now use a compact hover toolbar, while lower-right page actions open from a drawer. Character counts now include message timestamps.
- Replaced the AI-MarkDone logo across the extension and refreshed the Directory preview and interaction styles.
- Directory previews now support adjustable lengths, and Preview and Expanded modes use the same message content.

### Fixed
- Adapted message actions, selection controls, timestamps, and Directory behavior to ChatGPT’s September 24 website update.
- Improved Directory and Previous/Next navigation through long conversations, including messages that are not currently mounted.
- Fixed incomplete content in Expanded Directory mode and made selected-text actions more reliable.
- Improved highlight persistence and placement for selections across lines and paragraphs, while keeping unsupported block content excluded.
- Restored the composer annotation button beside ChatGPT's updated add button when the conversation has annotations, added color and delete actions to saved highlights' page markers, and clarified when a page refresh is needed after an extension update.
- Kept the Directory preview open while moving the pointer from a rail item to its preview actions.
- This is a broad update, and some interface details will continue to be refined. Feedback on Settings categories and everyday use is welcome.

## [5.4.1] - 2026-08-26

### Added
- ChatGPT now has an on-demand full-message loading action in the lower-right corner of the page. Click it after entering a conversation to load the available conversation messages into the shared content pool.

### Changed
- The directory, Reader, and export flows now use the same complete message collection after full-message loading is triggered.

### Fixed
- Fixed incomplete multi-message exports. Thanks to Xiaohongshu users @Elina and @忧郁的鳖老仔.

## [5.4.0] - 2026-08-22

### Changed
- ChatGPT: User prompts that hydrate after their message shell mounts are now picked up without waiting for another history load.
- ChatGPT: Historical messages that load later now fill their stable page slots instead of being appended to the end of Reader and multi-message export order; empty slots add no Markdown conversion or content-token churn.
- ChatGPT: Message toolbars and current-message Copy, Reader, Export, selection copy, and annotations now use the mounted message DOM directly instead of waiting for content-pool admission. The accumulated pool uses stable message IDs plus the page's outer slot order, so host `conversation-turn-N` renumbering cannot scramble already loaded messages.
- ChatGPT: Simplified content capture to use completed message DOM as the only body source. Official action rows trigger one debounced scan, loaded messages remain in a tab-local conversation pool across DOM virtualization and SPA navigation, unchanged completed messages no longer repeat Markdown conversion when remounted, and formulas use their own DOM parser path without waiting for conversation discovery.
- ChatGPT: Removed the passive Graph bridge, discovery retry controls, active conversation requests, polling, and per-message retry timers. The directory now intentionally represents only content loaded during the current page lifecycle.
- ChatGPT: Added a Settings slider for long-distance Directory/Bookmark/Reader/Stepper navigation, from 1000 to 5000px in 400px steps, while preserving adaptive correction and cancellation.


## [5.3.0] - 2026-08-20

ChatGPT's recent website updates made the page more incremental in some
conditions, especially on slower connections. This release strengthens the
content-discovery path so the directory can recover more of the conversation
instead of relying only on content already mounted on the page.

### Added
- ChatGPT: A Content Discovery Status card in Settings shows which discovery path is active, whether hidden history may exist, and pending work, with a one-click "Retry discovery" action and a copyable diagnostics snapshot for feedback.
- ChatGPT: Enabling the extension on an already-open ChatGPT page now activates it without a manual reload.
- ChatGPT: Select any text in a reply to annotate it directly on the page. A floating toolbar uses the selection geometry (with a bounded pointer-release fallback), saved annotations pin a button in the gutter right of the text column, and a chip embedded in the input box (next to the Markdown enhancement button) shows the annotation count — click it to open the manager for current/all views, search, locate/edit, single delete, and current-conversation insertion. A master toggle in Settings → ChatGPT controls the whole feature (default on). Page annotations share the Reader's local storage, so they stay in sync across the page and the Reader.

### Fixed
- ChatGPT: Repaired passive conversation discovery so a complete later Graph can expand the shared content pool after DOM-first or partial Graph discovery, while preserving strong message bodies and keeping invalid branch/order changes fail-closed.
- ChatGPT: A reply that briefly pauses while generating is no longer permanently recorded with incomplete content; when completion evidence arrives, the shared pool upgrades the body so word counts, Reader, copy, formulas, and export all self-correct.
- ChatGPT: Replies that failed or were deferred during a quiet page now retry on a bounded schedule, so a finished reply no longer stays missing from the directory, Reader, word counts, or export.
- ChatGPT: Recovered newly generated replies when ChatGPT mixes wrapper-shaped history with role-shaped DOM hydration; a late official action row now remains a bounded wake/completion fallback without becoming a second content source.
- ChatGPT: Conversation history capture now also works when the page requests its data before the address shows the conversation id, and the current conversation's captured history is protected from being discarded during quick navigation.
- ChatGPT: After a missed capture, reopening a restored page or pressing "Retry discovery" recovers the full conversation history without any additional conversation requests.
- ChatGPT: Long-background pages now reconcile passive conversation evidence when a frozen document resumes, while coalescing nearby `resume`/`pageshow` signals into one recovery pass and keeping the zero-request boundary.
- ChatGPT: Page annotation actions now reset cleanly after create/edit/cancel/delete, so a later selection can open the toolbar again reliably; the selection toolbar uses two independent circular buttons beside the mouse release point, preserving the existing blue icons without a large outer capsule. Ordinary annotation insertion no longer adds an implicit Prompt. Toolbar, marker, and composer-chip actions now expose clear labels, and a stale selection reports a retryable failure instead of doing nothing.
- ChatGPT: The page annotation manager no longer treats storage failures as an empty list, and the All view now shows and searches each annotation's source conversation.

### Changed
- General: Updated the sponsor thank-you list. Thank you everyone for your support—it makes me very happy!
- Reader: Reading position now remains available across message switching, Reader close/reopen, in-page content replacement, and the detached/bookmark Reader profiles for the current page lifecycle; refreshing the page still resets it.
- ChatGPT: The content snapshot now honestly reports whether the whole conversation is known, instead of implying completeness when only the visible part was discovered.
- ChatGPT: Reduced page-side consumer work during selection and rendering by sharing one selection frame, deferring canonical Markdown/evidence work until Copy or Comment, separating Reader persistent annotations from transient selection UI, and consolidating toolbar, navigation, formula, composer, and overlay lifecycles without changing the content discovery contract.
- ChatGPT: Further reduced steady-state page pressure by scoping rendered-unit candidate collection to the active selection, filtering composer rebinds to relevant mutations, short-circuiting delegated formula parsing outside enabled replies, and skipping unchanged toolbar/Reader annotation derivations.
- Prompts: With autocomplete suggestions open, the `\\` trigger and keyboard actions are shown directly in the list; ArrowRight explicitly inserts the selected Prompt composed with current page annotations through the existing Reader export semantics, while Enter/Tab remain ordinary Prompt insertion.

## [5.2.1] - 2026-08-11

### Fixed
- ChatGPT: Restored the directory rail when website hydration or host replacement would otherwise make it unavailable. Thanks to Xiaohongshu user @影 and everyone who shared feedback in Xiaohongshu and the QQ group.
- ChatGPT: Kept the directory highlight aligned with the complete message currently in view, including long replies and virtualized assistant surfaces.
- ChatGPT: New and first replies now enter the shared content pool reliably, keeping toolbars, word counts, Reader, formulas, copy, export, navigation, and bookmarks synchronized without additional conversation requests.
- ChatGPT: Continued passive Graph and stable DOM discovery across common conversation routes, including pages without a changing conversation URL, while preserving official controls and avoiding POST observation.
- ChatGPT: Fixed page-width settings not being restored after a page reload. Thanks to Xiaohongshu user @秒睡大王.
- ChatGPT: Fixed selected Markdown copy for newly generated replies by using the same canonical content consumed by Reader and word counts.
- ChatGPT: Aligned official-page atomic selection highlighting with Reader for code, formulas, tables, images, and structural Markdown units.

### Changed
- ChatGPT: Directory, toolbars, message navigation, and the stepper now share one atomic page projection instead of maintaining separate discovery and recovery paths.

## [5.2.0] - 2026-08-07

千呼万唤始出来，AI-MarkDone 5.2.0 终于来了。

前几天 ChatGPT 网站进行了一次页面更新，表面上看起来变化不大，但实际上页面内部的组织方式发生了较大调整，导致 AI-MarkDone 的内容识别出现问题。

目录条、阅读器、导出、字数统计、公式识别、书签等功能，本质上都依赖同一套内容识别能力。因此识别链路出现问题后，这些功能也出现了不同程度的异常。

感谢这段时间大家的反馈、测试和催更。这次我不仅修复了表面问题，也重新整理了内容发现、页面适配和功能消费链路，让这套能力更加可靠、稳定，也更有体系。

1. 公式显示方式发生变化

   ChatGPT 调整了公式在页面中的显示方式，导致之前的识别方式无法正确找到公式内容，复制时可能变成普通文字。这次重新适配了公式识别和复制逻辑。

2. 消息加载方式发生变化

   ChatGPT 不会一直把所有消息同时显示在页面上，而是根据需要加载和显示部分内容。旧版本容易把当前看到的内容误认为全部内容，因此目录、阅读器、导出和字数统计可能出现内容不完整的问题。

   这次重新整理了内容发现链路：页面中的消息会先被统一识别，再由适配层整理成稳定的内容，目录、阅读器、导出、复制、书签和字数统计都从同一套内容中读取。这样既减少了各个功能之间的不一致，也能更好地应对以后的网站更新。

![5.2.0 内容识别架构](docs/assets/changelog/5.2.0-content-architecture.svg)

## [5.1.1] - 2026-08-05

Thank you for all your support—AI-MarkDone has earned the Chrome Web Store's Featured badge! I’ll continue holding every release to a high standard, with the goal of giving everyone who uses ChatGPT a better experience on the web.

Recent ChatGPT website changes could cause the directory rail and message word counts to stop working. Thanks to everyone who reported it; this release restores those paths and adds Reader annotation workflows.

1. Added local Reader annotation persistence. Thanks to GitHub user @KryogenBlue.
2. Added a centralized Reader annotation manager. Thanks to Xiaohongshu user @小红薯67542EF1.
3. Added `Ctrl/Cmd+Enter` to save annotations while Enter remains a newline. Thanks to Xiaohongshu user @小红薯Jesse.
4. Upgraded ChatGPT content discovery to stabilize the Reader directory rail and message word counts. Thanks to the Xiaohongshu community.
5. Added configurable `Ctrl/Cmd+C` and `Ctrl/Cmd+Shift+C` shortcuts for canonical Markdown selection copy.

## [5.1.0] - 2026-08-04

大家好，最近网站有一定的更新，导致目录条和字数统计等功能可能失效。感谢各位反馈的小伙伴，我抽空修复了这个问题，欢迎大家更新使用。

1. 增加阅读器注释内容的持久化（感谢 GitHub 用户 @KryogenBlue）。
2. 在阅读器中增加批注汇总能力（感谢小红书用户 @小红薯67542EF1）。
3. 注释支持 `Ctrl/Cmd + Enter` 保存，普通 Enter 继续换行（感谢小红书用户 @小红薯Jesse）。
4. 升级了内容发现链路，解决了阅读器目录条以及字数统计等不稳定的问题（感谢小红书各位群里的小伙伴）。
5. 局部复制支持 `Ctrl/Cmd+C` 或 `Ctrl/Cmd+Shift+C` 快捷键，可在设置里配置。

## [5.0.2] - 2026-07-26

### Fixed
- ChatGPT: Fixed inaccurate directory navigation in long conversations. Thanks to @念即观 | Mind is Vision and the many users who shared feedback.
- ChatGPT: Atomic selection copy now uses plain Markdown text, preventing formulas from becoming incorrect when formatted Markdown is pasted into Markdown editors. Thanks to QQ user @盐焗小星球.
- ChatGPT: Improved the stability of ChatGPT message statistics. Thanks to Xiaohongshu user @伊拉克大灭霸.

## [5.0.1] - 2026-07-20

### Fixed
- ChatGPT: Kept the directory, Reader, export source, and message-toolbar word count synchronized when completed new replies appear, without requiring a page refresh or reading authentication information.
- ChatGPT: Restored Reader content and message-toolbar word counts when long conversations remount visible replies during virtualization.

## [5.0.0] - 2026-07-19

### Added
- ChatGPT: Added a default-on Input Enhancement control center beside the composer attachment button. Settings can hide the entry entirely; its popover separately controls Enter-newline, ordered and unordered list authoring, visible bold markers, inline/display LaTeX preview, and formula-only `\\` completion from a 1,250-item LaTeX Workshop-derived catalog. The formula catalog deliberately excludes LaTeX Workshop `@` shortcuts.
- ChatGPT: Selecting a complete formula, code span or block, table, image, heading, list item, quote, or divider directly in an assistant response now highlights the whole unit and copies its Markdown source, while partial and unsupported selections keep ChatGPT's native behavior.
- Bookmarks: Added localized QQ and Xiaohongshu community invitations to the Feedback page in Chrome and Firefox, with the full uncropped invite images, QQ group number, Xiaohongshu invite expiry guidance, and a follow-account fallback for joining through Xiaohongshu.
- Bookmarks: Added a dedicated Mappamory page with a bilingual product introduction, current map-based contact and local-data capabilities, App Store and website links, and two product visuals.

### Fixed
- Settings: Language changes now consistently keep the latest selection across cold startup, rapid switching, formula-only sites, and the unsupported-page popup; failed saves restore the last persisted language instead of appearing to succeed.
- ChatGPT: Kept the directory, Reader, message export, bookmarks, and navigation aligned with the complete conversation when ChatGPT virtualizes long chats by passively observing the page's own conversation graph responses, including transient graph refresh failures, branch changes, Reader refreshes, and off-screen targets; partial hydration windows are no longer treated as complete history.
- ChatGPT: Prevented closed or rapidly reopened AI-MarkDone dialogs and panels from leaving an invisible full-viewport layer or page scroll lock behind, which could otherwise make the ChatGPT page stop responding to clicks until refresh.
- ChatGPT: Centered the Input Enhancement switch thumb inside its track in both enabled and disabled states, including narrow layouts and 200% reflow.
- Bookmarks: Prevented the mobile filter toolbar and bookmark metadata from clipping or overlapping, while keeping row actions reachable after selection or keyboard focus.
- ChatGPT: Deep Research reports now show the standard message toolbar below the report and open with complete Markdown content in Reader and the shared copy, export, Save Messages, and bookmark flows, without collecting uploaded files or internal tool output.
- ChatGPT: Complete atomic selections now keep canonical Markdown source even when the host formula copy handler writes visual text later in the same event, and formula selection reuses the shared reversible TeX extractor instead of guessing from visual glyph text.
- ChatGPT: Inserting or splitting a middle ordered-list item now shifts later continuous siblings, while exiting an empty numbered item closes the remaining numbering gap.
- ChatGPT: Markdown list editing now confirms the active CommonMark structure before rewriting text, renumbers loose ordered lists across blank lines, supports blockquoted lists and explicit continuation indentation, exits valid empty markers without requiring trailing spaces, and falls back to a plain newline for indented code or marker-like non-list text.
- ChatGPT: Removing a middle ordered-list marker now keeps its text aligned as a continuation, renumbers later continuous siblings, and lets a second Backspace join the text directly to the previous item.
- ChatGPT: Kept the Input Enhancement button mounted and composer editing bound after ChatGPT replaces nested hydration shells during page startup.
- ChatGPT: The Input Enhancement button now uses the AI-MarkDone tooltip and stays outside the official attachment tooltip trigger.
- ChatGPT: Widening the ChatGPT conversation now widens the composer input bar by the same amount.
- ChatGPT: Restored the original Copy hover sequence: hovering Copy opens the PNG action above while the main tooltip remains below, moving onto the PNG action shows its tooltip above, and the overlap-tolerant pointer bridge keeps the action fixed and clickable.
- ChatGPT: The right-side directory now updates when the conversation view is replaced after adding a new message.
- UI: Prevented panels, dialogs, popovers, and host-integrated controls from clipping, escaping the viewport, or hiding primary actions on narrow and short layouts, and aligned live theme and locale updates across transient surfaces.
- Export: Restored separate image-rendering and total-export progress for Save Messages PNG, including Markdown compilation, layout, segment rendering, encoding, and finalization statistics without changing the single-long-image output path.
- Export: Restored message PNG generation to the proven content-side path, removed the unreliable iframe handshake from Copy PNG and Save Messages PNG, and fixed long cards so code, tables, and formulas render without horizontal clipping.
- Settings: Fixed saved interface language not being applied to lazily loaded Reader, Bookmarks, Settings, and export surfaces until the language was manually switched away and back.
- Settings: Added a default-on ChatGPT switch for copying complete local selections as canonical Markdown; disabling it immediately restores the website's native selection and copy behavior.

### Changed
- Release: Chrome and Firefox are now the supported browser targets; Safari is no longer part of the build, validation, or distribution workflow.
- Bookmarks: Refined the About and Feedback pages with clearer introductions, a more structured creator profile and project story, scan-friendly community cards, and improved responsive presentation; Mappamory promotion now lives in its own page instead of the About page.
- Export: Save Messages combines selected messages into one long PNG and lowers the effective scale only when the browser Canvas budget requires it.
- Export: Copy PNG and Save Messages PNG now share one content-side `message-card-v1` renderer, while trusted-TeX formula assets keep their on-demand extension renderer.
- Formula: PNG, SVG, and MathML assets now use one consistent formula renderer when trusted TeX source is available. Formulas whose source cannot be recovered keep a compatible PNG path instead of producing misleading vector or MathML files.
- Settings: Consolidated the former ChatGPT Markdown and Enter-newline switches into one Input Enhancement availability setting. Existing choices migrate without loss, while detailed preferences remain in the composer popover.
- ChatGPT: Refined the Input Enhancement popover into a compact grouped tool panel with a clearer master state, lightweight editing and formula sections, and space-efficient list-type controls.
- UI: Refined the Reader, Bookmarks and Settings workspace, composer tools, Prompt and formula surfaces, save/send dialogs, toolbar controls, feedback, and unsupported-page popup with more consistent hierarchy, spacing, focus states, and responsive behavior while preserving existing workflows and visual identity.
- Performance: Production extension scripts are now safely minified with enforced bundle budgets, substantially reducing installed code size without changing toolbar behavior.
- Performance: Reduced ChatGPT idle-page work and large bookmark batch costs by replacing repeated full scans, removing official-navigation DOM write loops, and cancelling deferred scans during teardown.
- Performance: Shared ChatGPT message discovery and navigation updates across the right-side directory and lower-right controls, avoiding duplicate observers, unchanged-page scans, and redundant message-position DOM writes.
- ChatGPT: Made message-toolbar recovery event-driven across streaming updates, individual host removal, delayed action rows, and full conversation-root replacement without routine page-wide rescans.
- Performance: Shared route and formula observers across ChatGPT runtime features, avoided unchanged-settings formula rescans, and invalidated cached message content only when its owning message changes.
- Performance: Consolidated formula-content discovery into its existing shared controller and removed the formula-only runtime's duplicate observer and discovery pipeline.
- Performance: Deferred per-message task-progress UI until it is used and removed inactive tooltip observers, cutting the 200-message toolbar shadow tree by about 21% without removing actions.
- Performance: Moved Reader, bookmarks, save dialogs, and Copy PNG out of the ChatGPT startup bundle into feature-specific extension modules, while keeping their first-use triggers and cross-browser behavior intact.
- Performance: Made message PNG export rely on its closed stylesheet instead of copying hundreds of host computed styles per node, omit bitmap-invisible MathML, constrain wide formulas, and split long Markdown by message section and top-level block.

## [4.8.0] - 2026-07-11

### Added
- Reader: Added an annotations list in the Reader header, with ordering by creation time or by text position and per-annotation deletion.
- Reader: Added a code-block word-wrap toggle, with LaTeX and TeX blocks wrapped by default.

### Changed
- Reader: Annotation copy/export and Reader Send annotation insertion now follow the configured annotation order.

### Fixed
- Formula: SVG copy and save now produce compact standalone vector files without embedded page HTML or fonts, while preserving Chinese text, long formulas, and natural proportions.
- Prompts: Clicking an autocomplete suggestion now reliably inserts it instead of doing nothing.
- ChatGPT: Moved the AI-MarkDone bookmarks panel entry from the ChatGPT header into the lower-right page controls so it no longer interferes with third-party selection translation popups.
- ChatGPT: Hid the right-side directory rail's internal scrollbar while keeping long directories scrollable.
- Reader: Reader settings rows now keep their label and help text readable on short screens, with the settings dialog scrolling instead of compressing fields.
- Reader: The annotations list now keeps a fixed bounded panel and scrolls annotations internally, preventing long lists from clipping the top controls or growing with annotation text length.
- Reader: The annotations list now uses the shared modal focus and keyboard contract, so Escape closes only the list and keyboard delete does not open the annotation editor.
- Reader: Kept annotation sorting inside Reader settings instead of duplicating it in the global Settings page, and aligned annotation-list typography with shared tokens.
- Reader: Annotations created from the first rendered heading or other structural text now keep a real text position, so text-position sorting no longer pushes them to the bottom.

## [4.7.0] - 2026-06-28

### Added
- Bookmarks: Added ChatGPT page-level bookmarks from the lower-right page controls. Page bookmarks save the current conversation URL and title, appear in the existing bookmark manager, and can be filtered separately from message bookmarks.
- Prompts: Added a unified local Prompt Library with ChatGPT composer `\` autocomplete, four default prompts for Humanizer Skill polishing, prompt optimization, Skill Creator generation, and natural translation, a lower-right Prompts button, shared Reader prompt management, safe Reader prompt migration, and Reader annotation export that reuses the same prompts.
- Prompts: Added a portable JSON Prompt Library model and safe merge planner for future manual backup or sync work, without adding Prompt cloud sync in this version.
- Settings: Added an optional ChatGPT “Enter inserts a new line” toggle. When enabled, plain Enter creates a newline in the ChatGPT composer, while the send button and Cmd/Ctrl + Enter still send.
- Settings: Added a Prompt autocomplete toggle so users can turn off `\` suggestions in the ChatGPT composer and Reader send box while keeping the Prompts manager available.
- Settings: Added a ChatGPT chat-width slider that can widen the conversation area from normal up to 200%.
- Settings: Added a slider for ChatGPT directory right spacing so users can add extra room when browser scrollbars overlap the right-side rail.
- Settings: Added a Buttons & Entrypoints subpage that centralizes all visible button toggles, including message toolbar actions, lower-right ChatGPT buttons, and formula hover actions.
- Settings: Added Reader workflow controls to the bookmark settings page while keeping Reader-only display controls inside the Reader settings dialog.
- Formula: Added separate formula source format choices for clicking a single formula and for copying or saving Markdown source, with Markdown dollar, LaTeX bracket, raw LaTeX, equation, and equation* formats.

### Changed
- Bookmarks: Removed the obsolete platform filter from the bookmarks manager and kept search, page/message filtering, sorting, and import/export actions on one toolbar row.
- ChatGPT: The AI-MarkDone directory rail now defaults on and can still be turned off from Settings.
- Prompts: Prompt triggers are now saved and shown as plain text while still matching ChatGPT composer `\` autocomplete.
- Prompts: Built-in default prompts are now fixed English seed records, including the OpenAI Codex Skill Creator GitHub reference for the Skill Creator default.
- Prompts: Disabled prompts now stay in the manager, keep their trigger reserved, and are hidden from composer autocomplete and the Reader prompt picker until re-enabled.
- Prompts: The Prompt manager is wider and taller, keeps editor actions visible with an internal scroll area, supports bounded prompt-content resizing, supports page-session drag placement, and keeps drag-handle ordering reused by autocomplete and Reader prompt lists.
- Prompts: Unmodified built-in prompts stay managed and can receive default seed updates, including same-version pre-release text changes, while edited defaults become user-owned prompts and are no longer overwritten.
- Prompts: The Skill Creator default now points to the full OpenAI Codex sample Skill package and asks for one self-contained code-block prompt that embeds every generated Skill file, while legacy Reader migration keeps the point-by-point annotation prompt without restoring the other untouched Reader defaults.
- Reader: The Reader content width control is now a bounded slider instead of a numeric field.
- Formula: Markdown copy and Markdown export now apply the selected formula source format at the source-output boundary without changing Reader display or PDF/PNG rendering.

### Fixed
- Prompts: The Settings, Reader, Detached Reader, and lower-right ChatGPT entries now open the same Prompt manager, row clicks edit prompts consistently, stale legacy Reader prompt counts are gone, and the manager stays fixed-width with internal scrolling so it is not clipped by the bottom of the page or by a resized editor textarea.
- Prompts: Reader annotation copy and Reader Send popover comment insertion now fetch enabled prompts directly from the shared Prompt Library on demand; legacy `reader.commentExport.prompts` is migration-only and no longer acts as a runtime prompt snapshot.
- Prompts: Improved ChatGPT composer prompt autocomplete positioning so the suggestion popover anchors to the current text cursor and keeps short lists close to the cursor.
- Prompts: ChatGPT composer `\` autocomplete now claims Enter as prompt confirmation as soon as the candidate box is open, without requiring the Enter-newline setting.
- Prompts: Fixed the Prompt manager appearing at the top-left of ChatGPT during page load when theme settings sync before the composer is ready.
- ChatGPT: Lower-right page controls now follow live light/dark theme updates, keeping button icons readable in dark mode.
- Reader: Reader and Detached Reader Send popovers now support the shared `\` Prompt autocomplete, with suggestions anchored to the textarea cursor and detached when the popover closes.
- Reader: Detached Reader sending now uses the full SendPort flow, prepares the source ChatGPT page before submit, and activates the source tab before triggering the official send action.
- Reader: Selecting text inside code blocks, inline code, or tables now keeps copy, annotations, and sticky pins limited to the exact selected text instead of expanding to the whole Markdown block.

## [4.6.0] - 2026-06-18

大家好啊，这次更新酝酿了很久，也做了一次比较大幅度的升级。

这段时间我一直想解决一个很具体、也很烦人的问题：ChatGPT 长对话真的太容易卡了。我自己是 Pro 用户，用 Pro 模型时，每一条消息都很长。实际用下来，超过三条长消息之后，网页就已经明显卡得动不了了；哪怕打开阅读器，也只能缓解，不能从根本上解决。

从原理上讲，问题并不神秘。ChatGPT 页面本身要渲染非常重的 Markdown，尤其是公式很多的时候，渲染压力会非常大。只要你还在 ChatGPT 页面里操作，不管是滚动、点击、复制，还是打开插件界面，都多少会被这个页面的渲染压力拖住。ChatGPT 官方其实也做过优化。大概从 4 月底开始，网页逐渐变成增量加载模式，旧消息会被适当卸载，以降低整体渲染压力。但即便如此，长消息本身带来的渲染压力还是没有办法彻底消失。

所以这次我换了一个思路：既然 ChatGPT 页面本身卡，那能不能跳出这个页面？

### 原理解析

AI-MarkDone 原本就有阅读器能力：在 ChatGPT 页面中发现消息、提取内容、整理结构，然后在阅读器里重新渲染。既然已经能提取消息，那么我就在想，能不能把这份阅读器内容放到一个独立的扩展页里打开？

查了一圈浏览器扩展文档之后，我发现这是可行的。扩展页可以通过浏览器 runtime 和原始 ChatGPT 页面建立桥接。也就是说，独立页负责渲染一个完整的阅读器，原 ChatGPT 页面负责提供内容、发送、刷新、定位等能力；两边通过浏览器内部通信保持连接。

这样一来，阅读本身就不再受 ChatGPT 官方网页的 DOM 和 Markdown 渲染压力影响。独立阅读器跑在扩展自己的页面里，页面更干净，渲染压力也更可控。你仍然可以刷新、发送、定位原文，但主要阅读体验已经从卡顿的 ChatGPT 页面里抽离出来了。

当然，真正做起来并不是把阅读器搬过去这么简单。因为涉及原页面和独立页之间的桥接、会话、刷新、发送、定位、书签、主题、公式样式等一整套对齐，所以这次重写和补齐了不少底层链路。既然都叫阅读器了，我也顺手把一些原本藏在设置里的阅读功能搬回阅读器内部：现在可以直接调节字号、宽度和显示方式。

说实话，我现在自己更喜欢在阅读器里继续对话。它既能避开长网页卡顿，又有注释、Sticky、复制、书签等一堆顺手的小功能。还没试过阅读器的朋友，尤其是经常读长对话的朋友，真的建议试试。

### 隐私说明

AI-MarkDone 当前没有任何联网功能，代码也全部公开在 GitHub 上。如果你不放心，可以把 GitHub 链接发给 ChatGPT，让它帮你一起看代码。

插件里的内容发现链路，本质上是为了复制 Markdown、导航栏、阅读器、书签和导出这些功能服务的。只有能读取当前页面里的内容，才可能支撑这些能力。新的独立阅读器也是一样：它是在浏览器管理的扩展页里运行，通过浏览器内部通道和原 ChatGPT 标签页通信，不会把内容传到任何外部服务器。关闭独立页后，这次打开的会话也就结束了，不会额外长期保存。

### 也介绍一下我的 iOS App：好友迹

接下来我要图穷匕见了。现在已经是毕业季，很多朋友可能都要各奔东西。我自己一直希望有一个方便的地方，能够把朋友的家乡、工作地点、常去的城市记录下来。正因为这个真实需求，我开发了一个 iOS App，叫“好友迹”。

它的定位是好友地图通讯录。你可以在里面创建人物，为每个人添加很多地点，并给地点打上标签。这些人和地点会在地图上展示出来。每次和朋友聊天聊到某个地方，就顺手记一下。久而久之，地图会一点点丰满起来，你会发现，原来身边这么多朋友已经散落在天南地北。

以后再次见面时，你不会因为忘记 TA 的家乡、学校或工作地点而尴尬；到了某座城市，打开地图，也许就会想起某个朋友正在这里落脚，不如约着见一面。软件整体非常容易上手，也尽量做得简洁好看。


这个 App 刚刚上架。**在 2026 年 6 月 30 日之前下载的朋友，可以联系我的小红书，我会为每人赠送一个一年的兑换码。** 也希望大家多提意见、多多支持、多多宣传。我真的很喜欢大家一起群策群力，把一件事情越做越好的感觉。

另外也说明一下：**好友迹不是社交 App，不需要联网，也不需要账号。所有记录下来的内容都只会保存在本地。** 感兴趣的朋友欢迎下载体验。

**下载地址：**[**https://apps.apple.com/cn/app/mappamory/id6769453796**](https://apps.apple.com/cn/app/mappamory/id6769453796?l=en-GB)

再次感谢大家。AI-MarkDone 不会打任何第三方广告，但我自己的作品还是想在这里宣传一下，哈哈哈，~\(≥▽≤)/~，希望没有打扰到大家。

### 每日 Tips

- 页面内支持使用左右方向键切换上一条 / 下一条消息，前提是光标没有停在输入框里。简单说，先点击页面空白处，再按左右方向键即可。如果不能切换，可以在设置里单独开启。
- 当前绝大多数功能都可以在设置里单独开启或关闭。如果你觉得某个功能打扰到你，可以打开设置，找到对应开关后关闭。
- 你的评分和反馈是我持续完善插件的动力，欢迎多多支持，也欢迎继续交流。插件也有小红书用户群，欢迎在“关于我”里面扫码关注我，并加入群聊，保持后续交流。

### Added
- Reader: Added a detached ChatGPT Reader tab that reuses the existing Reader rendering and content source while routing refresh, send, locate, and close actions back through the original ChatGPT tab.
- Reader: Added a lower-right Split View button for detached Reader, a first-use experimental notice, fullscreen default opening, Reader-local display settings, live Reader font-size controls, and centered panel resizing.
- Settings: Added a master Message Toolbar toggle that removes existing per-message toolbar hosts and stops future toolbar injection when disabled.
- Formula: Added a setting for formula click-copy to include Markdown math delimiters by default, copying inline formulas as `$...$` and display formulas as `$$...$$`.
- Formula: Added a setting for single-formula PNG/SVG export font size, defaulting to 36px for consistent paper-ready output.

### Changed
- Reader annotation export now uses a multiline template with explicit `【选中文字】` and `【用户注释】` placeholders instead of separate prompt-1/2/3 fields, while keeping a separate user prompt header for LLM-ready output.
- Formula: Changed single-formula PNG/SVG export to capture the already-rendered page formula DOM first, matching page-rendered Chinese underbraces and other complex formulas while keeping MathJax as a fallback and for MathML.
- UI Contracts: Promoted transient-root outside-click handling into a shared UI contract and introduced a reusable overlay session wrapper, then moved Save Messages and shared modal flows onto the same overlay slot model.
- Modal Stability: Mounted shared modals into explicit overlay modal roots and switched them onto the shared keyboard-scope stack so nested dialogs close and restore focus more reliably.
- Sending/Toolbar: Moved Send Modal back onto the shared overlay-host route and renamed toolbar pseudo tokens to the formal `--aimd-toolbar-*` component contract without changing placement behavior.
- UI: Rebalanced panel typography so settings groups, sponsor sections, bookmark folders, reader content, toolbar stats, send status, and folding controls follow a clearer shared size hierarchy.

### Fixed
- ChatGPT: Removed component block wrappers such as writing blocks from Reader, copy, export, and bookmark content while preserving the actual message body.
- Bookmarks/Modal: Added shared input-event isolation for rename, confirm, and save dialogs so host-page handlers are less likely to intercept modal interactions.
- Bookmarks: Batch delete now removes checked folders themselves, along with their descendant folders and saved items.
- Bookmarks: Fixed the ChatGPT folding settings dropdown so clicking its trigger again closes it inside the shadow-hosted panel, and corrected the expanded-count stepper arrows to use the proper up/down affordances.
- Bookmarks: Brightened dark-mode platform toggles and added clearer spacing between platform icons and labels in settings so the platform section reads more cleanly against the dark panel surface.
- Bookmarks: Fixed the Sponsor GitHub star CTA to render as a real external link with the expected target and rel attributes instead of relying on a button-only click action.
- Formula: Fixed formula SVG/PNG copy and save for formulas containing Chinese text by stabilizing fallback text fonts and SVG dimensions before rasterization.
- Formula: Made single-formula PNG copy and save more reliable for large formulas by scaling the one-shot canvas output within browser-safe limits without slicing or stitching formulas.
- Formula: Fixed SVG/PNG copy for formulas with stretch glyphs such as underbraces and NewCM script/calligraphic glyphs by preserving nested SVG glyphs inside the single exported formula SVG.
- Reader: Kept detached Reader sessions in extension session storage only, avoiding persistent local storage for conversation snapshots.
- Reader: Closing a detached Reader from inside the Reader page now cleans up its session and closes the detached extension page.
- Reader: Detached Reader now syncs the extension page theme and token overrides before rendering, and only stores first-use notice acknowledgement after the detached session is created successfully.
- Reader: Formula rendering now registers KaTeX font faces at the document layer while keeping KaTeX layout CSS inside the Reader shadow surface, so detached Reader pages do not lose math styling when the source ChatGPT page is no longer providing global formula fonts.
- Reader: Detached Reader send now uses the same tokenized SendPopover as the in-page Reader instead of a native browser prompt.
- Reader: Detached Reader send now opens through the same SendPort draft hydration path as the in-page Reader, including async source draft loading without overwriting local typing.
- Reader: Detached Reader send now opens with the current ChatGPT composer draft from the source tab, matching the in-page Reader send popover.
- Reader: Detached Reader send now writes cancelled draft edits back to the source ChatGPT composer and arms the same send-position restore before submitting.
- Reader: Detached Reader now shows the same bookmark action as the in-page Reader, reuses the bookmark save dialog, and can locate the source ChatGPT message without closing the detached tab.
- Reader: The in-page Reader header refresh now uses the same fresh Reader content source as detached Reader refresh, while keeping the user on the matching current page when possible.
- Reader: Fullscreen Reader now opens with a fade-only motion instead of briefly inheriting the centered panel transform from the top-left area.
- Reader: Fixed external-open affordances so the header action now hides when no conversation target exists, and rendered markdown links open with explicit safe external-link attributes.
- ChatGPT: Hiding Previous/Next message buttons no longer hides the detached Reader Split View entry.

## [4.5.1] - 2026-06-07

### Added
- Bookmarks panel: Added a bottom Feedback tab that groups the support email actions and the AI-MarkDone website link.
- Formula: Restored formula copy on Gemini, Claude, and DeepSeek pages. These hosts now support single-formula LaTeX click-copy and any formula PNG/SVG/MathML copy/save actions the user has enabled.
- Settings: Added per-platform toggles for Gemini, Claude, and DeepSeek formula copy.
- ChatGPT: Restored the optional right-side directory rail, default off, with Settings controls for display mode and prompt labels; enabling the AI-MarkDone rail also hides ChatGPT’s own conversation navigation when detected.

### Fixed
- Firefox: Fixed ChatGPT snapshot bridge transport so Reader, copy, export, and bookmark saves can read ChatGPT content across Firefox's content-script/page-script boundary.
- Reader: Cleaned ChatGPT snapshot-only entity and GenUI math annotations before Reader, copy, export, and bookmark content are rendered.
- Formula: Restored the active extension action state on Gemini, Claude, and DeepSeek so the extension icon no longer falls back to the unsupported-page popup.
- Formula: Kept DeepSeek think-content formulas outside the restored formula copy roots.
- Formula: Reconnected Gemini, Claude, and DeepSeek to their legacy formula parser chain for formula recognition, LaTeX extraction, and display-mode detection.
- ChatGPT: Improved official conversation navigation hiding by targeting ChatGPT’s delayed fixed right child inside the conversation highlight root, with a CSS guard plus observer refresh instead of broad navigation semantics.

### Changed
- ChatGPT: The directory rail no longer owns lower-right Previous/Next controls; adjacent message stepping remains in the standalone message stepper.

## [4.5.0] - 2026-06-05

### Added
- ChatGPT: Added a lightweight lower-right message stepper with Previous/Next controls, now with a Settings toggle to hide the buttons, plus optional Left/Right arrow-key message navigation that stays out of text inputs and can be disabled separately.
- Google Drive Backup: Reworked authorization around the browser's real OAuth capability. Google Chrome uses browser-managed `getAuthToken` with the manifest Chrome Extension OAuth client; WebAuth-compatible browsers use `launchWebAuthFlow` with the configured Web OAuth client and exact extension redirect URI.
- Google Drive Backup: Kept refresh tokens out of extension storage; browser identity handles the long-lived authorization experience, and short-lived access tokens are cached only until expiry for service-worker recovery.
- ChatGPT: Added an optional Settings toggle to restore your reading position after sending a message from older conversation history. The restore guard only runs after an intentional send and stops on manual scrolling or explicit navigation.
- Added an optional Google Drive bookmark backup entry under Settings → Data Management, with browser-extension OAuth configuration, resumable verified snapshot upload, and safe-merge restore.

### Fixed
- ChatGPT: Improved recovery after Chrome suspends the extension background or restores long-idle tabs. The extension icon now uses a lightweight ping before toggling the panel, and stale tab lifecycle errors are handled without unchecked runtime errors.

### Changed
- AI-MarkDone now focuses on ChatGPT as the only active AI page runtime. Gemini, Claude, and DeepSeek page injection, host permissions, adapters, settings toggles, popup links, and copy parity fixtures have been retired.
- Existing saved bookmarks and backups from Gemini, Claude, and DeepSeek remain available in the bookmarks library for viewing, search, page/message filtering, export, local import, and Google Drive backup/restore.
- Save Messages now opens with only the current message selected by default instead of selecting every message in the conversation.
- ChatGPT: Temporarily retired the AI-MarkDone right-side directory rail because ChatGPT now provides native conversation navigation; Reader locate and bookmark navigation still use the shared positioning helper.
- Google Drive backup now gives OAuth sign-in and Drive backup/restore requests longer RPC timeouts so the UI does not report a timeout while the Google authorization flow is still in progress.
- Google Drive backup now shows immediate staged progress with a timeout-budget countdown, uses a custom long-name-safe restore picker, and attempts to delete a just-created Drive file when upload verification fails.
- Google Drive backup is now labeled experimental, confirms before starting OAuth, recommends exporting a local backup first, keeps the gear menu focused on status, test connection, privacy, and cloud backup management, reuses the local import merge review for Drive restore preview, and moves user-managed Drive backup files to trash instead of permanently deleting them.
- Google Drive backup now uses a split official OAuth chain: Google Chrome uses the manifest Chrome Extension OAuth client with browser-managed identity, WebAuth-compatible browsers use WebExtension `launchWebAuthFlow` with the Web OAuth client, and Safari stays hidden until a verified auth path exists.

## [4.4.6] - 2026-05-28
### Fixed
- ChatGPT Directory hover previews now respond more smoothly when moving through long conversations.
- Toolbar Copy now uses the same content path as Reader Copy, fixing cases where the toolbar copy button could fail in the previous release. Thanks to Xiaohongshu user @momo.

## [4.4.5] - 2026-05-24
### Added
- Reader: Added a temporary Sticky workspace for selected Markdown excerpts, with wider resizable page-lifetime blocks that can be reordered or deleted while paging through long responses or closing and reopening Reader.
- Reader: Added Up and Down arrow key scrolling inside Reader messages. Thanks to Xiaohongshu user @如果你也对吃感兴趣.
- Formula hover actions can now copy a single formula as MathML, using the existing LaTeX extraction path and MathJax renderer for Office-friendly equation paste workflows.
- UI feedback now uses a shared tokenized tooltip and top-center toast layer for clearer hover labels and short operation results.

### Changed
- Reader: The one-time update changelog notice now also appears when opening Reader, sharing the same acknowledgement state as the bookmarks panel so users only see it once per version.
- Formula: Formula image hover actions now default to off and can be enabled from Settings. Existing stored formula action choices are preserved during migration.
- Safari: App Store builds now omit the sponsor tab, payment QR assets, sponsor copy, social follow card, and binary PNG/SVG clipboard copy actions while Chrome and Firefox keep the existing support surfaces.
- About: Added a dedicated support contact card with an email feedback link and copy-email action; Safari keeps this support surface while sponsor/social surfaces remain hidden.

### Fixed
- ChatGPT Directory: Reduced startup and hydration-time page stalls by making the directory use passive snapshot updates, filtered DOM mutation rebuilds, and no-op rail rendering when the conversation index has not changed.
- ChatGPT Directory: Restored complete prompt labels for virtualized middle rounds by running a bounded on-demand snapshot refresh only when DOM-discovered directory items still show fallback `Message N` labels.
- ChatGPT: Reduced resize jank by temporarily suspending AI-MarkDone directory and action-row toolbar chrome while the browser viewport width is being dragged, then restoring state after resize settles without rebuilding or collapsing toolbar layout.
- ChatGPT: Improved bottom toolbar stability when the official action row hydrates after the assistant message, avoiding routine full-page rescans for that case.
- Copy Markdown: Fixed an issue where links inside code blocks could be treated as citation noise and removed. Thanks to Email user @童硕.

## [4.4.1] - 2026-05-15
### Added
- Settings: Added a global interface font size control in Advanced Settings, limited to 12px–20px with stepper buttons and live token-based refresh across extension surfaces.
- Settings: Added theme color swatches in Advanced Settings, with live token-based refresh for primary actions, links, focus rings, selected states, and the unsupported-page popup.
- Settings: Added a Reader toggle to hide the right-side heading outline while keeping Markdown rendering unchanged.
- ChatGPT Directory: Added a tokenized rainbow marker for bookmarked messages in the right-side conversation directory.
- 导航栏中，对已经加入书签的消息，会有不同的颜色以作区分，方便快速定位书签消息。
- Reader: Added an internal heading outline for long Markdown responses so readers can jump within the current Reader page more easily. Thanks to Xiaohongshu users @Hiahiaaa and @小红薯67542EF1.

### Changed
- UI: Streamlined the style system so extension surfaces share a more consistent visual language and tokenized customization path.

### Fixed
- Reader: Limited long-conversation pagination to a compact window with ellipsis gaps, preventing the footer pager from crowding or being clipped.
- Reader: Refreshes the latest ChatGPT Reader page from the live conversation snapshot when opened or revisited, while keeping earlier Reader pages frozen for stable reading.
- Reader: Preserved rendered formulas inside HTML table cells when converting page content back to Markdown, so Reader can render those table formulas with KaTeX instead of flattening them to visible text.

## [4.4.0] - 2026-05-12
### Added
- Export: Copy as PNG now replaces the generic working status with a progress panel that shows render progress and a cancel button.
- Export: Save Messages PNG export now shows both the current message render progress and the total export progress while exporting multiple messages.

### Changed
- Export: Copy as PNG and Save Messages PNG export now split dense rendered content by DOM complexity as well as height, reducing long browser stalls on messages with many formulas, code blocks, tables, or images. Thanks to GitHub user @LTong-g.

### Fixed
- Export: Closing the Save Messages dialog during PNG export now cancels the in-progress export instead of only hiding the dialog.
- Reader: Fixed ChatGPT content discovery after recent page structure changes so Reader and export can recover more than the last few visible messages again. Thanks to Xiaohongshu users @Jim and @全是恶意.

## [4.3.1] - 2026-05-07

### Fixed
- Firefox: Fixed toolbar insertion failures on ChatGPT. Thanks to Xiaohongshu user @圆桶烤肉拌厚切三文鱼.
- Reader: Further reduced hyperlink and file citation noise in copied and exported content. Thanks to GitHub user @LTong-g.

## [4.3.0] - 2026-05-05

### Added
- Formula hover actions can now copy or save a single formula as PNG or SVG, making it easier to prepare presentation slides without rebuilding formulas by hand.
- Settings: Added formula PNG/SVG copy and save controls under Toolbar & Page Actions.
- Reader annotations can now place the selected user prompt before or after copied annotations. Thanks to Xiaohongshu user @momo.
- ChatGPT directory expanded mode can now show the first 15 and last 15 prompt characters from Settings, helping distinguish messages when many prompts start the same way.
- Settings: Grouped toolbar, formula, and export controls together and added a v4.5.0 platform support notice for Gemini, Claude, and DeepSeek.

### Fixed
- Export: Fixed a case where numbered formulas could overlap text in PDF exports. Thanks to GitHub user @LTong-g.
- ChatGPT: Improved message bottom toolbar injection stability. Thanks to Xiaohongshu user @去码头整点橙汁.

## [4.2.3] - 2026-04-29

### Added
- Settings: Added a Reader panel width control at the bottom of Advanced Settings for users who want to tune the reading layout. Thanks to Xiaohongshu user @Z..（研一版）.
- ChatGPT: Added previous and next message shortcuts in the lower-right page controls for faster conversation navigation. Thanks to Xiaohongshu user @特立独行的猫之工程师.

### Fixed
- Reader: Fixed duplicate `Copy annotations` buttons in the Reader header. Thanks to GitHub user @LTong-g.
- Export: Fixed overlapping numbered formulas in PDF exports. Thanks to GitHub user @LTong-g.

## [4.2.2] - 2026-04-27

### Fixed
- Reader: Removed ChatGPT link citation noise from extracted Markdown so copied Reader content is cleaner. Thanks to GitHub user @LTong-g.
- ChatGPT: Further improved right-side directory stability by using DOM-discovered user rounds as the shared source for prompts, anchors, and navigation. Thanks to GitHub user @LTong-g.
- ChatGPT: Fixed Deep Research content discovery so the right-side directory can discover the full round list and jump correctly. Reader content for Deep Research remains empty when ChatGPT only exposes research skeleton nodes, because the official Deep Research reading experience is already strong; feedback is welcome if dedicated Reader support is needed.
- Reader: Fixed a v4.2.1 regression where ChatGPT Reader content could fail to load after DOM text fallback flattened formulas and Markdown structure. Thanks to Xiaohongshu user @小红薯67542EF1.

## [4.2.1] - 2026-04-27

### Fixed
- ChatGPT: Fixed right-side directory positioning after recent ChatGPT page updates. Directory clicks now use adapter-owned user-round anchors, and scroll highlighting follows the visible user/assistant round range instead of mixing message counts with separate DOM lookup rules.

## [4.2.0] - 2026-04-26

### Added
- Release: Added Safari free DMG packaging guidance and an explicit `package:safari:dmg` command for signed wrapper apps, alongside the existing Safari App Store Connect path.
- Export: Added PNG export to Save Messages. A single selected message downloads as one PNG, while multiple selected messages render one PNG per message and download together as a ZIP.
- Export: Added in-dialog PNG export progress feedback so long-running multi-message renders now report the current step and item count instead of looking stalled.
- Settings: Added a global PNG export width preference with `Mobile`, `Tablet`, `Desktop`, and `Custom` options in the Bookmarks panel Settings tab.
- Settings: Added a global PNG image scale preference so users can tune export sharpness up to a guarded 3x pixel ratio.
- Settings: Added ChatGPT directory controls so users can hide the right-side directory or switch between compact preview and expanded list modes.
- Toolbar: Added `Copy as PNG` as a hover secondary action above the message `Copy Markdown` button, so the current message can be copied directly to the clipboard as a PNG without opening export flows.

### Changed
- Export: PDF and PNG now share the same sanitized Markdown document builder and align their Markdown presentation with the Reader theme, while keeping PDF and PNG media-specific rendering rules separate.
- Export: Save Messages now consumes the global PNG width preference from Settings instead of editing PNG width inside the export dialog.
- Export: Long PNG rendering now caps the effective clarity ratio by a total pixel budget so very tall images no longer request impractically large canvases.
- Export: Tall PNG rendering now splits large message DOM into conservative 2000px block-level chunks before stitching the final image, avoiding oversized SVG data URLs.
- Export: The default PNG image scale is now 1x, while Settings clearly keeps 3x as the maximum manual scale.
- ChatGPT: Reduced live directory refresh polling and cached failed backend conversation payload lookups so unavailable payload endpoints no longer get retried every second.

### Fixed
- Bookmarks: Folder and bookmark title validation now reports specific naming problems, including forbidden title characters, slash-separated single folder names, traversal names, and control characters.
- ChatGPT: Reader now ignores hidden, tool, and non-final structured messages inside assistant turns so uploaded file context is not exposed as assistant markdown.
- ChatGPT: Reader now opens on the message that launched it instead of falling back to the last message when DOM and payload message ids differ.
- ChatGPT: Conversation snapshots now refresh on conversation route changes and conversation payload fetches, improving full-history recovery after in-app navigation.
- ChatGPT: Conversation discovery now prefers backend conversation payloads and platform-owned turn groups before falling back to assistant-node scanning, improving Reader, directory, navigation, and export coverage across varied ChatGPT page shapes.
- ChatGPT: Directory rail rows now keep their index, label, and active marker inside a stable grid when long histories introduce vertical scrolling.
- ChatGPT: Directory jumps now re-align after host-side hydration shifts while yielding to manual user scrolling or pointer input.
- ChatGPT: Reader, Copy Markdown, and Save Messages now remove source citation controls, citation markers, and hyperlink URLs from extracted assistant markdown.
- ChatGPT: Save Messages export now uses the same Reader content source as Reader, so exported content no longer depends on the currently hydrated DOM range.
- Export: PNG rendering now caps the effective pixel ratio before hitting browser canvas limits, making long-image quality degradation explicit and stable instead of relying on renderer auto-scaling.
- Reader: Source-aware selection now preserves Markdown for fully selected headings, list items, blockquotes, and dividers while keeping partial text selections precise.
- Reader: Made closed-unit annotation best-effort so structural selection metadata can no longer interrupt rendered Markdown, formulas, or block content in the Reader.
- Toolbar: Copy Markdown tooltips now render in a toolbar-owned body-level layer so adjacent messages cannot cover them.
- Export: PNG formula rendering now embeds bundled KaTeX fonts as data URLs instead of relying on extension font URLs inside the rendered image.
- Safari: Page-level header brand icon injection is disabled on Safari while Chrome and Firefox continue to use the bundled PNG logo.
- Toolbar: Copy as PNG now downloads the rendered PNG when the browser rejects image clipboard writes, preserving the rendered output instead of ending with a generic failure.
- Toolbar: Kept the `Copy as PNG` hover action icon-only with a 30px rounded-square target, local tooltips, and a small hover bridge so moving from Copy to PNG does not collapse the action.

## [4.1.2] - 2026-04-22

### Added
- ChatGPT: Added a right-side conversation directory with live previews and direct jump actions for users who prefer staying on the native page.
- Reader: Restored full-thread discovery on ChatGPT by redesigning the content discovery engine for the new incremental-loading page model.

### Changed
- ChatGPT: Removed the old message folding feature after the platform switched to incremental loading and inactive-node unloading, making the old fold-bar path both less necessary and less stable.

### Fixed
- Reader: Dynamic Annotations now support deleting existing annotations.
- Bookmarks: Restored bookmark item renaming through the shared prompt dialog and existing save path.
- ChatGPT Bookmarks: Fixed bookmark save, highlight, and jump positioning on dynamically loaded ChatGPT conversations.
- Reader and Sending: Fixed prompt insertion inside the Reader send box.
- Bookmarks: Improved jump-to-original positioning on ChatGPT by routing ChatGPT bookmark jumps through the same directory anchor path used by the right-side conversation directory.

## [4.1.1] - 2026-04-20

### Fixed
- Sending: Fixed Reader annotation insertion from the send popover so choosing an annotation prompt no longer closes the popover before the compiled text is inserted.

## [4.1.0] - 2026-04-19

### Added
- Reader: Added atomic closed-unit selection handling for inline math, display math, inline code, code blocks, tables, and images so these units can be copied as source without changing normal text-selection behavior.
- Reader: Added page-lifetime inline annotations with selection-linked highlights, right-gutter anchors, editable annotation popovers, and source-based annotation export.
- Settings: Added a Reader settings section for reusable annotation-export prompts and a persistent annotations copy template, while keeping the Reader export popover focused on previewing and copying the final result.
- Reader and Sending: Added prompt-picker driven annotation export actions so Reader copy now starts by choosing a prompt and Send popovers can insert compiled annotation text at the local textarea caret.
- Bookmarks: Added dedicated `Changelog`, `About`, and `FAQ` information tabs, with sponsor/support content now folded into a more editorial About page.
- Settings: Added built-in English starter prompts, a structured default annotation template, and restore-default actions for both Reader prompt presets and the annotations copy template.

### Changed
- Reader and toolbar source access now rely on the Reader markdown copy and atomic source-selection flow, replacing the retired standalone source panel entry points.
- Reader source copy now keeps formulas, code blocks, tables, images, and other closed Markdown units tied to their original source boundaries, so copying inside Reader preserves structure instead of flattening rendered content.
- Bookmarks: Rewrote the About page copy around the author's real workflow pain points, added a direct feedback email entry, and expanded the support section with a Xiaohongshu contact card.
- Bookmarks: Clarified the About and FAQ copy around formula-copy workflows, including the click-to-copy formula shortcut and the older pain point of having to copy a whole block just to extract one formula.

### Fixed
- Reader: Fixed keyboard copy inside the reader so `Ctrl/Cmd+C` now exports markdown source for selected reader content instead of the rendered visible text.
- Reader: Strengthened atomic closed-unit selection feedback with clearer square-edged highlights that stay visually noticeable without shifting Reader layout or markdown spacing.
- Reader: Refined annotation selection controls so only assistant markdown body selections trigger floating actions, top-edge selections no longer cover the first line, and floating copy/annotation buttons keep an opaque hover surface above content.
- Sending: Fixed the Reader send popover so prompt insertion stays available even before any annotations are added, allowing the same entry point to work as a lightweight prompt launcher.
- UI: Fixed outside-dismiss behavior so dragging a text selection from inside popovers, modals, or overlay panels and releasing on the backdrop no longer closes the active surface accidentally.
- Settings: Reworked Reader annotation-export prompts into an ordered prompt library without built-in/default prompt state, including drag reordering and placeholder-menu based template editing.

## [4.0.0] - 2026-04-02

### Added
- ChatGPT and DeepSeek: Added an adapter-driven header bookmark icon entry backed by a shared runtime orchestrator.
- ChatGPT: Added a toolbar collapse action so foldable assistant messages can collapse their current turn group directly from the official message toolbar.

### Changed
- Platform adapters now own page-header icon anchors and injection rules, keeping runtime lifecycle logic platform-agnostic.
- ChatGPT: Removed the experimental folding power mode and restored the folding runtime to a pure hidden-only path.
- ChatGPT: Moved the toolbar collapse action to the far right of the official toolbar action row, keeping the word-count stats at the end of the surface.
- Unified the runtime style pipeline around shared reference tokens, semantic tokens, and stable UI exports.
- Overlay panels and modal surfaces now share a documented title typography contract, with Reader, bookmarks, save dialogs, and sending surfaces aligned to the same tokenized chrome/control system.
- Reader, source, bookmarks, export dialogs, and modal/popover controls now share one canonical panel chrome token contract for header/footer/button sizing.
- Reader, bookmarks, toolbar, folding, and save dialogs now inherit the default UI font instead of shipping separate sans-serif stacks.
- UI text surfaces now use a shared ChatGPT-aligned sans token inside Shadow DOM, while source/code views keep a dedicated mono token.
- Reader and bookmark panels now use rebuilt mock-aligned shells, with the reader footer showing the current page and long pagination sets wrapping inside a capped scroll area.
- Source panels now use the rebuilt mock-aligned shell and shared overlay host pipeline while keeping raw markdown copy behavior intact.
- Reader pagination now uses shared iconography and legacy-aligned preview cards for a cleaner, more consistent control bar.
- Reader pagination now renders long-range gaps as a dedicated three-dot separator instead of a plain text ellipsis, keeping long conversation navigation cleaner.
- Reader, bookmarks, export dialogs, folding controls, and math-copy feedback now share a single blue-on-white tooltip system instead of mixing browser titles and ad hoc popovers.
- Interactive markdown styling now uses one shared tokenized theme layer across reader and bookmark detail surfaces.
- Markdown rendering now runs through one shared unified pipeline for reader, bookmarks, mocks, and PDF export, with GFM, KaTeX math, syntax highlighting, and sanitization handled in one pass.
- Reader send popovers now use the rebuilt mock-aligned surface and sync drafts through the shared composer bridge when the platform composer is available.
- Shared confirm, prompt, alert, and custom modals now use a rebuilt mock-aligned dialog shell with dedicated shared styling instead of relying on bookmark-panel-local modal CSS.
- Bookmarks: Refined the Sponsor tab into a calmer editorial card layout and realigned its copy with the simpler v3 support wording for GitHub stars and donation channels.
- Bookmarks: Rebuilt the family around a shared shell/view/overlay stack so the panel shell, settings tab, sponsor tab, tree viewport, and save dialog now share one ownership model instead of mixing shell-local and dialog-local implementations.
- Bookmarks: Consolidated settings dropdowns and steppers around family-scoped primitives so panel dismiss logic no longer depends on child-specific selectors.

### Fixed
- Reader: Fixed cross-entry reader drift by moving toolbar-reader and bookmark-preview entrypoints onto named surface-owned profiles, keeping footer chrome and action rails more consistent.
- Bookmarks: Fixed the save dialog title field so IME composition no longer collapses while typing, keeping focus local to the bookmark save panel instead of rebuilding the active input on each keystroke.
- Bookmarks: Added a local input-event boundary to the management panel so internal search, settings, and tree interactions are less likely to leak to host-page or third-party page handlers.
- Bookmarks: Unified panel and save-dialog modal handling around the same shared overlay session so rename, move, folder-pick, and nested root-folder flows no longer drift between separate interaction stacks.
- Modal Motion: Shared dialogs and overlay panels now open and close through two shared motion families (`panel-window` and `modal-dialog`), including exit animations that complete before the surface unmounts.
- UI: Fixed hover and active contrast drift across shared panel chrome, bookmark dialogs, bookmarks management, send surfaces, and the message toolbar so light and dark themes keep clearer interaction feedback.
- UI: Deepened dark-mode surfaces, borders, and hover layers across bookmarks, the reader pager, sending surfaces, folding controls, and the toolbar so controls separate more clearly from the background.
- Toolbar: Fixed shared tooltips for icon-only toolbar buttons so hover/focus on nested SVG nodes shows the expected tooltip again.
- Gemini and DeepSeek: Restored the top-level header bookmark entry on current layouts by adding adapter fallbacks for the latest header structure.
- Runtime: Fixed the content script entry so markdown enhancement experiments no longer emit module-split imports that break toolbar injection at runtime.
- Markdown: Removed the experimental Mermaid runtime path so content-script stability and bundle size no longer depend on a heavy diagram renderer.
- Markdown: Fixed renderer drift between reader, mock panels, and PDF export by removing the mixed `marked`/`MathJax`/post-highlight paths.
- ChatGPT: Reworked conversation folding so collapsed groups hide the full user/assistant turn sections, removing leaked action rows, thought blocks, source chips, and the old expanded-state left guide.
- ChatGPT: Fixed fold bars and the right-side fold dock so both now follow light/dark theme surfaces instead of staying pinned to a white UI.
- Gemini: Fixed the message toolbar position so it stays aligned with the official action row on the latest layout.
- Claude: Fixed the message toolbar and header bookmark icon injection after the latest layout update.
- ChatGPT: Fixed the toolbar width jumping wider while a response is still streaming.
- Sending: Fixed the send popover so typing now stays local to the popover draft until close or send, avoiding host-composer focus conflicts while editing.
- Math: Restored inline formula hover feedback by resolving the shared interactive highlight token the same way as the legacy v3 path.
- Reader: Fixed the header title truncation, restored larger hover previews, and added a footer shortcut back to the current conversation turn.
- Reader: Fixed rebuilt panel positioning so zoomed or short viewports keep the reader surface inside the visible window.
- Bookmarks: Fixed folder-path and folder-name prompts still using hardcoded placeholders instead of localized UI strings.
- Bookmarks: Fixed the panel empty state so existing folders no longer fall back to the misleading `No folders yet` message.
- Bookmarks: Removed the repair and refresh toolbar icons from the panel surface without changing the underlying maintenance actions.
- Bookmarks: Fixed folder selection, counts, expansion, and empty-folder checkbox behavior in the rebuilt bookmarks tree.
- Bookmarks: Fixed restored folder scopes so tree expansion is driven by explicit state, allowing selected branches to collapse normally instead of being forced open on every render.
- Runtime: Fixed disabled platform settings so page-level toolbar and header injection stop, while the extension action can still open the bookmarks panel.
- ChatGPT: Folding group discovery now consumes adapter-owned conversation groups instead of expanding UI-owned host selector logic, keeping the shipping path aligned with the documented adapter boundary.
- Bookmarks: Restored bookmark row reader previews, added platform icons, added a move action, and updated hover/date layout to match the latest panel design.
- Bookmarks: Fixed rebuilt row actions, outside-click dismiss behavior, and backdrop handling so the panel controls behave consistently with the new shell.
- Bookmarks: Restored shared tooltips in the rebuilt panel and unified input focus/placeholder behavior across bookmark, modal, and send surfaces.
- Source: Rebuilt the raw source panel with the mock-aligned header/body layout while preserving copy, close, outside-click, and escape handling.

## [3.0.0] - 2026-02-18

### Added
- **ChatGPT Conversation Folding**: Added fold bars for ChatGPT conversations with per-thread collapse/expand controls.
- **ChatGPT Quick Dock**: Added a fixed right-side quick control for "Collapse all" and "Expand all".
- **ChatGPT Settings Section**: Added a dedicated ChatGPT settings group with folding mode, default expanded count, and dock visibility toggle.

### Fixed
- Gemini: Fixed Deep Research embedded reader button not extracting content correctly (now uses the same pipeline as the toolbar reader button).

## [2.9.5] - 2026-02-06

### Added
- **ChatGPT Conversation Folding**: Added fold bars for ChatGPT conversations with per-thread collapse/expand controls.
- **ChatGPT Quick Dock**: Added a fixed right-side quick control for "Collapse all" and "Expand all".
- **ChatGPT Settings Section**: Added a dedicated ChatGPT settings group with folding mode, default expanded count, and dock visibility toggle.

### Changed
- **ChatGPT Dock UI**: Refined the right-side dock to a slimmer vertical layout with compact `-` / `+` controls to reduce reading intrusion.
- **ChatGPT Visual Guide**: Updated expanded-message left guide color to a neutral gray style for better consistency.

### Fixed
- Claude: Fixed the header bookmark button not appearing after a site layout update.
- Claude: Fixed header bookmark icon hover alignment.
- ChatGPT: Fixed toolbar appearing outside the message bubble while responses are streaming (now shown after the official action bar is ready).
- ChatGPT: Fixed toolbar being anchored to code-block "Copy" buttons in some messages, causing it to appear near the page edge.
- Bookmarks: Fixed broken empty-state styling in the bookmark panel when no folders exist.
- **ChatGPT Quick Dock**: Fixed the dock disappearing after page re-renders and ensured the full half-area is clickable/highlighted on hover.
- **ChatGPT Reader Pagination**: Fixed thinking-only articles being counted as separate pages in Reader mode
- **ChatGPT Word Count**: Fixed word count getting stuck in loading state for code-only responses (now shows `0 Words / 0 Chars`).
- **Reader Mode Copy**: Copy button now shows feedback after copying markdown.
- **Bookmark Panel**: Fixed remaining hardcoded dialog/button labels so localization is consistently applied.
- **Bookmark Panel**: Fixed several hardcoded dialog/button labels to fully respect localization settings.

### Improved
- **Toolbar Injection Stability**: More robust streaming completion detection and safer activation timing to reduce misplacement during SPA re-renders.
- **Resource Cleanup**: Improved cleanup on navigation to avoid accumulating toolbar listeners and injected DOM nodes across long sessions.
- **Reader Pagination**: Pagination controls now wrap gracefully for long conversations, keeping navigation arrows aligned with the page indicators.
- **Internationalization (i18n)**: Comprehensive localization coverage for English and Simplified Chinese
  - Settings Panel
  - Save Messages Dialog
  - Save Messages Export
  - Batch Delete Dialog
  - Sidebar Tabs
  - Module Prefixes
- **Formula Rendering**: Improved stability by loading KaTeX styles from bundled local assets (no external CDN dependency).
- **Bookmark Reliability**: Improved i18n fallback behavior to avoid raw placeholder keys in initialization race conditions.
- **Build Repeatability**: Removed mixed dynamic/static import patterns to keep packaging deterministic across browser targets.
- **Logging Hygiene**: Reduced high-frequency content-path logging and replaced snippet logs with metadata-only diagnostics.
- **Bookmark Reliability**: Improved i18n fallback behavior to avoid raw placeholder keys in edge initialization races.
- **Build Repeatability**: Eliminated mixed dynamic/static import warnings for a more deterministic packaging pipeline.
- **Logging Hygiene**: Reduced high-frequency content-path logs and removed snippet-style parser logging to better protect conversation privacy.

## [2.9.0] - 2026-02-03

### Added
- **Firefox Browser Support**: Full Firefox compatibility with separated architecture
  - Chrome: MV3 with `service-worker.ts` using `chrome.*` API
  - Firefox: MV2 with `background-firefox.js` using `browser.*` API
  - Content Script: 100% shared code (43,384 lines)
  - Dual-manifest system: `manifest.chrome.json` (MV3) and `manifest.firefox.json` (MV2)
  - Dual-build system: `npm run build:chrome` and `npm run build:firefox`

- **Toolbar Toggle Settings**: Allow users to show/hide individual toolbar buttons
  - Settings schema upgraded from v1 to v2 with automatic migration
  - Added toggles for View Source, Save Messages, Word Count buttons
  - Added platform-specific enable/disable toggles (ChatGPT, Gemini, Claude, Deepseek)
- **Reader Actions**: Added Bookmark, Copy, and View Source buttons to the Reader panel header for quick access.
- **Bookmark Sort Direction Toggle**: Click same sort button twice to toggle ascending/descending order
  - Time sort: Newest first ↔ Oldest first
  - Alphabetical sort: A→Z ↔ Z→A
  - Icons change dynamically to show arrow direction
  - Settings migrated from 2-state to 4-state model with backward compatibility
  
### Changed
- **Reader Visuals**: Updated pagination dots to show bookmarked status with a square indicator.
- **Button Styling**: Enhanced bookmark button with gradient background for clearer active state.
- **Reader Fullscreen**: Fullscreen button icon now toggles between maximize/minimize to reflect current state

### Fixed
- **Reader View Source**: Fixed "View Source" button in Reader panel not displaying modal (missing CSS styles replaced with reusable Modal component)
- **Modal z-index**: Fixed Modal being hidden behind Reader panel by updating z-index from `--aimd-z-modal` (1050) to `--aimd-z-dialog` (9500)
- **Modal ESC Key**: Fixed ESC key closing both Modal and Reader panel simultaneously by using capture phase event listener
- **FloatingInput Sync**: Fixed bidirectional sync with native input - now syncs empty state as well (closing with empty content clears native input)
- **Bookmark Highlight**: Fixed toolbar highlight not showing after page refresh due to async createUI race condition
- **Settings Path**: Fixed `saveContextOnly` setting path from `storage.*` to `behavior.*`
- **Design Tokens**: Standardized CSS token usage in Reader panel styles to comply with design system.
- **Reader Pagination**: Fixed bookmark status indicator offset in pagination dots.
- **Markdown Paragraphs**: Fixed excessive blank lines between paragraphs when copying Markdown (3+ newlines compressed to 2)


### Technical Details
- Separated architecture: Background scripts are browser-specific, Content Script is shared
- Added `ready` Promise and `pendingBookmarkState` pattern to handle async toolbar creation
- Settings migration test suite with 7 test cases

## [2.8.0] - 2026-01-22

### Added
- **Claude Support**: Full support for `claude.ai`, including:
  - **Toolbar Injection**: Toolbar now appears on Claude messages with Markdown handling.
  - **Reader Mode**: Dedicated reader view for focused reading of Claude conversations.
  - **Bookmarks**: Save and manage bookmarks directly from Claude chat history.
  - **Message Extraction**: Accurate parsing of Claude's message structure and artifacts.
- **Deepseek Support**: Full support for `chat.deepseek.com` (Deepseek-V3), including:
  - **Fluid Input**: Synchronized floating input box for seamless typing.
  - **Code Block Formatting**: Normalization of Deepseek's code blocks for standard rendering.
  - **Reliable Sending**: Robust "Anti-Fragile" send button detection logic.
- **Export Conversations**: New Export button in toolbar to download conversations as Markdown files.
- **Header Bookmark Button**: Quick-access bookmark panel button added to page header for Claude and Deepseek platforms.

### Fixed
- **Theme System**: Fixed theme detection regression to ensure toolbar colors match the platform theme (Dark/Light).
- **ChatGPT Formula Extraction**: Fixed inline formulas that failed to render correctly, restoring underscores that were incorrectly converted to italics.
- **Block Math Formatting**: Normalized block math output to remove extra blank lines between `$$` delimiters.
- **Reader Formula Rendering**: Fixed long block formulas not rendering in Reader mode due to chunk splitting during Markdown processing.
- **Floating Input**: Fixed newline characters lost when syncing between floating input and native platform input.
- **Floating Input**: Fixed Shift+Enter triggering host page send action instead of creating newline in Reader's floating input.
- **Reader Panel**: Fixed last page content not reloading when navigating back from other pages.
- **PDF Export**: Fixed cross-platform typography inconsistencies (paragraph margins, heading spacing) between ChatGPT and Gemini.
- **PDF Export**: Fixed Chinese font rendering in print context by adding explicit font stack.
- **Export Dialog**: Fixed tooltip animation appearing from wrong direction.
- **Popup Icon**: Fixed incorrect Deepseek icon.

### Changed
- **Export Icon**: Updated toolbar export button icon from download to file-box for better clarity.
- **Export Title**: Truncated long conversation titles to 100 characters (prevents overflow from verbose Gemini titles).
- **Export Timing**: Replaced setTimeout with requestAnimationFrame for more reliable print timing.

## [2.5.0] - 2026-01-10

### Added
- **Settings System**: Comprehensive settings panel with behavior and storage controls.
  - **Behavior Settings**: Toggle code block rendering in Reader Mode and math formula click-to-copy.
  - **Storage Settings**: Context-only save mode (500 chars: 250 front + 250 back) with confirmation dialog.
  - **Data & Storage Management**: Visual storage usage progress bar with detailed stats and uninstallation data-loss warning.
  - **One-Click Export**: Quick access button in settings to export all bookmarks as a backup.
  - **Persistence**: Settings sync across devices via `chrome.storage.sync`.
  - **UI**: Modern card-style interface with iOS-inspired toggle switches.
- **Sponsor Section**: New donation options for "Buy Me a Coffee" and WeChat.
- **Dialog System**: Unified `DialogManager` and `DialogHost` for accessible, Shadow DOM-based alerts, confirms, and prompts.
- **Bookmark Import**: Duplicate detection and merge dialog for imports.
- **Storage Warning**: Storage quota warning system (95%/98% threshold alerts).

### Changed
- **UI**: Settings panel layout and style now strictly align with Sponsor page design language (shared spacing, tokens, behavior).
- **UI**: Renamed bookmark panel header to "AI-MarkDone".
- **Architecture**: Redesigned Z-Index architecture to use a rational hierarchy (1-10000) instead of `z-max`, fixing layering issues.
- **Performance**: Significantly improved bookmark batch import speed (10-50x).
- **Performance**: Significantly improved bookmark batch delete speed (25-75x).
- **UI**: Changed import dialog interface to English.

### Fixed
- **Scrollbar**: Fixed settings panel scrolling behavior to match Sponsor tab (scrollbar on container edge).
- **Reader UI**: Hidden redundant bubble button within the Reader view.
- **Bookmarks**: Fixed duplicate handling logic during bookmark import.
- **Bookmarks**: Fixed detailed count display in import success message.
- **Storage**: Corrected storage limit constant (5MB → 10MB).

## [2.2.0] - 2026-01-08

### Added
- **StreamingDetector**: Cross-platform streaming completion detection (`src/content/adapters/streaming-detector.ts`)
- **FloatingInput Size Memory**: Window size persists within session
- **Reader Panel Navigation Fix**: Arrow states update correctly after new messages

### Changed
- **GEMINI.md 3.0**: Streamlined following Claude Code best practices
- **Documentation Architecture**: Established "Documentation as Contract" system

### Fixed
- Trigger button state sync issue
- Last message content not refreshing on re-entry

## [2.1.0] - 2026-01-04

### Added
- Reader Mode for focused reading
- Bookmark management system

## [0.5.0] - 2025-12-08

### 🎉 Initial Release

#### Added
- **Math Formula Extraction**
  - Extract LaTeX from KaTeX `<annotation>` tags
  - Click-to-copy individual formulas with live highlighting
  - Support for streaming messages (formulas detected in real-time)
  - Inline: `$...$`, Block: `$$\n...\n$$`
  - Handles consecutive formulas like `$a$、$b$`

- **Table Conversion**
  - HTML tables → GitHub Flavored Markdown
  - Extract formulas from table cells (placeholder mechanism)
  - Handles ChatGPT's table wrapper classes

- **Code Block Formatting**
  - Auto-detect programming languages
  - Triple-backtick fences with language tags
  - Preserves syntax highlighting

- **Toolbar UI**
  - Shadow DOM for style isolation
  - Icon-only buttons with tooltips
  - Copy Markdown, View Source, Preview buttons
  - Real-time word/character count on right side

- **Word & Character Count**
  - CJK support: 1 character = 1 word + 2 chars
  - Latin: 1 word = word.length chars
  - Excludes code blocks and math formulas

- **Re-render Panel**
  - Preview Markdown with marked.js + KaTeX
  - Fullscreen toggle
  - GitHub-style CSS
  - Iframe isolation

- **Platform Support**
  - ChatGPT (chat.openai.com, chatgpt.com)
  - Gemini (gemini.google.com) - basic support

#### Technical
- Manifest V3 Chrome extension
- TypeScript 5.6 strict mode
- Vite 5.4 build system
- Adapter pattern for multi-platform
- MutationObserver for streaming detection
- Interval polling for toolbar injection (15s timeout)

#### Performance
- Debounced MutationObserver (200ms)
- WeakSet/WeakMap for memory efficiency
- Shadow DOM prevents CSS conflicts
- Lazy toolbar injection

---

## Roadmap

### Planned for v0.6
- Keyboard shortcuts (Cmd+C override)
- Export entire conversation
- Settings panel (theme, format options)
- Support for Claude

### Planned for v1.0
- Firefox support
- Edge support
- Batch export
- Custom templates

---

## [2.0.0] - 2025-12-20

### Changed
- Wire the rebuilt bookmarks settings panel to live runtime behavior for platform enablement, Reader code rendering, and click-to-copy updates.
- Show real bookmark storage usage in settings with a live progress bar driven by background quota data.
- Refactor injected UI styles to use shared tokens and remove inline overrides in
  bookmark dialogs.
- Localize the rebuilt bookmarks, send, save, and source surfaces so language changes apply immediately without page reloads.

### Fixed
- Dark mode rendering for duplicate bookmarks dialog and export confirm button.
- Remove remaining hardcoded English strings from the rebuilt bookmarks panel and send popover, including import review copy and settings labels.
- Restore native send-popover composer wiring for DeepSeek, Gemini, and Claude by completing their site-adapter send contracts without changing the shared sending infrastructure.
- Close the send popover automatically when clicking outside the surface, while keeping in-popover interactions intact.
- Restore native title tooltips on message toolbar and header icon controls, while keeping preview-style tooltips only where they are actually needed.
- Re-align Claude message toolbar injection to the trailing slot of the official action row and restore DeepSeek's top icon placement next to the title on current layouts.
- Restore copy feedback in the source panel and unify Reader/Source copy confirmation with the shared ephemeral tooltip interaction.
- Tighten responsive footer behavior in the Reader so narrow widths compress the pager first instead of reflowing the surrounding controls.
- Refine the mobile bookmarks tab rail into an even three-column strip so top tabs stay readable and do not overflow on narrow screens.

---

[2.0.0]: https://github.com/zhaoliangbin42/AI-MarkDone/releases/tag/v2.0.0
[0.5.0]: https://github.com/zhaoliangbin42/AI-MarkDone/releases/tag/v0.5.0
## Unreleased

- Rebuilt ChatGPT content discovery around V2 slot topology and one-shot hydration capture. Directory/Stepper now use the complete public shell topology, while Reader, bookmarks, local Markdown selection, formula copy, word count, and export consume the same verified sealed turn records.
- ChatGPT no longer uses the conversation backend GET, page bridge, DOM-window position fallback, or rendered glyph text as canonical Markdown/TeX. Ambiguous topology, unstable/unsupported content, stale selection evidence, and incomplete turns fail closed.
