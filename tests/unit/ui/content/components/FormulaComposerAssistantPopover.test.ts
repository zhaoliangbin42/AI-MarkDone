import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FormulaComposerAssistantPopover } from '@/ui/content/components/FormulaComposerAssistantPopover';

const suggestion = {
    id: 'frac',
    label: '\\frac',
    insertText: '\\frac{$1}{$2}',
    detail: 'fraction',
    category: 'structure',
    priority: 100,
};

describe('FormulaComposerAssistantPopover', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        document.documentElement.dataset.aimdTheme = 'light';
    });

    afterEach(() => {
        document.body.innerHTML = '';
        delete document.documentElement.dataset.aimdTheme;
    });

    it('renders a theme-aware formula preview and reuses the composer suggestion row primitive', () => {
        const onSelect = vi.fn();
        const popover = new FormulaComposerAssistantPopover({ onSelect });
        popover.show({
            anchorRect: new DOMRect(100, 100, 0, 20),
            mathKind: 'inline',
            preview: {
                status: 'ready',
                asset: {
                    source: '\\frac{a}{b}',
                    displayMode: false,
                    fontSizePx: 36,
                    width: 72,
                    height: 36,
                    viewBox: '0 0 72 36',
                    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 36"><path fill="#000000" d="M0 0h1v1z"/></svg>',
                },
            },
            suggestions: [suggestion],
            selectedIndex: 0,
        });

        const shadow = popover.host.shadowRoot!;
        expect(popover.host.dataset.aimdRole).toBe('formula-composer-assistant');
        expect(shadow.querySelector('[data-role="formula-preview"] svg')).not.toBeNull();
        expect(shadow.querySelector('path')?.getAttribute('fill')).toBe('currentColor');
        expect(shadow.querySelector('[data-role="formula-suggestion"]')?.classList.contains('composer-suggestion-row')).toBe(true);
        expect(shadow.querySelector('[data-role="formula-suggestion"]')?.classList.contains('aimd-material-choice')).toBe(true);
        expect(shadow.textContent).toMatch(/\.formula-preview-header\s*\{[^}]*font-size:\s*var\(--aimd-text-sm\)/);

        shadow.querySelector<HTMLButtonElement>('[data-role="formula-suggestion"]')?.click();
        expect(onSelect).toHaveBeenCalledWith(0);
        popover.dispose();
    });

    it('shows loading and error states without stealing focus', () => {
        const input = document.createElement('textarea');
        document.body.appendChild(input);
        input.focus();
        const popover = new FormulaComposerAssistantPopover({ onSelect: vi.fn() });

        popover.show({
            anchorRect: new DOMRect(0, 0, 0, 0),
            mathKind: 'display',
            preview: { status: 'loading' },
            suggestions: [],
            selectedIndex: 0,
        });
        expect(popover.host.shadowRoot?.querySelector('[data-role="formula-preview-status"]')).not.toBeNull();
        expect(popover.host.shadowRoot?.querySelector('[data-role="formula-preview-status"]')?.getAttribute('role')).toBe('status');
        expect(document.activeElement).toBe(input);

        popover.show({
            anchorRect: new DOMRect(0, 0, 0, 0),
            mathKind: 'display',
            preview: { status: 'error' },
            suggestions: [],
            selectedIndex: 0,
        });
        expect(popover.host.shadowRoot?.querySelector('[data-state="error"]')).not.toBeNull();
        popover.dispose();
    });

    it('supports two isolated instances for mock and collision testing', () => {
        const first = new FormulaComposerAssistantPopover({ onSelect: vi.fn() });
        const second = new FormulaComposerAssistantPopover({ onSelect: vi.fn() });
        expect(first.host).not.toBe(second.host);
        expect(document.querySelectorAll('[data-aimd-role="formula-composer-assistant"]')).toHaveLength(2);
        first.dispose();
        second.dispose();
    });

    it('renders suggestions without reserving a formula preview region', () => {
        const popover = new FormulaComposerAssistantPopover({ onSelect: vi.fn() });
        popover.show({
            anchorRect: new DOMRect(100, 100, 0, 20),
            mathKind: 'inline',
            preview: null,
            suggestions: [suggestion],
            selectedIndex: 0,
        });

        const shadow = popover.host.shadowRoot!;
        expect(shadow.querySelector('[data-role="formula-preview"]')).toBeNull();
        expect(shadow.querySelector('[data-role="formula-suggestion"]')).not.toBeNull();
        popover.dispose();
    });

    it('uses an anchored Surface session without stealing composer focus and dismisses on an outside click', async () => {
        const composer = document.createElement('textarea');
        const outside = document.createElement('button');
        document.body.append(composer, outside);
        composer.focus();
        const onDismiss = vi.fn();
        const popover = new FormulaComposerAssistantPopover({
            onSelect: vi.fn(),
            onDismiss,
            getDismissRoots: () => [composer],
        });
        popover.show({
            anchorRect: new DOMRect(100, 100, 0, 20),
            mathKind: 'inline',
            preview: null,
            suggestions: [suggestion],
            selectedIndex: 0,
        });
        await Promise.resolve();

        const root = popover.host.shadowRoot!.querySelector<HTMLElement>('.formula-assistant')!;
        expect(document.activeElement).toBe(composer);
        expect(root.dataset.motionState).toBe('opening');
        expect(root.style.getPropertyValue('--_surface-motion-open-duration')).toBe('180ms');

        outside.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }));
        outside.dispatchEvent(new Event('click', { bubbles: true, composed: true }));

        expect(popover.isOpen()).toBe(false);
        expect(onDismiss).toHaveBeenCalledWith('outside');
        popover.dispose();
    });

    it('handles Escape from the composer while the anchored preview keeps composer focus', () => {
        const composer = document.createElement('textarea');
        document.body.appendChild(composer);
        composer.focus();
        const onDismiss = vi.fn();
        const popover = new FormulaComposerAssistantPopover({
            onSelect: vi.fn(),
            onDismiss,
            getDismissRoots: () => [composer],
        });
        popover.show({
            anchorRect: new DOMRect(100, 100, 0, 20),
            mathKind: 'inline',
            preview: { status: 'loading' },
            suggestions: [],
            selectedIndex: 0,
        });

        const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        composer.dispatchEvent(escape);

        expect(escape.defaultPrevented).toBe(true);
        expect(popover.isOpen()).toBe(false);
        expect(onDismiss).toHaveBeenCalledWith('escape');
        expect(document.activeElement).toBe(composer);
        popover.dispose();
    });

    it('updates an open preview without restarting the anchored enter motion', () => {
        const popover = new FormulaComposerAssistantPopover({ onSelect: vi.fn() });
        const view = {
            anchorRect: new DOMRect(100, 100, 0, 20),
            mathKind: 'inline' as const,
            preview: null,
            suggestions: [suggestion],
            selectedIndex: 0,
        };
        popover.show(view);
        const root = popover.host.shadowRoot!.querySelector<HTMLElement>('.formula-assistant')!;
        root.dataset.motionState = 'open';

        popover.show({ ...view, selectedIndex: 0 });

        expect(root.dataset.motionState).toBe('open');
        popover.dispose();
    });
});

