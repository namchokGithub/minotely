# Animation Inventory

This document lists every animation and transition in Minotely as of 2026-12-30 (branch `feature/enhance`). It checks them against the motion system (D84) and the Living Notebook settings (D130).

It has four parts:

- §1–§2 describe what the code does now.
- §3 lists what this audit fixed.
- §4 lists what is still open. That part is proposals only; nothing in it is implemented.

Evidence labels:

- **Measured**: checked in a browser on the dev server.
- **Inferred**: read from the code but not run.

Line numbers may drift.

---

## 1. Motion system

### Tokens

| Token       | CSS (`src/app/motion.css`)                     | JS (`src/lib/motion.ts`)                               |
| ----------- | ---------------------------------------------- | ------------------------------------------------------ |
| Fast        | `--motion-fast` 120 ms × `--motion-speed`      | `DURATION.fast` (s × `speedFactor()`)                  |
| Base        | `--motion-base` 180 ms                         | `DURATION.base`                                        |
| Slow        | `--motion-slow` 240 ms                         | `DURATION.slow`                                        |
| Signature   | `--motion-signature` 400 ms                    | `DURATION.signature`                                   |
| Calm ease   | `--ease-calm` `cubic-bezier(0.22, 1, 0.36, 1)` | `EASE_CALM` (Motion), `EASE_CALM_CSS` (WAAPI, dnd-kit) |
| Exit ease   | `--ease-exit` `cubic-bezier(0.4, 0, 1, 1)`     | `EASE_EXIT`                                            |
| Spring ease | `--ease-spring` `linear(…)`                    | `EASE_SPRING_CSS`                                      |
| Spring      | —                                              | `SPRING_CALM` 520 / 42 / 0.9 (the only spring)         |
| Stagger     | —                                              | `STAGGER` 0.02 s × speed, `STAGGER_MAX` 5              |
| Speed       | `:root[data-motion-speed]` 1.25 / 1 / 0.75     | `SPEED_FACTOR`, `speedFactor()`                        |

### Settings (D130)

The settings live on `<html>` as `data-motion` (`disabled`, `minimal`, `balanced` or `expressive`), `data-motion-speed`, `data-page-transition` and `data-book-transition`. `index.html` sets them before the first paint, and `app-layout.tsx` keeps them in step afterwards.

JS reads them through `motionPreset()`, `prefersReducedMotion()`, `pageTransition()`, `bookTransition()` and `isExpressive()`. When the operating system asks for reduced motion, `motionPreset()` reports `disabled`.

### Shared helpers

| Helper                                                                         | File                                  | Used by                                                        |
| ------------------------------------------------------------------------------ | ------------------------------------- | -------------------------------------------------------------- |
| `createFlip()`: capture positions, then glide moved rows with `translate`      | `src/lib/flip.ts`                     | Notes column, Starred, Library                                 |
| `waveRows()`: rows in view arrive in reading order                             | `src/features/notes/layout-motion.ts` | View Wave, Book Cascade                                        |
| `<ActiveIndicator>`: `layoutId` highlight, `SPRING_CALM`, Minimal uses a tween | `src/components/active-indicator.tsx` | Books (list and rail), sub-page tabs, Outline, Version history |
| `playPage()`: page enter keyframes                                             | `src/lib/motion.ts`                   | Note and sub-page enter                                        |
| `withViewTransition()`: root crossfade                                         | `src/lib/motion.ts`                   | Theme, paper style, cover                                      |
| `shake()`                                                                      | `src/lib/motion.ts`                   | Wrong password                                                 |

### Implementation methods

- **CSS classes** (`motion-pop`, `motion-fade`, `motion-rise`, `motion-slide-*`, `motion-unfold`, `motion-icon-pop`, `secret-*`).
- **CSS transitions** with token durations.
- **Motion for React**: tree rows and `<ActiveIndicator>` only.
- **WAAPI** (`element.animate`).
- **View Transitions**.
- **dnd-kit sortable transitions**.
- **Lottie**: the mascot loop.

### Reduced motion and the Disabled preset

