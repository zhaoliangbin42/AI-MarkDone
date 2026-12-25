# Changelog

# 6.5.5
2026-12-25

Hello, friends!

After the last update, some of you noticed that the page kept refreshing whenever you switched conversations. I traced it back to the automatic directory loading I added in that release. I've removed it and taken another look at the tools you use to read, annotate, and save conversations.

1. **A refreshed interface.** I adjusted text sizes, spacing, and button layouts in Reader, the Library, and several smaller windows. The directory and the buttons below it also adapt to shorter windows.
2. **More control over the reply outline.** Keep it beside the reply or move it to the left edge of the page. If you often open it by accident, set it to open on click and collapse to a single icon. You can also show just the top one or two heading levels in each reply. Thanks to Xiaohongshu users @岁月不言 and @花花有点坏.
3. **Settings are easier to find.** The message directory and reply outline each have their own group. Options like position and display mode sit side by side so you can switch with one click.
4. **Manage annotations right by the message box.** Insert one annotation, or search and select several to insert or delete together. Click the trash icon once and it turns into a Confirm delete button. Click again to delete, or simply double-click the icon.
5. **Steadier formula previews.** Previews flicker and shift less as you type. Scroll through a long equation or a large matrix, or fit the whole formula in the preview.
6. **Export filenames now include message numbers.** It's easier to tell batches from the same conversation apart. Pick message 7 first, then 2, 3, and 4, and your Markdown file will be named Conversation_2-4,7.md. Thanks to Xiaohongshu user @Jesse.
7. **More reliable message order in long conversations.** Fixed an issue that could put a new reply at the top of the directory. The directory, Reader, and exports also keep messages in order more reliably as older ones load.
8. **No more automatic refresh when switching conversations.** AI-MarkDone no longer reloads the page when you open or switch chats. You can still click Refresh message directory to load more history. Thanks to Xiaohongshu user @夜间光合作用.

I also fixed a few issues with bookmarks, Library backups, and keyboard shortcuts. Reader does a better job of keeping your place when you change the text size or switch to full screen.

Thanks for using AI-MarkDone and for pointing out the little things I sometimes miss, even when I use the extension every day!


# 6.5.0
2026-12-09

Long time no see, friends!

I've been working on the directory for long ChatGPT conversations. You can now choose how it displays messages and whether to try loading older ones automatically. If you save conversations as PDFs, you can preview the layout and edit the content before printing.

1. **A new Grouped directory view.** The latest 20 turns stay within reach, and older turns are grouped by date. Open a group to see timestamps and two-line summaries, preview a turn, or jump to the original. Choose Expanded in Settings → Reading & messages to browse one turn at a time. Existing Expanded preferences are kept. Thanks to Xiaohongshu user @花花有点坏.
2. **Choose how the directory loads.** Turn on automatic history loading under Reading & messages to ask ChatGPT to load more history when you open a conversation. The page may reload once. You can also show or hide the manual Refresh message directory button under Buttons & shortcuts.
3. **Preview and edit PDFs.** In Save Messages, choose PDF and then Preview & edit. Edit the Markdown, adjust formulas, or insert images while you preview the layout. Resize the two panes, choose Formal, Clean, or Notes, and adjust the paper size and margins. Thanks to QQ user @                      .
4. **Fix formulas showing up as LaTeX code in PDFs.** Matrices, boxed formulas, and inline math in paragraphs and tables render in both direct export and the PDF editor. LaTeX examples inside code blocks stay literal. Thanks to email user @Jingrui.
5. **Select text more reliably and see sharper diagrams.** Copy and highlight across paragraphs more reliably in ChatGPT. Reader also keeps a text selection that begins while it is opening. Thanks to Xiaohongshu user @章鱼哥今天也忙着宠爱自己. Both Reader views prefer safe SVG diagrams. Complex cards appear as static images when capture succeeds and retain a description when it fails. Thanks to Xiaohongshu user @Jesse.
6. **Long conversations and large Libraries feel smoother.** Directory jumps are more reliable, continuous generation causes fewer stalls, and Library sorting, search, and choosing a bookmark folder work more smoothly.

Thanks for using AI-MarkDone and for sending screenshots and steps to reproduce issues. I hope the update makes your everyday work a little easier.


# 6.4.0
2026-11-10

Hello, friends, and thank you for your continued support!

I have been busy writing my thesis lately, so updates have been less frequent. Seeing new people continue to use AI-MarkDone has been really encouraging. I read your feedback and will keep working through your suggestions as I can.

I started building this extension to make a ChatGPT tool that I would enjoy using every day, shaped by my own needs as a graduate student. I want it to be simple, efficient and helpful when needed, without getting in the way.

If you find AI-MarkDone useful, please consider sharing it with someone who might benefit from it. I hope it can help more people save time and work more efficiently.

Here are the main changes in 6.4.0:

1. Use the new Sticky highlights panel to keep highlights from the current conversation beside your reading. It renders preserved Markdown and lets you filter by color, locate the source, change colors or delete highlights. The panel can float or dock to the right, can be resized, and returns to floating mode on narrow screens.
2. Browse the current reply's headings from a new outline on the left side of the page. Reader's outline now shares the same styling and hierarchy guides.
3. Search questions and replies already obtained in the current conversation, with a separate result for each match. Open a result to locate the passage when its position can be verified. You can customize the search shortcut in Settings.
4. Adjust the directory preview font size independently for more comfortable reading. Thanks to Chrome user @Alex Wang.
5. Use the full message toolbar directly in directory previews to copy, open Reader, bookmark or export. Character count and available message times are shown there too.
6. Make text-selection toolbars smaller, update the Sticky entry icon and bring outlines, directories and common buttons into a more consistent visual style.
7. Keep Reader's bottom controls steady and improve feedback and recovery when opening Reader from older pages after an extension update.


# 6.3.0
2026-10-30

Hello, friends! This update brings a refreshed Reader, more reading themes, and improvements to navigation, directory previews and exports.

Recently, someone wrote to tell me they find AI-MarkDone useful, and it made me really happy. I started this project hoping it could make everyday work a little easier. Your feedback and encouragement motivate me to keep improving it. Thank you, everyone!

1. Refresh the Reader interface and choose from six reading themes.
2. Enter a number to jump directly to a Reader message. Hover over the folded pager to see all page numbers, preview messages and jump to one. Thanks to QQ user @成长！
3. Choose whether to display captured images and charts within AI replies in Reader.
4. Preview both the question and AI reply in the page directory, adjust preview length, and keep the preview within the available width on narrow pages. Thanks to Xiaohongshu user @舟遥遥以轻飏.
5. Use “Insert and delete” in the annotation window beside the input box. Annotations are deleted only after successful insertion. The window can also be moved and resized, and remembers its position and size during the current page session. Thanks to Xiaohongshu user @章鱼哥今天也忙着宠爱自己.
6. Insert a saved Prompt directly into the input box from its manager.
7. Choose links, code blocks, formula format and image links for Markdown exports. Choose images or text placeholders for PDF, PNG and offline Markdown ZIP; PDF layout has also been improved.
8. In ChatGPT conversations with a verified identity, save new annotations to the local Library by choosing Save, without a separate persistence switch.
9. Enable the page directory and AI reply previews by default; keep Enter-to-newline off and formula PNG copy/save on by default. Existing preferences for these controls are preserved.
10. If reply time is unavailable, show the associated prompt time with a label when it can be determined.
11. Make selection highlight swatches smaller and place directory preview settings in the directory group.


# 6.2.5
2026-10-21

Hello, friends! Version 6.2.5 improves page width, highlights, bookmark navigation and keyboard shortcuts. I have also simplified the smaller windows used every day. Thank you for sharing specific problems and helping me improve these details.

1. Simplify the annotation editor, with full source, window tools and deletion available on demand. Choose Save to submit the annotation. Thanks to email user @qds19100.
2. Fix page-width adjustments so conversation content and the input box change together. Thanks to Xiaohongshu user @Serein.
3. Fix recoloring existing highlights and improve selections across table cells, paragraphs and complete formulas. Thanks to email user @qds19100.
4. Improve cross-conversation bookmark navigation by opening the saved message directly.
5. Customize common keyboard shortcuts, with conflict feedback, disable controls and restore-to-default actions. Thanks to Xiaohongshu user @短片.
6. Adjust page width from 50% to 500% with a numeric field and minus/plus buttons in 25% steps; 100% restores the official layout. Thanks to GitHub user @neuromaancer.
7. Reduce the lower-right icons to leave more room for the input box. Thanks to Xiaohongshu user @Jar Sin.
8. Simplify Prompt, bookmark-saving, Send and Reader settings windows, keeping common actions visible and revealing less-used options on demand.
9. Improve the message export window with clearer groups for message selection and export options.
10. Fix completed replies missing from the directory or remaining unavailable to bookmarks, and keep Reader and current-message exports aligned with the latest content.
11. Choose annotations before copying, with no initial selection and an optional Prompt. Copying keeps the selection; confirmed batch deletion is available in the same window. Inserting annotations no longer deletes them automatically.


# 6.2.0
2026-10-13

Hello, friends! Version 6.2.0 focuses on the things we use often: writing annotations, copying content and exporting replies. ChatGPT has changed quite a bit recently. This update fixes the causes we reproduced behind missing directories and reply controls after conversation switches, failed bookmark saves, misplaced annotations and blank PDFs.

