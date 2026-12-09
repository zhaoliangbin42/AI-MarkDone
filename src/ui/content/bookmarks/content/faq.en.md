# FAQ

## Where can I use AI-MarkDone?

The full workspace is available on ChatGPT, including the in-page Reader and separate Reader. Formula copying is also available on Gemini, Claude, and DeepSeek. Previously saved bookmarks from those platforms remain available.

## Where do I find each feature?

- Library and Settings: click the extension icon to open the management panel
- Feature overview: below the Settings categories, find features, instructions, and shortcuts
- Copy, bookmark, Reader, and export: expand the toolbar below a reply
- Annotate and highlight: select text, then choose Annotate or a color
- Sticky highlights: open the page controls at the lower right and choose the highlighter icon
- Conversation search: open the page controls at the lower right and choose Search
- Formula copy: click a formula
- Message navigation: use the previous/next buttons at the lower right of the page
- Backup: Settings → Data & backup

## Can the management panel fill the screen?

Yes. Choose Full screen beside Close at the management panel’s upper right to expand the panel; choose Exit full screen to restore its window. This keeps the current category, search, and selection.

## Why use Reader?

Read long replies in a window or full screen, use the heading outline to find a section, and switch between messages. You can copy Markdown, add annotations, and write a follow-up. Copy or wrap individual code blocks, and keep passages in the excerpt tray for comparison.

Excerpts stay on the current page and clear after a refresh. To read in another tab, open a separate Reader from the page controls. Refresh its content manually, and keep the original ChatGPT tab open to refresh, send, or locate replies.

## What are annotations for?

Select a passage and choose Annotate. You can copy the passage and annotation together, or insert them into the input box for a follow-up. Review the draft before sending; insertion does not send it.

## Can I customize annotation templates?

Open the annotation copy template from Reader’s upper-right settings. The template controls the order and format of each passage and note.

Manage reusable prompts under Settings → Writing & prompts. When copying annotations, choose a prompt and place it before or after the annotations.

## Are annotations and highlights saved?

Highlights save in the current browser profile. For ChatGPT conversations with a verified identity, choosing Save also stores annotations in the local Library so they remain available after a refresh.

Browse annotations and highlights by conversation in Library, or open their source pages.

## How is Sticky different from the Reader excerpt tray?

Sticky shows saved highlights from the current conversation. Filter, locate, recolor or delete them in a floating or right-docked panel; narrow windows temporarily use floating mode. The Reader excerpt tray holds temporary passages and clears on refresh.

## What can conversation search find?

Search covers questions and replies already obtained in the current conversation and shows separate results for matches. Open a result to locate its passage when the position can be verified; otherwise, a notice appears instead of guessing. Unavailable history may not appear. The default search shortcut is Cmd/Ctrl + Shift + F; change or disable it under Settings → Buttons & shortcuts. Adjust directory preview text size under Settings → Reading & messages.

## What happens to unfinished annotations?

Typing does not save automatically. Clicking outside lets you keep reading while the annotation window and its text stay open. Choose Save to submit the annotation. Closing, pressing Escape, discarding edits or refreshing the page discards unsaved changes.

If saving fails, the window retains your text for retry.

## Can I copy just part of a reply as Markdown?

Select text on ChatGPT or in Reader and choose Copy Markdown. Text, formulas, code, and lists keep their Markdown formatting. Selected formulas copy in full; partial code selections copy only the selected text.

The default selection shortcut on ChatGPT and in Reader is Cmd/Ctrl + Shift + C. View, change, or disable the configured shortcut under Settings → Buttons & shortcuts → Keyboard shortcuts.

## Can I customize keyboard shortcuts?

Yes. Under Settings → Buttons & shortcuts → Keyboard shortcuts, select a combination to record new keys, disable a command or restore defaults. Checks cover extension conflicts and known reserved keys, not every system, browser or other-extension binding. Reading navigation pauses while you type.

## How do backslash prompt suggestions work?