| Layer                    | How it is handled                                                                                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CSS                      | `index.css` (`prefers-reduced-motion`) and `motion.css` (`[data-motion="disabled"]`) set every animation and transition to 0.01 ms.                                   |
| Minimal preset (CSS)     | Turns rise, slide, unfold and `secret-closing` into a fade.                                                                                                           |
| Motion for React         | `MotionConfig reducedMotion` turns off transform and layout. Tree rows and the Images bar also check `prefersReducedMotion()`, so height, width and opacity stop too. |
| WAAPI and smooth scrolls | Each call site checks `prefersReducedMotion()`, `motionPreset()` or `isExpressive()`.                                                                                 |

---

## 2. Summary table

| #   | Feature         | Animation                                                      | Method                                                 | Properties                                        | Timing                                                                                                       | Source                                                                                      |
| --- | --------------- | -------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| 1   | Library sidebar | Active book highlight                                          | `<ActiveIndicator>`                                    | layout                                            | `SPRING_CALM` (Minimal: `DURATION.fast`)                                                                     | `books/books-panel.tsx`                                                                     |
| 2   | Library sidebar | Row glide after Move up / down                                 | `createFlip`                                           | `translate`                                       | `DURATION.slow`, `EASE_CALM_CSS`                                                                             | `books/book-layout.ts`                                                                      |
| 3   | Library sidebar | Rows make room while dragging                                  | dnd-kit                                                | `transform`                                       | `DURATION.slow`, `EASE_CALM_CSS`                                                                             | `books/books-panel.tsx`                                                                     |
| 4   | Library sidebar | Panel and rail fade                                            | CSS `motion-fade`                                      | opacity                                           | base                                                                                                         | `books/books-panel.tsx`, `components/panel-rail.tsx`                                        |
| 5   | Book navigation | Book Morph (Expressive)                                        | WAAPI                                                  | `scale`, `rotate`, opacity                        | `DURATION.signature`, `EASE_SPRING_CSS`                                                                      | `notes/book-motion.ts`                                                                      |
| 6   | Book navigation | Book Cascade                                                   | `waveRows`                                             | opacity, `translate` ±8 px, `scale` 0.99          | `DURATION.slow`, stagger 16 ms × speed (max 8)                                                               | `notes/book-motion.ts`                                                                      |
| 7   | Book navigation | Book fade, header crossfade                                    | WAAPI                                                  | opacity, `translate`                              | `DURATION.base` / `DURATION.slow`                                                                            | `notes/book-motion.ts`                                                                      |
| 8   | Book navigation | Active glyph snap                                              | WAAPI                                                  | `scale`, `translate`                              | 220 / 260 ms × speed, delay 90 ms × speed                                                                    | `app/book-panel-fold.ts`                                                                    |
| 9   | Panels          | Notes panel fold / unfold                                      | WAAPI                                                  | `transform` (rotateY, translateX, scale), opacity | Unfold 220 ms (Minimal 160) with `EASE_CALM_CSS`; fold 180 ms (Minimal 140) with `cubic-bezier(0.4,0,0.2,1)` | `app/book-panel-fold.ts`                                                                    |
| 10  | Panels          | Fluid Workspace                                                | WAAPI                                                  | `translate` X                                     | 240 ms × speed, `EASE_CALM_CSS`                                                                              | `app/fluid-workspace.ts`                                                                    |
| 11  | Panels          | Phone screen forward / back                                    | CSS                                                    | opacity, `translate` 24 px                        | slow                                                                                                         | `app/app-layout.tsx`                                                                        |
| 12  | Panels          | Outline pane, Reference View panes, Properties                 | CSS `motion-slide-in-*`, `motion-pop`, `motion-unfold` | opacity, `translate`, `scale`                     | slow / base                                                                                                  | `editor/document-outline.tsx`, `reference/reference-view.tsx`, `editor/note-properties.tsx` |
| 13  | Lists           | Tree rows enter / exit (Paper Fold, Paper Flutter)             | Motion variants                                        | height, opacity, x, y, scale, rotate              | base enter + stagger; fast exit; flutter slow                                                                | `notes/tree-motion.ts`                                                                      |
| 14  | Lists           | Reorder glide: pin, star, sort, reorder, card size             | `createFlip`                                           | `translate`                                       | `DURATION.slow`                                                                                              | `notes/layout-motion.ts`, `notes/starred-panel.tsx`                                         |
| 15  | Lists           | View Wave (List / Grid / Gallery)                              | `waveRows`                                             | opacity, `translate`, `scale`                     | as #6                                                                                                        | `notes/layout-motion.ts`                                                                    |
| 16  | Lists           | Card hover lift, pin chevron                                   | CSS                                                    | `translate`, `rotate`                             | fast / base                                                                                                  | `notes/note-item.tsx`                                                                       |
| 17  | Pages           | Page enter: fade / Paper Slide / Page Flip / Paper Rise        | `playPage`                                             | opacity, `translate`, rotateY, `scale`            | 240 ms (flip 320) × speed                                                                                    | `lib/motion.ts`, `editor/page-motion.ts`                                                    |
| 18  | Pages           | Sub-page tab glide (content only; never hidden; measured)      | `playPage("glide")`                                    | `translate` 12 px                                 | 240 ms × speed                                                                                               | `editor/page-motion.ts`                                                                     |
| 19  | Pages           | Ink Reveal (Expressive)                                        | WAAPI                                                  | `clip-path`, opacity                              | 420 ms × speed, delay 60 ms × speed                                                                          | `editor/page-motion.ts`                                                                     |
| 20  | Pages           | Active tab underline                                           | `<ActiveIndicator>`                                    | layout                                            | `SPRING_CALM`                                                                                                | `editor/page-tabs.tsx`                                                                      |
| 21  | Pages           | Tabs make room while dragging                                  | dnd-kit                                                | `transform`                                       | `DURATION.slow`                                                                                              | `editor/page-tabs.tsx`                                                                      |
| 22  | Editor          | Checklist tick                                                 | CSS                                                    | `background-size`, `scale`, `rotate`              | slow + signature                                                                                             | `index.css`, `editor/checklist-motion.ts`                                                   |
| 23  | Editor          | List and heading fold chevron                                  | CSS                                                    | `rotate`, opacity                                 | base                                                                                                         | `index.css`                                                                                 |
| 24  | Editor          | List unfold reveal                                             | WAAPI                                                  | opacity, `translate`                              | `DURATION.base`                                                                                              | `editor/list-fold.ts`                                                                       |
| 25  | Editor          | Toggle content fade, focus-mode dim                            | CSS                                                    | opacity                                           | base                                                                                                         | `index.css`                                                                                 |
| 26  | Editor          | Image load fade                                                | WAAPI                                                  | opacity                                           | `DURATION.slow`, `EASE_CALM_CSS`                                                                             | `editor/image.ts`                                                                           |
| 27  | Editor          | Image upload brighten, loading pulse, spinner                  | CSS                                                    | opacity, background-color, rotate                 | slow; 1.4 s pulse                                                                                            | `index.css`                                                                                 |
| 28  | Editor          | Block drag dim, resize handles, inline chips                   | CSS                                                    | opacity, colors                                   | 150 / 200 ms literals                                                                                        | `index.css`                                                                                 |
| 29  | Editor          | Star and sync icon pop                                         | CSS `motion-icon-pop`                                  | `scale`, `rotate`                                 | signature                                                                                                    | `editor/editor-panel.tsx`                                                                   |
| 30  | Editor          | Progress bars (reading, tasks)                                 | CSS                                                    | width                                             | fast / base                                                                                                  | `editor/document-outline.tsx`, `editor/page-stats-bar.tsx`                                  |
| 31  | Overlays        | Menus, popovers, bubble menus, `/` menu                        | CSS `motion-pop`                                       | opacity, `scale`                                  | base in, fast out                                                                                            | `components/ui/*`, editor menus                                                             |
| 32  | Overlays        | Dialogs and overlays                                           | CSS `motion-fade` / `motion-pop`                       | opacity, `scale`                                  | base / fast                                                                                                  | `components/ui/dialog.tsx`, `alert-dialog.tsx`                                              |
| 33  | Overlays        | Tooltip                                                        | CSS transition                                         | opacity                                           | fast                                                                                                         | `components/ui/tooltip.tsx`                                                                 |
| 34  | Overlays        | Version list rise and highlight                                | CSS `motion-rise` + `<ActiveIndicator>`                | opacity, `translate`; layout                      | base; `SPRING_CALM`                                                                                          | `versions/version-history.tsx`                                                              |
| 35  | Overlays        | Outline active heading                                         | `<ActiveIndicator>`                                    | layout                                            | `SPRING_CALM`                                                                                                | `editor/document-outline.tsx`                                                               |
| 36  | Overlays        | Images usage bar                                               | Motion                                                 | width                                             | signature (instant under reduced motion)                                                                     | `images/images-dialog.tsx`                                                                  |
| 37  | Overlays        | Conflict dialog rise, unchosen side fades                      | CSS                                                    | opacity, `translate`                              | base / fast                                                                                                  | `editor/conflict-dialog.tsx`                                                                |
| 38  | Overlays        | Wrong-password shake                                           | `shake`                                                | `translate`                                       | 320 ms × speed                                                                                               | `lib/motion.ts`                                                                             |
| 39  | Drag and drop   | Drag overlay drop                                              | dnd-kit                                                | `transform`                                       | 180 ms literal                                                                                               | `app/library-dnd.tsx`                                                                       |
| 40  | Paper           | Paper style and cover crossfade (editor text stays still)      | View Transition `paper`                                | root crossfade                                    | slow; waits up to 300 ms                                                                                     | `editor/appearance-menu.tsx`, `editor/editor-panel.tsx`                                     |
| 41  | Paper           | Theme crossfade (app, shared reader)                           | View Transition                                        | root crossfade                                    | slow                                                                                                         | `app/use-apply-theme.ts`, `share/reader-prefs.ts`                                           |
| 42  | Paper           | Background image and dim change                                | CSS                                                    | opacity, colors                                   | slow                                                                                                         | `editor/framed-image.tsx`                                                                   |
| 43  | Paper           | Secret cover open / close                                      | CSS                                                    | rotateY, opacity                                  | signature                                                                                                    | `motion.css`, `vault/secret-locked.tsx`                                                     |
| 44  | Mascot          | Lottie loop (still in Minimal, Disabled and reduced motion)    | Lottie                                                 | frames                                            | loop                                                                                                         | `guide/guide-mascot.tsx`                                                                    |
| 45  | Mascot          | Hover tilt                                                     | CSS                                                    | `rotate`                                          | base / spring                                                                                                | `motion.css`                                                                                |
| 46  | Mascot          | Hop on a new page or Secret unlock (Expressive)                | WAAPI                                                  | `translate`, `rotate`                             | 400 ms × speed, `EASE_CALM_CSS`                                                                              | `guide/guide-button.tsx`                                                                    |
| 47  | Mascot          | Corner snap, greeting bubble                                   | CSS                                                    | left, top; opacity, `translate`, `scale`          | slow / base                                                                                                  | `guide/guide-button.tsx`                                                                    |
| 48  | Scroll          | Smooth scroll (outline, footnotes, block link, Reference View) | `scrollIntoView`                                       | scroll                                            | browser                                                                                                      | `editor/*`, `reference/reference-view.tsx`                                                  |

