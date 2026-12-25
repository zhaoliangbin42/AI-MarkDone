import layoutCss from './bookmarksPanelLayout.css?inline';
import workspaceMaterials from './workspaceMaterials.css?inline';
import { getLibraryWorkspaceCss } from './libraryWorkspaceCss';
import { getPanelChromeCss } from '../../../components/styles/panelChromeCss';
import { getBookmarksWorkspaceResponsiveCss } from './bookmarksWorkspaceResponsiveCss';
import { getModalHostCss } from '../../../components/styles/modalHostCss';

export function getBookmarksPanelCss(): string {
    return `
:host {
  font-family: var(--aimd-font-family-sans);
  --_bookmarks-panel-edge-offset: var(--aimd-space-6);
  --_bookmarks-panel-edge-offset-mobile: calc(var(--aimd-space-3) + var(--aimd-space-4));
  --_bookmarks-sidebar-gap: var(--aimd-space-2);
  --_bookmarks-control-height: calc(var(--aimd-size-control-action-panel) + var(--aimd-space-2));
  --_bookmarks-inline-menu-z: var(--aimd-z-tooltip);
}
* { box-sizing: border-box; }
button,
input,
select,
textarea { font-family: inherit; font-size: inherit; line-height: inherit; color: inherit; }
button { cursor: pointer; }
${getPanelChromeCss()}

${layoutCss}
${getLibraryWorkspaceCss()}
${workspaceMaterials}
${getBookmarksWorkspaceResponsiveCss()}
${getModalHostCss()}
`;
}
