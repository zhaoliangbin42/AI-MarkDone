# Release Notes

## v6.5.5 (2026-12-25)

### 中文发布文案

朋友们好！

上次更新后，有朋友告诉我，切换对话时页面总会刷新一下。排查之后发现，确实和上一版新增的自动加载目录有关。这次我把它去掉了，也借这个机会，把大家平时阅读、做注释和整理资料时经常用到的几个地方重新梳理了一遍。

1. **重新整理了插件界面。** 调整了阅读器、资料库和常用小窗口的字号、间距和按钮布局。窗口高度不够时，右侧的目录条和下方按钮也会跟着调整。

2. **左侧回复大纲可以按自己的习惯设置了。** 可以让大纲靠近回复，或放在页面左侧。容易误触的话，可以改成点击展开，平时只留一个图标。遇到标题特别多的回复，还可以只看最高一级或最高两级标题。（感谢小红书用户 @岁月不言 和 @花花有点坏）

3. **重新整理了设置页面。** 右侧消息目录、左侧回复大纲等各自有了独立分组。位置、显示方式等选项并排放在一起，点一下就能切换。

4. **输入框旁的注释窗口支持逐条和批量操作。** 可以单独插入一条注释，也可以搜索后勾选多条，一起插入或删除。点一下垃圾桶，原处会显示「确认删除」，再点一下即可删除，直接双击也可以。

5. **输入公式时，预览更稳定了。** 改善了预览闪动、位置跳动和内容被遮挡的问题。遇到长公式或大矩阵，可以滚动查看，也可以点「完整显示」看全貌。

6. **导出文件名加入消息编号。** 同一个对话分几次保存，也能看出每份文件里有哪些消息。比如先选第 7 条，再选第 2、3、4 条，导出的文件名会是「对话标题_2-4,7.md」。（感谢小红书用户 @Jesse）

7. **改进了长对话的消息加载和排序。** 修复了新回复偶尔跑到目录第一条的问题。向上翻看历史消息时，目录、阅读器和导出内容的顺序也更稳定了。

8. **取消了切换对话时的自动刷新。** 打开或切换对话时，插件不再自动刷新页面。需要加载更多历史消息时，仍然可以手动点击「刷新消息目录」。（感谢小红书用户 @夜间光合作用）

另外，还修复了一些书签管理、资料库备份和快捷键的问题。在阅读器里调整字号或切换全屏时，也能更好地保留原来的阅读位置。

谢谢大家一直以来的支持！有些小细节，我自己每天都在用，反而不容易注意到。谢谢你们愿意花时间告诉我。

### English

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


## v6.5.0 (2026-12-09)

### 中文发布文案

好久不见，朋友们！

最近我又给 AI-MarkDone 做了一轮更新。这次主要重新整理了长对话的目录条，也把目录怎么显示、要不要自动加载历史，交给大家按自己的习惯设置。经常把对话导出成资料的朋友，现在也可以在保存 PDF 前先看看排版，把想留下的内容改好。

1. **目录条新增「聚合」模式。** 最近 20 轮问答直接显示，更早的消息按日期分组。打开分组，就能看到消息时间和两行摘要，还可以预览或跳到原文。习惯逐条浏览的话，可以在「设置 → 阅读与消息 → 目录条显示方式」里选择「展开」，已有的展开设置也会保留。（感谢小红书用户 @花花有点坏）

2. **目录怎么加载，可以自己选。** 「阅读与消息」里新增了「自动触发目录全量加载」开关。开启后，打开对话时会尝试让 ChatGPT 加载更多历史消息，页面可能刷新一次。「刷新消息目录」也有了独立的显示开关，可以在「按钮与快捷键」里找到。

3. **PDF 导出新增「预览与编辑」。** 在「保存消息」中选择 PDF，就可以先修改 Markdown 正文、调整公式或插入图片，一边编辑一边看排版。编辑区和预览区的宽度可以拖动调整，页面也可以选择正式、简洁、讲义三种主题，并设置纸张和页边距。（感谢QQ用户@                      ）

4. **修复 PDF 公式显示成 LaTeX 代码的问题。** 直接导出和编辑后导出都能正确排版矩阵、方框公式，以及正文和表格里的行内公式。代码块里的 LaTeX 示例仍会按原样保留。（感谢 Email用户@Jingrui）

5. **拖选文字更稳定，示意图更清晰。** 跨段落选中文字后，复制和高亮操作更可靠。阅读器刚打开时也会保留正在拖选的选区。（感谢小红书用户 @章鱼哥今天也忙着宠爱自己）两种阅读器都优先显示可安全呈现的 SVG。可捕获的复杂图卡会以静态图片显示，无法捕获时保留说明。（感谢小红书用户@Jesse）

6. **长对话跳转和资料库操作更顺手。** 修复了点击目录后偶尔提示找不到消息的问题，改善回复连续生成时的卡顿。资料库的排序和搜索更快，保存书签时选择文件夹也更方便。

谢谢大家一直在用 AI-MarkDone，也谢谢愿意发截图、说明复现步骤的朋友。欢迎更新试试，遇到问题也欢迎继续告诉我。

### English

Long time no see, friends!

I've been working on the directory for long ChatGPT conversations. You can now choose how it displays messages and whether to try loading older ones automatically. If you save conversations as PDFs, you can preview the layout and edit the content before printing.