Some smaller windows still looked different from the management panel, so I have brought them together too. As the extension grows, I want its everyday tools to feel consistent and easier to use.

1. Write annotations in a movable in-page window with minimize, expand and explicit close controls. Clicking outside keeps it open. Text stays in the window while you write; only Save submits the annotation. Thanks to email user @qds19100.
2. Save supported charts and cards in an offline Markdown ZIP with image attachments. Choose static images or text placeholders in PDF and PNG. Unavailable content keeps an explanation.
3. Fix lost code fences, language labels, indentation, blank lines and inline code when copying Markdown, and prevent code from running into the following paragraph. Thanks to email user @oxwo277.
4. Fix bookmark saves reporting missing content when older messages load and reply numbers change while the save dialog is open.
5. Fix annotation and highlight jumps to the wrong passage. Opening a mark from Library now finds its reply, then the marked text. Thanks to Xiaohongshu user @三分钟热度.
6. Fix an identified printing conflict that caused blank message PDFs, and improve wide tables, long code and formula layout. Thanks to QQ user @成长！
7. Restore the directory and reply controls after conversation switches, including delayed content/buttons and regenerated replies. New installations show the directory by default; existing settings are preserved.
8. Unify the appearance of Prompt, export, Send, Reader settings, annotation, backup and popup windows. Improve text wrapping and button visibility in narrow windows, and tidy Chinese and English guidance.

# 6.1.0
2026-10-02

Hello, friends! Just like that, 6.1.0 is about to arrive. After the earlier fix for the message directory, many of you shared very positive feedback—this is something people use often. This time, I have strengthened the directory again. If you previously ran into a directory bug, please let me know whether the problem is now resolved. There are also several big updates. First, the message toolbar and the row of buttons at the lower-right of the page used to be fully expanded, and are now tucked away. During use, however, I found that adding an extra step for frequently used buttons could slow things down. You can now choose which of these buttons stay visible, and Settings has received a major upgrade.

The extension now has many features. I want to present them in the simplest, most intuitive way, but some are still easy to miss. That is why this update also adds a Feature overview page. For example, science and engineering students often need to write formulas. You can already preview formulas while typing in the input, then export PNG or SVG directly from that preview, without going through an external rendering tool. Features like this are tucked away and can be hard to discover. I hope Feature overview helps you get to know more of what the extension can do.

Here are the specific updates:

1. Further upgraded Settings, bringing the visible buttons into one place for management. Previews show how enabling, disabling, pinning, or unpinning buttons changes the result.
2. Added more color themes and custom colors. Thanks to Xiaohongshu user @Cindy.
3. Improved the input experience. Formula previews now appear when the text cursor enters a formula, rather than when the mouse hovers over it, so they do not interrupt reading.
4. Added direct image export from input formula previews and improved the preview experience.
5. Added Markdown cleanup options to Reader, making it easier to choose how content is presented. Thanks to QQ user @重量级知识分子.
6. Added switches for enabling or disabling floating annotation and highlight buttons. Thanks to QQ user @1.
7. Fixed the page losing its reading position after sending a message. Thanks to Xiaohongshu user @123321.
8. Repositioned the previous/next message buttons in a vertical stack at the lower-right of the page.

# 6.0.0
2026-09-25

Hi everyone! It has been a month since my last update, and I have missed sharing progress with you. I am happy to bring you the new 6.0.0 release. GPT-6 recently came out, and I wanted to see what the new model could do for UI design. The model is expensive: my Pro 5x usage ran out quickly, and I could not upgrade to 20x again at the time. Once it ran out, I had to wait for the next reset before I could continue, so development took longer than planned. I have also been busy preparing my paper, and the slower pace gave me more time to work on it. That turned out to be a silver lining. Thank you for waiting and understanding.

During that time, ChatGPT made a major website update on September 24. The timing gave me a chance to adapt the extension to the new site as part of this release.

## Interface and brand refresh

Most of the interface has been rebuilt. As more features were added, the message toolbars and the row of controls at the lower-right of the page could get in the way. Message actions now appear in a compact toolbar when you hover over a message, while the lower-right controls are grouped in a drawer that opens when clicked. The existing actions are still available.

The Library panel has also been redesigned and now uses the new AI-MarkDone logo. Settings are reorganized into categories and searchable. Input Enhancement options have moved into Settings because they are usually configured once and then left as they are.

## Highlights and annotations

Select text on a page to open a small action bar with Copy, Annotation, and three highlight colors: blue, yellow, and coral. Highlights and annotations can be managed together in the Library and shared between the original ChatGPT page and Reader.

**This is a broad update, so some details will continue to be refined. If you run into an issue or have suggestions about the Settings categories or interface, please let me know. I will keep building on 6.0.0 to make the extension smoother, simpler, and more pleasant to use.**

**If AI-MarkDone has been useful to you, you are welcome to support the project through the Support tab and encourage me to keep improving it. Your feedback and sharing the extension are also greatly appreciated. Thank you.**

## What’s new

- Rebuilt most of the interface; the remaining areas will be updated in future releases.
- Reorganized Settings and added search. Some categories may still need adjustment, so feedback is welcome.
- Added persistent color highlights that can be managed in the Library. (Thanks to Xiaohongshu user @yizhiqq.)
- Added “Insert and delete” to the annotation manager; an annotation is removed only after it is inserted successfully. (Thanks to QQ user @1.)
- Annotations and highlights are now shared between the original page and Reader.
- Improved Directory navigation and fixed incomplete content in Expanded mode. (Thanks to QQ user @dk and Xiaohongshu users @初心者与偏执狂.)
- Added message timestamps below the character count and refined the toolbar and statistics layout.
- Made the selected-text action bar more reliable. (Thanks to Tianshen Huang for the email feedback.)
- Enlarged Directory previews and added a control for preview length. (Thanks to Xiaohongshu user @momo.)
- Local Library import/export and Google Drive backups now include bookmarks, highlights, annotations, and folders; older bookmark files and backups remain readable.

# 5.4.1
2026-08-26

This release adds an on-demand entry point that can load all available messages in a ChatGPT conversation, avoiding the frustrating limits of incremental loading.

To keep the page stable, it does not run automatically when you enter a conversation. After opening a conversation, click “Refresh message navigation” in the lower-right corner. ChatGPT will then load the conversation messages, and the directory, Reader, and export will use the same complete content pool.

Updates:

1. Added full-message loading from the lower-right page action.
2. The directory, Reader, and export can use the complete message collection after loading finishes.
3. Fixed incomplete exports. Thanks to Xiaohongshu users @Elina and @忧郁的鳖老仔.

# 5.4.0
2026-08-22

Hi everyone. ChatGPT released a major website update last Friday, August 21. Many of you have probably noticed that not only the AI-MarkDone directory rail stopped working properly—the official directory is now only partially available as well. The root cause is another substantial change to ChatGPT's page structure and message-loading behavior. Here is what I observed.

From May through last Friday, ChatGPT used an incremental-loading model based on virtual nodes. In practical terms, the conversation was already available in the browser's background state when you opened a page, but ChatGPT only rendered the two or three messages near the current viewport. Virtual nodes reserved the space for the rest. When you moved near a message, ChatGPT rendered it from data that was already available locally in the browser. That is why previously loaded history could still appear after you went offline. AI-MarkDone's directory could use the reserved heights to jump directly to a message and let ChatGPT render it in place.

Since last Friday, ChatGPT has changed that model. It no longer reserves the height of the entire conversation with virtual nodes. When you open a conversation, it fetches only the latest two or three messages; older messages are neither preloaded in the browser nor represented by height placeholders. In other words, the page no longer has a stable total height. You may also have noticed that reaching the top triggers another load. That load requires the network, so if you go offline after opening the conversation, scrolling to the top cannot retrieve history that has not been loaded yet. This is why the plugin can no longer build the complete directory as soon as the page opens.

The good news is that ChatGPT still provides an official directory. Refreshing a conversation with the empty `?message=` query makes that navigation skeleton available, while the message bodies remain virtualized in the DOM.

This release is a larger update, so here are the main points to keep in mind:

1. Word count, formula copy, partial selection copy, and related message actions remain mounted-DOM features. They do not wait for source discovery or read messages outside the current message.
2. Ordinary conversation entry remains partial. The lower-right Refresh message navigation action refreshes with the empty `?message=` query to create ChatGPT's official navigation skeleton; it does not start a whole-page scroll sweep.
3. Directory, Reader, and export consume one shared ordered content pool. It is marked complete only after the official navigation count and every expected assistant body have been verified; otherwise it stays honestly partial and can be retried.
4. ChatGPT message bookmarks use the same shared navigation coordinator for same-page and post-route target restoration. The DOM remains authoritative for later message corrections, while persistent host-slot order keeps the shared consumer list stable.

Overall, the features outside the directory's progressive loading path should continue to work normally. Please give the update a try, and keep sending feedback and suggestions.

# 5.3.0
2026-08-20

