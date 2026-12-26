# Rich Text First Editor Architecture

**ยกเลิก Raw Markdown Mode แล้วเปลี่ยนเป็น Rich Text First Editor อย่างเต็มตัว** โดยยังรักษาความสามารถในการใช้ Markdown Shortcuts, Import และ Export เอาไว้

เพราะทิศทางของ Minotely ตอนนี้เป็น **Personal Knowledge Workspace** คล้าย Notion มากกว่า Markdown Notebook แบบ Obsidian แล้ว การบังคับให้ทุก Feature รองรับการแปลงไปกลับระหว่าง Markdown และ Rich Text กลายเป็นข้อจำกัดในการพัฒนาระบบโดยไม่จำเป็น

# ปัญหาของ Architecture ปัจจุบัน

ปัญหาไม่ได้เกิดจาก Library ที่ใช้แปลง Markdown อย่างเดียว แต่เกิดจาก Markdown มาตรฐานไม่สามารถอธิบายโครงสร้าง Rich Text ที่ซับซ้อนได้ครบถ้วน

| Feature                  | Markdown มาตรฐาน  | Tiptap JSON |
| ------------------------ | ----------------- | ----------- |
| Heading / Bold / Italic  | รองรับ            | รองรับ      |
| Text Color               | ไม่รองรับ         | รองรับ      |
| Image Resize & Alignment | ไม่รองรับ         | รองรับ      |
| Inline Images            | จำกัด             | รองรับ      |
| Multi-column Layout      | ไม่รองรับ         | รองรับ      |
| Custom Divider           | ไม่รองรับ         | รองรับ      |
| Table Cell Color         | ไม่รองรับ         | รองรับ      |
| Merge Table Cells        | ไม่รองรับ         | รองรับ      |
| Custom Callout           | ต้องใช้ Extension | รองรับ      |
| Interactive Blocks       | ไม่รองรับ         | รองรับ      |
| Custom Node Attributes   | ไม่รองรับ         | รองรับ      |

# Architecture ใหม่ที่แนะนำ

ให้ Tiptap JSON เป็น Canonical Document Format เพียงรูปแบบเดียว ส่วน Markdown เป็นช่องทางนำเข้าและส่งออกข้อมูล ไม่ใช่รูปแบบหลักที่ใช้แก้ไข Document

# Markdown Feature อะไรควรเก็บไว้ อะไรควรเอาออก

| Feature                          | Decision |
| -------------------------------- | -------- |
| Raw Markdown Editor Mode         | Remove   |
| Toggle Markdown / Rich Text      | Remove   |
| Bidirectional Conversion         | Remove   |
| Markdown Keyboard Shortcuts      | Keep     |
| Paste Markdown                   | Keep     |
| Import`.md`                      | Keep     |
| Export`.md`                      | Keep     |
| Copy as Markdown                 | Keep     |
| View Markdown Source (Read-only) | Optional |
| Export HTML                      | Add      |
| Full JSON Backup                 | Keep     |

ยังสามารถพิมพ์ Markdown ได้ตามปกติ เช่น #, ##, ---, **bold**, - [ ] แล้วแปลงเป็น Rich Text ทันที

# Libraries และ Features ที่สามารถนำมาใช้ได้มากขึ้น

| Library / Technology                  | Feature                      |
| ------------------------------------- | ---------------------------- |
| `@tiptap/extension-table`             | Advanced Table, Merge Cells  |
| `@tiptap/extension-details`           | Toggle / Collapsible Blocks  |
| `@tiptap/extension-drag-handle-react` | Block Drag & Drop            |
| `@tiptap/extension-mathematics`       | Mathematical Expressions     |
| `@tiptap/extension-mention`           | Note References, Mentions    |
| `@tiptap/extension-unique-id`         | Stable Block IDs             |
| `@tiptap/suggestion`                  | Slash Commands, Autocomplete |
| `@tiptap/react`NodeView               | Custom Interactive Blocks    |
| `@xyflow/react`                       | Flowchart / Diagram Blocks   |
| `mermaid`                             | Technical Diagrams           |
| `katex`                               | Math Rendering               |
| `@excalidraw/excalidraw`              | Drawing / Whiteboard Blocks  |
| `recharts`                            | Chart Blocks                 |
| `lowlight`                            | Code Syntax Highlighting     |

