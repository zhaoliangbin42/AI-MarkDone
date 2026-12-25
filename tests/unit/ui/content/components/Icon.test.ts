import { describe, expect, it, vi } from 'vitest';
import { createIcon } from '@/ui/content/components/Icon';

describe('createIcon', () => {
    it('parses repeated markup once and gives each control its own DOM', () => {
        const setMarkup = vi.spyOn(Element.prototype, 'innerHTML', 'set');
        const svg = '<svg viewBox="0 0 10 10"><path d="M0 0 L7 7"/></svg>';
        try {
            const first = createIcon(svg);
            first.querySelector('path')!.remove();
            first.classList.add('changed');
            const second = createIcon(svg);
            expect(second.className).toBe('aimd-icon');
            expect(second.querySelector('path')?.namespaceURI).toBe('http://www.w3.org/2000/svg');
            expect(setMarkup.mock.calls.filter(([value]) => value === svg)).toHaveLength(1);
        } finally {
            setMarkup.mockRestore();
        }
    });
});
