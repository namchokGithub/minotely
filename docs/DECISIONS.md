# Decisions

Non-obvious architectural choices. Newest last.

## D1 — No Edit/Preview toggle (2026-11-01) — raw editing added by D34, removed by D102

The editor is inline WYSIWYG and always editable. The roadmap's "Edit/Preview" item is removed because it
contradicts the editor requirement. Raw Markdown source editing was added later by D34.

## D2 — Owner-only sign-in (2026-11-01) — superseded by D22

Only the owner's Google account may use the app. Enforced in Firestore Security Rules
(`request.auth.token.email == <owner email>` and `email_verified == true`, plus `request.auth.uid == uid`).
The client also checks `VITE_OWNER_EMAIL` to sign out other accounts with a clear message; this is UX only,
the rules are the security boundary.

## D3 — BrowserRouter with 404.html fallback (2026-11-01) — superseded by D19

GitHub Pages has no SPA rewrites. Use `BrowserRouter` (`basename` = `import.meta.env.BASE_URL`) and copy `index.html` to `404.html` at deploy time,
so Pages serves the app for any path and the router resolves it. Clean URLs instead of `HashRouter`. The build
reads `BASE_PATH` (`/<repo>/` in CI, `/` locally).

## D4 — Client-side search (2026-11-01)

Firestore has no full-text search. One owner means a small data set, so search runs in the browser over each
note's `title` and derived `plainText`. No external search service.

## D5 — Merged roadmap (2026-11-01)

The six requirement phases are merged into four milestones (see `docs/PLAN.md`). Tags (P1, missing from the
original roadmap) go to M3.

## D6 — Real Firebase only, no emulator or mocks (2026-11-01)

The app connects to the owner's real Firebase project, configured through `.env.local` (template:
`.env.example`). No Firebase Emulator, mock server, or mocked Firebase SDK. Security Rules are verified against
the real project (Firebase Console Rules Playground and manual checks with the owner and a non-owner account).
All verification is manual by the owner; agents do not write automated tests (see Testing policy in `AGENTS.md`).

## D7 — Popup sign-in (2026-11-01)

Use `signInWithPopup`, not `signInWithRedirect`. Redirect sign-in on a domain other than the Firebase Hosting
`authDomain` breaks in browsers that block third-party storage. Since D19 the app is served from the same
Firebase Hosting domain, so redirect would also work; popup stays because it keeps the editor state intact.

## D8 — shadcn/ui generated code (2026-11-01)

shadcn/ui is initialised with the `radix-nova` style and the `cn` package (shadcn's clsx + tailwind-merge
replacement). Files in `src/components/ui/` are generated: ESLint's `react-refresh/only-export-components` is
off there because they export variant helpers next to components.

## D9 — Deleting a book moves its notes to Trash (2026-11-01)

Deleting a book removes the book document and soft-deletes (`deletedAt`) its notes in one batch, so nothing is
lost. Restoring a note whose book no longer exists is handled with Trash in M3.

## D10 — Note content stored as a JSON string (2026-11-01)

`content` holds Tiptap JSON serialized with `JSON.stringify`. Firestore limits nested maps/arrays to 20 levels,
and nested lists or tables in Tiptap JSON exceed that quickly. The string keeps the format Tiptap JSON while
avoiding the depth limit.

## D11 — Realtime listeners into TanStack Query, sorting in the client (2026-11-01)

Books and notes are read with Firestore `onSnapshot` listeners that update the TanStack Query cache
(`src/lib/use-snapshot-query.ts`), so other devices' edits appear live. Note queries use only equality filters
(`bookId`, `deletedAt == null`), which need no composite index; sorting and pinned-first ordering run in the
client. New books and notes get a client-generated id so the UI can navigate before the write is acknowledged.

## D12 — Auto Save and local drafts (2026-11-01)

Each edit is written to a Dexie draft immediately and to Firestore after an 800 ms debounce; failed writes retry
every 5 s and on `online`. The draft is deleted only after Firestore acknowledges a write containing the latest
edit. When a note opens and a draft exists, the draft wins and is saved again (unsaved local text is never
dropped; a newer edit from another device is overwritten in that case). Pending edits flush when the tab is
hidden or the note is closed. Timing, offline behaviour and the overwrite rule are replaced by D32.

## D13 — Paper style per note, typography per user (2026-11-01)

`paperStyle` is stored on each note and drawn as a CSS background on the page column (the centred block, 768px wide by default and set by D45, that
holds the text; since 2026-11-15, before that on the whole editor scroll area), so lines stop at
the page edges; not aligned to text lines. Lined paper also has a red margin line left of
the text (Margin paper, added 2026-11-15, is that line on a plain background), inside the content column, with extra left padding so the line never crosses text. Font family and size are one setting for all notes,
stored in `users/{uid}/preferences/settings` so they follow the owner across devices.

## D14 — Custom sort with Move up / Move down (2026-11-01) — books: drag added by D24

Books and notes have a numeric `order` (notes created before M3 fall back to `createdAt` in ms). Reordering swaps
the `order` of two neighbors in one batch, from the item menu. It works with mouse, keyboard and touch without a
drag-and-drop dependency; drag can be added later if wanted.

## D15 — Motion with CSS, not the Motion library (2026-11-01) — replaced by D84

The required motion (sidebar width, note fade-in, hover colors) is done with Tailwind transitions and
`tw-animate-css` at 150–250 ms, plus a global `prefers-reduced-motion` override. The Motion library is not
installed; add it only if an interaction needs more than CSS.

## D16 — Import/Export formats (2026-11-01)

- JSON backup: all books and all notes outside Trash, with an `app`/`version` header. Import always adds new
  documents with new ids (never overwrites); notes whose book is not in the file are skipped.
- Markdown: per-note export and multi-file import into the current book through `@tiptap/markdown`. A leading
  `# Heading` becomes the title. Text colors have no Markdown form and are dropped; highlights use `==text==`.
- Export file names are lowercase with `-` instead of spaces and symbols (Thai letters kept), e.g. `my-note.md`.
- Imports wait for the Firestore write and always end with a result dialog (count, unreadable files, or the
  error), never silently.

## D17 — Security Rules check paths and shapes (2026-11-01)

Rules allow only `books`, `notes` and `preferences/settings` under `users/{uid}`, and validate field names, types,
enums and size limits on create/update; `createdAt` is immutable. Import code clamps values to the same limits
(title 200, book name 80, 20 tags, known paper styles). Review steps: `docs/SECURITY.md`.

## D18 — Code splitting by route and feature (2026-11-01)

Firestore is initialised in `src/lib/firestore.ts`, apart from Auth in `src/lib/firebase.ts`. The signed-in app
(`AppLayout`), the editor (Tiptap) and the Markdown converter load with `React.lazy` / dynamic `import()`, so
the sign-in screen loads React, the router and Firebase Auth only (~480 kB, ~153 kB gzip; was 1.72 MB).
Manual vendor chunk groups were tried and dropped: Rolldown pulled shared dependencies into them, so the entry
chunk imported them again.

## D19 — Firebase Hosting with manual deploy (2026-11-02) — deploy trigger replaced by D31

Replaces GitHub Pages + GitHub Actions (D3, M1.6). The site is hosted on Firebase Hosting and deployed by the
owner with `firebase deploy --only hosting` from a local machine; the build reads `.env.local`, so no secrets
live in GitHub. `firebase.json` rewrites every path to `index.html` (clean `BrowserRouter` URLs at `/`, no
`basename`, no `404.html` copy) and caches hashed files under `/assets/` for a year; every other path (`index.html` and SPA routes) is
`no-cache`, so a new deploy is picked up on the next load. Rules deploy separately with
`firebase deploy --only firestore:rules`. The GitHub Actions workflow and the
`BASE_PATH` build option were removed.

## D20 — Custom book colors (2026-11-02)

`books.color` is a preset key (`gray` … `pink`) or a custom `#rrggbb` chosen with the native color input.
Presets render with Tailwind classes, custom colors with an inline `color` style (`bookColorStyle`). Rules and
backup import accept only those two forms; anything else falls back to `gray` on import.

## D21 — Note lock is read-only editing, not security (2026-11-02)

`notes.isLocked` makes the editor, title, tags and formatting toolbar read-only until the owner unlocks it, to
prevent accidental edits. Paper style, pin, move and delete stay available. Rules only check it is a boolean
(missing on older notes); they do not block edits to locked notes, because only the owner can write anyway.
Toggling lock does not change `updatedAt`.

## D22 — Any Google account, private data per user (2026-11-02)

Replaces D2. Any Google account can sign in; there is no owner email in the rules, the app or `.env`. Rules
allow a request only when `request.auth.uid` matches the `users/{uid}` path and the sign-in provider is
`google.com`, so each account sees only its own books, notes and settings. Trade-off: strangers who find the URL
can create their own data and use the project's quota. `src/features/auth/owner.ts` and its test are unused and
kept until the owner decides to remove them.

## D23 — Link editing bar and link style (2026-11-02)

Links use Tiptap's Link (from StarterKit) with autolink and link-on-paste. A Tiptap `BubbleMenu`
(`src/features/editor/link-bubble.tsx`) appears above the link under the cursor with Alias, URL, Open in new tab,
Remove (unlink, keep text) and the `⌥Enter` / `Alt+Enter` hint; the same shortcut works in the editor. Only
`http(s):`, `mailto:` and `tel:` links are opened. Links are styled with a `#fff200` tint and underline while the
text keeps the body color (owner chose this over yellow text, which is ~1.1:1 on white). Locked notes are not
editable, so links there open as normal anchors.

Checklists use `TaskList` / `TaskItem` from `@tiptap/extension-list` (nested allowed); `[ ] ` starts one, and
Markdown import/export uses `- [ ]` / `- [x]`.

## D24 — Drag and drop with @dnd-kit (2026-11-02)

One `DndContext` (`src/app/library-dnd.tsx`) spans the Library and Notes columns. Books are sortable; a dropped
book gets the midpoint `order` of its new neighbours (one write, no renumbering; float precision allows many
moves before ties, and ties only fall back to list order). Notes are draggable and drop onto a book under the
pointer to move there. Mouse drags start after 6 px and touch drags after a 250 ms press, so clicks, links and
scrolling keep working. Move up / Move down (books) and Move to (notes) stay in the ⋯ menus as the keyboard and
screen-reader path, so the rows keep their link semantics instead of becoming drag buttons. On mobile the two
columns are separate screens, so moving a note between books uses Move to.

## D25 — Resizable columns without a library (2026-11-02)

Library and Notes widths are set by two splitters (`src/app/resize-handle.tsx`, `role="separator"`): drag, or
←/→ by 16 px, Home/End for min/max, Enter or double-click to reset. Saved widths live in the persisted UI store
(per device, `localStorage`). Limits: Library 180–400 px, Notes 220–520 px. At render, `fitWidths` shrinks
Notes then Library so the editor keeps at least 320 px; saved values stay unchanged. Mobile has no splitters.
`react-resizable-panels` (shadcn Resizable) was not added: two fixed-side columns plus a flexible editor need
only this much.

## D26 — Keyboard save, app right-click menus, shared menu items (2026-11-02)

- Ctrl/⌘+S never triggers the browser's "Save page". With a note open it writes the pending edit at once
  (`saveNow`); with nothing pending the status shows "Saved".
- Right-click on a book row, a note row or the note body opens the app's menu (`AppContextMenu`, Radix Context
  Menu). Right-clicking again while it is open, or within 600 ms after it closed, lets the browser's own menu open
  (spell-check, inspect, etc.). The keyboard Menu key / Shift+F10 opens the app menu too.
- Row actions are written once as a function of a `MenuKit` (`src/components/menu-kit.ts`) and rendered in both
  the ⋯ dropdown and the right-click menu, so the two never drift.
- Note-body menu: Cut, Copy (rich, via the editor's own copy), Paste as text (Clipboard API; needs permission),
  Bold, Italic, Highlight, Link, Checklist, Code block, Select all. Locked notes show Copy and Select all only.
- Accessibility: toolbar and search buttons expose `aria-keyshortcuts` and show the shortcut in their tooltip;
  checklist checkboxes are labelled "To do / Done: <text>".

## D27 — Ctrl/⌘+K is the link shortcut inside the editor (2026-11-02)

Inside the note body Ctrl/⌘+K inserts a link (selection → link, no selection → "link" placeholder) or, when the
cursor is on a link, moves focus to the link bar's URL field; Enter/Esc return to the text. This matches common
editors (Google Docs, Notion). Everywhere else, and in locked notes, Ctrl/⌘+K still opens search: the editor
handles the key first and the global search listener ignores already-handled events. Toolbar Link, right-click
Link / Edit link and the shortcut share `insertOrEditLink` (`src/features/editor/links.ts`). Trash rows also get
the right-click menu (same `MenuKit` items as their ⋯ menu).

## D28 — Toasts with sonner (2026-11-02)

Short, non-blocking feedback uses `sonner` through shadcn's `Toaster` (`src/components/ui/sonner.tsx`). The
generated component used `next-themes`; it now reads the theme from the UI store and `next-themes` was removed.
The `Toaster` is mounted in `AppLayout`, not the app root, so the sign-in bundle stays small (D18). First use:
drag and drop (D24) shows "Moved … to …" with an Undo action, and failures show an error toast. Result dialogs
(`MessageDialog`) stay for imports, where the user should read the outcome. Toasts show at the top right under the header
row (64 px down, every size), as a solid card with a border, a deeper shadow and colored icons, so they are
noticed (2026-12-03; before: bottom right, above the Guide button).

## D29 — Note count per book, counted in the client (2026-11-02)

The Library shows how many notes (outside Trash) each book has. Counts come from the live `useAllNotes`
listener (the same query search uses), grouped by `bookId`, so they update immediately on create, move, delete
and restore, and need no stored counter, extra writes or rule changes. Trade-off: the signed-in app reads every
non-deleted note once per session (one Firestore read per note, then only changes). If libraries grow large,
switch to a stored `noteCount` or Firestore count aggregation.

## D30 — Mobile bottom menu and Settings screen (2026-11-02)

Below 768 px a fixed bottom menu has Books (`/`), Notes and Settings (`/settings`); it is hidden in the editor to
leave room for writing and the keyboard. Notes opens the last opened book (`lastBookId`, persisted per device)
or, if there is none or it was deleted, `/notes` ("Select a book" + Browse books). Settings is phone-only:
Theme, editor font and size (the synced setting from D13), and a link to Trash; on 768 px and up `/settings`
redirects to `/`, where the sidebar footer and the Aa menu cover the same controls. Account, sign out and backup
stay in the Library footer on every size. Toasts sit at the top right (D28).

## D31 — Deploy from GitHub Actions on push to `production` (2026-11-02)

Replaces D19's manual-only deploy (hosting choice, rewrites and caching from D19 stay). Pushing to `production`
runs `.github/workflows/deploy-production.yml`: install, `pnpm lint`, then `FirebaseExtended/action-hosting-deploy`
to the live channel; `firebase.json`'s `predeploy` does the single `pnpm build`. Build config comes from repository
**variables** (`VITE_FIREBASE_*`, public web config); deploy access comes from the **secret**
`FIREBASE_SERVICE_ACCOUNT_MINOTELY` (JSON key of a service account in project `minotely` with Firebase Hosting
Admin, Firebase Authentication Admin, API Keys Viewer, Cloud Run Viewer and Service Usage Consumer; setup in
`README.md`). Security Rules are still deployed by
hand (`firebase deploy --only firestore:rules`) so a merge cannot change access rules unnoticed. No PR preview
channels. Manual `firebase deploy --only hosting` still works for emergencies.

## D32 — Slower sync, offline editing and a conflict check (2026-11-03)

Replaces D12's timing and "draft wins" rule; drafts stay as in D12. To cut Firestore writes for a writer who
pauses often, a note syncs 30 s after typing stops, at most 5 min after its first unsynced change, and at once on
Ctrl/⌘+S, tab hide, note close and `online`. Every keystroke still goes to the Dexie draft immediately, so the
longer delay does not risk text. While `navigator.onLine` is false nothing is sent (no SDK write queue), so the
check below runs once the network is back. Each sync is a transaction that reads the note and refuses the write if
its title/content match neither the edit's base (last version known to be in Firestore; stored in the draft as
`baseTitle`/`baseContent`, local only) nor the edit itself; content is compared, not `updatedAt`, so tag changes
and our own writes are not conflicts. On a conflict syncing stops and a dialog asks Keep mine (overwrite) or Use
other version (drop the draft). Cost: one read per sync. Out of scope: opening the app offline (needs a service
worker); Firestore persistent cache came later in D33.

## D33 — One notes listener and a persistent Firestore cache (2026-11-03)

Reduces reads from D29's all-notes listener. `useNotes(bookId)` no longer opens its own query; it filters the
`useAllNotes` result in the client, so opening a book costs no reads and each note change is read once, not
once per listener. Firestore uses `persistentLocalCache` with `persistentMultipleTabManager` (IndexedDB, shared
by tabs): listeners show cached data first and a reload re-reads only changed documents while the resume token
is valid (about 30 minutes; after that the query is read again in full). Trade-off: note data stays in this
browser's IndexedDB after sign-out, like Dexie drafts (D12), so the app suits personal devices. The note count
remains client-side; a stored `noteCount` is the next step only if libraries grow to thousands of notes.

## D34 — Raw Markdown editing alongside WYSIWYG (2026-11-06) — removed by D102

The note editor defaults to WYSIWYG and has a Raw Markdown toggle. Both modes edit the same note body; the
title remains a separate field, and content remains a Tiptap JSON string (D10). Opening Raw and returning
without editing preserves the original JSON, including colors and highlights. Once Raw is edited, each change
is parsed into Tiptap JSON and sent through the existing local draft and Auto Save path (D32); switching back
shows the parsed content. Markdown cannot represent text colors or every custom highlight, so editing Raw may
remove those styles. Locked notes are read-only in both modes. The existing import/export converter supplies
the body conversion, with no new stored field or Firestore rule change.

## D35 — Copy rich-text selections as Markdown (2026-11-06) — replaced by D52

Inside the WYSIWYG note body, Ctrl/⌘+C and the right-click Copy action serialize the selected Tiptap fragment
to Markdown and write only `text/plain` to the clipboard. This keeps the selected block structure (headings,
lists, links, code blocks) when pasting into a text editor. Copy from the Raw Markdown textarea or note title
uses the browser's native selection. Cut keeps its existing behavior. Markdown cannot represent text colors and
every custom highlight, so those styles are omitted from the copied text.

## D36 — Local English spellcheck in WYSIWYG (2026-11-07)

The WYSIWYG editor uses nspell with the packaged English dictionary. Tiptap Decorations draw spelling errors
without changing the note JSON or triggering Auto Save. The browser's own spellcheck is disabled in WYSIWYG to
avoid duplicate underlines. A right-click on an error offers up to five corrections, Add to dictionary, and
Ignore word above the existing actions. Corrections use a Tiptap transaction and reject a stale word range.
Personal words are kept in localStorage under a key containing the signed-in UID, so they persist across notes
and reloads on this device but do not sync. Ignored words last only until the current note closes. The checker
loads with the editor after sign-in, skips code and URLs/email addresses, and checks only English words. Raw
Markdown and Thai remain outside this first pass; the second right-click still opens the browser menu (D26).

## D37 — Thai dictionary alongside English (2026-11-07)

Extends D36: the WYSIWYG checker now loads separate English and Thai nspell instances because their Hunspell
affix files cannot be combined. `Intl.Segmenter` with Thai word granularity identifies Thai ranges in mixed
text; English tokenization stays as in D36. The Thai `.aff` and `.dic` files are pinned to hunspell-th commit
`a23b0521438f2735dc73efaee61391c6106ae196`. The repository README credits both dictionaries, and the
Thai GPLv3 license is bundled with its files. Personal words remain per account and device, now in separate
language keys; existing English personal words retain their key. Thai segmentation can split a misspelling
into valid smaller words, leaving that typo unmarked. Raw Markdown remains outside the checker.

## D38 — Plain-text Copy in the editor context menu (2026-11-07) — replaced by D52