Type `\` at the start of the ChatGPT composer or Reader send box, or after whitespace, to see matching prompts and continue filtering by trigger text. Automatic suggestions include enabled prompts with a trigger; backslashes inside formulas belong to the formula assistant.

The automatic-suggestion switch is under Settings → Buttons & shortcuts → Keyboard shortcuts. When automatic suggestions are off, an enabled Open prompt suggestions shortcut remains available; manual candidates also include prompts without triggers. Check Settings for your effective combination.

## How do I copy a formula?

Click it in the original reply. Inline formulas use `$...$` and display formulas use `$$...$$` by default. Set separate formats for single formulas and whole-message Markdown under Settings → Copy & export.

Under Settings → Buttons & shortcuts → Buttons → Formula, configure reply formulas and input previews separately. PNG copy and save are on by default; SVG, MathML and other actions can be enabled as needed. SVG and MathML require available formula source.

## What can bookmarks save?

Bookmarks save a conversation link or a reply. Page bookmarks keep a name and link; message bookmarks save the question and reply for reading and copying. Folders organize bookmarks into up to four levels.

With Save only bookmark excerpts enabled, questions and replies longer than 500 characters each keep 250 from the start and 250 from the end. Open the original conversation for the full text.

## How do I manage many bookmarks?

Choose a folder on the left, or search. Lists show 20 items per page. Use the row buttons to rename, move or delete a bookmark, and the folder menu for folder actions. Find bookmark import and export under More.

“Select this page” selects the current page. “Select all bookmarks” and “Invert bookmarks” apply across all results matching the current filters. Paging preserves selection; changing the folder, type or search clears it. A single folder must be empty before deletion. Bulk folder deletion includes its bookmarks and subfolders, with counts shown before confirmation.

## How do I export messages?

Open Export below a reply or in a directory preview, select messages, and choose a format. For PDF, open the browser print dialog directly or choose Preview & edit to change the content, theme, paper size and margins before printing. Markdown remains editable. PNG saves one long image, with progress and cancellation during generation.

Choose an offline Markdown ZIP to keep supported diagrams or cards with image attachments. PDF and PNG can use static images or text placeholders. Unavailable images retain readable descriptions; offline files do not preserve interactive controls.

## Can I hide buttons or change the theme?

Use Settings → Buttons & shortcuts → Buttons to configure page, reply, formula, selection, and directory buttons, and keep common page or reply actions visible. Theme, font size, and accent color are under Appearance & layout. Follow the page or use light or dark mode, and choose a preset or custom accent color. Search finds controls across all eight categories.

Conversation and input width is also under Appearance & layout: use the numeric field or minus/plus buttons for 50%–500% in 25% steps. At 100%, the official width is restored; actual width remains constrained by the window and native parent containers.

## Where does Google Drive backup save my data?

The experimental backup flow stores your saved bookmarks, highlights, annotations, and their folders in your own Drive under `AI-MarkDone/Backups/bookmarks`. It excludes unsaved annotations, excerpts, prompts, extension settings, and OAuth credentials. A full local Library export contains the same saved items. Older bookmark-only files still import and affect bookmarks alone.

Backup checks the uploaded file. Before restoring, review the merge preview: local-only items remain, duplicates are skipped, and conflicts keep the local copy by default. Backups run when you start them; they do not sync changes automatically.

Manage cloud files or test the connection under Data & backup. Trashing a Drive backup does not delete local Library data. Sign out disconnects AI-MarkDone from Drive and clears cached authorization. An interrupted upload can leave a file in Drive; failed verification reports whether cleanup is needed.

## How do message navigation and the directory work?

Use the page’s lower-right previous/next buttons. Left and right arrow keys also navigate when you are not typing, if enabled.

Choose Grouped or Expanded under Settings → Reading & messages. Grouped keeps the latest 20 turns directly accessible and groups older ones by date. The automatic history-loading setting asks ChatGPT to load more when you open a conversation, which may reload the page once. You can also use Refresh message directory and show or hide it under Buttons & shortcuts. Unloaded history may be missing.

## What does the character count include?

The count is weighted: common Chinese, Japanese, and Korean characters count as two; English letters A–Z and a–z, digits, and underscores count as one. Spaces and other characters do not count. Recognized code and formulas are skipped.

The optional time below the count prefers the reply update or creation time supplied by the website. If reply time is unavailable and the same turn has a reliable prompt time, it is labeled Prompt; otherwise no time is shown.

## Is AI-MarkDone paid?

AI-MarkDone is free. Feedback, reviews and optional support help its development.
