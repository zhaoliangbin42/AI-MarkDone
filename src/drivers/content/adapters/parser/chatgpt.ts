import { createKatexMarkdownParserAdapter } from './katex';
import type { MarkdownParserAdapter } from './MarkdownParserAdapter';
import { readChatGPTRichMarkerSource } from '../../chatgpt/chatgptRichContent';
import {
    isChatGPTDisplayMath,
    isChatGPTMathNode,
    readChatGPTMathSource,
} from '../../chatgpt/chatgptMathSource';

type ChatGPTMarkdownParserAdapter = MarkdownParserAdapter & {
    extractCodeBlockText?: (blockElem: HTMLElement) => string | null;
};

const baseAdapter = createKatexMarkdownParserAdapter('ChatGPT', 'ChatGPTParserAdapter');

function serializeCodeViewerNode(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) {
        return node.textContent || '';
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
        return '';
    }

    const element = node as HTMLElement;
    if (element.tagName === 'BR') return '\n';

    const childText = Array.from(element.childNodes).map((child) => serializeCodeViewerNode(child)).join('');
    if (element.classList.contains('cm-line') || element.tagName === 'DIV' || element.tagName === 'P') {
        if (element.childNodes.length === 1 && element.firstElementChild?.tagName === 'BR') return '\n';
        return `${childText}\n`;
    }

    return childText;
}

function extractCodeViewerText(blockElem: HTMLElement): string | null {
    const content =
        (blockElem.querySelector('.cm-content') as HTMLElement | null) ||
        (blockElem.querySelector('[data-lexical-editor="true"]') as HTMLElement | null);
    if (!content) return null;

    const raw = Array.from(content.childNodes).map((child) => serializeCodeViewerNode(child)).join('');
    // Each editor line adds one structural newline; preserve the line contents and blank rows.
    const normalized = raw.replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n').replace(/\n$/, '');
    return normalized || null;
}

function extractHeaderLanguage(blockElem: HTMLElement): string {
    const candidates = [
        '.cm-content[data-language]',
        '[data-code-language]',
        '[data-language]',
        '[data-lang]',
        '.sticky .cursor-default',
        '.sticky .text-sm.font-medium',
    ];

    for (const selector of candidates) {
        const el = blockElem.querySelector(selector) as HTMLElement | null;
        const value =
            el?.getAttribute('data-code-language')
            || el?.getAttribute('data-language')
            || el?.getAttribute('data-lang')
            || el?.textContent;
        const trimmed = value?.trim();
        if (trimmed && trimmed.toLowerCase() !== 'code') return trimmed.toLowerCase();
    }

    return '';
}

function firstContentElement(parent: Element): Element | null {
    for (let node = parent.firstChild; node; node = node.nextSibling) {
        if (node.nodeType === Node.ELEMENT_NODE) return node as Element;
        if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) return null;
    }
    return null;
}

export const chatgptMarkdownParserAdapter: ChatGPTMarkdownParserAdapter = {
    ...baseAdapter,
    getImageMarkdownSource: readChatGPTRichMarkerSource,
    getTaskListItemChecked(item) {
        // GFM browsers place the marker first in the item or its first paragraph.
        if (item.closest('pre, code, form, [role="form"]')) return undefined;
        const first = firstContentElement(item);
        const marker = first?.tagName === 'P' ? firstContentElement(first) : first;
        if (!marker?.matches('input[type="checkbox" i]:not([name], [form], [aria-checked="mixed"])')) return undefined;
        const checkbox = marker as HTMLInputElement;
        return checkbox.indeterminate ? undefined : checkbox.checked;
    },
    isMathNode: isChatGPTMathNode,
    isBlockMath: isChatGPTDisplayMath,
    extractLatex(mathNode: HTMLElement) {
        const latex = readChatGPTMathSource(mathNode);
        return latex ? { latex, isBlock: isChatGPTDisplayMath(mathNode) } : null;
    },
    isCodeBlockNode(node: Element): boolean {
        const element = node as HTMLElement;
        if (baseAdapter.isCodeBlockNode(node)) return true;
        if (element.matches('[data-markdown-copy="code-block"]')) return true;
        return element.tagName === 'PRE' && extractCodeViewerText(element) !== null;
    },
    getCodeLanguage(codeBlock: HTMLElement): string {
        const owner = codeBlock.matches('pre, [data-markdown-copy="code-block"]')
            ? codeBlock : codeBlock.closest<HTMLElement>('pre, [data-markdown-copy="code-block"]');
        const editorLanguage = owner?.querySelector('.cm-content[data-language]')?.getAttribute('data-language')?.trim();
        if (editorLanguage) return editorLanguage.toLowerCase();
        const legacyLanguage = baseAdapter.getCodeLanguage(codeBlock);
        if (legacyLanguage) return legacyLanguage.toLowerCase();

        if (owner instanceof HTMLElement) {
            const headerLanguage = extractHeaderLanguage(owner);
            if (headerLanguage) return headerLanguage;
        }

        return '';
    },
    extractCodeBlockText(blockElem: HTMLElement): string | null {
        if (!blockElem.matches('pre, [data-markdown-copy="code-block"]')) return null;
        return extractCodeViewerText(blockElem);
    },
};
