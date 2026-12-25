import { describe, expect, it } from 'vitest';

import { version } from '../../../../../package.json';
import { parseBookmarksDoc, parseChangelogDoc, parseFaqDoc } from '@/ui/content/bookmarks/content/parser';
import { loadBookmarksDoc } from '@/ui/content/bookmarks/content/loader';

describe('bookmarks content parser', () => {
    it('separates paragraphs and numbered updates without splitting soft wraps or decimals', () => {
        const entry = parseChangelogDoc([
            '# Changelog', '# 1.2.3', '', '2026-12-12', '', 'A short introduction.',
            '', 'A second paragraph', 'with another line.', '', '1. **Search**',
            '2.5 seconds', '2. **Export**', '', 'Thank you.',
        ].join('\r\n')).entries[0];
        expect(entry.date).toBe('2026-12-12');
        expect(entry.leadBlocks.map(block => block.type === 'paragraph' && block.text)).toEqual([
            'A short introduction.', 'A second paragraph\nwith another line.',
            '1. **Search**\n2.5 seconds', '2. **Export**', 'Thank you.',
        ]);
    });

    it('parses changelog markdown for both locales', () => {
        const zh = parseChangelogDoc(loadBookmarksDoc('changelog', 'zh_CN'));
        const en = parseChangelogDoc(loadBookmarksDoc('changelog', 'en'));
        expect(zh.entries[0]?.version).toBe(version);
        expect(en.entries[0]?.version).toBe(version);
        expect(zh.entries.map((entry) => entry.version)).toEqual(en.entries.map((entry) => entry.version));

        for (const doc of [zh, en]) {
            const update = doc.entries.find(entry => entry.version === '6.5.5');
            const paragraphs = update?.leadBlocks.map(block => block.type === 'paragraph' ? block.text : '') ?? [];
            const item = (number: number) => paragraphs.find(text => text.startsWith(`${number}. `));
            expect(item(2)).toContain('@岁月不言');
            expect(item(2)).toContain('@花花有点坏');
            expect(item(6)).toContain('@Jesse');
            expect(item(8)).toContain('@夜间光合作用');
        }

        const zh650 = zh.entries.find((entry) => entry.version === '6.5.0');
        const en650 = en.entries.find((entry) => entry.version === '6.5.0');
        expect(zh650?.leadBlocks[0]).toEqual(expect.objectContaining({ text: expect.stringContaining('好久不见') }));
        for (const entry of [zh650, en650]) {
            const copy = JSON.stringify(entry);
            for (const name of ['@花花有点坏', '@章鱼哥今天也忙着宠爱自己', '@Jingrui', '\uE813']) {
                expect(copy).toContain(name);
            }
        }

        const zh640 = zh.entries.find((entry) => entry.version === '6.4.0');
        expect(zh640?.leadBlocks[0]).toEqual(expect.objectContaining({ text: expect.stringContaining('朋友们好') }));
        expect(JSON.stringify(zh640)).toContain('@Alex Wang');
        const zh630 = JSON.stringify(zh.entries.find((entry) => entry.version === '6.3.0'));
        for (const user of ['@成长！', '@舟遥遥以轻飏', '@章鱼哥今天也忙着宠爱自己']) expect(zh630).toContain(user);
        const zh625 = JSON.stringify(zh.entries.find((entry) => entry.version === '6.2.5'));
        for (const credit of ['（感谢邮箱@qds19100）', '（感谢小红书用户@Serein）', '（感谢小红书用户@短片）', '（感谢GitHub用户@neuromaancer）', '（感谢小红书用户@Jar Sin）']) expect(zh625).toContain(credit);
        expect(zh625).toContain('50%～500%');
        expect(zh625).toContain('优化消息导出窗口');
        expect(JSON.stringify(en.entries.find((entry) => entry.version === '6.2.5'))).toContain('25%');
        for (const doc of [zh, en]) {
            const historicalStart = doc.entries.findIndex((entry) => entry.version === '5.4.0');
            expect(doc.entries.slice(historicalStart - 7, historicalStart).map((entry) => entry.version)).toEqual([
                '6.4.0', '6.3.0', '6.2.5', '6.2.0', '6.1.0', '6.0.0', '5.4.1',
            ]);
            doc.entries = doc.entries.slice(historicalStart);
        }

        expect(zh.title).toBe('更新日志');
        expect(en.title).toBe('Changelog');
        expect(zh.entries.map((entry) => entry.version)).toEqual(['5.4.0', '5.3.0', '5.2.1', '5.2.0', '5.1.1', '5.1.0', '5.0.2', '5.0.1', '5.0.0', '4.8.0', '4.7.0', '4.6.0', '4.5.1', '4.5.0', '4.4.6', '4.4.5', '4.4.1', '4.4.0', '4.3.1', '4.3.0', '4.2.3', '4.2.2', '4.2.1', '4.2.0', '4.1.2', '4.1.1', '4.1.0', '4.0.0', '3.0.0']);
        expect(en.entries.map((entry) => entry.version)).toEqual(['5.4.0', '5.3.0', '5.2.1', '5.2.0', '5.1.1', '5.1.0', '5.0.2', '5.0.1', '5.0.0', '4.8.0', '4.7.0', '4.6.0', '4.5.1', '4.5.0', '4.4.6', '4.4.5', '4.4.1', '4.4.0', '4.3.1', '4.3.0', '4.2.3', '4.2.2', '4.2.1', '4.2.0', '4.1.2', '4.1.1', '4.1.0', '4.0.0', '3.0.0']);
        expect(zh.entries[0]?.date).toBe('2026-08-22');
        expect(zh.entries[1]?.date).toBe('2026-08-20');
        expect(zh.entries[1]?.leadBlocks[0]).toEqual(expect.objectContaining({
            type: 'paragraph',
            text: expect.stringContaining('上周网页又进行了一些更新'),
        }));
        expect(en.entries[1]?.leadBlocks[0]).toEqual(expect.objectContaining({
            type: 'paragraph',
            text: expect.stringContaining('website received some updates last week'),
        }));
        expect(JSON.stringify(zh.entries[2]?.leadBlocks)).toContain('英雄召集贴');
        expect(JSON.stringify(zh.entries[2]?.leadBlocks)).toContain('缓存中对话的存放位置');
        expect(en.entries[2]?.leadBlocks).toContainEqual(expect.objectContaining({
            type: 'paragraph', text: expect.stringMatching(/^2\. Message loading changed/),
        }));
        expect(zh.entries[2]?.sections.map((section) => section.heading)).toEqual(['修复']);
        expect(en.entries[2]?.sections.map((section) => section.heading)).toEqual(['Fixed']);
        expect(JSON.stringify(zh.entries[2]?.sections[0]?.blocks)).toContain('页面宽度设置刷新后没有恢复');
        expect(JSON.stringify(en.entries[2]?.sections[0]?.blocks)).toContain('page width not being restored');
        expect(zh.entries[8]?.date).toBe('2026-07-19');
        expect(en.entries[16]?.leadBlocks[0]).toEqual(
            expect.objectContaining({
                type: 'paragraph',
                text: expect.stringContaining('personalization'),
            }),
        );
        const zhFiveZeroSections = [
            '原理解析',
            '也介绍一下我的 App：好友迹',
            '新增',
            '优化',
            '修复',
        ];
        const enFiveZeroSections = [
            'How the new directory works',
            'A quick introduction to my app: Mappamory',
            'Added',
            'Improved',
            'Fixed',
        ];
        expect(zh.entries[7]?.sections.map((section) => section.heading)).toEqual(zhFiveZeroSections);
        expect(zh.entries[8]?.sections.map((section) => section.heading)).toEqual(zhFiveZeroSections);
        expect(en.entries[7]?.sections.map((section) => section.heading)).toEqual(enFiveZeroSections);
        expect(en.entries[8]?.sections.map((section) => section.heading)).toEqual(enFiveZeroSections);
        expect(zh.entries[7]?.sections[1]?.blocks).toContainEqual({
            type: 'image',
            alt: '好友迹——好友地图通讯录',
            src: 'icons/mappamory-promo-poster.png',
        });
    });

    it('parses about markdown into title, lead, and sections', () => {
        const zh = parseBookmarksDoc(loadBookmarksDoc('about', 'zh_CN'));

        expect(zh.title).toBe('关于作者');
        expect(parseBookmarksDoc(loadBookmarksDoc('about', 'en')).title).toBe('About the author');
        expect(zh.leadBlocks[0]).toEqual(
            expect.objectContaining({
                type: 'paragraph',
            }),
        );
        expect(zh.sections.map((section) => section.heading)).toEqual([
            '为什么我会做 AI-MarkDone',
        ]);
        expect(zh.sections[0]?.blocks[0]).toEqual(
            expect.objectContaining({
                type: 'paragraph',
            }),
        );
        expect(zh.sections[0]?.blocks.at(-1)).toEqual(
            expect.objectContaining({
                type: 'paragraph',
                text: expect.not.stringContaining('zhaoliangbin42@gmail.com'),
            }),
        );
    });

    it('parses faq markdown into question and answer groups', () => {
        const en = parseFaqDoc(loadBookmarksDoc('faq', 'en'));

        expect(en.title).toBe('FAQ');
        expect(en.leadBlocks).toEqual([]);
        expect(en.items).toHaveLength(22);
        expect(en.items[0]?.question).toBe('Where can I use AI-MarkDone?');
        expect(en.items[0]?.blocks[0]).toEqual(
            expect.objectContaining({
                type: 'paragraph',
            }),
        );
    });

    it('keeps current bilingual guidance aligned with the panel and available workflows', () => {
        const zh = loadBookmarksDoc('faq', 'zh_CN');
        const en = loadBookmarksDoc('faq', 'en');
        expect(parseFaqDoc(zh).items).toHaveLength(parseFaqDoc(en).items.length);
        expect(zh).toContain('功能全览');
        expect(en).toContain('Feature overview');
        expect(zh).toContain('关闭按钮旁的“全屏”');
        expect(en).toContain('Full screen beside Close');
        const zhExport = parseFaqDoc(zh).items.find((item) => item.question === '如何导出？');
        const enExport = parseFaqDoc(en).items.find((item) => item.question === 'How do I export messages?');
        expect(JSON.stringify(zhExport?.blocks)).toContain('Markdown 可继续编辑');
        expect(JSON.stringify(zhExport?.blocks)).toContain('直接打开浏览器打印窗口');
        expect(JSON.stringify(zhExport?.blocks)).toContain('预览与编辑');
        expect(JSON.stringify(zhExport?.blocks)).toContain('PNG 保存为一张长图片');
        expect(JSON.stringify(enExport?.blocks)).toContain('Markdown remains editable');
        expect(JSON.stringify(enExport?.blocks)).toContain('open the browser print dialog directly');
        expect(JSON.stringify(enExport?.blocks)).toContain('Preview & edit');
        expect(JSON.stringify(enExport?.blocks)).toContain('PNG saves one long image');
        expect(zh).toContain('提问和回复分别保留开头 250 与结尾 250');
        expect(en).toContain('questions and replies longer than 500 characters each');
        expect(zh).toContain('点击“保存”后，注释也会保存到本地资料库');
        expect(zh).toContain('原 ChatGPT 标签页保持打开');
        expect(zh).toContain('按钮与快捷键');
        expect(en).toContain('Buttons & shortcuts');
        expect(zh).toContain('50%～500%');
        expect(en).toContain('50%–500%');
        expect(zh).not.toMatch(/批注|Prompt|独立窗口 Reader|标记与注释|阅读与导航/);
        expect(en).not.toMatch(/detached Reader|Reading & navigation/);
    });

    it('parses standalone static markdown images as image blocks', () => {
        const parsed = parseBookmarksDoc(`
# About

Lead paragraph.

![Project mark](icons/icon128.png)

## Section

![Workflow](images/bookmarks/about/workflow.png)
`.trim());

        expect(parsed.leadBlocks).toEqual([
            { type: 'paragraph', text: 'Lead paragraph.' },
            { type: 'image', alt: 'Project mark', src: 'icons/icon128.png' },
        ]);
        expect(parsed.sections[0]?.blocks).toEqual([
            { type: 'image', alt: 'Workflow', src: 'images/bookmarks/about/workflow.png' },
        ]);
    });

    it('falls back to plain text when markdown image paths are not allowed', () => {
        const parsed = parseBookmarksDoc(`
# About

![Remote](https://example.com/remote.png)
![Absolute](/icons/icon128.png)
![Traversal](../secret.png)
`.trim());

        expect(parsed.leadBlocks).toEqual([
            { type: 'paragraph', text: '![Remote](https://example.com/remote.png)\n![Absolute](/icons/icon128.png)\n![Traversal](../secret.png)' },
        ]);
    });

    it('keeps parsing predictable when changelog entries omit optional parts', () => {
        const parsed = parseChangelogDoc(`
# Changelog

# 1.0.0
2026-01-01

- Added the first thing

# 0.9.0

Short summary only.
`.trim());

        expect(parsed.entries).toEqual([
            {
                version: '1.0.0',
                date: '2026-01-01',
                leadBlocks: [{ type: 'list', items: ['Added the first thing'] }],
                sections: [],
            },
            {
                version: '0.9.0',
                date: '',
                leadBlocks: [{ type: 'paragraph', text: 'Short summary only.' }],
                sections: [],
            },
        ]);
    });

    it('preserves single line breaks inside paragraph blocks', () => {
        const parsed = parseChangelogDoc(`
# Changelog

# 1.0.0
2026-01-01

First line
Second line

- Bullet line one
  still same bullet text
`.trim());

        expect(parsed.entries[0]?.leadBlocks).toEqual([
            { type: 'paragraph', text: 'First line\nSecond line' },
            { type: 'list', items: ['Bullet line one\nstill same bullet text'] },
        ]);
        expect(parsed.entries[0]?.sections).toEqual([]);
    });

    it('parses categorized changelog sections into structured entry sections', () => {
        const parsed = parseChangelogDoc(`
# Changelog

# 1.0.0
2026-01-01

Intro line one
Intro line two

## Added
- First feature

## Fixed
- First fix
  with extra detail
`.trim());

        expect(parsed.entries[0]).toEqual({
            version: '1.0.0',
            date: '2026-01-01',
            leadBlocks: [{ type: 'paragraph', text: 'Intro line one\nIntro line two' }],
            sections: [
                {
                    heading: 'Added',
                    blocks: [{ type: 'list', items: ['First feature'] }],
                },
                {
                    heading: 'Fixed',
                    blocks: [{ type: 'list', items: ['First fix\nwith extra detail'] }],
                },
            ],
        });
    });
});