# Features ที่น่าสนใจหลังยกเลิก Markdown Mode

**Advanced Block System**

Custom Blocks, Nested Blocks, Drag & Drop, Block References, Toggle Blocks

**Advanced Tables**

Cell Styling, Merge Cells, Column Resize, Sorting, Table Templates

**Interactive Content**

Flowcharts, Diagrams, Mind Maps, Charts, Mathematical Expressions

**Rich Document Styling**

Custom Dividers, Flexible Columns, Image Layouts, Callouts, Text Effects

**Connected Knowledge**

Backlinks, Internal Note Links, Block Links, Embedded Notes, Link Preview

---

# สถานะการทำ: ปิดแล้ว (2026-12-27)

งาน Rich Text First ปิดที่ D102–D109 รายการที่ยังไม่ทำอยู่ใน Backlog ท้ายไฟล์ จะเปิดเป็นงานใหม่ทีละเรื่อง

## ✅ ทำแล้ว

| รายการ                                           | ผล                                                                                                                    |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Tiptap JSON เป็น Canonical Format                | เป็นอยู่แล้วตั้งแต่ D10 ไม่ต้องแก้ ไม่มี Data Migration                                                               |
| Raw Markdown Editor Mode                         | Removed: ปุ่ม Markdown / Rich text, textarea และ Page Statistics ของ Raw mode (`editor-panel.tsx`, `page-stats*.ts`)  |
| Toggle Markdown / Rich Text                      | Removed พร้อมข้างบน                                                                                                   |
| Bidirectional Conversion                         | Removed ฝั่ง Editor; `keepStyles` เก็บไว้ให้ Conflict Dialog (D58) ใช้เทียบสไตล์                                      |
| นโยบาย Markdown แบบ Lossy                        | บันทึกเป็น D102: Node ใหม่ไม่ต้องรองรับ Round-trip, Export/Copy อาจไม่ครบแต่ไม่แตะข้อมูลต้นฉบับ                       |
| เอกสาร                                           | อัปเดต `AGENTS.md`, `REQUIREMENT-V1.md`, `README.md`, `PROGRESS.md` (M6.3 ปิด), D1/D34/D73 ชี้ไป D102                 |
| Export HTML                                      | D104: ไฟล์ `.html` เดียว มี CSS ในตัว ฝังรูปเป็น base64 (ไม่โหลด Cloudinary ซ้ำ), จาก T menu, คลิกขวา และเมนูแถว note |
| View Markdown Source                             | D105: dialog อ่านอย่างเดียวจาก T menu และคลิกขวา แสดงแบบเดียวกับ Export `.md` มีปุ่ม Copy all                         |
| Math (`@tiptap/extension-mathematics` + `katex`) | D106: สมการ inline / block, dialog แก้พร้อม preview, `/` Equation                                                     |
| Mermaid (`mermaid`)                              | D107: code block ภาษา mermaid แสดงภาพใต้ code, ซ่อน code ได้ (เก็บในเครื่อง), Export HTML มีภาพ                       |
| Mention (`@tiptap/extension-mention`)            | D108: `@` ลิงก์ไปยัง note อื่น ชื่อสด, Deleted / Secret page, หน้าแชร์เป็นข้อความ                                     |
| Toggle (`@tiptap/extension-details`)             | D109: Toggle block, สถานะเปิด/ปิดเก็บในเครื่อง ไม่ save/sync                                                          |

## ✅ มีอยู่แล้ว (Keep ไม่ต้องทำเพิ่ม)

