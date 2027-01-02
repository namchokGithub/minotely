<div align="center">

<img src="public/Kawaii%20Gold%20Slime%20with%20Embossed%20N-128x128.png" alt="Minotely logo" width="96" height="96" />

# Minotely

**Your private notebook.**

A calm notebook web app for books and notes, with a rich-text editor that understands Markdown,
paper-style pages and reliable sync across devices.

[![Deploy production](https://github.com/namchokGithub/minotely/actions/workflows/deploy-production.yml/badge.svg?branch=production)](https://github.com/namchokGithub/minotely/actions/workflows/deploy-production.yml)
[![Version](https://img.shields.io/github/package-json/v/namchokGithub/minotely/production?label=version)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[**Open the app**](https://minotely.web.app) · [Features](docs/FEATURES.md) · [Documentation](#documentation) ·
[Report an issue](https://github.com/namchokGithub/minotely/issues)

</div>

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/desktop-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/images/readme/desktop-light.png" />
  <img src="docs/images/readme/desktop-light.png" alt="Minotely with the Library, a Smart Masonry gallery of notes and an open page in the editor" />
</picture>

<p align="center"><sub>Library, Smart Masonry gallery and the editor. The screenshot follows your GitHub light or dark theme.</sub></p>

## Overview

Minotely keeps notes the way a notebook does: **Library → Books → Notes**, with sub-pages inside each note. You
write in an inline WYSIWYG editor where Markdown shortcuts turn into formatting as you type, on plain, lined,
grid or dotted paper.

Sign in with any Google account. Each account sees only its own books and notes, guarded by Firestore Security
Rules. Every edit is saved on the device first, so writing keeps working offline and syncs when the connection
returns.

## Key features

|                                                                                                                                                                 |                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **✍️ Rich-text editor**<br />Live Markdown shortcuts, `/` block menu, tables, callouts, toggles, code with syntax highlighting, Mermaid, KaTeX and 2–4 columns. | **📚 Books, pages and views**<br />Sub-pages up to 3 levels, page tabs, tags, statuses and stars; List, Gallery (Smart Masonry) and Grid views.                                |
| **💾 Reliable Auto Save**<br />Saved on the device at once (IndexedDB), synced to Firestore, works offline, with a side-by-side compare when devices disagree.  | **🔒 Secret pages and sharing**<br />Pages encrypted in the browser (AES-256-GCM), plus temporary read-only public links that expire.                                          |
| **🎨 Appearance Studio**<br />Paper styles, page width, fonts (Thai, English, CJK), theme color, light and dark, backgrounds and motion presets.                | **🔎 Find and focus**<br />Search across books (⌘K), find and replace, Document Outline, Reading / Source / Timeline views and a Quick Reference panel for side-by-side notes. |

<details>
<summary><b>Full feature list</b></summary>

<br />

- **Library → Books → Notes** — books with color (preset or custom) and icon, drag to reorder, live note count.
- **Pages** — sub-pages up to 3 levels (tree in the Notes column, editable Page lines in the content), note icon
  (emoji or icon, also shown as the browser tab icon), page properties (built-in and synced custom statuses,
  priority), starred notes, tags with filter, pin, lock (read-only), sort (updated, created, A–Z, custom drag in
  every view), recent pages, readable links (title + short id; Secret pages hidden), up to 300 pages per book, move
  notes by drag and drop, page tabs for sub-pages (same order as the tree, drag to reorder), Trash with restore and
  delete protection (Undo, a 30-day copy on this device, server deletes only Trash notes).
- **Notes column views** — **List** (Soft Editorial cards with nested tree guides, tag chips, status badges, and relative timestamps), **Gallery** (per-book Uniform, Masonry, Smart Masonry, and Manual modes with Shortest-Column Placement, usage-based Compact/Standard/Featured sizing, and manual Card size overrides), and **Grid** (Soft Tile Grid with adaptive columns and equal row heights); large books (40+ notes) virtualize with `@tanstack/react-virtual`; Page details (created, last updated, size, character count); Hide preview per note or for all.
- **Editor** — inline WYSIWYG (Tiptap) with live Markdown shortcuts, start-of-line formatting suggestions (`#`, `>`,
  `!>`, `[!`, `<!--`, ` ``` `); rich text only, Markdown is for paste, import, export and copy; headings, lists, checklists, quotes, callouts, GitHub
  alerts, hidden comments, contextual tables (row/column drag-and-drop, duplicate, column alignment, multi-cell
  selection, cell colors, header row/column, sort by column, column resize, Fit to page width, merge and split
  cells), styled dividers (nine styles including Decorative and Labeled, color, size, alignment, spacing; synced
  presets and a default style), strikethrough, inline code, keyboard keys, sub/superscript, text color, highlight, text
  font and alignment, links with site favicons and an edit bar (alias, URL, color, copy, open), hover tooltips; pasted
  Markdown becomes rich text; local **Page Statistics** status bar and detailed popover (multilingual word/character
  count, reading time, structure counts, task progress, document and image sizes, selection stats, sub-page totals,
  Link and Image inspectors).
- **Blocks** — `/` block menu, `+` and `⠿` block controls (drag, duplicate, turn into, move to another note, copy
  link to block), multi-block selection (marquee, Shift/⌘+click, Esc) for group drag and group formatting, 2–4
  columns side by side, floating toolbar on selections, `Format`, `Turn into` and `Columns` right-click submenus,
  copy and cut of selected blocks.
- **Code blocks** — syntax highlighting, language menu, Highlight.js themes per block or device, fold long blocks
  (> 3 lines) to a 3-line preview (this device only); Mermaid code draws its diagram below.
- **Equations, toggles and page links** — KaTeX equations (inline and block, edit dialog with preview), toggle
  blocks and foldable headings (open state on this device), `@` / `[[ ]]` links to other pages with live titles and
  backlinks, footnotes, `#tags` in the text, and embedded pages or blocks (read only, live).
- **Links and media** — pasted links as a plain link, a banner card (page details from Microlink) or an embed
  (YouTube, X, Vimeo, Loom, Spotify, SoundCloud, Google Maps, Figma, CodePen), resizable and aligned.
- **Reading** — Reading, Editor, Source and Timeline views, Focus and Zoom in on a block, app-wide Focus mode,
  reading place kept per note on this device.
- **Workspace look** — floating panels and paper, Library search bar, editorial note cards, a floating formatting
  bar, property chips, Density and background blur.
- **Living Notebook motion** — animation presets (Disabled, Minimal, Balanced, Expressive), speed, and page and
  book transitions such as Paper Slide, Page Flip and Gallery Cascade.
- **Theme color** — Sage by default or a chosen accent (presets or any color, muted and checked for contrast), with
  intensity and surface tint.
- **Dates and Timeline** — date chips (a day or a range) on any line, and a Timeline view of the page's dated bullets
  and tasks (Week, Month, Quarter) where bars drag to change the dates.
- **Images** — block images and flowing inline images (`/ Inline image`, Block ↔ Inline toggle) by https link or
  upload (compressed to WebP, uploaded to Cloudinary, retry on failure, finishes after the note is closed);
  responsive Cloudinary delivery buckets (`f_auto,q_auto`, `w_320/640/1280/1920`), native lazy `<img>` with aspect-ratio
  CLS reservation, and a production-only offline Cloudinary image Service Worker (150-entry LRU, paused on Secret pages,
  cleared on vault lock/sign-out); independent aspect-ratio-locked resize, drag-and-drop reorder, align, side by side,
  edit URL, replace a file (also when its link no longer loads). Images view: storage use, where each image is used,
  delete unused (locked Secret page images hidden); a daily GitHub Actions cleanup removes images no note uses.
- **Writing help** — inline suggestions from your own notes and common Thai words (Tab to accept, choose from
  three); Suggestion data view to browse and delete kept words; English and Thai spell check in the right-click
  menu with personal words.
- **Find & Document Outline** — search titles, content and `#tags` across all books (Ctrl/⌘+K); find and replace
  in the note (Ctrl/⌘+F); **Document Outline** for H1–H6 headings in Compact (centered minimap), Floating
  (pinnable, resizable), or Docked Sidebar mode with multi-line titles, expand/collapse groups, heading search,
  active scroll spy, reading progress, and independent scrolling.
- **Reliable Auto Save** — every edit saved on the device at once (IndexedDB), synced 30 s after typing stops
  (at least every 5 min), keeps working offline; a version changed on another device opens a git-like
  comparison to keep either or both; Ctrl/⌘+S syncs now.
- **Version history** — Auto and Manual versions of each note, kept on this device, with a read-only preview.
- **Secret pages** — title and text encrypted in the browser (AES-256-GCM) with a master password and recovery
  key; lock on reload and after 15 minutes idle.
- **Public link sharing** — temporary read-only `/share/:token` links (1 hour to 30 days, default 1 day; never
  permanent) in Live or Snapshot mode, with Visitor preview, Regenerate, Stop sharing, and a Shared notes manager;
  visitors get Find, zoom, text size and page width;
  sanitized in a separate collection with hidden comments, sub-pages, and private metadata stripped (Secret pages
  cannot be shared).
- **Appearance** — paper styles (plain, margin, lined, grid, dotted) per note, page width (Default, A5, A4,
  Letter, A3, Full), fonts per note or all notes (system and Google Fonts: Thai, English, CJK) and size,
  background around the page (color or image, per note or device, page opacity), page zoom 50–200%,
  light/dark theme, theme color, motion presets; all in the four-tab **Appearance Studio**.
- **Copy, export & manual backup** — copy as Markdown (Ctrl/⌘+Alt+Shift+C), paste as text or Markdown; export a
  note as Markdown, a self-contained HTML file (images embedded) or plain text; read-only View Markdown source; Markdown import; **Manual Backup (JSON Schema v2) & Selective Restore** with
  optional Trash, local Version History, encrypted Secret pages (never decrypted), Custom Statuses, offline
  export/restore, Tree View preview, Destination Book selection, and Copy/Skip/Overwrite conflict resolution.
- **Responsive** — 3 resizable columns on desktop and tablet (Library folds to an icon rail; Notes hides completely
  with Book Fold + Magnetic Snap and reopens when selecting a book or clicking the active book row), one
  screen at a time with a bottom menu on mobile; **Quick Reference View** (Floating, Split Right, or Split Bottom)
  to read or compare any note live side by side with drag/resize, Pin, Minimize, Maximize, independent scrolling,
  and instant close when a Secret note locks.
- **Keyboard and accessibility** — shortcuts with hints, app right-click menus (a second right-click opens the
  browser menu), in-app **Help Center** of every tool (Floating, Docked or Full, with search and live demos),
  reduced-motion support.

</details>

Every setting and tool is described in [`docs/FEATURES.md`](docs/FEATURES.md). Inside the app, the **Help Center**
(mascot button at the bottom right) explains each tool with live demos.

## Tech stack

| Area          | Technology                                                                       |
| ------------- | -------------------------------------------------------------------------------- |
| App           | React 19, Vite 8, TypeScript 6, React Router                                     |
| UI            | Tailwind CSS v4, shadcn/ui + Radix UI, Lucide React, Motion, sonner              |
| Editor        | Tiptap 3 (+ `@tiptap/markdown`), lowlight, KaTeX, Mermaid, nspell                |
| Drag and drop | `@dnd-kit`                                                                       |
| State         | TanStack Query (server data), TanStack Virtual (large lists), Zustand (UI state) |
| Backend       | Firebase Authentication (Google), Cloud Firestore                                |
| Local storage | Dexie (IndexedDB drafts and versions), Zod (backup validation)                   |
| Images        | Cloudinary (optional upload and delivery)                                        |
| Hosting       | Firebase Hosting, deployed by GitHub Actions                                     |
| Tooling       | pnpm, ESLint, Prettier, Vitest                                                   |

## Getting started

### Prerequisites

- Node.js 24 (the version CI uses) and pnpm 11 (`packageManager` in `package.json`; `corepack enable` picks it up)
- A Firebase project with a Web app, Cloud Firestore and Google sign-in enabled
- Optional: a Cloudinary account with an unsigned upload preset, for image uploads

### Install and run

```bash
pnpm install
cp .env.example .env.local   # fill in the Firebase web app config (and Cloudinary, optional)
pnpm dev                     # opens http://localhost:5173
```

In Firebase Console → Authentication → Sign-in method, enable **Google**. Publish the Security Rules in
[`firestore.rules`](firestore.rules) before first use (see [Deploy](#deploy-firebase-hosting)).

| Command      | What it does                    |
| ------------ | ------------------------------- |
| `pnpm dev`   | run the app locally             |
| `pnpm build` | type-check and production build |
| `pnpm lint`  | run ESLint                      |
| `pnpm test`  | run Vitest                      |

## Project structure

```
src/
  app/            app root, router, layout (columns, bottom menu, resize, drag and drop), motion
  components/     shared components; ui/ holds shadcn/ui
  features/
    auth/         Google sign-in, route guard
    books/        Library, book dialog, colors and icons
    notes/        note list and gallery, sort, tags
    editor/       Tiptap editor, toolbar, Appearance Studio, Auto Save
    search/       search dialog
    share/        public read-only links
    vault/        Secret pages (encryption, lock)
    reference/    Quick Reference View
    images/       image upload and Images view
    guide/        in-app Help Center
    versions/     local version history
    data/         JSON backup, Markdown import and export
    settings/     synced editor settings
    trash/        Trash
  lib/            Firebase, Firestore, Dexie, Cloudinary, motion, shared hooks
  stores/         Zustand UI store
docs/             requirements, plan, progress, decisions, security
firestore.rules   per-user access and field validation
firebase.json     Hosting and rules config
```

## Documentation

| Document                                           | What it covers                                |
| -------------------------------------------------- | --------------------------------------------- |
| [`docs/FEATURES.md`](docs/FEATURES.md)             | every feature, setting and where it is stored |
| [`docs/REQUIREMENT-V1.md`](docs/REQUIREMENT-V1.md) | requirements and the Firestore schema         |
| [`docs/DECISIONS.md`](docs/DECISIONS.md)           | design decisions (D-numbers)                  |
| [`docs/PROGRESS.md`](docs/PROGRESS.md)             | status per milestone                          |
| [`docs/SECURITY.md`](docs/SECURITY.md)             | security model and notes                      |
| [`docs/PLAN.md`](docs/PLAN.md)                     | implementation plan                           |
| [`AGENTS.md`](AGENTS.md)                           | architecture rules and working conventions    |

## Deploy (Firebase Hosting)

Pushing to the `production` branch deploys the site (`.github/workflows/deploy-production.yml`): install, lint,
build, deploy to the live channel.

<details>
<summary><b>One-time setup</b></summary>

1. `npm install -g firebase-tools`, `firebase login`, then `firebase use --add` (pick `minotely`).
2. Firebase Console → Hosting → Get started (once per project).
3. Deploy service account, in Google Cloud Console with **Project ID `minotely`** selected (another project may
   share the display name "minotely" — check the ID):
   - IAM & Admin → Service Accounts → use or create the deploy account; its email must end in
     `@minotely.iam.gserviceaccount.com`.
   - IAM & Admin → **IAM** (project level, not the service account's Permissions tab) → grant it Firebase Hosting
     Admin, Firebase Authentication Admin, API Keys Viewer, Cloud Run Viewer and Service Usage Consumer.
   - Service account → Keys → Add key → JSON. Paste the whole file into the GitHub secret
     `FIREBASE_SERVICE_ACCOUNT_MINOTELY`, then delete the file. Never commit it.
4. GitHub → Settings → Secrets and variables → Actions → **Variables**: add the six `VITE_FIREBASE_*` keys from
   `.env.example` with your values.

</details>

Release (bump `version` in `package.json` first; the app shows it with the commit, D54):

```bash
git switch production
git merge develop
git push origin production              # starts the deploy
```

Security Rules are not deployed by the workflow; publish them by hand when `firestore.rules` changes:

```bash
firebase deploy --only firestore:rules
```

The site is served at `https://minotely.web.app` and `https://minotely.firebaseapp.com`; both are already authorized
domains for Firebase Auth. Security notes: [`docs/SECURITY.md`](docs/SECURITY.md).

## Roadmap

- **Post-MVP:** version history synced across devices (today it is kept on each device only).

Status details: [`docs/PROGRESS.md`](docs/PROGRESS.md).

## Credits

Built by Namchok Singhachai.

**Dictionaries**

- English: [`dictionary-en`](https://github.com/wooorm/dictionaries/tree/main/dictionaries/en) from
  wooorm/dictionaries. The bundled dictionary and affix files are MIT AND BSD licensed; their license text is
  in [`public/dictionaries/LICENSE`](public/dictionaries/LICENSE).
- Thai: [`hunspell-th`](https://github.com/syafiqhadzir/hunspell-th/tree/a23b0521438f2735dc73efaee61391c6106ae196)
  by Syafiq Hadzir, using sources credited in its README. The bundled `th.aff` and `th.dic` come from that
  pinned revision and are GPLv3 licensed; the license text is in
  [`public/dictionaries/TH-LICENSE`](public/dictionaries/TH-LICENSE).

Thai word boundaries come from `Intl.Segmenter`. Some misspellings split into valid smaller words and may not
be underlined; the dictionary alone cannot resolve every such case.

## License

© 2026-2027 _Namchok Singhachai_. **Minotely** is released under the [MIT License](LICENSE).
