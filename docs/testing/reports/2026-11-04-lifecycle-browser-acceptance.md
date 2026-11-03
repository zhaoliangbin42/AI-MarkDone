# Lifecycle browser acceptance — 2026-11-04

## Environment and scope

- macOS, installed Google Chrome 156.0.8078.80, existing unpacked extension loaded from `dist-chrome`.
- Reloaded the installed extension from the previously loaded 6.2.5 code to the current 6.3.0 development build. No release version bump or publication.
- Used newly opened ChatGPT conversation tabs and the actual bottom-right separate-Reader action. Existing user conversation tabs were not refreshed or discarded; no prompts were sent and no Library records were modified.
- Used Chrome's native `chrome://discards` UI for freezing/discarding. These are real browser lifecycle transitions, not synthetic DOM events. Internal debug pages were temporarily enabled for this check and restored afterwards.

## Results

| Scenario | Observed evidence | Result / boundary |
| --- | --- | --- |
| First open | Reader opened from the page drawer and rendered its session | Passed |
| Freeze / resume | Discards reported `frozen`; selecting Reader restored the same position; paging and source refresh worked | Passed; forced browser freeze, not an overnight soak or whole-machine sleep test |
| ChatGPT tab discard / restore | Discards reported `unloaded`, `discarded (urgent)` and discard count 1; selecting the tab reloaded it, restored extension controls and directory; the Reader subsequently opened with 10 messages and actual answer content | Passed |
| Extension-page discard | Chrome declined to discard Reader because its URL scheme is an extension scheme | Not applicable in this Chrome build; do not claim Reader discard was exercised |
| Extension reload with old pages | Chrome closed existing extension Reader tabs; old ChatGPT documents remained open | Expected Chrome behavior; this tests reload-induced context invalidation, not a Web Store update |
| Old-page Reader action | Initially failed silently; after the scoped fix, the old page displayed the localized instruction to refresh after extension update/reload | Passed after fix; no automatic page reload or request replay |
| Explicit recovery | Manually refreshed only the test ChatGPT page and opened Reader again; 10/10 and answer content rendered | Passed |

One early page load showed ChatGPT's own `This response couldn’t load` status. That sample was not counted as successful answer-content validation. Later native page restoration loaded actual response content, which was verified in Reader.

## Fix found by live acceptance

`openDetachedReaderFromStepper` logged session-create failures without user feedback. It now uses the existing shared toast and localization to explain `CONTEXT_INVALIDATED`, with a generic Reader-open error for other failures. Logs retain only the error code. A failing regression enters through the actual Stepper callback and verifies the refresh guidance before the implementation change.

## Verification

- Targeted content-runtime suite: 52 passed after the fix.
- Chrome and Firefox production builds passed, including entry-format and ChatGPT content-boundary gates.
- The first concurrent full-suite run had 3196 passes and one 10-second timeout in the unchanged 200-round PageIndex performance case. Its isolated 44-test suite passed. Final `npx vitest run --maxWorkers=2`: 344 files and all 3197 tests passed (132.35 seconds), without changing test timeouts or assertions for that case.
- Real-browser acceptance in this record is Chrome only. Firefox lifecycle acceptance, prolonged sleep, process crash, and unsaved draft restoration after page discard are not claimed.
