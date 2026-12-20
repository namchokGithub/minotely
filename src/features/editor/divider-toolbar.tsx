import { useRef, useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { editorFocusScope } from "./bubble-focus";
import { BubbleMenu } from "@tiptap/react/menus";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bookmark,
  BookmarkPlus,
  Check,
  ChevronDown,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Type,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { HintTooltip } from "@/components/ui/tooltip";
import { useUid } from "@/features/auth/auth-context";
import {
  updateSettings,
  useSettings,
  type Settings,
} from "@/features/settings/api";
import { reportWriteError } from "@/lib/firestore-error";
import { cn } from "@/lib/utils";
import { getSelectedBlockPositions } from "./block-selection";
import { selectedDivider, updateDivider } from "./divider";
import {
  cleanDivider,
  DIVIDER_ALIGNS,
  DIVIDER_COLORS,
  DIVIDER_SPACINGS,
  DIVIDER_STYLES,
  DIVIDER_THICKNESSES,
  DIVIDER_TEXT_MAX,
  DIVIDER_PRESET_NAME_MAX,
  DIVIDER_WIDTHS,
  dividerValue,
  makeDividerPresetId,
  MAX_DIVIDER_PRESETS,
  ornamentOf,
  sameDivider,
  toDividerPresets,
  type Divider,
  type DividerField,
  type DividerPreset,
} from "./divider-model";
import { IconPickerPanel } from "./note-icon-picker";

const ALIGN_ICON = {
  left: AlignLeft,
  center: AlignCenter,
  right: AlignRight,
} as const;

/** A small color dot; the color comes from the `data-divider-color` CSS. */
function ColorDot({ color }: { color: string }) {
  return (
    <span
      data-divider-color={color}
      className="size-3 shrink-0 rounded-full border border-foreground/10 bg-(--divider-color)"
    />
  );
}

/** Style menu preview for Decorative and Labeled: line, mark, line. */
function OrnamentSwatch({ mark }: { mark: string }) {
  return (
    <span
      aria-hidden="true"
      className="ml-auto flex w-16 items-center gap-1 text-[0.625rem] leading-none text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border"
    >
      {mark}
    </span>
  );
}

/** Menu preview of a divider: its line, or line, mark, line for ornaments. */
function DividerSwatch({ divider }: { divider: Divider }) {
  const ornament = ornamentOf(divider);
  if (ornament) {
    return (
      <OrnamentSwatch
        mark={ornament.kind === "decorative" ? ornament.text : "Aa"}
      />
    );
  }
  return (
    <hr
      aria-hidden="true"
      data-divider-style={divider.style}
      data-divider-color={divider.color}
      data-divider-thickness={divider.thickness}
      className="divider-swatch m-0 ml-auto w-16 shrink-0"
    />
  );
}

/**
 * A popover opened from the toolbar returns focus to the editor (the divider
 * stays selected), unless it closed because the user clicked outside the
 * editor and its toolbar.
 */
function useReturnFocus(editor: Editor) {
  const elsewhere = useRef(false);
  return {
    onInteractOutside: (event: Event) => {
      const area = editor.view.dom.parentElement;
      elsewhere.current = !area?.contains(event.target as Node);
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      if (!elsewhere.current) editor.view.focus();
      elsewhere.current = false;
    },
  };
}

/** Decorative: the symbol in the middle, picked from the emoji panel. */
function SymbolPicker({
  editor,
  symbol,
  onPick,
}: {
  editor: Editor;
  symbol: string;
  onPick: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const returnFocus = useReturnFocus(editor);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <HintTooltip label="Symbol" side="top">
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Symbol"
            className="max-w-24 px-2"
          >
            <span className="truncate text-base leading-none">{symbol}</span>
          </Button>
        </PopoverTrigger>
      </HintTooltip>
      <PopoverContent
        className="flex w-[22rem] max-w-[calc(100vw-1rem)] flex-col"
        // The filter field takes focus instead (fine pointers only).
        onOpenAutoFocus={(event) => event.preventDefault()}
        {...returnFocus}
      >
        <IconPickerPanel
          icon={symbol}
          emojiOnly
          onPick={(next) => {
            setOpen(false);
            onPick(next);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/**
 * Labeled: the text in the middle. Applies on Enter or when the popover
 * closes; Escape closes without applying.
 */
function LabelEditor({
  editor,
  label,
  onApply,
}: {
  editor: Editor;
  label: string;
  onApply: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(label);
  const cancelled = useRef(false);
  const returnFocus = useReturnFocus(editor);
  const change = (next: boolean) => {
    if (next) {
      setDraft(label);
      cancelled.current = false;
    } else if (!cancelled.current) {
      onApply(draft);
    }
    setOpen(next);
  };
  return (
    <Popover open={open} onOpenChange={change}>
      <HintTooltip label="Edit label" side="top">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Edit label">
            <Type />
          </Button>
        </PopoverTrigger>
      </HintTooltip>
      <PopoverContent
        className="w-60 p-2"
        onEscapeKeyDown={() => {
          cancelled.current = true;
        }}
        {...returnFocus}
      >
        <Input
          value={draft}
          maxLength={DIVIDER_TEXT_MAX}
          placeholder="Section"
          aria-label="Divider label"
          className="h-8"
          onChange={(event) => setDraft(event.target.value)}
          onFocus={(event) => event.currentTarget.select()}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              change(false);
            }
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/**
 * Presets and the default for new dividers (D95), both synced in the
 * account's settings. A preset replaces the whole style of the divider.
 * "Save as preset…" names it in a popover that opens once the menu has
 * closed, so the menu's focus handling never takes focus from the field.
 */
function DividerPresets({
  editor,
  divider,
}: {
  editor: Editor;
  divider: Divider | null;
}) {
  const uid = useUid();
  const { dividerDefault, dividerPresets } = useSettings();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const nameNext = useRef(false);
  const returnFocus = useReturnFocus(editor);

  const save = (patch: Partial<Settings>, action: string) =>
    updateSettings(uid, patch).catch((error: unknown) =>
      reportWriteError(action, error),
    );
  const apply = (preset: DividerPreset) => {
    const selected = selectedDivider(editor);
    if (selected) updateDivider(editor, selected.pos, preset.divider, true);
  };
  const savePreset = () => {
    // Cleaned like a stored list: an empty name or a plain divider is dropped.
    const next = toDividerPresets([
      ...dividerPresets,
      { id: makeDividerPresetId(), name, divider },
    ]);
    if (next.length === dividerPresets.length) return;
    setNaming(false);
    void save({ dividerPresets: next }, "Save divider preset");
  };
  const atLimit = dividerPresets.length >= MAX_DIVIDER_PRESETS;
  const isDefault = sameDivider(divider, dividerDefault);

  return (
    <Popover open={naming} onOpenChange={setNaming}>
      <PopoverAnchor className="flex">
        <DropdownMenu>
          <HintTooltip label="Presets" side="top">
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Presets">
                <Bookmark />
              </Button>
            </DropdownMenuTrigger>
          </HintTooltip>
          <DropdownMenuContent
            align="end"
            className="w-64"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (nameNext.current) {
                nameNext.current = false;
                setName("");
                setNaming(true);
              } else {
                editor.view.focus();
              }
            }}
          >
            <DropdownMenuLabel>Presets</DropdownMenuLabel>
            {dividerPresets.length === 0 && (
              <p className="px-1.5 py-1 text-xs text-muted-foreground">
                No saved presets yet.
              </p>
            )}
            {dividerPresets.map((preset) => (
              <DropdownMenuItem key={preset.id} onSelect={() => apply(preset)}>
                <span className="truncate">{preset.name}</span>
                <DividerSwatch divider={preset.divider} />
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem
              disabled={divider === null || atLimit}
              onSelect={() => {
                nameNext.current = true;
              }}
            >
              <BookmarkPlus />
              {atLimit
                ? `Up to ${MAX_DIVIDER_PRESETS} presets`
                : "Save as preset…"}
            </DropdownMenuItem>
            {dividerPresets.length > 0 && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Trash2 />
                  Delete a preset
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-48">
                  {dividerPresets.map((preset) => (
                    <DropdownMenuItem
                      key={preset.id}
                      variant="destructive"
                      onSelect={() =>
                        void save(
                          {
                            dividerPresets: dividerPresets.filter(
                              (p) => p.id !== preset.id,
                            ),
                          },
                          "Delete divider preset",
                        )
                      }
                    >
                      <span className="truncate">{preset.name}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={isDefault}
              onSelect={() =>
                void save(
                  { dividerDefault: divider },
                  "Set default divider style",
                )
              }
            >
              {isDefault && <Check />}
              {isDefault
                ? "Default for new dividers"
                : "Use as default for new dividers"}
            </DropdownMenuItem>
            {dividerDefault && (
              <DropdownMenuItem
                onSelect={() =>
                  void save(
                    { dividerDefault: null },
                    "Clear default divider style",
                  )
                }
              >
                Clear default
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </PopoverAnchor>
      <PopoverContent align="end" className="w-60 p-2" {...returnFocus}>
        <Input
          value={name}
          maxLength={DIVIDER_PRESET_NAME_MAX}
          placeholder="Preset name"
          aria-label="Preset name"
          className="h-8"
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              savePreset();
            }
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/**
 * Settings above a selected divider (D94): Style, Color, Size (thickness,
 * width, spacing), alignment and Reset; Decorative and Labeled add their
 * symbol or label; Presets (D95) last. Changes apply to the line itself,
 * which is the live preview.
 */
export function DividerToolbar({ editor }: { editor: Editor }) {
  const divider = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const selected = selectedDivider(e);
      return selected ? cleanDivider(selected.node.attrs.divider) : null;
    },
  });

  const set = (field: DividerField, value: string) => {
    const selected = selectedDivider(editor);
    if (selected) updateDivider(editor, selected.pos, { [field]: value });
  };
  const setText = (text: string) => {
    const selected = selectedDivider(editor);
    if (selected) updateDivider(editor, selected.pos, { text });
  };
  const reset = () => {
    const selected = selectedDivider(editor);
    if (selected) updateDivider(editor, selected.pos, null);
  };
  // Back to the editor (the divider stays selected) instead of the trigger.
  const refocus = (event: Event) => {
    event.preventDefault();
    editor.view.focus();
  };

  const style = dividerValue(divider, "style");
  const color = dividerValue(divider, "color");
  const width = dividerValue(divider, "width");
  const ornament = ornamentOf(divider);
  const styleLabel =
    DIVIDER_STYLES.find((o) => o.value === style)?.label ?? "Solid";

  return (
    <BubbleMenu
      editor={editor}
      pluginKey="dividerToolbar"
      shouldShow={({ editor: e, state }) =>
        e.isEditable &&
        editorFocusScope(e.view) &&
        getSelectedBlockPositions(state).length === 0 &&
        selectedDivider(e as Editor) !== null
      }
      options={{
        placement: "top",
        offset: 8,
        flip: true,
        shift: { padding: 8 },
      }}
      className="editor-bubble motion-pop z-40 origin-bottom rounded-lg border bg-popover p-0.5 shadow-md"
    >
      {/* Same as the floating toolbar: a dropdown trigger cancels pointerdown,
          and the BubbleMenu only stays through the editor's blur after a
          mousedown on it. Pointerdowns inside a portaled popover also reach
          this handler (React tree) and are skipped: the editor has no focus
          to lose there. */}
      <div
        className="flex items-center gap-0.5"
        onPointerDownCapture={(event) => {
          if (!event.currentTarget.contains(event.target as Node)) return;
          event.currentTarget.dispatchEvent(
            new MouseEvent("mousedown", {
              bubbles: true,
              clientX: event.clientX,
              clientY: event.clientY,
            }),
          );
        }}
      >
        <DropdownMenu>
          <HintTooltip label="Line style" side="top">
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" aria-label="Line style">
                {styleLabel}
                <ChevronDown className="opacity-60" />
              </Button>
            </DropdownMenuTrigger>
          </HintTooltip>
          <DropdownMenuContent
            align="start"
            className="w-48"
            onCloseAutoFocus={refocus}
          >
            <DropdownMenuRadioGroup
              value={style}
              onValueChange={(v) => set("style", v)}
            >
              {DIVIDER_STYLES.map((o) => (
                <DropdownMenuRadioItem key={o.value} value={o.value}>
                  {o.label}
                  <DividerSwatch divider={{ style: o.value }} />
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        {ornament?.kind === "decorative" && (
          <SymbolPicker
            editor={editor}
            symbol={ornament.text}
            onPick={setText}
          />
        )}
        {ornament?.kind === "labeled" && (
          <LabelEditor
            editor={editor}
            label={divider?.text ?? ""}
            onApply={setText}
          />
        )}

        <DropdownMenu>
          <HintTooltip label="Line color" side="top">
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Line color">
                <ColorDot color={color} />
              </Button>
            </DropdownMenuTrigger>
          </HintTooltip>
          <DropdownMenuContent
            align="start"
            className="w-40"
            onCloseAutoFocus={refocus}
          >
            <DropdownMenuRadioGroup
              value={color}
              onValueChange={(v) => set("color", v)}
            >
              {DIVIDER_COLORS.map((o) => (
                <DropdownMenuRadioItem key={o.value} value={o.value}>
                  <ColorDot color={o.value} />
                  {o.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <HintTooltip label="Size and spacing" side="top">
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Size and spacing"
              >
                <SlidersHorizontal />
              </Button>
            </DropdownMenuTrigger>
          </HintTooltip>
          <DropdownMenuContent
            align="start"
            className="w-44"
            onCloseAutoFocus={refocus}
          >
            {(
              [
                ["thickness", "Thickness", DIVIDER_THICKNESSES],
                ["width", "Width", DIVIDER_WIDTHS],
                ["spacing", "Spacing", DIVIDER_SPACINGS],
              ] as const
            ).map(([field, label, options], index) => (
              <div key={field}>
                {index > 0 && <DropdownMenuSeparator />}
                <DropdownMenuLabel>{label}</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={dividerValue(divider, field)}
                  onValueChange={(v) => set(field, v)}
                >
                  {options.map((o) => (
                    <DropdownMenuRadioItem key={o.value} value={o.value}>
                      {o.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </div>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {DIVIDER_ALIGNS.map(({ value, label }) => {
          const Icon = ALIGN_ICON[value as keyof typeof ALIGN_ICON];
          const active = dividerValue(divider, "align") === value;
          return (
            <HintTooltip key={value} label={label} side="top">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={label}
                aria-pressed={active}
                disabled={width === "full"}
                className={cn(active && "bg-muted text-foreground")}
                onClick={() => set("align", value)}
              >
                <Icon />
              </Button>
            </HintTooltip>
          );
        })}

        <HintTooltip label="Reset to default" side="top">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Reset to default"
            disabled={divider === null}
            onClick={reset}
          >
            <RotateCcw />
          </Button>
        </HintTooltip>

        <DividerPresets editor={editor} divider={divider} />
      </div>
    </BubbleMenu>
  );
}
