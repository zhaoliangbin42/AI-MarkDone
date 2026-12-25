export const ANNOTATION_PANEL_FILTERS = ['yellow', 'blue', 'red'] as const;
export type AnnotationPanelFilter = typeof ANNOTATION_PANEL_FILTERS[number];
export type AnnotationPanelPreferences = {
    version: 1;
    x: number;
    y: number;
    width: number;
    height: number;
    locked: boolean;
    mode?: 'floating' | 'docked';
    dockWidth?: number;
};
export type AnnotationPanelSession = {
    open: boolean;
    documentKey: string | null;
    filters: AnnotationPanelFilter[];
};
export type AnnotationPanelState = {
    preferences: AnnotationPanelPreferences | null;
    session: AnnotationPanelSession | null;
};
export function isAnnotationPanelPreferences(v: unknown): v is AnnotationPanelPreferences {
    if (!v || typeof v !== 'object')
        return false;
    const p = v as AnnotationPanelPreferences;
    return (p.mode === undefined || p.mode === 'floating' || p.mode === 'docked') && (p.dockWidth === undefined || (Number.isFinite(p.dockWidth) && p.dockWidth > 0 && p.dockWidth <= .5)) && p.version === 1 && typeof p.locked === 'boolean' && [p.x, p.y, p.width, p.height].every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1) && p.width > 0 && p.width <= .5 && p.height > 0;
}
export function isAnnotationPanelSession(v: unknown): v is AnnotationPanelSession {
    if (!v || typeof v !== 'object')
        return false;
    const s = v as AnnotationPanelSession;
    return typeof s.open === 'boolean' && (s.documentKey === null || (typeof s.documentKey === 'string' && s.documentKey.length <= 1024)) && Array.isArray(s.filters) && s.filters.length <= 4 && s.filters.every(f => ANNOTATION_PANEL_FILTERS.includes(f)) && new Set(s.filters).size === s.filters.length;
}
export function isAnnotationPanelState(v: unknown): v is AnnotationPanelState {
    if (!v || typeof v !== 'object')
        return false;
    const s = v as AnnotationPanelState;
    return (s.preferences === null || isAnnotationPanelPreferences(s.preferences)) && (s.session === null || isAnnotationPanelSession(s.session));
}

/** Retired note filters are removed without discarding window visibility. */
export function normalizeAnnotationPanelSession(value: unknown): AnnotationPanelSession | null {
    if (!value || typeof value !== 'object') return null;
    const raw = value as Record<string, unknown>;
    if (!Array.isArray(raw.filters) || raw.filters.length > 4) return null;
    const next = { ...raw, filters: raw.filters.filter(filter => filter !== 'notes') };
    return isAnnotationPanelSession(next) ? next : null;
}
