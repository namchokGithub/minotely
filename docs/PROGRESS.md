# Progress

Plan: `docs/PLAN.md`. Statuses: `Todo`, `In progress`, `Blocked`, `Done`.

## Open work index

Every item not `Done`. Keep in sync with the sections below.

All M6 and M7 items were tested by the owner and their Security Rules published (2026-12-27). Open: M8.1–M8.21,
done in code and waiting for the owner's manual test; M8.13 also needs `firebase deploy --only firestore:rules`.

## Notes

- No open work. M4.4: first release deployed from GitHub Actions on push to `production` (2026-11-02, D31).
- M1–M4.3 were verified manually by the owner against the real Firebase project (2026-11-02).

### M8 — Linking, reading and safety (2026-12-27)

Owner requests after M7. Each is done in code (type-check, lint and build pass) and waits for the owner's manual
test in the app.

- M8.1 (D113; owner test pending): drafts across tabs and closed notes; version cleanup checks the server first.
- M8.2 (D114; owner test pending): `[[ ]]` links to pages and Backlinks under each page.
- M8.3 (D115; owner test pending): reading place per note, this device only.
- M8.4 (D116; owner test pending): Reading, Editor and Source views.
- M8.5 (D117; owner test pending): Markdown markers shown around the mark under the caret.
- M8.6 (D118; owner test pending): Duplicate a sub-page from the Notes column.
- M8.7 (D119, D120; owner test pending): toggle headings and folding heading sections.
- M8.8 (D121; owner test pending): `#tags` in the text, `#` suggestions, Mod+click searches the tag.
- M8.9 (D122; owner test pending): Focus (dim the rest) and Zoom in (hide the rest) on a block.
- M8.10 (D123; owner test pending): footnotes to a link, a page or text, with the Footnotes popover; Clear
  formatting (Mod+\\); Statistics image previews.
- M8.11 (D124; owner test pending): pasted links as link, banner card or media embed (YouTube, X, Vimeo, Loom,
  Spotify, SoundCloud, Google Maps, Figma, CodePen), resize and align.
- M8.12 (D125; owner test pending): embedded pages or blocks, read only and live; shared pages keep no note ids.
- M8.13 (D126; owner test pending, rules deploy pending): delete protection: rules delete only Trash notes, Undo
  before Delete forever, 30-day copy on this device.
- M8.14 (D127; owner test pending): page tabs for sub-pages, drag reorder in Sort: Custom.
- M8.15 (D128; owner test pending): date chips (`/date`, `@today`, typed days and ranges) and the Timeline view
  (fourth view), bars drag to change the chips.
- M8.16 (D129; owner test pending): Modern Personal Workspace look: floating panels and paper, Library search bar
  and sections, editorial note cards, page actions and a floating formatting bar, property chips, Density,
  Background blur, view and sort per book, Focus mode.
- M8.17 (D130; owner test pending): Living Notebook animations: presets (Disabled / Minimal / Balanced /
  Expressive), speed, custom page and book transitions; Paper Slide, Page Flip, Paper Rise, Ink Reveal, Paper
  Flutter, Gallery Cascade, Book Morph, Fluid Workspace, Paper Unfold, Secret Reveal, mascot reactions.
- M8.18 (D133; owner test pending): Theme color: Default or Custom color with 6 presets or any color; intensity
  and surface tint.
- M8.19 (owner test pending): Appearance Studio (four tabs, Reset per tab) replaces the T menu; Export and View
  Markdown source move to the page ⋯ menu; Go to top in the floating formatting bar; cover crossfade and height
  glide between page tabs.
- M8.20 (D71; owner test pending): Interactive Help Center: Floating, Docked or Full; search, categories, live
  demos, What's new, recent articles.
- M8.21 (D50; owner test pending): moving a sub-page (Move into…, or Move to on its Page line) moves the page and its
  Page line; no line left behind, no double lines.

### M7 — Notion-like editing (2026-11-15)