The editor's right-click Copy action now writes selected text with block line breaks to the clipboard, without
Markdown syntax or HTML. The menu label is "Copy as text" and does not show Ctrl/⌘+C as its shortcut because
that keyboard shortcut still copies Markdown (D35). Ctrl/⌘+Alt+Shift+C invokes the same plain-text action
while the WYSIWYG editor has focus; this avoids Chrome's Ctrl/⌘+Shift+C Inspect Element shortcut. The menu
shows the alternate shortcut.

## D39 — Device-local spell check toggle (2026-11-07)

The editor context menu has a checked Spell check item, including for locked notes. It applies to all notes of
the current account on this device and is stored in localStorage under a UID-specific key, defaulting to on.
Turning it off clears Tiptap spelling decorations and suppresses suggestions and background checks; turning it
on checks the open note again. It does not change note content, Firestore settings, or personal dictionary words.

## D40 — Lined paper: text sits on the ruled lines (2026-11-15)

Changes D13 for Lined paper only; other paper styles stay a background that text does not follow. Under
`.paper-lined` one row is `--paper-row` (2rem) and every block is a whole number of rows: body, lists, checklists,
headings and the Raw Markdown textarea use a 2rem line height; gaps between blocks are zero, with one empty row
above headings and below the tags; the title takes two rows; code blocks add one row of padding; `hr` is centred
in one row; table borders are drawn as box shadows so they add no height. Inline code gets `line-height: 1`,
because its smaller monospace box otherwise makes a row 1px taller and everything below drifts. The ruled lines
are shifted up 5px so they sit just under the text baseline. Small, Medium and Large text share the 2rem row.
These rules are unlayered CSS in `src/index.css` so they override the utility classes on the title, tags and
textarea.

## D41 — Pasted Markdown becomes rich text (2026-11-15)

Pasting plain text that looks like Markdown into the WYSIWYG editor converts it with the same `MarkdownManager`
as import and Raw mode, through ProseMirror's `clipboardTextParser`. This also closes the loop with D35: text
copied from a note (Markdown on the clipboard) pastes back with its formatting. "Looks like Markdown" is a list
of patterns in `paste-markdown.ts` (heading, list, quote, code fence, table separator, rule, bold, strike,
highlight, inline code, link); plain prose without them pastes as before, because parsing everything as Markdown
would join multi-line text into one paragraph. Not converted: clipboard content with HTML (normal rich paste),
Ctrl/⌘+Shift+V, pastes inside a code block, and a bare URL (still becomes a link). The context menu has "Paste as text" (always
plain, like Ctrl/⌘+Shift+V) and "Paste as Markdown" (always parsed as Markdown, plain inside a code block). The detection is a heuristic; Undo or Ctrl/⌘+Shift+V gives the
raw text.

## D42 — Version history kept on the device (2026-11-15)

First step of Version History, deliberately local: versions live in the Dexie table `versions` (title, Tiptap
JSON, kind `auto` | `manual`, created time, per `uid`), not in Firestore, so there are no reads, writes, rules or
backup changes. Consequences: history is per browser, is lost when site data is cleared, stays after sign-out
like drafts (D12), and is not in the JSON backup.

- **Auto:** on the first edit after a note opens, the content it had before the edit is kept if the newest
  version does not already hold it; after that, a successful sync is kept at most once per 10 minutes. Only
  synced content is stored, never an unsynced draft.
- **Manual:** Save version (in the dialog) syncs pending edits first and stores what Firestore now holds; it
  refuses and says why when offline, on a sync error, or while a conflict (D32) is open.
- **No duplicates:** nothing is stored when the newest version has the same title and content (a Manual version
  of content that only an Auto version holds is still stored), or when the note is empty.
- **Retention:** 10 Auto and 10 Manual per note; the oldest of the same kind is dropped.
- **Timeline:** History button in the note header opens a dialog, newest first, with a read-only Tiptap preview.
  There is no restore; the owner copies from the preview.
- **Cleanup:** deleting a note forever or emptying Trash deletes its versions. Versions of notes deleted forever
  on another device are removed when the Trash page opens, where the live and trashed note lists together name
  every existing note; skipped offline or when both lists are empty, because a cold cache could look like that.

Moving history to `users/{uid}/notes/{noteId}/versions` (rules, backup, cross-device) is the later step.

## D43 — Custom background around the page, per device (2026-11-15)

The page column (D13) keeps the theme color; the area around it can be customised: a color, an image by `https`
URL (drawn over the color, `cover`, fixed while the page scrolls), an opacity (0–100%) and a darker/lighter level
(-100 black to +100 white, drawn as a flat overlay so it works for colors and images alike). Default is nothing
set: the theme color, as before. It is one setting for all notes, stored in `localStorage` under
`minotely:page-background:{uid}`, so there is no Firestore field, rule or backup change and it does not follow
the owner to other devices. The controls are a non-modal dialog opened from Page appearance → Background…, with
no overlay, so changes show at once. The Page appearance items (paper, font, size, Background…) are one list
(`AppearanceItems`, D26) shown by the header button and by a right-click on the background around the page;
right-clicks on the page itself keep the editor menu or the browser menu. The dialog opens only after the menu
has closed, because a closing menu moves focus and a non-modal dialog closes when focus leaves it. Only `https:` URLs that parse are accepted and the stored value is
re-validated on read; the image is loaded from that site on every open, which tells the site the visitor's IP.
The app has no file storage, so there is no upload. Below 768px the page fills the width and the background is
not visible.
Since D65 this is the device default: a note's own synced background replaces it.
The dialog also sets Page opacity (0–100%, this device, UI store `pageOpacity`): the page column's theme color
fades so the background shows through; text and paper lines stay as they are.

## D44 — Side columns collapse to a rail (2026-11-15)

On 768px and up the Library and Notes columns each collapse on their own, so the editor can take the width. The
control is the column's own title: clicking "Minotely" (logo and name) collapses Library; clicking the book
name (or "Trash") collapses Notes. A collapsed column is not hidden but becomes a 48px rail with one icon
button (the logo, or the open book's icon) that expands it again; a fully hidden column would take its own
control away with it. The Library rail also lists every book as its icon, in Library order, then Trash: a click
opens that book without expanding the column, and the native `title` tooltip shows the name (the accessible name
adds the note count). Notes cannot be dropped on rail icons; expand the Library to move a note by drag and drop. State is in the persisted UI
store (`booksSidebarOpen`, `notesPanelOpen`), per device. The panel stays mounted while collapsed (`md:hidden`)
so dialogs, drag and drop and listeners keep their state, and phones, which show one screen at a time, always
show the full panel. `fitWidths` (D25) counts a collapsed column as the rail width and hides its splitter.
Tablet still folds Library automatically while a note is open, now to the rail; the tablet-only toggle button
in the Notes header is gone because the title does the same. No keyboard shortcut.

## D45 — Page width presets, a per-device preview (2026-11-15)

The page column's maximum width can be set like a paper size: Default (768px, as before), A5 (148mm), A4
(210mm), Letter (8.5in), A3 (297mm) and Full (90% of the editor area). Sizes are CSS physical units, so they
match a word processor at 100% zoom (96px per inch); the width includes the page's own side padding and the
Lined/Margin red line. Length is never limited and there are no page breaks. When the editor area is narrower
than the preset, the page shrinks to fit instead of scrolling sideways. It is a preview, not a note property:
one value for all notes, `pageWidth` in the persisted UI store on this device, so no Firestore field, rule or
backup change. The menu group is "Page width (this device)" in Page appearance (header button and the
right-click menu on the background, D43/D44).

## D46 — Note icon (2026-11-15)

A note can have one icon, shown before its title in the editor, the note list, search, Trash and the phone
header. It is an emoji or symbol, not a Lucide icon like books, so it reads as the note's own mark (Notion-like)
and needs no color. Stored as optional `icon` (string, "" for none) on the note; notes and backups made before
this have none. `toNoteIcon` keeps only the first grapheme when it is not a letter, digit or space, at most 16
UTF-16 units; rules accept a string up to 16 characters. Setting it does not bump `updatedAt` (like paper style)
and is not part of the content conflict check (D32) or version history (D42). The picker is a dropdown with 32
suggested emojis, a field to type or paste any emoji, and Remove. No emoji library was added. On Lined paper the
icon and title share the two-row title band (`.note-title-row`, D40).

## D47 — Table of Contents (Document Outline) (2026-11-15)

Called `DocumentOutline` in code and "Table of Contents" in the UI. It lists the open note's H1–H3 headings (empty
headings skipped), read from the editor state, so it follows edits at once and costs no reads. Collapsed it is a
column of short bars (width by level, at most 40) fixed at the top right of the editor area, outside the page so
it does not scroll or take page width. Hover or keyboard focus shows the list; clicking the bars pins it open
until a click outside, Escape or choosing a heading. Choosing a heading scrolls to it (smooth unless reduced
motion) and puts the cursor there. Shown on 768px and up in rich-text mode only; hover does not exist on touch
and phones have no room. No current-heading highlight yet.

## D48 — Notion-like blocks in the editor (2026-11-15)

Blocks are still Tiptap/ProseMirror nodes; there is no separate block model. One list of block types
(`block-types.ts`: Text, Heading 1–3, Bulleted, Numbered, Checklist, Quote, Callout, Code block, Table, Divider;
no Image until there is file storage) feeds every entry point:

- **`/` menu:** `@tiptap/suggestion` with a small store and a React list; `/` at a line start or after a space,
  not in code blocks; type to filter, arrows, Enter/Tab, Escape.
- **Callout:** a `callout` node (`content: block+`) drawn with a 💡 mark in CSS. Markdown is Tiptap's Pandoc-style
  `:::callout` … `:::`, so Raw mode, copy, paste (D41 sign added) and export keep it; `!> ` at a line start makes
  one. On Lined paper its padding adds one row (D40).
- **Floating toolbar:** a BubbleMenu on a non-empty text selection with the top toolbar's text controls (Bold,
  Italic, Color, Highlight, Link); hidden on links (link bar, D23), in code blocks and on a selected block.
