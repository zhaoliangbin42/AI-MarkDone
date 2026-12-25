import { describe, expect, it } from 'vitest';
import { getBookmarksPanelCss } from '@/ui/content/bookmarks/ui/styles/bookmarksPanelCss';
import { getBookmarksWorkspaceResponsiveCss } from '@/ui/content/bookmarks/ui/styles/bookmarksWorkspaceResponsiveCss';
import { getBookmarkSaveDialogCss } from '@/ui/content/bookmarks/save/bookmarkSaveDialogCss';

describe('Bookmarks workspace responsive family styles', () => {
    it('clears the desktop slider flex basis when the PNG preset and slider stack', () => {
        const css = getBookmarksWorkspaceResponsiveCss();
        expect(css).toMatch(/\.settings-export-width-controls \.settings-export-width-value\s*\{[^}]*flex:\s*none/);
    });

    it('aligns annotation text with the quote and leaves room around the caret', () => {
        const css = getBookmarksPanelCss();
        expect(css).toMatch(/\.library-annotation-editor\s*\{[^}]*padding:\s*var\(--aimd-space-4\)/);
        expect(css).toMatch(/\.library-annotation-editor\s*\{[^}]*line-height:\s*var\(--aimd-leading-reading\)/);
    });

    it('uses shared text roles in both record types, settings and the folder picker', () => {
        const css = getBookmarksPanelCss();
        expect(css).not.toContain('--_workspace-navigation-size');
        expect(css).toMatch(/\.library-record-content strong\s*\{[^}]*font-size:\s*var\(--aimd-text-item\)/);
        expect(css).toMatch(/\.settings-subgroup h4\s*\{[^}]*font-size:\s*var\(--aimd-text-lg\)/);
        expect(css).toMatch(/\.settings-label p\s*\{[^}]*font-size:\s*var\(--aimd-text-sm\)/);
        expect(getBookmarkSaveDialogCss()).toMatch(/\.tree-label\s*\{[^}]*font-size:\s*var\(--aimd-text-item\)/);
    });

    it('makes the settings body the sizing context and lets oversized slider and backup rows reflow', () => {
        const css = getBookmarksPanelCss();
        expect(css).toMatch(/\.settings-catalog\s*\{[^}]*container-type:\s*inline-size/);
        expect(css).toMatch(/\.settings-slider-field\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/);
        expect(css).toMatch(/@container[^{}]*\{[\s\S]*?\.cloud-backup-row\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/);
    });

    it('keeps the save picker independent of the Library and Settings window styles', () => {
        const css = getBookmarkSaveDialogCss();
        expect(css).toContain('.library-folder-picker__root:focus-visible');
        expect(css).not.toMatch(/\.workspace-brand|\.library-selection-bar|\.settings-catalog-header/);
    });

    it('owns the workspace 980/720/560 contracts and composes them into the shipped family stylesheet', () => {
        const responsiveCss = getBookmarksWorkspaceResponsiveCss();
        const shippedCss = getBookmarksPanelCss();

        expect(responsiveCss).toContain('@media (max-width: 980px)');
        expect(responsiveCss).toContain('@media (max-width: 720px)');
        expect(responsiveCss).toContain('@media (max-width: 560px)');
        expect(shippedCss).toContain('.library-sidebar-modules');
        expect(responsiveCss).toContain('.settings-panel-scroll');
        expect(responsiveCss).toContain('.settings-row');
        expect(shippedCss).toContain(responsiveCss.trim());
    });

    it('keeps row actions in a click menu at narrow widths and respects reduced motion', () => {
        const css = getBookmarksPanelCss();
        expect(css).toContain('@media (max-width: 760px)');
        expect(css).toContain('.library-more>summary');
        expect(css).toContain('.library-menu-items { position: fixed;');
        expect(css).toContain('.library-record-copy { flex: 1; min-width: 0;');
        expect(css).toContain('@media (prefers-reduced-motion: reduce)');
        expect(css).not.toContain('.tree-item:hover .tree-actions');
    });

    it('ellipsizes folder names in the label line box without shrinking the sibling actions', () => {
        const css = getBookmarksPanelCss();
        expect(css).toMatch(/\.library-folder-label\s*\{[^}]*display:\s*block;[^}]*text-overflow:\s*ellipsis;/);
        expect(css).toMatch(/\.library-folder-row>\.library-folder-rename-button\s*\{[^}]*flex:\s*none;/);
        expect(css).toMatch(/\.search-field input\s*\{[^}]*text-overflow:\s*ellipsis;/);
        expect(css).toMatch(/@media \(max-width: 480px\)[\s\S]*?\.search-field input::placeholder\s*\{[^}]*font-size:\s*var\(--aimd-text-sm\)/);
    });

    it('keeps community QR codes large and stacks them into one scan-friendly column on narrow layouts', () => {
        const responsiveCss = getBookmarksWorkspaceResponsiveCss();
        const shippedCss = getBookmarksPanelCss();

        expect(shippedCss).toMatch(/\.community-group-card__image-frame\s*\{[\s\S]*?aspect-ratio: 9 \/ 16;/);
        expect(shippedCss).toMatch(/\.community-group-card__image\s*\{[\s\S]*?object-fit: contain;/);
        expect(shippedCss).toMatch(/@media \(max-width: 720px\)[\s\S]*?\.community-group-grid\s*\{[\s\S]*?grid-template-columns: 1fr;/);
        expect(responsiveCss).toMatch(/@media \(max-width: 560px\)[\s\S]*?\.community-card\s*\{[\s\S]*?padding: var\(--aimd-space-4\);/);
    });
});