Owner's list, split into three projects (not images for now): (1) note icon and Table of Contents, (2) blocks in
the editor (`/` menu, callout, code block color, floating toolbar, block `+` and `⠿` controls, block drag and
drop, block actions), (3) nested pages. Markdown shortcuts already exist (input rules).

- M7.25 (approved, D110; Done, owner-tested 2026-12-27): table actions on the TableMap grid (merged
  cells safe), cell color for rows, columns and selected cells, Header row and Header column switches, Sort A → Z /
  Z → A from the column menu, column resize by dragging a column edge with Reset column widths. Merge cells and Split cell in the table bar (Markdown spreads merged cells back). Table templates dropped.
- M7.24 (approved, D106–D109; done in code; Done, owner-tested 2026-12-27): `/` Equation and Inline equation (KaTeX, edit dialog),
  Mermaid diagrams under ```mermaid code blocks, `@` links to other pages, and `/` Toggle blocks (open state on
  this device). New dependencies: `@tiptap/extension-mathematics`, `katex`, `mermaid`, `@tiptap/extension-mention`,
  `@tiptap/extension-details`.
- M7.23 (approved, D105; done in code; Done, owner-tested 2026-12-27): View Markdown source in the T menu and the editor
  right-click menu: a read-only dialog with the page as Export Markdown writes it, line count and Copy all.
- M7.22 (approved, D104; done in code; Done, owner-tested 2026-12-27): Export HTML from the T menu, the editor right-click menu
  and the note row menu: one `.html` file with its own styles, images embedded as data URLs, hidden comments
  left out, sub-page lines linking back to Minotely.
- M7.21 (approved, D89; done in code; Done, owner-tested, rules published 2026-12-27): Properties under the title
  (Status, Priority, Tags; folds, this device), status chip and High/Urgent flag in the Notes list, Filter by
  status in Notes options.
- M7.20 (approved, D88; done in code; Done, owner-tested, rules published 2026-12-27): `isStarred` on notes, star
  button in the note header and Add to / Remove from Starred in note menus, Starred above the books (and rail)
  listing starred notes from every book; opening one opens it in its book.
- M7.19 (approved, D87; done in code; Done, owner-tested, rules published 2026-12-27): Emoji/Icon picker with filter
  (English and Thai), Random, skin tones and 10 icon colors, Recent emoji; "Add icon" picks a random emoji or icon
  from the title; `NoteIconView` everywhere a note icon shows; new dependency `emojibase-data`.
- M7.18 (approved, D86; done in code; Done, owner-tested 2026-12-27): `inlineImage` node in document flow (`/ Inline image` and
  Block ↔ Inline toggle on image toolbar), auto-wrap, independent resize, drag-and-drop reorder, alignment, upload
  and Markdown support without affecting block images or columns.
- M7.17 (approved, D85; done in code; Done, owner-tested 2026-12-27): contextual GFM table controls on hover/focus (column/row
  drag handles, insert/duplicate/delete, GFM `:---`/`:---:`/`---:` column alignment, quick `+` bars, cell selection).
- M7.16 (approved, D84; done in code; Done, owner-tested 2026-12-27): multi-block selection (marquee from background/gutter,
  Shift/⌘+click on `⠿`, Esc from text selection) with group drag-and-drop, floating bar & toolbar group formatting,
  and group Turn into/Duplicate/Move/Delete.
- M7.15 (approved, D83; done in code; Done, owner-tested, rules published 2026-12-27): cover from an https link
  at the top of the page with Change, Reposition and Remove; position and zoom for covers and backgrounds; Gallery
  shows the cover first.
- M7.14 (approved, D76, D77; steps 1–2 done in code; Done, owner-tested, rules published 2026-12-27): paste, drop and Insert
  image → Upload; compress to WebP ≤1920px; upload with spinner, 2 retries and Retry; never saved while
  uploading; blocked on Secret pages. Step 2: each upload is recorded in `users/{uid}/images` (rules, schema;
  not in backups). Step 3 (D78): daily GitHub Actions cleanup, report only until `CLEANUP_DELETE` is `true`;
  owner to add the service account, Cloudinary secrets and Variables. V2 (D79, done in code; publish rules): Data
  menu → Images…: storage used, where each image is used, Delete for unused images via the next cleanup.
- M7.13 (approved, done in code, D75; Done, owner-tested 2026-12-27): ⋯ → View: List, Gallery (cards with cover, as many
  columns as fit) or Grid (2 columns); this device. Cards show top-level pages with a sub-page count.
- M7.12 (approved, D72; steps 1–2 done in code; Done, owner-tested, rules published 2026-12-27): vault in `preferences/vault`
  (master password, recovery key, idle lock, change password, recovery reset); Make secret / Remove secret
  (password asked) in the note menus; encrypted `secret` field; locked view; Export all skips Secret pages.
  Deferred by the owner (step 3): encrypt this device's drafts and versions of Secret pages, include encrypted
  Secret pages and the vault in backups. Done: Secret pages are skipped in suggestions (D80).
- M7.11 (approved, done in code, D71; Done, owner-tested 2026-12-27): Guide panel with filter; phones without shortcuts.
- M7.10 (approved, done in code, D70; Done, owner-tested 2026-12-27): lowlight highlighting (`common` languages, no guessing),
  language menu on each code block, Code theme (8 Highlight.js themes, per device).
- M7.9 (approved, done in code, D66; Done, owner-tested 2026-12-27): `/` 2, 3 or 4 columns, Side by side on the image toolbar and
  `⠿` menu, `⠿` Unwrap columns; Markdown `:::columns` / `:::column`; drag `⠿` to a block's side to make or
  add a column, and `⠿` on blocks inside columns.
- M7.1 (approved, done in code, D46; Done, owner-tested, rules published 2026-12-27): an icon button before the note title picks
  one emoji (32 suggestions, or type/paste any) or removes it; shown in the note list, search, Trash and the
  phone header. New optional note field `icon` in types, rules, backup and the requirement schema.
- M7.2 (approved, done in code, D47; Done, owner-tested 2026-12-27): headings (H1–H3) as short bars at the right edge of the
  editor on 768px and up; hover or focus shows the list, click on the bars pins it, a heading scrolls to it.
- M7.3 (approved, done in code, D48; Done, owner-tested 2026-12-27): `/` block menu (Text, H1–H3, lists, checklist, quote,
  callout, code block, table, divider); Callout block (`:::callout` in Markdown, `!> ` shortcut); floating
  toolbar on a text selection; `+` and `⠿` beside the block under the pointer (768px+, mouse): add below or
  above, drag to move, Duplicate / Turn into / Move to another note / Copy link to block / Delete; code block
  color presets per device. New dependencies `@tiptap/suggestion`, `@tiptap/extension-unique-id`. No images.
- M7.4 (approved, done in code, D49; Done, owner-tested, rules published 2026-12-27): sub-pages up to 3 levels as a tree in the
  Notes column; Add sub-page, Move into…, Move to top level; branch-aware move, delete and restore; breadcrumb
  and Sub-pages list in the note; paths in search and Trash; backup keeps the structure. Spec and plan in
  `docs/superpowers/`.
- M7.5 (approved, done in code, D50; Done, owner-tested 2026-12-27): sub-pages are Page lines in the parent's content; editing
  the line renames the page; `/` Sub-page inserts one; Notes-column Add sub-page / Move into… add one; deleting
  a line keeps the page. The Sub-pages section below the note is gone.
- M7.6 (approved, done in code, D53; Done, owner-tested 2026-12-27): faint completion of words and two-word phrases already in
  the page; Tab accepts, Esc hides; Suggestions toggle in the editor right-click menu; off on touch devices.
- M7.7 (approved, done in code, D55; Done, owner-tested 2026-12-27): pasting an image URL makes an image block; `/` Image by URL;
  resize by handles; "Image unavailable" frame; Lined rows kept. New dependency `@tiptap/extension-image`.
  Uploading image files (Firebase Storage, Blaze plan) is deferred.
- M7.8 (approved, done in code, D59; Done, owner-tested 2026-12-27): Ctrl/⌘+F opens a find bar over the note (all matches
  highlighted, n/total, Enter / Shift+Enter, Match case); ⌘⌥F or Ctrl+H, or the bar's arrow, adds Replace and
  Replace all (one undo step; hidden when locked). Also from a header button and the editor right-click menu.
  New dependency `prosemirror-search`.

### M6 — Sync cost and offline editing (2026-11-03)

- M6.19 (approved, done in code, D69; Done, owner-tested, rules published 2026-12-27): Text font menu in both toolbars (a font key
  on `textStyle`); Font (this note) in Page appearance (`fontFamily` on the note).
- M6.18 (approved, done in code, D68; Done, owner-tested, rules published 2026-12-27): 10 Google Fonts in Settings and the Page
  appearance Font submenu, loaded only when chosen.
- M6.17 (approved, done in code, D65; Done, owner-tested, rules published 2026-12-27): the Background… dialog sets "This note"
  (synced `background` field) or "All notes (this device)"; "Use the default" removes the note's own.
- M6.16 (approved, done in code, D58; Done, owner-tested 2026-12-27): "This note changed on another device" shows both versions
  as a Markdown line diff (other device −, this device +, changed words marked, unchanged runs folded, title
  change on top). New dependency `diff` (jsdiff), loaded only when the dialog opens.
- M6.15 (approved, done in code, D57; Done, owner-tested 2026-12-27): Ctrl/⌘+S syncs at most once per 5 s (a press inside
  that time syncs at its end); New note and Add sub-page (Notes column and `/`) ignore repeats for 1 s; Pin and
  Move up/down for notes and books ignore repeats within 300 ms.
- M6.1 (approved, done in code, D32; Done, owner-tested 2026-12-27): sync a note 30 s after typing stops or at most every 5 min
  instead of 800 ms; nothing is sent while offline; each sync checks Firestore still holds the version the edit
  started from and asks "Keep mine / Use other version" if not. Status shows Saved on this device / Syncing /
  Synced / Offline / Changed elsewhere. Out of scope: opening the app offline (service worker); persistent cache
  followed in M6.2.
- M6.2 (approved, done in code, D33; Done, owner-tested 2026-12-27): `useNotes(bookId)` filters the all-notes listener instead of
  its own query; Firestore uses a persistent IndexedDB cache shared by tabs.
- M6.3 (removed by D102, 2026-12-24): the Raw Markdown toggle is gone; the editor is rich text only. Original
  entry: switch a note body between WYSIWYG and editable Raw Markdown.
  Viewing Raw without edits preserves the original rich formatting. Raw edits use the existing local draft and
  Auto Save flow; unsupported colors and custom highlights may be lost after a Raw edit.
- M6.4 (approved, done in code, D35; Done, owner-tested 2026-12-27): Ctrl/⌘+C puts selected WYSIWYG content on the clipboard as
  plain Markdown rather than rich HTML. Raw Markdown and title inputs keep native copy. The editor context menu
  now copies plain text (M6.7).
- M6.5 (approved, done in code, D36; Done, owner-tested 2026-12-27): English spelling errors are underlined in WYSIWYG; the
  right-click menu offers corrections, Add to dictionary (per account on this device), and Ignore word (until
  the note closes). Raw Markdown and Thai are outside this first pass.
- M6.6 (approved, done in code, D37; Done, owner-tested 2026-12-27): add the Thai Hunspell dictionary and use Thai word
  segmentation alongside English checking. Personal words are separate by language. The public repo credits
  both dictionary sources and includes the Thai GPLv3 license. Segmentation may miss typos that split into
  valid smaller words.
- M6.7 (approved, done in code, D38; Done, owner-tested 2026-12-27): the editor context menu's Copy as text and
  Ctrl/⌘+Alt+Shift+C copy only selected characters with line breaks between blocks. Ctrl/⌘+C keeps copying
  Markdown. The alternate shortcut avoids Chrome's Ctrl/⌘+Shift+C Inspect Element shortcut.
- M6.8 (approved, done in code, D39; Done, owner-tested 2026-12-27): a checked Spell check item in the editor's right-click
  menu turns English and Thai checking on or off for all notes of that account on this device. Off removes
  underlines and suggestions immediately and pauses checking; on rechecks the open note.
- M6.9 (approved, done in code, D13/D40; Done, owner-tested, rules published 2026-12-27): Margin paper = plain page with
  the red margin line; on Lined paper every block is a whole number of 2rem rows so text sits on the lines.
- M6.10 (approved, done in code, D41; Done, owner-tested 2026-12-27): plain text that looks like Markdown is converted on paste
  (Ctrl/⌘+V and the context menu); Ctrl/⌘+Shift+V and code blocks paste raw text.
- M6.11 (approved, done in code, D42; Done, owner-tested 2026-12-27): History button in the note header opens a dialog with
  versions kept in IndexedDB only: Auto (content before the first edit, then at most one per 10 min after a
  successful sync) and Manual (Save version: syncs first, refuses when offline, on a sync error or a conflict);
  read-only preview; 10 Auto + 10 Manual per note. Not in Firestore, Security Rules or JSON backup.
- M6.12 (approved, done in code, D13/D43; Done, owner-tested 2026-12-27): paper lines are drawn on the page column only; the
  area around the page can get a color, an https image, an opacity and a darker/lighter level from Page
  appearance → Background…, saved in localStorage per account on this device.
- M6.13 (approved, done in code, D44; Done, owner-tested 2026-12-27): on 768px and up, clicking the Library title ("Minotely")
  or the Notes/Trash title collapses that column to a 48px rail with one icon button that expands it again;
  state saved per device. The tablet-only Library toggle button in the Notes header is removed. The Library
  rail lists each book's icon (hover shows the name; click opens the book) and Trash.
- M6.14 (approved, done in code, D45; Done, owner-tested 2026-12-27): Page appearance → Page width (this device) sets the page
  column's maximum width: Default 768px, A5, A4, Letter, A3, Full (90% of the editor). Length unlimited;
  per device, not synced.

### M5 — Owner feedback (2026-11-02) — all done

- M5.1: cause found for Markdown import — the file input was cleared before the async handler read the live
  `FileList`, so zero files were imported silently. Fixed; both imports now report a result or the Firestore
  error in a dialog. JSON import had no known defect: owner to retest both.
- M5.2 (approved, done in code): `My Note` → `my-note.md`; any run of non-letter/digit characters becomes `-`;
  Thai and other scripts are kept; empty → `untitled.md`. Backup name unchanged.
- M5.3 (approved, done in code — publish rules): keep the preset swatches and add a free color picker; `color` then also accepts a hex value (rules,
  backup clamping and `bookColorClass` must follow).
- M5.4 (done in code, D25): drag the borders between Library, Notes and Editor on desktop/tablet; remember widths per device.
- M5.5 (done in code): Markdown shortcut `[ ]` plus a toolbar button; Markdown import/export as `- [ ]` / `- [x]`.
- M5.6 (approved, done in code — publish rules): Pin already exists in the note list menu; add Pin and Lock to the note header. Lock = read-only editor
  until unlocked; new stored field `isLocked` (rules, types, backup, requirement schema).
- M5.7 (done in code, D23; spec from the owner's reference image): clicking or placing the cursor in a link shows a
  floating bar above it with, left to right:

  1. **Alias** field — the link text shown in the note (editable).
  2. **Link** field — the URL (editable).
  3. **Open in new tab** button (replaces the reference image's Copy button).
  4. **Remove** button — removes the link and keeps its text as plain text.
  5. Hint `⌥Enter` — keyboard shortcut to open the link in a new tab.

  Link color (owner chose option ก): `#fff200` as a light background tint/underline on links in both themes;
  link text keeps the normal readable text color (`#fff200` text on white is about 1.1:1).

