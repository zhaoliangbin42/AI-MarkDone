/** In short windows the filter, selection controls and rows share one scrollport. */
export function libraryScrollOwner(collection: HTMLElement): HTMLElement {
    const parent = collection.parentElement;
    if (parent?.matches('.library-bookmark-body, .library-marks') && getComputedStyle(parent).overflowY === 'auto') {
        return parent;
    }
    return collection;
}
