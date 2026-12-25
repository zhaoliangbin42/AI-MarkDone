export const inputEditingFields = [
    ['enterKeyNewline', 'chatgptInputEnhancementEnterLabel', 'chatgptInputEnhancementEnterDesc'],
    ['boldShortcut', 'chatgptInputEnhancementBoldLabel', 'chatgptInputEnhancementBoldDesc'],
] as const;

export const inputFormulaFields = [
    ['formulaSuggestions', 'chatgptInputEnhancementFormulaSuggestionsLabel', 'settingsInputFormulaSuggestionsDesc'],
    ['formulaPreview', 'chatgptInputEnhancementFormulaPreviewLabel', 'settingsInputFormulaPreviewDesc'],
] as const;

export const inputListFields = [
    ['enabled', 'chatgptInputEnhancementListsLabel'],
    ['ordered', 'chatgptInputEnhancementOrderedListLabel'],
    ['unordered', 'chatgptInputEnhancementUnorderedListLabel'],
] as const;
