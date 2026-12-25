import {chromium, firefox, expect, type Locator} from '@playwright/test';
import {createServer} from 'vite';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {READER_READING_STYLES} from '../src/core/settings/readerStyle';

const output = resolve('output/workspace-components', new Date().toISOString().replace(/[:.]/g,'-'));
mkdirSync(output,{recursive:true});
const server = await createServer({root:process.cwd(),configFile:resolve('vite.config.ts'),cacheDir:resolve(output,'.vite-cache'),logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});
const results: string[] = [];

async function textContrast(control: Locator): Promise<number> {
    return control.evaluate(el => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const context = canvas.getContext('2d')!;
        const parents: Element[] = [];
        for (let node: Element | null = el; node; node = node.parentElement) parents.unshift(node);
        for (const parent of parents) {
            context.fillStyle = getComputedStyle(parent).backgroundColor;
            context.fillRect(0, 0, 1, 1);
        }
        const background = Array.from(context.getImageData(0, 0, 1, 1).data);
        if (background[3] !== 255) throw new Error('Expected an opaque background for contrast check');
        context.fillStyle = getComputedStyle(el).color;
        context.fillRect(0, 0, 1, 1);
        const foreground = Array.from(context.getImageData(0, 0, 1, 1).data);
        const values = [background, foreground].map(rgba => rgba.slice(0, 3)
            .map(v => v / 255)
            .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
            .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0));
        return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
    });
}

async function checkFeatureTableGeometry(overview: Locator, sideBySide: boolean): Promise<void> {
    const geometry = await overview.evaluate(el => {
        const bounds = el.getBoundingClientRect();
        const tables = Array.from(el.querySelectorAll<HTMLTableElement>('table'));
        return {
            bounds: { left: bounds.left, right: bounds.right },
            clientWidth: el.clientWidth,
            scrollWidth: el.scrollWidth,
            tables: tables.map(table => ({
                bounds: table.getBoundingClientRect().toJSON(),
                rows: Array.from(table.querySelectorAll<HTMLTableRowElement>('tbody tr[data-feature-id]')).map(row => {
                    const name = row.querySelector('th[scope="row"]')!;
                    const usage = row.querySelector('td')!;
                    const entry = usage.querySelector<HTMLElement>('.feature-overview-entry')!;
                    return { bounds: row.getBoundingClientRect().toJSON(), name: name.getBoundingClientRect().toJSON(), usage: usage.getBoundingClientRect().toJSON(), entry: entry.getBoundingClientRect().toJSON(),
                        nameFont: parseFloat(getComputedStyle(name).fontSize), entryFont: parseFloat(getComputedStyle(entry).fontSize),
                        entryClientWidth: entry.clientWidth, entryScrollWidth: entry.scrollWidth,
                        nameText: name.textContent?.trim(), entryText: entry.textContent?.trim(),
                    };
                }),
            })),
        };
    });
    expect(geometry.scrollWidth,'Feature overview has no horizontal clipping').toBeLessThanOrEqual(geometry.clientWidth + 1);
    for (const table of geometry.tables) {
        expect(table.bounds.left).toBeGreaterThanOrEqual(geometry.bounds.left - 1);
        expect(table.bounds.right).toBeLessThanOrEqual(geometry.bounds.right + 1);
        for (const row of table.rows) {
            expect(row.nameText).toBeTruthy();
            expect(row.entryText).toBeTruthy();
            expect(row.nameFont,'Function labels remain readable').toBeGreaterThanOrEqual(12);
            expect(row.entryFont,'Entry instructions remain readable').toBeGreaterThanOrEqual(12);
            for (const cell of [row.name,row.usage,row.entry]) {
                expect(cell.width).toBeGreaterThan(0);
                expect(cell.height).toBeGreaterThan(0);
                expect(cell.left).toBeGreaterThanOrEqual(table.bounds.left - 1);
                expect(cell.right).toBeLessThanOrEqual(table.bounds.right + 1);
            }
            expect(row.entryScrollWidth,'Entry instructions wrap within their cell').toBeLessThanOrEqual(row.entryClientWidth + 1);
            if (sideBySide) expect(row.usage.left,'Function and entry occupy separate left/right columns').toBeGreaterThanOrEqual(row.name.right - 1);
        }
        const [first,second] = table.rows;
        if (first && second) expect(second.bounds.top,'Each feature occupies its own vertically ordered row').toBeGreaterThanOrEqual(first.bounds.bottom - 1);
    }
}

