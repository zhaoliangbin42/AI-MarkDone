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

/** Limit host discovery to frame/layout changes. Scroll only needs current bounds. */
export function findOutlineHeaders(): HTMLElement[] {
    return Array.from(document.querySelectorAll<HTMLElement>('header, #page-header, [role="banner"], [data-testid="page-header"]'))
        .filter(header => !header.closest('article, aside, nav, [role="complementary"], [data-message-author-role], [data-aimd-role]'));
}

export function readOutlineHeaderBottom(headers: readonly HTMLElement[]): number {
    let bottom = 0;
    for (const header of headers) {
        if (!header.isConnected || header.closest('[aria-hidden="true"], [hidden]')) continue;
        const rect = header.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0 || rect.bottom <= bottom || rect.top > 80) continue;
        const style = getComputedStyle(header);
        if (style.visibility === 'hidden' || style.opacity === '0') continue;
        // The page header may sit outside an independently scrolling thread.
        if (rect.top > 16 && style.position !== 'sticky' && style.position !== 'fixed') continue;
        bottom = rect.bottom;
    }
    return bottom;
}

/** A centered main can be the message column itself. Only an edge-to-edge main
 * establishes the start of the workspace when the sidebar isn't an aside. */
export function readOutlineWorkspace(root: HTMLElement) {
    const viewport = document.documentElement.clientWidth || innerWidth;
    const reserved = Number.parseFloat(getComputedStyle(document.body).getPropertyValue('--_aimd-page-right-reserved')) || 0;
    const right = viewport - reserved;
    const main = root.closest('main');
    const bounds = main?.getBoundingClientRect();
    let left = bounds && bounds.right >= right - 1 ? Math.max(0, bounds.left) : 0;
    const observe: Element[] = main ? [main] : [];
    for (const side of document.querySelectorAll<HTMLElement>('aside, [role="complementary"]')) {
        if (side.contains(root) || root.contains(side) || side.closest('[data-aimd-role]')) continue;
        observe.push(side);
        const rect = side.getBoundingClientRect();
        if (rect.left > 24 || rect.width <= 0 || rect.height < 100 || rect.bottom <= 0 || rect.top >= innerHeight) continue;
        if (getComputedStyle(side).visibility === 'hidden') continue;
        left = Math.max(left, rect.right);
    }
    return { left, right, viewport, observe };
}
