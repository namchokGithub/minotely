import type { ComponentProps } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Code2,
  Highlighter,
  Italic,
  Keyboard,
  Link2,
  ListTodo,
  MoreHorizontal,
  RemoveFormatting,
  TextQuote,
  Palette,
  Strikethrough,
  Subscript,
  Superscript,
  Table as TableIcon,
  Image as ImageIcon,
  Type,
  Underline,
} from "lucide-react";
import { clearFormatting } from "./clear-formatting";
import { requestFootnote } from "./footnote";
import { Button } from "@/components/ui/button";
import { HintTooltip } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { shortcut } from "@/lib/shortcuts";
import { HIGHLIGHT_COLORS, TEXT_COLORS } from "./extensions";
import { insertOrEditLink } from "./links";
import { insertImage } from "./image-upload";
import { TEXT_ALIGNS, type TextAlign } from "./text-align";
import {
  applyMarkToSelectedBlocks,
  applyTextAlignToSelectedBlocks,
  applyTextStyleToSelectedBlocks,
  blocksHaveMark,
  blocksTextAlign,
  blocksTextStyleAttr,
  getSelectedBlockPositions,
  turnSelectedBlocksInto,
} from "./block-selection";
import { BLOCK_TYPE_LIST } from "./block-types";
import {
  getColumnAlign,
  getTableInfoAtPos,
  insertTableHere,
  setColumnAlign,
} from "./table-actions";
import { Fragment } from "react";
import { FONT_GROUPS, isFontFamily } from "@/features/settings/fonts";

const ALIGN_ICON = { left: AlignLeft, center: AlignCenter, right: AlignRight };

