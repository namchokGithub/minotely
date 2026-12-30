/**
 * What the Guide lists (D71): every tool in the app, grouped, with how to reach
 * it. Shortcut `keys` use the "Mod+Shift+H" form (shown as ⌘⇧H or Ctrl+Shift+H).
 * `desktop` items need a mouse or keyboard and are hidden on phones.
 */
export type GuidePreview =
  | "headings"
  | "bullet-list"
  | "numbered-list"
  | "checklist"
  | "quote"
  | "code-block"
  | "callout"
  | "alerts"
  | "hidden-comment"
  | "inline-styles"
  | "html-tags"
  | "divider";

export type GuideItem = {
  title: string;
  detail: string;
  /** Typed text that triggers it, shown as code (`# `, `/`). */
  type?: string;
  keys?: string[];
  desktop?: boolean;
  /** Compact visual example rendered under the item in the Guide panel. */
  preview?: GuidePreview;
};

export type GuideSection = {
  id: string;
  title: string;
  /** Hidden on phones (the keyboard shortcuts list). */
  desktop?: boolean;
  items: GuideItem[];
};

export const GUIDE: GuideSection[] = [
  {
    id: "markdown",
    title: "Type to format",
    items: [
      {
        title: "Start-of-line suggestions",
        detail:
          "Type a prefix at the start of a line to open a live suggestion menu, including GitHub alerts and code block languages.",
        type: "# > !> [! <!-- ```",
      },
      {
        title: "Headings",
        detail: "At the start of a line (H1–H6).",
        type: "# to ######",
        preview: "headings",
      },
      {
        title: "Bulleted list",
        detail: "At the start of a line.",
        type: "- ",
        preview: "bullet-list",
      },
      {
        title: "Numbered list",
        detail: "At the start of a line.",
        type: "1. ",
        preview: "numbered-list",
      },
      {
        title: "Checklist",
        detail: "At the start of a line.",
        type: "[ ] ",
        preview: "checklist",
      },
      {
        title: "Quote",
        detail: "At the start of a line.",
        type: "> ",
        preview: "quote",
      },
      {
        title: "Code block",
        detail:
          "Press Space or Enter after ```. Add a language like ```js or ```ts.",
        type: "``` ",
        preview: "code-block",
      },
      {
        title: "Callout",
        detail: "A tinted box.",
        type: "!> ",
        preview: "callout",
      },
      {
        title: "GitHub alert",
        detail:
          "At the start of a line or a quote, then a space: NOTE, TIP, IMPORTANT, WARNING, CAUTION.",
        type: "[!NOTE] ",
        preview: "alerts",
      },
      {
        title: "Hidden comment",
        detail:
          "Text kept in the note but left out of search. Enter leaves it.",
        type: "<!-- ",
        preview: "hidden-comment",
      },
      {
        title: "Bold, italic, strike, highlight, inline code",
        detail: "Wrap the words.",
        type: "**b** *i* ~~s~~ ==h== `c`",
        preview: "inline-styles",
      },
      {
        title: "Keyboard key, sub/superscript, underline",
        detail: "Typed tags turn into formatting as you close them.",
        type: "<kbd> <sub> <sup> <ins> <u>",
        preview: "html-tags",
      },
      { title: "Line break", detail: "Inside a paragraph.", type: "<br>" },
      {
        title: "Divider",
        detail: "On its own line.",
        type: "---",
        preview: "divider",
      },
      {
        title: "Equation",
        detail:
          "Inline: two dollars on each side, in a line. Block: three on each side, on its own line.",
        type: "$$x^2$$  $$$x^2$$$",
      },
      {
        title: "Link to a page",
        detail:
          "Type @ or [[ and part of a page's title, then Enter. Typing [[Title]] in full links the page with that exact title. Pages that link here are listed under the page.",
        type: "@  [[",
      },
      {
        title: "Banner or embed a link",
        detail:
          "Paste a link alone on an empty line, then pick Link, Banner (title, description and picture of the page) or Embed (YouTube, X, Vimeo, Loom, Spotify, SoundCloud, Google Maps, Figma, CodePen). Change it later from the buttons on the card or the link bar; drag its right edge to resize, and use ⠿ → Side by side with next for two in a row.",
      },
      {
        title: "Embed another page",
        detail:
          "Type /embed page (or ![[Title]] on its own line) to show another page here, read only and up to date. For one block, ⠿ → Copy link to block, then paste the link on an empty line and pick Embed page. Edit it in the page itself or Reference View.",
        type: "/embed page  ![[",
      },
      {
        title: "Footnotes",
        detail:
          "Select a word, then ⋯ or right-click → Add footnote, and paste a link, pick a page or type a source. The word gets a number; click it to change the source. Footnotes in the bottom bar lists them all.",
        type: "/footnote",
      },
      {
        title: "See the Markdown of a mark",
        detail:
          "Put the cursor in inline code, bold, italic, strike or highlight: its markers (` ** * ~~ ==) show around it, muted. They are only shown, never saved or copied.",
      },
      {
        title: "Paste Markdown",
        detail:
          "Pasted Markdown becomes rich text; Ctrl/⌘+Shift+V pastes plain text.",
        keys: ["Mod+Shift+V"],
      },
    ],
  },
  {
    id: "blocks",
    title: "Blocks",
    items: [
      {
        title: "/ menu",
        detail:
          "Text, headings, lists, quote, callout, alerts, hidden comment, code, table, image, inline image, 2–4 columns, divider, toggle, equation, inline equation, Mermaid diagram, sub-page.",
        type: "/",
      },
      {
        title: "+ beside a block",
        detail:
          "Adds a block below (Alt/⌥ + click: above) and opens the / menu.",
        desktop: true,
      },
      {
        title: "⠿ beside a block & multi-block select",
        detail:
          "Drag to move; click for actions. Shift+click selects a range, Mod+click toggles blocks, or drag a box from the background/gutter (or press Esc from a multi-block text selection) to move, format, Turn into, duplicate or delete a group in one Undo step. Mod+C / Mod+X copy or cut the selected blocks.",
        desktop: true,
      },
      {
        title: "Fold a list line or code block",
        detail:
          "A bulleted, numbered or checklist line with nested lines folds with the chevron on its left; a code block of more than three lines, with the chevron at its top right, and then shows its first three lines. Also ⠿ → Collapse / Expand, or right-click → Collapse all / Expand all. A folded line or block shows how many lines it hides; Find or the cursor opens them again. This device only: the note itself does not change.",
        keys: ["Mod+Alt+[", "Mod+Alt+]"],
      },
      {
        title: "Back where you left off",
        detail:
          "A page opens where you last read it: after following a link and coming back, or after closing and reopening the tab. This device only: the note itself does not change.",
      },
      {
        title: "Focus or zoom in on a block",
        detail:
          "⠿ → Focus dims everything but that block (a list line with its sub-lines, or a heading with its section); ⠿ → Zoom in hides the rest and shows a path back at the top. Esc, the badge in the bottom bar, or moving the caret out shows the whole page. Not saved.",
        keys: ["Mod+Shift+.", "Mod+Alt+Z"],
      },
      {
        title: "Fold a heading's section",
        detail:
          "Hover a heading with something under it: the chevron on its left hides everything up to the next heading of the same or a higher level and shows how many blocks. Same shortcuts, ⠿ Collapse / Expand and Collapse all as lists. This device only.",
        keys: ["Mod+Alt+[", "Mod+Alt+]"],
      },
      {
        title: "Columns",
        detail:
          "/ 2, 3 or 4 columns, right-click → Columns, or drag a block by ⠿ to the left or right edge of another. Blocks in a column have their own ⠿. Backspace at the start of a column joins it to the one before. Columns stack on phones.",
      },
      {
        title: "Table",
        detail:
          "Hover or focus a table for column/row drag handles, menus (insert, duplicate, alignment, sort A → Z / Z → A in the column menu, row or column color, delete), quick + row/column bars, and multi-cell selection. Drag a column's right edge to set its width. The bar above the table: alignment, Merge cells (drag across cells to select them first), Split cell, Cell color (selected cells), Table options (Header row, Header column, Fit to page width, Reset column widths) and Delete table.",
      },
      {
        title: "Divider style",
        detail:
          "Click a divider, or ⠿ → Divider style: Solid, Dashed, Dotted, Double, Fade, Wavy, Zigzag, Decorative (an emoji or symbol in the middle) or Labeled (short text in the middle); color, size and spacing, alignment, Reset. Markdown keeps only ---.",
      },
      {
        title: "Equations",
        detail:
          "/ Equation or / Inline equation, or type $$x^2$$ in a line (inline) or $$$x^2$$$ on its own line (block). LaTeX drawn with KaTeX. Click one, or select it and press Enter, to edit or remove it.",
      },
      {
        title: "Toggle",
        detail:
          "/ Toggle wraps the line in a toggle: a summary line and content that opens with ▸. Open or closed is kept on this device only, so it never saves or syncs. It opens by itself when the cursor or Find goes inside.",
      },
      {
        title: "Toggle heading",
        detail:
          "/ Toggle heading 1, 2 or 3 turns the line into a heading that opens and closes, with its content inside. In a toggle's summary, type # , ## or ### at the start to make it a heading; Backspace at the start makes it a plain toggle again. Toggle headings show in the Outline.",
      },
      {
        title: "Divider presets and default",
        detail:
          "Divider toolbar → Presets: save up to 12 styles, apply or delete them, and Use as default for new dividers (--- and / Divider). Synced; old dividers do not change.",
      },
    ],
  },
  {
    id: "formatting",
    title: "Formatting",
    items: [
      {
        title: "Toolbar",
        detail:
          "Bold, italic, underline, strikethrough, inline code, superscript, subscript, keyboard key, text font, color, highlight, alignment, checklist, link, code block, table, image (with hover tooltips).",
      },
      {
        title: "Floating toolbar",
        detail:
          "Select text: bold, italic, text font, color, highlight, alignment, link, and ⋯ More formatting (underline, strikethrough, inline code, keyboard key, sub/superscript). After scrolling down, Go to top in the bar takes you back to the title.",
      },
      {
        title: "Text font",
        detail:
          "Font of the selected text; Default uses the note's font. Left out of Markdown exports.",
      },
      {
        title: "Text alignment",
        detail:
          "Left, center or right for paragraphs and headings. Left out of Markdown exports.",
      },
      {
        title: "Indent",
        detail:
          "Tab indents the paragraph (up to 4 levels), Shift+Tab moves it back. In a list, Tab nests the item under the one above. Left out of Markdown exports.",
        keys: ["Tab", "Shift+Tab"],
        desktop: true,
      },
      {
        title: "Right-click in the editor",
        detail:
          "Moves the cursor to the clicked block. Format, Turn into and Columns submenus, Find in note, Save, copy as Markdown or plain text, View Markdown source, spell check, suggestions, export.",
        desktop: true,
      },
      {
        title: "Links",
        detail:
          "Links show the site's favicon (globe fallback). Click a link to edit its text, URL, color, or copy it; Ctrl/⌘+Click or Alt/⌥+Enter opens it in a new tab.",
        keys: ["Mod+K", "Alt+Enter"],
      },
    ],
  },
  {
    id: "images",
    title: "Images",
    items: [
      {
        title: "Add an image",
        detail:
          "Paste an https image link, or / Image, / Inline image, or the toolbar's image button. Inline images flow side by side with auto-wrap and independent resize.",
      },
      {
        title: "Upload an image",
        detail:
          "Paste or drop an image, or Insert image → Upload from device…. It is made smaller before uploading. Not on Secret pages.",
      },
      {
        title: "Images and storage",
        detail:
          "Data menu (Settings on phones) → Images…: space used, where each image is used, Grid or List view, Delete for unused ones (removed at the next daily cleanup).",
      },
      {
        title: "Resize, align & Block ↔ Inline",
        detail:
          "Drag the corner or side handles. Select the image for left, center, right alignment or to convert between Block and Inline image.",
      },
      {
        title: "Side by side",
        detail:
          "Image toolbar → Side by side: the image and the next block become two columns.",
      },
      {
        title: "Edit image URL",
        detail: "Image toolbar → link icon. Size and alignment stay.",
      },
      {
        title: "Reload image",
        detail:
          "Images show a placeholder while loading and Slow to load after 8 seconds. Select one → Reload image. A slow cover or background shows Reload at the cover's top right or the editor's bottom left. Reload never changes the note.",
      },
      {
        title: "Replace image",
        detail:
          "Image toolbar → upload icon: a new file in its place, same width and alignment. Also for an image that no longer loads.",
      },
    ],
  },
  {
    id: "code",
    title: "Code blocks",
    items: [
      {
        title: "Language",
        detail:
          "Menu at the block's top right (hover). No language: plain text, never guessed.",
      },
      {
        title: "Theme",
        detail:
          "Same menu → Theme for this block, or Page appearance → Code theme for this device.",
      },
      {
        title: "Copy and delete",
        detail:
          "Buttons at the block's top right (hover): copy the code, or delete the block (Ctrl/⌘+Z brings it back). Copy also works in locked notes.",
      },
      {
        title: "Mermaid diagrams",
        detail:
          "/ Mermaid diagram, or a code block in Mermaid: the diagram draws under the code as you type. The </> button hides the code on this device. Export HTML includes the picture.",
      },
    ],
  },
  {
    id: "find",
    title: "Search and find",
    items: [
      {
        title: "Search all notes",
        detail:
          "Titles (including edits not yet synced), text and #tags of every book. Locked Secret pages match by tags only. #bug finds that tag exactly; typing # lists tags with how many pages have them.",
        keys: ["Mod+K"],
      },
      {
        title: "#tags in the text",
        detail:
          "Write #bug, #feature or #pending anywhere in a page to group pages across books. Typing # and a letter suggests existing tags; Ctrl/⌘+click a tag (or click it in Reading mode) to see every page with it.",
      },
      {
        title: "Find and replace in the note",
        detail:
          "Also in the editor's right-click menu: Find in note…. Use ↑/↓ or Enter to move between matches, and Esc to close from anywhere.",
        keys: ["Mod+F"],
      },
    ],
  },
  {
    id: "suggestions",
    title: "Suggestions",
    items: [
      {
        title: "Accept",
        detail:
          "Tab takes the gray suggestion. Words come from your notes on this device and common Thai words.",
      },
      {
        title: "Choose from three",
        detail:
          "↑ enters the suggestion bar, ←/→ move, Enter or Tab take, ↓ or Esc leave.",
      },
      {
        title: "Turn off or clear",
        detail:
          "Editor right-click → Suggestions turns them on or off. Data menu → Suggestion data… lists the words kept on this device; delete one or clear all. Secret pages are not counted.",
      },
    ],
  },
  {
    id: "pages",
    title: "Notes and pages",
    items: [
      {
        title: "@ link to a page",
        detail:
          "Type @ and part of a page's title, then Enter. The link shows the page's current title; click to open, Ctrl/⌘+click for a new tab. A deleted page shows faded with Deleted; a closed Secret page shows as 🔒 Secret page. Shared pages show it as plain text.",
      },
      {
        title: "Sub-pages",
        detail:
          "Up to 3 levels and 300 pages per book: / Sub-page, or Add sub-page in the Notes column. Click the icon or title on a Page line to open; hover Rename to edit inline. To move one, use Move into… in the Notes column or Move to on its Page line: the page moves with its sub-pages (Move to also reaches pages in other books).",
      },
      {
        title: "Page tabs",
        detail:
          "A page with sub-pages (and each sub-page) shows the parent and its sub-pages as tabs above the title, in the Notes column's order. + adds a sub-page. In Sort: Custom, drag a tab to reorder; the Notes column follows.",
      },
      {
        title: "Page properties",
        detail:
          "Under the title: Status, Priority and Tags; ▸ Properties folds them. Add up to 20 custom statuses (synced) from the status menu. The status shows in the Notes list; Notes options → Filter by status.",
      },
      {
        title: "Starred",
        detail:
          "Star button in the note header, or Add to Starred in its menu. A star shows before the title; Starred at the top of the Library lists them from every book.",
      },
      {
        title: "Icon, tags, pin, lock",
        detail:
          "Add icon picks one that fits the title; click it to choose an emoji (skin tones) or a colored icon, or Random. The browser tab shows the page's icon. Tags under the title; pin and lock in the note header.",
      },
      {
        title: "Recent pages",
        detail:
          "Clock button next to Trash in the Library: the last 10 pages opened on this device.",
      },
      {
        title: "Custom order",
        detail:
          "Notes column ⋯ → Sort: Custom, then drag notes in List, Gallery or Grid, or use Move up / Move down.",
      },
      {
        title: "Page links",
        detail:
          "Addresses use the book and page title plus a short id; Secret pages show secret-… instead of the title. Old links still open.",
      },
      {
        title: "Share note (public link)",
        detail:
          "Share button in the note header: create a temporary read-only link (1 hour to 30 days, default 1 day) in Live or Snapshot mode, preview as visitor, regenerate or stop anytime. Hidden comments, sub-pages and private metadata are stripped; Secret pages cannot be shared. Manage all links in Data menu or Settings → Shared notes.",
      },
      {
        title: "Quick Reference View",
        detail:
          "Open any note in a Floating, Split Right, or Split Bottom read-only pane to compare while writing (drag/resize, Pin on by default, Minimize, Maximize, live updates). Open from the note header, note menu, block ⠿ menu, or text selection toolbar; closes automatically if a Secret note locks.",
      },
      {
        title: "Document Outline",
        detail:
          "Centered right-edge outline for H1–H6 headings: switch between Compact minimap, Floating (pinnable & resizable), and Docked Sidebar modes. Supports multi-line titles, expand/collapse groups, heading search, scroll spy, reading progress, and a compact mobile button.",
      },
      {
        title: "Save and sync",
        detail:
          "Auto Save keeps a local draft and syncs; Ctrl/⌘+S syncs now. Gray = synced.",
        keys: ["Mod+S"],
      },
      {
        title: "List, Gallery, Grid",
        detail:
          "Notes column ⋯ → View. Gallery and Grid show top-level pages as cards with their sub-page count; Gallery shows the cover, else the background. This device only.",
      },
      {
        title: "Page details",
        detail:
          "Note ⋯ or right-click → Details: created, last updated, size and character count.",
      },
      {
        title: "Page statistics",
        detail:
          "Status bar at the bottom of the editor: live word count, reading time, task progress and selection stats. Click it for the full breakdown (headings, paragraphs, links, images, tables, code blocks, lists, dividers, callouts, document and image sizes), Link and Image inspectors, and a + Sub-pages toggle. Computed locally and hidden while a Secret page is locked.",
      },
      {
        title: "Hide preview",
        detail:
          "Eye button in the note header: this note shows only its title and icon, with gray lines for the text. Data menu or Settings → Hide preview of all notes. This device only.",
      },
      {
        title: "Version history",
        detail:
          "History button in the note header: Auto and Manual versions on this device.",
      },
      {
        title: "Changed on another device",
        detail:
          "A dialog compares both versions (like git) and lets you keep either or both.",
      },
      {
        title: "Trash",
        detail:
          "Deleted notes stay in Trash until restored or deleted forever. Delete forever can be undone for a few seconds, and a copy stays on this device for 30 days: Trash → Deleted forever on this device → Restore.",
      },
    ],
  },
  {
    id: "appearance",
    title: "Appearance Studio",
    items: [
      {
        title: "Paper",
        detail: "Plain, Margin, Lined, Grid, Dotted, per note.",
      },
      {
        title: "Page width",
        detail: "Default, A5, A4, Letter, A3, Full, this device.",
      },
      {
        title: "Motion",
        detail:
          "Appearance Studio → Motion, or the theme button at the bottom of the Library (phones: Settings): Disabled, Minimal, Balanced or Expressive, speed, and how pages and books change. This device.",
      },
      {
        title: "Theme color",
        detail:
          "Appearance Studio → Visuals → Theme color, or the theme button at the bottom of the Library (phones: Settings): Default (Sage) or Custom color with presets or any color; intensity and surface tint. This device.",
      },
      {
        title: "Background…",
        detail:
          "Color or image around the page, for this note (synced) or all notes on this device; drag the preview and zoom to choose the part of the image; page opacity and background blur (this device).",
      },
      {
        title: "Cover",
        detail:
          "Add cover above the title (hover) or in this menu: an https image link. On the cover: Change, Reposition (drag and zoom, then Save) and Remove. Gallery cards show it.",
      },
      {
        title: "Fonts",
        detail:
          "Font (this note) and Font (all notes): system fonts and Google Fonts (Thai, English, Chinese, Korean, Japanese).",
      },
      { title: "Size", detail: "Small, Medium, Large for all notes." },
      {
        title: "Zoom",
        detail:
          "− 100% + in the note header: the whole page larger or smaller, 50–200%, this device.",
        desktop: true,
      },
      { title: "Code theme", detail: "Highlight.js themes, this device." },
      {
        title: "Right-click",
        detail: "Right-click the background around the page for the same menu.",
        desktop: true,
      },
    ],
  },
  {
    id: "data",
    title: "Data",
    items: [
      {
        title: "Reading, Editor and Source",
        detail:
          "The switch at the right of the bottom bar: Reading shows the page without editing, Editor is the usual page, Source shows the page as tags (every color, font, merged cell and column), read only, with Copy all, and Timeline shows dated lines on a time scale. Remembered per page on this device.",
      },
      {
        title: "Dates and Timeline",
        detail:
          "Put a date on a line with /date, @today or @tomorrow, or type 2026-12-27 (or 2026-12-27..2027-01-05) and a space; click the chip to change it. Timeline view shows every dated bullet or task as a bar: drag it to move, drag its ends to change start or end, click a line to jump to it.",
        type: "/date  @today",
      },
      {
        title: "Export this page",
        detail:
          "Page ⋯ menu or right-click: View Markdown source (read only, Copy all), Export Markdown (.md), Export HTML (.html, images inside the file) or Export plain text (.txt).",
      },
      {
        title: "Backup and selective restore",
        detail:
          "Data menu (or Settings on phones) → Export backup… / Restore backup…: export JSON (optional Trash, local Version History, encrypted Secret pages; works offline) and selectively restore via Tree View with Destination Book and Copy, Skip, or Overwrite options.",
      },
      {
        title: "Secret pages",
        detail:
          "Note ⋯ or right-click → Make secret: the title and text are encrypted before saving and open only with the master password. Data menu or Settings → Secret pages: password, recovery key, lock. Locks on reload and after 15 minutes idle.",
      },
    ],
  },
  {
    id: "keys",
    title: "Keyboard shortcuts",
    desktop: true,
    items: [
      { title: "Bold", detail: "", keys: ["Mod+B"] },
      { title: "Italic", detail: "", keys: ["Mod+I"] },
      { title: "Underline", detail: "", keys: ["Mod+U"] },
      { title: "Strikethrough", detail: "", keys: ["Mod+Shift+S"] },
      { title: "Inline code", detail: "", keys: ["Mod+E"] },
      { title: "Highlight", detail: "", keys: ["Mod+Shift+H"] },
      {
        title: "Superscript / subscript",
        detail: "",
        keys: ["Mod+.", "Mod+,"],
      },
      { title: "Keyboard key", detail: "", keys: ["Mod+Shift+K"] },
      {
        title: "Clear formatting",
        detail:
          "Removes bold, italic, colors, fonts and other inline styles from the selected text; links stay.",
        keys: ["Mod+\\"],
      },
      { title: "Checklist", detail: "", keys: ["Mod+Shift+9"] },
      { title: "Code block", detail: "", keys: ["Mod+Alt+C"] },
      { title: "Link", detail: "", keys: ["Mod+K"] },
      { title: "Find and replace", detail: "", keys: ["Mod+F"] },
      {
        title: "Focus mode",
        detail: "Shows only the page: the side columns and toolbars hide.",
        keys: ["Mod+Shift+F"],
      },
      { title: "Sync now", detail: "", keys: ["Mod+S"] },
      { title: "Paste as plain text", detail: "", keys: ["Mod+Shift+V"] },
      { title: "Copy as Markdown", detail: "", keys: ["Mod+Alt+Shift+C"] },
      { title: "Indent / outdent", detail: "", keys: ["Tab", "Shift+Tab"] },
      {
        title: "Fold / unfold line or block",
        detail: "",
        keys: ["Mod+Alt+[", "Mod+Alt+]"],
      },
      { title: "Focus on block", detail: "", keys: ["Mod+Shift+."] },
      { title: "Zoom in on block", detail: "", keys: ["Mod+Alt+Z"] },
      {
        title: "Collapse / expand all",
        detail: "",
        keys: ["Mod+Alt+Shift+[", "Mod+Alt+Shift+]"],
      },
      { title: "Accept suggestion", detail: "", keys: ["Tab"] },
    ],
  },
];

