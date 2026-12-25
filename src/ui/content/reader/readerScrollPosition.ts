import type { ReaderItem } from '../../../services/reader/types';
import type { ReaderPanelProfile } from './ReaderPanelContracts';

export type ReaderScrollContainer = Pick<HTMLElement, 'clientHeight' | 'scrollHeight' | 'scrollTop'>;

function normalizeIdentityPart(value: string | null | undefined): string {
    return value?.trim() ?? '';
}

function clampProgress(progress: number): number {
    if (!Number.isFinite(progress)) return 0;
    return Math.max(0, Math.min(1, progress));
}

export function getReaderScrollPositionKey(item: ReaderItem, profile: ReaderPanelProfile): string {
    const stableIdentity = [
        item.meta?.assistantMessageId,
        item.meta?.messageId,
        item.meta?.roundId,
        item.meta?.branchKey,
        item.id,
    ].map(normalizeIdentityPart).find(Boolean) ?? 'unknown-item';
    const platform = normalizeIdentityPart(item.meta?.platformId) || 'unknown-platform';
    return `${profile}:${platform}:${stableIdentity}`;
}

export function readReaderScrollProgress(container: ReaderScrollContainer): number {
    const scrollableHeight = Math.max(0, container.scrollHeight - container.clientHeight);
    if (scrollableHeight <= 0) return 0;
    return clampProgress(container.scrollTop / scrollableHeight);
}

export function restoreReaderScrollProgress(
    container: ReaderScrollContainer,
    progress: number,
): boolean {
    const scrollableHeight = Math.max(0, container.scrollHeight - container.clientHeight);
    if (scrollableHeight <= 0) {
        container.scrollTop = 0;
        return false;
    }
    container.scrollTop = clampProgress(progress) * scrollableHeight;
    return true;
}

/** Keep the block at the top of the viewport when the same text reflows.
 * Measure only on layout changes. Never retain DOM nodes in the per-item history.
 */
export function captureReaderReflow(body: HTMLElement, markdown: HTMLElement): () => void {
    if (body.scrollTop <= 0 || !body.clientHeight) return () => {};
    const progress = readReaderScrollProgress(body);
    if (body.scrollHeight - body.clientHeight - body.scrollTop <= 1) {
        return () => { body.scrollTop = body.scrollHeight - body.clientHeight; };
    }

    const top = body.getBoundingClientRect().top;
    const blocks = markdown.children;
    let low = 0, high = blocks.length;
    while (low < high) {
        const mid = (low + high) >>> 1;
        if (blocks[mid]!.getBoundingClientRect().bottom <= top) low = mid + 1;
        else high = mid;
    }
    const block = blocks[low];
    const rect = block?.getBoundingClientRect();
    if (!block || !rect?.height || rect.top >= top + body.clientHeight) {
        return () => { restoreReaderScrollProgress(body, progress); };
    }
    // Preserve the gap before a paragraph, or the fraction already read within a long block.
    const offset = rect.top - top;
    return () => {
        if (!markdown.contains(block)) return;
        const next = block.getBoundingClientRect();
        const expected = offset < 0 ? offset * next.height / rect.height : offset;
        body.scrollTop += next.top - body.getBoundingClientRect().top - expected;
    };
}
