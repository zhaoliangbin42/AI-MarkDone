# AI-MarkDone 6.5.0 商店与发布文案

本地候选文案。

## 中文商店介绍

AI-MarkDone 是一款为 ChatGPT 打造的免费浏览器扩展，帮助你阅读长回复、查找对话、标记重点，以及复制和导出有用的内容。

用聚合目录和回复大纲浏览长对话，在阅读器中阅读 Markdown、代码和公式，用高亮、注释和书签整理内容。支持 Markdown、PDF 和 PNG 导出。保存 PDF 前可以先预览和编辑，并调整主题、纸张和页边距。

## English store description

AI-MarkDone is a free browser extension for ChatGPT. Read long replies, navigate conversations, highlight useful passages, and copy or export what you want to keep.

Browse long conversations with a grouped directory and reply outline. Read Markdown, code and math in Reader, and organize useful material with highlights, annotations and bookmarks. Export to Markdown, PDF or PNG. You can preview and edit PDFs and adjust the theme, paper size and margins before printing.

## 中文发布文案

好久不见，朋友们！

最近我又给 AI-MarkDone 做了一轮更新。这次主要重新整理了长对话的目录条，也把目录怎么显示、要不要自动加载历史，交给大家按自己的习惯设置。经常把对话导出成资料的朋友，现在也可以在保存 PDF 前先看看排版，把想留下的内容改好。

1. **目录条新增「聚合」模式。** 最近 20 轮问答直接显示，更早的消息按日期分组。打开分组，就能看到消息时间和两行摘要，还可以预览或跳到原文。习惯逐条浏览的话，可以在「设置 → 阅读与消息 → 目录条显示方式」里选择「展开」，已有的展开设置也会保留。（感谢小红书用户 @花花有点坏）

2. **目录怎么加载，可以自己选。** 「阅读与消息」里新增了「自动触发目录全量加载」开关。开启后，打开对话时会尝试让 ChatGPT 加载更多历史消息，页面可能刷新一次。「刷新消息目录」也有了独立的显示开关，可以在「按钮与快捷键」里找到。

3. **PDF 导出新增「预览与编辑」。** 在「保存消息」中选择 PDF，就可以先修改 Markdown 正文、调整公式或插入图片，一边编辑一边看排版。编辑区和预览区的宽度可以拖动调整，页面也可以选择正式、简洁、讲义三种主题，并设置纸张和页边距。（感谢QQ用户@                      ）

4. **修复 PDF 公式显示成 LaTeX 代码的问题。** 直接导出和编辑后导出都能正确排版矩阵、方框公式，以及正文和表格里的行内公式。代码块里的 LaTeX 示例仍会按原样保留。（感谢 Email用户@Jingrui）

5. **拖选文字更稳定，示意图更清晰。** 跨段落选中文字后，复制和高亮操作更可靠。阅读器刚打开时也会保留正在拖选的选区。（感谢小红书用户 @章鱼哥今天也忙着宠爱自己）两种阅读器都优先显示可安全呈现的 SVG。可捕获的复杂图卡会以静态图片显示，无法捕获时保留说明。（感谢小红书用户@Jesse）

6. **长对话跳转和资料库操作更顺手。** 修复了点击目录后偶尔提示找不到消息的问题，改善回复连续生成时的卡顿。资料库的排序和搜索更快，保存书签时选择文件夹也更方便。

谢谢大家一直在用 AI-MarkDone，也谢谢愿意发截图、说明复现步骤的朋友。欢迎更新试试，遇到问题也欢迎继续告诉我。

## English release copy

Long time no see, friends!

I've been working on the directory for long ChatGPT conversations. You can now choose how it displays messages and whether to try loading older ones automatically. If you save conversations as PDFs, you can preview the layout and edit the content before printing.

1. **A new Grouped directory view.** The latest 20 turns stay within reach, and older turns are grouped by date. Open a group to see timestamps and two-line summaries, preview a turn, or jump to the original. Choose Expanded in Settings → Reading & messages to browse one turn at a time. Existing Expanded preferences are kept. Thanks to Xiaohongshu user @花花有点坏.
2. **Choose how the directory loads.** Turn on automatic history loading under Reading & messages to ask ChatGPT to load more history when you open a conversation. The page may reload once. You can also show or hide the manual Refresh message directory button under Buttons & shortcuts.
3. **Preview and edit PDFs.** In Save Messages, choose PDF and then Preview & edit. Edit the Markdown, adjust formulas, or insert images while you preview the layout. Resize the two panes, choose Formal, Clean, or Notes, and adjust the paper size and margins. Thanks to QQ user @                      .
4. **Fix formulas showing up as LaTeX code in PDFs.** Matrices, boxed formulas, and inline math in paragraphs and tables render in both direct export and the PDF editor. LaTeX examples inside code blocks stay literal. Thanks to email user @Jingrui.
5. **Select text more reliably and see sharper diagrams.** Copy and highlight across paragraphs more reliably in ChatGPT. Reader also keeps a text selection that begins while it is opening. Thanks to Xiaohongshu user @章鱼哥今天也忙着宠爱自己. Both Reader views prefer safe SVG diagrams. Complex cards appear as static images when capture succeeds and retain a description when it fails. Thanks to Xiaohongshu user @Jesse.
6. **Long conversations and large Libraries feel smoother.** Directory jumps are more reliable, continuous generation causes fewer stalls, and Library sorting, search, and choosing a bookmark folder work more smoothly.

Thanks for using AI-MarkDone and for sending screenshots and steps to reproduce issues. I hope the update makes your everyday work a little easier.

## 商店更新简述 / Short update summary

6.5.0 新增按日期聚合的目录和可选的历史加载方式。PDF 可以先预览再编辑。改善目录跳转、文字选中及大资料库排序和搜索，修复部分公式导出后显示成源码的问题。

6.5.0 groups older turns by date and adds an automatic history-loading option. Preview and edit PDFs before printing. This update also improves directory jumps, text selection and large Library searches, and fixes LaTeX formulas showing up as source in PDFs.