await server.listen();
try {
    const address = server.httpServer!.address(); if (!address || typeof address === 'string') throw new Error('Missing server');
    for (const [name,engine] of [['chromium',chromium],['firefox',firefox]] as const) {
        const browser = await engine.launch({headless:true});
        try {
            for (const theme of ['light','dark']) {
                const page = await browser.newPage({viewport:{width:1280,height:900},locale:'en-US'});
                const readerUrl = `http://127.0.0.1:${address.port}/mocks/components/reader-panel/index.html?theme=${theme}`;
                for (const style of READER_READING_STYLES) {
                    await page.goto(`${readerUrl}&style=${style}&accent=%23c83186&scale=1.25`);
                    const reader = page.locator('.panel-window--reader');
                    await expect(reader).toHaveAttribute('data-reading-style', style);
                    const tone = await reader.evaluate(el => {
                        const css = getComputedStyle(el);
                        const family = css.colorScheme === 'dark' ? 'night' : 'day';
                        return {
                            actual: css.getPropertyValue('--_reader-accent').trim(),
                            expected: css.getPropertyValue(`--aimd-reader-${family}-accent`).trim(),
                        };
                    });
                    expect(tone.actual, `${theme}/${style} must use the accent for its own canvas`).toBe(tone.expected);
                    expect(tone.actual).toContain('#c83186');
                    await page.locator('[data-action="reader-settings"]').click();
                    const settings = page.locator('.reader-settings-popover--display');
                    await expect(settings.locator('.reader-settings-row__info strong').first()).toHaveCSS('font-size', '18.75px');
                    const toggle = settings.locator('.reader-settings-toggle input').first();
                    await page.keyboard.press('Tab');
                    await toggle.focus();
                    await expect(settings.locator('.reader-settings-toggle__track').first()).toHaveCSS('outline-style', 'solid');
                    if (style === 'modern') await page.screenshot({path:resolve(output,`${name}-${theme}-reader-settings.png`)});
                }
                const accent = theme === 'light' ? '#ffffff' : '#000000';
                await page.goto(`http://127.0.0.1:${address.port}/mocks/components/bookmarks-workspace/index.html?view=settings&theme=${theme}&accent=${encodeURIComponent(accent)}`);
                await page.locator('.settings-category-navigation [data-category="controls"]').click();
                const activeTab = page.locator('.settings-controls-tabs [aria-selected="true"]');
                expect(await activeTab.evaluate(el => getComputedStyle(el).getPropertyValue('--aimd-interactive-primary').trim())).toBe(accent);
                expect(await textContrast(activeTab), 'Settings tab must remain readable with an extreme custom accent').toBeGreaterThanOrEqual(4.5);
                const brand = page.locator('.stage [data-expanded="0"] .aimd-chatgpt-message-stepper__trigger');
                await expect(brand).toHaveCSS('background-color', 'rgb(255, 255, 255)');
                await page.screenshot({path:resolve(output,`${name}-${theme}-custom-accent.png`)});
                await page.goto(`http://127.0.0.1:${address.port}/mocks/components/bookmarks-workspace/index.html?view=settings&theme=${theme}`);
                await page.setViewportSize({width:1024,height:600});
                const productLabel = page.locator('.library-info-featured[data-tab-id="mappamory"] > span:last-child');
                await expect(productLabel).toBeVisible();
                const workspaceHost = page.locator('#aimd-bookmarks-panel-host');
                for (const scale of ['1.25', '1']) {
                    await workspaceHost.evaluate((el, value) => el.style.setProperty('--aimd-sys-type-scale', value), scale);
                    expect(await productLabel.evaluate(el => {
                        const range = document.createRange();
                        range.selectNodeContents(el);
                        return new Set(Array.from(range.getClientRects(), rect => rect.top)).size;
                    }), 'Keep the English product name on one line').toBe(1);
                    const tops = await page.locator('.library-info-featured > .aimd-icon').evaluateAll(icons => icons.map(el => el.getBoundingClientRect().top));
                    expect(tops).toHaveLength(2);
                    expect(Math.abs(tops[0] - tops[1]), 'Align both links when only one title wraps').toBeLessThanOrEqual(1);
                }
                await page.setViewportSize({width:1280,height:900});
                const featuredFonts=await page.locator('.library-info-featured').evaluateAll(buttons=>buttons.map(button=>({button:getComputedStyle(button).fontSize,label:getComputedStyle(button.querySelector('span:last-child')!).fontSize})));
                for(const font of featuredFonts)expect(font.label,'Information labels must use their navigation font size').toBe(font.button);
                const featuredSpacing = await page.locator('.library-info-featured-links').evaluate(el => {
                    const buttons = Array.from(el.querySelectorAll('.library-info-featured'));
                    return { gap: parseFloat(getComputedStyle(el).gap), padding: buttons.map(button => parseFloat(getComputedStyle(button).paddingTop)) };
                });
                expect(featuredSpacing.gap).toBeGreaterThanOrEqual(8);
                for (const padding of featuredSpacing.padding) expect(padding).toBeGreaterThanOrEqual(8);
                const navigationStructure = await page.locator('.settings-navigation-scroll').evaluate(el => ({
                    categories: Array.from(el.querySelectorAll<HTMLElement>('.settings-category-navigation [data-category]')).map(button => button.dataset.category),
                    information: Array.from(el.querySelectorAll<HTMLElement>('.library-info-links [data-tab-id]')).map(button => button.dataset.tabId),
                    categoryScrollOwner: el.querySelector('.settings-category-navigation')?.closest('.settings-navigation-scroll') === el,
                    informationScrollOwner: el.querySelector('.library-info-links')?.closest('.settings-navigation-scroll') === el,
                    divider: parseFloat(getComputedStyle(el.querySelector('.library-info-links')!).borderTopWidth),
                    overflowX: getComputedStyle(el).overflowX,
                }));
                expect(navigationStructure.categories).toEqual(['appearance','reading','input','marks','export','controls','data','advanced']);
                expect(navigationStructure.information).toEqual(['features','changelog','faq','about','feedback']);
                expect(navigationStructure.categoryScrollOwner).toBe(true);
                expect(navigationStructure.informationScrollOwner).toBe(true);
                expect(navigationStructure.divider).toBeGreaterThan(0);
                expect(navigationStructure.overflowX).toBe('hidden');
                expect(await page.locator('.library-info-featured-links [data-tab-id]').evaluateAll(buttons => buttons.map(button => (button as HTMLElement).dataset.tabId))).toEqual(['mappamory','sponsor']);
                expect(await page.locator('.library-info-featured-links').evaluate(el => el.closest('.settings-navigation-scroll'))).toBeNull();
                for (const category of ['appearance','reading','input','marks','export','controls','data','advanced']) {
                    const button = page.locator(`.settings-category-navigation [data-category="${category}"]`);
                    await button.click(); await expect(button).toHaveAttribute('aria-pressed','true');
                    expect(await button.evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14);
                    if (category === 'reading') {
                        const toggle = page.locator('[data-role="settings-chatgpt-directory-enabled"]');
                        await expect(toggle).toHaveAccessibleName('Show message directory');
                        await toggle.focus();
                        await page.keyboard.press('Tab');
                        const directory = page.locator('[data-role="settings-chatgpt-directory-mode"]');
                        await expect(directory.getByRole('radio', {name:'Grouped'})).toBeFocused();
                        await page.keyboard.press('ArrowRight');
                        await expect(directory.getByRole('radio', {name:'Expanded'})).toBeChecked();
                        await page.keyboard.press('ArrowLeft');
                        await expect(directory.getByRole('radio', {name:'Grouped'})).toBeChecked();
                        await page.keyboard.press('Shift+Tab');
                        await expect(toggle).toBeFocused();
                        expect(await toggle.evaluate(el => getComputedStyle(el.closest('.toggle-switch')!).outlineStyle), 'Invisible checkbox needs a visible track focus ring').not.toBe('none');
                        const compact = page.locator('[data-role="settings-directory-outline-collapsed"]');
                        await expect(compact).not.toBeChecked();
                        await page.locator('label:has([data-role="settings-directory-outline-collapsed"])').click();
                        await expect(compact).toBeChecked();
                        const levels = page.locator('[data-role="settings-outlineLevels"]');
                        await expect(levels.getByRole('radio', {name:'All'})).toBeChecked();
                        await levels.getByRole('radio', {name:'Top two'}).click();
                        await expect(levels.getByRole('radio', {name:'Top two'})).toBeChecked();
                    }
                    await page.screenshot({path:resolve(output,`${name}-${theme}-${category}.png`)});
                }
                expect(await page.locator('.library-info-links').evaluate(el=>el.tagName)).not.toBe('DETAILS');
                await page.locator('.library-info-links [data-tab-id="about"]').click();
                await expect(page.locator('.settings-category-navigation [aria-pressed="true"]')).toHaveCount(0);
                await page.setViewportSize({width:320,height:568});
                const aboutOverflow = await page.locator('.about-shell').evaluate(el => el.scrollWidth - el.clientWidth);
                expect(aboutOverflow, 'About keeps the profile inside the content column').toBeLessThanOrEqual(1);
                await page.setViewportSize({width:1280,height:900});
                for(const tab of ['faq','changelog','about']){
                    await page.locator(`.library-info-links [data-tab-id="${tab}"]`).click();
                    await page.locator('.settings-category-navigation [data-category="input"]').click();
                    await expect(page.locator('.tab-panel[data-tab-id="settings"]')).toBeVisible();
                    await expect(page.locator(`.tab-panel[data-tab-id="${tab}"]`)).toBeHidden();
                    await expect(page.locator('.settings-catalog-header h2')).toHaveText('Writing & prompts');
                }
                await page.locator('.library-module-button[data-tab-id="settings"]').click();
                await expect(page.locator('.settings-category-navigation [aria-pressed="true"]')).toHaveCount(1);

                await page.locator('.library-info-links [data-tab-id="features"]').click();
                const overview = page.locator('.aimd-feature-overview');
                const featureSearch = overview.locator('[data-role="feature-search"]');
                await expect(overview.locator('.feature-overview-item:visible')).toHaveCount(51);
                await expect(overview.locator('[data-feature-section]:visible')).toHaveCount(8);
                await expect(overview.locator('table')).toHaveCount(8);
                for (const table of await overview.locator('table').all()) {
                    await expect(table.locator('thead th[scope="col"]')).toHaveCount(2);
                    for (const label of await table.locator('thead th').allTextContents()) expect(label.trim(),'Column headers name their content').not.toBe('');
                    const rows = await table.locator('tbody tr[data-feature-id]').evaluateAll(rows => rows.map(row => ({
                        cells: row.children.length,
                        headers: row.querySelectorAll(':scope > th[scope="row"]').length,
                        entries: row.querySelectorAll(':scope > td').length,
                    })));
                    for (const row of rows) expect(row).toEqual({cells:2,headers:1,entries:1});
                }
                await checkFeatureTableGeometry(overview,true);
                await page.screenshot({path:resolve(output,`${name}-${theme}-feature-overview.png`)});
                await featureSearch.fill('{{cursor}}');
                await expect(overview.locator('.feature-overview-item:visible')).toHaveCount(1);
                await page.locator('.workspace-corner-actions [data-action="workspace-fullscreen"]').click();
                await expect(page.locator('.panel-window--bookmarks')).toHaveAttribute('data-fullscreen','1');
                await expect(page.locator('.workspace-corner-actions [data-action="workspace-fullscreen"]')).toHaveAttribute('aria-label','Exit full screen');
                const fullscreenGeometry = await page.locator('.panel-window--bookmarks').boundingBox();
                expect(fullscreenGeometry?.x).toBe(0);
                expect(fullscreenGeometry?.y).toBe(0);
                expect(fullscreenGeometry?.width).toBe(1280);
                expect(fullscreenGeometry?.height).toBe(900);
                await overview.locator('[data-action="feature-open-settings"][data-category="input"]').click();
                await expect(page.locator('.settings-catalog-header h2')).toHaveText('Writing & prompts');
                await expect(page.locator('.settings-category-navigation [data-category="input"]')).toHaveAttribute('aria-pressed','true');
                await page.locator('.library-info-links [data-tab-id="features"]').click();
                await expect(featureSearch).toHaveValue('{{cursor}}');
                await expect(overview.locator('.feature-overview-item:visible')).toHaveCount(1);
                await expect(page.locator('.panel-window--bookmarks')).toHaveAttribute('data-fullscreen','1');
                await featureSearch.fill('');
                await expect(overview.locator('.feature-overview-item:visible')).toHaveCount(51);
                await page.screenshot({path:resolve(output,`${name}-${theme}-feature-overview-fullscreen.png`)});
                await page.locator('.workspace-corner-actions [data-action="workspace-fullscreen"]').click();
                await expect(page.locator('.panel-window--bookmarks')).toHaveAttribute('data-fullscreen','0');
                for (const width of [760,390]) {
                    await page.setViewportSize({width,height:800});
                    await checkFeatureTableGeometry(overview,false);
                    const navigation = page.locator('[data-action="workspace-navigation"]');
                    if (await navigation.isVisible()) await navigation.click();
                    const promotionsBefore = await page.locator('.library-info-featured-links').boundingBox();
                    await page.locator('.library-info-links [data-tab-id="feedback"]').scrollIntoViewIfNeeded();
                    const promotionsAfter = await page.locator('.library-info-featured-links').boundingBox();
                    expect(Math.abs(promotionsAfter!.y - promotionsBefore!.y),'Promotions stay fixed while information links scroll').toBeLessThanOrEqual(1);
                    await expect(page.locator('.settings-navigation-scroll')).toHaveCSS('overflow-x','hidden');
                    if (await navigation.isVisible()) await navigation.click();
                    await expect(page.locator('.workspace-corner-actions [data-action="workspace-fullscreen"]')).toBeVisible();
                    await expect(page.locator('.workspace-corner-actions [data-action="close"]')).toBeVisible();
                    await page.screenshot({path:resolve(output,`${name}-${theme}-feature-overview-${width}.png`)});
                }
                await page.setViewportSize({width:1280,height:900});
                await expect(page.locator('.panel-window--bookmarks [data-action="close"]')).toHaveCount(1);
                await page.locator('.workspace-corner-actions [data-action="close"]').click();
                await expect(page.locator('.panel-window--bookmarks')).toHaveCount(0);
                const trigger=page.locator('.aimd-chatgpt-message-stepper__trigger');await trigger.hover();
                await expect(trigger).toHaveAttribute('aria-expanded','true');
                await expect(trigger.locator('.aimd-chatgpt-message-stepper__settings')).toBeVisible();
                await expect(page.locator('.aimd-chatgpt-message-stepper__actions [data-action="open-bookmarks-panel"]')).toHaveCount(0);
                await trigger.click();
                await expect(page.locator('.panel-window--bookmarks')).toBeVisible();
                await expect(page.locator('.panel-window--bookmarks')).toHaveAttribute('data-fullscreen','0');
                await expect(page.locator('.library-module-button[data-tab-id="settings"]')).toHaveAttribute('aria-pressed','true');
                await page.goto(`http://127.0.0.1:${address.port}/mocks/components/reader-panel/index.html?theme=${theme}`);
                await page.locator('[data-action="reader-settings"]').click();
                await page.locator('[data-role="reader-more-settings"] > summary').click();
                await page.locator('[data-action="reader-settings-comment-template"]').click();
                const dialog = page.locator('.reader-settings-popover--template');
                const primary = dialog.locator('[data-action="save"]');
                expect(await textContrast(primary),'Template Save button contrast').toBeGreaterThanOrEqual(3);
                await page.screenshot({path:resolve(output,`${name}-${theme}-template.png`)});
                await dialog.locator('[data-action="cancel"]').click(); await expect(dialog).toHaveCount(0);
                await page.goto(`http://127.0.0.1:${address.port}/mocks/components/bookmarks-workspace/index.html?view=library&theme=${theme}`);
                const libraryTab = page.locator('[data-action="set-bookmarks-tab"][data-tab="bookmarks"]');
                await libraryTab.click();
                await page.keyboard.press('Tab');
                await page.keyboard.press('Shift+Tab');
                await expect(libraryTab).toBeFocused();
                expect(await libraryTab.evaluate(el => getComputedStyle(el).outlineStyle), 'Tab navigation needs a visible focus ring').not.toBe('none');
                await page.setViewportSize({width:780,height:440});
                const folder = page.locator('.library-folder-navigation .library-folder-label[aria-label="Reference"]');
                expect(await page.locator('.library-folder-navigation .library-folders-scroll').evaluate(el => el.clientHeight), 'Short windows must leave room to access folders').toBeGreaterThanOrEqual(40);
                await folder.scrollIntoViewIfNeeded();
                await expect(folder).toBeInViewport();
                await page.screenshot({path:resolve(output,`${name}-${theme}-short-library.png`)});
                await page.setViewportSize({width:1280,height:900});
                const firstBookmark=page.locator('.library-bookmark-record').first();
                const moveBookmark=firstBookmark.getByRole('button',{name:'Move bookmark',exact:true});
                await expect(moveBookmark).toBeVisible();
                const geometry=await firstBookmark.locator('.library-record-actions').evaluate(el=>{const box=el.getBoundingClientRect();const panel=el.closest('.aimd-panel')!.getBoundingClientRect();return {right:box.right,panelRight:panel.right,buttons:el.querySelectorAll('button').length};});
                expect(geometry.buttons,'Bookmark actions are laid out inline').toBeGreaterThanOrEqual(3);
                expect(geometry.right).toBeLessThanOrEqual(geometry.panelRight);
                expect(await page.locator('.library-bookmark-body .search-field input').evaluate(el=>getComputedStyle(el).boxShadow)).toBe('none');
                await page.screenshot({path:resolve(output,`${name}-${theme}-bookmark-actions.png`)});
                await moveBookmark.click();
                const picker = page.locator('.panel-window--bookmark-save');
                await expect(picker).toBeVisible();
                await picker.locator('.picker-main[data-path="Projects"]').click();
                await expect(picker.locator('[data-action="bookmark-save-submit"]')).toBeEnabled();
                await page.screenshot({path:resolve(output,`${name}-${theme}-folder-picker.png`)});
                await picker.locator('[data-action="close-panel"]').filter({hasText:'Cancel'}).click();
                await expect(picker).toHaveCount(0);
                await page.goto(`http://127.0.0.1:${address.port}/mocks/components/host-integrated-controls/index.html`);
                await expect(page.locator('.aimd-chatgpt-directory-preview')).toHaveCSS('visibility','hidden');
                if(theme==='dark')await page.getByRole('button',{name:'Toggle light / dark'}).click();
                const capsule=page.locator('.official-actions [data-aimd-variant="capsule"]');
                await capsule.locator('[data-action="toggle-capsule"]').click();
                await expect(capsule.locator('.capsule-actions')).toBeVisible();
                const clipping=await capsule.locator('.group-left').evaluate(el=>{
                    const bounds=el.getBoundingClientRect();
                    return Array.from(el.querySelectorAll('button')).map(button=>button.getBoundingClientRect().right-bounds.right);
                });
                for(const overflow of clipping)expect(overflow,'Expanded toolbar actions must fit when space is available').toBeLessThanOrEqual(1);
                await capsule.locator('[data-action="bookmark_toggle"]').click();
                await page.screenshot({path:resolve(output,`${name}-${theme}-message-capsule.png`)});
                await page.keyboard.press('Escape');
                await expect(capsule.locator('[data-action="toggle-capsule"]')).toHaveAttribute('aria-expanded','false');
                await page.setViewportSize({width:375,height:667});
                await page.screenshot({path:resolve(output,`${name}-${theme}-message-capsule-narrow-closed.png`),animations:'disabled'});
                await capsule.locator('[data-action="toggle-capsule"]').click();
                await capsule.locator('[data-action="copy-markdown"]').click();
                await page.screenshot({path:resolve(output,`${name}-${theme}-message-capsule-narrow.png`)});
                await page.setViewportSize({width:1280,height:900});
                await page.goto(`http://127.0.0.1:${address.port}/mocks/components/host-integrated-controls/index.html?navigation-upgrade&outline-gutter=350&outline-long-headings&outlineCollapsed&outlineTrigger=click&outlineLevels=two&theme=${theme}`);
                const outline = page.locator('#aimd-reply-outline nav');
                const icon = outline.locator('[data-action="toggle-outline"]');
                const headings = outline.locator('.aimd-outline-item:visible');
                await expect(icon).toBeVisible();
                await expect(headings).toHaveCount(0);
                await icon.click();
                await expect(headings).toHaveCount(3);
                expect(await headings.evaluateAll(rows => rows.map(row => row.getAttribute('data-level')))).toEqual(['2','3','2']);
                await page.screenshot({path:resolve(output,`${name}-${theme}-reply-outline.png`)});
                await page.mouse.move(1200, 700);
                await expect(icon).toHaveAttribute('aria-expanded', 'false');
                await icon.press('Enter');
                await headings.last().click();
                await expect(headings).toHaveCount(0);
                await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
                for (const position of ['page', 'reply']) {
                    const scale = theme === 'dark' ? 200 : 100;
                    await page.goto(`http://127.0.0.1:${address.port}/mocks/components/host-integrated-controls/index.html?navigation-upgrade&outline-gutter=390&outline-long-headings&outlinePosition=${position}&outlineTrigger=click&outlineScale=${scale}&theme=${theme}`);
                    await expect(outline).toBeVisible();
                    const header = page.locator('.fixture-header');
                    await header.evaluate(el => {
                        Object.assign(el.style, {position:'fixed', inset:'0 0 auto', height:'112px', background:getComputedStyle(document.body).backgroundColor, zIndex:'1'});
                        window.scrollTo(0, 320);
                    });
                    const outlineTop = () => outline.evaluate(el => Math.round(el.getBoundingClientRect().top));
                    await expect.poll(outlineTop).toBe(128);
                    await outline.locator('.aimd-outline-item').first().click();
                    await expect(outline).toHaveAttribute('data-open','1');
                    await expect.poll(outlineTop).toBe(128);
                    await page.screenshot({path:resolve(output,`${name}-${theme}-outline-${position}-docked.png`)});
                    await page.keyboard.press('Escape');
                    await header.evaluate(el => { el.style.height = '64px'; });
                    await expect.poll(outlineTop).toBe(96);
                    const reply = page.locator('.assistant-message').first();
                    const nearEnd = 96 + 36 * scale / 100;
                    await reply.evaluate((el, bottom) => window.scrollBy(0, el.getBoundingClientRect().bottom - bottom), nearEnd);
                    await expect.poll(() => outline.evaluate(el => Math.round(el.getBoundingClientRect().bottom))).toBe(nearEnd);
                    expect(await outlineTop()).toBe(96);
                    await expect.poll(() => outline.evaluate(el => {
                        const active = el.querySelector('[aria-current="location"]')!.getBoundingClientRect();
                        const bounds = el.getBoundingClientRect();
                        return active.top >= bounds.top - 1 && active.bottom <= bounds.bottom + 1;
                    })).toBe(true);
                    await page.mouse.move(1100, 500);
                    await page.mouse.wheel(0, 20 * scale / 100);
                    await expect(outline).toBeHidden();
                    await page.locator('.assistant-message').nth(1).evaluate(el => el.scrollIntoView());
                    await expect(outline).toBeVisible();
                    await expect.poll(outlineTop).toBe(96);
                }
                const formulas = `http://127.0.0.1:${address.port}/mocks/components/formula-composer-assistant/index.html?live=1&theme=${theme}`;
                await page.setViewportSize({width: 320, height: 240});
                const matrix = Array.from({length: 14}, (_, i) => `${i} & ${i+1} & ${i+2}`).join(' \\\\ ');
                const expression = '$$\\begin{bmatrix}' + matrix + '\\end{bmatrix}$$';
                await page.goto(formulas + '&scale=1.25&height=42&bottom=10&text=' + encodeURIComponent(expression));
                const formula = page.locator('.formula-assistant');
                const preview = formula.locator('.formula-preview');
                const composer = page.locator('#prompt-textarea');
                const digits = preview.locator('[data-mml-node="mn"]');
                await expect(digits.first()).toBeInViewport({ratio: 0.95});
                expect((await formula.boundingBox())!.y + (await formula.boundingBox())!.height).toBeLessThan((await composer.boundingBox())!.y);
                await preview.evaluate(el => { el.scrollTop = el.scrollHeight; });
                await expect(digits.last()).toBeInViewport({ratio: 0.95});
                const fit = formula.locator('[data-action="fit-formula-preview"]');
                await fit.click();
                await expect(preview).toHaveAttribute('data-fit', '1');
                expect(await preview.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
                await fit.click();
                await expect(composer).toBeFocused();

                await page.setViewportSize({width: 900, height: 620});
                await page.goto(formulas + '&delay=250&text=%24x');
                const image = preview.locator(':scope > svg');
                await expect(image).toBeVisible();
                const first = await formula.boundingBox();
                await page.keyboard.type('+1');
                await expect(preview).toHaveAttribute('aria-busy','true');
                await expect(image).toBeVisible();
                await expect(formula.locator('.formula-export-actions button:enabled')).toHaveCount(0);
                await expect(image).toHaveAttribute('aria-label','x+1');
                const last = await formula.boundingBox();
                expect(Math.abs(first!.x - last!.x)).toBeLessThanOrEqual(1);
                expect(Math.abs(first!.y + first!.height - last!.y - last!.height)).toBeLessThanOrEqual(1);
                await formula.locator('[data-action="copy_formula_svg"]').press('Enter');
                await expect(page.locator('body')).toHaveAttribute('data-export-action', 'copy_svg');
                await page.keyboard.press('Escape');
                await expect(formula).toBeHidden();
                await expect(composer).toBeFocused();
                results.push(`${name} ${theme}: settings, live formula preview and matrix bounds, collapsed reply outline, header clearance in both positions, shared navigation scroll, feature overview search/return, fullscreen, fixed promotions, Reader annotation template, folder picker and message capsule`); await page.close();
            }
        } finally { await browser.close(); }
    }
} finally { await server.close(); writeFileSync(resolve(output,'summary.json'),JSON.stringify(results,null,2)+'\n'); }
process.stdout.write(`Workspace component evidence: ${output}\n`);
