# Mind Map Tool: Application Specification

Status: **draft**. Answers to the open questions in §3 turn into decisions in §4.

## 1. Requirements so far

1. Google sign-in; maps are saved to Google Drive as `MindMapTool/<Map>/`.
2. Maps are stored in an easily parsable text format (see §4).
3. Export to SVG and PNG.
4. Pages: **Mind mapping** (toolbar: import / export / Google connection;
   several maps open in sections, only the current one is loaded),
   **Parser** (in-order walk of the nodes, focused node and note, "n of N"),
   **Settings** (theme, language, about, tips, commit hash in the footer).
5. Each node has a note; notes may contain images, stored in `<Map>/images/`.
6. Sub-mind maps: a node can be another map; a toggle shows or hides it;
   editing it in the parent edits the sub map's own file.
7. Dark and light theme.
8. English only, architecture ready for translation.
9. Hosted on GitHub Pages; the build's commit hash is shown.

## 2. Stack

Inherited from OpenPoseWebGUI, see [README](../README.md).

## 3. Open questions

None.

## 3b. map.json (draft)

```json
{
  "schema": 1,
  "name": "Photosynthesis",
  "language": "en",
  "version": 3,
  "updatedAt": "2026-12-12T10:00:00Z",
  "root": {
    "id": "n1",
    "title": "Photosynthesis",
    "note": "Plants turn **light** into sugar.",
    "colour": "green",
    "icon": "🌱",
    "tags": ["biology"],
    "collapsed": false,
    "children": [
      { "id": "n2", "title": "Light reactions", "note": "" },
      { "id": "n3", "subMap": { "folder": "Calvin-cycle", "visible": false } }
    ]
  }
}
```

Child order is the clockwise order in the radial layout. `id` is optional on input (the app assigns it). A node with `subMap` has no title, note or children of its own; it may carry `colour`. When its sub-map is unavailable it is shown with its folder name and a ⚠️ marker.

## 4. Decisions