- **Block Controls:** beside the top-level block under the pointer (by vertical position, so the gutter counts),
  `+` inserts an empty paragraph below (Alt/⌥ above) with `/` typed, which opens the `/` menu; `⠿` drags the block
  (`block-drag.ts`, below), or on click opens the Block Action Menu:
  Duplicate, Turn into (unwraps, then applies the type), Move to (appends the block to another note through the
  checked transaction of D32, then removes it here; refused offline or on a conflict), Copy link to block, Delete.
  Each line of a list (bullet, numbered or checklist item, at any depth) is its own block: the controls sit
  left of its marker, dragging moves the line with the lines nested under it, `+` adds an empty line to the same
  list, Turn into converts only that line (splitting the list), Delete of a list's last line removes the list,
  Move to sends it as a one-line list of the same kind, and its link uses its first paragraph's id. Other blocks
  are handled whole. While dragging, the block stays in place at 40% opacity, the pointer carries a copy on the
  page color with a shadow, and Dropcursor draws a 3px blue line where it will land (`.block-drop-cursor`).
  Handle drags do not use ProseMirror's own drop: it deletes whatever is selected at drop time (so a moved
  selection duplicated the block) and drops a list line between paragraphs by splitting the paragraph (empty
  rows). `BlockDragDrop` instead lands every drop on a block or list-line boundary (before or after by the
  pointer's half), deletes exactly the dragged node (its list too when it was the last line), converts a line to
  the kind of list it lands in, wraps a line dropped between other blocks in a one-line list of its old kind,
  ignores drops onto itself, and keeps block ids. It draws its own blue line; the editor's drop cursor stays for
  text drags only.
  768px and up with a fine pointer only. `@tiptap/extension-drag-handle` was not used: its
  peer dependencies bring in Yjs collaboration packages.
- **Block ids:** `@tiptap/extension-unique-id` gives every block type a `data-id`. Ids generated when an older note
  opens are not treated as an edit (no write); they are saved with the next change, or at once by Copy link to
  block. A link is `/books/{bookId}/notes/{noteId}#block-{id}`; opening it scrolls to the block and flashes it.
- **Code block color:** presets Default, Dark, Sepia, Blue, Green (light and dark variants) in Page appearance,
  per device in the UI store, like page width (D45). Replaced by Highlight.js themes (D70).
- Markdown shortcuts already existed as input rules; none were added besides `!> `.

## D49 — Nested pages (sub-pages) (2026-11-15)

Design: `docs/superpowers/specs/2026-11-15-nested-pages-design.md`. A note can have one parent note in the same
book, stored as optional `parentId`; top-level notes have no key (it is removed with `deleteField()`, never
written as null, so the app keeps working before the Rules that allow it are published). The tree is built in
the client from the live notes already loaded (D33) by `src/features/notes/tree.ts`; no extra reads. Only an
**effective** parent counts: it must exist among the same list, be in the same book, not form a cycle, and keep
the note within 3 levels; otherwise the note shows at the top level, so bad data never hides a note. Rules check
the type, size and that a note is not its own parent; cycles and depth are app rules.

- Notes column: a tree with ▸/▾ per note that has sub-pages (collapsed state per device in the UI store); a tag
  filter shows a flat list with paths. Custom order (Move up/down) works among siblings.
- Menus (⋯ and right-click, D26): Add sub-page (up to level 3), Move into… (same book, not into itself or its
  sub-pages, within depth), Move to top level.
- Branches: moving to another book (menu or drag onto a book, with Undo) moves the note and its sub-pages; the
  note becomes top level there. Delete sends the branch to Trash with one shared `deletedAt` (`serverTimestamp()`
  in one batch; a client time when over one batch). Restore brings back the sub-pages deleted with it; Restore
  to another book also clears the note's parent. A restored note whose parent is still in Trash shows at the top
  level and re-nests when the parent comes back.
- Editor: a breadcrumb above the title. Sub-pages appear in the content as Page lines (D50). Lined paper keeps both on the rows (D40).
- Search and Trash show the page path. JSON backup exports `parentId` and import remaps it to the new ids in two
  passes, dropping parents that would break the rules above. Markdown import creates top-level notes.

## D50 — Sub-pages as Page lines in the content (2026-11-15)

Replaces D49's Sub-pages section below the note. A sub-page appears in its parent's content as a `pageLink`
block: one line with the page's icon and its title in an editable field. The block stores the page id, plus its
book and a title snapshot used only for Markdown, search text and when the page is missing; the line always
shows the page's live title, and typing in it renames the page (after 600 ms or on leaving the field) through
the checked transaction of D32; refused offline or on a conflict. The snapshot is refreshed when the title
changes, as a non-edit transaction (saved with the next real change, like block ids). The tree is still
`parentId` (D49); a Page line is an entry point, not the structure.

- `/` → Sub-page creates the page, puts its line at the cursor and focuses its name. Add sub-page and Move into…
  in the Notes column add a line at the end of the parent: through the parent's open editor when it is open
  (`requestPageLink`, so Auto Save writes it and no conflict appears), otherwise as a direct checked write;
  not for locked parents.
- Deleting a line leaves the page (it stays in the Notes column); Backspace in an empty name removes the line.
  Pages without a line are shown only in the Notes column. Copying or moving a line elsewhere keeps it a link to
  the same page; it does not change the page's parent. A line whose page is gone shows its last title crossed out.
- Icon or title click opens the page. Hovering reveals a Rename button (visible on touch devices) that switches
  the title into an inline field; `/` → Sub-page starts in that inline field right away. While renaming, Enter
  saves and moves below the line, Ctrl/⌘+Enter saves and opens the page, and Escape cancels.
- Markdown: `[Title](<origin>/books/{bookId}/notes/{pageId})` on its own line; a tokenizer turns such a line back
  into a Page line, so Raw mode, copy and paste keep it. Lined paper: one row.

## D51 — Shortcuts on any keyboard layout (2026-11-27)

With a Thai (or other non-Latin) layout, Ctrl/⌘ + a key reports the layout's character (Ctrl+S gives "ห"), so
shortcuts compared by `event.key` failed; on Windows Ctrl+S also fell through to the browser's Save page.
App-level shortcuts (Ctrl/⌘+S, Ctrl/⌘+K) now compare the physical key (`shortcutKey`: `event.code` `KeyS` →
"s"). In the editor, ProseMirror already retries by key position, except Ctrl+Alt on Windows (kept free for
AltGr); `LayoutShortcuts` offers such a non-ASCII press to the editor again as the US-layout key at the same
position, so Ctrl+Alt+C, Ctrl+Alt+1–3 and every other editor shortcut work with a Thai layout on Windows and
macOS. Only presses that produce a non-ASCII character with a modifier are retried; a European AltGr character
at a position that is also an editor shortcut becomes that shortcut.

## D52 — Copy is plain text plus formatting; Markdown on request (2026-11-27)

Replaces D35 and D38. Writing Markdown on every Ctrl/⌘+C put `**`, `#` and `- [ ]` into chats and other apps.
Ctrl/⌘+C, Ctrl/⌘+X and the right-click Copy and Cut now use the editor's own clipboard behavior: `text/plain`
with one line break between blocks (Tiptap's clipboard text serializer, `blockSeparator: "\n"`) and `text/html`,
so plain fields get clean text and rich editors (Minotely, Google Docs, Notion) keep headings, lists and bold.
Markdown is on request: the right-click "Copy as Markdown" and Ctrl/⌘+Alt+Shift+C (the shortcut formerly used by
Copy as text) write only Markdown `text/plain`; text colors and custom highlights are left out.

## D53 — Inline Autocomplete (ghost text) from the page's own words (2026-11-27)

While typing in a note, the rest of a word or two-word phrase already used in the same page shows as faint ghost
text after the cursor; Tab accepts it, Esc hides it, moving the cursor or leaving the editor drops it. It is a
ProseMirror widget decoration (`GhostSuggest`), so nothing reaches the note until Tab inserts the text.

- Words come from `Intl.Segmenter("th", { granularity: "word" })` over the page's text blocks (code blocks
  skipped), which handles Thai and English. The index keeps single words and two neighboring words as phrases
  (Thai joined directly, others by one space), because the segmenter splits compounds such as "นำโชค" into
  "นำ" + "โชค". It is rebuilt 300 ms after typing stops, leaving out the half-typed word at the cursor.
- A suggestion needs at least 2 graphemes typed, the cursor at the end of a word, and an entry that starts with
  the last two words (as a phrase) or the last word and is longer; the most used wins, then the shorter. Matching ignores upper and lower case; the ghost text continues the entry as written in the page
  ("mach" → "ine" from "Machine"). The rest must begin a new grapheme: a remainder starting with a combining
  vowel or tone mark (Thai "เพ" + "ิ่ม") is skipped, because the mark cannot be drawn on the typed letter from a
  separate element and would float. Never in
  code blocks, while the `/` menu is being typed, during IME composition (no transaction is dispatched then), or
  on locked notes.
- On by default, with a "Suggestions" toggle in the editor's right-click menu stored per account in this
  browser's `localStorage`. Off on touch devices (`pointer: coarse`), which have no Tab key. No Firestore cost.

## D54 — App version shown in the app (2026-11-27)

The running build is shown as `v{version} · {commit}`: `version` from `package.json` and the first 7 characters
of `GITHUB_SHA`, which GitHub Actions sets for the deploy step that runs the build (`dev` for local builds).
Both, and the build time, are baked in at build time through Vite `define` (`__APP_VERSION__`,
`__APP_COMMIT__`, `__APP_BUILT_AT__`), so nothing is fetched. The commit identifies a deploy even when the
version was not bumped. Shown under the account email in the Library footer, at the bottom of the phone
Settings screen, and in the collapsed Library rail's logo tooltip; hovering shows the build time.

## D55 — Images by URL, resizable, no file storage (2026-11-27)

Notes can show images from their own URLs (`@tiptap/extension-image`, block node, `NoteImage`). No file is stored:
Firebase Storage needs the Blaze plan and was deferred, so an image loads from its site on every open (that site
sees the viewer's IP) and breaks when the link dies.

- Pasting one `https` URL inserts it as text at once and probes it as an image (no Referer, 3 s timeout); if it
  loads and the pasted text is still there, the text becomes an image block. Ctrl/⌘+Shift+V, code blocks and
  pastes with files or HTML images are left alone. Discord attachment links (`ex=`) get a warning that they
  expire.
- The `/` menu's Image asks for an `https` URL. Pasted HTML with `<img>` keeps its images. Markdown is `![](url)`
  (width is not kept in Markdown); the paste heuristic (D41) recognizes it.
- Resizing: Tiptap's resizable node view with left, right and bottom-corner handles, aspect ratio kept, width
  and height saved in the note; CSS keeps images within the page width (`max-width: 100%`, `height: auto`).
- Alignment: an `align` attribute (left by default, center, right) set from a small toolbar above a selected
  image or the `⠿` menu's Align; stored in the note (`data-align`), not in Markdown. Text does not wrap around
  images, and there is no free positioning: both break Lined rows, phones and block controls.
- An image that cannot load shows a dashed "Image unavailable" frame (URL in its tooltip).
- Lined paper: each image block's height is rounded up to whole rows (ResizeObserver), so text after it stays on
  the lines (D40).

## D56 — Reopen the last book and page in a new tab (2026-12-02)

The open book and page are remembered on this device as `lastOpened` (`{ uid, bookId, noteId }`) in the persisted
UI store. When a tab's first route is `/`, the app waits for books and notes, then replaces the URL with the last
page, or its book when the page is gone (deleted or in Trash), or stays on `/` when the book is gone too, or when
the value belongs to another account. It runs once per page load (`use-last-opened.ts`): a tab opened on a direct
link keeps that link, and going back to `/` later (the phone Library) is not redirected. Trash and Settings are
not remembered; scroll position is not kept. `lastBookId` (D30, the phone Notes tab) is unchanged.

## D57 — Rapid clicks and Ctrl/⌘+S do not multiply Firestore writes (2026-12-02)

Repeated presses are limited in the app, per tab, so a burst of clicks costs one write, not many:

- Ctrl/⌘+S syncs at most once per 5 s. A press inside that time, with a change pending, syncs once when it ends;
  further presses add nothing. Nothing pending: no write (as before). Typed text is never at risk: every change
  still goes to the local draft at once (D32). Tab hide, note close, reconnect and Save version are not limited.
- Creating a note, a sub-page (Notes column) or a Page line (`/` Sub-page) is ignored for 1 s after the last
  create (`allowAction` in `src/lib/action-gate.ts`), so a double click does not make empty notes.
- Pin / Unpin (per note) and Move up / Move down (notes and books) ignore repeats within 300 ms; slower repeated
  moves still work.

Not done: limits in Security Rules (they cannot count requests without extra writes) and limits shared between
tabs or devices.

## D58 — Conflict dialog shows what differs (2026-12-02)

The "This note changed on another device" dialog (D32) compares the two versions before the user chooses:

- Both contents are converted to Markdown (the same converter as export, D34) and compared line by line with
  `diff` (jsdiff), like a unified git diff: the other device's lines in red with `−`, this device's in green with
  `+`. A removed line followed by an added one has its changed words marked; Thai words are split with
  `Intl.Segmenter`. Two unchanged lines are kept around each change; longer unchanged runs fold into
  "… N unchanged lines". A different title is shown on top.
- It is a two-way compare (the other version against this one), so it shows what differs, not which device
  changed each line. Formatting that Markdown does not keep (image size and alignment, colors) is not compared.
- The diff code and jsdiff are loaded only when the dialog opens. Choices are unchanged: Use other version or
  Keep mine; the dialog still cannot be dismissed without choosing.

## D59 — Find and replace in the open note (2026-12-02)

The browser's find (Ctrl/⌘+F) searched the whole screen (note list, books, menus) and could not replace. The
rich-text editor now has its own find bar, built on `prosemirror-search` (by the ProseMirror author):

- Ctrl/⌘+F opens it at the top right of the editor area, with the selected text (within one line, up to 200
  characters) as the search. Also from a search button in the note header (phones) and "Find in note…" in the
  editor right-click menu. Not inside other dialogs. Raw Markdown mode keeps the browser's find.
- Every match is highlighted; the current match is the editor selection, shown stronger, with "n/total".
  Typing searches from where the cursor was; Enter / Shift+Enter go to the next / previous match (wrapping);
  Esc closes the bar and leaves the cursor on the current match. Match case is off by default. There is no
  whole-word option (Thai has no spaces between words) and no regular expressions.
- Replace (⌘⌥F on macOS, Ctrl+H elsewhere, or the bar's arrow): Replace changes the current match and moves to
  the next; Replace all is one undo step. Hidden on a locked note. Replacements go through Auto Save like typing.
- Matches stay inside one text block (paragraph, heading, list line, table cell); text across lines is not
  found. The search text is kept while the note stays open; closing the bar clears the highlights.

## D60 — Lists show this device's unsynced edits at once (2026-12-02)

A note's `updatedAt` and title in Firestore change only when Auto Save syncs, 30 s to 5 min after typing (D32),
so the Notes column sorted by Updated did not move the note being edited. Auto Save now also records each
local change (title and time) in a small in-memory store (`src/features/notes/local-edits.ts`), filled at
start from this user's Dexie drafts; the Notes column applies it when it is newer than Firestore's
`updatedAt`, for the order, the date shown and the title. A confirmed sync or "Use other version" clears the
entry. Nothing extra is written to Firestore; other devices see the change after the sync, as before. Search
results and Trash still use Firestore's values.

## D61 — Better Thai suggestions, with common Thai words (2026-12-02)

Inline Autocomplete (D53) for Thai, which has no spaces between words:

- `Intl.Segmenter` often cuts a Thai word still being typed into pieces ("ประเท" → "ประ" + "เท"). The last
  one to three words before the cursor (joined directly, or by one space) are tried as one prefix, longest
  first, and the same words are left out of the page's index while they are typed.
- Ranking: how often a word is used, plus a bonus for words used in or near the cursor's block. A suggestion
  must add at least two characters; words of one character are not indexed.
- When the page has nothing that fits, a Thai prefix of three or more characters falls back to the 8,000 most
  frequent Thai words of the Thai National Corpus (PyThaiNLP `tnc_freq.txt`, CC0-1.0), kept in
  `src/features/editor/thai-words.ts` (about 40 KB gzipped) and loaded only when suggestions are on. Page words
  always come first.

## D62 — Suggestions from every note, kept on this device (2026-12-02)

Inline Autocomplete (D53, D61) also suggests words and two-word phrases written in any page of any book:

- A Dexie table `wordStats` (key `[uid+word]`: count, last seen, last book) in this browser only; nothing goes to
  Firestore. The first time suggestions are on (mouse and keyboard devices), every loaded note is counted once
  while the browser is idle (no extra Firestore reads: the all-notes listener is already open, D33). After
  that, each successful sync adds only the words that note gained; counts never go down, so words stay after
  their note is deleted.
- At most 30,000 entries (a few MB). Over that, entries are pruned to 29,000 by score: count, halving every 90
  days unused. The 10 most used words seen 10 times or more are never pruned; a word used more takes the place
  of the least used of them.
- Order: words in the open page (D61), then stored words (the open book's ×1.5), then common Thai words.
  Lookups use a sorted list and binary search.
- "Clear suggestion data…" in the Library's Import and export menu shows how many entries and about how much
  space, then deletes them for this account on this device; they are not rebuilt from the notes.

## D63 — Up to three suggestions in a bar, and the next word (2026-12-02)

Like Windows text suggestions, Inline Autocomplete (D53, D61, D62) shows up to three choices in a small bar
above the cursor:

- While a word is typed: the three best completions (page, then words from every note, then common Thai
  words; no duplicates). The first still shows as ghost text and Tab accepts it. A phrase shows its last word.
- After a word and one space: the next word, from the second words of two-word phrases already counted (page
  and stored). Bar only, no ghost text, and Tab is left alone (list indent). Thai without spaces gets
  completions only.
- The bar always floats above the cursor line, over the page and header: fixed to the window from the
  cursor's coordinates (`coordsAtPos`), measured again on scroll and resize, never flipped below onto the
  text; near the right edge it ends at the cursor.
- Keys: ↑ enters the bar (first choice selected), ←/→ move, Enter or Tab accepts, ↓ goes back to typing, Esc
  hides the suggestions; a second ↑ leaves the bar and moves up a line. Typing goes on as usual. A click
  accepts without taking focus from the editor. While a bar is shown, the first ↑ goes to the bar, not the
  line above.

## D64 — GitHub writing syntax in rich text (2026-12-03)

Rich text supports the GitHub "basic writing and formatting" syntax that fits a private notebook. Raw HTML is
never kept as HTML: only these tags and blocks are read (Markdown mode, paste, Paste as Markdown, import), each
becoming a real editor node or mark, and written back the same way on export and copy as Markdown.

- Alerts: a callout with `kind` (note, tip, important, warning, caution), written `> [!NOTE]` and so on. Typing
  `[!NOTE] ` at the start of a quote, the `/` menu (Note, Tip, Important, Warning, Caution) and alerts pasted
  from a GitHub page make one. Plain callouts stay `:::callout`.
- Hidden comment: a block of plain text written `<!-- … -->` (own line), shown faint and dashed so it can be
  edited, left out of the search text and suggestions. `<!-- ` at the start of a line or `/` Hidden comment
  makes one; Enter leaves it.
- Inline: `<sub>` (Ctrl/⌘+,), `<sup>` (Ctrl/⌘+.), `<ins>` and `<kbd>` (Ctrl/⌘+Shift+K) as marks; `<u>`
  stays Ctrl/⌘+U. `<br>`, a trailing `\` or two trailing spaces are line breaks; backslash escapes (`\*`)
  stay literal. Inline tags are read through the editor schema (DOMParser), so unknown tags stay text.
- Typing in rich text: a finished `<kbd>Ctrl</kbd>` (also `sub`, `sup`, `ins`, `u`) turns into the mark as
  the closing `>` is typed, like `**bold**`; a typed `<br>` becomes a line break.
- Not supported: mentions, issue references, relative links, `<picture>`, footnotes, emoji shortcodes,
  `<details>`. Notes are still stored as Tiptap JSON (D10); no rules change. A device running an older build
  may drop these nodes when it saves, so reload after deploying.

Typing `[!NOTE] ` (or TIP, IMPORTANT, WARNING, CAUTION, then a space) at the start of an ordinary line also
wraps that line in the alert, not only at the start of a quote (2026-12-03).

## D65 — A note's own background, synced (2026-12-03)

A note can have its own background around the page (the same color, https image URL, opacity and
darker/lighter as D43). It is stored on the note as an optional `background` map
(`{color, imageUrl, opacity, brightness}`), so it follows the owner to every device; a note without the field
shows this device's default from D43, which stays in `localStorage`. The Background… dialog has "This note"
(the default when it opens) and "All notes (this device)". A note without its own background starts from the
device default it shows, and its first change gives it one; "Use the default" removes the field
(`deleteField`). While the dialog changes it, the newest value shows at once and is written 600 ms after the
last change, when the dialog closes, or when the note is left, so dragging a slider is one write. Like paper
style it does not bump `updatedAt`, and a locked note can still change it. Security Rules check the map
(exact keys, `#rrggbb` or null, `https://` or "" up to 2000 characters, 0–100, -100–100); backups carry it
and import re-checks it. Storing the URL means every device loads the image from that site (D43).

## D66 — Columns: images and text side by side (2026-12-03)

A `columns` block holds 2–4 `column` nodes of equal width; each column holds any blocks (images, text, lists),
so images can sit side by side and text can sit beside an image. Text does not wrap around images (D55 still
applies). Ways in: `/` 2, 3 or 4 columns (on an empty line it replaces the line, otherwise it goes after
the block); Side by side on the image toolbar and in the `⠿` menu (that block and the next one become two
columns; with no next block, an empty one); `⠿` Unwrap columns gives the blocks back to the page. Backspace at
the start of a column joins it to the one before; when one column is left, its blocks return to the page
(appendTransaction). Columns as the last block get an empty line after them. Below 640px columns stack. Widths
are equal (no resize). Markdown: `:::columns` around a
`:::column` … `:::` per column (Pandoc fences, like `:::callout`); hand-written mistakes are repaired on import
(a stray `:::column` gives its blocks to the page, a single column unwraps). Lined paper: no gap between stacked
columns, so rows stay on the lines. Stored in the note's Tiptap JSON (D10), no rules change; a device on an
older build may drop columns when it saves, so reload after deploying.
Deleting the only block of a column (a selected image, Backspace or Delete) leaves an empty line, so the column
stays. A selected image's toolbar also has Edit image URL (https only; size and alignment kept). The `/` Image URL and
Edit image URL are asked in the app's own dialog, not the browser's prompt.
Dragging with `⠿` (D48) also makes columns: near the left or right edge of a block (a fifth of its width, at
most 96px) a vertical blue line shows, and the drop puts the dragged block beside it as two columns, or as a new
column beside the column it is in (up to 4; at 4 the side drop is not offered). Elsewhere drops land above or
below, as before, at the level of the block under the pointer, so blocks can move within a column, between
columns and out to the page. Blocks inside a column have their own `⠿` (no `+`) in the gap left of them (the
gap is 2rem from 768px); the columns block itself has no handle, and its blocks' menu has Unwrap columns. Moving
a column's only block out takes the column with it. Side drops are off below 640px, where columns stack.
Dragging the image itself (not its `⠿`) still uses ProseMirror's own drop.

## D67 — Text alignment (2026-12-03)

Paragraphs and headings can be aligned left (default, not stored), center or right from the Text alignment menu
in the top toolbar and the floating toolbar over a selection. It is a `textAlign`
attribute (a small extension of our own, not `@tiptap/extension-text-align`, so no new dependency) drawn as CSS
`text-align`, and pasted HTML with `text-align` or `align` keeps it. No justify: Thai has no spaces between
words, so justified Thai spreads badly. No keyboard shortcut: Ctrl/⌘+Shift+R reloads the page in browsers.
Markdown has no alignment, so switching to Raw Markdown and back, copy as Markdown, Markdown export and Markdown
import drop it, like image width and alignment (D55). Stored in the note's Tiptap JSON (D10); no rules change.

## D68 — Editor fonts from Google Fonts (2026-12-03)

The editor font setting (note text and title, synced in `preferences/settings`) adds Google Fonts next to Sans,
Serif and Mono: Thai (IBM Plex Sans Thai, Sarabun, Noto Sans Thai), English (Inter, Plus Jakarta Sans, Roboto)
and Others (Noto Sans SC, Noto Sans TC, Noto Sans KR, and Zen Kaku Gothic New with Noto Sans JP behind it).
`fontFamily` stores a short key (`inter`, `noto-sans-thai`, …); Security Rules list the keys, so they must be
published, and a key this build does not know shows as Sans. Only the chosen font is loaded: a `<link>` to the
Google Fonts CSS API (weights 400, 600, 700, or those the font has; `display=swap`) is added when it is
chosen, never on the sign-in screen. The stack ends with the app's sans font, so text a font lacks (Thai under
Inter) uses the system font. CJK fonts come in unicode-range pieces, so only the characters on the page load.
Google sees the visitor's IP on each load (as with images by URL, D55); offline before the font is cached the
fallback shows. Pretendard is not on Google Fonts and is left out rather than adding another site (jsDelivr).
The app UI keeps Geist. The Settings screen lists fonts in a grouped select, and Page appearance has a Font
submenu.

## D69 — Font of selected text and of one note (2026-12-03)

Two more levels on top of the font setting for all notes (D68); the closest wins: selected text, then the note,
then the setting.

- Selected text: a Text font menu (Default, then System, Thai, English, Others) in the top and floating
  toolbars. It is a `font` attribute on the `textStyle` mark (like text color), holding a font key, not CSS,
  drawn as `data-font` with the font's stack; `font-family` from pasted pages is dropped. Our own extension
  (`text-font.ts`), not Tiptap's `FontFamily`, which stores raw CSS. Fonts used in the text are found on each
  change and their Google Fonts load then. Markdown has no fonts, so Raw Markdown, copy as Markdown and Markdown
  export drop it, like text color. In the note's Tiptap JSON, no rules change.
- One note: Page appearance → Font (this note), with Default (the setting). Stored as an optional `fontFamily`
  key on the note, removed for Default (`deleteField`), not bumping `updatedAt`; Security Rules check it with the
  same key list as the setting (`validFontKey`), so they must be published; backups carry it.

## D70 — Syntax highlighting and code themes (2026-12-03)

Code blocks use `@tiptap/extension-code-block-lowlight` with `lowlight` (Highlight.js grammars, the `common`
set of about 37 languages) instead of StarterKit's code block. Highlighting never guesses: a block without a
known language is plain text (auto-detection is slow and often wrong). A small menu at the block's top right
(shown on hover while editing, hidden when the note is locked; the app's dropdown in a React node view, not a
native select) sets the block's language and the code theme. The language is the `language` attribute, still
the fence's info string in Markdown (` ```js `), and a language from Markdown that is not highlighted
(` ```mermaid `) stays as it is. Colors come from Highlight.js themes, which replace the five code block
colors of D48: Auto (GitHub, or GitHub Dark with the dark app theme), GitHub, GitHub Dark, Atom One Light,
Atom One Dark, Monokai, Tokyo Night Dark, Night Owl. Set from Page appearance → Code theme or the code block
menu, per device in the UI store (older saved colors read as Auto). Only the chosen theme's CSS loads (Vite
`?inline`), rewritten under `.code-hl pre` (the theme's `.hljs` colors go on the `pre`, its padding rules are
dropped so Lined rows (D40) stay) and put in one `<style>`. The grammars sit in the lazily loaded editor chunk,
not the sign-in screen. New dependencies: `@tiptap/extension-code-block-lowlight`, `lowlight`, `highlight.js`.
A block can have its own theme (the block menu's Theme, Default = the device theme): a `theme`
attribute drawn as `data-theme`, so it syncs with the note; the device theme applies to `pre:not([data-theme])`
and each theme used in the note loads for `pre[data-theme="…"]`. Markdown has no place for it, so Raw Markdown
and Markdown export drop it. No rules change.

## D71 — Guide at the bottom right (2026-12-03)

A round button with the app logo (`public/Kawaii Gold Slime with Embossed N-64x64.png`) sits at the bottom
right of every signed-in screen (above the bottom menu on phones) and opens the Guide: every tool in the app,
grouped (Type to format, Blocks, Formatting, Images, Code blocks, Search and find, Suggestions, Notes and pages,
Appearance, Data, Keyboard shortcuts), each with how to reach it, and a filter box. It is a reminder only;
nothing in it runs an action. On phones it is a sheet from the bottom, without the keyboard shortcuts section,
shortcut keys or mouse-only items (`+`, `⠿`, right-click). The content is one list in
`src/features/guide/guide-content.ts`; add an entry there when a tool is added or changed. Each time the app opens (new tab or reload), a speech bubble beside the logo shows
one random greeting (English and Thai, `GREETINGS`) for 7 s; clicking it opens the Guide, × closes it. The logo can be dragged (a mouse after 5 px of movement; touch after a 300 ms hold) and snaps to the
nearest corner on release (200 ms slide). Wider screens have four corners; phones only the two bottom ones (a
saved top corner shows at the bottom of the same side), since the header fills the top. Top corners sit 64 px
down, below the header row. The panel opens in the button's corner (phones keep the bottom sheet), so it never
appears far from the button; free placement was tried first and dropped for that reason. The corner is a
per-device UI setting (`guideCorner`, not synced). The bubble opens toward the middle of the window. "Reset
button position" at the bottom of the Guide puts it back at the bottom right.

## D72 — Secret pages: client-side encryption (2026-12-03)

Some notes can be Secret pages: their text is encrypted in the browser with AES-256-GCM before it is saved, so
Firestore, Google and anyone with the database see only ciphertext. Built with Web Crypto only (no dependency).

- **One master password per account**, not per note. A random 256-bit data key (DEK) encrypts note text. The
  DEK is stored in `users/{uid}/preferences/vault` only wrapped (AES-GCM): once by a key derived from the
  master password (PBKDF2-SHA256, 600,000 iterations, random 16-byte salt), once by a recovery key (32 random
  bytes, shown once in base32 groups). Changing the password re-wraps the DEK; notes are not re-encrypted. A
  wrong password fails the GCM check on unwrap, so no verifier or password hash is stored.
- **Recovery:** the recovery key resets the master password. A new recovery key can be made with the password;
  the old one stops working. If both are lost, Secret pages cannot be opened by anyone. Setup requires
  acknowledging this, and the recovery key screen cannot be closed until "I have saved my recovery key".
- **Session:** the unlocked DEK is a non-extractable `CryptoKey` in the tab's memory only. Reload, closing the
  tab, signing out, Lock now, or 15 minutes without a key press, click, tap or scroll locks it. Each tab
  unlocks on its own.
- **Password fields** are text inputs masked with `-webkit-text-security` (password inputs where it is missing),
  with autocomplete, spell check and autocorrect off and password-manager ignore attributes, so browsers neither
  offer saved passwords nor offer to save the master password, and Chrome's enhanced spell check never sees it.
- **Setup** runs in a transaction and refuses if a vault exists, so a second device never replaces the key.
  The vault document is never deleted (rules deny it).
- **Each encrypted value binds its note id** as GCM additional data, so ciphertext cannot be moved to another
  note.
- **Not protected:** metadata (icon, tags, background, dates, book); a device left unlocked; malicious
  extensions or XSS; old JSON backups and other devices' local data from before a note became secret; image
  hosts still see requests for images in a Secret page.
- **A Secret page** (step 2) is turned on and off from the note's ⋯ and right-click menus (Make secret /
  Remove secret), which first open the Secret pages dialog when they are locked or not set up. Title, content
  and plain text are encrypted together as one JSON value in the note's `secret` field; the plain fields hold
  `""`, an empty doc and `""` (rules require it). Icon, tags, paper, background, font, pin, read-only lock,
  book and dates stay plain. Remove secret writes the text back in plain form and always asks for the master password first, even while
  unlocked, since it lowers protection; Make secret does not. Neither changes `updatedAt`, so the note keeps
  its place in lists sorted by Updated.
- **Reading:** the notes listener decrypts Secret pages in the background while unlocked and keeps the text in
  this tab's memory, dropped on lock. Locked, a Secret page is listed as "Secret page" with "Locked" in place
  of its first line; the editor shows the master password field instead of the note. Search, sub-page lines
  and Move to another note see the text only while unlocked; locked Secret pages are not offered as targets.
  While a newer version decrypts, the previous text stays, so an open editor is not remounted by its own saves.
- **Other notes:** a Page line to a Secret page stores "Secret page" as its title snapshot, locked or not
  (`page-link-view.tsx`, `appendPageLink`); the line still shows the real title while unlocked. Older lines
  that hold a real title are rewritten when their note is next opened and edited (2026-12-27).
- **Just made secret:** the page closes in this tab (shown as "Secret page", Locked, with the password field)
  even though Secret pages stay unlocked, so it is clear it is protected; the master password opens it again.
  Other Secret pages stay open. Until it is opened, this device's unsynced title (D60) is not shown for it.
- **Writing:** `saveNoteContent` (Auto Save, renames, Page lines, moved blocks) decrypts the stored version for
  the conflict check (D32) and writes the new one encrypted; it refuses while locked. The note header shows a
  shield while a Secret page is open (status only, no lock action).
- **Steps:** (1) vault: setup, unlock, lock, change password, recovery; (2) secret page on/off, encrypt the
  title and content on save, locked view. Step 3 was deferred by the owner (2026-12-03): the server already
  holds only ciphertext; what remains is local to the device. Until then, this device's drafts and version
  history of a Secret page and the suggestion words learned from it are plain text in IndexedDB.
- **Backup:** Export all leaves Secret pages out (not written empty) and says how many; their sub-pages import
  at the top level. Deferred: encrypted Secret pages and the vault in the backup, re-encrypted on import.

## D73 — Raw Markdown mode keeps alignment, fonts and code themes (2026-12-03) — Raw mode removed by D102; `keepStyles` stays for the conflict view

Switching to Raw Markdown and editing there used to drop what Markdown has no syntax for: text alignment (D67),
fonts and colors of selected text (D69) and a code block's own theme (D70). The Raw Markdown mode and the
conflict view now serialize with `keepStyles` (`contentToMarkdown` in `src/features/data/markdown.ts`):

- A paragraph or heading that is centered or right-aligned, or holds text with a font, a text color or a
  colored highlight, is written as one line of the editor's own HTML (`<p style="text-align: center">…`,
  `<span data-font="inter" …>`). Reading Markdown parses HTML through the editor schema, so it comes back as
  the same line. Other lines stay plain Markdown. Lines inside table cells stay Markdown (a table row is one
  line), so they still lose these there.
- A code block with its own theme gets `theme=<key>` after its language in the fence (` ```js theme=monokai `,
  or ` ```theme=monokai ` without one); reading splits it back into language and theme.
- Export Markdown, Export plain text and Copy as Markdown stay clean Markdown without this HTML or `theme=`, as
  the owner asked; paste and import read both forms.

## D74 — Hide preview (2026-12-03)

For screen sharing or people nearby, a note can show only its title. The eye button in the note header turns
the preview off for that note; Data menu → Display → "Hide preview of all notes" (Settings on phones) turns it
off for every note, and the eye button is then disabled. Both are kept on this device only (`hiddenPreviews`
note ids and `previewHidden` in the UI store), never synced, so no Security Rules change.

With the preview off, the text is replaced by gray lines of fixed widths (they do not follow its length), and
tags, the editor toolbar, Table of Contents and Find are hidden. The Notes list shows that note without its first
line or tags. Note icons (emoji) and the pin, lock and Secret page marks stay; there is no eye mark in the list.
The editor stays mounted but hidden and read-only, so unsaved edits keep syncing. Search results are not changed.

## D75 — Notes column views: List, Gallery, Grid (2026-12-04)

Notes column ⋯ → View picks how notes are shown, kept on this device only (`noteView` in the UI store), never
synced, so no Security Rules change.

- **List** — the rows and sub-page tree as before (D49).
- **Gallery** — cards with a cover, the first lines of text (3), tags and date. The cover is the note's own
  background (D65), else this device's default background (D43), else a plain tint, with the note icon on it.
  As many columns as fit (at least 13rem each): one in the default column width, more
  when the column is widened.
- **Grid** — always two columns of small cards: icon, title, two lines of text, date.

Cards show top-level pages only, each with its number of sub-pages; sub-pages are reached from the page's Page
lines (D50) or by switching to List. A tag filter still shows a flat list with paths. Cards are the same
`NoteItem` with the same ⋯ and right-click menu (D26), drag to a book (D24), status marks, Secret page "Locked"
text (D72) and hidden preview (D74). Move up / Move down stay in the menu under Custom sort; there is no drag
to reorder in any view.

## D76 — Image upload to Cloudinary (2026-12-05)

Images by URL (D55) stay as they are. Image files can now also be added: paste, drag and drop onto the page, or
Insert image (`/` menu or toolbar) → Upload from device…. Firebase Storage still needs the Blaze plan, so files go
to Cloudinary. Images are mostly screenshots and not important: losing one is acceptable, wasting quota is not.

- **Before upload, in the browser** (`browser-image-compression`, in a Web Worker loaded from the app's own
  assets, not a CDN; the code is loaded only when an image is uploaded): at most 1920px on the long side,
  WebP at quality 0.85, lowered further only to reach about 1 MB. Re-drawing drops EXIF (GPS, camera). A
  PNG or WebP that would come out larger is sent as it is; a JPEG always uses the re-drawn copy. Animated GIFs
  are sent as they are. Accepted: PNG, JPEG, WebP, GIF; at most 25 MB in, 5 MB after compressing.
- **Upload**: unsigned upload preset, into folder `minotely/{uid}`. Settings in `.env.local`
  (`VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`); without them upload is hidden and pasting a
  file says it is not set up. The preset must limit formats (jpg, png, webp, gif), size (5 MB) and dimensions
  (incoming transformation, 2560px), because its name is public in the app bundle: anyone could upload with
  it. Signed uploads would need a server (Blaze or another host) and are left for later.
- **While uploading** the block shows the local file dimmed with a spinner. It is never saved: the saved
  document leaves out uploading blocks and `blob:` images (`withoutUploads`), so a reload during an upload drops
  it. Opening another note does not: the upload goes on in this tab and the image is added at the end of its
  note when done, through that note's editor if it is open again, else written to Firestore with the conflict
  check (D32). A block removed by the user while uploading is not added back. Network and server errors retry twice (after 2 s and 5 s); then the block shows
  "Upload failed" with Retry on the image toolbar and in the error message. A refused file is not retried.
  When the upload ends, the block takes the `secure_url` and is saved like any image by URL; no new note field.
- **Replace image** (image toolbar, also for an "Image unavailable" frame, e.g. a file deleted in the Cloudinary
  console): uploads a file in place of the selected image, keeping its width and alignment; the height follows
  the new picture. Until the upload ends, the old link is what is saved (`uploadReplaces`), so a reload keeps the
  old image. If the note was closed meanwhile, the image with the old link is swapped in that note.
- **Secret pages** (D72): no upload, because Cloudinary images are public to anyone with the URL and are not
  encrypted. Image links still work there.
- **Deleting**: Cloudinary deletion needs the API secret, so the browser never deletes. Removing an image from
  a note leaves the file (undo keeps working). Unused files are to be removed by a scheduled cleanup outside the
  browser after 30 days without a reference (D78); local Version History (D42) cannot be seen by it, so an
  image only in an older local version may stop showing.

## D77 — Uploaded image registry (2026-12-05)

Each upload (D76) writes `users/{uid}/images/{imageId}`: `publicId`, `url` (the `secure_url` in the note),
`bytes`, `width`, `height`, `noteId` (the note it went into) and `createdAt`. The document id is the last segment
of the public id. It is written once, right after the upload, and never updated; the owner may delete it.
Security Rules check the fields, that `url` is on `res.cloudinary.com`, the size limits and that `createdAt` is
the server time; unknown fields are denied.

It serves the cleanup (step 3: a file whose `url` no live or trashed note contains for 30 days is deleted from
Cloudinary and from here) and the storage view (V2). The image works without it: a failed write is only logged,
and the cleanup also lists the account's Cloudinary folder, so a missing record does not keep a file forever.

The registry is not in the JSON backup: it describes files in this account's Cloudinary folder, not note data,
and importing it elsewhere would mean nothing. A note's image URLs are in its content and are backed up with it.

## D78 — Cleanup of unused uploaded images (2026-12-05)

Deleting from Cloudinary needs the API secret, and Cloud Functions need the Blaze plan, so a GitHub Actions
workflow (`.github/workflows/image-cleanup.yml`, daily (around 03:00 UTC, GitHub may delay it), or by hand) runs
`scripts/cleanup-images.mjs` with the Firebase Admin SDK (`firebase-admin`, a dev dependency, never in the app
bundle) and the Cloudinary Admin API.

For each account folder `minotely/{uid}`: list its images; read all of the account's notes, Trash included
(`content` and `background.imageUrl`); a file whose public id appears there is in use. A file not in use gets
`unusedSince` in its registry record (D77); being used again clears it; after 30 days unused it is deleted from
Cloudinary, then its record. Files without a record get one. `unusedSince` is written only by the Admin SDK; the
app never writes it, and the Security Rules need no change.

Safety:

- Report only until the repository Variable `CLEANUP_DELETE` is `true`; a manual run also needs its "delete"
  box. Report-only runs still set and clear `unusedSince`, so the 30 days start counting.
- An account whose notes cannot be read is skipped, never treated as having no references.
- An account where a run would delete more than half of its files (and more than 20) deletes nothing and fails
  the job for a look. At most 200 deletions per run.
- Logs show counts and an 8-character hash of the uid, no URLs or note text.
- Separate service account with only Cloud Datastore User (`FIREBASE_SERVICE_ACCOUNT_CLEANUP`); Cloudinary key and
  secret in repository Secrets.

Accepted by the owner: Secret pages are encrypted (D72), so an image used only inside a Secret page (copied there;
upload into one is blocked) is deleted after 30 days. Local Version History and drafts (D42, D12) are not seen
either. GitHub runs schedules from the default branch only.

## D79 — Images: storage use and deleting unused images (2026-12-05)

Data menu → Storage → Images… (Settings → Images on phones) opens a dialog, loaded on first open:

- **Storage used**: number of uploaded images, total size, and how much is in use or unused, from the registry
  (D77). The Cloudinary account's own usage and credits are not shown; the owner checks them in the Cloudinary
  console (they need the API secret, and the account is the owner's alone).
- **Each image**: a thumbnail (a Cloudinary `c_fill,w_240,h_240/f_auto,q_auto` copy, made once), size, pixel size,
  upload date, and either the notes that use it (open from here; Trash opens Trash) or "Unused" with the date the
  cleanup will delete it. All / In use / Unused; newest or largest first.
- **In use** is checked here, against every note including Trash, so it is current without waiting for the
  cleanup. Locked Secret pages cannot be read; the dialog says how many were not checked.
- **Delete** is offered only for unused images. The browser cannot delete from Cloudinary (D76), so Delete sets
  `deleteRequestedAt` on the record; the next daily cleanup (D78) deletes the file and the record without the 30
  days, after checking again that no note uses it (if one does, the request is dropped). Until then the image
  shows "Deletes at next cleanup" with Undo. The Security Rules let the app change only `deleteRequestedAt`
  (set to the server time, or removed).
- **Delete all unused** asks for every unused image at once (batched writes); the cleanup still deletes at most
  200 a run, so a long list takes several days.
- **Many images**: each note is read once for its Cloudinary links (`cloudinaryIdsIn`, the public id after
  `/upload/…/v123/`, the same rule in the cleanup script), so finding where images are used does not grow with
  images × notes; only images not found that way are searched for in every note. The list shows 60 cards and
  "Show more"; thumbnails load lazily.
- No upload limit per account: the app has one user (the owner's choice).

The cleanup also removes records whose file is no longer on Cloudinary (deleted in its console), only when
deleting is switched on.

## D80 — Suggestion data view; Secret pages not counted (2026-12-05)

Data menu → Suggestions → **Suggestion data…** (Settings → Suggestion data on phones) replaces "Clear suggestion
data…". It opens a dialog, loaded on first open, that reads this account's counts on this device (D62):

- Number of entries and their approximate size; how many are single words and how many two-word phrases.
- Every entry with how often it was written and when last; search, and sort by most used, most recent or A–Z.
  200 rows at first, then "Show more" (up to 30,000 are kept).
- Delete an entry (×): it is suggested again only if written again in a note that syncs. Clear all… asks first,
  as before. The common Thai word list that ships with the app is not stored and is not listed.

Secret pages (D72) are no longer counted: the open note's words are skipped while it is a Secret page, and the
first-use count of every note skips them. Words counted before a page became secret stay until deleted here or
cleared. This is the suggestions part of D72 step 3; drafts and local versions of Secret pages are still not
encrypted.

## D81 — Page zoom (2026-12-05)

`− 100% +` in the note header, before the T menu (768px and up), zooms the whole page: text, images, tables,
code and paper lines together, unlike Size (text only) and Page width (D45). Levels 50, 75, 90, 100, 110,
125, 150 and 200%; the percentage opens the list and "Reset to 100%". One value for all notes, this device only
(`pageZoom` in the UI store). Phones have no control and no zoom; they pinch. Browser zoom keys are left alone and
work on top.

It is CSS `zoom` on the page column, so the page lays out again at the new size (no gaps as with `transform`),
and Lined paper stays aligned because its rows and lines scale together. Things placed by screen position inside
the page (block `+`/`⠿` controls, the drop line) divide by the page's zoom (`cssZoom`); image rows on Lined paper
use the layout height. Floating toolbars stay inside the page and scale with it (Floating UI reads the scale).
Known limit: dragging an image's resize handle at a zoom other than 100% changes its size faster or slower than
the pointer moves (Tiptap's resize mixes screen and layout pixels).

## D82 — Paragraph indent with Tab (2026-12-05)

Tab indents the selected paragraphs one level (2rem, up to 4), Shift+Tab moves them back. It is an `indent`
attribute on paragraphs only (not headings), stored in the note content and drawn by CSS from `data-indent`; it is
horizontal, so Lined paper rows stay (D40). Like alignment (D67), Raw Markdown mode keeps it by writing the line as
HTML (D73), and copy as Markdown and exports leave it out. No Firestore field, so no rules change.

The keymap runs after the suggestion, `/` menu, table and list keymaps, so Tab still accepts a suggestion, picks
from the menu, moves between cells and nests a list item. In an editable note Tab is always taken, even with
nothing to indent (the first item of a list, a code block), so focus no longer jumps out of the editor; a locked
note leaves Tab to the browser.

## D83 — Cover, and position and zoom for covers and backgrounds (2026-12-05)

A note can have a cover: an https image link (no upload) shown at the top of the page, above the breadcrumb, icon
and title. It is as wide as the page (Page width, D45; Page zoom, D81) and 8rem tall on phones, 12rem from 640px,
so on Lined paper it is 4 or 6 rows and the text stays on the lines (D40). Stored as `cover: { imageUrl, x, y, zoom }`
on the note, synced; notes without one have no field. Like the background it is not encrypted on Secret pages.
Added from "Add cover" above the title on hover or the T menu; on the cover, Change, Reposition and Remove (with
Undo). Locked notes show it without buttons.

Covers and background images share one frame: `x`/`y` (0–100 %) is the point kept in view and `zoom` (100–300 %)
enlarges the image around it (CSS `background-position` plus `scale` with the same origin). It is chosen by
dragging (Reposition on the cover; a preview in the Background dialog) or with arrow keys. The background fields are
optional in the rules, so backgrounds saved before D83 stay valid and show centered at 100 %; the app writes them
from now on, so the rules must be published before the app.

Gallery cards (D75) show the cover, else the note's background, else the device background, else a tint, each with
its frame. Images (D79) and the daily cleanup (D78) count a cover link as a use of an uploaded image.

## D84 — Multi-block selection, group drag and group styling (2026-12-06)

Multiple blocks (including individual list lines and blocks inside columns) can be selected together without
interfering with normal text selection. Selection is stored as sorted non-overlapping block positions in a
ProseMirror plugin (`blockSelection`) and highlighted with `.block-selected` node decorations rather than
stretching a native `TextSelection`, so non-contiguous blocks are supported and browser text selection never
competes with block selection.

- Selection methods: drag a marquee box starting from the background around the page or the empty gutter/space
  outside the text (dragging inside text stays normal text selection); `Shift+Click` on `⠿` selects a range;
  `Cmd/Ctrl+Click` on `⠿` toggles individual blocks; `Esc` from a multi-block text selection promotes it to
  block selection (`Esc` again clears it).
- Group drag: dragging `⠿` on any selected block moves the whole group in one undoable transaction (grouping
  consecutive list lines from the same list, supporting list drops and side-by-side column drops) and keeps the
  moved blocks selected.
- Group styling & actions: clicking `⠿` on a selected group opens the Block Action Menu for the group (Turn into,
  Duplicate, Move to, Delete). Both the top toolbar and a floating selection bar above the group apply inline
  formatting (Bold, Italic, Underline, Font, Text color, Highlight, Alignment) across every selected block in one
  undoable transaction; `Backspace`/`Delete`, `Mod+B/I/U`, and `Mod+D` act on the group.

## D85 — Contextual GFM table editor (2026-12-06)

Tables get contextual controls shown only when hovering or focusing a table in an editable note, staying strictly
within standard GFM pipe-table Markdown so Raw Markdown and Export Markdown never lose formatting:

- Included GFM-safe features: insert table, add/delete/duplicate row & column, drag-and-drop reorder of body rows
  (header row 0 stays fixed for valid GFM) and columns in one Undo step, multi-cell `CellSelection`, column text
  alignment (`left` / `center` / `right`), and auto-fit content (`table-auto`, horizontal scroll inside
  `.tableWrapper`).
- Excluded non-GFM features (column/row resize, merge/split cells, header column, toggling header row off, vertical
  alignment, table caption; reopened by D110 now that Markdown is lossy export only, D102) because standard GFM pipe tables cannot represent them without data loss.
- Serialize & parse: column alignment is stored on `cell.attrs.align` (`@tiptap/extension-table` v3) so
  `:---` / `:---:` / `---:` round-trips cleanly in both Raw Markdown and Export Markdown. Text alignment from the
  top/floating toolbar also updates column alignment when the cursor is inside a table.
- Positioning uses `pageColumn` + `cssZoom` (like `BlockControls`, D81) and Radix `DropdownMenu`, adding no new
  dependencies.

## D86 — Inline images in document flow (2026-12-06)

A new `inlineImage` node (extended from `@tiptap/extension-image` with `inline: true`, `group: "inline"`,
`draggable: true`, and `resize: { enabled: true, alwaysPreserveAspectRatio: true }`) lets any number of images sit
side by side inside a paragraph, wrap automatically onto new lines, resize independently, reorder via native
ProseMirror drag-and-drop, and align Left / Center / Right via the enclosing paragraph's `textAlign` — while
leaving existing block `image` nodes (D55) and Column Layout (D66) completely untouched.

- Insertion & switching: `/ Inline image` inserts URL or uploaded inline images (default width 240 px so multiple
  images sit side by side immediately); `ImageToolbar` adds a one-click Block ↔ Inline toggle, plus Edit URL,
  Replace image and Left / Center / Right alignment for both node types.
- Markdown: `inlineImage` serializes as standard `![alt](src)`. When parsing Markdown (`liftBlockNodes`), a single
  image alone on a line stays a block `image`, while multiple images on one line or images mixed with text become
  `inlineImage` nodes.
- Upload & storage: `withoutUploads`, `replaceImageFile`, and background replacement handle both `image` and
  `inlineImage`; Cloudinary usage scanning reads `note.content` directly so inline uploads are tracked automatically.

## D84 — Motion system: calm, fluid, a little playful (2026-12-07)

Replaces D15. Feel: 80 % elegance, 20 % play; motion helps reading the app and never slows writing. One set of
values for every animation, in `src/app/motion.css` (CSS variables and keyframes) and `src/lib/motion.ts` (the same
values for Motion for React and View Transitions; change both together):

- Speeds: 120 ms (hover, small state), 180 ms (most enter/exit), 240 ms (larger moves, crossfades), 400 ms only for
  signature moments (icon pop, Secret page unlock).
- Curves: calm `cubic-bezier(0.22, 1, 0.36, 1)` for nearly everything, exit `cubic-bezier(0.4, 0, 1, 1)`, and a
  spring with about 4 % overshoot (CSS `linear()`, Motion springs) for pops, menus and sliding indicators.
- Tools, in this order: CSS classes (`motion-pop` for every menu, popover, dialog and floating bar; `motion-fade`;
  `motion-icon-pop`); Motion for React (`motion/react`, installed) for layout, shared-element and presence animation
  (`layoutId` indicators, the sub-page tree); View Transitions (`withViewTransition`) for crossfades of the page
  (theme, paper, cover). Browsers without View Transitions change at once.
- Rules: animate transform, opacity and colors only (height only for short list rows); `scale`/`translate`
  properties, not `transform`, so positioning is never overridden; editor text never animates while writing (a
  "paper" view transition gives the text its own still layer); nothing animates on first paint or when a note
  opens unless it is the note's own fade; `MotionConfig reducedMotion="user"` and the global reduced-motion rule
  keep only instant changes. Motion loads after sign-in only (D18).

Phase 1 (done): menus, the `/` menu, bubble toolbars, suggestion bar, find bar and dialogs share one pop; rails and
expanded columns fade; the selected book and the Table of Contents heading have sliding indicators (the TOC now
follows scrolling); sub-pages expand and collapse with a short stagger and a springy chevron; checkboxes draw their
check when ticked by hand; Pin and the Synced check pop; a wrong Secret pages password shakes the form; theme, paper
and cover crossfade; Hide preview and the Raw Markdown switch fade. Phase 2 (done): Notes rows and cards slide to their new place
(Motion `layout="position"`, so a card that changes size never stretches its text) after a pin, sort, view change or
move up/down, and deleted rows fold away; this layout tracking is on only for 700 ms after such an action
(`pulseNotesLayout`), so typing, which re-renders the list, measures nothing. Trash rows fold away on restore and
delete forever. Books make room during a drag with the calm curve, and slide to their new place after Move up/down (a short
measure-and-slide on the `translate` property, since dnd-kit owns the row's `transform`). Images fade in when
they load or are replaced, an upload brightens when done, the Images storage bar fills from empty, and an image
asked to be deleted settles back and turns gray until Undo. Phase 3 (done): a Secret page unlocked from its
password card swings open like a notebook cover (400 ms, a copy of the card over the page, which opens underneath at
once, so decrypting and typing never wait); Version history staggers its list, slides the selected marker, fades
each preview and, on phones, slides between the list and a version; in the conflict dialog the changed lines rise in
and the side not chosen fades while it closes (the choice and save run at once); phone screens slide in from the
end when going deeper (Books → Notes → Editor), from the start going back, and Settings fades, using CSS on the
screen being shown, so no screen unmounts; the Guide logo hops now and then, tilts on hover, springs into its
corner after a drag, its greeting pops out of it, and the Guide panel grows from its corner.

## D87 — Note icons: emoji with skin tones, colored Lucide icons, a random first icon (2026-12-08)

Extends D46 (one emoji). A note's `icon` is one emoji (any skin tone; up to 16 UTF-16 units, as before) or a
Lucide icon stored as `lucide:<name>:<color>` (up to 64 characters). The color is one of ten fixed keys (`default`,
which follows the text color, `gray`, `brown`, `orange`, `yellow`, `green`, `blue`, `purple`, `pink`, `red`), the
same in Light and Dark; Security Rules check the pattern and the keys. No upload: no file storage for icons.

- Picker: a popover with Emoji and Icon tabs, Remove, a filter, Random and a skin-tone or color choice. Emoji come
  from `emojibase-data` (English data and Thai labels and tags, so both languages search), by group, with Recent;
  emoji newer than 15.1 are left out because many systems cannot draw them. Skin tone and Recent are kept on this
  device. Icons are a curated set of about 300 Lucide icons by category (`note-icon-set.ts`), searched by name,
  category and the topic words below. Emoji data and the icon set load only when needed, in their own chunks;
  `lucide-react/dynamic` was not used because it splits into one chunk per icon (about 4,500).
- "Add icon" picks at once, without opening the picker: an emoji or an icon (random color), half and half, from a
  rough topic map of English and Thai title words (`icon-topics.ts`; English words match whole words), or a general
  set when no topic fits. Clicking the icon opens the picker.
- Every place that shows a note icon uses `NoteIconView`. An app version from before D87 shows a Lucide icon as its
  stored text until it is updated. Security Rules must be published before the app.

## D88 — Starred notes (2026-12-08)

A note can be starred (`isStarred`, optional bool; missing = not starred, so creating notes never depends on it).
Starring is a bookmark, not an order: the note keeps its place in its book's list and shows only a small yellow star
before its title; Pin still raises a note to the top on its own. Like pin, starring keeps `updatedAt`.

- Starred is a shortcut at the top of the Library (and the collapsed rail) with a count, not a book: it cannot be
  edited, deleted, reordered or dropped on, and no Book document exists for it. Route `/starred`.
- The Notes column lists every starred note outside Trash from all books, flat, in the column's sort and view, each
  with its book and parent pages under the title; no New note and no Move up/down there.
- Opening a starred note opens it in its own book (`/books/:bookId/notes/:noteId`), so the Notes column switches to
  that book, as from Search. Keeping the Starred list open (a `/starred/notes/:id` route) was not chosen: it would
  change routing, the editor panel and phone navigation.
- Star and unstar from the star button in the note header or Add to / Remove from Starred in the note's ⋯ and
  right-click menus (one MenuKit list, D26). Trash keeps the star; Restore brings it back.

## D89 — Page properties: status and priority (2026-12-08)

A note has optional page properties: `status`, one of eleven fixed keys in three groups (Not started: draft,
planned, todo; In progress: in-progress, researching, in-review, on-hold, blocked; Completed: completed, verified,
archived), and `priority` (low, medium, high, urgent). Missing means none; new notes never get them, so creating a
note does not depend on the Security Rules that allow them. Labels, colors, icons and the Thai descriptions live in
`src/features/notes/note-properties.ts`; only keys are stored. Changing either bumps `updatedAt`, like tags.

- Under the note title, Properties (folding as one, folded by default, kept on this device) lists Status, Priority and Tags; tags
  moved there unchanged, with a divider below. Read-only when the note is locked. On Lined paper the toggle, each
  row and each line of tags is one row and the divider takes one row (D40).
- The Notes list shows the status chip, and a flag for High and Urgent priority only, before the date in every
  view. Notes options has Filter by status, like Filter by tag (both can be on; the list is then flat with paths).
- Like tags and icons, status and priority of a Secret page are not encrypted. Markdown export does not include
  them yet.

## D90 — Image loading state and Reload (2026-12-08)

Images that load slowly or fail get one shared treatment through `useImageLoad` in
`src/features/images/use-image-load.ts`: loading, loaded or failed; slow after 8 s of loading in view; and
`reload()`. Reload adds a cache-busting `reload=n` query to the shown URL only. The stored URL never changes, so
Reload never saves anything and works on locked notes too.

- Images dialog thumbnails: a spinner while loading, then Reload when slow or failed (in both views).
- Cover: CSS backgrounds have no load events, so the hook probes the image with `new Image()`. The cover fades in
  once loaded, shows a small spinner at the top right while loading, and shows "Cover is slow" or "Could not load
  cover" with Reload there. It is hidden while repositioning.
- Page background: the same probe. The color shows first and the image fades in over it. There is no spinner,
  because the page is already readable. When the image is slow or fails, a small chip at the bottom left of the
  editor area says "Background is slow" or "Could not load background", with Reload. Note cards in the list are
  unchanged.
- Content images (block images): a plugin in `image.ts` puts classes on each image's box, and the note never
  changes. While an image loads it shows a softly pulsing placeholder (at least 6rem tall, 16rem wide when it has
  no stored width). The placeholder can be selected, although Tiptap hides an image until it loads. After 8 s in
  view it shows "Slow to load · select it, then Reload", and failed images keep "Image unavailable". The image
  toolbar's Reload sends `minotely:image-reload` so the loading state shows again. There is no React NodeView, so
  typing, dragging, resizing and columns are untouched. Inline images only get the existing "Image unavailable"
  state.

## D91 — Book page limit (300 pages per book) (2026-12-11)

Each book can hold at most `MAX_PAGES_PER_BOOK = 300` live pages (including sub-pages; trashed notes are not counted until restored).

- Enforced in the client across every path that adds pages to a book: New note (`+`), Add sub-page (note menu and `/` Sub-page), Move to another book (note menu and Library drag-and-drop, counting the whole moved branch), Restore / Restore to from Trash (counting the restored branch), Import Markdown, and Import JSON backup (clamped to the first 300 pages per imported book).
- Not enforced in Firestore Security Rules because Rules cannot count sibling documents without maintaining separate counter documents and transactions on every create/delete/move; keeping the limit in `src/features/notes/tree.ts` keeps writes simple and offline-friendly.

## D92 — Custom page statuses (2026-12-11)

Users can define up to `MAX_CUSTOM_STATUSES = 20` account-wide custom statuses in `users/{uid}/preferences/settings.customStatuses`, synced across devices alongside the 11 built-in statuses (D89).

- Each custom status stores `{ id, label, group, tone, description? }` where `group` is one of the 3 built-in groups (`not-started`, `in-progress`, `completed`) and `tone` is one of the 8 existing status color tones.
- Notes store custom statuses as `status: "custom:<id>"` (`^custom:[a-z0-9][a-z0-9-]{0,31}$`). `firestore.rules` validates both `validStatus(d.status)` on notes and `customStatuses` (list of at most 20) on `preferences/settings`.
- Deleting a custom status does not mutate existing notes; any note still referencing a deleted `custom:<id>` falls back gracefully to a muted gray chip showing the readable id.
- Security Rules need publishing (`firebase deploy --only firestore:rules`) before saving custom statuses or assigning them to notes.

## D93 — Human-readable URLs with slug + short publicId (2026-12-12)

Book and note URLs use `{slug}-{publicId}` instead of raw Firestore document IDs:
`/books/{bookSlug}-{bookPublicId}/notes/{noteSlug}-{notePublicId}`.

- **Data model**: `books/{bookId}` and `notes/{noteId}` gain an optional, immutable 6-character lowercase alphanumeric `publicId` (`^[a-z0-9]{6,8}$`). All Firestore document IDs and internal references (`bookId`, `parentId`, `pageLink.pageId`, `recent-notes`, `lastOpened`, Dexie drafts/versions, `images.noteId`) remain unchanged.
- **Slug derivation**: Slugs are derived on the client from `book.name` / `note.title` (`src/lib/slug.ts`), keeping Unicode letters and combining marks (Thai, CJK, Latin, etc.) and capping at 48 characters. Because `publicId` is always appended, duplicate titles never collide.
- **Secret pages**: Any note with `note.secret` ALWAYS uses `secret-{publicId}` as its URL segment (both locked and unlocked), so secret titles never leak into the address bar, browser history, or copied links.
- **Backward compatibility, canonical redirect & offline**: `useRouteIds()` resolves legacy `/books/{docId}/notes/{docId}`, `{slug}-{docId}`, and `{slug}-{publicId}` purely against in-memory `useBooks()` and `useAllNotes()` (works offline, zero extra queries), and also follows notes moved to another book. `useCanonicalUrl()` redirects non-canonical URLs with `replace: true` while preserving `#block-...` hashes and debouncing title edits.
- **Migration**: New books/notes and backup imports generate `publicId` at creation. Existing records without `publicId` work immediately via `{slug}-{docId}` fallback and are quietly backfilled in batches in the background when online without touching `updatedAt`. Security Rules must be deployed (`firebase deploy --only firestore:rules`) before writing `publicId`.

## D94 — Divider styles on the existing horizontal rule (2026-12-12)

Dividers (`---`) can be styled without a new node type.

- **Model**: one optional `divider` attribute on the existing `horizontalRule` node (`src/features/editor/divider.ts`), an object with up to six keys: `style` (solid, dashed, dotted, double, fade, wavy, zigzag), `color` (palette key, not hex), `thickness` (thin, medium, thick), `width` (short, half, full), `align` (left, center, right) and `spacing` (compact, normal, wide). Only non-default values are stored; a plain divider stays `divider: null`, so old notes, `---`, the slash command, drag, duplicate and Move to work unchanged.
- **Sanitized**: `cleanDivider` keeps only known values. Unknown values from paste, backup import or another device are dropped. No Firestore rules change: the attribute lives inside the `content` JSON string.
- **Rendering**: `data-divider-*` attributes and CSS (no inline styles); only Decorative and Labeled need a node view (below). The total height is always `--divider-h`, so on Lined paper (D40) a divider is centered on one row (Wide: three rows). Wavy and Zigzag are SVG masks on `::after`, so the selection outline still shows. Colors are mid tones that read on light and dark pages.
- **Markdown**: always `---`. Like image width, the style is not kept in Markdown: switching to Raw Markdown and back, copy as Markdown and Markdown export drop it. Copy and paste inside Minotely keeps it (HTML clipboard).
- **UI**: selecting a divider (click it, or ⠿ → Divider style) shows a toolbar above it: Style, Color, Size and spacing, alignment (when not full width) and Reset, plus a symbol picker (Decorative) or an Edit label field (Labeled, applied on Enter or when it closes; Escape cancels). Changes apply to the line itself, which is the live preview; each change is one undo step.
- **Decorative and Labeled**: two more `style` values that draw line, text, line. Decorative shows a symbol (picked from the emoji panel, default `✦`); Labeled shows a short label (default `Section`, small uppercase). The text is a separate `text` key in `divider`, kept only for these two styles. `cleanDivider` strips control characters, trims and caps it at 40 characters (code points); empty text is dropped and the default shows. It renders as `data-divider-text`, so HTML copy and paste inside Minotely keeps it. Like the rest of `divider`, the text is not in Markdown (still `---`) and not in `plainText`, so search does not find it.
- **NodeView for ornaments only**: an `<hr>` has no content and only two pseudo-elements, and hiding the middle of the line behind a background color breaks over paper and image backgrounds, so pure CSS cannot draw line, text, line. A ProseMirror plugin in `DividerAttributes` supplies the `horizontalRule` node view: it always starts from the node's own `toDOM` `<hr>`; every other divider keeps exactly that `<hr>`. Decorative and Labeled become a `<div class="divider-ornament">` with the same attributes and one text `<span>` (set as text, never HTML); its `::before` and `::after` are the lines. Thickness, width, alignment, spacing and color use the same rules as the `<hr>`. On Lined paper (D40) an ornament is exactly one row (Wide: three).
- **Later**: a default style for new dividers and saved presets are D95; Lucide icons as the Decorative symbol were declined there.

## D95 — Default style for new dividers and saved divider presets (2026-12-12)

The account can set one default divider style and save up to 12 named presets. Both live in `users/{uid}/preferences/settings` and sync across devices like custom statuses (D92).

- **Data**: `dividerDefault` is the same object as the node's `divider` attribute (D94); no default means no field (clearing writes `deleteField()`). `updateSettings` writes with `mergeFields`, so a new default replaces the stored map instead of merging into it key by key. `dividerPresets` is a list of `{ id, name, divider }`: `id` is `[a-z0-9]{1,32}` (random, 12 characters), `name` is one line of at most 30 characters, `divider` is not plain. At most `MAX_DIVIDER_PRESETS = 12`.
- **Cleaned on read**: `useSettings` passes `dividerDefault` through `cleanDivider` and `dividerPresets` through `toDividerPresets` (`src/features/editor/divider-model.ts`), which drops bad ids, duplicates, empty names and plain dividers, strips control characters and keeps the first 12. That module has no Tiptap import, so Settings can use it without loading the editor in the app shell.
- **Rules**: `validSettings` allows the two keys; `dividerDefault` is a map of at most 7 known keys, `dividerPresets` a list of at most 12. Values are checked by the app, as for `customStatuses`. Security Rules must be deployed by the owner (`firebase deploy --only firestore:rules`) before saving: until then, setting a default or saving a preset fails with `permission-denied` and shows the deploy toast.
- **New dividers only**: `---` and the Divider block type (the `/` menu and block menus) get the default. Paste, Markdown import, Raw Markdown and existing notes do not. The default is not a schema attribute default: a default there would restyle every stored divider whose JSON has no `divider` key, and every `---` coming back from Raw Markdown. Instead `editor-panel` copies the setting into the `dividerAttributes` extension storage; an input rule with the same pattern as Tiptap's runs first (extension priority 101) and, without a default, returns null so Tiptap's own rule runs exactly as before. The block type inserts with `setHorizontalRule` and sets the style in the same transaction, so undo is one step.
- **UI**: the divider toolbar's Presets menu lists presets with a preview (applying one replaces the whole style, one undo step), "Save as preset…" (a name field; Enter saves, Escape cancels; off for a plain divider or at 12), "Delete a preset" (a submenu), "Use as default for new dividers" (checked when the divider already matches) and "Clear default".
- **Not in backup**: JSON backup does not export `preferences/settings`, so presets and the default are not in it.
- **Lucide icons as the Decorative symbol: declined.** The ornament node view is plain DOM; drawing a Lucide icon would need either a React root per divider node view or the whole icon set loaded into the editor bundle. Emoji and symbols from the existing picker already cover the use.

## D96 — Stable library chunks across releases, editor preloaded on note links (2026-12-12)

A release used to change the file name of almost every JavaScript chunk, so after each deploy a browser downloaded the whole app again (measured: one changed string re-downloaded 39 chunks, 768 KB gzipped). Library chunks imported the entry chunk, which holds app code, so any app change renamed them too.

- `vite.config.ts` puts libraries in their own groups (`vendor-react`, `vendor-ui`, `vendor-firebase`, `vendor-firestore`, `vendor-editor`) with `includeDependenciesRecursively: false`, so they import only each other and keep their names while only app code changes. Measured with the same one-string change: 328 KB gzipped re-downloaded.
- Lazy parts stay lazy: Markdown (`@tiptap/markdown`, `marked`) and code highlighting (`highlight.js`, lowlight) are left out of the groups on purpose; adding them pulled them into the first note load.
- A group must also hold the small libraries its modules import (`idb`, `tslib`); otherwise a group chunk and an app chunk import each other, and the library runs before what it needs is ready (seen in the browser as "Cannot read properties of undefined (reading 'create')"). The `noChunkCycles` plugin in `vite.config.ts` fails the build on any chunk import cycle.
- On a note's address, `ProtectedApp` starts loading the editor together with AppLayout and the Auth check, instead of after AppLayout. First loads (gzipped): sign-in 205 KB, signed-in shell 486 KB, first note 753 KB.
- A new library may need a group: rerun the release check (build, change one string, build, compare file names).

## D97 — Folding list items and code blocks: a view state only (2026-12-14)

A bulleted, numbered or checklist line that has nested lines can fold, as in VS Code, Obsidian or Workflowy, and so can a code block of more than three lines (amended 2026-12-14). Folding only changes what is shown; the document never changes, so folding is not saved, synced, versioned or undone, and never shows Saving.

- **Key**: a list item has no id of its own, so a fold is keyed by its first paragraph's block id (D48, the same id "Copy link to block" uses). An item without that id, or without a nested list, cannot fold. When an edit removes an item's nested list, its fold is dropped. A code block is keyed by its own block id and can fold when it has more than three lines; when an edit takes it down to three, its fold is dropped. Both kinds share one plugin, one folded set and one storage key (each item has a `kind`, `list` or `code`).
- **State**: a ProseMirror plugin (`list-fold.ts`) holds the folded keys. They change only through a transaction with the plugin's meta, no steps and `addToHistory: false`. Tiptap emits `update` only when a transaction changes the document, so Auto Save never sees a fold. On each document change the plugin finds the foldable items again by id; positions are not stored.
- **Storage**: per note and device in `localStorage` under `minotely:folds:{uid}:{noteId}`, as a JSON array of ids only (no text, so it is safe for Secret pages). It is read when the note's editor is created, cleaned on read (strings only, at most 500, ids not foldable in the document dropped) and written on each fold change. A note whose block ids were made when it opened (an older note, D48) keeps its folds only after the ids have been saved by an edit.
- **Rendering**: a node decoration adds `list-foldable` / `is-folded` to the item; a widget draws a real `<button>` (chevron, `aria-expanded`, a label with the hidden count) absolutely positioned in the gutter left of the bullet, number or checkbox, so text never moves. A folded item's first paragraph gets `data-fold-count`, drawn after the line by CSS as a small muted count of all list items hidden under it. CSS hides the nested lists (`display: none`), so Lined paper (D40) keeps whole rows. For a list line with nested lines, the Block Controls sit a further 20px left to make room for the chevron.
- **Code blocks**: a folded code block shows a preview of its first three lines, not a single header line: a code block has no title line, and three lines tell which block it is. The plugin adds `code-folded` to the node view's outer element (ProseMirror applies node decoration attributes to a node view's `dom`), and CSS clamps the code to `3lh` with `overflow-y: clip` (the block still scrolls sideways) and a mask that fades the third line. The text stays in the DOM, so Find, copy and the caret work as before. A "+N lines" bar below the preview opens it. Heights use line-height units, so on Lined paper a folded block is five whole rows (half-row padding, three lines, the bar, half-row padding). The chevron (next to Copy, so it works in locked notes too) and the bar are React buttons in the code block's view; Tiptap's React node view does not re-render when only decorations change, so the view reads the fold state through `useEditorState`.
- **Auto expand**: when the caret or a selection end lands inside hidden lines (Find, arrow keys, undo, Tab, a `#block-…` link), the items that hide it unfold, through an appended meta-only transaction. In a code block, hidden means after the end of line 3 (so Enter at the end of line 3 opens it). Folding an item that holds the caret instead moves the caret to the end of the folded line (for a code block, the end of line 3), so the fold is not undone at once.
- **Commands**: click the chevron (mousedown, so focus and the caret stay put); the block menu (`⠿`) offers Collapse or Expand on such a line or code block; the editor right-click menu offers Collapse all and Expand all (lists and code blocks) when the note has something foldable. Shortcuts: Mod+Alt+[ folds the innermost open item around the caret, a code block first when the caret is in one (again: the next one out), Mod+Alt+] unfolds the innermost folded one, Mod+Alt+Shift+[ collapses all, Mod+Alt+Shift+] expands all. Mod+Shift+[ and Mod+Shift+] were not used: on a Mac they switch browser tabs. On Windows and Linux Shift+[ reports `{`, and ProseMirror does not retry Ctrl+Alt by key position, so `{` and `}` are bound too; Thai and other layouts go through the LayoutShortcuts retry (D51), which now covers the bracket keys.
- **Motion** (D84): the chevron rotates 90° (the `rotate` property, spring curve); lists opened by the user fade and slide 4px into place over 180 ms through the Web Animations API, which changes no DOM attribute that ProseMirror would read back. No height animation. Auto expand while navigating or typing does not animate, and reduced motion turns the reveal off. Opening a code block does not animate; only its chevron rotates.
- **Scope**: the note editor only; the Version history preview shows everything open. Folding works in locked notes (click and menus; ProseMirror runs no key bindings when the editor is not editable).
- Typing costs nothing extra: an edit inside one line only maps the existing decorations; the whole note is walked again only when a step crosses a block boundary (measured on 1,500 paragraphs and 1,500 list items: about 12 ms a key before, 0.03 ms after). Inside a code block, the same path recounts that block's lines only when a step adds or removes a line break; the code block's decoration carries no count, so it is only mapped. Measured on that note plus 21 code blocks (one of 2,000 lines): a character typed in the big block about 0.04 ms a key (as before code folding), Enter about 0.07 ms.

## D98 — Public link sharing with isolated sanitized documents and mandatory expiration (2026-12-19)

A note can be shared read-only via `/share/:shareToken` without requiring visitors to sign in, while keeping private notes (`users/{uid}/notes/{noteId}`) strictly owner-only.

- **Two-document split (zero metadata leak)**: Public payloads live in top-level `sharedNotes/{shareToken}` (containing only sanitized rendering fields: `title`, `icon`, `content`, `paperStyle`, `background`, `cover`, `fontFamily`, `mode`, `expiresAt`, `createdAt`, `updatedAt` — never `ownerUid`, `noteId`, `bookId`, `parentId`, `tags`, `status`, `priority`, or `secret`). Ownership lives privately in `users/{uid}/shares/{shareToken}` (`noteId`, `mode`, `title`, `expiresAt`, `createdAt`, `updatedAt`). `firestore.rules` verifies write ownership via `existsAfter` (create) and `exists` (update/delete) against `users/{request.auth.uid}/shares/{shareToken}`. Who may create that owner index is limited by D112.
- **High-entropy token**: 21 URL-safe random characters (`A-Za-z0-9_-`, ~126 bits via `crypto.getRandomValues`, no extra dependency), never the Firestore doc ID or `publicId`.
- **Mandatory expiration**: Presets `1 hour`, `1 day` (default), `7 days`, `30 days`; `firestore.rules` denies `get` once `resource.data.expiresAt <= request.time` and caps `expiresAt` to 30 days (+1 day clock cushion). `allow list: if false`.
- **Sanitization**: `src/features/share/sanitize.ts` strips `htmlComment`, `pageLink` (sub-page lines are removed completely so sub-pages are never revealed), block `id`s, internal `/books/...` links (keeping text only), and in-flight upload placeholders.
- **Modes & lifecycle**: 1 active link per note (`live` mirrors synced edits/appearance changes automatically when online; `snapshot` stays frozen until explicitly refreshed). Secret pages cannot be shared; trashing, permanently deleting, or making a note secret automatically stops sharing. Daily image cleanup (`scripts/cleanup-images.mjs`) scans active `sharedNotes` so images used in Snapshot shares are not deleted.

## D99 — Floating Note View / Quick Reference View (2026-12-19)

Users can open the current note or any other unlocked note in a read-only Quick Reference View to read or compare content without leaving the note being edited.

- **Layout modes**: `floating` (draggable header, bottom-right resize handle, viewport clamping, minimize pill, maximize), `split-right` (vertical split inside `<main id="editor">` with resizable divider), and `split-bottom` (horizontal split with resizable divider). On narrow screens (`< 768px`), `split-right` falls back to `split-bottom`.
- **State & persistence**: `src/features/reference/reference-store.ts` persists layout mode, floating rect, and split sizes in `localStorage` (`minotely:reference-view`). The open `noteId` and live mirror are kept in memory only (never persisted) so Secret pages are never leaked across reloads. `pinned` defaults to `true` (stays open when switching notes; unpinned auto-closes on navigation).
- **Live updates & offline**: Other notes read from `useAllNotes()` live Firestore snapshots (offline-capable). When viewing the currently edited note, `EditorPanel` pushes a debounced (~200ms) in-memory mirror so edits appear live without waiting for Auto Save or writing to Firestore.
- **Read-only rendering & Secret protection**: Reuses `editorExtensions` (`editable: false`) to preserve formatting, images, tables, code blocks, callouts, dividers, paper styles, fonts, and Light/Dark theme with independent scrolling and text selection/copy. Whenever `isSecretClosed(note)` becomes true (vault lock, idle timeout, reload), Reference View closes immediately.
- **Entry points**: Note header button, Note context & `⋯` menu (`MenuKit`), Block menu `⠿` (opens sub-page on `pageLink` or scrolls to block on current note), Text selection `FloatingToolbar` (scrolls to selected block), and an in-header note switcher.

## D100 — Manual Backup (Schema v2) & Selective Restore (2026-12-20)

Replaces the one-click Export All / blind Import All flow with dedicated lazy-loaded **Export Backup** and **Selective Restore** dialogs (`src/features/data/backup.ts`, `export-backup-dialog.tsx`, `restore-backup-dialog.tsx`, `backup-host.tsx`), accessible from both Desktop `DataMenu` and Mobile `SettingsPanel`.

- **Schema v2 & Backward Compatibility**: Validated with `zod` (loaded only inside the lazy backup chunk, zero impact on initial sign-in/shell bundles). Includes `appVersion`, `exportedAt`, `partialOffline`, `includes`, `customStatuses`, `books`, `notes` (with optional `deletedAt` for Trash and encrypted `secret: { iv, data }` for Secret pages), and optional local `versions` (from Dexie). Reads both `v1` and `v2` files cleanly and rejects unknown newer schema versions.
- **Security & Privacy**: Never exports Firebase credentials, auth tokens, or public sharing records (`sharedNotes` is never re-enabled on restore). Secret pages are exported strictly in their AES-GCM ciphertext form (`title: ""`, `content: EMPTY_DOC`, `plainText: ""`, `secret: { iv, data }`) and displayed in the Restore Tree View as `Secret page (encrypted)`. The ciphertext is bound to the note id (D72), so a restored Secret page keeps its backup id when that id is free in the account (read from the server, not the offline cache); otherwise, with Secret pages unlocked, it is decrypted with its old id and re-encrypted for its new id (links in it remapped), and when locked, or when it does not open with this account's password, it is skipped with a message (2026-12-27).
- **Offline Support**: Export reads from Firestore's `persistentLocalCache` when offline, merges newer unsaved Dexie drafts for non-secret notes, and flags `partialOffline: true` with a warning banner. Restore queues Firestore batch writes into persistent local cache without blocking on network ACK when offline and reports `queuedOffline: true`.
- **Selective Restore & Data Integrity**: Tree View groups notes and sub-pages under each book with Select All / Deselect All, Destination Book (`original`, `existing`, or `new`), and Conflict Resolution (`copy` [default], `skip`, or `overwrite`). Copy mode generates fresh document IDs and `publicId`s and remaps `parentId`, `pageLink` nodes, internal `/books/.../notes/...` links, and restored Version History `noteId`s. Overwrite mode saves a local Dexie version snapshot before replacing existing notes and preserves immutable `createdAt` and `publicId` to satisfy `firestore.rules`. Enforces `MAX_PAGES_PER_BOOK` (300) and reports progress plus per-item error summaries.

## D101 — Document Outline modes, H1–H6 hierarchy, search and scroll spy (2026-12-20)

Upgrades the right-edge Table of Contents (D47) in `src/features/editor/document-outline.tsx` into a full Document Outline for long notes without adding dependencies or mutating the ProseMirror document.

- **H1–H6 support**: `StarterKit` heading levels in `src/features/editor/extensions.ts` are expanded to `[1, 2, 3, 4, 5, 6]` with matching styles (including `.paper-lined` row alignment in `src/index.css`). Outline items build an H1–H6 parent-child tree with indentation and 2-line wrapping (`line-clamp-2`) plus full-title tooltips.
- **Three modes & responsive fallback**: `compact` (default minimap bars + hover/click popover), `floating` (pinnable, left-edge resizable card with independent scrolling), and `docked` (right flex sibling of `scrollArea` in `EditorPanel` with left-edge resize handle and collapse rail so opening/resizing never resets cursor or scroll position). Screens `< 1024px` fall back from `docked` to `floating` without overwriting the saved preference; phones (`< 768px`) show a compact progress pill that opens a floating overlay.
- **Navigation, search & progress**: `useScrollSpy` measures both the active heading and reading progress (0–100%) on `scrollContainer` in one `requestAnimationFrame` pass with `ResizeObserver`. Active items auto-scroll into view inside the Outline list, groups with child headings support expand/collapse (plus Expand all / Collapse all), and notes with 4+ headings show an instant heading search input with parent context.
- **Persistence**: `src/features/editor/outline-store.ts` persists `mode`, `width` (200–380 px), `pinned`, `collapsed`, and per-note collapsed heading groups in `localStorage` (`minotely:document-outline`).

## D102 — Rich text first: Raw Markdown mode removed (2026-12-24)

Minotely is a rich-text workspace, so the note body is edited only as rich text. Tiptap JSON (D10) stays the
only stored form; nothing in the data changes and no migration runs.

- The Markdown / Rich text toggle, its textarea and the Raw-mode page statistics are removed (D34 is undone).
- Markdown stays as a way in and out: live shortcuts, Paste Markdown, Import `.md`, Export `.md`, Copy as
  Markdown. Export and copy may be lossy (colors, fonts, alignment, image size, divider style); the stored note
  is never changed by them. Full JSON backup stays lossless (D100).
- A new node, mark or attribute needs no Markdown round trip. It gives a best-effort `renderMarkdown` (or none)
  for export and copy, and parses Markdown only when typing or pasting it is useful.
- `contentToMarkdown(…, { keepStyles: true })` from D73 now serves only the conflict compare (D58), so style
  changes still show up there.
- Find in note (D59) and the editor tools no longer need a Raw-mode exception.
- Not done here: a per-note document schema version (added when the first change needs a migration), Export
  HTML, and new block libraries (each is its own decision and dependency approval).

## D103 — Animated Guide mascot with Lottie (2026-12-27)

The Guide button (D71) shows an animated mascot (`src/features/guide/guide-mascot.tsx`) instead of the still PNG
with the CSS hop.

- Player: `lottie-web`, imported only as `lottie-web/build/player/lottie_light` (SVG renderer, no expressions,
  no `eval`) by dynamic `import()` after the app shows: its own chunk (about 47 kB gzip), not in the sign-in screen.
- Animation: `public/guide-mascot.json`, made from the owner's `public/lottie.json` with its embedded PNG reduced
  from 512 px to 160 px (488 kB → 80 kB), sharp at the 80 px button on 2× screens. Layers and timing are unchanged.
- The still logo shows until the animation is ready and stays if the player or file fails to load. The 32 px logo
  in the Guide panel header stays the PNG.
- The animation loops; it pauses while the mascot is held or dragged and stops on its first frame with
  `prefers-reduced-motion` (D84). The hover tilt stays; the CSS hop (`guide-idle`) is removed.
- The button is 80 px, set only by `BUTTON_SIZE` in `guide-button.tsx`; the mascot fills it.

## D104 — Export HTML: one self-contained file (2026-12-27)

Export HTML (T menu, editor right-click menu, note row ⋯ / right-click menu) downloads `<title>.html`
(`src/features/data/html-export.ts`), loaded on demand.

- Built from the note's Tiptap JSON with `generateHTML` and the editor's extensions, so no new dependency. The
  same page as the editor, without editing tools: list and code folds show in full (D97), hidden comments are
  left out (D64), Decorative and Labeled dividers are drawn as the editor draws them, checkboxes are disabled,
  block ids are dropped, and a sub-page line links to that page in Minotely.
- Styles: `src/features/data/html-export.css`, inlined into the file. Plain CSS that mirrors the editor content
  rules in `src/index.css` (no Tailwind), light or dark from the reader's setting, and a print layout. A change to
  how the editor draws a block should be mirrored there.
- Images are embedded as data URLs (fetched once at export, 4 at a time) so opening the file never loads from
  Cloudinary again and works offline. An image that cannot be fetched (CORS, offline) stays an https link; the
  toast says how many.
- Fonts: the note's font and fonts of selected text link their Google Fonts stylesheet; without a connection
  the file falls back to system fonts.
- A Content-Security-Policy meta allows no scripts, images only from the file or https, styles inline or from
  Google Fonts.
- Not in v1: code syntax colors (code blocks are plain monospace), page cover, icon, properties, background and
  paper style.

## D105 — View Markdown source, read only (2026-12-27)

"View Markdown source" (T menu and editor right-click menu) opens a dialog
(`src/features/editor/markdown-source-dialog.tsx`) with the page as Export Markdown writes it (`noteToMarkdown`,
clean Markdown without the `keepStyles` HTML of D73), its line count and Copy all. It is read only: there is no
way back from Markdown into the note, so the editor stays rich text only (D102). It shows the page as it is on
screen when opened, unsynced edits included; it does not update while open.

## D106 — Equations with KaTeX (2026-12-27)

`@tiptap/extension-mathematics` with `katex` (^0.18, the extension's supported range), in
`src/features/editor/math.ts`: inline and block equations, stored as LaTeX in the node (`latex`).

- Insert: `/` Equation, `/` Inline equation, or the package's typing rules (`$$x$$` inline, `$$$x$$$` on its own
  line for a block). Markdown: `$x$` and `$$ … $$`. The Markdown reader for `$…$` is stricter than the package's
  (no space just inside the dollars, no digit after the closing one) so pasted text like "$5 and $10" stays text.
- Edit: click an equation, or select it and press Enter: a dialog (`math-dialog.tsx`) with the LaTeX, a live
  preview and Remove. KaTeX runs with `throwOnError: false` and `trust` off.
- The LaTeX is part of the search text (`leafText`). Export HTML writes equations as MathML, which browsers draw
  without KaTeX's CSS or fonts.
- KaTeX is in the editor's `extensions` chunk (about 75 kB gzip more), not the sign-in screen;
  `vite.config.ts` keeps `@tiptap/extension-mathematics` out of `vendor-editor` to avoid a chunk cycle.
- Not done: Lined paper does not round equation heights to whole rows.

## D107 — Mermaid diagrams under code blocks (2026-12-27)

A code block whose language is `mermaid` draws its diagram under the code (`mermaid-preview.tsx`), 400 ms after
typing stops, on an eggshell card (`#fbf8f1`) in Mermaid's light theme in both app themes. Code blocks in
Mermaid keep a row at the top for their tools, which sit above the code and the diagram. The diagram is not stored: the note keeps the code only, so
Markdown, copy, sync and history are unchanged.

- `mermaid` (^13) loads only when a note shows a diagram (its own chunks). It runs with `securityLevel: "strict"`
  (no scripts or click handlers; labels sanitized). An error shows its first line under the code.
- The code-block toolbar's </> button hides the code under a diagram. Hidden is a view state on this device by
  block id (`diagram-code-hidden.ts`, like folds, D97): it saves and syncs nothing.
- `/` Mermaid diagram inserts a code block with a starter diagram. Export HTML adds the diagram as SVG under the
  code.

## D108 — `@` links to other pages (2026-12-27)

Typing `@` opens a menu of the newest matching pages of every book (`note-mention.ts`, same menu as `/`); Enter
inserts an inline `mention` node (`@tiptap/extension-mention`) with the page id and a title snapshot.

- The chip shows the page's icon (a page icon when it has none) and live title, without `@`, and opens it (Ctrl/⌘+click: new tab). A page not found (deleted) shows the
  stored title faded with "Deleted"; a closed Secret page shows "🔒 Secret page".
- A Secret page is stored as "Secret page", never its title, so the title does not reach other notes, their search
  text or exports.
- A mention made before its page became secret keeps the old title until its note is opened: then
  `NoteMentionView` replaces it with "Secret page", saved with that note's next edit (2026-12-27). Copies already
  saved elsewhere (backups, local versions, snapshot shares) keep the old title.
- Markdown and plain text write `@Title`. Shared pages turn mentions into plain text (`sanitize.ts`): visitors
  cannot open private pages. The title snapshot is set when inserted; a later rename shows live in the app but not
  in exports.

## D109 — Toggle blocks (2026-12-27)

`@tiptap/extension-details` (`toggle-block.ts`): `/` Toggle wraps the current block in a summary line and content
that opens and closes. Markdown: `:::details`.

- Open or closed is a view state on this device, by block id, like list folds (D97): the package's `persist`
  option stays off, so toggling saves nothing, syncs nothing and adds no undo step. Notes open with toggles as
  they were left on this device; on another device they start closed.
- A closed toggle opens by itself when the selection moves inside (arrow keys, Find, a block link).
- Export HTML writes `<details open>`, so the file shows everything, like folds.

## D110 — Advanced tables: grid actions, cell color, header row and column (2026-12-27)

With Markdown an export only (D102), tables may hold what GFM cannot. Delivered in stages, each tested before the
next: (0) grid actions, (1) cell color and header row/column, (2) sort, (3) column resize, (4) merge and split.
Table templates were dropped.

- Grid actions: `table-actions.ts` works on the TableMap grid, not row and cell child indexes, so a merged cell
  never shifts a column or row index. Inserting through a merged cell grows it; deleting shrinks it
  (`removeRow` / `removeColumn` from prosemirror-tables). Row drag needs no cell spanning rows, column drag needs no
  merged cells (`canMoveRows`, `canMoveColumns`); the handles still open their menus.
- Cell color: cells store a color key (`background`: gray, red, orange, yellow, green, blue, purple, pink) and
  render a translucent `background-color` inline, so the app, shared pages and Export HTML show it with no extra
  CSS, in light and dark. Set it for a row or column from its menu, or for the selected cells (or the caret's
  cell) from the table bar. Markdown leaves it out.
- Header row and header column are table-wide switches in the table bar (Table options). The header row is
  whatever the first row's cells are; with it off, the first row moves, deletes and gets rows inserted above like
  any other. The header column is the first column below the first row; inserting a column at the far left moves
  it to the new column. Markdown keeps a header line only when the first row has a header cell.
- Sort: the column menu sorts the body rows A → Z or Z → A in one Undo step; the header row stays on top. Whole
  numbers in a cell (1,200 · -5 · 10% · ฿30) sort as numbers, other text with `Intl.Collator(["th", "en"],
{ numeric, sensitivity: "base" })` (Thai before English, case ignored); empty cells go last both ways; equal rows
  keep their order. Off while a cell spans rows, or with fewer than two body rows.
- Column resize: `Table.configure({ resizable: true, cellMinWidth: 96 })` (prosemirror-tables `columnResizing`).
  Dragging a column's right edge stores `colwidth` on its cells, so widths are saved and synced; 96 px matches the
  cells' CSS minimum. Columns never dragged still auto-fit; when every column has a width the table is exactly
  that wide and scrolls in `.tableWrapper`. Table options → Reset column widths clears them all (one Undo step).
  Mouse only (no handle on touch screens); shared pages and Export HTML keep the widths, Markdown does not.
- Page zoom: ProseMirror's `posAtCoords` misses cells inside the page's CSS `zoom`, so prosemirror-tables never
  found a column edge. `TableResizeHover` (`table-view.ts`, priority 1000) finds the edge from the cell element
  under the pointer and sets the same resize handle. When every column has a width the table is exactly that wide
  (`min-width` no longer forces it to the page), and the last column's handle stays inside the table.
- Merge and split: the table bar's Merge cells (two or more selected cells forming a rectangle) and Split cell (a
  merged cell) use prosemirror-tables `mergeCells` / `splitCell`, one Undo step each; merged text is kept, one block
  after another, and a split leaves the other cells empty. Rows with a cell spanning rows cannot be dragged or
  sorted; columns cannot be dragged while any cell is merged. Markdown has no merged cells: `FitTable`'s
  `renderMarkdown` spreads each merged cell back over its grid (text in its first slot, empty cells for the rest),
  so columns stay in place. Shared pages and Export HTML keep `colspan` / `rowspan`.
- Fit to page width (Table options) is a switch stored on the table (`fit`, rendered `data-fit`). `FitTableView`
  (`table-view.ts`, a subclass of Tiptap's TableView) makes a fitted table 100% of the page column with fixed layout
  and each column a share of it in proportion to its stored width, so it follows page width and zoom. Turning it on
  stores the shown width of any column with none, so proportions stay as seen; turning it off leaves widths alone,
  so the table returns to them. Dragging a column edge while fitted changes the proportions. Shared pages render
  it the same; Export HTML rewrites the columns to percentages.

- Tables in lists (2026-12-27): list items already allow any block after their first line. On a bullet, numbered
  or checklist line, `/` Table and the toolbar's Insert table (`insertTableHere`) add the table under that line in
  the same item, like an image, instead of ProseMirror's default, which split the list around it. Markdown writes
  it indented under the item and reads it back the same.
- A list item must start with a line (`paragraph block*`), so a table cannot be its first child. When that line is
  empty and the table follows it, CSS gives the line no height and the table sits beside the bullet, number or
  checkbox (also on shared pages and in Export HTML). The line stays in the note: ↑ from the table reaches it,
  and typing shows it again. No schema change, so older builds and Markdown are unaffected.

## D111 — A note from a newer build never opens in an older one (2026-12-27)

Tiptap does not drop a node or mark type it does not know: it replaces the whole document with an empty one,
and the first edit then saves that empty page over the note (the conflict check passes, because nothing else
changed in Firestore). Earlier decisions that say an older build "may drop these nodes" understate it.

- Before the editor mounts, `contentFitsSchema` (`extensions.ts`) builds the note (or its local draft) with
  the editor schema. If that fails, the editor is not created and the panel shows "Reload to update the app";
  nothing can be typed or saved for that note.
- The same check runs on "Use other version" in a conflict: the other version is kept, and the note closes
  with the same message instead of being put in the editor.
- Content that is not JSON at all keeps the old empty-document fallback; a newer build cannot cause it.
- This protects builds from this one on. Tabs still running an earlier build are not protected, so reload
  every device after deploying.

## D112 — A share token belongs to whoever first publishes it, for good (2026-12-27)

The share token is in the public link, and D96's rules let any Google account create
`users/{its uid}/shares/{token}` for any token, which then passed the ownership check on `sharedNotes/{token}`:
anyone with a link could rewrite or delete the page, or publish again on it after the owner stopped sharing.

- Each published token gets an empty tombstone `shareTokens/{token}`, written in the same batch as the owner
  index and the public doc. Tombstones are never read and never deleted.
- The owner index can be created only when the token has no tombstone and no public doc before the batch, and
  has a tombstone after it. A token that was ever published (or another account's live link) cannot be
  claimed.
- Every stop (Stop sharing, regenerate link, Trash or Make secret, expired cleanup) writes the tombstone too
  (`revokeShare` in `share/api.ts`), so shares made before this rule get one when they stop. Stops run one
  batch per share, as Security Rules allow only a few document checks per batch.
- Not covered: tokens stopped before this rule was published have no tombstone; their old links can be
  claimed by someone who has them.
- Security Rules must be published by the owner.

## D113 — Drafts across tabs and closed notes; version cleanup checks the server (2026-12-27)

- **One draft per note, shared by tabs.** Drafts stay keyed by note id (D12). A sync now deletes the draft only
  while it still holds what was synced (`deleteDraftIfSynced`), so another tab's newer edits in it are kept.
- **Closed notes sync too.** An editor's last sync can fail (offline, error) after the note closes. Such drafts
  are now synced at app start and on reconnect (`draft-sync.ts`), with the same check as Auto Save
  against the draft's base. A draft that conflicts, belongs to a locked Secret page or fails stays, and opening
  the note handles it as before.
- **Open notes are left to their editor.** An open editor holds a Web Lock on its note (across tabs) until its
  last sync settles; the background sync skips notes whose lock is taken, so it never writes another tab's
  edits under it (which would show that tab a false conflict).
- **Version cleanup (D42).** The Trash lists can come from an incomplete cache. Each note missing from them is
  now looked up on the server, and its local versions are deleted only when the server confirms it is gone.

## D114 — `[[ ]]` links and Backlinks (2026-12-27)

- **`[[` is a second trigger for D108 links.** It opens the same menu as `@` (titles with spaces, closed by `]`)
  and inserts the same `mention` node, so storage, Security Rules, backups, Markdown (`@Title`) and shared pages
  do not change. Typing `[[Title]]` in full links the one page whose title matches exactly (case ignored, not
  this page, never a Secret page); with no match or several, the text stays. No page is created from the menu.
- **Backlinks** (`backlinks.tsx`): under the page, the pages whose content holds a mention of it, newest first,
  with the text of the first linking block. Worked out on this device from the notes already listened to (D33),
  so no extra reads; only notes whose content contains the id are parsed. Sub-page lines (D50) are not counted:
  the breadcrumb already shows the parent.
- Closed Secret pages have no content on the device, so their links are not listed; an open Secret page lists
  and is listed while it stays open. Backlinks are app-only: not in exports or shared pages.

## D115 — Reading place per note, this device only (2026-12-27)

- Each note opens where it was left on this device: after a link, Back, or reopening the tab
  (`scroll-memory.ts`). Like folds (D97), it is a view state in localStorage (`minotely:scroll-positions`, the
  200 latest notes by note id); never part of the note, so it never saves or syncs.
- The place is the top block on screen (block id, D48) and how far into it, with the raw offset as a fallback,
  so edits above it on another device do not move it. While the page settles (images, diagrams, node views)
  it is placed again for up to 3 s, until the reader scrolls, taps or types.
- A `#block-…` link (D48) wins over the saved place. Scrolls while the page is hidden are not saved.

## D116 — Reading, Editor and Source views (2026-12-27)

Narrows D102: the editor still edits only rich text, but a note can be viewed three ways, chosen by a switch in
the page stats bar (`view-mode-switch.tsx`).

- **Per note, this device only.** `view-mode.ts` keeps the mode in localStorage (`minotely:view-modes`, the 200
  latest notes that are not on Editor); never part of the note, never synced. Lock (M5.6) stays the synced
  read-only switch; Reading or Source makes a note read only on top of it.
- **Reading**: the editor with `setEditable(false)`, so toolbars, block handles, title, icon and properties are
  read only, as with Lock.
- **Source** (`source-tags.ts`, `source-view.tsx`): the page as our own tags, read only, live (rebuilt 150 ms
  after a change, e.g. a sync), with Copy all. Short HTML-like tags for common nodes and marks (`p`, `h1`–`h6`,
  `ul`/`ol`/`li`, `checklist`/`task`, `quote`, `pre`, `b`, `i`, `a`, …); any other node or mark uses its stored
  name in kebab case, so new ones show without code changes. Attributes are written with their stored names,
  only when they differ from the schema default; block ids (D48) are left out. Text stays as typed: only `&`
  before an entity name and `<` before a tag are encoded.
- Source has no parser: there is no way back into the note, so storage (Tiptap JSON, D10), Auto Save and sync
  are unchanged. Editing in Source would be its own decision.
- In Source the editor stays mounted but hidden (its unsaved state stays); Document Outline and Find are hidden.

## D117 — Markdown markers shown around the mark under the caret (2026-12-27)

- With the caret inside or at the edge of inline code, bold, italic, strike or highlight, `mark-reveal.ts` draws
  its Markdown markers (`` ` `` `**` `*` `~~` `==`) muted at both ends of that run of the mark, joined across text
  nodes; nested marks nest their markers (`**ab *cd***`).
- Widget decorations only: never in the note, so nothing is saved, synced, copied or exported, and the editor stays
  rich text (D102). The markers cannot be edited; formatting is removed the usual way.
- Not shown for a range selection, in code blocks, or when the editor is read only (Lock, Reading, Source, D116).
  Links (the link bubble shows the URL), underline, colors, fonts, sub/superscript and equations have none.
  Always on; no setting. The line shifts by the markers' width while the caret is in the mark.

## D118 — Duplicate a sub-page from the Notes column (2026-12-27)

- Duplicate in a sub-page's ⋯ and right-click menu (one MenuKit row action, D26) uses `duplicateSubPage`, the same
  copy as duplicating its Page line with ⠿: new id, same content, icon, tags, status, priority, paper, background,
  cover and font, title + " (copy)", same parent. Lock, pin and star are not copied.
- Only that page: its own sub-pages are not copied, as with the Page line duplicate.
- Nothing is shared with the source: Firestore gives the note id, the `publicId` (D93) is drawn again until it
  differs from every loaded note's (`takenPublicIds`), and every block gets a new id (`withFreshBlockIds` in
  `block-ids.ts`; a mention's page id is kept), so device view states keyed by block id (Mermaid code hidden)
  are not shared. Both duplicate paths (row menu and ⠿ on a Page line) do this.
- The parent gets a Page line at its end (`linkFromParent`: the open editor adds it, else `appendPageLink` with
  the D32 check). The copy is not opened.
- Disabled for Secret pages (their decrypted text would be stored plain, as D72 forbids) and when the book is
  full. The copy is made from the synced note: edits of an open page from the last moment before Auto Save are
  not in it.

## D119 — Toggle headings (2026-12-27)

- A toggle heading is a toggle block (D109) with a `heading` attribute (1–3, default none) on the `details` node,
  rendered `data-heading`; CSS draws its summary line like H1–H3. Open or closed stays a view state on this device
  (D109). No new node: content, Firestore and backups only gain the attribute inside the note JSON.
- `/` Toggle heading 1–3 (`insertToggleHeading`): in a toggle's summary it sets the level; on a text line the line
  becomes the summary and an empty line goes inside; a line with more than text (mention, equation) or where a
  toggle cannot go is wrapped as `/` Toggle does, then given the level.
- `# `, `## `, `### ` at the start of a summary set the level; Backspace at the start of a toggle heading first
  removes the level, then (as before) unwraps the toggle.
- Document Outline (D101) lists toggle headings at their summary line, with the same hierarchy as headings;
  headings inside a toggle are listed too, and going to one opens the toggle.
- Markdown writes `:::details {heading="2"}` and reads it back (the level comes back as text "2", which every
  reader treats the same). Export HTML and shared pages style it from `data-heading`. A tab on an older build
  drops the attribute when it saves the note (the text stays).

## D120 — Folding heading sections (2026-12-27)

- A heading (H1–H6) folds its section: the blocks after it in the same parent, up to the next heading or toggle
  heading (D119) of the same or a higher level. Built into the D97 fold plugin (`list-fold.ts`, kind `heading`), so
  it shares its rules: a view state per note on this device (key: the heading's block id), never saved, synced,
  versioned or undone; ⠿ Collapse / Expand, Collapse all / Expand all and Mod+Alt+[ / ] work on headings; the caret,
  Find or a block link reaching a hidden block opens the section.
- A heading can fold only when its section has a block. Sections are found in every container (the page, callouts,
  columns, toggles, list items), not across them, and not in tables.
- Drawing: the same chevron as list lines, left of the heading (shown on hover, when folded and on touch screens;
  closer on phones so it stays on screen), the hidden-block count after a folded heading, and `display: none` on
  the section's blocks. Block controls move left of the chevron, as for list lines.
- Toggle headings keep their own ▸ and are not folded this way; they only end sections.

## D121 — `#tags` in the text (2026-12-27)

- A `#tag` written in a page is plain text: no new node, field, rule or backup change. It is found by
  `findInlineTags` (`notes/tags.ts`): `#` at a line start or after a space or punctuation (not inside a word, URL
  or `&#…;`), then letters of any script (Thai marks included), digits, `_`, `-`, `/`, with at least one letter;
  normalized like the Tags property (`normalizeTag`, lower case, 32 characters). Not in code or links.
- A note's tags are its Tags property (D89) plus the `#tags` of its `plainText` (`tagsOfNote`), read from the
  notes already loaded, so grouping across books and levels costs no extra reads. Content tags are not copied into
  the Tags property; the book tag filter still uses the property only. Locked Secret pages have no text on the
  device: only their property tags count.
- Search (D4): a `#term` must equal one of the note's tags (no `#bugfix` for `#bug`); a plain term still matches
  title, text and property tags as before. Typing `#…` in search lists matching tags with page counts
  (`tagCounts`), picked with the arrows and Enter.
- Editor: `Hashtag` (in `editorExtensions`, so shared pages and previews too) draws tags as inline decorations.
  Ctrl/⌘+click, or any click when the editor is read only, sends `minotely:tag-search`; the signed-in layout opens
  search with `#tag ` (`openSearch`). Shared pages have no listener. The `#` menu (`note-mention.ts`, same menu as
  `@`) suggests existing tags after `#` and a letter, most used first; `# ` at a line start still makes a heading.

## D122 — Focus and Zoom in on a block (2026-12-27)

- Two view modes on one block, from the ⠿ menu or the keyboard: **Focus** (Mod+Shift+.) dims everything else to
  25 % opacity (fades in with the motion tokens, D84; no blur: blur costs scrolling on long notes and still leaves
  hidden text selectable); **Zoom in** (Mod+Alt+Z) hides everything else with `display: none`, like a folded section
  (D120), and draws a path back at the top (← Whole page / parent list lines and toggles, each clickable). Not Mod+.
  (Superscript), Mod+Alt+. (taken by common browser extensions) or Mod+Alt+F (Find and replace on macOS, D59).
- The block is a list line with its sub-lines, a heading with its section (same rule as D120), or any other block;
  from the keyboard: the innermost list line around the caret, else the caret's heading, else its top-level block.
  Siblings of the block and of each block around it get the class; table cells are left alone.
- `block-focus.ts` keeps it as plugin state only (target position mapped through edits): never saved, synced,
  versioned or undone, and gone after reload or when the note changes. It ends on Esc (low priority, after the `/`,
  `@` and `#` menus), the same item or shortcut again, the badge in the bottom bar (phones have no Esc), the block
  being deleted, or the caret or selection leaving the block (a click elsewhere, arrow keys, Find, undo). Entering
  moves the caret into the block. Reading place (D115) is not saved while zoomed in.

## D123 — Footnotes (2026-12-27)

- A footnote says where a word came from: a web page, another note, or free text (a book, a person). It is an
  inline atom node `footnote` after the word (`kind` url | note | text, `href`, `noteId`, `label`), stored in the
  note content like a mention (D108): no new field, rule or backup change. The number is not stored: a decoration
  (`data-n`) numbers footnotes in page order, so they renumber as they move. The node adds no text (search, plain
  text, statistics).
- Adding: select the word, then the floating toolbar ⋯ or the right-click menu → Add footnote, or `/footnote` after
  the word. One dialog (`footnote-dialog.tsx`) takes a pasted link (any http(s) address, `www.…` too), a page
  title (Secret pages are not offered, like `[[ ]]`) or the typed text. A footnote to a page that later becomes
  Secret has its title replaced with "Secret page", as mentions do.
- Reading: the title attribute shows the source on hover. A click opens the dialog (edit, open, remove); read only
  or Ctrl/⌘+click, a link opens in a new tab and a page opens. The "Footnotes N" button in the bottom bar, next
  to Statistics, lists them with the words before each; picking one selects it (opening folds or zoom) and scrolls
  to it. No list at the end of the page.
- A footnote to a note counts as a link to it in Backlinks (D114).
- Markdown writes GitHub footnotes, `word[^1]` and `[^1]: source` at the end (`[title](url)` or `<url>`, `@Title`
  for a page, text as is), and reads them back; a page comes back as text (its id is not in Markdown). HTML export
  numbers them with a CSS counter; Source view (D116) shows `<footnote kind=… >`.

## D124 — Link Banner and Media Embed (2026-12-27)

- A link can show as a **Banner** card or an **embedded player**: a block node `linkPreview` (`href`, `view` banner
  | embed, `title`, `description`, `image`, `site`) stored in the note content; no new field, rule or backup change.
  Markdown, HTML export and copies write the link (`[title](url)` or `<url>`), so Markdown brings back a link.
- Paste: a lone http(s) link pasted on an empty top-level line becomes a link plus a small menu (Link · Banner ·
  Embed when the site can embed); arrows and Enter pick, Esc, typing or clicking away keep the link. Elsewhere
  paste is unchanged. Later: the card's buttons (link · banner · embed · open) and, for a link alone on its line,
  the link edit bar.
- Banner details come from Microlink's public API (owner's choice over a Cloud Function or no lookup): the browser
  cannot read another site's page (CORS). Only the pasted URL is sent to `api.microlink.io`, once, when a Banner
  without details shows in an editable note; the answer is stored in the node, so it is not asked again (failures
  retry later; the free tier has a daily limit). Pictures are hotlinked from the site.
- Embeds are worked out on this device from the URL (`embeds.ts`): YouTube (`youtube-nocookie.com`, start time,
  Shorts upright), X (`platform.twitter.com/embed`, height from its resize message, dark theme), Vimeo (dnt), Loom,
  Spotify, SoundCloud, Google Maps (no key: `output=embed`; short `maps.app.goo.gl` links cannot embed), Figma and
  CodePen. Iframes are lazy and sandboxed (scripts, same origin, popups, presentation).
- Size and place: drag the right edge to set a width (`width` in px; dragged to full width or double-clicked, it
  fills the line again); ratio players scale their height, fixed-height ones (X, Spotify, SoundCloud, CodePen) only
  their width. `align` left | center | right from the card's buttons. A cover over the player during the drag keeps
  the iframe from taking the pointer. Side by side uses Columns (⠿ → Side by side with next, D66), not an inline
  node: an iframe inside a line of text breaks the caret, selection and IME, and would need a second node type.
- Fix found on the way: `extendNodeSchema` runs for every node, so the mention's and equations' `leafText` reached
  all nodes (equations' won). Each now applies only to its own node, so imported plain text keeps `@Title`.

## D125 — Embedded pages, read only (2026-12-27)

- Another note, or one block of it, shows inside a note: a block node `noteEmbed` (`noteId`, `blockId`, `title`
  snapshot) in the content; no new field, rule or backup change. The content is never copied: it is read live from
  the notes already loaded (`useAllNotes`), so no extra reads, offline works, and it follows the other note's
  edits. It is not this note's search text, statistics or Markdown (`![[Title]]`, Obsidian's syntax, comes back as
  text).
- Read only on purpose: editing in place would put two editors on one note (Auto Save, drafts and conflicts,
  D58) and risk lost text. Open or Reference View edits it.
- Adding: `/embed page` (a page picker; this page and Secret pages are not offered), `![[Title]]` typed alone on a
  top-level line (exact title, like `[[ ]]`, D114), or a link to a page of this app pasted alone on an empty line
  (Link · Embed page in the paste menu, D124). A `#block-id` in the link embeds that block: a list line with its
  sub-lines in its own list, a heading with its section (D120), else the block. A pasted link's note id is set to
  the note's own id once it loads, for Backlinks (embeds count as links there).
- Drawing: a frame with the page's icon and title (open, Ctrl/⌘+click in a new tab, Reference View) and a read-only
  editor drawn only near the screen; over about 420 px it is cut with "Show more". Secret pages (locked or open)
  show a lock, deleted or missing ones "Page not found", a deleted block "no longer in the page". Embeds go two
  deep, and a page already shown above (including the page itself) is not embedded again.
- Shared pages (D96) keep only an empty `noteEmbed` ("Embedded private page"). Found on the way: a footnote to a
  note (D123) put the note id in the shared payload; it is now shared as a text footnote with the title. Events
  from an embedded editor (footnote clicks) are handled only by the editor they came from.

## D126 — Delete protection (2026-12-27)

- **Rules:** a note document can be deleted only while it is in Trash (`deletedAt != null`), or when it is already
  gone (so Empty Trash on two devices does not fail). Restoring on another device during the Undo wait makes the
  delete fail; the pages stay. Owner deploys the rules.
- **Undo:** Delete forever and Empty Trash hide the notes from Trash and show an Undo toast for 8 s; only then is
  anything deleted. Closing the tab during the wait deletes nothing. `deleteNoteForever` is gone; both use
  `emptyTrash` (`trash/forever-delete.ts`).
- **Local copy:** before deleting, each note's backup entry (`toBackupNote`, the same shape as Export Backup;
  Secret pages keep only ciphertext) is stored in Dexie `deletedNotes` for 30 days, on this device only (no new
  Firestore field or cost). Trash → "Deleted forever on this device" restores one through `restoreBackup` (copy
  mode) into its book, or the first book if its book is gone; it comes back as a page, at the top level if its
  parent is gone. A non-secret page gets a new id, so old `@` links to it stay broken; a Secret page keeps its id
  (D72). If the delete fails, the copies are removed again.
- Not done: protecting single pages from deletion, and Trash for books (deleting a book still deletes it at once,
  its notes go to Trash).

## D127 — Page tabs (2026-12-27)

- Another view of sub-pages (D49), not new data: tabs come from the same live notes and order as the Notes column
  (`pageFamily` in `notes/tree.ts`: effective parents, `sortNotes` with the current Sort, pinned first). Nothing is
  stored; there is no "open tabs" state and no close button, unlike Obsidian, because each tab is a real page.
- Which tabs: on a page with sub-pages, that page (first, set apart) and its sub-pages; on a sub-page without its
  own, its parent and siblings. Grandchildren are not shown; opening a sub-page that has its own moves the tabs one
  level down. The path breadcrumb stays above the tabs for going further up. A top-level page without sub-pages has
  no tab bar.
- Tabs are links (`notePath`): click opens, Ctrl/⌘+click opens a new browser tab. Radix Tabs (manual activation)
  gives the roles and arrow-key focus; the route is the selected value.
- Reorder: in Sort: Custom, sub-page tabs drag (dnd-kit, horizontal) with the same rule and write as the Notes
  column (`siblingDrop` + `placeNote` in `notes/reorder.ts`, shared with `LibraryDnd`): same parent, pinned stays
  with pinned, one `order` write with Undo. The parent tab does not move. Other sorts do not drag.
- `+` and the tab's right-click "Add sub-page" use `useAddSubPage` (`notes/sub-pages.ts`), the same code as the
  Notes column (page limit, Page line at the parent's end, D50). The tab menu is its own small set (new tab,
  Reference View, Add sub-page); the full row menu stays in the Notes column.
- Motion: the active line slides between tabs (`layoutId`, `SPRING_CALM`); neighbours make room while dragging
  (200 ms calm curve).

## D128 — Date chips and the Timeline view (2026-12-27)

- **Data:** a date is an inline atom `dateChip` in the content (D10), `start` and `end` as `YYYY-MM-DD` days with no
  time zone; `end` is null for one day and always after `start` (`toDateRange` cleans anything else). No stored
  field, rule or backup change. Search, plain text and copy read it as `2026-12-27 → 2027-01-05`; Markdown writes the
  same and import turns such days back into chips (not in code). Shared pages show the chip like any text.
- **Adding:** `/date` (today, then its editor), `@today` / `@tomorrow` + space, `2026-12-27` + space, or
  `2026-12-27..2027-01-05` + space; never in code. A click opens a small popover (start, add/remove end, remove);
  moving the start keeps the range's length. Native date inputs, no new dependency.
- **Colors** are drawn, not stored: today (range includes today) blue, past gray, past on an unchecked task red,
  checked task gray. They are worked out when the chip is drawn, so a page open over midnight updates on its next
  change.
- **Timeline** is a fourth view after Reading / Editor / Source (D116), per page on this device. It reads the open
  editor's document (`readTimeline` in `editor/timeline.ts`), so it is live and works offline; the editor stays
  mounted. Rows: each list or task line with a chip in its own line, its parents (a parent without its own chip
  shows the span of its dated lines, not draggable), and the top-level headings above them as groups; lists inside
  callouts, toggles and columns count. Lines with no date anywhere go to "Undated (N)". Scales: Week, Month,
  Quarter; today line, weekends shaded.
- **Editing in Timeline:** dragging a bar moves its chip's days, its ends change start or end (arrow keys and
  Shift+arrows do the same); one `setNodeMarkup` on the chip at drop, so Auto Save, Undo (in the Editor) and other
  devices work as for any edit. Only the date chip changes; Timeline edits nothing else. Lock (M5.6) makes the bars
  read only. Clicking a line opens it in the Editor view at that line.
- Not done: a timeline across pages (would need dates on pages and reading every page's content), times of day,
  reminders.

## D129 — Modern Personal Workspace look (2026-12-28)

- **Goal:** a calmer, softer workspace in the spirit of Craft, Notion and Obsidian, keeping the mascot, paper
  styles, backgrounds and the three columns. Presentation only: no stored field, rule, backup or editor behavior
  changes.
- **Tokens** (`src/index.css`): `--canvas` (behind the panels), `--surface` (panels), `--brand` / `--brand-soft`
  (a soft sage accent, the only accent; no user-picked accent), `--panel-shadow`, `--paper-shadow`,
  `--pop-shadow`, `--radius-panel` / `--radius-item`, and `text-2xs` / `text-3xs` / `text-4xs` in place of
  `text-[11px]` / `[10px]` / `[9px]`. Durations use the motion tokens (D84) instead of `duration-150`.
- **Soft modular shell:** from 768px the columns float as rounded surfaces on the canvas with 8px gaps instead of
  borders; resize handles sit in the gaps. Resize, rails, tablet auto-fold and phones are unchanged.
- **Library:** search bar (opens the same search as Mod+K), a Library section label, Recent and Trash as a
  Utilities group, active row in the accent, Google avatar in the footer; the theme button became a Theme and
  Density menu.
- **Notes:** a view switch (List / Gallery / Grid) under the header; cards are rounded with a soft shadow, an
  accent ring when open, a 2:1 cover, and a Star quick action (shown on hover or focus; always on touch screens).
- **Editor header:** page actions only: Save status, Star, Secret badge, Lock, History, Share, Appearance (T) and
  a ⋯ menu with Find, Pin, Hide preview, Reference View, Zoom and Focus mode (shortcuts unchanged). From 768px the
  formatting toolbar floats under the page, grouped Text / Style / Block / Insert; phones keep it in the header.
  `ZoomControl` was removed; zoom lives in the ⋯ menu.
- **Properties:** folded, set values show as chips under the title and empty ones stay behind "+ Properties".
  Lined paper (D40) keeps each chip line one row.
- **Floating paper:** from 768px the page is a rounded sheet with a soft shadow and room around it. Page padding
  comes from `--paper-px` / `--paper-pt` on `.page-paper`, which the cover and Lined paper also read, so rows stay
  on the lines. Body text is weight 400.
- **Device settings** (UI store, not synced): Density (Compact / Comfortable / Spacious, one `--density`
  multiplier on `<html>`, applied before first paint), Background blur (0–24px, Background dialog), view and sort
  per book (the last choice is also the default for books without their own; widths stay one per device so
  switching books never shifts the layout), and Focus mode (Mod+Shift+F or ⋯ menu; hides the side columns and
  page chrome from 768px; not persisted).

## D130 — Living Notebook animation system (2026-12-28)

Extends D84 (same tokens, curves and tools). Feel: soft, organic and a little playful, like a notebook that is
alive, while writing, Auto Save and navigation never wait for an animation.

- **Settings** (UI store, this device, applied before first paint by `index.html` as data attributes on `<html>`
  that `motion.css` and `src/lib/motion.ts` read): preset Disabled / Minimal / Balanced (default) / Expressive;
  Speed Slow ×1.25 / Normal / Fast ×0.75 (`--motion-speed` scales every `--motion-*` token, and `DURATION` reads
  the same factor); Page transition Auto / None / Fade / Paper slide / Page flip / Paper rise; Book transition
  Auto / None / Fade / Gallery cascade / Book morph. In the T menu and the Library footer menu (Motion ▸), and phone Settings.
- **Presets:** Disabled is the reduced-motion rule (CSS, `MotionConfig reducedMotion="always"`,
  `prefersReducedMotion()` true). Minimal keeps fades and menu pops; anything that slides, rises or unfolds fades
  instead, custom transitions read as Fade, and the mascot stays still. Balanced adds Paper Slide, Paper Rise,
  Gallery Cascade, Fluid Workspace, Paper Unfold and Secret Reveal. Expressive adds Page Flip for other notes,
  Ink Reveal, Book Morph, Paper Flutter and mascot reactions. Reduced motion in the system always wins.
- **Signatures:** Paper Slide (another note: the sheet slides 16px in from its side of the Notes list), Page Flip
  (another note in Expressive: a 10° turn on the spine edge; sub-page tabs never flip, they slide), Paper Rise (a page made in the last 5 s rises in once; new cards
  rise 8px), Ink Reveal (the title is written in from the start of the line, a clip-path, once), Paper Flutter
  (a deleted row or card tilts and drifts away), Gallery Cascade (after a book or filter change the first 8 cards
  rise one after another), Book Morph (the Notes header glyph grows in place with a small overshoot; a flight
  from the Library row read as the header jumping back first, measured, so it was dropped), Fluid Workspace (collapse, expand and Focus mode: the page column glides from its old place
  with `translate`; widths never animate), Paper Unfold (Properties: scale 0.96→1 from the top edge), Reference
  View and the docked Outline slide in from their side, the background eases opacity, color and dim, and Secret
  Reveal adds a cover that swings shut on a page locked again while open.
- **Rules:** enter only and never blocking: the new note, book or column is already there and takes clicks and
  keys while it plays; no View Transition for these (it would hold clicks). Page animations use the Web
  Animations API on `.page-paper` and the title row, outside ProseMirror, once per note mount (each note already
  mounts its own editor), so nothing remounts, the cursor and scroll stay, and no transform stays afterwards.
  Switching pages keeps the page shown before on screen until the next page's draft is read (after any save
  of that page still running, D12), then swaps both in one render, so the paper and tabs never blank; the
  editor root no longer fades in. A background or cover image already loaded in this tab shows at once when a
  page mounts (`useImageLoad` remembers loaded sources); only a new image fades in. A sub-page tab
  glides its content 12px in and never hides it (holding it hidden until the main thread settled showed a
  blank for 175 ms, measured). Spell checkers are built once per account per tab, and the first spelling pass
  waits 300 ms, so opening a page no longer spends about 80 ms on them while the page moves. Both start in a layout effect, before paint, so nothing shows in place and then jumps back. A sub-page
  tab moves only the content under the tabs and breadcrumb, which stay still. Cascade delays count only the
  new book's rows, not the old rows still leaving.
  The first page of a session and phones (whose screens already slide) skip the page and book enter. Secret text
  never fades out: it is removed at once; only the locked card animates. Motion for React keeps `transform`;
  our Web Animations use the separate `translate` / `scale` properties, so the two never fight.
  Audit (2026-12-30, `docs/ANIMATION_INVENTORY.md`): one reorder glide for Notes, Starred and the Library
  (`createFlip` in `src/lib/flip.ts`; Motion `layout` and the per-row book slide removed), one list wave for the
  View Wave and the Book Cascade (`waveRows`), one `<ActiveIndicator>` with `SPRING_CALM` for every selected-item
  highlight, and `EASE_CALM_CSS` / `EASE_SPRING_CSS` instead of hand-typed curves. Only the open page's editor
  (`.note-editor-text`) takes the paper View Transition name. Tree rows and the Images bar change at once under
  reduced motion. `tw-animate-css` removed (Tailwind has `animate-spin`).

## D131 — Image delivery, caching, and offline Service Worker (2026-12-30)

- **Shared Cloudinary width buckets (`src/lib/cloudinary.ts`)**: Delivery URLs use fixed responsive buckets (`320`, `640`, `1280`, `1920`) with `f_auto,q_auto,c_limit` so Browser HTTP Cache and Cloudinary CDN share cache keys across Editor, Gallery, Reference View, and Shared Page. Stored Firestore URLs remain the raw `secure_url`.
- **Native `<img>` over CSS `background-image`**: `FramedImage` (`src/features/editor/framed-image.tsx`) renders a native `<img>` (`object-cover`, `loading`, `decoding="async"`, `fetchPriority`, `referrerPolicy="no-referrer"`) so `CoverBanner` and `BackgroundLayer` receive `onLoad`/`onError` directly without redundant `new Image()` probes.
- **Single-layer offline image cache (`public/sw.js`, `src/lib/image-cache-sw.ts`)**: Rather than duplicating image blobs in Dexie, a lightweight production-only Service Worker intercepts only `GET https://res.cloudinary.com/.../image/upload/...` (never HTML, app bundles, Auth, or Firestore) with Cache-First and 150-entry LRU eviction. It bypasses `?reload=`, pauses caching while an unlocked Secret Page is open, evicts by `publicId` when images are deleted, and clears on vault lock or sign-out.
- **Secret Page image privacy**: Locked Secret Pages hide covers/backgrounds in Gallery cards (`NoteCover`) and omit images tied to locked Secret Pages in `ImagesDialog`.

## D132 — Balanced Shortest-Column Masonry and WAAPI Position-Only FLIP (2026-12-30)

- **Shortest-Column Placement (`src/features/notes/gallery-layout.ts`, `MasonryGallery`)**: Row-based CSS Grid leaves vertical voids under shorter cards when card heights vary. `MasonryGallery` measures the persistent scroll container width in `NotesPanel` (avoiding a 1-column flash on mount) and distributes cards into equal-width vertical columns using deterministic height estimates from 3 constrained card tiers (`compact`, `standard`, `featured`).
- **Normalized usage-based sizing**: Smart Masonry scores notes per book from local access frequency (`src/features/notes/note-activity.ts`), recency, recent edits, and starred/pinned state—normalized within each book and snapshotted once per book session so card positions remain stable while browsing. Locked Secret Pages never expose content-derived heights.
- **WAAPI Position-Only FLIP + Soft View Wave (`src/features/notes/layout-motion.ts`)**: Using Framer Motion `layoutId` across List / Grid / Gallery views stretched cards and cover images. In-place moves (sort, pin, reorder, card size) now use WAAPI `translate(dx, dy) -> 0` (which glides cards cleanly across Masonry columns without scaling), while view and Gallery mode switches play a soft visual-order wave respecting `motionPreset()`, `speedFactor()`, and `prefers-reduced-motion`.

## D133 — Adaptive theme color (2026-12-30)

- **A theme is a seed, not a palette.** A seed is an OKLCH hue and a chroma scale (1 = the Sage default, `oklch(0.55 0.07 152)`). `src/index.css` derives `--brand`, `--brand-soft`, the dark `--sidebar-primary`, `--canvas`, `--surface` and the shadow tint from `--theme-h`, `--theme-c` and `--surface-tint` with fixed tones (L) per Light and Dark mode. JS (`applyThemeSeed` in `src/lib/theme-color.ts`) only sets those three variables on `<html>`, so nothing re-renders and the editor never remounts. The default seed gives the same colors as D129.
- **Modes (this device, UI store):** Default (Sage), Adaptive Cover, Adaptive Background, Custom color (a preset or a picked hex). Color intensity (Subtle 0.6 / Balanced 1 / Vivid 1.4) scales the chroma; Surface tint (None / Soft / Rich) scales the canvas, surface and shadow tint.
- **Scopes without new stored fields.** Per note: the adaptive modes read the open note's cover, or its background (the note's own or this device's default). Per book: when the note has none, or no note is open, the book's color is the seed. Global: Default and Custom color. No Firestore field, rule or backup change.
- **Extraction (`src/lib/palette.ts`):** a 64px Cloudinary copy (`c_limit,w_64,h_64`; other hosts load the original), read on a canvas with `crossOrigin="anonymous"`; pixels binned by OKLCH hue and weighted by chroma, ignoring near-white, near-black and gray. The result is folded into a muted chroma range (`seedFromChroma`), never applied as is. Cached by URL (a Cloudinary URL carries the upload version) in memory and in localStorage (`minotely-palettes`, 200 entries, LRU); one read per URL at a time; a read that finishes after another note opened is dropped. A gray image is cached as "no color"; a failed load (no CORS, missing, offline) is remembered for the session only and retried when back online. Every miss falls back to book color, then Sage.
- **No color library.** Color Thief only extracts and meets the same CORS limit; Material Color Utilities' HCT scoring favors vivid colors that are then muted anyway. The conversion and binning are about 80 lines.
- **Motion and first paint:** the three variables are registered with `@property` and glide for 300 ms × speed (`motion.css`), not under reduced motion or Disabled; the hue takes the short way round. The last applied values are saved (`minotely-theme-vars`) and set by the inline script in `index.html` before first paint.
- **Contrast:** tones were checked over every hue and the full chroma range: `text-brand` on the page background stays ≥ 4.5:1 (lowest 4.58), dark-mode `text-brand` ≥ 5.3:1, foreground on `brand-soft` ≥ 12:1. `text-brand` must not sit on `canvas` or `brand-soft` (below 4.5:1 at some hues). Status colors, callouts, code themes, book and property colors, link color and `--primary` do not follow the theme.
