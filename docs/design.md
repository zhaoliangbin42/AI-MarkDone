# AI-MarkDone Design Reference

## Shared appearance and interaction (2026-12-12)

Use neutral inline controls on the host and solid surfaces in extension windows.
The fixed charcoal logo sits on white when the host, popup or workspace can be dark.
Navigation, message chips, filters and suggestions distinguish hover from a retained
selection. Text and focus use accent ink. A custom accent remains the fill of the
primary button, including pure white or black, with a contrasting label and outline.
The default is blue. Selecting a new accent recolors actions, focus rings, active
navigation, links, workspace tints and Reader controls. Reader derives accent ink
from its own canvas brightness. The document palette, semantic highlights, saved
markers, destructive actions and fixed artwork retain their individual meaning.
Switching theme or text size must preserve focus, open editors and unsent drafts.

Use the system font with a local CJK fallback. Following the hierarchy and scaling
guidance in [Apple Typography](https://developer.apple.com/design/human-interface-guidelines/typography)
and the role-based approach in [Material 3](https://developer.android.com/develop/ui/compose/designsystems/material3),
use item text for row names, medium labels for summaries and small labels for
timestamps. A section heading must remain distinguishable from the row below it.
The values in section 5 are extension CSS sizes. Check English and Chinese at
both ends of the size range. Reflow controls before compromising readable labels.

Panel owners compose `getPanelChromeCss()`, feature layout and `getModalHostCss()`
once per root. The final sheet includes field rules, modal geometry, motion, shared
materials and the flat workflow. Set `modalStyles` to `in-panel` on those
`OverlaySession` instances. Standalone modal hosts inject their own sheet.
Compact search, input and highlight surfaces consume the frame or choice rules
without requiring the entire panel sheet. A single scrim replaces full-window
blur. Reader glass stays confined to the small control groups.

The innermost open control handles keyboard events first. Tab wraps within the
active dialog. During composition, Enter and Escape belong to the input method.
Closing releases the keyboard scope before restoring focus to the connected
opener, including inside a ShadowRoot. A hidden drawer action returns to the
visible disclosure. Never focus an unrelated host control as a fallback.

## Workspace controls and preview attribution (2026-11-23)

At regular widths, Library headings and Settings search align with the window actions. At 640 CSS px or narrower, the Navigation button switches between the full-width sidebar and current content. Picking a destination or pressing Escape returns to content. Module disclosures and folder checkboxes keep navigation open. At 480 CSS px high or shorter, each Library view scrolls its filters, selection and rows together, clear of the window actions. Information pages also reserve a separate row for window actions. Button categories wrap within their container.

The ChatGPT directory keeps its short list centered and lifts longer lists only as far as needed for the bottom controls. Allow for zoom when bounding the scrollable list and expanded labels. At 420 CSS px high or shorter, the refresh and paging controls form a horizontal row. At 180 CSS px or shorter, the row shifts left to make room for the drawer tooltip. Bookmark import and export share a More disclosure. Folder moves show the current location in the tree and check the chosen destination. Repeated names include their parent path. When an ancestor hides the selected destination, show its path separately.

Expanded directory previews, expanded heading outlines, and composer completion lists can show a non-interactive “Powered by AI-MarkDone” at the trailing edge. Use caption typography and the tertiary text token. In Reader, use the reading palette's muted text color. The Prompt footer reserves space for keyboard guidance first. Hide the credit in compact viewports and in collapsed rails. Message and selection toolbars have no footer.

## Reader typography and report output (2026-10-28)

Use the book icon and title as document identity rather than an action. Initial focus goes to the title group. Mouse opening leaves it quiet and keyboard focus retains a visible cue. Align the prompt and answer text edges. Use a common 40 CSS px tool height at default scale and center the pager independently of the side groups where space permits. Leave room for resize handles. Compact variants retain accessible action names, scrollable page choices and explicit keyboard focus.


Reader uses one edge-to-edge document canvas, with neutral glass tool groups
inside it at the existing header/footer positions. The canvas continues behind
the controls; no exterior header/footer whitespace separates them from the page.
Its document corner uses the shared panel radius. Tool
groups use the shared 12px control radius and a quiet edge. Glass and document share a semantic palette defined in
`getReaderStyleVariantsCss` in the Markdown theme owner. `readerStyle.css`
consumes `--_reader-glass`, ink, muted, rule, hover, selected and accent variables;
it owns geometry and blur, never a second theme color table or runtime luminance
guessing. Base color values remain in Reference -> System -> Public tokens.
Blur has an opaque material fallback. Hit targets, button order, shortcuts,
scroll ownership, panel sizing and overlay lifecycles remain unchanged. The
protected body scroll viewport and edge fade keep text and anchors clear of the
controls. Container queries handle half-width panels. The expanded pager stays
anchored to the full footer, not to a filtered toolbar containing block.

Reader settings retains the original three IDs and adds three:

| Stored value | Chinese label | English label / reference |
| --- | --- | --- |
| modern | 清白 | GitHub Light |
| book | 纸页 | Solarized Light |
| document | 墨夜 | GitHub Dark |
| solarized-dark | 青墨 | Solarized Dark |
| nord | 极地 | Nord |
| dracula | 暗紫 | Dracula |

The canvas, glass, text, code and rules retain each reading style. Modern and
Book use the day accent for links, outline, focus and pager selection. Document,
Solarized Dark, Nord and Dracula use the night accent for those same controls.
Other workspace dialogs retain their app theme. Light/dark color-scheme and
highlight blending belong to each theme's CSS contract. Paper uses local serif
fonts; the remaining themes use document typography. Nord and Dracula retain
distinct code hues, with supporting text adjusted for reading contrast. No web
fonts, remote stylesheets or content transformations are added. All source
credits and MIT notices live in THIRD_PARTY_NOTICES.md.

Style changes keep the existing attribute-based update,
setting values, persistence and annotation geometry contract.

PDF has its own formal report layout, independent of Reader style. It retains
the shared content/selection and isolated print-frame contracts. A compact
serif document title and metadata introduce the first message on the same page;
subsequent messages flow naturally instead of forcing short replies onto a new page. Prompts use a neutral rule, not an
accent card. Body text is 10.5pt; code, tables, headings and print spacing have
separate hierarchy. Table headers repeat, long code wraps, and headings stay
with following content. Print output stays light with or without background
printing. Paper size remains a native print choice; A4 and Letter are checked.
The previous legacy raw PDF spacing exceptions are removed in favor of private
print rhythm tokens. Screen styles do not leak to PNG or Markdown exports.


## Reader navigation and output choices (2026-10-28)

Reader's footer has an editable message number and total. Enter commits an
in-range integer; Escape or invalid Enter restores the current number. IME
composition never navigates. When the dot strip has omitted pages, hovering or
focusing it opens a bounded, scrollable grid of all obtained messages. Grid nodes
reuse the dot preview and jump path; the current message remains marked. Keep a
400 ms hover handoff, focus access, first-Escape dismissal and teardown cleanup.
The grid is created on demand and uses the panel's available height. A fixed
header names All messages and shows the current position; only the grid scrolls.
The active number uses the accent fill and its paired foreground token. Numeric
entry remains reachable on narrow layouts.

Reader settings includes Show images in replies, on by default to retain the
existing rich-content presentation. Off renders descriptive text without acquiring
assets; toggling cancels and releases the previous lease. This covers captured
inline reply images and charts in both Reader runtimes. User attachments lack the
same source sidecar and are not newly supported by this preference.

Directory's optional reply preview is off by default. With it on, label Prompt
and AI reply separately and set content through text nodes. The existing
200–2000 character preference applies to each part. Bound preview width by 65%
of the viewport and the actual space beside the rail; never clamp the popup on
top of the rail. Retain the existing hover handoff and below-560px hidden contract.
Long previews own their scrolling. Selection color swatches use the smaller
shared spacing token while retaining their labels and focus indicators.

Save Messages keeps message selection, Format and Save in its primary flow.
A native Advanced options disclosure below Format starts closed on every open.
Preserve disclosure state during selection, format, locale and progress updates;
closing it does not reset values. Show a quiet Customized indicator when the
current format's options differ from their initial values. Markdown and ZIP
expose links, five formula-source formats and code inclusion inside this disclosure. Plain Markdown
also offers available original image links; descriptive placeholders remain its
default. Local/temporary image URLs are never exported as permanent links. ZIP
is the offline-image option. PDF, PNG and ZIP always expose Include images /
Use text placeholders, so changing the selected messages does not remove the
choice. These are dialog-local overrides initialized from shared settings;
reopening restores those defaults. The save footer stays reachable while the
body scrolls; the message-selection area is flat and the advanced group owns no
additional scroll container. Global copy and content preferences are unchanged by these choices.


## ChatGPT page width (2026-10-20)

Settings → Appearance & layout uses the font-size stepper appearance for page
width: minus, an editable numeric percentage, and plus. Use 50–500 in 25-point
steps; 100 restores the official layout. Enter or leaving the field commits a
bounded, rounded value; Escape and empty/invalid input restore the saved value.
Disable the corresponding button at each limit and keep numeric entry usable
with keyboard and IME. Reuse the existing grouped row and stepper materials.

## Flat workflow surfaces (2026-10-18)

Start with the user's task, rather than displaying every available control:

| Task | Default surface | Available on demand |
| --- | --- | --- |
| Write an annotation | Short source excerpt, annotation input, Save and Close | Full source, window tools, discard and delete |
| Find an annotation | Scope, search and annotation text; all history grouped by conversation | Bulk management; ChatGPT annotations are saved in the local Library |
| Edit a Prompt | Name and content, Cancel and Save | Trigger text and cursor placeholder |
| Manage Prompts | Search, New, readable rows and Insert; row body opens editing | Enable and delete through each row's actions; existing order is retained and new Prompts append |
| Save a bookmark | Prefilled title, selected folder and Save | Folder tree and folder creation; expand automatically when selection is unavailable |
| Send | Editable existing draft, Send and Close | Existing annotation insertion and resize controls |
| Adjust reading | Font size, content width, outline and code display | Open mode, annotation/output rules, Prompt/template editing and notices |

Use native disclosure controls for secondary tasks and preserve their open state
during in-place updates. Avoid wrapping each editor field in its own card.
Annotation copying uses one window to select annotations, optionally add a
Prompt, and preview/copy the result. Every open starts with no annotations
selected and no Prompt. Copy requires at least one selected annotation; an empty
Prompt library does not block copying. Keep the current-message scope, complete
source Markdown, saved template and output ordering. Revalidate the source scope
and selected record IDs before copying. The same window keeps a primary Copy
selected action and a secondary Delete selected action, both showing the current
selection count. Copy preserves the open window and selection. Delete requires
confirmation and uses the displayed record versions; changed records stay for
review. While confirmation/deletion is pending, lock the selection and protect
the parent window from nested-modal dismissal. Remove successful or already
absent rows, retain failed selections with refreshed content, and keep the window
open for the next batch. The composer annotation manager keeps Insert and Delete visible on each current
row. The footer acts on checked rows, or all visible results if none are checked.
Changing scope or search clears selection. Delete expands in place to Confirm delete. A second click at the original
position confirms immediately. Escape or another interaction cancels. Bulk actions
show the affected count and use the same two-click protection. Combined deletion follows a verified draft write and
only removes matching versions. The All tab lets users expand notes from other
conversations without modifying them. The composer annotation window can be moved by its header and
resized from its corner within the viewport; reopening during the same page
session restores its adjusted position and size, clamped to the current viewport.
A new page session uses the anchored defaults. Prompt manager row bodies still edit; a separate Insert action writes at the
saved composer selection. If the draft changed while the manager was open,
append without replacing stale selected text. Inserting never deletes a Prompt;
the separate Delete action is the only way to remove it.
Place the explicit Insert button on the right of each row, with More actions
below it and a two-line content preview on the left. Keep trigger text visually
secondary. Disable insertion when no composer is available and suppress duplicate actions
while a write is pending. Custom templates, Prompt position and editor window controls remain.

The approved Settings and Save Messages presentation now extends to annotation
editing, Page/Reader annotation management, annotation copying and templates,
Prompt management/editing/completion, bookmark saving and folder selection,
sending, Reader settings, Prompt pickers, formula previews and shared modal
notices. Existing Settings and Library information architecture stays intact.

`components/styles/flatWorkflowCss.ts` is the shared opt-in appearance profile:
owners add `flat-workflow` and compose `getFlatWorkflowCss()` after the base
surface material. It uses existing public tokens, flat fields and controls,
neutral grouped sections, restrained row separators and clear primary actions.
Inset/raised control shadows and recessed segmented trays do not belong to this
profile. Floating outer surfaces keep their existing elevation and geometry.
Low-specificity structural classes let each owner retain its scrolling, layout
and responsive contract even when several component styles share a ShadowRoot.
Validation errors, keyboard focus, disabled states, locale and theme remain visible.
The profile does not own content, persistence, selection, navigation or dismissal.

## Keyboard shortcut settings (2026-10-19)

Settings → Buttons & shortcuts retains the existing category and adds Buttons / Keyboard shortcuts tabs. Keep the flat grouped Settings rows, restrained separators, tokenized keycaps, clear focus rings and responsive stacking. The keyboard view owns an isolated ShadowRoot with the same appearance snapshot; the workspace body remains the scroll owner. The production-component fixture is `mocks/components/keyboard-settings`; the earlier `keyboard-settings-prototype` remains a design reference.

Group commands by Selection, Reading and messages, and Input and prompts. Each row shows its command, scope, keycaps, disable/enable and reset. Search includes names, scopes and combinations. Clicking keycaps expands one inline recorder and focuses its capture area. Show modifier progress, retain the first non-modifier key, and confirm only after release. Esc cancels, Tab leaves recording, and IME composition cannot become a binding. Closing or changing categories clears the transient recorder. While persistence is pending, disable repeated actions; a failed write must keep the previous binding and candidate. A disconnected runtime pauses capture and uses the existing Settings Retry action; successful recovery makes the retained candidate editable again.

Use mnemonic letters: B/Y/R for blue/yellow/red, H for Highlight, N for Note and P for Prompt. macOS uses actual Control+Shift; Windows/Linux use Shift+letter only for a valid non-editable body selection and Alt+Shift+P in the composer. Copy keeps Command+Shift+C on macOS and Ctrl+Shift+C elsewhere. Previous/Next keep bare Left/Right, and Prompt library starts unassigned. Existing custom bindings, empty bindings and disabled choices retain priority over new defaults. Bindings use physical `code`, independent of layout-generated characters. [Product capabilities](FEATURES.md) owns the complete default and migration contract.

Keep clear, disable and reset distinct. Clear creates an empty binding; disable preserves the combination; reset restores the catalog default, including an empty default. Re-enabling and single-command reset check conflicts before mutation. An inline conflict message names the overlapping commands and offers one Replace and save action; that acknowledged save also disables the conflicting bindings while retaining their combinations. Known reserved keys block saving. Label a successful check as no conflict within the extension, without claiming complete detection of external key use.

The shortcut master switch and backslash automatic-suggestion switch are independent. Disabling shortcuts preserves their bindings; manual prompt-opening shortcuts remain available when only automatic suggestions are off. Restore all defaults requires an inline confirmation and restores shortcut defaults and the shortcut master only. The automatic-suggestion switch retains its own setting. Do not duplicate the input settings preference or replace the Prompt editor's native candidate controls.

Manual candidates open next to the current caret, preferably above it. Flip below or shrink the internally scrolling list when space is limited, without covering the caret or exceeding the visual viewport. Follow composer scrolling, including external Reader composers in Shadow DOM. Keep input focus and draft text on Escape. Manual filtering includes enabled Prompt titles and triggers; empty and failed results stay visible with an actionable library entry. Selection changes via Up/Down update rows in place and scroll only the candidate list.

## Message export layout (2026-10-16)

Save Messages follows Settings' flat grouped rows and reuses its inline select
control for format and rich-content preferences. Message selection and its bulk
actions stay together above the output options. Avoid recessed segmented trays,
two-column format tiles, and inset or raised shadows on this dialog's controls;
its scoped flat treatment leaves other surfaces' shared materials unchanged.
The body remains the sole scroll owner, with the primary save action in the footer.

## Compact page controls and inline guidance (2026-10-14)

The lower-right page-control family uses 24px buttons and 16px glyphs, derived
from existing tokens in `pageControlsCss.ts`. Runtime and both Buttons settings
previews consume that same CSS; previews must not override sizes or button chrome.
Drawer expansion, pins, tooltips and focus behavior keep their existing contracts.
Enter-to-newline shows the same localized native Keyboard-settings guidance
beneath the option in Settings and the page popover. The note is plain supporting
text associated with the checkbox: open the lower-left avatar, Settings → Keyboard,
change Send message to Cmd/Ctrl+Enter, and optionally disable the extension feature.
It adds no modal or change to keyboard behavior.

## Rich-content output controls (2026-10-08)

Save Messages uses the existing modal, token system and selection contract.
Formats are Markdown, Markdown offline bundle (ZIP), PDF and PNG. The October 28
format-specific choices above extend this layout. PDF/PNG/ZIP expose Include
images (default) / Use text placeholders regardless of the current selection. Do not expose capture
channels, SVG/foreignObject details or per-block technical choices in this flow.
Preparation keeps selection fixed, offers cancellation and overall progress;
PNG additionally retains detailed rendering progress. Native PDF preview opens
only after preparation. A degraded success reports included/placeholder counts
without requesting an additional confirmation. Plain-message controls stay compact.
The real-component evidence surface is `mocks/components/message-export`.

PDF **Preview & edit** uses the same modal session as Save Messages. The left
pane uses a native Markdown editor with grouped formatting, formula and insert
tools. The right pane shows the selected PDF theme, paper size and margins.
Drag the desktop divider or use its arrow keys to adjust the pane widths. At
narrow widths the panes stack, and the formatting toolbar scrolls horizontally
in tight windows. Closing the browser print preview returns to the draft. The real-component evidence surface is `mocks/components/pdf-export-editor`.

This document is the single source of truth for AI-MarkDone product UI design, style-system rules, and visual governance. It replaces the previous split style and token references.

Runtime token values live in `src/style/reference-tokens.ts`, `src/style/system-tokens.ts`, and `src/style/public-tokens.ts`; `src/style/tokens.ts` composes those layers for callers. This document defines what those values mean, how they may be used, and how future UI work should be judged.

## Library and Settings layout decisions — 2026-09-12

The [original plan](plans/2026-09-11-chatgpt-library-settings.md) established a shared Library for bookmarks, annotations and highlights, searchable Settings and separate Input Enhancement configuration. Its raised and recessed controls have since been superseded. Blue, yellow and red still identify saved highlight choices.

Owner clarification on 2026-09-12: keep this redesign limited to discussed capabilities. Do not add highlight-to-annotation conversion, reattachment workflows, waiting-for-source labels, or a location-maintenance queue. Annotations and highlights save their source page and offer a simple “Open original page” action; precise scrolling is best effort. Settings use categories and search without adding pinning, modified-only views, or new persistence toggles in this proposal. Remove decorative slogans and repeated defensive copy. Functional SVG redesign covers only the library, settings, and lower-right drawer; familiar pictograms should distinguish bookmarks, annotations, the highlighter, and Prompts. The implemented icon family uses a 24-unit canvas, rounded 1.75-unit strokes, and semantic color inheritance.

Latest owner clarification: the left sidebar has two persistent headers, Library above Settings, with one section expanded at a time. Library reveals Bookmarks, Annotations, Highlights, and bookmark folders, pushing Settings to the bottom. Selecting Settings collapses Library to its header and moves Settings upward to reveal its categories; returning to Library reverses the movement. Preserve each module's selected location. The prototype uses a 360 ms grid-track transition and a subtle content entrance, with reduced-motion support and inactive navigation excluded from keyboard focus. Keep the sidebar mounted so movement is continuous rather than reconstructing it on each switch. Keep a single rounded list on the right, with a clear heading and search; do not duplicate collection navigation, the folder picker, or settings categories there. Omit the combined All view, layout alternatives, and persistent action-heavy toolbars. Render a bounded page of summaries. Activating a message bookmark opens the existing Reader preview; page bookmarks retain direct navigation. Show bookmark actions inline as compact themed icon buttons instead of hiding them in More or a bookmark detail overlay. Keep annotation and highlight details record-scoped, expose conversation actions directly, and keep selection controls compact and in-flow. Use spacing, typography, subtle surface separation, and rounded active states for hierarchy. Keep elevation on outer surfaces and avoid per-row blur/shadows or idle animation. The interface change preserves existing bookmark and mark storage and operation contracts.

## 1. Product Feel

AI-MarkDone is a browser-extension work surface for reading, bookmarking, exporting, and navigating LLM conversations. The interface should feel quiet, precise, and dependable inside third-party pages.

The current brand mark is the charcoal “M” with a teal bookmark cutout. Its cropped transparent master is `public/icons/brand-logo.png`; square icon variants fit the same artwork onto a transparent square canvas without adding a background or outline. Runtime brand placements should use `createBrandIcon()` or the registered icon assets rather than drawing a separate logo from feature pictograms. Keep the brand mark’s fixed artwork colors separate from the user-selectable UI accent tokens.

The product should avoid decorative weight. It should make long-form reading and repeated operational actions feel stable, clear, and low-interruption.

## 2. Design Principles

### 2.1 Stability Before Decoration

- Third-party pages remain the host environment; AI-MarkDone UI must not visually fight the host page.
- Shadow DOM surfaces must render reliably before richer styling is added.
- Motion, color, and elevation are functional signals, not decoration.

### 2.2 Tokens Before Values

- Shipped UI must use `--aimd-*` tokens for color, spacing, radius, shadow, typography, z-index, and motion.
- Component CSS must not hardcode product colors, spacing scale values, radii, shadows, or z-index values.
- Raw values are allowed only in token source files, geometry math, external adapter boundaries, and test fixtures that assert token output.

### 2.3 One Visual Language

- Reader panel, bookmarks panel, settings, toolbar, dialogs, popovers, and hover portals share the same design language.
- Shared chrome primitives should own repeated panel, dialog, popover, button, input, row, and icon-button behavior.
- A caller should choose a semantic variant or surface profile, not pass low-level style flags.

### 2.4 Minimal Palette

- The system uses one brand accent, one neutral scale, and a small set of semantic state colors.
- A multi-color treatment is only allowed when it represents a specific product state. The current approved exception is the ChatGPT directory bookmark marker, exposed through `--aimd-bookmark-marker-gradient` plus the semantic `--aimd-shadow-bookmark-marker*` rings.
- New accent families require a product reason and design review.
- Avoid multi-accent decoration, one-off gradients, and page-themed palettes.

### 2.5 Shadow DOM First

- Page UI is isolated in Shadow DOM.
- Style injection must work in Chrome-like and Firefox-like extension environments.
- Every shared style path must have a root-scoped fallback when constructable stylesheets are unavailable or partially implemented.

### 2.6 Mock-First Validation

- New or materially changed UI modules need a mock-first visual surface before runtime integration when practical.
- Mock pages should use the real components, real token injection, and real Shadow DOM.
- Validate light/dark themes, dense and empty states, long text, overflow, focus, hover, keyboard paths, and two independent instances.

## 3. UI Surface Architecture

A Surface is a user-visible work area with one entry, one lifecycle owner, one DOM scope, and one responsive contract. A Surface family owns repeated product semantics. Shared chrome owns presentation and interaction mechanics, but never feature data, settings persistence, platform selectors, or host geometry.

The named Surface profiles are:

| Profile | Intended use | Lifecycle expectation |
|:--|:--|:--|
| `panel` | Persistent Reader or Bookmarks workspace | Own header/body/footer, one scroll owner, resize/fullscreen rules, focus entry, and deterministic teardown |
| `modal` | Focused decision or blocking task | Own backdrop, focus containment and return, Escape policy, scroll lock, and close motion |
| `anchored` | Contextual popover, preview, suggestion list, or hover action | Own anchor measurement, flip/clamp, visual-viewport collision, outside-click/Escape policy, and anchor-loss fallback |
| `inline` | Compact controls integrated into a host layout | Preserve host geometry and interaction; no global focus trap or page scroll ownership |

Extension documents such as the unsupported-page popup are documented exceptions. They use the same generated public tokens and shared materials but own their document lifecycle instead of a Surface session.

### 3.1 Complete Surface Catalog

The catalog is normative for visual and interaction ownership. Appearance means theme plus approved global overrides. Locale means both initial translation and live locale refresh where the runtime supports it. The evidence column names the tracked real-module fixture; “family coverage” means the fixture opens the production child Surface through its owning family rather than redrawing it. `tests/support/uiSurfaceCoverage.ts` is the executable mirror of that distinction.

| Surface / user entry | Owner / DOM scope / profile | Appearance | Locale | Focus, dismissal, motion | Overflow and responsive contract | Visual evidence owner |
|:--|:--|:--|:--|:--|:--|:--|
| Per-message toolbar; appears in the official message action row | Message Toolbar family; ShadowRoot; `inline` | Shared snapshot; toolbar family tokens | Live refresh required | Roving/normal button focus; host removal destroys; compact feedback only | Must not move or wrap the host action row; controls retain stable hit targets during hydration and viewport resize | `mocks/components/host-integrated-controls` |
| Toolbar hover action and task progress; opened from a toolbar action | Message Toolbar family; page portal/ShadowRoot; `anchored` | Same snapshot as owning toolbar | Live refresh required | Hover/focus bridge; hover action closes on the established outside-pointer/resize/scroll boundary; task progress owns cancellation | Flip/clamp to visual viewport; progress content must not resize the toolbar | `mocks/components/host-integrated-controls` (family coverage) |
| Lower-right page-control cluster; fixed ChatGPT page entry | Page Controls family; documented light-DOM host; `inline` | Page appearance scope | Live refresh required | Button focus; no focus trap; each transient child owns dismissal | No wrapping; at `<=560px` use compact icon-only controls with tooltip and `aria-label`; never obscure the composer | `mocks/components/host-integrated-controls` (family coverage) |
| ChatGPT directory rail and prompt preview; page navigation entry | Directory family; rail ShadowRoot plus contextual preview; `inline` + `anchored` | Shared snapshot | Live refresh required | Rail buttons remain keyboard reachable; preview closes on anchor loss/Escape/outside click; Export reuses the Message Toolbar action | Both modes use the shared preview and configured 200–2000 character limit. Expanded retains the compact or hidden viewport fallback. Grouped uses a single panel with Back when its list and preview cannot fit side by side. | `mocks/components/host-integrated-controls` (family coverage) |
| Button configuration and previews; Settings → Buttons & shortcuts → Buttons | Settings family; nested ShadowRoot; `inline` | Shared snapshot | Live refresh required | Acknowledged row writes; primary-action Pin disabled while its button is off; preview actions have no side effects | Five groups; Directory has rows only; other groups have local previews; container-responsive navigation | `mocks/components/buttons-settings` |
| Keyboard shortcuts; Settings → Buttons & shortcuts → Keyboard shortcuts | Settings family; nested ShadowRoot; `inline` | Shared snapshot | Live refresh required | Scoped command recording; IME/Esc/Tab lifecycle; atomic conflict replacement; pending lock, failure retention and existing runtime retry | Flat grouped rows; inline recorder/confirmation; command and combination search; narrow rows stack | `mocks/components/keyboard-settings` |
| Settings JSON export/import/recovery; Settings → Data | Settings family; nested ShadowRoot; `inline` | Shared snapshot | Live refresh required | Export notice; diff/category selection; explicit apply or cancel; operation buttons disabled while pending | Wrapped actions; bounded change-list scrolling | `mocks/components/buttons-settings` (family coverage) |
| Input enhancement settings and syntax guide | Settings family; shared ShadowRoot and modal host | Shared snapshot | Live refresh required | Settings category/search focus; guide uses ModalHost | Existing controls remain directly editable across categories | `mocks/components/bookmarks-workspace` |
| Formula composer assistant; active formula caret | Composer family; ShadowRoot portal; `anchored` | Shared snapshot | Live refresh required | Keyboard selection precedes composer Enter handling; Escape closes without changing source | Follow caret when measurable, otherwise anchor to composer; preview/suggestion areas own internal max height | `mocks/components/formula-composer-assistant` |
| Prompt autocomplete suggestion list; `\` token in a supported composer | Prompt family; page portal; `anchored` | Shared snapshot | Live refresh required | Arrow/Enter/Tab/Escape contract; selection returns focus/caret; anchor loss closes | Caret anchored with composer fallback; no viewport overflow or overlap with the input’s critical controls | `mocks/components/prompt-family` |
| Prompt manager; page controls, Settings, Reader, or detached Reader entry | Prompt family; draggable ShadowRoot portal; `anchored` | Shared snapshot | Live refresh required | Dialog-like initial focus and Escape; outside-click policy is explicit; drag and item reorder remain isolated | Clamp after drag and viewport changes; body is the only scroll owner; footer remains reachable at short heights | `mocks/components/prompt-family` (family coverage) |
| Formula asset hover actions and formula settings; formula hover/settings entry | Formula Asset family; page portal/ShadowRoot; `anchored` | Shared snapshot | Live refresh required | Hover actions use the established outside-pointer/resize/scroll bridge; settings owns its dialog Escape policy; action-pending states | Clamp to viewport; settings owns internal scrolling; never cover the source formula when an alternate side is available | `mocks/components/formula-asset-actions` |
| In-page Reader; per-message toolbar, bookmark preview, or workflow entry | Reader family; overlay ShadowRoot; `panel` | Shared snapshot plus Reader-scoped content state | Live refresh required | Focus entry/return, Escape policy, resize lifecycle, deterministic scroll-lock cleanup | Header/footer remain stable and body owns scroll; at `<=900px` auxiliary rails overlay or hide, at `<=560px` use one column; sticky content stays inside viewport | `mocks/components/reader-panel` and `mocks/components/reader-comments` |
| Separate reader extension page; lower-right Separate reader entry | Reader family; extension page plus Reader ShadowRoot; `panel` | Current appearance settings plus Reader-scoped content state | Live refresh required | Same Reader focus/navigation contract; page close owns teardown | Full viewport by default; use the same short-height and narrow-width rules as in-page Reader | `mocks/components/reader-panel` (family coverage) |
| Reader settings, annotations, annotation list/export, template editor, Prompt picker, and Send popover; Reader header/body actions | Reader family; modal or ShadowRoot portal; `modal` / `anchored` | Same snapshot as Reader | Live refresh required | Named modal/anchored lifecycle; focus returns to originating Reader control; close never mutates content implicitly | One internal body scroll owner; header/footer/actions remain reachable at `320px` width and `568px` height | `mocks/components/reader-comments` plus Reader panel transient states |
| Reader annotation manager; Reader header annotation entry | Reader family; shared overlay ShadowRoot; `modal` | Same Reader appearance snapshot | Live refresh required | Reuses `ModalHost` focus entry/return, Escape and close motion; deletion confirmation is a nested shared modal state | Single-column list; header and scope/search controls remain visible while the list scrolls; at `<=560px` controls stack; rows remain readable at 200% zoom | `mocks/components/reader-comments` direct real-component fixture plus Reader header trigger test |
| Bookmarks workspace, tree, preview, and primary tabs; extension action or page-control entry | Bookmarks family; overlay ShadowRoot; `panel` | Shared snapshot | Live refresh required | Focus entry/return, Escape policy, stable selection and inline editing focus | Workspace owns scrolling. Viewport profiles at 980, 760, 720, 560 and 480px adjust the chrome. Settings rows also adapt at container widths of 720 and 560px. Message bookmarks open the Reader preview, page bookmarks navigate directly, bookmark actions remain compact and inline, and mark selection controls stay in-flow | `mocks/components/bookmarks-workspace` |
| Feature overview; Settings information group | Bookmarks/Settings family; panel body; `inline` | Shared snapshot | Live refresh required | Search, group jump and related-setting navigation remain keyboard reachable; empty results offer a clear reset | Each group owns one semantic two-column table, with one feature per row: actual function name on the left and its purpose on the right, followed by a concise semantic entry; narrow layouts preserve that reading order without clipping, with panel-owned body scrolling | `mocks/components/bookmarks-workspace` (family coverage) |
| Settings, data management, Cloud Backup, formula settings, and information tabs; Bookmarks tab entry | Bookmarks/Settings family; panel body plus local anchored surfaces | Shared snapshot; settings values do not style controls directly | Live refresh required | Form focus order, pending/disabled/error states; local popovers return focus | Labels/help text keep intrinsic height; panel body scrolls; at narrow widths rows stack and destructive actions remain separated | `mocks/components/bookmarks-workspace` (family coverage) |
| Bookmark Save dialog; toolbar/page bookmark action | Save family; shared overlay ShadowRoot; `modal` | Shared snapshot | Live refresh required | Initial field focus, Escape/cancel, pending lock, focus return | Dialog body scrolls when needed; actions remain visible at narrow width/short height | `mocks/components/workflow-dialogs` |
| Save Messages dialog; toolbar action | Export/Save family; shared overlay ShadowRoot; `modal` | Shared snapshot | Live refresh required | Selection keyboard flow, Escape/cancel, pending/progress/error, focus return | Selection body owns scroll; footer remains visible; long titles truncate without hiding selection state | `mocks/components/message-export` |
| Send popover; Reader or detached Reader send action | Sending family; anchored ShadowRoot | Shared snapshot | Live refresh required | Draft focus, pending send blocks duplicates, focus returns | Text area and body share one declared scroll strategy; actions remain reachable under virtual keyboard/short viewport | `mocks/components/workflow-dialogs` |
| Shared notices, confirm/prompt dialogs, changelog notice, and import review; workflow-owned trigger | Overlay family; shared ShadowRoot; `modal` | Shared snapshot | Live refresh required | Modal focus containment/return, Escape policy, backdrop, scroll lock, reduced motion | Centered with viewport gutters; body becomes the sole scroll owner; no dialog may exceed the visual viewport | `mocks/components/overlay-host` |
| Tooltip and toast feedback; control hover/focus or operation result | Feedback family; page feedback layer or owning ShadowRoot preview | Shared snapshot | Live refresh required | Tooltip follows hover/focus and is non-interactive unless declared; toast never captures focus | Clamp to viewport; tooltip must not be clipped by host controls; toast must not block page interaction | `mocks/components/host-integrated-controls` (family coverage) |
| Unsupported-page popup; extension toolbar icon on an unsupported page | Popup document; extension document exception | Build-generated page tokens and shared material CSS | Locale and saved appearance at document load | Normal document focus; no overlay lifecycle | Remains usable at `320px`; content wraps without horizontal overflow | `mocks/components/unsupported-popup` |

Hidden export-renderer and formula-renderer documents are rendering infrastructure, not product Surfaces. Their visual output contracts belong to export testing and must not be changed as part of UI chrome convergence.

### 3.2 Catalog Governance

- Every new user-visible Surface must enter this catalog in the same change that introduces it.
- One Surface has one lifecycle owner. Feature controllers may supply data and callbacks, but must not independently recreate theme, locale, focus, dismissal, motion, or viewport logic.
- A real user-facing trigger test is required for every modal, popover, overlay, panel, and shared primitive regression path.
- Visual evidence must instantiate the real Module, real token injection, and real Shadow DOM. Concept labs may explore alternatives but cannot satisfy a Surface’s required evidence.
- The executable coverage manifest in `tests/support/uiSurfaceCoverage.ts` must mirror this catalog and remains test-only; this document is the semantic authority.

### 3.3 Reader Annotation Manager Contract (v1 shipped)

- The manager remains inside the Reader family and reuses `ModalHost`; it is not a second workspace or a standalone notes page.
- The modal has two scopes: `current conversation` and `all annotations`. All annotations are grouped by conversation; there is no alternate timeline view.
- Search matches conversation title, selected quote, and user annotation. It does not create a server-side or persistent search index.
- The source excerpt keeps up to 50 characters at both ends and uses a single ellipsis for omitted middle content.
- Bulk edit is a light selection mode: users can select all visible rows and confirm one batch deletion; individual deletion remains available outside that mode.
- Current-conversation rows follow canonical response order and source position. All-annotation groups follow conversation recency, then source order.
- Rows use neutral structure, clear tokenized separators, a restrained quote accent, two-line text truncation, visible focus, and a permanently reachable delete action. Bulk edit adds row selection and select-all without introducing nested cards, decorative gradients, color tags, or raw character offsets.
- Empty, loading, failure, pending, and unanchored states are explicit. A failed anchor remains visible and never looks deleted.
- The list opens even when the current conversation has no annotations, so the user can switch to the all scope. Existing Copy annotations and sending surfaces retain their separate contracts.
- Saved ChatGPT annotations with a valid document identity persist locally. The legacy `reader.persistAnnotations` value normalizes to true. No switch is shown. See [Features](FEATURES.md).
- The visual fixture must mount the production manager with real tokens and cover dense multi-conversation data, long Chinese/English text, empty state, unanchored state, deletion confirmation, narrow width, dark mode, and 200% zoom. A Reader header trigger test must enter the manager through the real user path.

### 3.4 Annotation editor

- The shared Page/Reader annotation editor is nonmodal: outside clicks neither close it nor pull focus back from reading. Its textarea has a visible boundary and keyboard focus treatment; icon controls have localized action names.
- Header drag, minimize and expand preserve input while the editor stays open. Dragged placement stops following the selection and clamps against the owning container and visual viewport after resize/scroll. At narrow widths and short heights, only the editor body scrolls; Save and its status remain reachable.
- Close/Escape discard unsaved edits, following the maintainer's 2026-10-13 decision. Discard edits and Delete annotation have explicit confirmation states, and pending destructive actions lock conflicting editing/saving. IME composition cannot trigger Escape dismissal or shortcut submission.
- Typing, blur, closing and page exit do not save or restore drafts. Choose Save (or the configured save shortcut) to submit an annotation. A failed save preserves text for retry; saved ChatGPT records follow the local persistence contract in [Features](FEATURES.md). Legacy draft helpers/protocols have no editor entrypoint and existing legacy storage is not proactively deleted.
- Target changes close the original editor instead of attaching its writing to a different selection. Closing and reopening does not restore unsaved text.
- Both locales use the writing authority in [WRITING.md](WRITING.md). The production reader-comments fixture covers selection-triggered editing, outside reading, drag/collapse/expand, close/reopen recovery, responsive layouts and both themes.

## 4. Color Tokens

The color system should be small enough to remember and broad enough to cover all shipped UI.

| Family | Token Intent | Rules |
|:--|:--|:--|
| Neutral canvas | Host-adjacent background and page overlay base | Keep content neutral. Use only the shared surface, sidebar and divider tints in section 4.1. |
| Neutral surface | Cards, rows, controls, elevated surface body | Use subtle contrast between nested surfaces; avoid card-inside-card compositions. |
| Text | Primary, secondary, muted, inverse | Text color must come from semantic text tokens only. |
| Border | Subtle, default, strong | Borders express structure. Do not use color accents as borders unless the component is selected or in an error state. |
| Accent | Brand accent, hover, pressed, soft, on-accent | Use for primary actions, active navigation, focus highlights, and selected states. |
| State | Success, warning, danger, info if needed | State colors must map to user feedback or destructive/exceptional actions. |
| Bookmark marker | Rainbow saved-state marker | Only for compact ChatGPT directory markers that need to distinguish saved messages from active/hover states. Do not reuse as decoration. |
| Focus | Focus ring and focus shadow | Focus indicators must remain visible in light and dark themes. |
| Overlay | Scrim/backdrop and portal shadows | Must remain readable over third-party pages. |

Rules:

- Use one brand accent as the dominant non-neutral color.
- Prefer neutral structure plus accent state over colored containers.
- State colors must not become decorative accents.
- Do not introduce page-specific or host-specific color tokens.
- Do not use `--aimd-ref-*` tokens directly in component CSS.
- A null `appearance.accentColor` selects adaptive blue. An explicit six-digit HEX fill stays literal across themes. Showing an existing preference never rewrites it. The swatch preview and light-theme default share `DEFAULT_ACCENT_PREVIEW`. Use `--aimd-text-accent` on neutral or selected surfaces and `--aimd-text-on-primary` on solid primary actions.

### 4.1 Current Color Values

The tables below document the current runtime values. Source files remain executable truth, but any value change should update this section in the same change.

Core palette:

| Intent | Token | Light | Dark |
|:--|:--|:--|:--|
| Canvas / surface | `--aimd-ref-color-neutral-0` | `#FFFFFF` | `#1c1d22` |
| Subtle surface | `--aimd-ref-color-neutral-50` | `#f4f5f8` | `#292b31` |
| Tertiary text | `--aimd-text-tertiary` | Secondary text at 86% | Secondary text at 86% |
| Secondary text | `--aimd-ref-color-neutral-700` | `#485268` | `#c4c8d4` |
| Primary text | `--aimd-ref-color-neutral-900` | `#191d27` | `#f4f5f8` |
| Workspace | `--aimd-workspace-surface` | 2% accent over `#fcfcfd` | 2% accent over `#17181c` |
| Navigation | `--aimd-workspace-sidebar` | 5% accent over `#fafafb` | 5% accent over `#101115` |
| Content | `--aimd-workspace-card` | `#ffffff` | `#22242a` |
| Divider | `--aimd-workspace-border` | 5% accent over `#e3e5e9` | 5% accent over `#393b42` |
| Default on-accent | `--aimd-text-on-primary` | `#ffffff` | `#000000` |
| Brand accent | `--aimd-ref-color-brand-600` | `#3b5bdb` | `#9bb9ff` |
| Brand hover | `--aimd-ref-color-brand-700` | `#304bc0` | `#b4ccff` |

Approved user theme swatches:

| Swatch | Stored value | Rule |
|:--|:--|:--|
| Default blue | `null` | Resets to the adaptive accent. |
| Teal | `#006d61` | Optional user accent. |
| Emerald | `#059669` | Optional user accent. |
| Violet | `#7c3aed` | Optional user accent. |
| Rose | `#e11d48` | Optional user accent. |
| Amber | `#d97706` | Optional user accent. |
| Cherry pink | `#be185d` | Optional user accent. |
| Bay blue | `#0e7490` | Optional user accent. |
| Light pink | `#f472b6` | Optional user accent. |

Alpha and interaction palette:

| Intent | Token | Light | Dark |
|:--|:--|:--|:--|
| Quiet interaction layer | `--aimd-sys-color-interactive-hover-layer` | `rgba(0,0,0,0.06)` | `rgba(255,255,255,0.16)` |
| Subtle border | `--aimd-ref-color-neutral-alpha-08` | `rgba(0,0,0,0.08)` | `rgba(255,255,255,0.08)` |
| Default border / hover | `--aimd-ref-color-neutral-alpha-12` | `rgba(0,0,0,0.12)` | `rgba(255,255,255,0.12)` |
| Strong border / hover | `--aimd-ref-color-neutral-alpha-16` | `rgba(0,0,0,0.16)` | `rgba(255,255,255,0.16)` |
| Pressed neutral | `--aimd-ref-color-neutral-alpha-18` | `rgba(0,0,0,0.18)` | `rgba(255,255,255,0.18)` |
| Selected | `--aimd-interactive-selected` | Accent ink at 12% | Accent ink at 16% |
| Flash | `--aimd-interactive-flash` | Accent ink at 30% | Accent ink at 30% |
| Focus outline | `--aimd-focus-ring` | Accent ink | Accent ink |

State palette:

| Intent | Token | Light | Dark |
|:--|:--|:--|:--|
| Warning | `--aimd-sys-color-warning` | `#f59e0b` | `#fbbf24` |
| Danger | `--aimd-sys-color-danger` | `#b12c36` | `#ff9996` |
| Success border | `--aimd-ref-color-green-alpha-35` | `rgba(16,185,129,0.35)` | `rgba(16,185,129,0.35)` |
| Error border | `--aimd-ref-color-red-alpha-35` | `rgba(239,68,68,0.35)` | `rgba(239,68,68,0.35)` |

Overlay and shadow color values:

| Intent | Token | Light | Dark |
|:--|:--|:--|:--|
| Workspace backdrop | `--aimd-workspace-scrim` | `#10172938` | `#04071480` |
| Floating shadow | `--aimd-ref-shadow-sm` | `0 4px 12px rgba(0,0,0,0.12)` | `0 6px 16px rgba(0,0,0,0.52)` |
| Panel shadow | `--aimd-ref-shadow-500` | `0 18px 50px rgba(0,0,0,0.25)` | `0 18px 50px rgba(0,0,0,0.55)` |

The current palette keeps the core neutral, brand, warning, danger, success/error border, focus, and overlay values. Platform-scoped color tokens are not part of the active system.

## 5. Typography Tokens

Task dialogs (bookmark, message export, prompts and nested confirmations) use the scalable modal title at 17 CSS px by default. Reserve the larger 20 CSS px panel title for workspaces. Bookmark labels use medium 14 CSS px and values use regular 15 CSS px. These are extension defaults, not native point measurements. At default scale the directory and outline reserve 20 CSS px per marker. The Reader excerpt tray follows the reading palette even when the app theme differs. Reader pagination retains compact dots with half of each gap assigned to adjacent hit regions. Limit narrow header scrolling to the Reader toolbar so it cannot clip nested dialog focus outlines.

Typography supports scan-friendly extension UI and comfortable reading.

| Role | Usage | Rules |
|:--|:--|:--|
| UI label small | Icon buttons, chips, compact metadata | Short labels only; avoid wrapping inside fixed controls. |
| UI label medium | Buttons, tabs, segmented controls | Must align vertically with icon size and control height. |
| Body | Settings, dialogs, bookmarks metadata | Use for interface text and help copy. |
| Reading body | Reader panel conversation content | Preserve readability with stable measure and line height. |
| Title | Panel titles, dialog titles, section headings | Use restrained scale; avoid hero-sized type inside extension panels. |
| Mono | Code, markdown source, technical identifiers | Use only when the content itself is code or machine-readable. |

Rules:

- Use the inherited system font through tokens such as `--aimd-font-family-sans`.
- Do not declare component-local sans-serif stacks.
- Do not scale font size with viewport width.
- Letter spacing should remain `0` unless a component token explicitly defines otherwise.
- Long text must wrap or truncate by component contract, not by accidental overflow.
- User-facing global font size is an appearance setting, not a component prop: `appearance.fontSizePx` is limited to `12px`-`20px`, defaults to `16px`, changes by `1px` stepper controls only, and maps to `UserThemeOverrides.baseFontScale`.
- Reader-facing body font size is a Reader setting, not a global appearance override: `reader.bodyFontSizePx` is limited to the same readable range, defaults to `16px`, changes by `1px` stepper controls inside Reader, and maps only to Reader markdown content.
- Reader markdown typography follows a semantic scale from the Reader body size. Headings, code, lists, quotes, tables, math, annotations, and prompt/source blocks derive from Reader body size through relative units and Reader tokens; they are not independently user-configurable levels.
- Reader shell chrome keeps using the global UI type tokens so changing Reader body size does not resize icon buttons, modal labels, Settings rows, or page controls.
- Accent colors are selected through swatches or validated six-digit custom input. Global UI sizes use `--aimd-sys-type-scale`. Captions, medium labels and item text have a 12px floor. Use weight, contrast and grouping to preserve hierarchy when their sizes converge.

### 5.1 Reader Typography Contract

Reader is the product's long-form reading surface. It may expose one user-facing body-size control for comfort, but it must preserve a coherent hierarchy rather than exposing many unrelated type controls. This follows the same principle used by mature platform/design-system typography guidance: a readable body size anchors semantic text roles, and the rest of the scale moves with it.

Rules:

- Reader body size is stored as `reader.bodyFontSizePx` and emitted as a Reader-scoped custom property.
- Markdown headings continue to use proportional `em` sizing from the Reader body size.
- Inline code and code blocks use the mono family with proportional sizing from Reader body size.
- KaTeX formulas derive from the Reader body scale, but their assets have two scopes: selector/layout CSS stays inside the Reader Shadow DOM, while KaTeX `@font-face` rules are registered at the document layer so detached Reader pages do not depend on ChatGPT host-page fonts.
- Reader settings changes apply live to any open Reader surface after settings persistence succeeds. The Reader header gear owns a compact, internally scrollable anchored panel; it groups display and annotation preferences and stays within the Reader shell. Shared content-retention switches live in global Settings because Reader, Markdown copy, and exports consume the same projection.
- Reader content width remains a separate measure control; it does not imply font scaling.

### 5.2 Current Typography Values

| Intent | Token | Value |
|:--|:--|:--|
| Small label | `--aimd-ref-type-size-075` | `12px` |
| Medium label / description | `--aimd-ref-type-size-100` | `14px` |
| Item title | `--aimd-ref-type-size-150` | `15px` |
| Body | `--aimd-ref-type-size-200` | `16px` |
| Title medium | `--aimd-ref-type-size-300` | `17px` |
| Title large | `--aimd-ref-type-size-400` | `20px` |
| Label line height | `--aimd-ref-type-line-100` | `1.25` |
| Body line height | `--aimd-ref-type-line-200` | `1.5` |
| Reading line height | `--aimd-ref-type-line-300` | `1.65` |
| Regular weight | `--aimd-ref-type-weight-400` | `400` |
| Medium weight | `--aimd-ref-type-weight-500` | `500` |
| Semibold weight | `--aimd-ref-type-weight-600` | `600` |

## 6. Spacing, Shape, Elevation, Motion

### 6.1 Spacing

- Use semantic spacing tokens for gaps, padding, and component rhythm.
- Repeated UI should align to the shared spacing scale.
- One-off pixel values are allowed only for geometry, icon view boxes, hairline borders, and measured host-page offsets.

### 6.2 Shape

- Use shared radius tokens for panels, buttons, inputs, rows, cards, popovers, and dialogs.
- Large rounded shapes are reserved for clear product intent; ordinary extension UI should stay compact and restrained.
- Avoid nested rounded containers when a row, divider, or section rhythm is enough.

### 6.3 Elevation

- Elevation expresses layering: inline, panel, popover, dialog, overlay.
- Use shadow tokens; do not handcraft shadow stacks inside components.
- Z-index values must come from tokens or a documented layer contract.

### 6.4 Motion

- Motion should explain state changes, anchoring, or dismissal.
- Use motion tokens for duration and easing.
- Respect `prefers-reduced-motion`.
- Avoid motion on high-frequency toolbar actions unless it improves feedback without distracting from host content.

### 6.5 Current Layout Values

Spacing:

| Token | Value |
|:--|:--|
| `--aimd-ref-space-100` | `4px` |
| `--aimd-ref-space-200` | `8px` |
| `--aimd-ref-space-300` | `12px` |
| `--aimd-ref-space-400` | `16px` |
| `--aimd-sys-space-5` | `20px` |
| `--aimd-sys-space-6` | `24px` |

Shape:

| Token | Value |
|:--|:--|
| `--aimd-sys-shape-corner-xs` | `4px` |
| `--aimd-ref-radius-150` | `6px` |
| `--aimd-ref-radius-200` | `8px` |
| `--aimd-sys-shape-corner-xl` | `12px` |
| `--aimd-sys-shape-corner-2xl` | `18px` |
| `--aimd-ref-radius-full` | `999px` |

Core sizes and layers:

| Intent | Token | Value |
|:--|:--|:--|
| Small icon | `--aimd-ref-size-160` | `16px` |
| Toolbar icon control | `--aimd-ref-size-300` | `30px` |
| Panel icon control | `--aimd-ref-size-320` | `32px` |
| Action control | `--aimd-ref-size-360` | `36px` |
| Panel header | `--aimd-ref-size-720` | `72px` |
| Compact panel header | `--aimd-ref-size-640` | `64px` |
| Panel max width | `--aimd-ref-size-900` | `900px` |
| Wide panel max width | `--aimd-panel-wide-max-width` | `1180px` |
| Panel height | `--aimd-ref-size-fluid-viewport-82` | `82vh` |
| Base layer | `--aimd-ref-z-base` | `1` |
| Panel layer | `--aimd-ref-z-panel` | `9000` |
| Tooltip layer | `--aimd-ref-z-tooltip` | `10000` |
| Feedback layer | `--aimd-tooltip-z` / `--aimd-toast-z` | `var(--aimd-z-tooltip)` |

Motion:

| Intent | Token | Value |
|:--|:--|:--|
| Fast duration | `--aimd-ref-motion-duration-fast` | `150ms` |
| Enter/base duration | `--aimd-ref-motion-duration-enter` | `200ms` |
| Standard easing | `--aimd-ref-motion-easing-standard` | `cubic-bezier(0.4, 0, 0.2, 1)` |
| Emphasis easing | `--aimd-sys-motion-easing-emphasis` | `cubic-bezier(0.16, 1, 0.3, 1)` |

## 7. Component Rules

### 7.1 Buttons

- Icon-only actions use shared icon-button primitives with accessible labels.
- Text buttons use shared action-button primitives.
- Primary, secondary, ghost, danger, and selected states must be semantic variants.
- Button hit targets must be stable; hover or loading states must not resize the button.

### 7.2 Icons

- Product icons come from `src/assets/icons.ts`.
- Icon exports use camelCase names ending in `Icon`.
- Icons should render with `currentColor` unless a semantic multi-color icon is explicitly approved.
- Do not duplicate inline SVG strings in components.
- Do not load icon assets from external CDNs or base64 data URLs.

### 7.3 Inputs, Toggles, Selects, Segmented Controls

- Form controls use shared form tokens for size, border, focus, and disabled state.
- Labels and help text belong to the form row contract.
- Form rows must preserve label and help-text intrinsic height in constrained panels; panel or dialog bodies own scrolling instead of compressing row content.
- Error copy should be close to the control and use semantic danger tokens.

### 7.4 Panels

- Panels own their header, body, footer, scroll, and resize behavior through surface profiles.
- Panel callers should not pass low-level chrome flags unless the profile does not yet exist and the exception is documented.
- Reader and bookmarks panels use the shared panel lifecycle/chrome contracts while preserving family-owned density and workflow differences.

### 7.5 Rows and Cards

- Rows are preferred for dense operational lists.
- Cards are reserved for repeated standalone items, modal content groups, or genuinely framed tools.
- Do not place UI cards inside other cards.

### 7.6 Reader Content

- Reader content must preserve raw user/model text semantics.
- Display formatting may live in display-only helpers but must not mutate stored data.
- Markdown, code, quote, and source blocks use reader content tokens rather than ad hoc styles.
- Diagram fences such as Mermaid remain source code blocks. The design system does not define a diagram renderer, fullscreen diagram viewer, or diagram-specific hover chrome.

### 7.7 Toolbar

- Toolbar styling is governed by `--aimd-toolbar-*` component tokens.
- Toolbar modules should stay light because they hydrate inside host conversation UI.
- Avoid external style frameworks in toolbar code paths.

### 7.8 Overlay, Dialog, Popover

- Overlay singleton owns global overlay layering, scrim, and dialog surfaces.
- Anchored popovers may keep a local boundary only when their positioning and dismissal contract is documented.
- Any overlay-like component must validate focus, escape, outside click, scroll lock, and Shadow DOM style injection.

### 7.9 Tooltip And Toast Feedback

- Tooltip explains controls and compact UI affordances. It must not be used for operation results.
- Toast reports short, non-blocking operation feedback such as copied, saved, failed, or rendering state.
- Tooltip and toast styling comes only from feedback tokens: `--aimd-tooltip-*` and `--aimd-toast-*`.
- Standard label tooltips render at the page feedback layer to avoid being clipped by Shadow DOM hosts or host-page controls; preview tooltips may stay inside their owning ShadowRoot.
- Toasts render at the top center of the viewport, replace the previous toast, default to 3 seconds, and must not block page interaction.
- A navigation failure with a proven message URL may use the same toast owner with a native new-tab link and an explicit Close button. Actionable feedback persists until link activation, dismissal or replacement; it does not steal focus. Its viewport participates in the existing transient-root boundary so Reader keyboard scopes do not trap focus away from the link. Keyboard access, safe `noopener noreferrer` links, focus restoration and narrow-screen wrapping are mandatory. Cancelled/stale navigation is quiet; the in-page Reader stays open until locate succeeds.
- Delayed initial-focus tasks must respect a newer transient root that already owns focus, including focus inside Shadow DOM and composing text inputs. The shared focus lifecycle skips the obsolete focus move, while initial preferred focus inside its own surface remains available; no new observer or input listener is needed.

### 7.10 Shared Chrome Ownership

- Shared chrome is organized by semantic family: panel shell, dialog shell, anchored shell, button/icon button, field/form row, feedback, and toolbar controls.
- A shared chrome Module owns visual structure, state selectors, accessibility mechanics, and public/family tokens. It does not own feature data, persistence, copy, navigation, export, or platform DOM discovery.
- Surface families select named profiles. Boolean style flags and caller-provided low-level dimensions must not grow into a second styling Interface.
- A family may keep private geometry and density composition when it has a distinct workflow. Reusable meaning is promoted to shared chrome only after a second real consumer exists.

### 7.11 Surface Runtime Ownership

`src/ui/content/components/SurfaceRuntime.ts` is the shared lifecycle seam for user-visible page UI. A `SurfaceSession` owns appearance and locale propagation, focus entry and return, Escape/outside-click policy, positioning, reduced-motion handling, close completion, and cleanup. Feature controllers retain content, commands, mounting decisions, and adapter-owned anchor geometry.

Rules:

- Do not introduce another global observer to coordinate UI lifecycle.
- Host geometry and platform selectors remain in Drivers/Adapters; the Surface runtime consumes normalized anchors and viewport inputs.
- Modal and panel sessions reuse the current overlay host rather than creating a competing global overlay stack.
- Full-viewport Shadow hosts are pointer-transparent infrastructure. Only an owned backdrop or interactive Surface may opt back into pointer events; an empty, closing, or accidentally retained host must never intercept the host page.
- Anchored Surfaces use `SurfaceSession` directly or a family owner that composes it. The toolbar hover action is the documented exception: its action row uses `transform` as anchor geometry, so it preserves the established motion-free outside-pointer/resize/scroll lifecycle instead of allowing session opening motion to overwrite that geometry.
- CSS and JavaScript close timing must derive from one named motion profile. Reduced motion must not leave stale hosts or delayed focus restoration.
- A close request that cannot start its motion lifecycle must synchronously unmount the owning session and release its scroll lock. Reopening during close must cancel and reuse that session rather than create a duplicate host.

## 8. Shadow DOM And Style Injection

The style system must work when inserted into third-party pages and browser-extension environments.

Rules:

- Use Shadow DOM for page UI surfaces.
- Use root-scoped `<style data-aimd-style-id>` fallback whenever constructable stylesheet support is missing or unreliable.
- Do not assume `adoptedStyleSheets` is a normal mutable array.
- Validate shared stylesheet paths in Chrome-like and Firefox-like environments.
- Do not branch by browser name when feature detection is enough.
- Do not inject global page CSS for product UI unless an adapter contract explicitly requires it.
- The ChatGPT lower-right page-control cluster is a documented light-DOM exception: it owns one uniquely identified fixed host under `document.body`, uses only uniquely prefixed AI-MarkDone selectors and `--aimd-*` token CSS, and must not modify ChatGPT-owned header or conversation DOM.
- Theme switching uses `data-aimd-theme` and token variables, not host-page selectors.
- Style modules must be idempotent across repeated hydration, teardown, and re-scan.

Required tests for style-injection changes:

- constructable stylesheet path
- root-scoped fallback path
- repeated `ensureStyle` calls on the same ShadowRoot
- two independent ShadowRoots
- theme token propagation
- host page CSS collision check when practical

### 8.1 Appearance Scope Contract

Appearance is distributed as one immutable snapshot containing the current theme and approved global overrides. A Surface must not independently read product settings to decide its colors, type scale, radius, or density.

The supported injection scopes are:

| Scope | Use | Contract |
|:--|:--|:--|
| Page | Extension pages and the smallest adapter-approved host-page token layer | One page-level token sheet per snapshot; never use page selectors to style Shadow DOM UI |
| ShadowRoot | Normal product Surfaces | Reuse the same generated sheet for identical snapshots when supported; retain the idempotent `<style>` fallback |
| Light-DOM portal | Documented host integration and page feedback layers | Use a uniquely identified AI-MarkDone host and prefixed selectors; consume the same public token output as ShadowRoot Surfaces |

An `AppearanceSnapshot` change is meaningful only when its normalized values differ. Unrelated settings updates must not regenerate or rebroadcast token CSS. Reader content width and Reader body font size remain Reader-owned state and must not invalidate other appearance scopes.

### 8.2 Responsive And Overflow Contract

Responsive behavior is part of the Surface profile, not a collection of caller-specific media queries. Every Surface family must declare:

- viewport gutter and maximum width/height;
- the single element that owns scrolling;
- anchored flip/clamp behavior and anchor-loss fallback where relevant;
- narrow-width and short-height degradation order;
- behavior at 200% browser zoom and with the visual viewport reduced by an on-screen keyboard.

Global requirements:

- `320px` and `390px` widths, `568px` and `900px` heights, and 200% zoom are minimum validation points.
- Header and footer controls remain reachable. The Surface body becomes the sole scroll owner before content is clipped or controls are compressed.
- A page and its Surface must not create competing vertical scroll owners. Nested scroll areas require a content-specific reason such as a code block or list viewport.
- Anchored Surfaces first flip, then clamp, then use the family’s compact fallback. They never render beyond the visual viewport.
- Inline host controls preserve the host layout. Responsive degradation hides secondary extension chrome before modifying or obscuring host-owned controls.
- Breakpoints are owned by a Surface family and documented in the catalog. A component may use local container/geometry conditions inside that family contract but may not introduce an unrelated product breakpoint.

## 9. Pure CSS Contract

### Shared surface materials (2026-10-08)

`src/ui/content/components/styles/surfaceMaterialCss.ts` is the appearance owner
for neutral surface/chrome/card/field, primary/quiet/danger buttons, segmented
choices and native checkbox accent. Its `aimd-material-*` classes consume existing
public tokens. Existing panel/modal/workspace aliases converge through this same
entry; new features must not copy those recipes or create another token layer.
Compose feature geometry first and this material entry last. The material module
must not acquire geometry, scrolling, settings, content, focus or dismissal state.

Selected choices consume existing `aria-selected`, `aria-checked`, `aria-pressed`
or established data states. Focus remains visible, disabled actions retain native
semantics, and reduced motion disables optional material transitions. Owner-specific
geometry remains explicit at narrow widths and short heights. Shared modal padding
provides the gutter once; modal width must not subtract that gutter a second time.
Modal families supply only `--_modal-content-max-width` and
`--_modal-content-max-height` caps; the shared shell alone computes viewport
constraints. This applies to page and Reader annotation managers and legacy lists.

Reader template layout is component-owned in `readerSettingsDialog.css`, shared
by Settings and Reader through ReaderSettingsDialogShell. Backup review bodies
reuse ModalHost, and fixture preview routes must never apply or delete backups.
The popup stylesheet is generated at build time from the page-token/material
sources; its HTML owns only document layout. See [ADR-0033](adr/ADR-0033-unified-surface-materials.md).

AI-MarkDone shipped UI uses custom CSS plus `--aimd-*` tokens. External style frameworks, generated utility themes, and framework-prefixed utility classes are not part of the active runtime styling system.

Rules:

- Component CSS must be authored as owned, scoped CSS.
- Framework utility classes must not appear in `src/ui/**` or `src/popup/**`.
- Overlay, dialog, popover, toolbar, and inline host-page surfaces all receive the same token CSS through the shared injection path.
- Any future external style-library proposal must first update this document and add governance tests proving that it cannot become a second token source.

### 9.1 User Theme Override Contract

User customization enters only through token generation, not through component-specific settings parsing.

The global override shape is `UserThemeOverrides`:

| Field | Purpose | Mapping |
|:--|:--|:--|
| `accentColor` | User theme color | Maps to accent, accent hover, accent soft, flash, focus, info border, and selected-state tokens. |
| `baseFontScale` | UI font scaling | Maps `appearance.fontSizePx / 16` to type-size system tokens, clamped to the public `12px`-`20px` setting range. |

Components may consume only the resulting public `--aimd-*` tokens or their local private geometry variables.

Reader measure and Reader body type size are emitted by the Reader family from Reader state. They are not fields of the global appearance override and must not trigger appearance refreshes in unrelated Surfaces. `density` and `cornerScale` are not supported product customization fields and are not part of `UserThemeOverrides`.

## 10. CSS Variables Contract

### 10.1 Token Layers

| Layer | Owner and purpose | Naming / consumers |
|:--|:--|:--|
| Reference tokens | Style foundation owns raw neutral, accent, state, spacing, shape, size, and motion scales | `--aimd-ref-*`; consumed only while defining System tokens |
| System tokens | Style foundation owns semantic product decisions such as canvas, surface, text, border, focus, layer, and motion | `--aimd-sys-*`; consumed by the Public layer, never by component CSS |
| Public tokens | Style foundation owns the stable component-facing aliases | `--aimd-*` from `src/style/public-tokens.ts`; map System tokens or compose other Public aliases without cycles |
| Family/component tokens | One Surface family or shared chrome Module owns a reusable contract such as toolbar, panel chrome, Reader content, tooltip, or toast | `--aimd-<family>-*`; declared in one family source and consumed only by that family and its explicit children |
| Private component variables | One implementation owns local composition, runtime geometry, measured offsets, and intermediate values | `--_<owner>-*`; scoped to the owning stylesheet/host and never consumed as a cross-file public contract |

Rules:

- Component CSS uses public or family tokens; internal System tokens remain implementation details of the style foundation.
- Private variables may be used for local composition but must not become public contracts.
- New public tokens require naming review, usage documentation, and at least one real component consumer.
- A family token is promoted to shared chrome only when a second real Surface shares the same semantic intent; visual similarity alone is insufficient.
- Runtime geometry such as measured anchor offsets, dynamic max heights, dot sizes, and host gaps is private unless multiple implementations intentionally share one family contract.
- Remove a token only after a complete reference graph proves that it has no direct consumer, alias consumer, generated CSS consumer, test fixture contract, or documented external use.
- The token graph must reject undefined references, duplicate definitions at the same layer, cycles, and direct component consumption of reference tokens.

### 10.2 Naming

- Public tokens use the `--aimd-*` prefix.
- Private component variables use a local private prefix such as `--_reader-*`.
- Token names describe intent, not color values or current implementation.
- Do not create platform-specific token names such as `--aimd-chatgpt-*` unless the token is truly platform scoped.
- A private variable must not use the public prefix merely because JavaScript assigns its runtime value.

## 11. Do And Do Not

Do:

- Use `--aimd-*` tokens in shipped UI.
- Add or update mock-first visual coverage for material UI changes.
- Keep color usage neutral-first and accent-sparing.
- Reuse shared primitives for buttons, rows, panels, dialogs, and popovers.
- Verify Shadow DOM injection and fallback paths when style ownership changes.
- Update this document when a style contract changes.

Do not:

- Hardcode colors, spacing, radius, shadows, z-index, or motion values in component CSS.
- Use `!important` outside explicit print-only rules.
- Add global page CSS for extension UI without a documented adapter reason.
- Add decorative color families or gradients without product need.
- Use external style frameworks or utility classes in shipped UI paths by default.
- Keep old style references after moving a contract into this document.

## 12. Style-System Change Workflow

The style system should evolve in stable, reviewable steps.

1. Document the contract in `docs/design.md`.
2. Add or update a static/mock surface when the change affects visual output.
3. Update tokens or shared primitives.
4. Update product Surfaces in small, independently verifiable batches.
5. Verify style injection, browser parity, and build gates.
6. Remove dead tokens, duplicate CSS, and obsolete documentation.

Style-system changes update documentation and real-module mock coverage before broad runtime edits. This keeps extension behavior stable while the design language evolves.

The delivered convergence history and Phase 7 closeout evidence live in `docs/refactor/UI_SYSTEM_REFACTOR_PLAN.md`. That record cannot redefine the long-lived contracts in this document.

## 13. Current Runtime Alignment Notes

As of July 16, 2026, the runtime is aligned to the appearance, lifecycle, coverage, and ownership contracts above. Final numeric and manual closeout evidence remains recorded separately in `docs/refactor/UI_SYSTEM_REFACTOR_PLAN.md` and must not be inferred from these structural facts.

| Area | Delivered runtime contract |
|:--|:--|
| Token foundation | `reference-tokens.ts`, `system-tokens.ts`, and `public-tokens.ts` are distinct executable layers composed by `tokens.ts`. Auto-discovered shipped style sources feed closure checks for undefined references, duplicate non-isolated owners, cycles, unconsumed Public aliases, unreachable foundation tokens, and registered Family-token ownership. Components cannot consume Reference/System tokens directly. |
| Appearance distribution | Immutable `AppearanceSnapshot` values carry theme plus normalized global overrides. `AppearanceScope` applies them to page, ShadowRoot, and light-DOM portal scopes, skips identical fingerprints, shares identical constructed stylesheets where supported, and retains a stable style-tag fallback. Reader width and Reader body type remain Reader state. |
| Surface lifecycle | `SurfaceSession` supplies the `panel`, `modal`, `anchored`, and `inline` profiles and composes focus, Escape, outside-dismiss, positioner, motion, reduced-motion, close, and destroy behavior. `OverlaySession` is the modal/panel adapter over the same runtime; Composer, Prompt, Send, Reader contextual, and toolbar transient owners consume the anchored contract. |
| Workflow ownership | Prompt is split across `PromptWorkflow`, `PromptGeometryAdapter`, and `PromptSurfaceRenderer`; Reader is split across `ReaderWorkflow`, `ReaderViewModel`, `ReaderRendering`, and `ReaderHostAdapter`; Bookmarks delegates tab and Cloud Backup flows to workflow modules and keeps family responsive CSS separate from shell orchestration. |
| Legacy closure | The production-dead Send modal, generic Tabs component, no-op Markdown enhancer/theme compatibility shims, empty Bookmarks overlay subclass, and redrawn Panel Studio fixture are absent. Markdown display CSS has one service-layer owner. |
| Responsive and visual coverage | The semantic catalog is mirrored by `tests/support/uiSurfaceCoverage.ts`. Every entry names a production owner, real trigger-path test, browser targets, responsive contract, and tracked real-module fixture, either directly or through an explicitly named family fixture. `npm run test:ui:visual` executes the registered real-component fixtures and keeps evidence outside Git. |
| Static document exception | `src/popup/popup.html` is an extension document, so it owns a minimal Public-token fallback rather than ShadowRoot runtime injection. Static popup and export/render-output values are governed by exact owner-and-reason exceptions, not directory-wide exclusions. |

These contracts are the baseline for new UI work. Changes must extend the existing owners and executable governance rather than reintroducing parallel lifecycle, token, or visual-fixture systems.

## 14. Review Rubric

Every major style-system documentation or implementation iteration should be reviewed on a 100-point scale.

| Dimension | Question |
|:--|:--|
| Normative quality | Does the document give clear rules that future contributors can follow without guessing? |
| Maintainability | Are ownership boundaries, token layers, and migration paths easy to keep current? |
| Correctness | Does the guidance match the current architecture, browser constraints, and Shadow DOM behavior? |
| Reasonableness | Does the plan improve consistency without overengineering or destabilizing the product? |

The iteration may stop only when the average score is above 90 and verification does not reveal broken references or stale authority documents.

### Collapsible page controls

The 2026-09-30 update moves configurable entries into Settings → Buttons. Five groups (Page, Message, Formula, Selection, Directory) use local previews above icon/name rows, Pin buttons, and visibility switches. Page and Message expose individual pins; other groups keep contextual placement. Pin is editable only while its button is enabled; disabling preserves the preference. Writes update the preview only after acknowledgement. The ordinary drawer has no per-button pin controls. The same action elements serve expanded and pinned views; only the trigger opens the full drawer, so pinned actions remain directly usable. For message controls, hovering More opens the drawer; hovering pinned actions or metadata leaves it collapsed and preserves normal action tooltips. Hidden actions preserve their pin preference. The Input Enhancement anchored ShadowRoot surface uses the shared settings snapshot and rolls back failed writes. Its production mock is `mocks/components/host-integrated-controls`.

Directory interaction: Expanded reveals a list of all turn titles on entry, with an individual preview for each title. Grouped is the default and keeps the 20 latest turns directly available. Older turns use a slim bar per date group of at most 15. The group list opens toward the conversation and shows the date, time range and count above uniformly sized rows. Each summary can occupy up to two lines, with the timestamp aligned to the first. On wider windows the existing message preview opens farther inward without covering the group list. On compact windows an explicit preview action switches the same panel to the preview and Back restores the list. The rail, list and preview form one hover/focus region with the existing 400 ms exit delay. Outside click dismisses the surfaces. Escape closes the current level and returns keyboard focus to its trigger.

Directory navigation: dock Refresh above Previous and Next in a vertical column at the viewport bottom right, above the brand trigger. Keep this dock outside the vertically translated rail shell and reserve space for the visible buttons. Short arrow tooltips include Left/Right shortcuts when keyboard navigation is enabled. Buttons → Directory has separate visibility switches for Refresh and the arrow pair. Docked controls stay outside the drawer and its pin choices.

The existing lower-right light-DOM page-control surface collapses to a compact circular brand icon with a border and small shadow. The Compact page controls section defines the control and glyph sizes. Hover, focus, or click expands the existing actions to the left without changing their order. The trigger precedes the actions in keyboard order, remains fixed at the right edge visually, and exposes `aria-expanded`/`aria-controls`; collapsed actions are inert. Escape returns focus to the trigger, and outside pointer interaction closes the drawer. An internally focused control keeps the drawer open. The narrow layout scrolls actions horizontally while retaining the trigger. Glass tint, border, blur radius, shadows, spacing, and easing derive from existing public tokens; unsupported backdrop filtering uses an opaque surface, and reduced motion removes the expansion transition. The live fixture is `mocks/components/host-integrated-controls`.

## Library UI implementation — 2026-09-12

The approved library profiles consume `--aimd-shadow-workspace`. Persistent highlight choices use `--aimd-highlight-blue`, `--aimd-highlight-yellow`, and `--aimd-highlight-red` through the Reference → System → Public token chain. These additions do not override existing global surface defaults. Implementation status is tracked in [the execution record](plans/2026-09-12-library-ui-implementation.md).

Page highlights use a narrow, noninteractive color pill in the same right-gutter placement system as annotation buttons. Both share collision spacing; the pill is hidden when the gutter cannot hold it without covering message text. Selection color buttons appear only for ordinary text, while Copy and Annotation retain their existing availability.

Annotation creation and editing use the shared `ReaderCommentPopover` in Page and Reader. The popover owns its close-button style through the shared annotation action-button rule, so it does not depend on a parent surface's `.icon-btn` rule. Page and Reader annotation managers use the workspace card, border, search-field, and segmented-control tokens. These are presentation rules; annotation storage and anchoring contracts remain separate.

资料库和设置的导航与布局由 `workspaceMaterials.css` 和各自的布局文件管理。书签保存只加载所需的文件夹选择器样式，不引入管理面板的侧栏和列表规则。主导航和信息链接在矮窗口内可滚动，焦点、选中、悬停分别显示。

资料库实施状态（2026-09-12）：生产界面采用双模块侧栏、书签文件夹导航和每页 20 条列表；旧内联树行与悬停动作样式已移除。移动/重命名窗口在保存失败时保留输入，写入完成后刷新失败时仅重读投影。其他信息页仍通过设置侧栏访问。

设置中心实施状态（2026-09-12）：八类导航和搜索共享同一组控件，不随分类切换重建。输入增强仅保留运行能力，配置位于设置中心；有效总开关读取 available && enabled，关闭保留细项，主动开启才同时启用两项。appearance.themeMode 接受 auto/light/dark，旧缺省为 auto；固定主题通过 AppearanceSnapshot 传播，切回 auto 使用最近一次宿主主题。

资料库组件静态布局位于 bookmarksPanelLayout.css、libraryWorkspace.css 与 bookmarksWorkspaceResponsive.css；使用 Vite 的 ?inline 返回字符串，经原有 Shadow DOM 样式入口注入。生产构建执行原生 CSS 压缩，Vitest 也读取实际 CSS，所有文件继续经过自动样式令牌门禁。没有全局样式注入。

### Library, selection and message controls (2026-09-12)

- Library and Settings share a stable sidebar. The module grid fills remaining panel height; switching changes grid tracks and inert state rather than replacing navigation DOM. Bookmark bulk controls are hidden and inert until explicitly opened.
- `LibraryBookmarkPresentation` mounts up to 20 records per page and windows large folder lists. Scrolling inside the same window does not rebuild folders. `LibraryMarksView` uses the same page size. Keep “Select this page” distinct from “Select all results” and “Invert results”, which apply across all pages matching the current filters.
- The SVG family in `workspaceIcons.ts` uses rounded 1.75 strokes. The compatibility icon module has individually removable constants; no icon registry must be retained solely for one named glyph.
- Selection actions share Copy, Annotation and blue/yellow/coral swatches. Reader retains Keep excerpt. Highlight colors are composed as a group over the text: multiply in light mode, screen in dark mode. Opaque colors within the group implement last-modified overlap precedence without hiding glyphs.
- Message capsules preserve a stable statistics area. Expansion is clipped toward the left; hidden actions are inert; outside click and Escape collapse without aborting export/copy work. Motion honors reduced-motion.
- Static Reader and bookmark picker CSS is imported through Vite `?inline` and still injected into the existing ShadowRoot. Stylesheet order and selectors are preserved; this is build-time CSS minification, not a second theme or framework.

2026-09-14 导航与归档更新：`WorkspaceNavigationButton` 统一类型和设置分类的图标槽、文字槽、行高及状态。模块标题和分类分别使用标题与条目字号，列表文字与日期采用两级字重。文件夹选中使用强调底色和加粗标签。对话折叠横条在主区域呈现，文件夹树保留在左侧。设置分类与信息链接按 2026-10-02 合同共享滚动，只有两个特色入口固定在底部；短/窄窗口不缩小点击区域。消息胶囊与选区使用 workspace 材质令牌，页面抽屉复用相同边缘与阴影；不为消息列表逐条增加 backdrop filter。信息页及设置之间切换必须恢复正确选中态；设置目标须经 LazyBookmarksPanel 传递，不能只验证直接构造的面板。

标题使用可缩放的面板标题令牌，功能分区、条目与次要描述依据字号和字重区分。消息统计使用等宽数字，时间用较弱的文字颜色。收起目录预览时同步移除可见性与指针命中。

### Settings groups and accent update (2026-09-27)

`SETTINGS_CATEGORIES` in `SettingsCatalog.ts` defines the eight categories and the order of their groups. `SettingsTabView` supplies the existing row elements through `SettingsRows`. Keep group membership explicit and independent of DOM nesting, translated labels and test selectors. Navigation and search reuse these elements. Embedded button and keyboard views provide their own search text.

Reading & messages keeps the right directory, its preview, the left reply outline, send position and content retention in separate groups. Outline position and trigger use native radio pairs. Appearance separates colors, text/language and page layout. Use independent groups for typing, lists, formulas and prompts. Marks links to the actual selection controls and shortcut editor. Advanced separates site activation from navigation and diagnostics. Search indexes localized nested controls and switches tabs for a single matching control family.

Use equal-width segments for short, mutually exclusive choices such as theme,
directory mode and long titles in Expanded mode. Keep on/off preferences as
switches and longer lists in menus. Reader opening mode, copied prompt placement
and annotation order stay in the Reader gear menu. Preserve the selected value
during keyboard navigation and show the confirmed value after a failed save.
Use the same option labels in the settings restore preview.

Writing & prompts owns the single editable switch for automatic prompt suggestions. The Keyboard shortcuts tab displays the confirmed state and links to the switch. Following that link clears the search and focuses the existing control. If saving fails, both views retain the previous preference.

In Selection buttons, keep the page toolbar switch separate from the three shared visibility preferences. Explain their scope beside the controls. Turning off the page toolbar must leave Copy Markdown, Annotate and Highlight colors editable for both Reader views. Reader keeps its own Keep excerpt action.

Default colors follow the adaptive palette in section 4.1. Explicit existing accents remain valid, including Classic blue `#2563eb`. Semantic highlight colors are unchanged.

Use one short label per setting. Omit descriptions that repeat the label and avoid repeating a group heading inside its card. Keep consequences that affect a decision visible, such as a possible page reload when requesting more history. Preserve searchability, accessible names, stored keys and defaults.


### Button settings and configuration files (2026-09-30)

`ButtonsSettingsView` owns an isolated ShadowRoot. Message previews instantiate the production `MessageToolbar` in preview mode; page previews consume `pageControlsCss`, reply formula previews use the production hover-action renderer, and selection previews use the production annotation action row and highlight swatches. Preview actions perform no clipboard, navigation, persistence or export work. Reply formula samples render `E=mc²` with a hovered frame and cursor. “输入公式时的预览” uses the same complete view factory as the live formula assistant: header, kind badge, SVG body, asset buttons and optional completion list, with inline/display/completion examples. Directory has settings rows without a preview; the retired composer-entry group is absent. Directory navigation independently docks Previous above Next at the bottom right; Prompt controls use their own icon. Reply formula actions and composer formula actions preserve separate defaults. Hovering or focusing message Copy opens Copy PNG above and Question + reply below in one shared portal, with a paired-conversation icon for the lower choice. Both retain independent visibility switches and follow Copy visibility; neither is a standalone pinned action. Existing secondary pin preferences remain stored but do not create a toolbar button. Previews reuse this interaction, including pointer bridges, focus retention, outside dismissal and viewport-edge placement. Message timestamps and character counts have independent preferences. Group navigation stacks above the preview in narrow containers; previews do not install host discovery or global keyboard/navigation controllers.

`SettingsTransferPanel` lives under Data independently of content backups. Data has four separate, titled cards for Library preferences, configuration files, cloud backups and local backups; retain the existing controls and callbacks without nesting backup cards. Export first explains included preference categories and excluded credentials, content records, Prompts and custom templates. Import/recovery show a human-readable diff and category selection before confirmation. Failed operations retain or request re-reading current settings; a stale preview never silently overwrites them. Visual evidence and trigger-path regressions are listed in `tests/support/uiSurfaceCoverage.ts` under `buttons-settings` and `settings-transfer`.

Button group navigation uses a bounded, compact column with existing icons, consistent row spacing and selected-state emphasis. Reuse navigation button nodes so keyboard focus survives a group change. At narrow container widths, wrap the group buttons without horizontal scrolling. The page Input enhancement entry reflects effective available-and-enabled state; its visibility remains independent.

Settings cards own consistent outer padding; standard rows separate only with bottom borders, and edge rows inherit the card's padding. The Buttons card delegates padding to its two columns so the vertical divider spans the full card height. Pin icons use the existing icon family with a block SVG inside a centered flex wrapper. Configuration-transfer content follows the same card inset.

Appearance offers nine distinct presets, including Light pink, plus a custom-color button with a plus icon. Classic blue and Lilac are omitted from the preset list; saved values remain valid and appear as custom colors. Clicking it exposes one hexadecimal RGB input; hashes are removed, case is ignored, Enter/valid blur saves, and Escape cancels. Store six-digit lowercase hex values and export only validated colors. Accent foreground contrast is derived from luminance. Composer Input enhancement has no entry button; button settings have five groups, and the annotation entry has no independent visibility preference and follows the existing annotation-enabled state and current-conversation records.


## Feature overview and management panel — 2026-10-02

The sidebar gives Settings categories and five information entries one scroll owner. A subtle divider separates the eight categories from Feature overview, Changelog, FAQ, About the author and Feedback; none of those five entries is pinned to the footer. Mappamory and Buy Me Coffee remain together at the bottom. Keep the existing module movement, active/focus states and intrinsic hit areas; short viewports scroll rather than shrink labels or clip the information links.

Feature overview opens with its heading and search field. Feedback leads with the email actions, followed by the QQ group number, QR code and public-profile privacy note, then the website. Omit expired invitation images and their scanning instructions. The author profile remains available in About.

Feature overview is a quiet, complete guide to real use. Eight groups cover Reader, Directory/navigation, Copy/export, Writing/prompts, Formulas, Bookmarks/Library, Annotations/highlights and Settings/backup. Each item states what it helps with and where to use it; show shortcuts and brief notes only when they affect use. Each group has a distinct header background separating its heading from the table body, using existing workspace tokens. It uses one semantic two-column table with one feature per row, ordered from top to bottom. Use actual functional nouns for the left cell, such as Reader, Separate reader and Heading outline. In the right cell explain the purpose first, then show the specific tool/menu entry and any shortcut or necessary note. Combine ordinary UI operations instead of making full-screen, resizing or closing controls separate features. Entry text names the relevant tool or action rather than a corner alone; Separate reader explicitly names ChatGPT’s lower-right website toolbar. Do not arrange two features beside each other or alternate their reading order. Use typography, restrained row dividers and existing workspace tokens for hierarchy. Search checks group and item copy, including entries, shortcuts and notes. Group jumps and related-settings links work inside the existing panel. Empty search results expose one clear reset; long Chinese/English text wraps without hiding its entry. Do not expose discovery/storage architecture, planned workflows, invented integrations or absolute reliability claims.

Full screen is a reversible workspace layout, controlled beside Close in the panel's upper-right corner. Both icons are embedded in the surface without a separate title bar or footer; reserve only the adjacent heading or search space so content stays clear of them. The same surface fills the visual viewport and returns to its window geometry, with mounted content, focus, search, selection and scroll state retained. It uses workspace/public tokens and the same responsive profiles, not the browser Fullscreen API. Closing resets this transient mode; it creates no settings field. Keep both controls visible at short heights, narrow widths and increased text size. Reader's own full-screen preference remains separate.

Use the product terms in `CONTEXT.md` throughout page titles, labels, tooltips and authored FAQ. Excerpt tray means a temporary reading workspace; Keep visible refers to button placement. Neither implies saving a bookmark. User questions and reusable prompts must have distinct labels, including Question + reply copy and prompt placement in annotation output.

## Formula preview during input

Anchor the panel to one edge of the composer, using the visual viewport and the
caret line when a tall editor occupies both sides. Loading, completion count and
formula height must not choose a different edge. Keep the active suggestion
visible inside the panel. If the keyboard leaves no usable space, suspend the
panel and its keyboard capture until space returns.

Size the preview independently from the export resolution. Preserve the
intrinsic geometry of nested MathJax viewports. Oversized equations scroll from
their first visible symbols to their last and offer a reversible fit control.
Group copy and save formats separately and omit empty action groups.
Settings samples follow the effective preview and suggestion switches.

## Reply outline and conversation search

The page outline defaults to the left edge of the conversation workspace. The other position leaves a 32 CSS px gap from the reply where possible. Account for the native sidebar, reserved right pane, actual heading bounds and scale. Hide when there is no safe gutter. A pointer must dwell for 240 ms before expansion. With click activation, the first click opens the list and choosing a heading navigates. Escape and outside clicks dismiss the list. Focusing a marker opens the list immediately. In optional icon mode, Enter or Space on the icon toggles the list. Escape returns keyboard focus to the icon. Pointer exit, an outside click or a jump collapses the list. A touch release leaves the list available for the next tap. The top one or two levels are the highest distinct ranks present in the reply, in document order. Apply the two-heading minimum before filtering. Reader keeps its own outline and hover behavior. The page outline stays below host menus.
The default strip stays transparent. The optional compact state has a single outline icon with no interactive markers behind it. Expanded outlines receive a canvas-colored
rounded surface and small shadow. The opaque surface keeps titles separate from
the underlying reply. Reader outline markers, text, focus and background follow
the selected reading palette across both app appearances. Horizontal overflow is
disabled and long unbroken words wrap. Height uses the actual viewport space
below the reply anchor, with internal vertical scrolling for long outlines.
Both horizontal positions follow the same reply. Dock at least 96 CSS px from
the viewport top and 16 CSS px below the visible page header. Near the end of
a reply, reduce the marker strip's scroll area without moving it into the
header. Hide the outline when a single complete marker or icon no longer fits.
No layout wrappers are added to the page. Headingless replies and viewports too small for the collapsed control hide it. The right page directory and left
outline have separate percentage scale settings; preview text keeps its own px
setting. Search is a transient dialog launched from the page tools drawer. Its
rows represent individual matches and show the message number, question/reply role, prompt and up to three lines of context. Hover/focus requests the existing Directory preview only when a usable preview area remains. At widths below 1000 CSS px and heights below 560 CSS px, keep results stable and omit the preview. Also omit it when a docked panel leaves too little room. Clicking a verifiable match reveals its exact passage; unavailable or ambiguous locations produce a clear notice instead of a guessed jump. The list loads 100 matches at a time and discloses its count cap.


## In-page annotation panel

Keep floating highlights above the bottom drawer in short windows. In very short composer views prioritize the active prompt or formula option and scroll it into view on keyboard navigation. Closing input enhancement with Escape returns focus to a visible trigger.


`AnnotationPanel` is a non-modal Shadow DOM reading companion, opened from the
page tools drawer. It presents only existing current-chat highlights without
creating another content store; written notes stay in the original annotation manager. Color filters are
multi-select and never hide or remove highlights from the source page. Saved selection Markdown uses the shared Reader renderer and sanitization, including lists, tables, code and formulas. Content is always shown in full; there is no excerpt clamp or expand/collapse action. Legacy highlights without Markdown retain full plain text. Existing records that already lost formatting are not reconstructed from guesses. Page selection capture preserves eligible DOM structure through the shared Markdown compiler while fragment anchors remain unchanged. One failed rich render falls back to that item’s complete quote without breaking other items. Each item has a single trailing more-actions button; its actions expand inline only when requested. At most one is open, outside pointer input closes it without closing the panel, and Escape closes the actions before closing the panel. Editing, locating, recoloring and deleting reuse the existing owners.
The composer annotation chip continues to open the original note manager,
preserving insertion and insert-and-delete workflows. Cross-conversation
organization stays in Library.

The header toggle switches between a rounded floating window and a full-height,
right-docked sidebar with no outer shadow or corner radius. Docked mode uses the base content z-index so official menus and dialogs remain above it; floating mode retains panel elevation. The page-tools entry is icon-only with an accessible label and tooltip. The ChatGPT content
driver reserves body width with a removable owned stylesheet, without reparenting
official nodes or replacing host inline styles. Close, float and disposal release
that reservation. Official fixed dialogs remain viewport-owned.
Drag the floating header or use arrow keys; resize either bottom corner. Docked
mode uses a full-height left divider (pointer or arrow keys), with hover/focus feedback.
Floating geometry and dock width are stored separately as viewport fractions.
Lock prevents move/resize without disabling reading. Close and Escape hide only
the panel; clicks on the page leave it open. Width is always at most half of the
visual viewport, including on small screens; restoration clamps all geometry.
Use existing tokens for appearance. The fixed reply outline uses the default stacking order below positive-index page controls.

Directory previews reuse the complete message action builder (bookmark, Markdown copy and its enabled alternatives, Reader, Export), character count and optional timestamp source. Render the toolbar bare, without its own capsule or frame; controls and metadata wrap inside the preview at constrained widths. Existing message visibility settings also govern this entrypoint. Unmounted replies use canonical conversation targets. Child menus belong to the preview for pointer dismissal and Escape closes a child menu before the preview. Metadata subscriptions are released with the preview toolbar.

Page-directory and reply-outline marks share a 2px token-derived thickness and a 20px token-derived maximum length at 100% scale. Directory proximity retains length/color cues but does not thicken the marks; each rail still honors its independent scale setting.

Page and Reader selection toolbars use compact token-derived padding, gaps and 28px control targets with readable glyphs. Highlight-delete controls keep their existing panel size. The Sticky page-control icon matches the Library highlighter icon. Swatches render the color as a smaller centered glyph-sized circle rather than a full-size colored button. Page and Reader selection rows use the same compact gaps, rounded container and light shadow. Hover, press, keyboard focus and disabled states remain distinct; Sticky action text buttons align to the same control height.

Reply-outline collapsed rows share the directory’s 20px height, 2px gap and 4px vertical padding at 100% scale. Expanded rows use the same 30px minimum height and 4px gap, with extra height only for wrapped headings. The revealed outline targets up to 320 logical pixels, clamped to the viewport after the sidebar instead of an arbitrary overlap percentage. Position is derived from compact geometry, so hovering does not push the anchor upward as headings wrap; near the viewport top only the revealed content is clamped.

Navigation elevation: both reply-outline and expanded page-directory lists use the same surface fill, XL radius and small shadow on hover/focus expansion; compact rails remain transparent. Directory message previews share that elevation. Small page-tool capsules use the small shadow; larger search/highlight panels retain the large shadow with the same XL radius. No backdrop blur is added to navigation.

Reader feedback is an announced, transient surface above the footer, outside its grid sizing. Showing or clearing feedback must not move navigation controls. Empty instructional footer rows are omitted. Button settings keep nonessential explanations in accessible descriptions while preserving capability warnings and essential keyboard guidance.

Sticky uses floating geometry below 900 CSS pixels of visible viewport width, releasing host width. This is a temporary presentation fallback: widening restores the saved dock width, and selecting Keep floating cancels automatic docking. The page button can be hidden or pinned through the shared Buttons settings; its settings round-trip through portable preferences.
