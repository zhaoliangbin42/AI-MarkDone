const ICON_CACHE_LIMIT = 128;
const templatesByDocument = new WeakMap<Document, Map<string, HTMLElement>>();

export function createIcon(svg: string): HTMLElement {
    let templates = templatesByDocument.get(document);
    if (!templates) {
        templates = new Map();
        templatesByDocument.set(document, templates);
    }
    const template = templates.get(svg);
    if (template) return template.cloneNode(true) as HTMLElement;

    const span = document.createElement('span');
    span.className = 'aimd-icon';
    span.innerHTML = svg;
    if (templates.size < ICON_CACHE_LIMIT) templates.set(svg, span.cloneNode(true) as HTMLElement);
    return span;
}