1. **A new Grouped directory view.** The latest 20 turns stay within reach, and older turns are grouped by date. Open a group to see timestamps and two-line summaries, preview a turn, or jump to the original. Choose Expanded in Settings → Reading & messages to browse one turn at a time. Existing Expanded preferences are kept. Thanks to Xiaohongshu user @花花有点坏.
2. **Choose how the directory loads.** Turn on automatic history loading under Reading & messages to ask ChatGPT to load more history when you open a conversation. The page may reload once. You can also show or hide the manual Refresh message directory button under Buttons & shortcuts.
3. **Preview and edit PDFs.** In Save Messages, choose PDF and then Preview & edit. Edit the Markdown, adjust formulas, or insert images while you preview the layout. Resize the two panes, choose Formal, Clean, or Notes, and adjust the paper size and margins. Thanks to QQ user @                      .
4. **Fix formulas showing up as LaTeX code in PDFs.** Matrices, boxed formulas, and inline math in paragraphs and tables render in both direct export and the PDF editor. LaTeX examples inside code blocks stay literal. Thanks to email user @Jingrui.
5. **Select text more reliably and see sharper diagrams.** Copy and highlight across paragraphs more reliably in ChatGPT. Reader also keeps a text selection that begins while it is opening. Thanks to Xiaohongshu user @章鱼哥今天也忙着宠爱自己. Both Reader views prefer safe SVG diagrams. Complex cards appear as static images when capture succeeds and retain a description when it fails. Thanks to Xiaohongshu user @Jesse.
6. **Long conversations and large Libraries feel smoother.** Directory jumps are more reliable, continuous generation causes fewer stalls, and Library sorting, search, and choosing a bookmark folder work more smoothly.

Thanks for using AI-MarkDone and for sending screenshots and steps to reproduce issues. I hope the update makes your everyday work a little easier.


## v6.4.0 (2026-11-10)

### 中文发布文案

朋友们好，谢谢大家一直以来的支持！

最近忙着写论文，更新少了一些。没想到这段时间还有新朋友在使用 AI-MarkDone，这让我很受鼓舞。大家的反馈我都有认真看，也会尽量在后续更新中逐步完善。

做这个插件的想法其实很简单：从自己作为研究生的学习和研究需求出发，做一个每天用起来都顺手的 ChatGPT 插件。我希望它足够简洁、高效，需要的时候好用，平时也不要打扰大家。

如果你觉得 AI-MarkDone 还不错，也欢迎分享给身边需要的朋友，希望它能帮更多人节省时间、提高效率。

这次 6.4.0 的主要更新如下：

1. 新增 Sticky 高亮栏。对话中标记过的高亮可以集中放在旁边查看，保留下来的 Markdown 内容会按格式展示；支持按颜色筛选、定位原文、修改颜色和删除。高亮栏可以悬浮，也可以停靠在页面右侧，并支持调整大小；窄屏时会自动切回悬浮模式。
2. 新增页面内的回复大纲。阅读较长回复时，可以从左侧快速查看标题并跳转；阅读器右侧的大纲也统一了样式，加入层级线，方便区分内容结构。
3. 新增对话内搜索。可以搜索当前已经获取的提问和回复，逐处查看匹配内容；能够确认原文位置时，点击结果会定位到对应位置。搜索快捷键可在设置中自定义。
4. 目录条预览支持单独调整字体大小，阅读长预览时可以根据自己的习惯设置（感谢 Chrome 用户 @Alex Wang）。
5. 目录预览中加入完整的消息工具栏，可以直接复制、打开阅读器、收藏或导出，也能查看字数和可取得的消息时间。
6. 进一步缩小选中文字后出现的工具条，调整了 Sticky 入口图标，并统一大纲、目录和常用按钮的视觉样式。
7. 改进阅读器底部工具条的稳定性，并修复部分情况下插件更新后旧页面打开阅读器的提示和恢复问题。

### English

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


## v6.3.0 (2026-10-30)

### 中文发布文案

朋友们好！这次更新了不少地方，重新整理了阅读器界面，增加了更多阅读主题，也改进了翻页、目录预览和导出等功能。

最近收到一位朋友的邮件，说 AI-MarkDone 很好用，让我特别开心。做这个插件的初衷，就是希望它能在大家的日常使用中带来一些便利。大家的反馈和鼓励，也一直是我继续更新的动力。谢谢大家！

1. 重新整理阅读器界面，提供六款阅读主题，可以根据自己的习惯切换。
2. 阅读器可以输入数字直接跳转到指定消息；分页器折叠时，将鼠标移上去可以展开全部页码，查看预览并跳转（感谢 QQ 用户 @成长！）。
3. 阅读器可以选择显示 AI 回复中已获取的图片和图表。
4. 页面目录条的悬停预览支持同时显示提问和 AI 回复，并可调整预览长度；窄页面下也会限制预览宽度，减少对目录条的遮挡（感谢小红书用户 @舟遥遥以轻飏）。
5. 输入框旁的注释窗口增加“插入并删除”：成功插入输入框后，才删除本次插入的注释。窗口还支持拖动、调整大小，并在当前页面内记住上次的位置和尺寸（感谢小红书用户 @章鱼哥今天也忙着宠爱自己）。
6. 提示词管理器增加“插入”操作，可以直接将保存的提示词插入输入框。
7. 消息导出增加更多选项：Markdown 可选择链接、代码块、公式格式和图片链接；PDF、PNG 和离线 Markdown ZIP 可选择图片或文字占位。PDF 排版也做了改进。
8. 在能够确认会话身份的 ChatGPT 对话中，新建注释点击“保存”后会保存到本地资料库，不再需要单独开启保存开关。
9. 调整部分默认设置：页面目录条和 AI 回复预览默认开启，Enter 换行默认关闭，公式 PNG 复制和保存默认开启。已有的相关设置会保留。
10. 改进消息时间显示：无法取得回复时间时，如能确定同一轮提问的时间，会标注“提问”后显示。
11. 缩小选中文字后的高亮色块，并调整目录预览设置的分类。

