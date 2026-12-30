# Minotely — Features, Settings and Guide

One place to see what the app does, where each setting lives and how to use each tool. The in-app Guide (logo
button at the bottom right, `src/features/guide/guide-content.ts`) is the source for the "How to" parts;
`docs/PROGRESS.md` holds status per milestone, `docs/DECISIONS.md` the reasons.

Contents: [Features](#features) · [Settings](#settings) · [Guide](#guide) · [Owner operations](#owner-operations)

---

## Features

### Library, books and pages

- Library → Books → Notes; each account sees only its own data (Google sign-in).
- Books: color (preset or any color), icon, drag to reorder, live note count (up to 300 live pages per book, including sub-pages).
- Pages: sub-pages up to 3 levels, shown as a tree in the Notes column and as Page lines in the content (click icon
  or title to open; hover Rename button to rename inline).
- Page tabs: above the title of a page with sub-pages (or of a sub-page), the parent and its sub-pages as tabs, in
  the Notes column's order; `+` adds a sub-page, right-click opens in a new tab or Reference View, and in Sort: Custom
  sub-page tabs drag to reorder (same order as the Notes column). The path breadcrumb stays above them. Switching
  tabs crossfades the cover and glides its height.
- Page properties: Status (11 built-in statuses across Not started / In progress / Completed, plus up to 20 synced
  custom statuses with name, group, color and optional description), Priority (Low to Urgent) and Tags under the title;
  the status chip shows in the Notes list, with Filter by status in Notes options.
- Starred: star a note from its header or menu; a small star shows before its title and it keeps its place. Starred
  at the top of the Library lists starred notes from every book.
- Note icon: an emoji (any skin tone) or a colored icon (about 300 Lucide icons, 10 colors); Add icon picks one that
  fits the title, and the picker has a filter (English and Thai), Random and Recent. Tags with filter, pin, lock
  (read-only).
- Sort: Updated, Created, A–Z, Custom (drag in List, Gallery or Grid, or Move up / Move down).
- Recent pages: the clock button next to Trash lists the last 10 pages opened on this device.
- Reading place: a page opens where it was left on this device (after a link, Back, or reopening the tab); a
  `#block-…` link opens at its block instead.
- Readable links: book and page addresses use the title plus a short id (`/books/my-book-a1b2c3/notes/…`);
  Secret pages show `secret-…` instead of the title; old links still open and move to the new address.
- The browser tab icon follows the open page's icon.
- Move notes to another book by drag and drop or the block / note menu.
- Move a sub-page: Move into… in the Notes column, or Move to on its Page line (block menu `⠿`), moves the page
  itself with its sub-pages under the chosen page (Move to also reaches pages in other books); its Page line leaves the old parent and
  shows once in the new one. The page itself and its sub-pages are not offered as targets.
- Notes column views: **List** (Soft Editorial cards with vertical tree guides for nested sub-pages, rounded tag chips with `+N` overflow, semantic status badges, and relative timestamps with full-date tooltips), **Gallery** (per-book **Uniform**, **Masonry**, **Smart Masonry**, or **Manual** layout using Shortest-Column Placement with **Compact**, **Standard**, and **Featured** card sizes ranked by local usage frequency/recency, plus manual Card size overrides; locked Secret pages show a neutral lock placeholder), and **Grid** (Soft Tile Grid with adaptive columns, equal row heights, separated status badges, tag chips, and relative timestamps). Large books (40+ notes) virtualize automatically in List, Grid, and Uniform Gallery.
- Collapsible side columns: clicking the Library title folds Library to a narrow icon rail; clicking the Notes column title (or clicking the already-active Book, Starred, or Trash row in Library) hides the Notes column completely with a Book Fold + Magnetic Snap animation and reopens it when a book is selected.
- Page details: created, last updated, size, characters (with and without spaces).
- Hide preview: per note or for all notes; the list shows gray lines instead of text.
- Trash: deleted notes stay until restored or deleted forever.
- Delete protection: Delete forever and Empty Trash give a few seconds to Undo; then a copy stays on this device for
  30 days (Trash → "Deleted forever on this device" → Restore). The server deletes only notes already in Trash.

### Editor

- Inline WYSIWYG (Tiptap) with live Markdown shortcuts, start-of-line formatting suggestions (`#`, `>`, `!>`, `[!`,
  `<!--`, ` ``` ` + language). Rich text only (D102): Markdown is for paste, import, export, copy and a read-only
  View Markdown source.
- Headings, bulleted / numbered lists, checklists, quotes, callouts, GitHub alerts, hidden comments, tables,
  dividers, line breaks, toggle blocks, equations, Mermaid diagrams, `@` / `[[ ]]` links to other pages.
- Equations (KaTeX): inline or block, from `/` Equation, `/` Inline equation, or typing `$$x$$` / `$$$x$$$`;
  click or Enter to edit in a dialog with a live preview; the LaTeX is searchable.
- Mermaid diagrams: a code block in Mermaid draws its diagram under the code as you type, on an eggshell card; the
  code can be hidden on this device.
- `@` links: type `@` to link another page; the link shows the page's icon and live title (no `@`) and opens it (Ctrl/⌘+click: new tab).
  Deleted pages show faded with "Deleted"; closed Secret pages show "🔒 Secret page" and their titles are never
  stored in other notes.
- `[[ ]]` links: `[[` opens the same menu and searches titles with spaces; typing `[[Title]]` in full links the
  one page with that exact title (otherwise the text stays). Markdown still writes `@Title`.
- Footnotes: select a word, then floating ⋯ / right-click → Add footnote (or `/footnote` after it) and paste a link,
  pick a page or type a source (book, person). The word gets a number (`Xmen¹`, numbered in page order); hover shows
  the source, a click edits it (read only: opens a link or page; Ctrl/⌘+click opens a link). "Footnotes N" in the
  bottom bar lists them with the word each is for: jump, edit, remove. Markdown writes GitHub footnotes (`[^1]` and
  `[^1]: source`) and reads them back; a page source comes back as text.
- Embedded pages: `/embed page` (or `![[Title]]` alone on a line) shows another page read only and live; paste a
  block link (⠿ → Copy link to block) on an empty line and pick Embed page for just that block (a list line with its
  sub-lines, a heading with its section). Header with the page's icon and title, Open and Reference View; long ones
  show more on request. Secret pages show a lock, missing ones "Page not found"; embeds go two deep and never loop.
  Not part of this page's search, statistics or Markdown (`![[Title]]`); shared pages show only "Embedded private
  page".
- Backlinks: under each page, "Linked from N pages" lists the pages that link to it with `@`, `[[ ]]`, a footnote
  or an embed, with the linking line; worked out on this device with no extra reads. Closed Secret pages are not listed.
- Toggle blocks: `/` Toggle; a summary line with content that opens and closes. Open or closed is kept on this
  device only (never saved or synced) and opens by itself when the caret or Find goes inside.
- Dividers: select one for a style toolbar. Solid, Dashed, Dotted, Double, Fade, Wavy, Zigzag, Decorative (an emoji or
  symbol in the middle) and Labeled (short text in the middle); color, thickness, width, alignment, spacing and
  Reset. Save up to 12 presets and set a default style for new dividers (both synced). Markdown keeps `---`
  only.
- Clear formatting (Mod+\\, toolbar, floating ⋯, right-click): removes every inline style from the selected text or
  blocks; links, headings and lists stay.
- Bold, italic, underline, strikethrough, inline code, highlight, keyboard key, sub/superscript, text color, text
  font, alignment, paragraph indent (Tab / Shift+Tab), links with site favicons (globe fallback) and an edit bar
  (alias, URL, color, copy, open, remove; Ctrl/⌘+Click opens in a new tab); hover tooltips on toolbar and floating
  menu buttons.
- Blocks: `/` menu, `+` to add, `⠿` to drag or open actions (duplicate, delete, turn into, move to another note,
  copy link to block, side by side, unwrap columns); selected blocks copy and cut with Mod+C / Mod+X.
- Fold list lines and code blocks: a bulleted, numbered or checklist line with nested lines, or a code block of more
  than three lines, folds with its chevron, `⠿` → Collapse / Expand, the right-click menu (Collapse all / Expand all)
  or Mod+Alt+[ / Mod+Alt+]; a folded line shows how many lines it hides, and a folded code block shows its first
  three lines and "+N lines". Folding is a view only (this device, never saved or synced); hidden lines open when
  Find, the caret or a block link reaches them.
- Fold heading sections: the same chevron left of an H1–H6 hides the blocks under it, up to the next heading of the
  same or a higher level, and shows how many; same menus, shortcuts and rules as list folding.
- Focus and Zoom in on one block (⠿ menu, Mod+Shift+. / Mod+Alt+Z): a list line with its sub-lines, a heading with
  its section, or any block. Focus dims the rest of the page; Zoom in hides it and shows a path back
  (← Whole page / parent lines). The bottom bar shows the mode; Esc, a tap on it, or moving the caret out of the
  block shows the whole page. View only: not saved, synced or kept after reload.
- Typing while scrolled away brings the caret back into view.
- Multi-block selection: marquee drag from the background or page gutter, `Shift+Click` / `Cmd/Ctrl+Click` on `⠿`,
  or `Esc` from a multi-block text selection — drag the whole group, format text across all selected blocks
  (floating bar or top toolbar), Turn into, duplicate, move to another note, or delete in one Undo step.
- Tables: hover or focus a table for contextual column/row handles (drag to reorder columns or body rows;
  click to insert, duplicate, align column `:---`/`:---:`/`---:`, sort rows by the column A → Z or Z → A
  (numbers as numbers), color the row or column, or delete), quick `+`
  row/column bars, multi-cell selection, and auto-fit content with horizontal scroll. The bar above the table:
  alignment, Merge cells and Split cell, Cell color for the selected cells (8 translucent colors), Table options (Header row, Header column on
  or off, Fit to page width switch that follows page width and zoom, Reset column widths) and Delete table. Drag a column's right edge to set its width (desktop; saved and
  synced; other columns keep auto-fitting). Colors and header column show in shared pages and Export HTML, not in Markdown.
  On a list line, `/` Table or the toolbar puts the table under that line inside the same item, so the list goes on
  after it (Markdown writes it indented under the item). On an empty list line the table sits right beside the
  bullet, number or checkbox.
- Columns: 2–4 side by side; they stack on phones.
- Code blocks: syntax highlighting, language menu, Highlight.js theme per block or per device, Copy and
  Delete buttons.
- Pasted Markdown becomes rich text; Ctrl/⌘+Shift+V pastes plain text.
- Right-click menu: acts on the block under the pointer; `Format`, `Turn into` and `Columns` (1–4) submenus, copy as Markdown (Ctrl/⌘+Alt+Shift+C), paste as text or as
  Markdown, find in note, save, View Markdown source, spell check, suggestions, export.
- Find and replace in the note; **Document Outline** for H1–H6 headings in **Compact** (centered minimap),
  **Floating** (pinnable, resizable), or **Docked Sidebar** mode with multi-line titles, expand/collapse heading
  groups, heading search, active scroll spy, reading progress, independent scrolling, responsive mobile overlay,
  and persisted layout/width/collapsed state.
- **Page Statistics**: compact editor status bar (multilingual word and character counts via `Intl.Segmenter`,
  language-adjusted reading time, task completion progress, and live selection stats) with a Detailed Statistics
  popover — Overview (structure counts including collapsed lists, document size and total image size from existing
  metadata), Link Inspector and Image Inspector, with a `Current` / `+ Sub-pages` toggle. Computed locally and
  offline; hidden for locked Secret pages.

### Images

- Add by https link (paste, `/` Image, `/` Inline image, toolbar).
- Upload by paste, drop or **Upload from device…**: compressed to WebP (up to 1920 px), uploaded to Cloudinary,
  retried twice, and finished even after the note is closed. Not on Secret pages.
- Inline images: flow side by side in the same line with automatic wrapping, independent aspect-ratio-locked resize,
  drag-and-drop reordering, Left/Center/Right alignment, and one-click Block ↔ Inline toggle without affecting
  block images or Column Layout.
- Resize by handles, align left / center / right, side by side with the next block.
- Edit image URL; Replace image with a new file (also when the old link no longer loads).
- Loading: images in the content show a placeholder while they load, "Slow to load" after 8 s, and **Reload image**
  in the image toolbar; the cover and the page background fade in and offer Reload when slow or failed. Reload never
  changes the note.
- **Images view**: storage used, where each image is used (notes and Trash), Grid or List view (small thumbnails),
  filter All / In use / Unused, sort Newest / Largest, a spinner and Reload for slow thumbnails, Delete or **Delete
  all unused** (with Undo).
- Daily cleanup (GitHub Actions) deletes images no note uses: asked ones at once, others after 30 unused days.

### Writing help

- Inline suggestions (gray text) from your own notes on this device and common Thai words; Tab accepts, a bar
  offers three choices.
- Suggestion data: browse, search, sort and delete the kept words and phrases (up to 30,000); Clear all.
- English and Thai spell check in the right-click menu, with personal words.
- Secret pages are never counted for suggestions.

### Save, sync and history

- Every edit saved on the device at once (IndexedDB); synced 30 s after typing stops (at least every 5 min).
- Works offline; Ctrl/⌘+S syncs now; gray status = synced. A write the Security Rules reject shows a clear error.
- Changed on another device: a git-like comparison lets you keep either version or both.
- Version history: Auto and Manual versions per note, on this device, with a read-only preview.

### Secret pages

- Title and text encrypted in the browser (AES-256-GCM) before saving.
- Opened only with the master password; a recovery key resets it.
- Locks on reload and after 15 minutes idle.

### Public link sharing

- Share any non-secret note via a temporary read-only link (`/share/:shareToken`) that works without signing in.
- Public viewer shows only the shared note (preserving paper style, cover, background, fonts, images, tables, code
  blocks, callouts, dividers) with no Library, Book, Notes sidebar, or editing controls.
- Visitor reading tools: Find in page, zoom, text size and page width (kept in that browser), page statistics,
  and folding lists and code blocks.
- Modes: **Live** (updates automatically when you save) or **Snapshot** (frozen at publish time with manual update).
- Expiration: `1 hour`, `1 day` (default), `7 days`, or `30 days` — no permanent public links; expired links are
  blocked by Firestore Security Rules.
- Actions: Copy link, Preview as visitor, Regenerate link (replaces old token immediately), Stop sharing, and
  **Shared notes…** management in the Data menu and mobile Settings.
- Privacy: stored in a separate `sharedNotes` collection with hidden comments, sub-page lines, internal links, block
  IDs, and private metadata stripped; `@` links become plain text. Trashing, deleting, or making a note secret stops sharing automatically.
- A link belongs to the account that first published it; a stopped link cannot be published again by anyone
  (D112).

### Appearance

- Appearance Studio (sliders button in the note header): four tabs, Paper, Typography, Visuals and Motion,
  with previews; each setting says whether it is for this note, all notes or this device, and Reset puts the open
  tab back to its defaults. The last tab is remembered on this device. Right-click around the page for the same
  settings as a menu.
- Paper per note: Plain, Margin, Lined, Grid, Dotted (Lined keeps text on the lines).
- Page width: Default, A5, A4, Letter, A3, Full.
- Fonts per note, per selection or for all notes: system fonts and Google Fonts (Thai, English, Chinese,
  Korean, Japanese); size Small / Medium / Large.
- Cover: an https image at the top of the page, as wide as the page; Change, Reposition (drag and zoom
  100–300%) and Remove.
- Background around the page: color or image, per note (synced) or for all notes on this device; image position
  and zoom; page opacity.
- Page zoom 50–200% (desktop and tablet), in the note's ⋯ menu.
- Light, Dark or System theme; Density Compact / Comfortable / Spacious (theme button at the bottom of the
  Library).
- Background blur 0–24px behind the page (this device).
- Floating paper: from 768px the page is a rounded sheet on a soft panel.
- Motion (this device): Disabled, Minimal, Balanced or Expressive; Speed Slow / Normal / Fast; Page transition
  (Paper slide, Page flip, Paper rise, Fade, None) and Book transition (Gallery cascade, Book morph, Fade, None),
  or Auto to follow the preset. Reduced motion in the system turns animations off.
- Theme color (this device): Default (Sage) or Custom color (6 muted presets or any color, muted to fit). Color
  intensity Subtle / Balanced / Vivid; Surface tint None / Soft / Rich. Colors glide when they change.

### Data

- Export a note as Markdown (`.md`), HTML (`.html`) or plain text (`.txt`); import Markdown.
- Export HTML: one self-contained file with its own styles (light/dark, print), images embedded (opens offline and
  never loads from Cloudinary again), equations as MathML, Mermaid diagrams as SVG, folds and toggles open, hidden
  comments left out.
- View Markdown source: the page as Export Markdown writes it, read only, with Copy all (page ⋯ menu or right-click).
- Reading / Editor / Source: a switch at the right of the page stats bar, per page on this device. Reading is the
  page without editing (like Lock, but not synced); Source shows the page as our own tags (`<p>`, `<h2>`, `<b>`,
  `<callout>`, `<mention />`, …) with every attribute that differs from its default, live and read only, with
  Copy all.
- Date chips: `/date`, `@today` / `@tomorrow` + space, or `2026-12-27` (or `2026-12-27..2027-01-05`) + space puts a
  day or a range in the text; click it to change the start, add or remove an end, or remove it. Today is blue, past
  is gray, and red on an unchecked task. In Markdown they are `2026-12-27 → 2027-01-05` and come back as chips.
- Timeline (fourth view in the switch): every bullet, numbered or task line with a date chip as a bar on a Week,
  Month or Quarter scale, nested under its parents (a parent without a date shows the span of its lines) and the
  headings above; a red line for today, weekends shaded, late open tasks red, done tasks gray. Drag a bar to move
  it, drag its ends to change start or end (arrow keys, Shift+arrows for the end); the chip in the text changes and
  Auto Save saves it. Click a line to open it in the Editor; Undated (N) lists lines without a date. Lock makes the
  bars read only.
- **Manual Backup (JSON Schema v2)**: export books, notes, sub-pages, formatting, metadata, custom statuses, and
  image URLs as `minotely-backup-YYYY-MM-DD.json`, with optional Trash, local Version History (this device), and
  encrypted Secret pages (kept as ciphertext, never decrypted); works offline from local cache with a partial-data
  warning and never exports credentials or public share links.
- **Selective Restore**: validate v1/v2 backup files with Zod, preview books/notes/sub-pages in a Tree View with
  Select All / Deselect All, pick Destination Book (Original / Existing / New), and resolve conflicts via
  **Restore as new copy** (remaps IDs, sub-pages, and internal links), **Skip existing**, or **Overwrite
  existing** (saves a local Dexie version snapshot first); works offline with deferred sync, progress bar, and
  error summary. Public sharing is never re-enabled automatically.

### Layout and access

- Desktop and tablet: 3 resizable columns that float as rounded panels; Library and Notes collapse to a rail from
  their titles.
- **Focus mode** (Ctrl/⌘+Shift+F or the note's ⋯ menu): only the page, without the side columns and toolbars.
- Note header: Star, Lock, History, Share, Appearance Studio (sliders button) and ⋯ (Find, Pin, Hide preview,
  Reference View, Zoom, Focus mode, View Markdown source, Export); from 768px the formatting toolbar floats under the
  page, and once the page is scrolled down it shows Go to top.
- **Quick Reference View**: open the current note or any other note in a read-only **Floating** (drag/resize),
  **Split Right**, or **Split Bottom** pane with independent scrolling, Pin (on by default), Minimize, Maximize,
  live updates, note switcher, and saved layout/size. Open from the note header, note `⋯`/right-click menu, block
  menu `⠿`, or text selection toolbar; closes immediately when a Secret note locks.
- Mobile: one screen at a time with a bottom menu.
- App right-click menus (a second right-click opens the browser menu), keyboard shortcuts with hints,
  reduced-motion support, in-app Help Center (an animated mascot at a corner; drag to move; a greeting on open and
  on mouse hover). The mascot opens the Help Center as a Floating window, a Docked side panel or Full screen, with
  search, categories, articles with live demos and shortcuts, What's new and recently read articles; the mode and
  the last article are remembered on this device, and it never changes the open note.

---

## Settings

Where each setting is and whether it follows you to other devices.

### Synced across devices (Firestore)

| Setting                                         | Where                                                 |
| ----------------------------------------------- | ----------------------------------------------------- |
| Font (all notes), Size                          | Appearance Studio → Typography; Settings on phones    |
| Font (this note), Paper                         | Appearance Studio → Typography, Paper                 |
| Background (this note)                          | Appearance Studio → Visuals → Background…             |
| Cover (position and zoom included)              | Hover above the title, or Appearance Studio → Visuals |
| Text font, alignment, code theme of a block     | In the content itself                                 |
| Secret pages (master password, recovery key)    | Data menu or Settings → Secret pages…                 |
| Custom statuses                                 | Status picker under the title                         |
| Divider presets, default style for new dividers | Select a divider → Presets (bookmark button)          |

### This device only (browser storage)

| Setting                                      | Where                                                              |
| -------------------------------------------- | ------------------------------------------------------------------ |
| Theme (Light / Dark / System), Density       | Library footer theme button (Theme also: Settings)                 |
| Motion preset, speed, page/book transition   | Appearance Studio → Motion; Library footer theme button; Settings  |
| Theme color, intensity, surface tint         | Appearance Studio → Visuals; Library footer theme button; Settings |
| Page width, Code theme                       | Appearance Studio → Paper, Visuals                                 |
| Background (all notes), page opacity, blur   | Appearance Studio → Visuals → Background…                          |
| Page zoom, Focus mode                        | Note header ⋯                                                      |
| Notes view (List / Gallery / Grid), sort     | Notes column view switch and ⋯, per book                           |
| Hide preview (one note / all notes)          | Note header ⋯; Data menu; Settings                                 |
| Spell check on/off, personal words           | Editor right-click                                                 |
| Suggestions on/off, Suggestion data          | Editor right-click; Data menu; Settings                            |
| Column widths, collapsed rails, Guide corner | Drag and click in the layout                                       |
| Appearance Studio tab                        | Last tab opened                                                    |
| Help Center mode, last and recent articles   | Help Center header buttons; reading an article                     |
| Document Outline mode, width, pin, groups    | Outline header controls and drag resize handle                     |
| Folded list lines, code blocks (per note)    | Chevron on the line or block; `⠿`; right-click                     |
| Version history                              | History button in the note header                                  |
| Recent pages                                 | Clock button next to Trash in the Library                          |

### Data menu (gear at the bottom of the Library)

- **Backup (JSON):** Export backup…, Restore backup…
- **Storage:** Images…
- **Suggestions (this device):** Suggestion data…
- **Display (this device):** Hide preview of all notes
- **Security:** Shared notes…, Secret pages…

### Settings screen (phones)

Theme, Editor font, Text size, Link color, Hide preview of all notes, Export backup, Restore backup, Secret
pages, Shared notes, Suggestion data, Images, Trash, app version.

---

## Guide

`Mod` = Ctrl on Windows / Linux, ⌘ on Mac. Marked _(desktop)_ = needs a mouse or a wide screen.

### Type to format

| Type                                                                               | Result                                   |
| ---------------------------------------------------------------------------------- | ---------------------------------------- |
| `#` to `######` + space                                                            | Heading 1–6                              |
| `- `                                                                               | Bulleted list                            |
| `1. `                                                                              | Numbered list                            |
| `[ ] `                                                                             | Checklist                                |
| `> `                                                                               | Quote                                    |
| ` ``` `                                                                            | Code block                               |
| `!> `                                                                              | Callout                                  |
| `[!NOTE] ` at the start of a line or quote (also TIP, IMPORTANT, WARNING, CAUTION) | GitHub alert                             |
| `<!-- `                                                                            | Hidden comment                           |
| `<kbd>` `<sub>` `<sup>` `<u>`                                                      | Keyboard key, sub/superscript, underline |
| `**b**` `*i*` `==h==` `` `c` ``                                                    | Bold, italic, highlight, inline code     |
| `<br>`                                                                             | Line break inside a paragraph            |
| `---`                                                                              | Divider                                  |
| `$$x^2$$` in a line / `$$$x^2$$$` on its own line                                  | Inline / block equation                  |
| `@` or `[[` + part of a page title; `[[Exact title]]`                              | Link to that page                        |

With the cursor in inline code, bold, italic, strike or highlight, its markers show around it, muted (shown only, never
saved or copied).

### Blocks

- `/` menu: text, headings, lists, quote, callout, alerts, hidden comment, code, table, image, inline image, 2–4
  columns, divider, toggle, equation, inline equation, Mermaid diagram, sub-page.
- Equation: click it, or select it and press Enter, to edit or remove it.
- Toggle: `/` Toggle wraps the line; ▸ opens and closes it (this device only).
- Toggle heading: `/` Toggle heading 1–3 turns the line into an H1–H3 that opens and closes; or type `# `, `## `,
  `### ` at the start of a toggle's summary. Backspace at its start makes it a plain toggle. Listed in the Outline.
- `+` beside a block _(desktop)_: adds a block below (Alt/⌥ + click: above) and opens the `/` menu.
- `⠿` beside a block _(desktop)_: drag to move; click for the block menu; `Shift+Click` selects a range,
  `Mod+Click` toggles individual blocks. Dragging from the background or page gutter draws a marquee box to select
  multiple blocks (or press `Esc` from a multi-block text selection) to move, format, Turn into, duplicate, move to
  another note, or delete as a group.
- Fold a list line or code block: the chevron left of a bulleted, numbered or checklist line with nested lines
  (shown on hover, always when folded and on touch screens) or at the top right of a code block of more than three
  lines (next to Copy, also in locked notes), `⠿` → Collapse / Expand, or right-click → Collapse all / Expand all.
  A folded line shows how many lines it hides; a folded code block shows its first three lines and a "+N lines" bar
  that opens it. This device only; the note does not change.
- Columns: `/` 2, 3 or 4 columns, right-click → Columns, or drag a block by `⠿` to the left or right edge of another. Backspace at the
  start of a column joins it to the one before.
- Divider: type `---` or `/` Divider (it gets your default style, if set). Click a divider, or `⠿` → Divider
  style, for its toolbar: Style, symbol (Decorative) or Edit label (Labeled), Color, Size and spacing, alignment,
  Reset, and Presets (apply, save as preset, delete, use as default for new dividers, clear default).
- Table: hover or focus a table for column/row drag handles, menus (insert, duplicate, alignment, sort A → Z /
  Z → A from the column menu, row or column color, delete), quick `+` row/column bars, and multi-cell selection. Bar above the table: alignment, Merge
  cells (select two or more cells first) and Split cell, Cell color
  (drag across cells to select them first), Table options → Header row / Header column / Fit to page width (on: fills
  the page and follows its width, keeping column proportions; off: back to the widths before) / Reset column widths,
  Delete table. Drag a column's right edge to resize it _(desktop)_.

### Formatting

- Toolbar: bold, italic, underline, strikethrough, inline code, superscript, subscript, keyboard key, text font,
  color, highlight, alignment, checklist, link, code block, table, image (with hover tooltips).
- Select text for the floating toolbar (includes a `⋯` More formatting menu at the end for underline,
  strikethrough, inline code, keyboard key, sub/superscript).
- Right-click in the editor _(desktop)_: moves the cursor to the clicked block; `Format`, `Turn into` and `Columns`
  submenus, find in note, save, copy as Markdown, View Markdown source,
  paste as text or Markdown, spell check, suggestions, export.
- Links: site favicon before the link (globe fallback); click for the edit bar (color, copy, open, remove); Mod+K
  adds or edits; Ctrl/⌘+Click or Alt/⌥+Enter opens in a new tab.
- Link Banner and Media Embed: paste a link alone on an empty line and pick Link, Banner or Embed (arrows + Enter,
  Esc keeps the link). A Banner card shows the page's title, description, picture and site (looked up once through
  Microlink and stored in the note). Embeds: YouTube, X, Vimeo, Loom, Spotify, SoundCloud, Google Maps, Figma,
  CodePen. Switch between link, banner and embed from the card's buttons or the link edit bar (a link alone on its
  line). Drag the right edge to resize (double-click: full width), align left / center / right from the card's
  buttons, and put two side by side with ⠿ → Side by side with next. Markdown and exports keep the link.

### Images

- Paste an https link, or `/` Image, `/` Inline image, or the toolbar's image button.
- Paste or drop an image file, or Insert image → **Upload from device…**.
- Select an image: align, Block ↔ Inline toggle, Edit image URL (link icon), Reload image (for slow or broken
  images), Replace image (upload icon), Side by side (block images); failed uploads show **Retry upload**.
- Slow cover or background: **Reload** appears on the cover's top right or at the bottom left of the editor.
- Data menu → **Images…** to see storage and delete unused images (removed at the next daily cleanup); switch Grid /
  List at the top.

### Code blocks

- Language: menu at the block's top right on hover; no language = plain text.
- Theme: same menu for this block, or Appearance Studio → Visuals → Code theme for this device.
- Copy and Delete: buttons beside the language menu; Copy also in locked notes, Ctrl/⌘+Z undoes Delete.
- Mermaid: `/` Mermaid diagram or language Mermaid; the diagram draws under the code; `</>` hides the code on this
  device.

### Search and suggestions

- Mod+K: search titles (including unsynced edits on this device), text and `#tags` of every book; locked Secret
  pages match by tags only. A `#term` matches a tag exactly (Tags property or `#tag` written in the page); typing
  `#` lists matching tags with their page counts.
- `#tag` in the text (`#bug`, `#งานค้าง`, `#v2`): drawn as a tag; typing `#` and a letter suggests existing tags;
  Ctrl/⌘+click (or a click in Reading mode or a locked page) searches for it across every book.
- Mod+F: find and replace in the note; move between matches with `↑`/`↓` (or Enter) and close with `Esc` from
  anywhere.
- Tab takes the gray suggestion; ↑ enters the bar of three, ←/→ move, Enter or Tab take, ↓ or Esc leave.

### Notes and pages

- Sub-page: `/` Sub-page, or Add sub-page in the Notes column. Duplicate (⋯ or right-click on a sub-page) makes a
  "(copy)" under the same parent with a Page line at the end of the parent; not for Secret pages.
- `@` / `[[` link: type `@` or `[[`, pick a page with ↑/↓ and Enter; click the link to open, Ctrl/⌘+click for a
  new tab. Backlinks under the page open the pages that link to it.
- Export: page ⋯ menu or right-click → View Markdown source, Export Markdown, Export HTML, Export plain text; also Export
  Markdown / HTML in the note ⋯ menu.
- Note ⋯ or right-click: Details, Make secret, pin, lock, move, delete, and more.
- Editor bottom status bar: live Page Statistics (words, reading time, task progress, selection stats); click for
  the detailed popover (Overview, Links, Images, and `+ Sub-pages`). The Images tab shows a small preview of each
  image (the shared 240px Cloudinary thumbnail for uploads, never the full image; loaded only when the tab is open).
- Notes column ⋯ → View: List, Gallery, Grid.
- Clock button next to Trash: recent pages on this device.
- History button in the note header: version history.

### Keyboard shortcuts

| Action                      | Keys                              |
| --------------------------- | --------------------------------- |
| Bold / Italic / Underline   | Mod+B / Mod+I / Mod+U             |
| Strikethrough               | Mod+Shift+S                       |
| Inline code                 | Mod+E                             |
| Highlight                   | Mod+Shift+H                       |
| Keyboard key                | Mod+Shift+K                       |
| Superscript / Subscript     | Mod+. / Mod+,                     |
| Clear formatting            | Mod+\\                            |
| Checklist                   | Mod+Shift+9                       |
| Code block                  | Mod+Alt+C                         |
| Link                        | Mod+K (in the editor)             |
| Search all notes            | Mod+K                             |
| Find and replace            | Mod+F                             |
| Sync now                    | Mod+S                             |
| Paste as plain text         | Mod+Shift+V                       |
| Copy as Markdown            | Mod+Alt+Shift+C                   |
| Indent / outdent            | Tab / Shift+Tab                   |
| Fold / unfold line or block | Mod+Alt+[ / Mod+Alt+]             |
| Collapse / expand all       | Mod+Alt+Shift+[ / Mod+Alt+Shift+] |
| Focus on block              | Mod+Shift+.                       |
| Zoom in on block            | Mod+Alt+Z                         |
| Accept suggestion           | Tab                               |

---

## Owner operations

Things only the owner runs; agents never do these.

- **Security Rules:** `firebase deploy --only firestore:rules` after any `firestore.rules` change (1.6.0 needs it
  for custom statuses, readable URLs and divider presets / default).
- **App:** push `develop` to `production`; `.github/workflows/deploy-production.yml` deploys Hosting.
- **Image cleanup:** `.github/workflows/image-cleanup.yml`, daily (around 03:00 UTC, GitHub may delay it) or Run workflow by hand.
  - Report only until the repository variable `CLEANUP_DELETE` is `true`.
  - A manual run deletes only when `CLEANUP_DELETE` is `true` **and** "Delete files" is ticked.
  - Logs: Actions → Image cleanup → a run → job `cleanup`.
  - Deleted Cloudinary files cannot be recovered.
- **Secrets:** Cloudinary API secret and the Firebase service account key live only in GitHub Secrets.