---

## 3. Fixed in this audit (2026-12-30)

### Bugs

1. **FLIP measured rows that were still moving.** `layout-motion.ts` measured rows before it cancelled the running glide, so a quick second change jumped by the wrong distance. `createFlip` now cancels running glides first.
2. **The paper and cover crossfade could be skipped.** Embeds and Reference View also use `.minotely-editor`, so two elements could share `view-transition-name: editor-text`, and the browser then skips the transition (inferred). The name now goes only on the open page's editor, `.note-editor-text`.

### Reduced-motion gaps closed

3. Tree rows (Notes, Starred, Trash) change at once under reduced motion or Disabled. Before, height and opacity kept moving.
4. The Images usage bar is now instant under reduced motion.
5. Reference View smooth scroll now checks reduced motion. Outline and block-link scrolls use `prefersReducedMotion()` instead of the media query alone, so they also respect the Disabled preset.

### Duplication removed

6. **One reorder technique.** Notes, Starred and the Library use `createFlip`. Removed:
   - Motion `layout="position"` on `NoteItem`, and its unused `transition.layout`
   - the per-row `offsetTop` slide in `book-layout.ts`
   - the two copies of the 700 ms window store

   Starred no longer leaves stale positions for the Notes column to pick up.

7. **One list wave.** `waveRows` serves both the View Wave and the Book Cascade. It cancels the previous wave before starting, so the two no longer overlap on the same rows. Shared values: 240 ms, 16 ms stagger, 8 px, scale 0.99, `EASE_CALM_CSS`.
8. **One active indicator.** `<ActiveIndicator>` replaces four copies that used three different springs. `INDICATOR_SPRING` and `SPRING_PLAYFUL` are removed, and Minimal now uses a tween for all four indicators.
9. **Easing tokens.** The calm curve was typed out by hand in 9 places, now `EASE_CALM_CSS`. The spring curve copy is now `EASE_SPRING_CSS`. `cubic-bezier(0.16, 1, 0.3, 1)` and `"ease-out"` are gone.