- M5.8 (approved: `@dnd-kit`, done in code, D24): replaces Move up / Move down (D14) for books, and adds dropping a note onto a
  book to move it. Must work with mouse, touch and keyboard.
- M5.9 (done in code, D26): Ctrl/⌘+S flushes Auto Save instead of the browser's Save Page. First right-click opens the app menu
  (note/book actions, editor formatting); a second right-click on the open menu falls through to the browser
  menu. Then a keyboard/screen-reader pass over all buttons.

## Done

| ID    | Item                                                                                           | Status |
| ----- | ---------------------------------------------------------------------------------------------- | ------ |
| M0.1  | Vite + React + TS + Tailwind v4 + ESLint + Prettier baseline                                   | Done   |
| M0.2  | MVP plan and project docs                                                                      | Done   |
| M0.3  | Firebase SDK + env config (`src/lib/firebase.ts`)                                              | Done   |
| M1.1  | Install remaining dependencies + Vitest                                                        | Done   |
| M1.2  | Theme tokens, Light/Dark                                                                       | Done   |
| M1.3  | Responsive shell                                                                               | Done   |
| M1.4  | Routing (SPA rewrite since D19)                                                                | Done   |
| M1.5  | Google Sign-in + guard (any account since D22)                                                 | Done   |
| M1.6  | Firebase Hosting (manual deploy, D19)                                                          | Done   |
| M2.1  | Firestore data layer                                                                           | Done   |
| M2.2  | Security Rules (real project)                                                                  | Done   |
| M2.3  | Book management                                                                                | Done   |
| M2.4  | Note management + Pin                                                                          | Done   |
| M2.5  | Sorting (Updated, Created, A–Z)                                                                | Done   |
| M2.6  | Tiptap editor                                                                                  | Done   |
| M2.7  | Auto Save + status + Dexie drafts                                                              | Done   |
| M3.1  | Paper Styles                                                                                   | Done   |
| M3.2  | Typography                                                                                     | Done   |
| M3.3  | Search                                                                                         | Done   |
| M3.4  | Tags                                                                                           | Done   |
| M3.5  | Motion (CSS, D15)                                                                              | Done   |
| M3.6  | Mobile polish                                                                                  | Done   |
| M3.7  | Trash                                                                                          | Done   |
| M3.8  | Import/Export                                                                                  | Done   |
| M3.9  | Custom sort (Move up / Move down, D14)                                                         | Done   |
| M4.1  | Performance                                                                                    | Done   |
| M4.2  | Accessibility                                                                                  | Done   |
| M4.3  | Security Rules review                                                                          | Done   |
| M5.1  | Bug: import (JSON / Markdown) does nothing, no error shown                                     | Done   |
| M5.2  | Export file names lowercase, no spaces                                                         | Done   |
| M5.3  | Book color: custom color picker (any color)                                                    | Done   |
| M5.4  | Resizable panels: Library / Notes / Editor                                                     | Done   |
| M5.5  | Editor: checklist (task list) tool                                                             | Done   |
| M5.6  | Note Pin + Lock (read-only) from the note itself                                               | Done   |
| M5.7  | Links: hyperlink insert/edit UI + light-yellow `#fff200` link style                            | Done   |
| M5.8  | Drag and drop: reorder books, move note to another book                                        | Done   |
| M5.9  | Keyboard and context menu: Ctrl/⌘+S saves the note, app right-click menu, a11y pass on buttons | Done   |
| M4.4  | Release (GitHub Actions → Firebase Hosting)                                                    | Done   |
| M8.1  | Motion system (D84): menus, layout moves, crossfades, signature moments                        | Done   |
| M7.25 | Advanced tables: grid actions, cell color, header row/column, sort, resize, fit, merge/split   | Done   |
| M6.1  | Fewer Firestore writes, keep editing offline, conflict check on sync                           | Done   |
| M6.2  | Fewer Firestore reads: one notes listener, persistent cache                                    | Done   |
| M6.4  | Copy WYSIWYG selections as Markdown                                                            | Done   |
| M6.5  | English spellcheck in WYSIWYG with custom suggestions                                          | Done   |
| M6.6  | Thai dictionary and bilingual spellcheck in WYSIWYG                                            | Done   |
| M6.7  | Copy plain text from the editor menu or keyboard shortcut                                      | Done   |
| M6.8  | Toggle spell check from the editor context menu                                                | Done   |
| M6.9  | Margin paper style; Lined paper text sits on the lines                                         | Done   |
| M6.10 | Pasted Markdown becomes rich text                                                              | Done   |
| M6.11 | Local version history (Auto and Manual, this device only)                                      | Done   |
| M6.12 | Background around the page (color, image URL, opacity, darker/lighter)                         | Done   |
| M6.13 | Collapse Library and Notes columns to a rail from their titles                                 | Done   |
| M6.14 | Page width presets (Default, A5, A4, Letter, A3, Full 90%)                                     | Done   |
| M6.15 | Rapid ⌘S and repeat clicks do not multiply Firestore writes                                    | Done   |
| M6.16 | Conflict dialog shows what differs (git-like line diff)                                        | Done   |
| M6.17 | Background per note, synced (falls back to the device default)                                 | Done   |
| M6.18 | Editor fonts from Google Fonts (Thai, English, CJK)                                            | Done   |
| M6.19 | Font of selected text and per note                                                             | Done   |
| M7.1  | Note icon (one emoji before the title)                                                         | Done   |
| M7.2  | Table of Contents (Document Outline) at the right of the note                                  | Done   |
| M7.3  | Blocks: `/` menu, callout, floating toolbar, block controls, drag, actions, code color         | Done   |
| M7.4  | Nested pages (sub-pages, up to 3 levels)                                                       | Done   |
| M7.5  | Sub-pages as editable Page lines in the content                                                | Done   |
| M7.6  | Inline Autocomplete (ghost text from the page, Tab to accept)                                  | Done   |
| M7.7  | Images by URL (paste a URL, resize; no file storage)                                           | Done   |
| M7.8  | Find and replace in the open note (Ctrl/⌘+F)                                                   | Done   |
| M7.9  | Columns: images and text side by side (2–4 equal columns)                                      | Done   |
| M7.10 | Code blocks: syntax highlighting, language menu, Highlight.js themes                           | Done   |
| M7.11 | Guide: logo button at the bottom right listing every tool                                      | Done   |
| M7.12 | Secret pages: client-side AES-256-GCM, master password                                         | Done   |
| M7.13 | Notes column views: List, Gallery, Grid (2 columns)                                            | Done   |
| M7.14 | Image upload (Cloudinary, compression, registry, cleanup, Images view)                         | Done   |
| M7.15 | Cover from URL; position and zoom for cover and background                                     | Done   |
| M7.16 | Multi-block selection (marquee, Shift/⌘+click, Esc), group drag & group styling                | Done   |
| M7.17 | Contextual GFM table editor (row/column drag, duplicate, column align, cell selection)         | Done   |
| M7.18 | Inline images in document flow (auto-wrap, resize, drag, align, Block ↔ Inline toggle)         | Done   |
| M7.21 | Page properties: status (11, in 3 groups) and priority; list chip, filter                      | Done   |
| M7.20 | Starred notes: star before the title, Starred shortcut above the books                         | Done   |
| M7.19 | Note icons: emoji with skin tones, colored Lucide icons, random first icon                     | Done   |
| M7.22 | Export HTML: one self-contained file per page, images embedded                                 | Done   |
| M7.23 | View Markdown source (read only, Copy all)                                                     | Done   |
| M7.24 | Equations (KaTeX), Mermaid diagrams, @ page links, Toggle blocks                               | Done   |
