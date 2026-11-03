/** Host heading references are transient and never stored in conversation content. */
export type MountedHeading = { element: HTMLElement; text: string; level: number };
export function readMountedMessageOutline(root: HTMLElement, expected?: readonly {text:string; level:number}[]): MountedHeading[] {
    const headings = Array.from(root.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')).filter(el =>
        !el.closest('pre,code,[data-markdown-copy="exclude"],[data-aimd-role],[data-conversation-role],[aria-hidden="true"],[hidden],.sr-only') && el.textContent?.trim(),
    ).map(element => ({ element, text: element.textContent!.trim(), level: Number(element.tagName.slice(1)) }));
    if (!expected) return headings;
    const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
    let from = 0;
    return expected.flatMap(item => {
        const index = headings.findIndex((h,i) => i >= from && h.level === item.level && normalize(h.text) === normalize(item.text));
        if (index < 0) return [];
        from = index + 1; return [headings[index]];
    });
}

export function readMessageLeftGutterBoundary(messageLeft: number): number {
    return Array.from(document.querySelectorAll<HTMLElement>('aside'))
        .map(el => el.getBoundingClientRect())
        .filter(rect => rect.left <= 1 && rect.width > 0 && rect.right <= messageLeft && rect.height > 100)
        .reduce((right, rect) => Math.max(right, rect.right), 0);
}
