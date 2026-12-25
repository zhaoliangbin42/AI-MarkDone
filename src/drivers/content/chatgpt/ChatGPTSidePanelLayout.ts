/** Reserves page space without reparenting React-owned DOM or altering its styles. */
export class ChatGPTSidePanelLayout {
    private style: HTMLStyleElement | null = null;
    setWidth(width: number): void {
        if (width <= 0) { this.style?.remove(); this.style = null; return; }
        if (!this.style) {
            this.style = document.createElement('style');
            this.style.dataset.aimdRole = 'side-panel-layout';
            document.head.append(this.style);
        }
        const reserved = Math.min(window.innerWidth / 2, Math.max(0, width));
        // The current host uses #root; body also covers the older direct-body shell.
        // Fixed host dialogs remain viewport-owned and can still cover both columns.
        this.style.textContent = `html body { --_aimd-page-right-reserved:${reserved}px; width:calc(100% - ${reserved}px); } html body > #root, html body > #root > div.relative.flex.flex-col { max-width:100%; }`;
    }
}
