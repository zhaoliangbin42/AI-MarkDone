const chatgptConversationBridge = 'page-bridges/chatgpt-conversation-bridge.js';
const contentRuntimeEntry = 'content-runtime.js';

const sharedNonIconWebAccessibleResources = [
    '_locales/*/messages.json',
    'history/changelog.en.md',
    'history/changelog.zh.md',
    'vendor/katex/*.css',
    'vendor/katex/fonts/*',
    'vendor/latex-workshop/formula-snippets.json',
    'export-renderer.html',
    'rich-asset-relay.html',
    contentRuntimeEntry,
    'content-features.js',
    'content-feature-chunks/*.js',
] as const;

const defaultWebAccessibleResources = [
    'icons/*.png',
    'icons/*.svg',
    ...sharedNonIconWebAccessibleResources,
    chatgptConversationBridge,
] as const;

export const extensionAssets = {
    chatgptConversationBootstrap: 'page-bridges/chatgpt-conversation-bootstrap.js',
    chatgptConversationBridge,
    contentEntry: 'content.js',
    contentRuntimeEntry,
    contentFeaturesEntry: 'content-features.js',
    exportRendererPath: 'export-renderer.html',
    richAssetRelayPath: 'rich-asset-relay.html',
    formulaSnippetCatalog: 'vendor/latex-workshop/formula-snippets.json',
    backgroundEntry: 'background.js',
    backgroundFeaturesEntry: 'background-features.js',
    popupPath: 'src/popup/popup.html',
    icons: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
    },
    disabledIcons: {
        '16': 'icons/icon16_gray.png',
        '48': 'icons/icon48_gray.png',
        '128': 'icons/icon128_gray.png',
    },
    webAccessibleResources: defaultWebAccessibleResources,
} as const;
