# Animation Inventory

An audit of every animation and transition that exists in the Minotely code on 2026-12-30 (branch `feature/enhance`), against the motion system (D84) and the Living Notebook settings (D130).

The document has three parts. Parts 1 and 2 describe what the code does now. Part 3, from "Recommendations" onwards, is proposed work only; none of it is implemented. No code was changed for this audit.

Labels used in this document:

- **Measured**: checked in a browser on the dev server earlier in this project.
- **Inferred**: read from the code but not run in a browser.

Line numbers are those at the time of the audit and will drift.

---

## 1. Motion system at a glance

### Tokens

| Token       | CSS (`src/app/motion.css`)                      | JS (`src/lib/motion.ts`)                                        |
| ----------- | ----------------------------------------------- | --------------------------------------------------------------- |
| Fast        | `--motion-fast` 120 ms × `--motion-speed`       | `DURATION.fast` (`BASE_DURATION.fast` 0.12 s × `speedFactor()`) |
| Base        | `--motion-base` 180 ms                          | `DURATION.base`                                                 |
| Slow        | `--motion-slow` 240 ms                          | `DURATION.slow`                                                 |
| Signature   | `--motion-signature` 400 ms                     | `DURATION.signature`                                            |
| Calm ease   | `--ease-calm` `cubic-bezier(0.22, 1, 0.36, 1)`  | `EASE_CALM`                                                     |
| Exit ease   | `--ease-exit` `cubic-bezier(0.4, 0, 1, 1)`      | `EASE_EXIT`                                                     |
| Spring ease | `--ease-spring` `linear(…)`, about 4% overshoot | none (a copy lives in `book-motion.ts:13`)                      |
| Springs     | none                                            | `SPRING_CALM` 520/42/0.9, `SPRING_PLAYFUL` 560/30/0.8           |
| Stagger     | none                                            | `STAGGER` 0.02 s, `STAGGER_MAX` 5                               |
| Speed       | `:root[data-motion-speed]` 1.25 / 1 / 0.75      | `SPEED_FACTOR`, `speedFactor()`                                 |

### Settings (D130)

The settings are stored in the UI store and applied as attributes on `<html>`:

- `data-motion`: `disabled`, `minimal`, `balanced` or `expressive`
- `data-motion-speed`
- `data-page-transition`
- `data-book-transition`

`index.html` sets these attributes before the first paint, and an effect in `app-layout.tsx` keeps them in step afterwards.

The JS code reads the preset through four functions:

- `motionPreset()`: returns `disabled` when the system asks for reduced motion
- `prefersReducedMotion()`
- `pageTransition()`
- `bookTransition()`

`isExpressive()` reports whether the Expressive preset is active.

### Implementation methods in use

| Method                                                                                                                     | Where it is used                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| CSS classes (`motion-pop`, `motion-fade`, `motion-rise`, `motion-slide-*`, `motion-unfold`, `motion-icon-pop`, `secret-*`) | Menus, dialogs, overlays, panes, small state changes                                                                      |
| CSS transitions (Tailwind `transition-*` with token durations)                                                             | Hover, colors, chevrons, progress bars                                                                                    |
| Motion for React (`motion/react`)                                                                                          | Tree rows (height and opacity), four `layoutId` active indicators, Starred reorder, Images usage bar                      |
| WAAPI (`element.animate`)                                                                                                  | Page enter, book enter, list waves, FLIP reorder, panel fold, fluid workspace, mascot hop, image fade, list unfold, shake |
| View Transitions (`withViewTransition`)                                                                                    | Theme switch, paper style, cover, shared reader theme                                                                     |
| dnd-kit sortable `transition`                                                                                              | Book rows, sub-page tabs                                                                                                  |
| Lottie (`lottie-web` light)                                                                                                | Guide mascot loop                                                                                                         |

### Global reduced-motion rules

- **CSS:** `index.css:1782` (`prefers-reduced-motion`) and the `:root[data-motion="disabled"]` rule in `motion.css` both set every `animation-duration` and `transition-duration` to 0.01 ms.
- **CSS, Minimal preset:** a separate rule maps `rise`, `slide`, `unfold` and `secret-closing` to `motion-fade-in`.
- **Motion for React:** `MotionConfig reducedMotion` is `"always"` when Disabled and `"user"` otherwise. This removes transform and layout animation only; opacity, height and width still animate.
- **WAAPI:** not covered by the CSS rules, so each call site must check `prefersReducedMotion()` itself (see §4.4).

---

## 2. Summary table

