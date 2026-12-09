// Match the browser's default locale and reuse one collator across comparisons.
export const compareBookmarkText = new Intl.Collator(undefined, { sensitivity: 'base' }).compare;