- Markdown Keyboard Shortcuts
- Paste Markdown
- Import `.md` / Export `.md`
- Copy as Markdown
- Full JSON Backup (Lossless, D100)
- Libraries ที่ติดตั้งแล้ว: `@tiptap/extension-table`, `@tiptap/extension-unique-id`, `@tiptap/suggestion`, `lowlight` (ผ่าน code-block-lowlight)

## ⏸ ยังไม่ทำ (ตัดสินใจแยกทีละเรื่อง)

| รายการ                  | เหตุผล                                                                                                                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Document Schema Version | ยังไม่มีการเปลี่ยน Schema แบบ Breaking; เพิ่มเมื่อมี Migration จริงครั้งแรก (ต้องแก้ types, rules, backup, REQUIREMENT)                                                                 |
| Libraries ที่เหลือ      | `recharts`, `@xyflow/react`, `@excalidraw/excalidraw`: หนักและต้องออกแบบที่เก็บข้อมูลแยกจาก note (Firestore 1 MB ต่อ document); `extension-drag-handle-react`: ข้าม มี ⠿ อยู่แล้ว (D48) |

## Backlog: Features หลังยกเลิก Markdown Mode (สำรวจ 2026-12-27)

✅ มีแล้ว · 🟡 บางส่วน · ❌ ยังไม่มี

| กลุ่ม                 | ฟีเจอร์                  | สถานะ                                                                    |
| --------------------- | ------------------------ | ------------------------------------------------------------------------ |
| Advanced Block System | Custom Blocks            | ✅ callout, columns, divider, page link, สมการ, toggle                   |
|                       | Nested Blocks            | ✅ ใน callout, columns, toggle                                           |
|                       | Drag & Drop              | ✅ ⠿ (D48)                                                               |
|                       | Block References         | 🟡 มี Copy link to block (D48) แต่ยังดึงเนื้อหา block มาแสดงไม่ได้       |
|                       | Toggle Blocks            | ✅ D109                                                                  |
| Advanced Tables       | Cell Styling             | ✅ สีพื้น cell, header row/column (D110)                                 |
|                       | Merge Cells              | ❌ Tiptap มีคำสั่งแล้ว ขาดปุ่ม                                           |
|                       | Column Resize            | ❌ `Table.configure({ resizable: false })`                               |
|                       | Sorting                  | ✅ D110                                                                  |
|                       | Table Templates          | ⛔ ตัดออก (D110)                                                         |
| Interactive Content   | Flowcharts               | ✅ Mermaid (D107)                                                        |
|                       | Diagrams                 | ✅ Mermaid                                                               |
|                       | Mind Maps                | ✅ Mermaid `mindmap`                                                     |
|                       | Charts                   | 🟡 Mermaid `pie` / `xychart`; ยังไม่มี chart block ที่กรอกข้อมูลแบบตาราง |
|                       | Mathematical Expressions | ✅ D106                                                                  |
| Rich Document Styling | Custom Dividers          | ✅ D94                                                                   |
|                       | Flexible Columns         | 🟡 2–4 คอลัมน์กว้างเท่ากัน ปรับความกว้างไม่ได้                           |
|                       | Image Layouts            | ✅ block / inline, align, resize, side by side                           |
|                       | Callouts                 | ✅ รวม GitHub alert                                                      |
|                       | Text Effects             | ✅ สี, highlight, font, sub/sup, kbd                                     |
| Connected Knowledge   | Backlinks                | ❌                                                                       |
|                       | Internal Note Links      | ✅ `@` (D108), sub-page (D50)                                            |
|                       | Block Links              | ✅ D48                                                                   |
|                       | Embedded Notes           | ❌ ต้องคิดเรื่อง Secret, ลิงก์วน, หน้าแชร์                               |
|                       | Link Preview             | 🟡 มี favicon (D87); การ์ด preview ติด CORS ต้องมี server                |

ลำดับที่แนะนำเมื่อกลับมาทำ: (1) Table: Merge Cells, สีพื้น cell, Column Resize (2) Backlinks (3) Flexible Columns