### Speed setting

10. These now follow the Speed setting:
    - dnd-kit row transitions (Library and tabs)
    - the image fade
    - `shake`
    - the Ink Reveal delay
    - the tree-row stagger
    - Book Morph, now `DURATION.signature` (it was 340 ms)
    - the cascade and header durations

### Dependency

11. `tw-animate-css` is removed. Only `animate-spin` was used, and Tailwind provides it.

---

## 4. Still open (proposals, not implemented)

### P1: user-visible

| #   | Issue                                                                                                                                      | Proposal                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| 1   | **Library drop snaps back:** after a drop, the dragged book shows in its old place for a moment. An optimistic cache write did not fix it. | Reproduce in the browser before changing code. |
| 2   | **Tooltip has no animation (inferred):** Radix waits for CSS animations, not transitions, so open and close are instant.                   | Use `motion-fade`.                             |
| 3   | **Minimal plays the 3D Secret cover opening;** only the closing is mapped to a fade.                                                       | Add `.secret-cover` to the Minimal rule.       |

### P2: performance and rules

| #   | Issue                                                                                                                   | Proposal                                                                   |
| --- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 4   | Tree rows animate `height` (layout on every frame); Empty Trash folds every row at once.                                | Fold with `scale` or `clip-path`, or cap how many rows animate.            |
| 5   | Ink Reveal: 420 ms × speed, above the 400 ms cap, and it animates `clip-path`.                                          | Bring it under the signature cap, or use a transform reveal.               |
| 6   | `width` still animates: Images bar, reading and task progress bars.                                                     | Use `scale-x` from the left.                                               |
| 7   | The View Transition takes the pointer while it waits for `settled` (up to 300 ms) plus the 240 ms crossfade.            | Shorten the wait, or skip the transition when the change is already there. |
| 8   | The mascot corner snap transitions `left` / `top`. The hop animates `rotate` while the hover tilt transitions `rotate`. | Move the snap to `translate`; run the hop on a wrapper element.            |