### English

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


## v6.2.5 (2026-10-21)

### 中文发布文案

朋友们好！这次带来 6.2.5，主要改进页面宽度、高亮、书签跳转和快捷键，也继续整理常用小窗口，让日常操作更直接。感谢大家反馈具体的使用问题，帮助我找到并修复这些细节。

1. 进一步优化注释框的使用体验，简化编辑界面，将完整原文、窗口工具和删除等操作收进按需展开的区域。注释仍需点击“保存”才会提交（感谢邮箱@qds19100）。
2. 修复修改页面宽度失效的问题，让对话正文和输入框的宽度能够同步调整（感谢小红书用户@Serein）。
3. 修复已有高亮无法直接换色的问题，并增强表格、多段文字和完整公式等混合内容的跨块高亮能力（感谢邮箱@qds19100）。
4. 升级了书签的跳转能力，跨对话打开书签时会优先定位到对应消息，改善跳转的稳定性。
5. 增加按键自定义能力，可以修改常用快捷键，并提供冲突提示、停用和恢复默认等操作（感谢小红书用户@短片）
6. 将页面宽度的调节范围扩展为50%～500%，改用输入框和加减按钮，以25%为步进调整，100%恢复官方宽度（感谢GitHub用户@neuromaancer）。
7. 缩小了右下角图标的大小，减少对输入框的遮挡（感谢小红书用户@Jar Sin）。
8. 进一步简化提示词、保存书签、发送和阅读器设置等小窗口，让常用操作更直接，较少使用的选项按需展开。
9. 优化消息导出窗口，将消息选择与导出选项分组显示，让操作更清晰。
10. 修复新回复已出现但目录没有收录、书签仍不可用的问题，让阅读器和当前消息导出跟随同一份最新内容更新。
11. 重新整理注释复制流程，默认不再全选，可以勾选注释并按需搭配提示词；复制后保留勾选，支持在同一窗口确认批量删除，插入注释后不再自动删除。

### English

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


## v6.2.0 (2026-10-13)

### 中文发布文案

朋友们好！这次带来 6.2.0，主要想把写注释、复制内容和导出这些常用操作做得更顺手。最近 ChatGPT 网页改动比较多，切换对话后目录和工具栏不出现、保存书签失败，以及注释定位和 PDF 空白的问题，这次都针对已经复现的原因做了修复。

另外，之前还有一些小窗口的样式没有跟上管理面板，我也一起整理了一遍。功能越来越多，希望它们看起来更统一，用起来也少一点折腾。

1. 注释框现在是页面内可拖动的小窗口，支持最小化、展开和主动关闭。点击框外不会关掉，输入时不会自动保存，点击“保存”才会提交注释（感谢邮箱用户 @qds19100）。
2. 支持的图表和卡片，可以随 Markdown 一起保存成带图片附件的离线 ZIP。PDF 和 PNG 可以选择保留静态图片，或改用文字占位；无法保存的部分会留下说明。
3. 修复复制 Markdown 时代码围栏、语言标记、缩进、空行和行内代码丢失，以及代码和后面的段落粘在一起的问题（感谢邮箱用户 @oxwo277）。
4. 修复保存书签期间加载旧消息、回复序号变化后，误报找不到内容的问题。
5. 修复注释和高亮跳到错误段落的问题。从资料库打开原页时，也会先找到对应回复，再定位标记的原文（感谢小红书用户 @三分钟热度）。
6. 修复了一个会导致消息 PDF 空白的打印冲突，并改善宽表格、长代码和公式的排版（感谢 QQ 用户 @成长！）。
7. 修复切换会话后目录和回复工具栏不出现的问题，补上正文、按钮延迟加载和重新生成回复时的处理。新安装默认显示目录，已有用户的设置继续保留。
8. 统一提示词、导出、发送、阅读器设置、注释、备份和插件弹出页等窗口的样式，改善窄窗口中的换行和按钮显示，也整理了中英文提示。

### English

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

## v6.1.0 (2026-10-02)

### 中文发布文案

朋友们好！啪的一下，很快啊，6.1.0 版本就要跟大家见面了。之前修复了目录条功能之后，很多朋友的反馈都非常正面，因为这是一个高频需求。这次我又加固了一下目录条，希望之前遇到目录条 bug 的朋友再反馈一下，看看问题有没有解决。另外，这次也做了很多大的更新。首先是工具条和右下角的那一排按钮，之前是全展开的，现在把它们收进去了。不过，在使用过程中发现，一些高频按钮可能多了一层入口，会导致效率降低。所以，这次将这些按钮全部改成了可以自定义常驻状态，顺便对设置页也做了一次大幅升级。

