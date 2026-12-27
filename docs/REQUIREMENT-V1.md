# minotely

- A private, modern notebook web app for organizing books and notes, customizable paper styles, and seamless cross-device access.
- Private by Data Access — เว็บเปิด URL ได้ แต่บุคคลอื่นไม่มีสิทธิ์อ่านหรือเขียน Note จาก Firestore
- Auto Save ที่เชื่อถือได้ — มีสถานะ Saved on this device / Syncing / Synced / Offline / Error, sync หลังหยุดพิมพ์ 30 วินาที (อย่างน้อยทุก 5 นาที) และ Draft ในเครื่อง เพื่อไม่ให้ข้อความหายระหว่างพิมพ์หรือสลับอุปกรณ์
- Editor หลักเป็น WYSIWYG (What You See Is What You Get) ที่รองรับ Markdown Shortcuts แบบ Real-time (Rich Text อย่างเดียว ไม่มี Raw Markdown Mode, D102)
- UX/UI Modern สวย ทันสมัยและใช้งานง่าย

## Notebook Structure

My Library

- Development
  - Golang Notes
  - PostgreSQL Tips
  - Frontend Learning
- Personal
  - Daily Notes
  - Ideas
- Gaming
  - Minecraft Modpack

ความสัมพันธ์คือ `Library → Books → Notes` โดย Book หนึ่งเล่มมี Notes ได้ไม่จำกัดจำนวน (Book เลือก ICON และ สี ได้เหมือน ChatGPT in Web)

## Core Features

| Feature           | Requirement                                | Priority |
| ----------------- | ------------------------------------------ | -------- |
| Authentication    | GoogleSign-in (ทุกบัญชี, ข้อมูลแยกต่อคน)   | P0       |
| BookManagement    | Create,Rename,Delete,Color                 | P0       |
| NoteManagement    | Create,Edit,Delete,Move                    | P0       |
| Markdown          | Heading,List,Table,CodeBlock               | P0       |
| RichText          | Bold,Italic,Highlight,TextColor            | P0       |
| AutoSave          | บันทึกอัตโนมัติ                            | P0       |
| Search            | ค้นหาTitleและContent                       | P0       |
| Responsive        | Desktop,Tablet,Mobile                      | P0       |
| PaperStyles       | Plain,Margin,Lined,Grid,Dotted             | P1       |
| Pin/Favorite      | ปักหมุดNoteสำคัญ                           | P1       |
| Tags              | ติดTagให้Note                              | P1       |
| Sorting           | Updated,Created,A–Z,Custom                 | P1       |
| Import/Export     | Markdown,JSON                              | P1       |
| Trash             | กู้คืนNoteที่ลบ                            | P1       |
| OfflineMode       | อ่าน/แก้ไขเมื่อไม่มีอินเทอร์เน็ต           | P2       |
| VersionHistory    | ดูประวัติการแก้ไขNote (เก็บในเครื่อง, D42) | P2       |
| KeyboardShortcuts | ควบคุมEditorด้วยคีย์บอร์ด                  | P2       |

## UX/UI Design

![1793520500983](image/REQUIREMENT-V1/1793520500983.png)

Wireframe เพื่อแสดงโครงสร้าง ไม่ใช่ Final UI

Layout ตามขนาดหน้าจอ

- Desktop: 3 Columns — Books / Notes / Editor
- Tablet: Collapsible Books Sidebar + Notes + Editor
- Mobile: ใช้การนำทางทีละหน้าจอ Books → Notes → Editor โดยมีปุ่ม Back ชัดเจน

### Editor และ Paper Style

- Editor Type: Inline WYSIWYG (Rich Text อย่างเดียว)
- Editing: Always Editable
- Markdown: Live Formatting Shortcuts
- Storage: Tiptap JSON
- No Edit / Preview Toggle
- Markdown ใช้แค่ Paste, Import, Export และ Copy as Markdown; Export/Copy อาจไม่ครบ (สี, font, alignment) แต่ไม่แก้ข้อมูลต้นฉบับ

![1793520550973](image/REQUIREMENT-V1/1793520550973.png)

ให้ใช้ Paper Style เป็นพื้นหลังของ Editor เท่านั้น ไม่ต้องบังคับข้อความทุกบรรทัดให้ตรงกับเส้นกระดาษ เพราะ Rich Text ที่มี Heading, Code Block และ Table จะมีความสูงไม่เท่ากัน ยกเว้น Lined: ข้อความทุกบรรทัดวางบนเส้น โดยทุก Block สูงเป็นจำนวนเท่าของ 1 เส้น (2rem) (D40)

สำหรับ Motion ควรใช้เพียงการเปิดปิด Sidebar, สลับ Notes, เปลี่ยน Hover ของปุ่มเล็กน้อย ระยะเวลาประมาณ 150–250ms พร้อมรองรับ `prefers-reduced-motion`

## Recommended Tech Stack

| Category       | Technology             | เหตุผล                          |
| -------------- | ---------------------- | ------------------------------- |
| Frontend       | React+Vite+TypeScript  | เหมาะกับSPAและStaticHosting     |
| Styling        | TailwindCSSv4          | จัดการResponsiveและTheme        |
| UIComponents   | shadcn/ui+RadixUI      | ใช้งานสะดวกและปรับแต่งได้       |
| Editor         | Tiptap                 | RichTextEditorที่ปรับแต่งได้มาก |
| Animation      | Motion                 | TransitionและMicro-interaction  |
| Icons          | LucideReact            | Iconเรียบง่าย                   |
| Router         | ReactRouter            | จัดการหน้าและURL                |
| ServerState    | TanStackQuery          | จัดการFetchingและCache          |
| LocalState     | Zustand                | จัดการUIState                   |
| Authentication | FirebaseAuthentication | GoogleSign-in                   |
| Database       | CloudFirestore         | SyncNotesข้ามอุปกรณ์            |
| LocalCache     | IndexedDB/Dexie        | CacheและDraftในBrowser          |
| Deployment     | FirebaseHosting        | Deployเองด้วยFirebaseCLI        |