| #   | Feature                       | Animation                                                     | Method                                               | Properties                                                     | Timing                                                                                | Reduced motion                                    | Source                                                                         |
| --- | ----------------------------- | ------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------ |
| 1   | Library sidebar               | Active book pill (full list and rail)                         | Motion `layoutId`                                    | layout                                                         | `INDICATOR_SPRING` 400/32/0.85; Minimal: `DURATION.fast` tween                        | MotionConfig                                      | `books/books-panel.tsx:304–324`                                                |
| 2   | Library sidebar               | Book row slide after Move up / down                           | WAAPI                                                | `translate` Y                                                  | `DURATION.slow`, `EASE_CALM`                                                          | ✓                                                 | `books/book-layout.ts:63`                                                      |
| 3   | Library sidebar               | Book row reorder while dragging                               | dnd-kit sortable                                     | `transform`                                                    | 240 ms literal calm curve, not speed-scaled                                           | CSS rule only                                     | `books/books-panel.tsx:504`                                                    |
| 4   | Library sidebar               | Panel fade on mount                                           | CSS `motion-fade`                                    | opacity                                                        | base / calm                                                                           | ✓ CSS                                             | `books/books-panel.tsx:173`, `components/panel-rail.tsx:37`                    |
| 5   | Book navigation               | Book Morph (header glyph grows in place)                      | WAAPI                                                | `scale`, `rotate`, opacity                                     | 340 ms × speed, copied spring curve                                                   | ✓ (Expressive only)                               | `notes/book-motion.ts:228`                                                     |
| 6   | Book navigation               | Cascade (new book's rows rise)                                | WAAPI                                                | opacity, `translate` Y, `scale`                                | 280 ms × speed, stagger `min(i,8)×18 ms`, `fill: backwards`                           | ✓                                                 | `notes/book-motion.ts:187`                                                     |
| 7   | Book navigation               | Book fade (list)                                              | WAAPI                                                | opacity                                                        | 180 ms × speed, `EASE_FLUID` literal                                                  | ✓                                                 | `notes/book-motion.ts:141`                                                     |
| 8   | Book navigation               | Header crossfade                                              | WAAPI                                                | opacity, `translate` X                                         | 220 ms × speed                                                                        | ✓                                                 | `notes/book-motion.ts:215`                                                     |
| 9   | Book navigation               | Active glyph snap                                             | WAAPI                                                | `scale`, `translate`                                           | 220 / 260 ms × speed, delay 90 ms × speed                                             | ✓ (skipped in Minimal)                            | `app/book-panel-fold.ts:67`                                                    |
| 10  | Panel collapse / expand       | Notes panel unfold / fold                                     | WAAPI                                                | `transform` (perspective, rotateY, translateX, scale), opacity | Unfold 220 ms (Minimal 160), fold 180 ms (140); fold uses `cubic-bezier(0.4,0,0.2,1)` | ✓                                                 | `app/book-panel-fold.ts:190, 227`                                              |
| 11  | Panel collapse / expand       | Fluid Workspace (main area glides to its new place)           | WAAPI                                                | `translate` X                                                  | 240 ms × speed, literal calm curve                                                    | ✓ (Balanced and Expressive only)                  | `app/fluid-workspace.ts:62`                                                    |
| 12  | Panel collapse / expand       | Phone screen forward / back                                   | CSS                                                  | opacity, `translate` X 24 px                                   | slow / calm                                                                           | ✓ CSS + Minimal fade                              | `app/app-layout.tsx:151–157`                                                   |
| 13  | Panel collapse / expand       | Outline docked pane, Reference View panes                     | CSS `motion-slide-in-end` / `-bottom` / `motion-pop` | opacity, `translate`                                           | slow / calm                                                                           | ✓ CSS + Minimal fade                              | `editor/document-outline.tsx`, `reference/reference-view.tsx`                  |
| 14  | Panel collapse / expand       | Properties panel unfold                                       | CSS `motion-unfold`                                  | opacity, `scale` Y, `translate` Y                              | base / calm                                                                           | ✓ CSS + Minimal fade                              | `editor/note-properties.tsx`                                                   |
| 15  | Lists, grid, gallery          | Tree row enter / exit (Paper Fold, Paper Flutter)             | Motion variants + `AnimatePresence`                  | **height**, opacity, x, y, scale, rotate                       | `DURATION.base` enter with `STAGGER`; `DURATION.fast` exit; flutter `DURATION.slow`   | Partial: height and opacity still animate         | `notes/tree-motion.ts`, `notes/note-item.tsx:610`, `notes/notes-panel.tsx:724` |
| 16  | Lists, grid, gallery          | Notes reorder FLIP (pin, star, sort, reorder, card size)      | WAAPI                                                | `translate`                                                    | 240 ms × speed, `FLIP_EASE` literal                                                   | ✓ (skipped in Minimal)                            | `notes/layout-motion.ts:209`                                                   |
| 17  | Lists, grid, gallery          | View Wave (List / Grid / Gallery switch)                      | WAAPI                                                | opacity, `translate` Y 8 px, `scale` 0.99                      | 220 ms × speed, stagger `min(i,8)×16 ms`, `WAVE_EASE` literal                         | ✓                                                 | `notes/layout-motion.ts:158, 167`                                              |
| 18  | Lists, grid, gallery          | Starred reorder                                               | Motion `layout="position"`                           | layout                                                         | `SPRING_CALM`                                                                         | MotionConfig                                      | `notes/starred-panel.tsx:102`, `note-item.tsx:617`                             |
| 19  | Lists, grid, gallery          | Trash row enter / exit                                        | Motion variants                                      | **height**, opacity                                            | as row 15, always on                                                                  | Partial                                           | `trash/trash-panel.tsx:136, 246`                                               |
| 20  | Lists, grid, gallery          | Card hover lift, pin chevron                                  | CSS                                                  | `translate`, `rotate`                                          | fast / base                                                                           | `motion-reduce:` variants                         | `notes/note-item.tsx:665, 680`                                                 |
| 21  | Note and sub-page navigation  | Page enter: fade / Paper Slide / Page Flip / Paper Rise       | WAAPI `playPage`                                     | opacity, `translate`, `transform` rotateY, `scale`             | 240 ms (flip 320) × speed, literal calm curve                                         | ✓                                                 | `lib/motion.ts:219`, `editor/page-motion.ts`                                   |
| 22  | Note and sub-page navigation  | Sub-page tab glide (content only)                             | WAAPI `playPage("glide")`                            | `translate` X 12 px, opacity held at 1                         | 240 ms × speed                                                                        | ✓                                                 | `editor/page-motion.ts`                                                        |
| 23  | Note and sub-page navigation  | Ink Reveal (title)                                            | WAAPI                                                | **clip-path**, opacity                                         | 420 ms × speed, delay 60 ms (not scaled)                                              | ✓ (Expressive only)                               | `editor/page-motion.ts:107`                                                    |
| 24  | Note and sub-page navigation  | Active tab underline                                          | Motion `layoutId`                                    | layout                                                         | `SPRING_CALM`                                                                         | MotionConfig                                      | `editor/page-tabs.tsx:229`                                                     |
| 25  | Note and sub-page navigation  | Tab reorder while dragging                                    | dnd-kit sortable                                     | `transform`                                                    | 200 ms literal, not speed-scaled                                                      | CSS rule only                                     | `editor/page-tabs.tsx:159`                                                     |
| 26  | Note and sub-page navigation  | Note body fade on mount                                       | CSS `motion-fade`                                    | opacity                                                        | base / calm                                                                           | ✓ CSS                                             | `editor/editor-panel.tsx:1639`                                                 |
| 27  | Editor and content blocks     | Checklist tick (draw + pop)                                   | CSS                                                  | `background-size`, `scale`, `rotate`                           | slow + signature, spring                                                              | ✓ CSS                                             | `index.css:537`, `editor/checklist-motion.ts`                                  |
| 28  | Editor and content blocks     | List / heading fold chevron                                   | CSS transition                                       | `rotate`, opacity (150 ms delay)                               | base / spring                                                                         | ✓ CSS                                             | `index.css:568–620`                                                            |
| 29  | Editor and content blocks     | List unfold reveal                                            | WAAPI                                                | opacity, `translate` Y                                         | `DURATION.base`, `EASE_CALM`                                                          | ✓                                                 | `editor/list-fold.ts:598`                                                      |
| 30  | Editor and content blocks     | Toggle (details) content fade                                 | CSS                                                  | opacity                                                        | base / calm                                                                           | ✓ own media query                                 | `index.css:1360`                                                               |
| 31  | Editor and content blocks     | Block drag source dim                                         | CSS transition                                       | opacity                                                        | **150 ms ease-out literal**                                                           | ✓ CSS                                             | `index.css:920`                                                                |
| 32  | Editor and content blocks     | Image resize handles                                          | CSS transition                                       | opacity                                                        | **`duration-150` literal**                                                            | ✓ CSS                                             | `index.css:1111`                                                               |
| 33  | Editor and content blocks     | Image load fade                                               | WAAPI                                                | opacity                                                        | **240 ms literal, not speed-scaled**                                                  | ✓                                                 | `editor/image.ts:274`                                                          |
| 34  | Editor and content blocks     | Image upload brighten / loading pulse / spinner               | CSS                                                  | opacity, background-color, rotate                              | slow; pulse 1.4 s infinite; `--animate-spin`                                          | ✓ own media query                                 | `index.css:1154, 1168, 1206`                                                   |
| 35  | Editor and content blocks     | Focus-mode dimming                                            | CSS transition                                       | opacity                                                        | base / calm                                                                           | ✓ own media query                                 | `index.css:1456, 1473`                                                         |
| 36  | Editor and content blocks     | Star / sync icon pop                                          | CSS `motion-icon-pop`                                | `scale`, `rotate`                                              | signature / spring                                                                    | ✓ CSS                                             | `editor/editor-panel.tsx:1301, 1895`                                           |
| 37  | Editor and content blocks     | Progress bars (reading, tasks)                                | CSS transition                                       | **width**                                                      | fast / base                                                                           | ✓ CSS                                             | `editor/document-outline.tsx:476`, `editor/page-stats-bar.tsx:626`             |
| 38  | Dialogs, popovers, tooltips   | Menus, popovers, bubble menus, `/` menu, suggestion bar       | CSS `motion-pop`                                     | opacity, `scale`                                               | in: base / spring; out: fast / exit                                                   | ✓ CSS                                             | `components/ui/*`, 10 editor menus                                             |
| 39  | Dialogs, popovers, tooltips   | Dialog and alert overlays and content                         | CSS `motion-fade` / `motion-pop`                     | opacity, `scale`                                               | base / fast                                                                           | ✓ CSS                                             | `components/ui/dialog.tsx`, `alert-dialog.tsx`                                 |
| 40  | Dialogs, popovers, tooltips   | Tooltip                                                       | CSS transition                                       | opacity                                                        | fast / calm                                                                           | ✓ CSS                                             | `components/ui/tooltip.tsx:45`                                                 |
| 41  | Dialogs, popovers, tooltips   | Version list rise + active highlight                          | CSS `motion-rise` (stagger) + Motion `layoutId`      | opacity, `translate`; layout                                   | base; `SPRING_PLAYFUL`                                                                | ✓ / MotionConfig                                  | `versions/version-history.tsx:144, 151`                                        |
| 42  | Dialogs, popovers, tooltips   | Conflict dialog rise, unchosen side fades                     | CSS                                                  | opacity, `translate`                                           | base; fast / exit                                                                     | ✓ CSS                                             | `editor/conflict-dialog.tsx`, `motion.css`                                     |
| 43  | Dialogs, popovers, tooltips   | Images usage bar                                              | Motion                                               | **width**                                                      | `DURATION.signature`, `EASE_CALM`                                                     | ✗ (width is not reduced)                          | `images/images-dialog.tsx:214`                                                 |
| 44  | Dialogs, popovers, tooltips   | Outline active-heading bar                                    | Motion `layoutId`                                    | layout                                                         | `SPRING_PLAYFUL`                                                                      | MotionConfig                                      | `editor/document-outline.tsx:545`                                              |
| 45  | Dialogs, popovers, tooltips   | Wrong-password shake                                          | WAAPI `shake`                                        | `translate` X                                                  | **320 ms literal, not speed-scaled**                                                  | ✓                                                 | `lib/motion.ts:287`, `vault/vault-dialog.tsx:304`                              |
| 46  | Drag and drop                 | Drag overlay drop animation                                   | dnd-kit `DragOverlay`                                | `transform`                                                    | `dropAnimation: { duration: 180 }` literal                                            | CSS rule only                                     | `app/library-dnd.tsx`                                                          |
| 47  | Background and paper          | Paper style / cover change crossfade                          | View Transition `kind: "paper"`                      | root crossfade, editor text kept still                         | slow / calm; waits up to 300 ms for `settled`                                         | ✓                                                 | `editor/appearance-menu.tsx:96`, `editor/editor-panel.tsx:575`                 |
| 48  | Background and paper          | Theme switch crossfade (app and shared reader)                | View Transition                                      | root crossfade                                                 | slow / calm                                                                           | ✓                                                 | `app/use-apply-theme.ts:18`, `share/reader-prefs.ts:119`                       |
| 49  | Background and paper          | Background image / dim change                                 | CSS transition                                       | opacity, colors                                                | `--motion-slow`                                                                       | ✓ CSS                                             | `editor/framed-image.tsx`                                                      |
| 50  | Background and paper          | Secret cover open / close                                     | CSS keyframes                                        | `transform` rotateY, opacity                                   | signature; open uses exit ease, close uses calm                                       | ✓ (Minimal fades the close only)                  | `motion.css:119, 225–240`, `vault/secret-locked.tsx`                           |
| 51  | Mascot and micro-interactions | Mascot loop                                                   | Lottie                                               | frames                                                         | loop                                                                                  | ✓ (still in Minimal, Disabled and reduced motion) | `guide/guide-mascot.tsx`                                                       |
| 52  | Mascot and micro-interactions | Mascot hover tilt                                             | CSS transition                                       | `rotate` −8°                                                   | base / spring                                                                         | ✓ CSS                                             | `motion.css` `.guide-mascot`                                                   |
| 53  | Mascot and micro-interactions | Mascot hop (new page, Secret unlock)                          | WAAPI                                                | `translate`, `rotate`                                          | 400 ms × speed, `"ease-out"`                                                          | ✓ (Expressive only)                               | `guide/guide-button.tsx:99`, `guide/mascot-cheer.ts`                           |
| 54  | Mascot and micro-interactions | Mascot snap to corner, greeting bubble                        | CSS transition                                       | **left, top**; opacity, `translate`, `scale`                   | slow / spring; base / spring                                                          | `motion-reduce:transition-none`                   | `guide/guide-button.tsx:281, 298`                                              |
| 55  | Mascot and micro-interactions | Smooth scrolls (outline, footnotes, block link, editor caret) | `scrollIntoView` / `scrollTo`                        | scroll                                                         | browser                                                                               | ✓ except Reference View                           | `editor/*`, `reference/reference-view.tsx:518`                                 |

---

## 3. Details by feature

### 3.1 Library sidebar

- **Active pill (row 1).** One `motion.span` with `layoutId` per list, separated by `LayoutGroup id="library-list"` and `"library-rail"`. Trigger: opening a book, Starred or Trash. It has its own spring, `INDICATOR_SPRING` (400/32/0.85), which is not a token. It is the only indicator that switches to a tween in Minimal.
- **Move up / down slide (row 2).** `useBookRowSlide` measures `offsetTop` for 700 ms after `withBooksLayout()`, then slides each row by `translate`. It uses `translate` rather than `transform` so it does not fight dnd-kit, and it cancels running slides when a drag starts.
- **Drag reorder (row 3).** dnd-kit `useSortable` transition: 240 ms with the calm curve written out as a literal.
- **Issues:**
  - The pill sits inside the `<li>` that dnd-kit transforms and that the WAAPI slide also moves, so during Move up / down it can move twice (inferred).
  - The scrolling `<nav>` has no `layoutScroll`.
  - `useBookRowSlide`'s layout effect has no dependency list, so during the window it reads `offsetTop` on every row on every render.
  - Known open bug: after a drop, the dragged book briefly shows in its old place before moving to the new one (reported, not fixed; an optimistic cache write in `library-dnd.tsx` did not solve it).

### 3.2 Book navigation

- **`useBookEnterMotion`** (`notes/book-motion.ts`) runs on a book switch, a tag or status filter change, or when the panel reopens. It does not run on phones.
  - **Morph:** Expressive only; grows the header glyph in place.
  - **Cascade:** only rows whose id is in `rowIds`, so exiting rows add no delay (measured).
  - **Fade:** fades the whole list.
- **`snapActiveBookGlyph`** (`app/book-panel-fold.ts:67`) adds a small press-and-release on the opened book's glyph.
- **Issues:**
  - Durations of 280 and 340 ms are above the 240 ms ordinary range.
  - `SPRING_EASE` is a string copy of `--ease-spring`.
  - `EASE_FLUID` `cubic-bezier(0.16, 1, 0.3, 1)` is not a token.
  - Cascade does not cancel the view wave or the FLIP animations in `layout-motion.ts`, which move the same `[data-note-row]` elements.

### 3.3 Panel collapse / expand

- **Notes panel fold.**
  - A 3D fold on the panel (`rotateY`, `translateX`, `scale`) with one `animRef`.
  - It is cancelled on toggle, on disable and on unmount.
  - The fold keeps `fill: "forwards"` until the closing rectangle clears.
- **Fluid Workspace.** Captures the left edge of the notes column and `main` before a sidebar, notes panel or Focus change, then glides each by `translate` (Balanced and Expressive only).
- **Phone screens.** `motion-slide-forward` / `-back` / `motion-fade` are chosen by navigation direction.
- **Panes.**
  - Outline docked pane: `motion-slide-in-end`.
  - Reference View: floating pane `motion-pop`, right pane `slide-in-end`, bottom pane `slide-in-bottom`.
  - Properties panel: `motion-unfold`.
- **Issues:**
  - One gesture mixes three timings: the fold (180 or 220 ms, `cubic-bezier(0.4, 0, 0.2, 1)`), Fluid Workspace (240 ms, calm curve) and the CSS slide (`--motion-slow`).
  - None of the panes has an exit animation; they disappear at once (enter-only by design, D130).

### 3.4 Lists, grid and gallery views

- **Tree rows** (`tree-motion.ts`, `ROW_VARIANTS`).
  - `closed` / `open` fold `height` with opacity.
  - Cards use `scale` and `y` instead of height.
  - Expressive exits flutter: list rows move `x: 24` with `rotate: 1.5`; cards move `y: -12` with `rotate: -5`.
  - Enter stagger is counted from the toggled row; exits have no stagger.
- **Notes reorder** uses a WAAPI FLIP (`layout-motion.ts`). Starred uses Motion `layout="position"`. Books use their own slide. These are three implementations of one idea.
- **View Wave** plays when the List, Grid or Gallery view changes.
- **Issues:**
  - `height` animation on long lists: layout work on every frame, and it still runs under reduced motion.
  - The virtualized list (`VIRTUALIZE_THRESHOLD`) has no `AnimatePresence`, so large books lose exit animations.
  - Trash always animates, including rows that arrive from another device, which contradicts the comment in `tree-motion.ts`.
  - **FLIP bug (inferred):** `layout-motion.ts` reads `after = getBoundingClientRect()` (line 195) before `cancelRunning()` (line 205). A quick second toggle measures a row that is still offset, so the jump is wrong by the leftover distance.
  - `captureRowRects()` reads the bounding box of every row, including rows off screen (up to 300).
  - `transition={{ layout: SPRING_CALM }}` on `NoteItem` has no effect in the Notes panel, because `layout={false}` is passed there.
  - Starred is inside `#notes-column`, so `pulseNotesLayout()` captures rectangles that Starred never uses. The Notes panel can pick these up if a book opens within 700 ms (inferred).

### 3.5 Note and sub-page navigation

- **`usePageEnterMotion`** runs once per editor mount, in a layout effect. Module state `lastShown` makes the StrictMode second run a no-op.
  - Note change: `pageTransition("note")`, which is fade, slide, flip or rise.
  - Sub-page tab: the content under the tabs and breadcrumb only, using `glide`, which never hides the content (measured: no blank frame). The tabs and breadcrumb stay still.
  - Newly created page: Paper Rise, plus the mascot hop.
- **Ink Reveal** (Expressive, notes only, not tabs) wipes the title in with `clip-path`.
- **Issues:**
  - `.note-body` also has `motion-fade`. The glide keyframes hold `opacity: 1` to override it, so two systems target the same element.
  - Ink Reveal runs for 420 ms × speed (525 ms at Slow), above the 400 ms signature cap. It animates `clip-path`, which is outside D84's transform, opacity and colors rule.
  - About 140 ms passes between a tab click and the new page, because the next page waits for the previous note's save and a draft read (measured). This is the Auto Save order; no animation causes it.

### 3.6 Editor and content blocks

All of these use tokens and are covered by the CSS reduced-motion rules, except:

- Block drag dim: `150ms ease-out` (`index.css:920`).
- Resize handles: `duration-150` (`index.css:1111`).
- Inline chips: `duration-150` / `duration-200` (`index.css:1234, 1247, 1286, 1442, 1468`).
- Image load fade: 240 ms in WAAPI, not speed-scaled (`image.ts:274`). It also calls `getComputedStyle` on every load.
- Progress bars animate `width`.

### 3.7 Dialogs, popovers and tooltips

- **One look everywhere:** `motion-pop` uses `scale` rather than `transform`, so it does not clash with Radix positioning, and `backwards` fill so submenus are not clipped. Radix waits for the `data-state="closed"` keyframe before it removes the element.
- **Tooltip:** the closed state uses `transition-opacity` with `data-[state=closed]:opacity-0`. Radix waits for CSS animations, not transitions, so in practice the tooltip appears and disappears at once (inferred).
- **`tw-animate-css` is imported** (`index.css:2`), but none of its `animate-in` / `animate-out` classes are used; only `animate-spin` is.
- **Images usage bar** animates `width` from 0 for 400 ms on every open, and keeps doing so under reduced motion.

### 3.8 Drag and drop

- dnd-kit sortable transitions use literal durations: books 240 ms, tabs 200 ms, drop animation 180 ms. None is speed-scaled; the Disabled preset still removes them through the CSS `!important` rule.
- **Active indicators inside dragged elements:** the books pill and the tab underline are `layoutId` elements inside dnd-kit transformed parents, so they may trail the row during a drag (inferred).
- Block drag uses CSS (`block-drag-source` dim and the drop line).

### 3.9 Background and paper

- **`withViewTransition({ kind: "paper" })`** gives the editor text and title their own still layers, so only the paper, background and cover crossfade.
- **Issues:**
  - **(a)** While it waits for `settled` (up to 300 ms) and then crossfades (240 ms), the page is a frozen snapshot that takes the pointer, which works against "never block input".
  - **(b)** `.minotely-editor` also appears on embedded pages (`note-embed-view.tsx:284`) and Reference View (`reference-view.tsx:478`). With one of them open, several elements get `view-transition-name: editor-text`. The browser then skips the transition, so the change applies with no crossfade (inferred).
  - **(c)** A second call aborts the first.
- **Background images:** a background already loaded shows at once when a page mounts (`useImageLoad` cache); a new image fades in. Two different images do not crossfade, because `BackgroundLayer` remounts with each page.
- **Secret cover:**
  - Minimal turns the closing animation into a fade, but the 3D opening still plays.
  - The fallback timer `OPENING_MAX_MS = 1000` is not speed-scaled.

### 3.10 Mascot and micro-interactions

- **Lottie loop:** shows a still first frame in Minimal, Disabled and reduced motion.
- **Hover tilt:** CSS `rotate` transition.
- **Hop:** WAAPI, Expressive only, using `"ease-out"` (not a token). It animates `rotate` while the hover tilt also transitions `rotate`, so the tilt snaps during a hop.
- **Corner snap:** transitions `left` / `top`, which are layout properties.

---

## 4. Cross-cutting findings

### 4.1 Duplicated logic

1. **Three reorder implementations:**
   - WAAPI FLIP (`notes/layout-motion.ts`)
   - Per-row `offsetTop` slide (`books/book-layout.ts`)
   - Motion `layout="position"` (Starred)

   `layout-motion.ts` and `book-layout.ts` also copy the same 700 ms window store (`active`, `timer`, `listeners`, `subscribe`).

2. **Two list waves with near-identical code:**
   - `book-motion.cascade`: 280 ms, 18 ms stagger, 10 px, scale 0.985
   - `layout-motion` View Wave: 220 ms, 16 ms stagger, 8 px, scale 0.99

   Both use the same visible-row filter and sort. A third stagger scheme is `STAGGER` in `tree-motion` and `version-history`, which is not speed-scaled.

3. **Four active indicators, four transitions:**

   | Indicator | Transition         |
   | --------- | ------------------ |
   | Books     | `INDICATOR_SPRING` |
   | Outline   | `SPRING_PLAYFUL`   |
   | Page tabs | `SPRING_CALM`      |
   | Versions  | `SPRING_PLAYFUL`   |

   There is no shared component.

4. **Token values retyped by hand:**
   - `"cubic-bezier(0.22, 1, 0.36, 1)"` is written out in 9 places although `EASE_CALM` exists.
   - The `--ease-spring` curve is copied into `book-motion.ts`.

### 4.2 Unused or ineffective code

- **`tw-animate-css`:** imported for `animate-spin` only.
- **`MotionConfig`'s default `transition`:** every Motion element passes its own, so the default never applies.
- **`transition.layout` on `NoteItem`:** has no effect in the Notes panel (`layout={false}` there).
- **Tooltip `transition-opacity`:** does not play (§3.7, inferred).
- **Unused exports:** none. Every export of `src/lib/motion.ts`, `tree-motion.ts` and `layout-motion.ts` has a caller (checked with grep).

### 4.3 Conflicting transitions (inferred unless noted)

- The `layoutId` pill or underline sits inside dnd-kit transformed parents (books, tabs), and the WAAPI slide also moves the books `<li>`.
- Cascade, View Wave and FLIP all animate `translate` / `scale` / `opacity` on `[data-note-row]`, and none cancels the others.
- The `.note-body` CSS fade and the page glide both set `opacity` on the same element.
- The mascot hop animates `rotate` while the hover tilt transitions `rotate`.
- Notes panel fold `transform` and Fluid Workspace `translate` run on `#notes-column` with different durations and curves. They compose correctly; only the timing differs.

### 4.4 Reduced-motion gaps

| Gap                                                  | Where                                                             |
| ---------------------------------------------------- | ----------------------------------------------------------------- |
| Height fold and opacity still animate                | `tree-motion.ts` rows (Notes, Starred, Trash)                     |
| Width still animates                                 | Images usage bar                                                  |
| Smooth scroll with no guard                          | `reference/reference-view.tsx:518`                                |
| Checks the media query only, not the Disabled preset | `document-outline.tsx:277`, `editor-panel.tsx:1228` (scroll only) |
| Minimal still plays the 3D cover opening             | `.secret-cover`                                                   |

All WAAPI call sites check `prefersReducedMotion()`, `motionPreset()` or `isExpressive()`.

### 4.5 Inconsistent motion tokens

- **Durations written as numbers, scaled by speed:** 140, 160, 180, 220, 240, 260, 280, 320, 340, 400 and 420 ms. Of these, 280, 320, 340 and 420 are outside D84's 120–240 ms (400 ms for signature moments).
- **Not scaled by speed:**
  - `shake` 320 ms
  - image fade 240 ms
  - Ink Reveal delay 60 ms
  - dnd-kit 240 / 200 / 180 ms
  - `OPENING_MAX_MS` 1000 ms
  - `SPRING_CALM`, `SPRING_PLAYFUL` and `INDICATOR_SPRING`
- **Easing curves outside the tokens:**
  - `cubic-bezier(0.16, 1, 0.3, 1)` (×2)
  - `cubic-bezier(0.4, 0, 0.2, 1)`
  - `"ease-out"`
  - CSS `150ms ease-out`, `duration-150`, `duration-200`
- **Speed read from two places:** `app-layout.tsx:314` uses the store (`SPEED_FACTOR[motionSpeed]`), while everything else reads `<html data-motion-speed>`.

### 4.6 Performance risks

| Risk                                      | Where                                                       | Note                                                       |
| ----------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------- |
| Layout read of every row                  | `captureRowRects`, FLIP, cascade, View Wave                 | Up to 300 rows                                             |
| `offsetTop` per row per render for 700 ms | `useBookRowSlide`                                           | No dependency list                                         |
| `height` animation                        | Tree rows, Trash Empty (all at once)                        | Layout every frame                                         |
| `width` animation                         | Images bar, progress bars                                   | Small elements; low risk                                   |
| `clip-path` animation                     | Ink Reveal                                                  | Paint every frame                                          |
| `left` / `top` transition                 | Mascot corner snap                                          | One element; low risk                                      |
| `getComputedStyle` per load               | Image fade                                                  | Forces a style recalc                                      |
| Main thread held after an editor mounts   | Measured: one task of about 55 ms after the spell-check fix | Animations started on that frame lose their opening frames |

---

## 5. Recommendations (proposed, not implemented)

Ordered by user impact first, then risk. Each item is a separate, verifiable change.

### P1: correctness and user-visible jank

1. **Fix the FLIP measurement order** in `layout-motion.ts`: call `cancelRunning()` before reading `after`. This is a one-line move.
2. **Reduced motion for height and width.** Give `ROW_VARIANTS` and the Images bar an instant transition when `prefersReducedMotion()` is true, and guard the Reference View smooth scroll.
3. **View Transition name collisions.** Scope `editor-text` / `note-title` to the main editor (for example `.note-body .minotely-editor`) so that paper and cover crossfades still play when an embed or Reference View is open.
4. **Books drop snap-back.** Investigate in the browser before changing code; the optimistic cache write was not enough.

### P2: one source for each kind of motion

5. **Tokens only.**
   - Replace the 9 retyped calm curves and the copied spring curve with `EASE_CALM` and a new exported `EASE_SPRING`.
   - Give dnd-kit transitions, `shake`, the image fade, the Ink Reveal delay and the dnd-kit drop animation `DURATION` or `speedFactor()`.
   - Read speed only from `speedFactor()` in `app-layout.tsx`.
6. **One active-indicator component** (`layoutId`, one spring, the Minimal tween and `layoutScroll` on its scroller), used by books, outline, tabs and versions.
7. **One list-wave helper** shared by Cascade and View Wave, which cancels any running row animation before it starts.
8. **One reorder technique.** Use the WAAPI FLIP for Notes, Starred and Books, with one shared window store. Then remove `layout` from `NoteItem` and the `book-layout.ts` copy.

### P3: polish within the motion rules

9. **Bring durations back into range:** Ink Reveal to 400 ms or less, or use a transform reveal instead of `clip-path`; Cascade and Morph to the signature or slow tokens.
10. **Minimal preset:** map `.secret-cover` to a fade, as `.secret-closing` already is.
11. **Tooltip:** use `motion-fade`, so it actually animates, or remove the transition.
12. **Mascot:** run the hop on a wrapper element so it does not fight the hover tilt; move the corner snap to `translate`.
13. **Trash:** animate only local actions, matching the comment in `tree-motion.ts`.
14. **Remove `tw-animate-css`** if `animate-spin` is the only use (Tailwind has it built in). This removes a dependency, so it needs approval.

### Out of scope for an animation pass

- A real crossfade between two different background images needs `BackgroundLayer` lifted out of the per-note editor.
- The 140 ms wait before a sub-page appears comes from Auto Save ordering (flush, then draft read). It is not an animation problem.