it('keeps the formula SVG mounted while the selected suggestion changes',()=>{
 const popover=new FormulaComposerAssistantPopover({onSelect:()=>undefined});popover.show({anchorRect:new DOMRect(20,40,0,20),mathKind:'inline',preview:{status:'ready',asset:{source:'x',displayMode:false,fontSizePx:36,width:30,height:20,viewBox:'0 0 30 20',svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><path d="M0 0"/></svg>'}},suggestions:[suggestion,{...suggestion,id:'sqrt',label:'\\sqrt'}],selectedIndex:0});const shadow=document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')!.shadowRoot!;const svg=shadow.querySelector('svg')!;popover.updateSelectedIndex(1);expect(shadow.querySelector('svg')).toBe(svg);expect(shadow.querySelector('[data-index="1"]')!.getAttribute('aria-selected')).toBe('true');popover.dispose();
});
it('retains exclusive export state when a new view renders',async()=>{
 let finish!:()=>void;const onExport=vi.fn(()=>new Promise<void>(resolve=>{finish=resolve;}));const popover=new FormulaComposerAssistantPopover({onSelect:()=>undefined,onExport});const view={anchorRect:new DOMRect(20,40,0,20),mathKind:'inline' as const,preview:{status:'ready' as const,asset:{source:'x',displayMode:false,fontSizePx:36,width:30,height:20,viewBox:'0 0 30 20',svg:'<svg xmlns="http://www.w3.org/2000/svg"/>'}},suggestions:[],selectedIndex:0};popover.show(view);const shadow=document.querySelector<HTMLElement>('[data-aimd-role="formula-composer-assistant"]')!.shadowRoot!;shadow.querySelector<HTMLButtonElement>('[data-action="save_formula_svg"]')!.click();popover.show(view);expect(Array.from(shadow.querySelectorAll<HTMLButtonElement>('.formula-export-actions button')).every(button=>button.disabled)).toBe(true);expect(onExport).toHaveBeenCalledOnce();finish();await Promise.resolve();await Promise.resolve();popover.dispose();
});

describe('live formula preview stability', () => {
    const asset = {
        source: 'x', displayMode: false, fontSizePx: 36, width: 30, height: 20, viewBox: '0 0 30 20',
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><path d="M0 0"/></svg>',
    };
    const view = {
        formulaStart: 3, mathKind: 'inline' as const, anchorRect: new DOMRect(92, 350, 0, 24),
        preview: { status: 'ready' as const, asset }, suggestions: [], selectedIndex: 0,
    };
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

    it('keeps one inert, time-limited image only when the same expression is updating', () => {
        vi.useFakeTimers();
        const onExport = vi.fn();
        const popover = new FormulaComposerAssistantPopover({onSelect: vi.fn(), onExport});
        try {
            const shadow = popover.host.shadowRoot!;
            popover.show(view);
            const initial = shadow.querySelector('.formula-preview > svg')!;
            popover.show({ ...view, preview: { status: 'loading' } });
            expect(shadow.querySelector('.formula-preview > svg')).toBe(initial);
            expect(shadow.querySelector('.formula-preview')?.getAttribute('aria-busy')).toBe('true');
            shadow.querySelector<HTMLButtonElement>('.formula-export-actions button')!.click();
            expect(onExport).not.toHaveBeenCalled();
            vi.advanceTimersByTime(600);
            expect(shadow.querySelector('.formula-preview > svg')).toBeNull();
            popover.show(view);
            popover.show({ ...view, formulaStart: 34, preview: {status:'loading'} });
            expect(shadow.querySelector('.formula-preview > svg')).toBeNull();
        } finally { popover.dispose(); }
    });

    it('positions against live input geometry, stays horizontally steady, and respects the visible viewport', () => {
        vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { width: 390, height: 360, offsetTop: 25, offsetLeft: 0 }));
        const input = document.createElement('textarea');
        document.body.append(input);
        let anchor = new DOMRect(35, 228, 320, 75);
        vi.spyOn(input, 'getBoundingClientRect').mockImplementation(() => anchor);
        const popover = new FormulaComposerAssistantPopover({onSelect: vi.fn(), getDismissRoots: () => [input], getAnchorRect: () => anchor});
        try {
            popover.show({ ...view, anchorRect: anchor, suggestions: [suggestion] });
            const panel = popover.host.shadowRoot!.querySelector<HTMLElement>('.formula-assistant')!;
            const left = popover.host.style.left;
            expect(parseFloat(panel.style.maxHeight)).toBeLessThanOrEqual(228 - 25 - 16);
            expect(popover.host.dataset.placement).toBe('above');
            popover.reposition(new DOMRect(235, 228, 0, 20));
            expect(popover.host.style.left).toBe(left);
            anchor = new DOMRect(35, 43, 320, 75);
            window.dispatchEvent(new Event('resize'));
            expect(popover.host.dataset.placement).toBe('below');
            expect(parseFloat(popover.host.style.top)).toBeGreaterThan(118);
        } finally { popover.dispose(); input.remove(); }
    });

    it('keeps a keyboard-activated action focused while its export is pending and prevents duplicates', async () => {
        let finish!: () => void;
        const onExport = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
        const popover = new FormulaComposerAssistantPopover({ onSelect: vi.fn(), onExport });
        try {
            popover.show(view);
            const button = popover.host.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="copy_formula_svg"]')!;
            button.focus();
            button.click();
            expect(button.disabled).toBe(false);
            expect(button.getAttribute('aria-disabled')).toBe('true');
            button.click();
            expect(onExport).toHaveBeenCalledOnce();
            finish();
            await Promise.resolve();
            expect(button.getAttribute('aria-disabled')).not.toBe('true');
        } finally { popover.dispose(); }
    });

    it('offers a reversible fit control only for overflowing formulas, keeping the original export', () => {
        const onExport = vi.fn();
        const popover = new FormulaComposerAssistantPopover({onSelect: vi.fn(), onExport});
        try {
            popover.show(view);
            const shadow = popover.host.shadowRoot!;
            const preview = shadow.querySelector<HTMLElement>('.formula-preview')!;
            expect(shadow.querySelector('[data-action="fit-formula-preview"]')).toBeNull();
            Object.defineProperties(preview, { scrollWidth: {value: 950}, clientWidth: {value: 390} });
            popover.reposition(view.anchorRect);
            const fit = shadow.querySelector<HTMLButtonElement>('[data-action="fit-formula-preview"]')!;
            fit.click();
            expect(preview.dataset.fit).toBe('1');
            fit.click();
            expect(preview.dataset.fit).toBe('0');
            shadow.querySelector<HTMLButtonElement>('[data-action="save_formula_svg"]')!.click();
            expect(onExport).toHaveBeenCalledWith('save_svg', asset);
        } finally { popover.dispose(); }
    });

    it('names the actual image, groups export actions and omits empty controls', () => {
        const popover = new FormulaComposerAssistantPopover({onSelect: vi.fn(), onExport: vi.fn()});
        try {
            popover.show(view);
            const shadow = popover.host.shadowRoot!;
            expect(shadow.querySelector('.formula-preview > svg')?.getAttribute('aria-label')).toBe('x');
            expect([...shadow.querySelectorAll('.formula-export-actions [role=group]')].map(group => group.childElementCount)).toEqual([3,2]);
            popover.setAssetActionSettings({ copyPng:false, copySvg:false, copyMathml:false, savePng:false, saveSvg:false });
            expect(shadow.querySelector('.formula-export-actions')).toBeNull();
        } finally { popover.dispose(); }
    });
});