Hi everyone. The website received some updates last week. In short, the page became a little more “lazy,” which meant that the previous proactive content-discovery path could fail in some situations, such as when the network was slow, leaving only the fallback strategy active. The fallback strategy simply reads content already loaded on the page, so it cannot read content that has not loaded yet. In that situation, the directory rail can show only entries for the loaded content instead of the entire conversation. We have now strengthened the content-discovery path, which should resolve this issue. Please continue to send feedback.

- Added Reader reading-position memory for the current page lifecycle; refreshing the page resets it. (Thanks to QQ user @1.)
- Added direct annotations on ChatGPT pages, with persistence across page refreshes and page switches.
- Fixed incomplete directory entries.
- Fixed several known issues.
- Updated the sponsor thank-you list. Thank you everyone for your support—it makes me very happy!

# 5.2.1
2026-08-11

After a lot of waiting, AI-MarkDone 5.2.1 is here.

ChatGPT recently updated its website. The visible experience changed only slightly, but the way the page organizes and loads content changed substantially, which disrupted AI-MarkDone's content discovery.

The directory rail, Reader, export, word count, formula recognition, and bookmarks all depend on that same discovery path. Once the path became unreliable, each of these features was affected in different ways.

Thank you for all the feedback, testing, and persistent requests for an update. This release continues the reorganization of content discovery, page adaptation, and feature consumption into a more reliable, stable, and coherent flow.

1. Formula display changed

   ChatGPT changed how formulas are displayed on the page. The previous recognition path could no longer reliably find the formula source, so copied formulas could become ordinary text. Formula recognition and copying have been adapted to the new presentation.

2. Message loading changed

   ChatGPT does not keep every message visibly mounted at the same time. It loads and displays parts of a conversation as needed. The old approach could mistake the messages currently visible on the page for the entire conversation, leaving the directory, Reader, export, and word count incomplete.

   The discovery path is now organized around one shared source: messages are recognized first, then the adapter turns them into stable content for the directory, Reader, export, copy, bookmarks, and word count. This reduces inconsistencies between features and makes the extension better prepared for future website updates.

![5.2.0 content architecture](icons/aimd-content-architecture-5.2.0.svg)

Finally, I also hope you will take a look at my iOS app, Mappamory—a private map contact book for remembering friends and the places connected to your stories.

## Fixed

- Fixed the directory rail failing to appear under some conditions (thanks to Xiaohongshu user @影 for helping test, and to everyone who shared feedback in Xiaohongshu and the QQ group).
- Fixed ChatGPT page width not being restored after a page reload (thanks to Xiaohongshu user @秒睡大王).
- Fixed the directory highlight not always matching the message currently being viewed.
- Aligned official-page atomic selection highlighting with Reader for code, formulas, tables, images, and structural Markdown units.

# 5.2.0
2026-08-07

After a lot of waiting, AI-MarkDone 5.2.0 is here.

ChatGPT recently updated its website. The visible experience changed only slightly, but the way the page organizes and loads content changed substantially, which disrupted AI-MarkDone's content discovery.

The directory rail, Reader, export, word count, formula recognition, and bookmarks all depend on that same discovery path. Once the path became unreliable, each of these features was affected in different ways.

Thank you for all the feedback, testing, and persistent requests for an update. This release fixes the visible problems and reorganizes content discovery, page adaptation, and feature consumption into a more reliable, stable, and coherent flow.

1. Formula display changed

   ChatGPT changed how formulas are displayed on the page. The previous recognition path could no longer reliably find the formula source, so copied formulas could become ordinary text. Formula recognition and copying have been adapted to the new presentation.

2. Message loading changed

   ChatGPT does not keep every message visibly mounted at the same time. It loads and displays parts of a conversation as needed. The old approach could mistake the messages currently visible on the page for the entire conversation, leaving the directory, Reader, export, and word count incomplete.

   The discovery path is now organized around one shared source: messages are recognized first, then the adapter turns them into stable content for the directory, Reader, export, copy, bookmarks, and word count. This reduces inconsistencies between features and makes the extension better prepared for future website updates.

![5.2.0 content architecture](icons/aimd-content-architecture-5.2.0.svg)

Finally, I also hope you will take a look at my iOS app, Mappamory—a private map contact book for remembering friends and the places connected to your stories.

![Mappamory — map-based contacts](icons/mappamory-promo-poster.png)

# 5.1.1
2026-08-05

Thank you for all your support—AI-MarkDone has earned the Chrome Web Store's Featured badge! I’ll continue holding every release to a high standard, with the goal of giving everyone who uses ChatGPT a better experience on the web.

Recent ChatGPT website changes could cause the directory rail and message word counts to stop working. Thanks to everyone who reported it; this release restores those paths and adds Reader annotation workflows.

1. Added local Reader annotation persistence. Thanks to GitHub user @KryogenBlue.
2. Added a centralized Reader annotation manager. Thanks to Xiaohongshu user @小红薯67542EF1.
3. Added `Ctrl/Cmd+Enter` to save annotations while Enter remains a newline. Thanks to Xiaohongshu user @小红薯Jesse.
4. Upgraded ChatGPT content discovery to stabilize the Reader directory rail and message word counts. Thanks to the Xiaohongshu community.
5. Added configurable `Ctrl/Cmd+C` and `Ctrl/Cmd+Shift+C` shortcuts for canonical Markdown selection copy.

# 5.1.0
2026-08-04

Recent ChatGPT website changes could cause the directory rail and message word counts to stop working. Thanks to everyone who reported it; this release restores those paths and adds Reader annotation workflows.

1. Added local Reader annotation persistence. Thanks to GitHub user @KryogenBlue.
2. Added a centralized Reader annotation manager. Thanks to Xiaohongshu user @小红薯67542EF1.
3. Added `Ctrl/Cmd+Enter` to save annotations while Enter remains a newline. Thanks to Xiaohongshu user @小红薯Jesse.
4. Upgraded ChatGPT content discovery to stabilize the Reader directory rail and message word counts. Thanks to the Xiaohongshu community.
5. Added configurable `Ctrl/Cmd+C` and `Ctrl/Cmd+Shift+C` shortcuts for canonical Markdown selection copy.

# 5.0.2
2026-07-26

- Fixed inaccurate directory navigation in long ChatGPT conversations. Thanks to @念即观 | Mind is Vision and the many users who shared feedback.
- Atomic selection copy now uses plain Markdown text, preventing formulas from becoming incorrect when formatted Markdown is pasted into Markdown editors. Thanks to QQ user @盐焗小星球.
- Improved the stability of ChatGPT message statistics. Thanks to Xiaohongshu user @伊拉克大灭霸.

# 5.0.1
2026-07-20

Hi everyone. AI-MarkDone 5.0.1 is here. This release changes quite a few parts of the extension, so the first build may feel less stable than previous versions. If anything gets in your way, please send feedback.

This update started as a spontaneous idea. I have been using ChatGPT heavily lately, and the composer kept feeling slower and less structured than I wanted. After Codex added basic Markdown list authoring, I found the workflow so comfortable that I started wondering whether the official ChatGPT composer could offer something similar.

That idea became Input Enhancement. The ChatGPT composer now supports lightweight Markdown authoring, formula suggestions, and live formula previews. If Markdown is already part of your daily workflow, the faster structure and formula input should feel familiar immediately. You can enable the feature in Settings and turn it off whenever you do not need it.

The other major addition is atomic Markdown copy directly on the official ChatGPT page. Select a complete formula, code block, table, heading, list item, quote, or other supported content unit, then press Ctrl/Cmd+C to copy its canonical Markdown source. Collecting a small part of an answer no longer requires opening Reader or rebuilding the formatting by hand. This feature also has its own Settings switch.

**I now have a bigger goal for AI-MarkDone: turn it into an extremely efficient ChatGPT workspace while keeping it focused and lightweight. Every feature should be easy to enable or disable, and every feature will remain free.**

## How the new directory works

### Why did the directory lose history, and what actually changed?

The visible symptom was a directory with missing entries. The underlying problem was that the old version treated “messages currently mounted on the webpage” as “the complete conversation.”

A long ChatGPT page behaves like a moving window. To control memory and rendering cost, ChatGPT keeps nearby messages mounted and temporarily unloads older messages farther away. The old directory scanned those page nodes directly, so it could only see the part of the conversation inside that moving window. History-cleanup extensions could collapse or remove the same nodes and produce the same result.

Version 5.0.0 separates the two jobs. One layer follows the conversation structure already loaded by ChatGPT and uses stable message identities to recover the active branch, full order, and complete rounds. A second layer tracks only which messages are currently mounted and where they appear on the page. The first layer builds the directory; the second handles scrolling and positioning. When an older target is not mounted, AI-MarkDone progressively brings it back into the page and locates it only after the message identity matches.

The directory can now keep its history while you scroll through a long conversation, switch branches, or use a history-cleanup extension. Reader, copy, export, and bookmarks consume the same verified conversation content, while the directory and message navigator share the same identities and order. The extension also avoids rescanning the entire conversation after every small page change, reducing its overhead on long chats.

## A quick introduction to my app: Mappamory

Mappamory is also approaching a major update, and many early users have already told me that it has become genuinely useful in daily life.

Most of us have had the same experience: a friend once mentioned their hometown, school, or workplace, then the detail disappeared from memory before the next meeting. Those places matter, but there has never been a convenient tool built around remembering them.

Mappamory is a map-based contact book for that exact need. Add the people you care about, save places such as hometowns, schools, workplaces, and favorite cities, then view those connections together on a map.