export function EditorToolbar({
  editor,
  disabled = false,
  inline = false,
}: {
  editor: Editor;
  /** Locked note: every formatting control is off. */
  disabled?: boolean;
  /** The floating toolbar over a text selection (D48): text formatting only, no block controls. */
  inline?: boolean;
}) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const hasBlocks = getSelectedBlockPositions(e.state).length > 0;
      return {
        hasBlocks,
        bold: hasBlocks ? blocksHaveMark(e.state, "bold") : e.isActive("bold"),
        italic: hasBlocks
          ? blocksHaveMark(e.state, "italic")
          : e.isActive("italic"),
        underline: hasBlocks
          ? blocksHaveMark(e.state, "underline") ||
            blocksHaveMark(e.state, "inserted")
          : e.isActive("underline") || e.isActive("inserted"),
        strike: hasBlocks
          ? blocksHaveMark(e.state, "strike")
          : e.isActive("strike"),
        code: hasBlocks ? blocksHaveMark(e.state, "code") : e.isActive("code"),
        superscript: hasBlocks
          ? blocksHaveMark(e.state, "superscript")
          : e.isActive("superscript"),
        subscript: hasBlocks
          ? blocksHaveMark(e.state, "subscript")
          : e.isActive("subscript"),
        kbd: hasBlocks ? blocksHaveMark(e.state, "kbd") : e.isActive("kbd"),
        highlight: hasBlocks
          ? blocksHaveMark(e.state, "highlight")
          : e.isActive("highlight"),
        color: hasBlocks
          ? blocksTextStyleAttr(e.state, "color")
          : (e.getAttributes("textStyle").color as string | undefined),
        font: hasBlocks
          ? blocksTextStyleAttr(e.state, "font")
          : (e.getAttributes("textStyle").font as unknown),
        codeBlock: e.isActive("codeBlock"),
        table: e.isActive("table"),
        taskList: e.isActive("taskList"),
        link: e.isActive("link"),
        align: hasBlocks
          ? blocksTextAlign(e.state)
          : (() => {
              const tableInfo = getTableInfoAtPos(
                e.state.doc,
                e.state.selection.$from.pos,
              );
              if (tableInfo) {
                return getColumnAlign(tableInfo.tableNode, tableInfo.colIndex);
              }
              return (e.getAttributes("paragraph").textAlign ??
                e.getAttributes("heading").textAlign ??
                "left") as TextAlign;
            })(),
      };
    },
  });
  const chain = () => editor.chain().focus();
  const hasBlocks = () => getSelectedBlockPositions(editor.state).length > 0;
  const toggleUnderline = () => {
    if (hasBlocks()) {
      if (blocksHaveMark(editor.state, "inserted")) {
        applyMarkToSelectedBlocks(editor, "inserted", undefined, "unset");
      } else {
        applyMarkToSelectedBlocks(editor, "underline");
      }
      return;
    }
    // `<ins>` from GitHub Markdown is underline too: one button clears either.
    if (editor.isActive("inserted")) {
      chain().unsetMark("inserted").run();
    } else {
      chain().toggleUnderline().run();
    }
  };
  const toggleStrike = () =>
    hasBlocks()
      ? applyMarkToSelectedBlocks(editor, "strike")
      : chain().toggleStrike().run();
  const toggleInlineCode = () =>
    hasBlocks()
      ? applyMarkToSelectedBlocks(editor, "code")
      : chain().toggleCode().run();
  const toggleSuperscript = () =>
    hasBlocks()
      ? applyMarkToSelectedBlocks(editor, "superscript")
      : chain().toggleSuperscript().run();
  const toggleSubscript = () =>
    hasBlocks()
      ? applyMarkToSelectedBlocks(editor, "subscript")
      : chain().toggleSubscript().run();
  const toggleKbd = () =>
    hasBlocks()
      ? applyMarkToSelectedBlocks(editor, "kbd")
      : chain().toggleKbd().run();
  const moreActive =
    state.underline ||
    state.strike ||
    state.code ||
    state.kbd ||
    state.superscript ||
    state.subscript;

  return (
    <fieldset disabled={disabled} className="contents">
      <div
        role="group"
        aria-label="Formatting"
        className="flex w-max items-center gap-0.5"
      >
        <ToolButton
          label="Bold"
          keys="Mod+B"
          side={inline ? "top" : "bottom"}
          active={state.bold}
          onClick={() =>
            hasBlocks()
              ? applyMarkToSelectedBlocks(editor, "bold")
              : chain().toggleBold().run()
          }
        >
          <Bold />
        </ToolButton>
        <ToolButton
          label="Italic"
          keys="Mod+I"
          side={inline ? "top" : "bottom"}
          active={state.italic}
          onClick={() =>
            hasBlocks()
              ? applyMarkToSelectedBlocks(editor, "italic")
              : chain().toggleItalic().run()
          }
        >
          <Italic />
        </ToolButton>
        {/* Extra inline marks: direct buttons on top toolbar; compact menu at the end of floating toolbar. */}
        {!inline && (
          <>
            <ToolButton
              label="Underline"
              keys="Mod+U"
              active={state.underline}
              onClick={toggleUnderline}
            >
              <Underline />
            </ToolButton>
            <ToolButton
              label="Strikethrough"
              keys="Mod+Shift+S"
              active={state.strike}
              onClick={toggleStrike}
            >
              <Strikethrough />
            </ToolButton>
            <ToolButton
              label="Inline code"
              keys="Mod+E"
              active={state.code}
              onClick={toggleInlineCode}
            >
              <Code />
            </ToolButton>
            <ToolButton
              label="Superscript"
              keys="Mod+."
              active={state.superscript}
              onClick={toggleSuperscript}
            >
              <Superscript />
            </ToolButton>
            <ToolButton
              label="Subscript"
              keys="Mod+,"
              active={state.subscript}
              onClick={toggleSubscript}
            >
              <Subscript />
            </ToolButton>
            <ToolButton
              label="Keyboard key"
              keys="Mod+Shift+K"
              active={state.kbd}
              onClick={toggleKbd}
            >
              <Keyboard />
            </ToolButton>
            <ToolButton
              label="Clear formatting"
              keys="Mod+\\"
              active={false}
              onClick={() => clearFormatting(editor)}
            >
              <RemoveFormatting />
            </ToolButton>
          </>
        )}

        {!inline && <ToolbarSeparator />}
        {/* Font of the selected text (D69), in both toolbars. */}
        <DropdownMenu>
          <HintTooltip label="Text font" side={inline ? "top" : "bottom"}>
            <DropdownMenuTrigger asChild>
              <ToolButton
                menu
                label="Text font"
                active={isFontFamily(state.font)}
              >
                <Type />
              </ToolButton>
            </DropdownMenuTrigger>
          </HintTooltip>
          <DropdownMenuContent align="start" className="w-auto min-w-56">
            <DropdownMenuItem
              onSelect={() =>
                hasBlocks()
                  ? applyTextStyleToSelectedBlocks(editor, "font", null)
                  : chain().unsetTextFont().run()
              }
            >
              Default (note font)
              {!isFontFamily(state.font) && " ✓"}
            </DropdownMenuItem>
            {FONT_GROUPS.map((group) => (
              <Fragment key={group.label}>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
                {group.fonts.map((font) => (
                  <DropdownMenuItem
                    key={font.value}
                    onSelect={() =>
                      hasBlocks()
                        ? applyTextStyleToSelectedBlocks(
                            editor,
                            "font",
                            font.value,
                          )
                        : chain().setTextFont(font.value).run()
                    }
                  >
                    {font.label}
                    {state.font === font.value && " ✓"}
                  </DropdownMenuItem>
                ))}
              </Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <HintTooltip label="Text color" side={inline ? "top" : "bottom"}>
            <DropdownMenuTrigger asChild>
              <ToolButton menu label="Text color" active={Boolean(state.color)}>
                <Palette
                  style={state.color ? { color: state.color } : undefined}
                />
              </ToolButton>
            </DropdownMenuTrigger>
          </HintTooltip>
          <DropdownMenuContent align="start" className="w-auto min-w-44">
            {TEXT_COLORS.map((c) => (
              <DropdownMenuItem
                key={c.value}
                onSelect={() =>
                  hasBlocks()
                    ? applyTextStyleToSelectedBlocks(editor, "color", c.value)
                    : chain().setColor(c.value).run()
                }
              >
                <span
                  className="size-3 rounded-full"
                  style={{ background: c.value }}
                />
                {c.label}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() =>
                hasBlocks()
                  ? applyTextStyleToSelectedBlocks(editor, "color", null)
                  : chain().unsetColor().run()
              }
            >
              Default
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <HintTooltip
            label="Highlight"
            keys="Mod+Shift+H"
            side={inline ? "top" : "bottom"}
          >
            <DropdownMenuTrigger asChild>
              <ToolButton
                menu
                label="Highlight"
                keys="Mod+Shift+H"
                active={state.highlight}
              >
                <Highlighter />
              </ToolButton>
            </DropdownMenuTrigger>
          </HintTooltip>
          <DropdownMenuContent align="start" className="w-auto min-w-44">
            {HIGHLIGHT_COLORS.map((c) => (
              <DropdownMenuItem
                key={c.value}
                onSelect={() =>
                  hasBlocks()
                    ? applyMarkToSelectedBlocks(
                        editor,
                        "highlight",
                        { color: c.value },
                        "set",
                      )
                    : chain().setHighlight({ color: c.value }).run()
                }
              >
                <span
                  className="size-3 rounded-sm"
                  style={{ background: c.value }}
                />
                {c.label}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() =>
                hasBlocks()
                  ? applyMarkToSelectedBlocks(
                      editor,
                      "highlight",
                      undefined,
                      "unset",
                    )
                  : chain().unsetHighlight().run()
              }
            >
              None
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Text alignment (D67): in the top and the floating toolbar. */}
        <DropdownMenu>
          <HintTooltip label="Text alignment" side={inline ? "top" : "bottom"}>
            <DropdownMenuTrigger asChild>
              <ToolButton
                menu
                label="Text alignment"
                active={state.align !== "left"}
              >
                {(() => {
                  const Icon = ALIGN_ICON[state.align];
                  return <Icon />;
                })()}
              </ToolButton>
            </DropdownMenuTrigger>
          </HintTooltip>
          <DropdownMenuContent align="start" className="w-auto min-w-40">
            {TEXT_ALIGNS.map(({ value, label }) => {
              const Icon = ALIGN_ICON[value];
              return (
                <DropdownMenuItem
                  key={value}
                  onSelect={() => {
                    if (hasBlocks()) {
                      applyTextAlignToSelectedBlocks(editor, value);
                      return;
                    }
                    const tableInfo = getTableInfoAtPos(
                      editor.state.doc,
                      editor.state.selection.$from.pos,
                    );
                    if (tableInfo) {
                      setColumnAlign(
                        editor.view,
                        tableInfo.tablePos,
                        tableInfo.colIndex,
                        value,
                      );
                      return;
                    }
                    chain().setTextAlign(value).run();
                  }}
                >
                  <Icon /> {label}
                  {state.align === value && " ✓"}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        {!inline && <ToolbarSeparator />}
        {!inline && (
          <ToolButton
            label="Checklist"
            keys="Mod+Shift+9"
            active={state.taskList}
            onClick={() => {
              if (hasBlocks()) {
                const todo = BLOCK_TYPE_LIST.find((t) => t.id === "todo");
                if (todo) turnSelectedBlocksInto(editor, todo);
                return;
              }
              chain().toggleTaskList().run();
            }}
          >
            <ListTodo />
          </ToolButton>
        )}
        <ToolButton
          label="Link"
          keys="Mod+K"
          side={inline ? "top" : "bottom"}
          active={state.link}
          onClick={() => insertOrEditLink(editor)}
        >
          <Link2 />
        </ToolButton>
        {inline && (
          <DropdownMenu>
            <HintTooltip label="More formatting" side="top">
              <DropdownMenuTrigger asChild>
                <ToolButton menu label="More formatting" active={moreActive}>
                  <MoreHorizontal />
                </ToolButton>
              </DropdownMenuTrigger>
            </HintTooltip>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onSelect={toggleUnderline}>
                <Underline /> Underline{state.underline && " ✓"}
                <DropdownMenuShortcut>
                  {shortcut("Mod+U").label}
                </DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={toggleStrike}>
                <Strikethrough /> Strikethrough{state.strike && " ✓"}
                <DropdownMenuShortcut>
                  {shortcut("Mod+Shift+S").label}
                </DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={toggleInlineCode}>
                <Code /> Inline code{state.code && " ✓"}
                <DropdownMenuShortcut>
                  {shortcut("Mod+E").label}
                </DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={toggleKbd}>
                <Keyboard /> Keyboard key{state.kbd && " ✓"}
                <DropdownMenuShortcut>
                  {shortcut("Mod+Shift+K").label}
                </DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={toggleSuperscript}>
                <Superscript /> Superscript{state.superscript && " ✓"}
                <DropdownMenuShortcut>
                  {shortcut("Mod+.").label}
                </DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={toggleSubscript}>
                <Subscript /> Subscript{state.subscript && " ✓"}
                <DropdownMenuShortcut>
                  {shortcut("Mod+,").label}
                </DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => requestFootnote(editor)}>
                <TextQuote /> Add footnote
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => clearFormatting(editor)}>
                <RemoveFormatting /> Clear formatting
                <DropdownMenuShortcut>
                  {shortcut("Mod+\\").label}
                </DropdownMenuShortcut>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {!inline && <ToolbarSeparator />}
        {!inline && (
          <>
            <ToolButton
              label="Code block"
              keys="Mod+Alt+C"
              active={state.codeBlock}
              onClick={() => {
                if (hasBlocks()) {
                  const code = BLOCK_TYPE_LIST.find((t) => t.id === "code");
                  if (code) turnSelectedBlocksInto(editor, code);
                  return;
                }
                chain().toggleCodeBlock().run();
              }}
            >
              <Code2 />
            </ToolButton>

            <ToolButton
              label="Insert image"
              active={false}
              onClick={() => insertImage(editor, editor.state.selection.from)}
            >
              <ImageIcon />
            </ToolButton>

            <DropdownMenu>
              <HintTooltip label="Table" side="bottom">
                <DropdownMenuTrigger asChild>
                  <ToolButton menu label="Table" active={state.table}>
                    <TableIcon />
                  </ToolButton>
                </DropdownMenuTrigger>
              </HintTooltip>
              <DropdownMenuContent align="start" className="w-auto min-w-44">
                <DropdownMenuItem
                  onSelect={() => insertTableHere(chain()).run()}
                >
                  Insert table
                </DropdownMenuItem>
                {state.table && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => chain().addRowAfter().run()}
                    >
                      Add row
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => chain().addColumnAfter().run()}
                    >
                      Add column
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => chain().deleteRow().run()}
                    >
                      Delete row
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => chain().deleteColumn().run()}
                    >
                      Delete column
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => chain().deleteTable().run()}
                    >
                      Delete table
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
    </fieldset>
  );
}

/** Divides the top toolbar into Text, Style, Block and Insert groups (D129). */
function ToolbarSeparator() {
  return (
    <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-border" />
  );
}

function ToolButton({
  label,
  active,
  className,
  menu = false,
  keys,
  side = "bottom",
  ...props
}: ComponentProps<typeof Button> & {
  label: string;
  active: boolean;
  /** Opens a menu: no pressed state (tooltip wraps the DropdownMenuTrigger instead). */
  menu?: boolean;
  /** Keyboard shortcut, e.g. "Mod+B" (shown in the tooltip and aria-keyshortcuts). */
  keys?: string;
  side?: "top" | "bottom";
}) {
  const hint = keys ? shortcut(keys) : null;
  const button = (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      aria-keyshortcuts={hint?.aria}
      aria-pressed={menu ? undefined : active}
      className={cn(active && "bg-brand-soft text-foreground", className)}
      {...props}
    />
  );
  if (menu) return button;
  return (
    <HintTooltip label={label} keys={keys} side={side}>
      {button}
    </HintTooltip>
  );
}
