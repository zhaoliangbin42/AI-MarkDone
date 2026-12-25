/** Arrow keys move focus between destinations. Enter and Space keep native button activation. */
export function moveFolderPickerFocus(event: KeyboardEvent, options: readonly HTMLButtonElement[]): void {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    const enabled = options.filter(option => !option.disabled);
    const current = enabled.findIndex(option => option === event.target);
    if (current < 0) return;
    const next = event.key === 'Home' ? 0
        : event.key === 'End' ? enabled.length - 1
        : Math.min(enabled.length - 1, Math.max(0, current + (event.key === 'ArrowDown' ? 1 : -1)));
    event.preventDefault();
    event.stopPropagation();
    enabled[next]?.focus();
}
