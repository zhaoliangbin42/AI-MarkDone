import { describe, expect, it } from 'vitest';
import { getPromptSurfaceCss } from '@/ui/content/prompts/promptSurfaceCss';
import { getSaveMessagesDialogCss } from '@/ui/content/export/saveMessagesDialogCss';
import editorCss from '@/ui/content/export/pdfExportEditor.css?inline';
import { getAnnotationActionButtonCss } from '@/ui/content/pageAnnotations/annotationActionButtonCss';

describe('Workflow text hierarchy', () => {
    it('keeps composer candidates and prompt library previews on the same readable scale', () => {
        const css = getPromptSurfaceCss();
        expect(css).toMatch(/\.composer-suggestion-row__title\s*\{[^}]*font-size:\s*var\(--aimd-text-item\)/);
        expect(css).toMatch(/\.manager-row__title\s*\{[^}]*font-size:\s*var\(--aimd-text-item\)/);
        expect(css).toMatch(/\.manager-row__content\s*\{[^}]*font-size:\s*var\(--aimd-text-sm\)/);
        expect(css).not.toContain('.composer-suggestion-row.is-active');
    });

    it('distinguishes export headings, option names and supporting text', () => {
        const css = getSaveMessagesDialogCss();
        expect(css).toMatch(/\.export-section-heading h3\s*\{[^}]*font-size:\s*var\(--aimd-text-base\)/);
        expect(css).toMatch(/\.settings-label strong\s*\{[^}]*font-size:\s*var\(--aimd-text-item\)/);
        expect(css).toMatch(/\.counter\s*\{[^}]*font-size:\s*var\(--aimd-text-sm\)/);
    });

    it('keeps the Insert hit area clear of the Actions disclosure below it at enlarged text sizes', () => {
        const css = getPromptSurfaceCss();
        expect(css).toMatch(/\.manager-row__insert\s*\{[^}]*padding-block:\s*0/);
        expect(css).toMatch(/\.manager-row__summary\s*\{[^}]*top:[^;]*var\(--aimd-size-control-compact\)/);
    });

    it('preserves two lines for narrow prompt titles and marks overflow in the search hint', () => {
        const css = getPromptSurfaceCss();
        expect(css).toMatch(/\.prompt-search::placeholder\s*\{[^}]*text-overflow:\s*ellipsis/);
        expect(css).toMatch(/@media \(max-width: 420px\)[\s\S]*?\.manager-row__title\s*\{[^}]*-webkit-line-clamp:\s*2/);
    });

    it('scopes the PDF screen editor scale to its source field and pane labels', () => {
        expect(editorCss).toMatch(/\.pdf-editor__input\s*\{[^}]*font-size:\s*var\(--aimd-text-item\)/);
        expect(editorCss).toMatch(/\.pdf-editor__pane-header h3\s*\{[^}]*font-size:\s*var\(--aimd-text-base\)/);
    });

    it('uses the foreground accent role for actions on unfilled buttons', () => {
        expect(getAnnotationActionButtonCss()).toMatch(/\.annotation-action-button:hover[^}]+color:\s*var\(--aimd-text-accent\)/);
    });
});