Package Manager: `pnpm`

## ใช้ Firebase, Firestore Data Structure

สำหรับ MVP ผมแนะนำโครงสร้างแบบนี้:

```
users/
  {uid}/
    preferences/
      settings
        fontFamily (sans | serif | mono, or a Google Font key — D68)
        fontSize (sm | md | lg)
        customStatuses (optional list, at most 20: { id, label, group, tone, description? } — D92)
        dividerDefault (optional map: the style for new dividers, same keys as a divider — D95)
        dividerPresets (optional list, at most 12: { id, name, divider } — D95)
      vault (Secret pages — D72; never deleted)
        version (1)
        salt (base64, PBKDF2-SHA256)
        iterations
        passwordWrap { iv, data } (data key wrapped by the master password key, AES-GCM)
        recoveryWrap { iv, data } (data key wrapped by the recovery key, AES-GCM)
        createdAt
        updatedAt
    books/
      {bookId}/
        publicId (optional 6-char `[a-z0-9]` short URL id, immutable once set — D93)
        name
        color (preset key or #rrggbb)
        icon
        order
        createdAt
        updatedAt
    notes/ (at most 300 live pages per book, including sub-pages — D91)
      {noteId}/
        publicId (optional 6-char `[a-z0-9]` short URL id, immutable once set — D93)
        bookId
        title
        icon (one emoji with any skin tone, `lucide:<name>:<color>` with a color key, or empty — D46, D87)
        parentId (parent note id in the same book; missing = top level — D49)
        content (Tiptap JSON string — D10)
        plainText
        tags
        status (optional: draft, planned, todo, in-progress, researching, in-review, on-hold, blocked, completed,
                verified, archived, or `custom:<id>`; missing = none — D89, D92)
        priority (optional: low, medium, high, urgent; missing = none — D89)
        isPinned
        isStarred (optional bool; in Starred — D88; missing = not starred)
        isLocked
        secret { iv, data } (Secret page — D72: title, content and plainText encrypted together with AES-GCM;
          the plain fields are then "", an empty doc and ""; missing = normal note)
        paperStyle
        background (optional map: color, imageUrl, opacity, brightness, and optional x, y (0–100), zoom (100–300);
                    missing = device default — D65, D83)
        cover (optional map: imageUrl (https), x, y (0–100), zoom (100–300); missing = no cover — D83)
        fontFamily (optional font key; missing = the font setting — D69)
        order
        createdAt
        updatedAt
        deletedAt
    images/
      {imageId}/ (an uploaded image — D76, D77; id = last segment of publicId; created once, never updated)
        publicId (Cloudinary public id)
        url (secure_url placed in the note, https://res.cloudinary.com/…)
        bytes
        width
        height
        noteId (note it was uploaded into)
        createdAt
        unusedSince (optional; set and cleared only by the cleanup — D78)
        deleteRequestedAt (optional; Delete in Images, the only field the app may update — D79)
    shares/
      {shareToken}/ (the owner's record of a public link — D96; created once per token — D112)
        noteId
        mode (live | snapshot)
        title (≤ 200, for the Shared notes list)
        expiresAt (at most 30 days ahead)
        createdAt
        updatedAt

sharedNotes/
  {shareToken}/ (public, sanitized copy of a shared note — D96; get by exact token while unexpired, never listed)
    title
    icon (optional)
    content (sanitized Tiptap JSON string: no hidden comments, sub-page lines, block ids or upload ids)
    paperStyle
    background (optional)
    cover (optional)
    fontFamily (optional)
    mode (live | snapshot)
    expiresAt
    createdAt
    updatedAt

shareTokens/
  {shareToken}/ (empty tombstone of every token ever published; never read or deleted — D112)
```

## Access & Routing

- Sign-in ได้ทุก Google Account แต่ละบัญชีอ่าน/เขียนได้เฉพาะข้อมูลของตัวเอง (`users/{uid}`) บังคับใน Firestore Security Rules
- Routing ใช้ `BrowserRouter` และ Firebase Hosting rewrite ทุก path ไปที่ `index.html` (URL ไม่มี `#`)

## Development Roadmap

รวม 6 Phase เดิมเป็น 4 Milestone รายละเอียดใน `docs/PLAN.md`

M1 — Foundation & Deploy (Phase 1 + Deploy จาก Phase 6)

Project setup, Theme (Light/Dark tokens), Responsive Layout, Sidebar, Routing, Firebase Authentication, Firebase Hosting (deploy เองด้วย `firebase deploy --only hosting`)

M2 — Core Notebook (Phase 2 + 3 + Sync จาก Phase 5)

Books & Notes CRUD, Firestore Sync, Security Rules (ทดสอบกับ Firebase Project จริง ไม่ใช้ Emulator/Mock), Sorting, Pinned Notes, Delete Confirmation, Tiptap (Markdown, Text Color, Highlight, Tables, Code Blocks), Auto Save, Sync Status, IndexedDB Drafts

M3 — Reading & Data (Phase 4 + ส่วนที่เหลือของ Phase 5)

Paper Styles, Typography, Search, Tags, Motion, Mobile Polish, Trash, Import/Export, Custom Sort

M4 — Hardening & Release (ส่วนที่เหลือของ Phase 6)

Performance, Accessibility, Security Rules Review, Release

Post-MVP (P2): Offline Mode, Version History, Keyboard Shortcuts