另外，目前插件已经有大量功能了。不过，这些功能我都希望以最简洁、最符合使用直觉的方式呈现，但有一些可能确实不太容易被发现，所以这次还增加了一个功能全览页面。举个例子，比如说理工科学生可能经常需要写公式。那么，目前已经支持在输入框中输入公式时直接预览，并且在预览框里直接导出为 PNG 或 SVG 等格式，这样就能省去使用外部渲染工具的步骤。这种功能其实藏得挺深的，而且用户也不太容易发现，所以我希望这个功能全览页面能够帮到你，让你更全面地了解这个插件所支持的能力。

这次的具体升级如下：

1. 进一步大幅升级了设置页面，将所有可感知的按钮放在一个统一模块中管理，并增加了预览窗，可以直观地看到按钮开启／关闭、Pin／Unpin 状态对最终呈现效果的影响。
2. 增加了更多的颜色主题，并且可以自定义颜色（感谢小红书用户 @Cindy）。
3. 升级了输入框中的输入体验。之前是鼠标放在公式块里就会出现预览，现在改成只有光标进入公式块时才会出现预览，避免影响阅读。
4. 在输入框输入公式时，公式预览支持直接导出为图片，并升级了公式预览的体验。
5. 阅读器增加了 Markdown 清洗相关选项，用户可以很方便地选择不同的呈现效果（感谢 QQ 用户 @重量级知识分子）。
6. 增加了开关，用于控制注释、高亮等悬浮按钮的启用与关闭（感谢 QQ 用户 @1）。
7. 修复了发送消息后页面没有正确停留在当前位置的问题（感谢小红书用户 @123321）。
8. 调整了一下上一条／下一条消息切换按钮的位置，现在在右下角纵向放置。

### English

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

## v6.0.0 (2026-09-25)

AI-MarkDone 6.0.0 refreshes most of the extension interface and adapts to ChatGPT’s September 24 website update. It adds persistent color highlights, shared page/Reader annotations, searchable Settings, and a redesigned Library. Local Library files and Google Drive backups now include saved bookmarks, highlights, annotations, and folders, while older bookmark-only files remain readable.

**This is a broad update, so some details will continue to improve. Feedback on Settings categories and everyday use is welcome.**

**If AI-MarkDone has been useful to you, you are welcome to support the project through the Support tab and encourage me to keep improving it. Feedback and sharing are also greatly appreciated.**

### Highlights
- Reworked the Library, Settings, message toolbar, and lower-right page controls; moved Input Enhancement options into searchable Settings categories.
- Added blue, yellow, and coral highlights for selected ChatGPT and Reader text, plus an annotation “Insert and delete” action.
- Improved long-conversation Directory navigation and expanded previews; added message timestamps beside character counts.
- Kept the Directory preview available while moving the pointer to its actions.
- Updated the AI-MarkDone logo across the extension.

## v5.4.1 (2026-08-26)

This release adds an on-demand way to load all messages in a ChatGPT conversation. Click the action in the lower-right corner of the page after entering a conversation; the resulting message pool is shared by the directory, Reader, and export flows.

### Added
- Added a lower-right full-message loading action for ChatGPT conversations.

### Fixed
- Fixed incomplete message lists and exports by keeping the directory, Reader, and export flows on the same loaded conversation content.
- Fixed incomplete exports. Thanks to Xiaohongshu users @Elina and @忧郁的鳖老仔.

## v5.4.0 (2026-08-22)

ChatGPT has substantially changed how it loads long conversations. This release adapts AI-MarkDone to the new DOM-driven, incremental loading model while keeping message actions independent from the conversation directory.

### Changed
- ChatGPT message actions such as word count, formula copy, partial selection copy, and annotations now work directly from rendered message DOM instead of depending on the conversation discovery path.
- The directory, Reader, and export now reflect messages loaded during the current page lifecycle. As you browse, newly loaded messages are added in order.
- Long-distance directory navigation uses bounded simulated scrolling and adaptive correction rather than assuming that the entire conversation has a fixed page height.

### Added
- Added a lower-right Go to top control that repeatedly triggers ChatGPT's history loading until the top is reached or the configured timeout expires.
- Added a configurable timeout for Go to top and a configurable step size for long-distance navigation.

### Known limitation
- Because ChatGPT now loads older messages from the network only when the page reaches the relevant region, a fast Go to top run may not mount every intermediate message. The directory, Reader, and export can therefore remain partial until those messages are browsed into view.

## v5.3.0 (2026-08-20)

ChatGPT's recent website updates made the page more incremental in some
conditions, especially on slower connections. This release strengthens the
content-discovery path so the directory can recover more of the conversation
instead of relying only on content already mounted on the page.

### Added
- Added Reader reading-position memory for the current page lifecycle; refreshing the page resets it.
- Added persistent annotations directly on ChatGPT pages.

### Fixed
- Fixed incomplete directory entries.
- Fixed several known issues across the updated ChatGPT page flows.

## v5.2.1 (2026-08-11)

This patch continues the ChatGPT content-discovery improvements from 5.2.0 and focuses on the remaining directory and settings reliability issues.

