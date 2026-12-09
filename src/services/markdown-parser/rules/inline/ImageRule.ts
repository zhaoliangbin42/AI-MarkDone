import type { Rule } from '../../core/Rule';

export function createImageRule(): Rule {
    return {
        name: 'image',
        filter: ['img'],
        priority: 11,
        replacement: (_content, node, { adapter }) => {
            const el = node as HTMLImageElement;
            const alt = (el.getAttribute('alt') || '').replace(/[\[\]\\]/g, '\\$&').replace(/[\r\n]/g, ' ');
            const src = adapter.getImageMarkdownSource?.(el) ?? el.getAttribute('src');
            if (!src) return '';
            return `![${alt}](${src})`;
        },
    };
}