/** Greetings in the speech bubble by the Guide button; one at random per app open (D71). */
export const GREETINGS: { en: string; th: string }[] = [
  // Original
  { en: "Stuck again?", th: "ติดปัญหาอีกแล้วเหรอ?" },
  { en: "Skill issue?", th: "ฝีมือไม่ถึงเหรอ?" },
  { en: "Ctrl+Z your life?", th: "อยาก Undo ชีวิตไหม?" },
  { en: "Lost, aren't we?", th: "หลงทางแล้วสินะ?" },
  { en: "Work smarter, not harder.", th: "ใช้สมองหน่อย อย่าใช้แต่แรง" },

  // English
  {
    en: "Another note you'll never read?",
    th: "โน้ตอีกอันที่จดแล้วไม่กลับมาอ่านสินะ?",
  },
  { en: "Brain.exe has stopped working.", th: "สมอง.exe หยุดทำงานแล้ว" },
  { en: "Great plan. Now do it.", th: "แผนดีมาก ทีนี้ก็ลงมือทำสักที" },
  {
    en: "Productive procrastination?",
    th: "กำลังอู้งานอย่างมีประสิทธิภาพเหรอ?",
  },
  {
    en: "Your to-do list needs a to-do list.",
    th: "รายการสิ่งที่ต้องทำของคุณต้องมีรายการสิ่งที่ต้องทำอีกที",
  },
  {
    en: "Writing notes or writing excuses?",
    th: "กำลังเขียนโน้ตหรือเขียนข้ออ้าง?",
  },
  {
    en: "Still planning the planning phase?",
    th: "ยังวางแผนว่าจะวางแผนอยู่เหรอ?",
  },
  { en: "Even I have better memory.", th: "ขนาดฉันยังจำได้ดีกว่าคุณเลย" },
  { en: "404: Motivation not found.", th: "404: ไม่พบแรงจูงใจ" },
  { en: "Coffee won't fix everything.", th: "กาแฟไม่ได้แก้ได้ทุกปัญหานะ" },
  { en: "Have you tried thinking?", th: "ลองใช้ความคิดดูหรือยัง?" },
  {
    en: "Another brilliant unfinished idea.",
    th: "อีกหนึ่งไอเดียอัจฉริยะที่ทำไม่เสร็จ",
  },
  {
    en: "Ah yes, organized chaos.",
    th: "อ่า... ความวุ่นวายที่จัดหมวดหมู่แล้ว",
  },
  { en: "Less typing, more doing.", th: "พิมพ์ให้น้อยลง ทำให้มากขึ้น" },
  {
    en: "Future you is already disappointed.",
    th: "ตัวคุณในอนาคตผิดหวังแล้วนะ",
  },
  {
    en: "Is this a notebook or a graveyard of ideas?",
    th: "นี่สมุดโน้ตหรือสุสานไอเดีย?",
  },
  { en: "Your deadline says hi.", th: "เดดไลน์ฝากมาทักทาย" },
  {
    en: "All these notes and still no clue?",
    th: "จดตั้งเยอะ ยังไม่รู้อีกเหรอ?",
  },
  {
    en: "One more feature won't save you.",
    th: "เพิ่มอีกฟีเจอร์ก็ช่วยคุณไม่ได้หรอก",
  },
  {
    en: "I'm a slime, not your therapist.",
    th: "ฉันเป็นสไลม์ ไม่ใช่นักบำบัดของคุณ",
  },

  // Chinese
  { en: "又在假装努力？", th: "แกล้งทำเป็นขยันอีกแล้วเหรอ?" },
  { en: "脑子还没开机吗？", th: "สมองยังไม่ได้เปิดเครื่องเหรอ?" },
  { en: "计划很完美，行动呢？", th: "แผนสมบูรณ์แบบ แล้วการลงมือทำล่ะ?" },

  // Korean
  { en: "또 미루는 거예요?", th: "ผัดวันประกันพรุ่งอีกแล้วเหรอ?" },
  { en: "뇌도 업데이트가 필요해요.", th: "สมองก็ต้องอัปเดตเหมือนกันนะ" },
  {
    en: "계획만 보면 이미 성공했네요.",
    th: "ถ้าดูแค่แผน คุณประสบความสำเร็จไปแล้วนะ",
  },

  // Japanese
  { en: "また現実逃避ですか？", th: "หนีความจริงอีกแล้วเหรอ?" },
  { en: "やる気はまだロード中？", th: "แรงจูงใจยังโหลดไม่เสร็จเหรอ?" },
  { en: "メモより行動ですよ。", th: "ลงมือทำบ้าง ไม่ใช่เอาแต่จดนะ" },
];