### Fixed
- Restored the directory rail when it failed to appear under some website hydration conditions. Thanks to Xiaohongshu user @影 and everyone who helped test and report the issue in Xiaohongshu and the QQ group.
- Restored the saved ChatGPT page width after a page reload. Thanks to Xiaohongshu user @秒睡大王.
- Kept the directory highlight aligned with the message currently being viewed.
- Kept first and subsequent replies synchronized across the directory, toolbars, word count, Reader, copy, formulas, export, navigation, and bookmarks.
- Aligned official-page atomic selection highlighting with Reader for code, formulas, tables, images, and structural Markdown units.

## v5.2.0 (2026-08-07)

This release restores ChatGPT content discovery after a website update changed formula presentation and on-demand message loading. The directory, Reader, word count, export, copy, bookmarks, and formula actions now consume the same stable content path.

### Changed
- Re-adapted formula recognition and copying so formulas no longer degrade into plain text.
- Reorganized ChatGPT content discovery and adaptation so messages can be recognized incrementally while existing content remains available across the directory, Reader, export, copy, bookmarks, and word count.
- Added an in-panel architecture diagram and local image enlargement for release-facing content.

### Fixed
- Restored the in-panel 5.2.0 changelog notice and synchronized English and Chinese release content.
- Removed an obsolete Mappamory changelog image that was no longer referenced by release content.

## v5.1.1 (2026-08-05)

Thank you for all your support—AI-MarkDone has earned the Chrome Web Store's Featured badge! I’ll continue holding every release to a high standard, with the goal of giving everyone who uses ChatGPT a better experience on the web.

This release restores stability after recent ChatGPT website changes and adds local Reader annotation workflows.

### Added
- Added local persistence for Reader annotations per ChatGPT conversation, shared by the in-page and detached Reader. Thanks to GitHub user @KryogenBlue.
- Added an annotation manager with current/all views, search, conversation and timeline grouping, exact navigation, and bulk deletion. Thanks to Xiaohongshu user @小红薯67542EF1.
- Added `Ctrl/Cmd+Enter` annotation saving while keeping Enter as a newline. Thanks to Xiaohongshu user @小红薯Jesse.
- Added configurable `Ctrl/Cmd+C` and `Ctrl/Cmd+Shift+C` shortcuts for copying complete ChatGPT units as canonical Markdown.

### Fixed
- Upgraded ChatGPT content discovery to stabilize the Reader directory rail, message word counts, Reader content, copy, export, and bookmark flows after new replies, refreshes, and page virtualization. Thanks to the Xiaohongshu community.

## v5.1.0 (2026-08-04)

This release began the Reader annotation and ChatGPT content-discovery work that was expanded and stabilized in 5.1.1.

## v5.0.2 (2026-07-26)

### Fixed
- Fixed inaccurate directory navigation in long ChatGPT conversations. Thanks to @念即观 | Mind is Vision and the many users who shared feedback.
- Atomic selection copy now uses plain Markdown text, preventing formulas from becoming incorrect when formatted Markdown is pasted into Markdown editors. Thanks to QQ user @盐焗小星球.
- Improved the stability of ChatGPT message statistics. Thanks to Xiaohongshu user @伊拉克大灭霸.

## v5.0.1 (2026-07-20)

This maintenance release keeps AI-MarkDone's shared ChatGPT content discovery synchronized after new replies and across long-conversation virtualization.

### Fixed
- Kept the directory, Reader, export source, and message-toolbar word count synchronized when completed new replies appear, without requiring a page refresh.
- Restored Reader content and message-toolbar word counts when ChatGPT remounts visible replies in long virtualized conversations.

Both fixes preserve the passive content-discovery boundary: AI-MarkDone does not request ChatGPT conversations or read authentication information.

## v5.0.0 (2026-07-19)

This release brings lightweight Markdown authoring and live formula assistance to the ChatGPT composer, adds atomic Markdown copy on the official page, rebuilds long-conversation discovery, and reduces extension overhead.

### Added
- Added optional Markdown authoring, ordered and unordered list editing, visible bold markers, formula suggestions, and live formula previews to the ChatGPT composer.
- Added atomic Markdown copy for complete formulas, code blocks, tables, images, headings, list items, quotes, and dividers.
- Added standard toolbar actions for Deep Research reports, including Reader, copy, export, Save Messages, and bookmarks.
- Added QQ and Xiaohongshu community invitations plus a dedicated Mappamory introduction in Bookmarks.

### Changed
- Chrome and Firefox are now the supported browser targets. Safari is no longer included in release validation or distribution.
- Rebuilt long-conversation discovery around verified conversation order and stable message identities, keeping Reader, copy, export, bookmarks, the directory, and message navigation aligned.
- Reduced repeated page scans, deferred heavy features until first use, and made toolbar recovery respond to targeted page changes.
- Reworked long-message PNG export to prefer one complete image and split only when browser limits require it.
- Refined Reader, Bookmarks, Settings, Input Enhancement, toolbar, dialog, and feedback presentation.

### Fixed
- Fixed the directory losing historical messages when ChatGPT unloads off-screen content or a history-cleanup extension changes page nodes.
- Fixed language selection failing to persist across cold startup, rapid switching, and lazily loaded extension surfaces.
- Fixed dialogs and panels occasionally leaving an invisible overlay that blocked ChatGPT page interaction.