| # | Decision |
| - | -------- |
| D1 | Drive scope: `drive.file` (least privilege). The app only sees files it created. |
| D2 | Map format: JSON, nested `children` arrays. |
| D3 | Notes are Markdown; images are relative links into `images/`. |
| D4 | A sub-map is referenced by its folder name under `MindMapTool/`. |
| D5 | Maps made elsewhere are brought in with the Google Picker (grants `drive.file` access). |
| D6 | Autosave to Drive (debounced) with an IndexedDB cache; conflict detection across devices. |
| D7 | Auto-layout tree, no stored coordinates. |
| D8 | Parser: selectable walk order (in-order, pre-order, post-order), "n of N" counter. |
| D9 | Conflict (file changed on another device): the user is asked which version to keep. |
| D10 | A map has an immutable folder name (set at creation, used for sub-map references) and an editable display name. |
| D11 | Pasted or imported images are converted client-side to one lightweight format; no size limit for now. |
| D12 | Works signed out from the IndexedDB cache; maps can be imported and saved locally as folders. The app itself needs a connection to GitHub Pages: no service worker. |
| D13 | Images are converted to WebP. |
| D14 | Local folders use the File System Access API where available; otherwise zip import/export with the extension `<name>.mindmap.zip`. |
| D15 | Offline edits sync to Drive on reconnect, using the D9 conflict flow. |
| D16 | Settings: theme (light/dark/system), language (English), autosave delay slider 1 to 60 minutes (shown only when the build has a Google client, like the Drive connection), default export format (default PNG), clear local cache (warning header and a confirmation popup). |
| D17 | Node fields: id, title, note, children, collapsed, colour, icon, tags. A child inherits its parent's colour unless it sets its own. No cross-links (pure tree). |
| D18 | Several maps open as tabs; only the active one is loaded. |
| D19 | Hash routing (`/#/parser`) for GitHub Pages. |
| D20 | Google Identity Services token flow, browser only, no backend. |
| D21 | A sub-map's shown/hidden toggle is stored in the parent node. |
| D22 | The data structure is strictly parent to child; cycles are not allowed (a sub-map link that would close a loop is refused). |
| D23 | Deleting a sub-map node only detaches it: the sub-map's folder stays and is deleted from inside the app by opening it and choosing delete. |
| D24 | `map.json` is the source of truth and references other files by name. |
| D25 | Images no longer referenced by a note are deleted; re-uploading is the user's job. |
| D26 | Radial layout. |
| D27 | SVG rendering, provided pan, zoom and selection stay as practical as on canvas; otherwise revisit. |
| D28 | Undo/redo replays the latest reproducible actions. Drag-to-reparent sets a new parent. Arrow keys move the selection along links: from a node, an arrow selects the link in that direction, the same arrow again moves to the node it points to, and up/down switches between links placed above or below. |
| D29 | No HTML in notes. |
| D30 | Conflicts: each save increments a `version` counter (with a date) in `map.json`; a mismatch with the remote version means it changed elsewhere, so the user is asked (D9). |
| D31 | A locally saved map keeps its link to its Drive folder. |
| D32 | Export is self-sufficient: whole map, sub-maps included, PNG sized to fit the whole map, transparent background, named `<map_name>-<save_count>.<format>`. |
| D33 | Parser: empty notes are not skipped; sub-maps are skipped but their parent node is shown, as a sign that a sub-map exists and can be loaded then parsed separately. |
| D34 | Settings page tips and about text are lorem ipsum for now. |
| D35 | Translations use i18next. |
| D36 | Markdown via `react-markdown` + `remark-gfm`, no raw-HTML plugin; images only from `images/`, links only `http(s)`. |
| D37 | Google access sits behind a `DriveClient` interface: real GIS/REST implementation, in-memory fake in tests, Playwright stubs Google's script and `googleapis.com`. |
| D38 | Browsers: last two versions of Chrome, Edge, Firefox and Safari. Safari WebP encoding is not worked around. |
| D39 | Cross-file cycles: the renderer tracks the maps already rendered and renders each map once, so recursion stops. |
| D40 | The version-counter race window is accepted. |
| D41 | A sub-map already rendered elsewhere (D39) shows a "shown elsewhere" marker on its node instead of rendering again. |
| D42 | TypeScript only: strict mode, `allowJs` off, no `any`, no `@ts-ignore`; `just lint-ts-only` rejects `.js`/`.jsx`/`.mjs`/`.cjs` files. |
| D43 | Export roles: `map.json` is the "technical heart", readable by any AI; PNG/SVG are the plain image export for everyone; the `.mindmap.zip` is the complete project (alternative to Drive, backups). |
| D44 | AI connectivity: a toolbar button plus a tool dropdown opens the chosen AI tool with a prepared prompt that explains the app and the JSON format to output. Its last section invites the user to add what the tool cannot deduce (e.g. the goal of the AI work). Pattern taken from `~/Prompter` (link template with `{prompt}`, confirmation dialog, copy plus open, home-URL fallback when the link is too long). |
| D45 | Scenarios: (a) generate a map from scratch with an AI, then import and parse it; (b) export a map the user wrote, let an AI review it, import the updated JSON. No images in the AI exchange yet. |
| D46 | JSON hand-off: embedded in the prompt when the link stays under the length limit; otherwise the prompt says "attached map.json", the app downloads the file and opens the tool, and the user attaches it. |
| D47 | The AI receives only the current map; sub-map nodes stay references by folder name and the prompt tells the AI not to modify them. |
| D48 | Importing an AI's JSON: schema validation, then a diff of added/changed/removed nodes, then confirmation; undoable. Validation details are hidden from the user, who is offered a "copy" button for a message to send back to the AI tool, with a hint to do so. |
| D49 | First AI tools: ChatGPT, Claude, Gemini, Mistral. Each has a link template and home URL, fixed in the app (not editable in Settings, see D64). Pre-fill behaviour per tool: see D50. |
| D50 | Link templates, from third-party tests of Nov 2026 (observed, none documented as stable by the vendors): Claude `https://claude.ai/new?q={prompt}` pre-fills and does not send; ChatGPT `https://chatgpt.com/?q={prompt}` pre-fills when signed in but sends at once when signed out; Mistral `https://chat.mistral.ai/chat?q={prompt}` sends at once; Gemini has no working pre-fill, so the app copies the prompt and opens `https://gemini.google.com/app`. The shipped values must be re-tested. |
| D51 | The AI assigns no ids: the app assigns ids to new nodes on import; existing ids are preserved and the prompt tells the AI to keep them. |
| D52 | The AI button sits in the Mind mapping toolbar beside import/export, slightly more eye-catching and with the tool's logo; the tool is chosen from a dropdown. |
| D53 | Scenario (a) is available as soon as an empty map is open: instead of an empty or absent JSON, the prompt carries a default showcase `map.json` that demonstrates the structure, with an instruction not to keep any placeholder data. |
| D54 | The prompt is English and asks the AI to write the JSON content in the user's language. |
| D55 | The language the AI is asked to write in is the browser language (`navigator.language`). |
| D56 | Before leaving for an AI tool, a dialog shows the full prompt with a copy button, warns that the destination may send it on its own (per D50) and that a third party receives it, and offers two ways to open the tool: with the prompt pre-filled in the link, or without it (the user pastes). Cancel is the default. |
| D57 | Colours are names from a fixed palette; the theme chooses the shade; unknown names are ignored. |
| D58 | Icons are emoji characters. |
| D59 | A sub-map node is only a pointer: it carries the sub-map's folder name and its `visible` flag. Its title and note come from the sub-map's own root; the sub-map is out of scope of the parent map. It has no children of its own. |
| D60 | `map.json` header: `schema`, `version`, `updatedAt`, `name`, `language`, then `root`. |
| D61 | Palette: red, orange, yellow, green, teal, blue, purple, pink, gray. |
| D62 | A pointer node may carry its own `colour`; when its sub-map is unavailable it shows the folder name and a ⚠️ marker. |
| D63 | `language` is a BCP 47 code (`fr`, `en-GB`). |
| D64 | No AI link-template settings: the four tools' links and home URLs ship with the app (supersedes the editable links of D49). |
| D65 | The Mind mapping toolbar is resizable by dragging its bottom line (or with the arrow keys on it): from its full height down to the line alone. The height is kept in the settings. |
| D66 | The main node stands out: bold title, one size step bigger. It has nothing to inherit, so its colour select offers no "Inherit from parent"; a new map's main node gets a random palette colour (maps made earlier show "None" until one is picked). |
| D67 | Node size grows by a factor of 1.22 per generation below the node, so grandparents stand out (before the depth boost of D83, in A → B → C: C 14 px, B 17 px, A 21 px), capped at five generations; the outline thickens with it. Nodes with children are ovals, leaves rectangles. A folded node keeps its size and shape. |
| D68 | A folded node shows its number of hidden children as keycap emoji (3️⃣, 🔟, 1️⃣2️⃣) on its top-right corner, replacing the inline `+n` badge. |
| D69 | Each topic node with room for a child has a single "+" bubble, shown on hover (or when selected, for touch): pointing up on a lone main node, away from its parent when it has no children, otherwise into the widest gap between its links. It scales with its node. Clicking it adds a child placed there in the clockwise order, selects it and opens its title for typing. It is gone once the node has eight children (D77). |
| D70 | Tags are edited as chips: each removable with ×, Backspace in the empty field removes the last one, and the field adds a tag on Enter, a comma, leaving the field or picking a suggestion. Suggestions are the tags of the loaded maps. Tags live only in the nodes, so a tag no node carries is gone. |
| D71 | A "Filter" dropdown at the top right of the map lists the map's tags; nodes carrying a checked tag are highlighted and the others faded. The filter is not saved. |
| D72 | The node panel is resizable by dragging its left edge (or the arrow keys on it), from 240 px to 70 % of the window; the width is kept in the settings. |
| D73 | The map is fully usable from the keyboard. Typing a character on a selected node replaces its title in the on-node field (D76). An arrow selects whichever lies closer to its direction: a link (D28) or the node's "+" bubble; from the bubble the opposite arrow or Escape steps back, and Enter or Space adds the child. Shortcuts avoid printable keys: Enter or Insert adds a child, Space or F2 edits the title, Shift+Enter adds a sibling, Shift+Space folds a node or shows/hides a sub-map, Page Up / Page Down zoom and Home fits the map. |
| D74 | A "Full screen" button at the bottom right of the map puts the page in full screen showing only the map, edge to edge: no header, toolbar, tabs or node panel; dialogs stay usable. It is hidden where the browser offers no Fullscreen API. |
| D75 | Layout (refines D26): the main node's children share the full circle by leaf count; below them, a node's children fan out only within the tangents from it to the next ring (±acos(r/r′)), so branches grow outward and never wrap round the main node. A crowded ring moves outward until its nodes no longer overlap. |
| D76 | A node's title is also edited on the node itself, in a field drawn over it, opened by double-click, Space/F2, typing on the selected node (which replaces the title) and on every new node. Enter saves as one undo step and returns to the map, Escape cancels, leaving the field saves. The node panel keeps its live title box as well. |
| D77 | A node has at most eight children: adding (bubble, keyboard, panel) and moving into a full node are refused, with a message. Larger maps from elsewhere still open. |
| D78 | Icons are picked from a grid of 64 emoji opened from the panel (plus "No icon"), by click or with the arrow keys, Enter and Escape; an icon from elsewhere that is not in the grid is still shown. |
| D79 | Deleting a node that has grandchildren asks for confirmation first, naming how many nodes go with it (Cancel is the default); nodes with children only, and leaves, are deleted at once. Undo restores either. |
| D80 | At 800 px wide or less, the node panel sits below the map and shares the window with it; its height is resizable by dragging its top edge (from 80 px to 60 % of the window) and kept in the settings. |
| D81 | Every resize line shows a grip. Enter on a focused line cycles its area through fully visible, half and hidden; "fully visible" is the full height for the toolbar and the default size for the node panel. |
| D82 | The header and footer use a darker background than the rest of the page, in both themes. |
| D83 | Most maps stop at depth 3, so nodes one and two links from the main node are bigger by default: ×1.25 at depth 1 and ×1.12 at depth 2, on top of D67. Depth is counted through sub-maps. The boosted size is capped at the five-generation size, so no branch outgrows the main node. |
| D84 | The Drive connection survives a page reload: the access token and its expiry are kept in `sessionStorage` (this tab only) and restored on startup without a pop-up. It lasts as long as the token, about one hour; after that the user signs in again with one click, since the token flow (D20) has no refresh token and a pop-up needs a click. Signing out removes it. The `drive.file` scope and the short lifetime bound the exposure to injected scripts. |