### P3: consistency

| #   | Issue                                                                                                                                                                  | Proposal                                                                          |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 9   | Durations outside the token range: snap 260 ms, Page Flip 320 ms, panel fold 220 / 180 / 160 / 140 ms, mascot hop 400 ms. Fold easing `cubic-bezier(0.4, 0, 0.2, 1)`.  | Map to `DURATION` and the calm or exit curve.                                     |
| 10  | Unscaled literals: CSS `150ms` / `duration-150` / `duration-200` (index.css), dnd-kit drop 180 ms, `OPENING_MAX_MS` 1000.                                              | Use the `--motion-*` tokens and `DURATION`.                                       |
| 11  | `SPRING_CALM` does not follow the Speed setting.                                                                                                                       | Scale its stiffness by `1 / speed²`.                                              |
| 12  | `MotionConfig`'s default `transition` is never used; speed is also read from the store there instead of `speedFactor()`.                                               | Remove the default; read speed in one place.                                      |
| 13  | `<ActiveIndicator>` sits inside rows that dnd-kit transforms (books, tabs), so it may trail a dragged row (inferred). Its scrolling containers have no `layoutScroll`. | Hide the indicator while its row is dragged; add `layoutScroll` to the scrollers. |
| 14  | Trash rows always animate, including rows that arrive from another device. The virtualized Notes list has no exit animation.                                           | Animate only after a local action; accept or document the virtualized case.       |

### Out of scope for animation work

- A real crossfade between two different background images needs `BackgroundLayer` lifted out of the per-note editor.
- The roughly 140 ms before a sub-page appears comes from Auto Save ordering (flush, then draft read; measured).
