import type { ComponentProps } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Code2,
  Highlighter,
  Italic,
  Keyboard,
  Link2,
  ListTodo,
  Palette,
  Subscript,
  Superscript,
  Table as TableIcon,
  Image as ImageIcon,
  Type,
  Underline,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { shortcut } from "@/lib/shortcuts";
import { HIGHLIGHT_COLORS, TEXT_COLORS } from "./extensions";
import { insertOrEditLink } from "./links";
import { insertImage } from "./image-upload";
import { TEXT_ALIGNS, type TextAlign } from "./text-align";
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
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline") || e.isActive("inserted"),
      superscript: e.isActive("superscript"),
      subscript: e.isActive("subscript"),
      kbd: e.isActive("kbd"),
      highlight: e.isActive("highlight"),
      color: e.getAttributes("textStyle").color as string | undefined,
      font: e.getAttributes("textStyle").font as unknown,
      codeBlock: e.isActive("codeBlock"),
      table: e.isActive("table"),
      taskList: e.isActive("taskList"),
      link: e.isActive("link"),
      align: (e.getAttributes("paragraph").textAlign ??
        e.getAttributes("heading").textAlign ??
        "left") as TextAlign,
    }),
  });
  const chain = () => editor.chain().focus();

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
          active={state.bold}
          onClick={() => chain().toggleBold().run()}
        >
          <Bold />
        </ToolButton>
        <ToolButton
          label="Italic"
          keys="Mod+I"
          active={state.italic}
          onClick={() => chain().toggleItalic().run()}
        >
          <Italic />
        </ToolButton>
        {/* GitHub inline HTML (D64): top toolbar only; the floating one stays short. */}
        {!inline && (
          <>
            <ToolButton
              label="Underline"
              keys="Mod+U"
              active={state.underline}
              onClick={() =>
                // `<ins>` from GitHub Markdown is underline too: one button clears either.
                editor.isActive("inserted")
                  ? chain().unsetMark("inserted").run()
                  : chain().toggleUnderline().run()
              }
            >
              <Underline />
            </ToolButton>
            <ToolButton
              label="Superscript"
              keys="Mod+."
              active={state.superscript}
              onClick={() => chain().toggleSuperscript().run()}
            >
              <Superscript />
            </ToolButton>
            <ToolButton
              label="Subscript"
              keys="Mod+,"
              active={state.subscript}
              onClick={() => chain().toggleSubscript().run()}
            >
              <Subscript />
            </ToolButton>
            <ToolButton
              label="Keyboard key"
              keys="Mod+Shift+K"
              active={state.kbd}
              onClick={() => chain().toggleKbd().run()}
            >
              <Keyboard />
            </ToolButton>
          </>
        )}

        {/* Font of the selected text (D69), in both toolbars. */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <ToolButton
              menu
              label="Text font"
              active={isFontFamily(state.font)}
            >
              <Type />
            </ToolButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-auto min-w-56">
            <DropdownMenuItem onSelect={() => chain().unsetTextFont().run()}>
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
                    onSelect={() => chain().setTextFont(font.value).run()}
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
          <DropdownMenuTrigger asChild>
            <ToolButton menu label="Text color" active={Boolean(state.color)}>
              <Palette
                style={state.color ? { color: state.color } : undefined}
              />
            </ToolButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-auto min-w-44">
            {TEXT_COLORS.map((c) => (
              <DropdownMenuItem
                key={c.value}
                onSelect={() => chain().setColor(c.value).run()}
              >
                <span
                  className="size-3 rounded-full"
                  style={{ background: c.value }}
                />
                {c.label}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => chain().unsetColor().run()}>
              Default
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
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
          <DropdownMenuContent align="start" className="w-auto min-w-44">
            {HIGHLIGHT_COLORS.map((c) => (
              <DropdownMenuItem
                key={c.value}
                onSelect={() => chain().setHighlight({ color: c.value }).run()}
              >
                <span
                  className="size-3 rounded-sm"
                  style={{ background: c.value }}
                />
                {c.label}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => chain().unsetHighlight().run()}>
              None
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Text alignment (D67): in the top and the floating toolbar. */}
        <DropdownMenu>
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
          <DropdownMenuContent align="start" className="w-auto min-w-40">
            {TEXT_ALIGNS.map(({ value, label }) => {
              const Icon = ALIGN_ICON[value];
              return (
                <DropdownMenuItem
                  key={value}
                  onSelect={() => chain().setTextAlign(value).run()}
                >
                  <Icon /> {label}
                  {state.align === value && " ✓"}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        {!inline && (
          <ToolButton
            label="Checklist"
            keys="Mod+Shift+9"
            active={state.taskList}
            onClick={() => chain().toggleTaskList().run()}
          >
            <ListTodo />
          </ToolButton>
        )}
        <ToolButton
          label="Link"
          keys="Mod+K"
          active={state.link}
          onClick={() => insertOrEditLink(editor)}
        >
          <Link2 />
        </ToolButton>
        {!inline && (
          <>
            <ToolButton
              label="Code block"
              keys="Mod+Alt+C"
              active={state.codeBlock}
              onClick={() => chain().toggleCodeBlock().run()}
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
              <DropdownMenuTrigger asChild>
                <ToolButton menu label="Table" active={state.table}>
                  <TableIcon />
                </ToolButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-auto min-w-44">
                <DropdownMenuItem
                  onSelect={() =>
                    chain()
                      .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                      .run()
                  }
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

function ToolButton({
  label,
  active,
  className,
  menu = false,
  keys,
  ...props
}: ComponentProps<typeof Button> & {
  label: string;
  active: boolean;
  /** Opens a menu: no pressed state. */
  menu?: boolean;
  /** Keyboard shortcut, e.g. "Mod+B" (shown in the tooltip and aria-keyshortcuts). */
  keys?: string;
}) {
  const hint = keys ? shortcut(keys) : null;
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      aria-keyshortcuts={hint?.aria}
      title={hint ? `${label} (${hint.label})` : label}
      aria-pressed={menu ? undefined : active}
      className={cn(active && "bg-muted text-foreground", className)}
      {...props}
    />
  );
}