## v4.8.0 (2026-07-11)

This release improves Reader annotation management, reduces conflicts with selection-translation extensions, and fixes several Reader, Prompt, navigation, and formula-export issues reported by users.

### Improved
- Added one Reader annotations list with creation-time and text-position ordering, direct navigation, editing, and deletion.
- Kept annotation ordering consistent across Reader copy, export, and Send insertion.
- Added optional wrapping for Reader code blocks, with LaTeX and TeX source wrapped by default.

### Fixed
- Moved the bookmarks-panel entry out of ChatGPT's header to avoid interfering with third-party selection-translation popups.
- Hid the right-side directory rail's internal scrollbar while preserving scrolling.
- Fixed compressed Reader settings rows on short screens.
- Fixed mouse-click insertion for custom Prompt autocomplete suggestions.
- Reworked formula SVG output into compact standalone vector files that are more compatible with PowerPoint and similar applications.

## v4.7.0 (2026-06-28)

This release adds a local Prompt Library, several ChatGPT page controls requested by users, more flexible formula source output, and a cleaner PDF export path.

### Added
- Added a local Prompts panel with shared `\` autocomplete in the official ChatGPT composer and the Reader send box.
- Added a setting to turn off `\` Prompt autocomplete while keeping the Prompts panel available manually.
- Added ChatGPT page-level bookmarks from the lower-right controls.
- Added settings for Enter-newline behavior, ChatGPT content width, and right-side directory spacing.
- Added separate formula source-format settings for single-formula copy and Markdown source copy/export.

### Changed
- Markdown copy and Markdown export now apply the selected formula source format only at the output boundary, without changing Reader display or PDF/PNG rendering.
- Reader selection copy is more precise inside tables, code blocks, inline code, and other closed Markdown blocks.

### Fixed
- Fixed PDF export inheriting the current theme background; exported PDFs now keep a white background with dark text.
- Improved Prompt manager placement, sizing, and shared behavior across Settings, Reader, Detached Reader, and ChatGPT page entries.

## v4.6.0 (2026-06-18)

This release adds a detached Reader for long ChatGPT conversations, aligns Reader actions across in-page and detached modes, and improves formula export reliability for Markdown-heavy and math-heavy work.

### Added
- Added a detached Reader view that opens from the lower-right ChatGPT page controls, giving long conversations a separate extension page that avoids ChatGPT page rendering lag.
- Added Reader defaults and controls for fullscreen, font size, and content width.
- Added a formula copy setting to include `$...$` or `$$...$$` math delimiters automatically when copying formulas.

### Changed
- Aligned send, refresh, locate, and bookmark actions between the in-page Reader and detached Reader.
- Reworked single-formula SVG/PNG export to prefer the already-rendered page formula, with MathJax kept as a fallback path.
- Formula PNG export now keeps a stable default formula size while safely scaling very large formulas into one complete image.

### Fixed
- Fixed inline `$$...$$` parsing so it no longer turns inline math into display math.
- Fixed ChatGPT component wrapper cleanup so generated component shells are removed before Reader, Copy, Export, and Bookmark flows consume the content.
- Improved formula image export for Chinese text, underbrace layouts, matrices, and other complex formulas.

## v4.5.1 (2026-06-07)

This patch restores the optional AI-MarkDone navigation rail for ChatGPT users who do not have ChatGPT's official rail, brings back formula recognition on DeepSeek, Claude, and Gemini, and fixes several Reader and browser-compatibility issues.

### Added
- Added a bottom Feedback tab in the bookmarks panel with support contact actions and the AI-MarkDone website link.

### Changed
- Restored the optional ChatGPT right-side directory rail. It remains off by default, and when enabled it hides ChatGPT's official conversation rail by default.
- Restored formula recognition support for DeepSeek, Claude, and Gemini. These platforms support formula-level interactions only; the full runtime remains focused on ChatGPT.

### Fixed
- Fixed ChatGPT generative UI and internal annotation noise so Reader, Copy Markdown, export, and bookmark save no longer include strange marker text.
- Fixed Firefox ChatGPT content discovery failures that could break bookmark saving, Copy Markdown, Reader, and related flows.

### How it works
- ChatGPT Reader, bookmarks, export, copy, and navigation continue to share the same snapshot-based content discovery path.
- DeepSeek, Claude, and Gemini use a formula-only runtime that reuses the existing formula extraction and asset actions without restoring the old full adapters.
- Firefox now uses a JSON-string bridge transport for ChatGPT page snapshots while Chrome keeps the existing object-detail path.

## v4.5.0 (2026-06-05)

This release narrows AI-MarkDone to ChatGPT as the only active AI page runtime, adds Google Drive Backup, and smooths the long-conversation reading flow while keeping existing user bookmark data intact.

### Added
- Added optional Google Drive bookmark backup and safe-merge restore under Settings -> Data Management. The feature is experimental and recommends exporting a local backup before first use.
- Added a connect-before-OAuth confirmation for Google Drive backup.
- Added a lightweight lower-right ChatGPT message stepper, with a Settings toggle to hide the buttons.
- Added optional Left/Right arrow-key message navigation that stays out of text inputs.
- Added an optional ChatGPT setting to restore your reading position after sending from older conversation history.
- Added the AI-MarkDone website link to manifests, README files, and the About page.

### Changed
- Retired Gemini, Claude, and DeepSeek page injection, host permissions, adapters, settings toggles, popup links, and copy parity fixtures.
- Existing saved bookmarks and backups from retired platforms remain available for viewing, search, page/message filtering, export, local import, and Google Drive backup/restore.
- Save Messages now opens with only the current message selected by default.
- Temporarily retired the AI-MarkDone right-side navigation rail now that ChatGPT provides native conversation navigation.
- Expanded the sponsor thank-you list and switched it to a two-column layout on wider panels.

### Fixed
- Improved recovery after Chrome suspends the extension background or restores long-idle ChatGPT tabs.

### How it works
- The browser builds still target Chrome, Firefox, and Safari, but content scripts now run only on ChatGPT hosts.
- The bookmark schema still keeps platform as a string, so old platform labels remain part of the user's saved data instead of being rewritten or deleted.
- Google Drive backup stores verified bookmark snapshots in the user's own Drive and does not store refresh tokens, client secrets, passwords, or bookmarks on an AI-MarkDone server.
- Google Chrome uses browser-managed identity for Google Drive authorization. WebAuth-compatible browsers use the WebExtension identity flow where available. Safari does not expose Google Drive Backup in this release.

## v4.4.6 (2026-05-28)

This patch focuses on the ChatGPT navigation rail and toolbar copy reliability.

### Fixed
- Fixed stutter in the ChatGPT navigation rail when moving through long conversations.
- Fixed a split between toolbar Copy and Reader Copy, so toolbar Copy now follows the same content path as Reader. This fixes cases where toolbar Copy could fail in the previous release. Thanks to Xiaohongshu user @momo.

## v4.4.5 (2026-05-24)

This release focuses on formula copy, long-message reading in Reader, toolbar stability, and ChatGPT page performance.

### Added
- Added one-click formula copy as Office-compatible MathML.
- Added support for rendering formulas inside tables. Thanks to Xiaohongshu user @小红薯67542.
- Added a global status toast for short feedback such as "Copied successfully".
- Added Sticky mode in Reader for pinning selected passages while reading long answers.
- Reader now supports Up and Down arrow key scrolling inside messages. Thanks to Xiaohongshu user @如果你也对吃感兴趣.

### Changed
- Reader can refresh newly added pages more reliably after sending a message from Reader.
- Improved toolbar insertion stability and reduced unnecessary directory refresh work.
- Formula hover actions now default to off and can be enabled from Settings, reducing reading obstruction.
- Reduced toolbar and directory churn while the browser width is changing.

### Fixed
- Fixed tooltip layering issues around formula copy feedback.
- Fixed an issue where Copy as Markdown could treat links inside code blocks as noise and remove them. Thanks to Email user @童硕.
- Improved ChatGPT directory and toolbar stability during hydration, resize, and virtualized middle-round loading.

### How it works
- The directory now avoids full rebuilds when page mutations do not change the conversation structure.
- Width changes are allowed to settle before toolbar and directory refreshes resume, reducing repeated layout work.
- Reader new-page refreshes rely on fresher conversation snapshots so newly sent responses can appear without closing and reopening Reader.

## v4.4.1 (2026-05-15)

This release focuses on personalization, a cleaner style system, and smoother long-message reading in ChatGPT.

### Added
- Added a global interface font size control in Settings -> Advanced Settings, limited to 12px-20px with stepper buttons and live preview.
- Added theme color swatches in Settings -> Advanced Settings, so primary actions, links, focus rings, selected states, and the unsupported-page popup can share the chosen accent color.
- Added an internal Reader heading outline for long Markdown responses, making it easier to jump within a single long message. Thanks to Xiaohongshu users @Hiahiaaa and @小红薯67542EF1.
- Added a Reader setting to hide the internal heading outline when a cleaner reading surface is preferred.
- 导航栏中，对已经加入书签的消息，会有不同的颜色以作区分，方便快速定位书签消息。

### Changed
- Streamlined the style system so extension surfaces now follow a more unified token-based visual language.

### Fixed
- The latest ChatGPT Reader page now refreshes from the live conversation snapshot when opened or revisited, so switching away and back can keep up with an actively generating final response without closing Reader.

## v4.4.0 (2026-05-12)

This release significantly improves PNG export reliability and restores full ChatGPT content discovery after recent page changes.

### Added
- Copy as PNG now shows a cancellable progress panel while rendering.
- Save Messages PNG export now shows both current-message progress and total export progress.

### Changed
- Improved PNG export rendering performance for formula-heavy, code-heavy, table-heavy, and image-heavy messages. Thanks to GitHub user @LTong-g.

### Fixed
- Fixed ChatGPT content discovery so Reader and export are no longer limited to only the last few visible messages after recent ChatGPT page changes. Thanks to Xiaohongshu users @Jim and @全是恶意.
- Closing the Save Messages dialog during PNG export now cancels the active export instead of only hiding the dialog.

### How it works
- Earlier PNG export already split tall content by height, but a single visually short block can still contain a very complex DOM tree when it includes many formulas, code tokens, tables, or images.
- This version also considers DOM complexity when deciding where to split rendering work. Smaller render chunks give the browser more chances to breathe and reduce long stalls during PNG generation.
- Progress is now surfaced in the UI so long PNG exports no longer feel like a frozen button.

## v4.3.1 (2026-05-07)

### Fixed
- Fixed Firefox toolbar insertion failures on ChatGPT. Thanks to Xiaohongshu user @圆桶烤肉拌厚切三文鱼.
- Further reduced hyperlink and file citation noise in Reader copy and export output. Thanks to GitHub user @LTong-g.

## v4.3.0 (2026-05-05)

### Added
- Added single-formula image export with PNG and SVG support for presentation-ready formula assets.
- Added settings to customize which formula image copy and save actions appear on hover under Toolbar & Page Actions.
- Dynamic Annotation can now place the selected user prompt before or after copied annotations. Thanks to Xiaohongshu user @momo.
- Expanded ChatGPT directory mode can now show the first 15 and last 15 prompt characters from Settings.
- Grouped toolbar, formula, and export controls together in Settings and added a v4.5.0 platform support notice for Gemini, Claude, and DeepSeek.

### Fixed
- Fixed a case where numbered formulas could overlap text in PDF exports. Thanks to GitHub user @LTong-g.
- Improved message bottom toolbar injection stability. Thanks to Xiaohongshu user @去码头整点橙汁.

## v4.2.3 (2026-04-29)

### Added
- Added a Reader panel width control at the bottom of Advanced Settings for users who want to tune the reading layout. Thanks to Xiaohongshu user @Z..（研一版）.
- Added previous and next message shortcuts in the lower-right page controls for faster ChatGPT conversation navigation. Thanks to Xiaohongshu user @特立独行的猫之工程师.

### Fixed
- Fixed duplicate `Copy annotations` buttons in the Reader header. Thanks to GitHub user @LTong-g.
- Fixed overlapping numbered formulas in PDF exports. Thanks to GitHub user @LTong-g.

## v4.2.2 (2026-04-27)

### Fixed
- Removed ChatGPT link citation references from Reader Markdown copy output. Thanks to GitHub user @LTong-g.
- Further improved right-side directory stability. Thanks to GitHub user @LTong-g.
- Fixed Deep Research round discovery so the right-side directory can jump correctly. Reader content remains empty for Deep Research skeleton-only rounds unless users ask for dedicated support.
- Fixed a v4.2.1 Reader content loading regression. Thanks to Xiaohongshu user @小红薯67542EF1.

### How it works
- ChatGPT DOM turn discovery is now the source of truth for directory rounds, prompts, anchors, and real assistant content nodes.
- Backend, snapshot, and React payload data can enhance content, but they no longer override real DOM prompts or create directory rounds.
- Deep Research skeleton nodes can support directory positioning without being exposed as Reader Markdown content.

## v4.2.1 (2026-04-27)

### Fixed
- Fixed ChatGPT directory positioning after recent ChatGPT page structure changes.

### How it works
- ChatGPT no longer consistently exposes the old turn container we used before.
- The directory could count messages from one source but locate them with another.
- The new flow builds one shared user-round position model from ChatGPT's structured turns.
- Clicks use that round's jump anchor; scrolling uses that round's visible user/assistant range.
- The directory keeps the active item nearby without taking over while you are using the rail.

## v4.1.2 (2026-04-22)

### Added
- Added a right-side ChatGPT conversation directory with live previews and direct jump actions.
- Reader Dynamic Annotations now support deleting existing annotations.

### Changed
- Reworked ChatGPT conversation discovery for the new incremental-loading page model so Reader and export can recover full-thread content again.
- Removed the old ChatGPT message folding feature because the current ChatGPT page dynamically loads and unloads message nodes.

### Fixed
- Fixed bookmark renaming from the bookmarks panel.
- Fixed ChatGPT bookmark save, highlight, and jump positioning under incremental loading.
- Fixed Reader prompt insertion from the send box.

## v4.1.1 (2026-04-20)

### Fixed
- Fixed Reader annotation insertion from the send popover so choosing an annotation prompt no longer closes the popover before the compiled text is inserted.

## v4.1.0 (2026-04-19)

### Added
- Added Dynamic Annotation in Reader so you can mark exact passages, attach revision notes, and export them as structured follow-up input.
- Added dedicated Changelog, FAQ, and About pages inside the bookmarks panel.

### Changed
- Removed the standalone source panel and moved source copying directly into Reader.
- Reader copy now preserves formulas, code blocks, tables, images, and other closed Markdown units as source instead of flattening them into rendered text.

### Improved
- Expanded the Reader-centered workflow so source copy, annotation export, and prompt reuse now stay in one place.

## v2.0.0 (2025-12-20)

### 改进
- 统一注入 UI 的样式 tokens，减少内联样式覆盖
- 书签面板相关弹窗样式与按钮状态一致化

### 修复
- 深色模式下重复书签对话框与导出确认按钮显示问题

## v1.0.0 (2025-12-09)

### 改进
- 列表缩进改为2空格,兼容更多Markdown编辑器
- Preview全屏模式优化阅读体验
- 优化数学公式点击复制功能

### 修复
- 修复流式输出后工具栏问题
- 修复字数统计显示错误
- 修复代码块识别问题

---

## v0.5.0 (2025-12-08)

初始发布版本