Every detail is entered by you and stored locally on your device. It is your private map contact book for remembering people and the places connected to your shared stories.

![Mappamory — map-based contacts](icons/mappamory-promo-poster.png)

Visit [https://mappamory.com/](https://mappamory.com/) to learn more and download the app.

## Added

- Added Markdown enhancement to the ChatGPT composer, including basic Markdown authoring, formula suggestions, and live formula previews.
- Added atomic Markdown copy on ChatGPT. Select a complete formula, code block, table, heading, list item, quote, or other supported unit and press Ctrl/Cmd+C to copy canonical Markdown.
- Added the standard message toolbar to Deep Research reports, including Reader, copy, export, Save Messages, and bookmark workflows.
- Added QQ and Xiaohongshu community invitations to Feedback so users can scan and join the discussion.
- Added a dedicated Mappamory section introducing the map-based contact book and its main capabilities.

## Improved

- Chrome and Firefox are now the supported browser targets. Safari is no longer part of release validation or distribution.
- Substantially reduced repeated ChatGPT page scans and startup work, making toolbars, the directory, and long-conversation interactions lighter.
- Reworked long-image export. Selected messages are combined into one PNG when safe, with oversized captures split into the fewest practical images and packaged automatically.
- Refined the visual hierarchy and responsive layout across Reader, Bookmarks, Settings, Input Enhancement, toolbars, dialogs, and Feedback.

## Fixed

- Fixed the directory losing historical messages in long ChatGPT conversations. Thanks to Email user @高程 and everyone else who reported it.
- Fixed the directory losing message history after using a ChatGPT history-cleanup extension. Thanks to Email user @Howard Lou.
- Fixed language selection failing to persist reliably across cold startup, rapid switching, and some page types.
- Fixed dialogs or panels occasionally leaving a transparent overlay behind and blocking clicks on ChatGPT.
- Kept the directory, Reader, export source, and message-toolbar word count synchronized when a completed new reply appears, without waiting for a page refresh or reading authentication information.
- Restored Reader content and word counts when ChatGPT remounts a visible reply during long-conversation virtualization.

# 5.0.0
2026-07-19

Hi everyone. AI-MarkDone 5.0.0 is here. This release changes quite a few parts of the extension, so the first build may feel less stable than previous versions. If anything gets in your way, please send feedback.

This update started as a spontaneous idea. I have been using ChatGPT heavily lately, and the composer kept feeling slower and less structured than I wanted. After Codex added basic Markdown list authoring, I found the workflow so comfortable that I started wondering whether the official ChatGPT composer could offer something similar.

That idea became Input Enhancement. The ChatGPT composer now supports lightweight Markdown authoring, formula suggestions, and live formula previews. If Markdown is already part of your daily workflow, the faster structure and formula input should feel familiar immediately. You can enable the feature in Settings and turn it off whenever you do not need it.

The other major addition is atomic Markdown copy directly on the official ChatGPT page. Select a complete formula, code block, table, heading, list item, quote, or other supported content unit, then press Ctrl/Cmd+C to copy its canonical Markdown source. Collecting a small part of an answer no longer requires opening Reader or rebuilding the formatting by hand. This feature also has its own Settings switch.

**I now have a bigger goal for AI-MarkDone: turn it into an extremely efficient ChatGPT workspace while keeping it focused and lightweight. Every feature should be easy to enable or disable, and every feature will remain free.**

## How the new directory works

### Why did the directory lose history, and what actually changed?

The visible symptom was a directory with missing entries. The underlying problem was that the old version treated “messages currently mounted on the webpage” as “the complete conversation.”

A long ChatGPT page behaves like a moving window. To control memory and rendering cost, ChatGPT keeps nearby messages mounted and temporarily unloads older messages farther away. The old directory scanned those page nodes directly, so it could only see the part of the conversation inside that moving window. History-cleanup extensions could collapse or remove the same nodes and produce the same result.

Version 5.0.0 separates the two jobs. One layer follows the conversation structure already loaded by ChatGPT and uses stable message identities to recover the active branch, full order, and complete rounds. A second layer tracks only which messages are currently mounted and where they appear on the page. The first layer builds the directory; the second handles scrolling and positioning. When an older target is not mounted, AI-MarkDone progressively brings it back into the page and locates it only after the message identity matches.

The directory can now keep its history while you scroll through a long conversation, switch branches, or use a history-cleanup extension. Reader, copy, export, and bookmarks consume the same verified conversation content, while the directory and message navigator share the same identities and order. The extension also avoids rescanning the entire conversation after every small page change, reducing its overhead on long chats.

## A quick introduction to my app: Mappamory

Mappamory is also approaching a major update, and many early users have already told me that it has become genuinely useful in daily life.

Most of us have had the same experience: a friend once mentioned their hometown, school, or workplace, then the detail disappeared from memory before the next meeting. Those places matter, but there has never been a convenient tool built around remembering them.

Mappamory is a map-based contact book for that exact need. Add the people you care about, save places such as hometowns, schools, workplaces, and favorite cities, then view those connections together on a map.

Every detail is entered by you and stored locally on your device. It is your private map contact book for remembering people and the places connected to your shared stories.

![Mappamory — map-based contacts](icons/mappamory-promo-poster.png)

Visit [https://mappamory.com/](https://mappamory.com/) to learn more and download the app.

## Added

- Added Markdown enhancement to the ChatGPT composer, including basic Markdown authoring, formula suggestions, and live formula previews.
- Added atomic Markdown copy on ChatGPT. Select a complete formula, code block, table, heading, list item, quote, or other supported unit and press Ctrl/Cmd+C to copy canonical Markdown.
- Added the standard message toolbar to Deep Research reports, including Reader, copy, export, Save Messages, and bookmark workflows.
- Added QQ and Xiaohongshu community invitations to Feedback so users can scan and join the discussion.
- Added a dedicated Mappamory section introducing the map-based contact book and its main capabilities.

## Improved

- Chrome and Firefox are now the supported browser targets. Safari is no longer part of release validation or distribution.
- Substantially reduced repeated ChatGPT page scans and startup work, making toolbars, the directory, and long-conversation interactions lighter.
- Reworked long-image export. Selected messages are combined into one PNG when safe, with oversized captures split into the fewest practical images and packaged automatically.
- Refined the visual hierarchy and responsive layout across Reader, Bookmarks, Settings, Input Enhancement, toolbars, dialogs, and Feedback.

## Fixed

- Fixed the directory losing historical messages in long ChatGPT conversations. Thanks to Email user @高程 and everyone else who reported it.
- Fixed the directory losing message history after using a ChatGPT history-cleanup extension. Thanks to Email user @Howard Lou.
- Fixed language selection failing to persist reliably across cold startup, rapid switching, and some page types.
- Fixed dialogs or panels occasionally leaving a transparent overlay behind and blocking clicks on ChatGPT.

# 4.8.0
2026-07-11

Hi everyone, and thank you for your continued support. This update brings several useful improvements and fixes a number of issues reported by the community.

## How it works

### Why could selection-translation extensions stop working?

Some users reported that selection-translation popups could stop appearing after AI-MarkDone was enabled.

Different translation extensions work in different ways, so we cannot confirm one universal root cause. Our working theory is that many of them watch text selection, pointer events, focus changes, and nearby page structure before mounting a popup beside the selection. AI-MarkDone previously inserted its bookmarks entry into ChatGPT's own header, which meant multiple extensions could be observing or modifying the same sensitive area.

Even when neither extension intentionally blocks the other, changes in DOM structure, event order, focus, or overlay detection can still prevent a popup from appearing. AI-MarkDone now leaves the ChatGPT header alone and places the bookmarks-panel entry inside its own lower-right controls. This reduces interference with the host page and with other extensions that depend on selection behavior.

This explanation remains an informed hypothesis, but reducing our footprint inside ChatGPT's native UI is the safer and more compatible boundary.

### Why did Reader annotations need a management layer?

Special thanks to GitHub user @rqhu1995 for contributing the Reader annotation-management improvements in this release.

Reader annotations originally focused on the act of marking text: select a passage, add a note, and return to it through the highlight and gutter anchor. That works well for a few annotations, but becomes harder to manage once a long response contains many of them.

Reader now provides one annotations list with creation-time and text-position ordering, direct navigation, editing, and deletion. Copy, export, and Send insertion reuse the same ordering preference.

Text position is intentionally different from a screen coordinate. Fonts, Reader width, and rendering can all move content around, so a pixel location would be fragile. Instead, annotations keep text ranges and surrounding context, then resolve them against the current Reader content. LaTeX and TeX code blocks also wrap by default and can be toggled manually, making long formula source easier to read.

Thank you again to @rqhu1995 for the contribution. Issues and pull requests from the community are always welcome.

## Improved

- Improved Reader annotation management with one list for creation-time or text-position sorting, direct navigation, editing, and deletion. Copy, export, and Send insertion now share the selected order. Thanks to GitHub user @rqhu1995.

## Fixed

- Hid the right-side directory rail's internal scrollbar in dark mode while preserving scrolling. Thanks to Xiaohongshu user @Puppy Capital.
- Fixed compressed and misaligned Reader settings rows on short screens by preserving row height and scrolling the settings content when needed. Thanks to Xiaohongshu user @Puppy Capital.
- Moved the bookmarks-panel entry out of ChatGPT's header so it no longer interferes with selection-translation popups. Thanks to Email user @xiangzhu xu.
- Fixed custom Prompt insertion when an autocomplete suggestion is clicked with the mouse. Thanks to Xiaohongshu user @Lunas.
- Fixed oversized formula SVG exports and improved compatibility with PowerPoint and other applications by producing compact, standalone vector files. Thanks to Xiaohongshu user @DXL.

# 4.7.0
2026-06-28

Hi everyone. This update took a while too. It fixes a few known issues and adds several features people have been asking for: Prompt management, page bookmarks, ChatGPT width controls, Enter for new lines, extra spacing for the right-side directory rail, formula copy formats, and a cleaner PDF export background.

## ==A quick note about my first iOS app: Mappamory==

==Before getting back to AI-MarkDone, I want to briefly introduce my first iOS app, Mappamory. It came from a small problem that feels especially common when people move around a lot: someone grew up in one state, went to college in another, now works in a different city, and maybe still has family somewhere else. You remember the person, but the places blur. Later, when you are traveling through Austin, Seattle, Boston, or wherever, you may not remember which friend once said they lived nearby.==

==Mappamory is built for that person-first kind of memory. Contacts are good for phone numbers and addresses, Notes is good for text, and Google Maps or Apple Maps are good for places. But none of them are quite made for "show me all the places connected to this person" or "who do I know around this city?" With Mappamory, you can save multiple places for a friend, classmate, client, or colleague, add tags like hometown, school, work, or favorite spot, and then open everything on a map when it becomes useful.==

==Like AI-MarkDone, I want Mappamory to feel clean, quiet, and respectful. It is not a social network and it is not for tracking anyone's live location. It does not share addresses with other people, and it does not need network access. Everything comes from what you choose to record, and it stays on your phone like a private contact book with a map attached.==

==Mappamory has just launched and is still moving quickly. If you download it before July 31, please contact me on X and I will give you a one-year redemption code. Feedback, support, and sharing are all very welcome. This app is not a random side idea for me; it comes from something I actually need, and I plan to keep maintaining it and adding more useful features.==

==Download: [https://apps.apple.com/cn/app/mappamory/id6769453796](https://apps.apple.com/cn/app/mappamory/id6769453796?l=en-GB)==

## Prompts panel

Back to AI-MarkDone. The part I most want to talk about in this release is the new Prompts panel.

Many of you probably already use some kind of prompt manager. At first, I did not think AI-MarkDone needed to include one. But if one extension is needed for feature A, another for feature B, and another for feature C, the browser slowly gets crowded. Since AI-MarkDone already focuses on reading, copying, organizing, and sending long ChatGPT conversations, it makes sense to bring a lightweight prompt workflow into the same place.

So this release adds a local Prompt Library. It is not a cloud service and not a prompt marketplace. It is just a small local tool for prompts you use often. You can manage them from the Prompts panel, and you can type `\` in either the ChatGPT composer or the Reader send box to quickly bring up matching prompts.

I also included a few default prompts, mostly as examples for people who are still building their own workflow. If you already have your own prompts, you can skip, edit, or delete them.

Two of them are the ones I find most interesting:

1. Web ChatGPT can still borrow the idea of Skills. `Humanize Text With a Skill`, for example, shows the basic pattern: give ChatGPT a Skill link from GitHub, ask it to read the Skill instructions first, and then use that method to polish the text.
2. If Skills are awkward to call directly in the browser, why not package a Skill as a Prompt? This came from my own thinking about what a Skill really is. `Create a Reusable Skill` is a small experiment around that idea: describe the Skill you want, add the workflow, steps, and constraints, and ChatGPT will try to understand that process and flatten the whole Skill into one complete Prompt. The result may include instructions, and it may even include runnable scripts. In that sense, it is a flattened form of a Skill. The basic workflow is: first use this Prompt to generate the Skill Prompt you want, then copy the generated Prompt into a new chat and run it there. In theory, the new chat should then behave according to that Skill.

This is still experimental, and I have not tested every edge of it myself. Treat it as something to play with. It may not work perfectly every time, but I hope it gives people a useful idea: a Prompt does not have to be just a short instruction. It can also be a process, a set of constraints, or a small working method.

As usual, I tried to keep the feature quiet. You can open Prompts from the lower-right controls, use `\` for fast insertion, hide the lower-right entry point, or separately turn off the automatic `\` suggestions while keeping the Prompts panel available manually.

I will also keep sharing ChatGPT usage notes and thoughts about AI workflows on X. And one small reminder: click the extension icon from time to time. Each update includes a changelog, and I use it to explain not only what changed, but also why I made those choices.

## Added

- Added an option to make Enter insert a new line in the ChatGPT composer. When enabled, plain Enter adds a line break, while Cmd/Ctrl + Enter still sends. Thanks to Xiaohongshu user @Puppy Capital.
- Added page-level bookmarks. The lower-right controls now include a bookmark button for saving the current ChatGPT conversation page. Thanks to Xiaohongshu user @Colin 的 AI 杠杆.
- Added a ChatGPT content-width control for wider long-form reading. Thanks to Xiaohongshu user @Wesley.
- Added right-side directory rail spacing control, useful when a browser scrollbar overlaps the rail. Thanks to Xiaohongshu users @Puppy Capital and @i-.
- Added a local Prompts panel for managing reusable prompts. Thanks to Xiaohongshu user @谦卑于世.
- Added `\` prompt autocomplete in both the official ChatGPT composer and the Reader send box.
- Added a setting to turn off automatic `\` Prompt suggestions while keeping the Prompts panel available manually.
- Added multiple formula source wrapper formats, including Markdown dollar, LaTeX bracket, raw LaTeX, equation, and equation*. Thanks to Email user @Jiangpeng Wang.

## Improved

- Reader selection copy is more precise. Partial selections inside tables, code blocks, and other closed blocks now copy only the selected text; the full block format is preserved only when the whole block is selected. Thanks to GitHub user @rqhu1995.
- Markdown copy and Markdown export now apply your selected formula format at the output boundary, without changing Reader display or PDF/PNG rendering.

## Fixed

- Fixed PDF export inheriting the current theme background. Exported PDFs now stay white with dark text, which is better for saving and printing. Thanks to Xiaohongshu user @i-.

# 4.6.0
2026-06-18

Hi everyone. This update has been brewing for a long time, and it is a fairly large one.

For a while now, I have wanted to solve a very specific and very annoying problem: long ChatGPT conversations can become painfully slow. I am a Pro user, and when I use Pro models, each answer can be very long. In my own daily use, once a conversation has more than three very long messages, the page can already feel heavy. Even Reader could only ease the problem before; it could not remove the underlying pressure completely.

The reason is not mysterious. ChatGPT's page has to render a lot of heavy Markdown, especially when a response contains many formulas. When that rendering pressure is high, everything you do inside the ChatGPT page can become slower: scrolling, clicking, copying, and even opening extension UI. ChatGPT has already optimized this. Around the end of April, the page started moving toward incremental loading, where older messages can be unloaded to reduce the total rendering cost. Even so, the rendering pressure of very long messages does not disappear.

So this time I tried a different route: if the ChatGPT page itself is slow, can we step outside that page?

## How it works

This is my favorite part.

AI-MarkDone already had Reader. On the ChatGPT page, it discovers messages, extracts the content, normalizes the structure, and renders everything again inside Reader. Since AI-MarkDone can already extract the messages, I started wondering whether the same Reader could be opened in an independent extension page.

After checking the browser extension APIs, I found that this is possible. An extension page can build a bridge with the original ChatGPT tab through the browser runtime. In other words, the independent page renders the full Reader, while the original ChatGPT tab still provides content, refresh, send, locate, and source-position actions. The two sides stay connected through browser-internal messaging.

This means the main reading experience no longer depends on ChatGPT's own DOM and Markdown rendering load. The detached Reader runs in the extension's own page, with a cleaner environment and more controllable rendering cost. You can still refresh, send, and locate the original message, but the reading surface has been pulled out of the slow page.

In practice, this was not just a matter of moving the Reader somewhere else. The bridge, session lifecycle, refresh, send, locate, bookmarks, themes, and formula styling all had to line up across the original page and the independent page. Since this is now a real Reader, I also moved several reading controls back into the Reader itself: font size, width, and display preferences can now be adjusted directly while reading.

Honestly, I now prefer continuing conversations from Reader myself. It avoids long-page lag and gives me annotations, Sticky, copy, bookmarks, and other small conveniences in one place. If you often read long conversations and have not tried Reader yet, I really recommend giving it a try.

## Privacy

I also want to be very clear about privacy.

AI-MarkDone currently has no networking capability, and all of the code is public on GitHub. If you are unsure, you can send the GitHub link to ChatGPT and ask it to help inspect the code with you.

The content discovery path exists to support Copy Markdown, navigation, Reader, bookmarks, and export. These features need to read the current page content before they can work. The new detached Reader follows the same principle: it runs inside a browser-managed extension page and talks to the original ChatGPT tab through an internal browser channel. It does not send your content to any external server. When you close the detached page, that session ends as well; it is not saved as an extra long-term copy.

## ==A small introduction to my iOS app: Mappamory==

==Now comes the part where I reveal my little personal agenda. Graduation season is here, and many friends are heading to different places. I have always wanted a simple place to remember friends' hometowns, workplaces, schools, and cities they often visit. Because of that real need, I built an iOS app called “好友迹”, with the English name Mappamory.==

==It is a friends map contact book. You can create people, add multiple places for each person, and tag those places. The people and places then appear on a map. Every time a friend mentions a place, you can quickly record it. Over time, the map slowly fills up, and you may realize how many people around you have scattered across different cities.==

==When you meet again, you will not have to feel awkward because you forgot someone's hometown, school, or workplace. When you arrive in a city, you can open the map and remember that a friend is living there, and maybe decide to meet. The app is designed to be easy to use, simple, and pleasant.==

==The app has just launched. If you download it before June 30, 2026, please contact me on Xiaohongshu or X, and I will give each person a one-year redemption code. I would also love your feedback, support, and help sharing it. I really enjoy the feeling of people working together to make something better.==

==One more note: Mappamory is not a social app. It does not require an account or network access. Everything you record stays local on your device. If you are interested, you are very welcome to try it.==

==Download: [https://apps.apple.com/cn/app/mappamory/id6769453796](https://apps.apple.com/cn/app/mappamory/id6769453796?l=en-GB)==

==Thank you again. AI-MarkDone will not run any third-party ads, but I hope you will not mind me introducing my own app here. Haha, ~\(>=▽<=)/~==

## Added

- Added detached Reader view mode, which opens Reader in an independent extension page to avoid ChatGPT long-message page lag. The entry is in the lower-right corner of the ChatGPT page.
- Added a setting to open Reader fullscreen by default.
- Added Reader-local display controls such as font size and width, making long reading sessions more comfortable.
- Added an option for formula click-copy to include `$...$` or `$$...$$` math delimiters automatically. Thanks to Email user @Jiangpeng.

## Improved

- Reworked the single-formula PNG/SVG/MathML export path. Formula image export now prefers the formula DOM already rendered on the page, so Chinese text, underbraces, matrices, and other complex formulas should be more stable. Thanks to Xiaohongshu users @千载角黍 and @小红薯67542EF1.
- Aligned detached Reader with in-page Reader for refresh, send, locate, bookmarks, theme, and formula rendering.

## Fixed

- Fixed Markdown parsing where inline `$$...$$` could be treated as display math. Thanks to Xiaohongshu user @花花有点坏.
- Fixed cases where formula image export could fail, render Chinese text incorrectly, or become unstable for larger formulas.
- Fixed ChatGPT component wrappers leaking into Reader, copy, export, and bookmark content.

## Daily Tips

- You can use the Left and Right arrow keys on the page to switch between previous and next messages, as long as the cursor is not inside the input box. In short: click an empty area first, then press the arrow keys. If it does not work, you can enable it separately in Settings.
- Most features can be turned on or off individually from Settings. If something feels distracting, open Settings, find the matching switch, and turn it off.
- Your ratings and feedback are what keep me improving AI-MarkDone. You are also welcome to leave me a message on X: https://x.com/Benkozhao.

# 4.5.1
2026-06-07

Friends, thank you for waiting, and thank you for all the support. A few days ago, ChatGPT started rolling out its own conversation navigation rail, so in the previous version I removed the AI-MarkDone navigation rail. What I did not expect was that many people reached out and told me their ChatGPT page did not have that official rail. It now looks like the official navigation is probably a staged rollout rather than something available to everyone.

So in this version, the AI-MarkDone navigation rail is back. When you enable the plugin rail, AI-MarkDone will hide ChatGPT's official rail by default so the two do not appear at the same time. Some people also told me they prefer the plugin rail, so this version gives that choice back to you.

This release also includes several fixes. The ==website== built specifically for AI-MarkDone is now mostly ready as well. You are very welcome to visit it and help share it. It contains many practical guides for using the extension, and because I also want to help people understand how things work, I have added some notes about extension development too. There is still a lot to improve on the site, because the workload is not small, but if you are interested, feel free to bookmark it early.

If AI-MarkDone is useful to you, a five-star rating and a short review in the extension store would help a lot. Sharing it with more people is also very welcome, so the extension can reach others who need it.

## Restored

- Restored the ChatGPT right-side navigation rail. Since some users already have ChatGPT's official rail, enabling the AI-MarkDone rail now hides the official one by default. Thanks to everyone on Xiaohongshu who kept asking for it.
- Restored formula recognition support for DeepSeek, Claude, and Gemini. Some users said removing these platforms also removed a high-frequency formula workflow. After weighing the complexity of formula recognition against how often these websites change, I decided to restore formula recognition only. Other features on those platforms will not be maintained. Thanks to Xiaohongshu user @蝴蝶译梦机.

## Fixed

- Reader extraction now correctly handles new ChatGPT noise content. Previously, formulas or underlined text could sometimes turn into strange characters in Reader or copied Markdown source. In short, these are ChatGPT's new generative UI blocks or internal annotations; AI-MarkDone now cleans them before Reader, copy, export, and bookmark save. Thanks to Xiaohongshu user @momo.
- Fixed Firefox content discovery failures that could break bookmark saving, Copy Markdown, Reader, and related features. Thanks to Xiaohongshu user @老年人.

## Website and Support

- The ==website== is mostly ready: https://zhaoliangbin42.github.io/ai-markdone/en/
- If you like the extension, ratings, reviews, and sharing are all very welcome. They help AI-MarkDone reach more people who may need it.

# 4.5.0
2026-06-05

Thanks for waiting. I wanted this update to feel like a real meal, so I spent a lot of time in the kitchen. I believe good food is worth the wait, and I think this release is one of those good meals. It adds several practical features, fixes a number of rough edges, and finally brings AI-MarkDone its own product website.

## Google Drive Backup

The biggest and most time-consuming feature in this release is Google Drive Backup. You can find it in Settings. The authorization flow is intentionally direct: click the button, follow Google's authorization page, and you are ready to back up.

AI-MarkDone itself does not collect your information. Your data stays on this device, or, after you authorize Google Drive, in your own Drive. Once connected, you can back up your bookmarks to Google Drive and restore them on another device.

Restore does not write immediately. It first shows a preview of the merge result. The restore path uses safe merge: it keeps your existing local bookmarks and only adds remote-only items. This feature is still experimental, though, so before using it for the first time, please export a local copy of your bookmarks.

## Position Restore and Message Switching

This release also adds two practical ChatGPT improvements.

First, after sending a message, AI-MarkDone can keep you near your current reading position instead of letting ChatGPT force you to the bottom every time. Second, you can use the Left and Right arrow keys to move between messages. If you do not like keyboard navigation, you can turn it off from Settings.

Both features are small on the surface, but they solve real reading pain: staying focused, moving faster, and landing on the right message more precisely.

## Platform and Navigation Cleanup

AI-MarkDone now retires DeepSeek, Claude, and Gemini page adaptation. Existing bookmarks from those platforms stay in the bookmarks panel and will not be deleted. I am focusing maintenance on ChatGPT, because I want the ChatGPT path to be as polished, reliable, and useful as possible.

The old AI-MarkDone right-side navigation rail is also gone for now. It was originally a useful replacement when ChatGPT did not provide its own navigation. Now that ChatGPT has an official navigation experience, I think our old rail no longer needs to stay on the page. I will continue watching feedback.

## Website

One more piece of good news: the long-delayed product website is finally online.

Website: https://zhaoliangbin42.github.io/ai-markdone/en/

The site is still not perfect, but I hope it helps AI-MarkDone reach more people who have the same workflow pain. The extension will stay free. If you like it, ratings in the extension store and stars on GitHub are both very welcome.

## How it works

This time I want to explain a bug that made the extension feel disconnected after a ChatGPT tab had been open for a long time.

The reason is related to how modern Chrome extensions work. Under Manifest V3, the background runtime is not a page that stays alive forever. It is an event-driven service worker. When the browser thinks it has nothing to do, it may stop that worker and wake it again later.

At the same time, a ChatGPT tab left in the background for a long time may be frozen, discarded, or restored lazily by the browser. When the extension background tries to send a message to that tab, the tab may already be closed, its id may be stale, or the content script inside the page may not be ready yet. That is when errors like "No tab with id" or "Receiving end does not exist" can appear.

The fix is not to keep the background alive forever. That would waste resources and fight the browser. Instead, AI-MarkDone now treats those lifecycle failures as normal: before toggling the UI, it pings the page first; if the page is not ready, it does not force the command. When the ChatGPT page becomes available again, the content script sends a ready signal back to the background, and the background updates state using the real tab id.

In short: no polling, no artificial keep-alive, and no background busywork. The page and background simply reconnect when the browser wakes them. I will keep watching this path, but I think this is the right direction: recover when needed without quietly burning system resources.

## Added

- Added Google Drive Backup and Restore (experimental). Please send feedback, and export a local copy before using it for the first time. Thanks to GitHub user @eagleshang5-lang and Xiaohongshu user @Lunas.
- Added restore-position-after-send, so sending a message does not always pull you to the bottom. Thanks to Xiaohongshu user @不歸.
- Added Left / Right arrow-key message navigation for the lower-right stepper. Both the buttons and keyboard navigation can be turned off in Settings.
- Launched the product website. Sharing, store ratings, and GitHub stars are very welcome.

## Improved

- Save Messages from the toolbar now selects only the current message by default instead of selecting the whole conversation. Thanks to Xiaohongshu user @momo and Email user @Johan Song.
- The lower-right stepper is now horizontal, which better matches the Previous / Next message action.
- During page-width changes, the extension enters temporary resize suspend more quickly to reduce repeated rendering while dragging the window.

## Changed

- Retired DeepSeek, Claude, and Gemini page adaptation. Existing bookmarks from those platforms remain in the bookmarks panel.
- Removed the old AI-MarkDone right-side navigation rail for now, while keeping the lighter lower-right Previous / Next message stepper.

## Fixed

- Improved recovery when a ChatGPT tab has been open for a long time and the extension needs to reconnect.

# 4.4.6
2026-05-28

This update continues the Google Drive Backup rollout and makes the backup lifecycle easier to understand: the feature is marked experimental, restore preview uses the same detailed merge review as local import, Drive backup files can be moved to trash from the settings panel, and the connected Google Drive account is shown without turning the settings panel into a console.

## Fixed
- Fixed stutter in the ChatGPT navigation rail.
- Fixed a split between toolbar Copy and Reader Copy. In the previous release, the toolbar copy button could sometimes fail because it did not follow the same content path as Reader. Thanks to Xiaohongshu user @momo.

# 4.4.5
2026-05-24

This release focuses on formula copy, long-message reading in Reader, toolbar stability, and ChatGPT page performance.

## Added
- Added one-click formula copy as Office-compatible MathML.
- Added support for rendering formulas inside tables. Thanks to Xiaohongshu user @小红薯67542.
- Added a global status toast for short feedback such as "Copied successfully".
- Added Sticky mode in Reader. Select text in the main content and pin it on the left side, so long articles no longer require scrolling back and forth to find the same passage.
- Reader now supports Up and Down arrow key scrolling inside messages. Thanks to Xiaohongshu user @如果你也对吃感兴趣.

## Changed
- Upgraded Reader's new-page refresh logic. When you send a message from Reader, newly added pages can finally appear in Reader.
- Upgraded toolbar insertion logic, so toolbar injection should be more stable now (a little mysterious, but useful).
- Upgraded the directory refresh logic and significantly improved performance.
- Upgraded toolbar and directory rendering behavior when the current page width changes.
- Because some users reported that formula hover buttons could cover the text they were reading, this release turns those hover buttons off by default and simplifies their shape. If you need them, you can turn them on from Settings. Thanks to Xiaohongshu user @如果你也对吃感兴趣.

## Fixed
- Fixed tooltip display issues, such as formula copy feedback being covered.
- Fixed an issue where Copy as Markdown could treat links inside code blocks as noise and remove them. Thanks to Email user @童硕.

## How it works

The main performance improvement in this release is not about refreshing the page faster. It is about refreshing less often when nothing meaningful has changed. ChatGPT continuously loads, replaces, hydrates, and relayouts parts of the page. If the extension treats every DOM change as a reason to analyze the whole conversation again, long conversations can become unnecessarily expensive.

The directory now judges more carefully whether a page change really affects the conversation structure. If only local buttons, toolbar nodes, or unrelated elements change, it avoids a full rebuild. That means when you open a long conversation, wait for a message to continue generating, or let ChatGPT hydrate its own controls, the directory does not keep repeating the same work.

Toolbar and page-width handling follow the same idea. While you drag the browser width, the page can emit many layout updates in a row, and those updates used to compete with toolbar and directory rendering. The new flow waits for width changes to settle before resuming related UI refreshes, which reduces jitter and repeated calculation while resizing.

Reader's new-page refresh path was also upgraded. When you continue sending messages from Reader, new content can enter the Reader pages more reliably without closing and reopening Reader. The overall goal is to behave more calmly on ChatGPT's dynamic page: interrupt less, wait a bit more, and update only when the update is actually useful.

# 4.4.1
2026-05-15

This release focuses on personalization, a cleaner style system, and smoother long-message reading in ChatGPT.

## Added
- Added a global interface font size control in Settings -> Advanced Settings. It stays within 12px-20px, uses stepper buttons instead of free text input, and refreshes extension surfaces live.
- Added theme color swatches in Settings -> Advanced Settings, so the extension can share one accent color across primary actions, links, focus rings, selected states, and the unsupported-page popup.
- Added an internal Reader heading outline for long Markdown responses, making it easier to jump within a single long message. Thanks to Xiaohongshu users @Hiahiaaa and @小红薯67542EF1.
- Added a Reader setting to hide the internal heading outline when you prefer a cleaner reading surface.
- 导航栏中，对已经加入书签的消息，会有不同的颜色以作区分，方便快速定位书签消息。

## Changed
- Streamlined the style system so Reader, settings, bookmarks, toolbar, dialogs, and popovers follow a more unified token-based visual language.

## Fixed
- The latest ChatGPT Reader page now refreshes from the live conversation snapshot when opened or revisited. You can switch away from the final Reader page and come back to keep up with an actively generating response without closing Reader.

# 4.4.0
2026-05-12

Thanks to GitHub user @LTong-g for contributing code. This release significantly improves Export as PNG.

## How it works

Previously, PNG export rendered the content and split the work by height. In practice, a block with many formulas, code blocks, tables, or images can still be expensive even when it is not visually very tall, because the underlying DOM tree is complex. @LTong-g's approach keeps the height-based split and also considers DOM complexity, so complex messages are rendered in smaller work units before the final image is assembled. This reduces long browser stalls during Copy as PNG and batch PNG export.

PNG export also now shows progress feedback. Copy as PNG uses a cancellable progress panel, and Save Messages shows both the current message progress and the total export progress. The goal is simple: when an export takes time, the UI should say what is happening instead of making the button look stuck.

Feedback and code contributions are welcome. I want future updates to keep sharing the reasoning behind changes, both to satisfy curiosity and to make it easier for more people to participate.

## Changed
- Improved PNG export performance and added visible progress feedback. Thanks to GitHub user @LTong-g.
- Updated ChatGPT content discovery so Reader and export can recover more than the last few visible messages again. Thanks to Xiaohongshu users @Jim and @全是恶意.

# 4.3.1
2026-05-07

This patch focuses on Firefox toolbar stability and cleaner Reader output for citation-heavy ChatGPT content.

## Fixed
- Fixed Firefox toolbar insertion failures on ChatGPT. Thanks to Xiaohongshu user @圆桶烤肉拌厚切三文鱼.
- Further reduced hyperlink and file citation noise in Reader copy and export output. Thanks to GitHub user @LTong-g.

# 4.3.0
2026-05-05

This release improves formula image export, Dynamic Annotation copy output, and ChatGPT directory readability, while also addressing user-reported export and toolbar stability issues.

## Added
- Added single-formula image export with PNG and SVG support, making it easier to prepare presentation slides without rebuilding formulas by hand.
- Added settings to choose which formula image copy and save buttons appear on hover under Toolbar & Page Actions.
- Dynamic Annotation can now place the selected user prompt before or after copied annotations. Thanks to Xiaohongshu user @momo.
- Expanded ChatGPT directory mode can now show the first 15 and last 15 prompt characters from Settings, making messages easier to distinguish when many prompts start the same way.
- Grouped toolbar, formula, and export controls together in Settings, and added a v4.5.0 notice that Gemini, Claude, and DeepSeek support will be retired.

## Fixed
- Fixed a case where numbered formulas could overlap text in PDF exports. Thanks to GitHub user @LTong-g.
- Improved message bottom toolbar injection stability. Thanks to Xiaohongshu user @去码头整点橙汁.

# 4.2.3
2026-04-29

This release focuses on small but useful Reader and ChatGPT navigation improvements, plus two polish fixes reported by users.

## Added
- Added a Reader panel width control at the bottom of Advanced Settings for users who want to tune the reading layout. Thanks to Xiaohongshu user @Z..（研一版）.
- Added previous and next message shortcuts in the lower-right page controls for faster ChatGPT conversation navigation. Thanks to Xiaohongshu user @特立独行的猫之工程师.

## Fixed
- Fixed duplicate `Copy annotations` buttons in the Reader header. Thanks to GitHub user @LTong-g.
- Fixed overlapping numbered formulas in PDF exports. Thanks to GitHub user @LTong-g.

# 4.2.2
2026-04-27

This patch continues the ChatGPT content discovery and right-side directory stability work, while also reducing citation noise in Reader copy output.

## Fixed
- Removed link citation references from Reader Markdown copy output so copied content is cleaner. Thanks to GitHub user @LTong-g.
- Further improved right-side directory stability by sharing the same discovered user-round model across previews, jumps, and scroll positioning. Thanks to GitHub user @LTong-g.
- Fixed missing round discovery on Deep Research pages. The right-side directory can now discover Deep Research rounds and jump correctly. Reader content remains empty for Deep Research when ChatGPT only exposes research skeleton nodes, because the official Deep Research reading experience is already strong; feedback is welcome if dedicated Reader support is needed.
- Fixed a v4.2.1 regression where Reader could fail to load ChatGPT content. Thanks to Xiaohongshu user @小红薯67542EF1.

# 4.2.1
2026-04-27

This patch fixes ChatGPT directory positioning after a recent ChatGPT page update.

## Fixed
- Fixed cases where the right-side directory could show the right list but fail to jump or highlight the correct conversation position.

## How it works
- ChatGPT stopped consistently exposing the old turn container we used before.
- The directory could count messages from one source but locate them with another.
- The new flow builds one shared user-round position model from ChatGPT's structured turns.

# 4.2.0
2026-04-26

After reading user feedback, I realized that Gemini, DeepSeek, and Claude have each started to accumulate platform-specific compatibility issues. Given the time and energy I can realistically put into this project, I would rather focus deeply on ChatGPT than try to keep building a large, all-in-one extension. ChatGPT already has enough efficiency problems worth solving, and it is also the platform I use most in daily work, so my own understanding is much deeper there.

Practice is the real test. I believe I can only build truly useful productivity features when I have felt the workflow pain myself. There are also already other projects that cover some of these cross-platform needs. After thinking it through, I have decided to retire Gemini, DeepSeek, and Claude support starting in v4.5.0 and return AI-MarkDone to its original focus: ChatGPT as the only supported platform.

Of course, there are good alternatives for those platforms.

For Gemini, the best extension I know today is [Gemini Voyager](https://github.com/Nagi-ovo/gemini-voyager).

For cross-platform bookmark workflows, one extension I used before and liked a lot is [Timeline](https://github.com/houyanchao/Timeline).

I believe these two projects should cover most needs on the other platforms. On the ChatGPT side, I will keep moving along the original direction: restrained, unobtrusive, and genuinely useful from the perspective of an engineering graduate student who uses ChatGPT heavily. The goal is still to fill in the last mile of the ChatGPT experience and make daily work smoother.

This release also adds two practical features: exporting messages as images and an expanded directory mode. Image export is one of my personal favorites. ChatGPT sharing usually happens through links or screenshots, but longer answers often require long screenshots, which quickly becomes awkward. To better support real sharing scenarios, AI-MarkDone now supports one-click copy as image and batch export as image.

The directory also gets an expanded mode. The previous accordion behavior looked nice, but it was not always practical. When a conversation has dozens of messages, it is hard to find the target message at a glance. Expanded mode makes all message summaries visible at once, so navigation is faster.

## Added
- Added support for Safari and Firefox.
- Added batch message rendering to PNG. Thanks to Xiaohongshu user @小锋iDyll.
- Added direct Copy as PNG for quickly sharing a message with friends. Thanks to Xiaohongshu user @小锋iDyll.
- Added settings for PNG width and image scale, so exported images can better match the visual width of the target sharing platform.
- Added expanded directory mode so all message summaries can be reviewed at once.
- Added a directory toggle so users can hide the right-side directory.

## Fixed
- Fixed layout issues in the Settings panel.
- Improved invalid bookmark filename messages so naming problems are clearer. Thanks to Xiaohongshu user @Colin的AI杠杆.
- Fixed a directory issue where one click could fail to land on the target message. Thanks to Xiaohongshu user @谦卑于世.

## How it works
- Previously, clicking a directory item would jump to the target message position, but that jump could trigger ChatGPT's incremental loading. Once new content loaded, the page layout shifted and the target position drifted. That is why a second click was sometimes needed after the page settled. The new flow first jumps to the target, then watches for coordinate changes caused by incremental loading, and performs a second correction jump. The correction is almost unnoticeable to the user.

# 4.1.2
2026-04-22

In the early hours of April 22, 2026, ChatGPT rolled out a major update that changed page loading from full-thread loading to incremental loading. That broke the original message-discovery algorithm entirely. The impact included, but was not limited to, the fold bar failing outright and Reader only being able to see the final 4 to 5 rendered messages.

The original goal of the fold bar was to improve loading speed and reduce rendering pressure. Now that ChatGPT officially supports incremental loading and automatically unloads inactive nodes, overall performance is already much better. At the same time, ChatGPT's new dynamic loading model makes the fold bar much harder to maintain and significantly less stable. After weighing the trade-offs, I decided to remove the fold bar feature.

As for Reader, the current ChatGPT page now loads only the 4 to 5 messages inside the viewport by default, so the previous approach for collecting stable in-page nodes no longer works. Reader could no longer display the whole conversation at once. To solve that, I redesigned the content discovery engine specifically for ChatGPT. Reader can now discover all messages again after you enter a conversation.

On the official page itself, I also found a few rough edges in the new dynamic loading behavior. For example, when you drag the scrollbar quickly, content can appear with a delay, which makes older messages harder to review. To better support users who prefer staying on the native page, I extracted the new low-level capability into a right-side directory view. After you enter a conversation, the directory appears on the right, supports live message previews, and lets you jump directly to the part you want.

## Added
- Dynamic Annotations in Reader now support deleting annotations. Thanks to Xiaohongshu user @Z.. (研一版).
- Added a right-side ChatGPT directory so you can jump to any conversation segment in one click.

## Changed
- Redesigned the ChatGPT content discovery engine so Reader can recover full-thread visibility under the new incremental-loading page model.
- Adjusted ChatGPT bookmark save, highlight, and jump behavior around the new dynamic loading path so bookmarks use the same stable conversation position model as the right-side directory.

## Fixed
- Fixed bookmark renaming. Thanks to Xiaohongshu user @Z.. (研一版).
- Fixed ChatGPT bookmark save, highlight, and jump positioning under incremental loading.
- Fixed Reader content discovery on ChatGPT so full-thread collection works again. Thanks to Xiaohongshu user @沐霖.
- Fixed the insert-prompt action inside the Reader send box.
- Improved bookmark jump positioning so ChatGPT bookmarks use the same stable anchor path as the right-side directory. Thanks to Xiaohongshu user @Z.. (研一版).

## Removed
- Removed ChatGPT message folding.

# 4.1.1
2026-04-20

This release fixes annotation insertion from the Reader send popover. Choosing a prompt no longer gets treated as an outside click, so the send popover stays open long enough to insert the compiled annotation text.

## Fixed
- Fixed annotation insertion from the Reader send popover so choosing a prompt no longer gets treated as an outside click.

# 4.1.0
2026-04-19

This release is centered around three changes. First, the standalone source panel is gone, and source copying now lives directly inside Reader. Second, Dynamic Annotation is now available, so you can read through a response, mark the exact parts you want to revise, add your own notes, and compile everything into structured input for another model. Third, the bookmarks panel now includes dedicated Changelog, About, and FAQ pages to make version history, project background, and usage guidance easier to find.

The hardest part here was moving source copy into Reader without falling back to the browser's default rendered-text copy. Formulas, code blocks, tables, and images are not ordinary text spans. They behave more like closed units that need to be copied as a whole. If Reader simply copied the visible selection, much of the original Markdown structure would be lost. The new flow first maps those closed units back to their source boundaries, then rebuilds the copied result from the original Markdown fragments in selection order. That is what lets Reader return source-shaped output instead of flattened page text.

## Added
- Source copying is now available directly inside Reader, so you no longer need a separate source panel.
- Reader now supports source-aware selection and copying for formulas, code blocks, tables, images, and other closed Markdown units.
- Reader now lets you add Dynamic Annotations directly to selected content. When you select text, floating copy and annotate actions appear nearby.
- Annotations stay linked to the original selection, remain highlighted inside Reader, and can be reopened and edited later.
- Added an annotation export template that you can configure in `Settings > Reader > Annotations copy template`.
- Added a Prompt Library so you can manage reusable prompts in `Settings > Reader > Prompts`.
- Annotation results can now be copied in one click or inserted directly above the send box in the lower-left Reader input area.
- The bookmarks panel now includes dedicated Changelog, About, and FAQ pages.

## Changed
- Moved source copying into Reader and retired the standalone source panel flow.
- Cleaned up the popup shown on unsupported pages with a clearer layout and less redundant copy.

## Removed
- Removed the standalone source panel as a separate workflow.

# 4.0.0
2026-04-05

## Changed
- Completed a major architecture refactor, making the extension more stable today and easier to extend later.
- Unified the visual language across the main panels, popovers, buttons, and inline hints.
- Header bookmark entry points and toolbar interactions became more consistent across supported platforms.
- Consolidated the Markdown rendering pipeline so code, formulas, and tables behave more consistently across surfaces.

## Fixed
- Fixed a ChatGPT message capture bug that could truncate long responses.
- Fixed unstable toolbar injection on Claude and Gemini.
- Fixed synchronization issues between the send popover and the host input field.
- Fixed a range of Reader, bookmarks, and popover issues to make the overall flow feel smoother.

# 3.0.0
2026-02-19

## Added
- Supports the major AI chat platforms: ChatGPT, Gemini, Claude, and DeepSeek.
- Introduced a dedicated Reader mode for turning long chats into a calmer reading surface.
- Added structured Markdown copying so exported content is easier to reuse and archive.
- Added word count support for quickly judging message length and density.
- Introduced a built-in bookmarks system for saving and organizing important chats.
- Added a settings panel for controlling Reader, bookmarks, and toolbar behavior.
- Added Markdown and PDF export for easier sharing and archiving.
- Added ChatGPT message folding, including older-message collapse and one-click expand or collapse actions.
