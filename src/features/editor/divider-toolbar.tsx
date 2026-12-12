import { useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ChevronDown,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HintTooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { getSelectedBlockPositions } from "./block-selection";
import {
  cleanDivider,
  DIVIDER_ALIGNS,
  DIVIDER_COLORS,
  DIVIDER_SPACINGS,
  DIVIDER_STYLES,
  DIVIDER_THICKNESSES,
  DIVIDER_WIDTHS,
  dividerValue,
  selectedDivider,
  updateDivider,
  type DividerField,
} from "./divider";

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

/**
 * Settings above a selected divider (D94): Style, Color, Size (thickness,
 * width, spacing), alignment and Reset. Changes apply to the line itself,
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
  const styleLabel =
    DIVIDER_STYLES.find((o) => o.value === style)?.label ?? "Solid";

  return (
    <BubbleMenu
      editor={editor}
      pluginKey="dividerToolbar"
      shouldShow={({ editor: e, state }) =>
        e.isEditable &&
        getSelectedBlockPositions(state).length === 0 &&
        selectedDivider(e as Editor) !== null
      }
      options={{
        placement: "top",
        offset: 8,
        flip: true,
        shift: { padding: 8 },
      }}
      className="motion-pop z-40 origin-bottom rounded-lg border bg-popover p-0.5 shadow-md"
    >
      {/* Same as the floating toolbar: a dropdown trigger cancels pointerdown,
          and the BubbleMenu only stays through the editor's blur after a
          mousedown on it. */}
      <div
        className="flex items-center gap-0.5"
        onPointerDownCapture={(event) =>
          event.currentTarget.dispatchEvent(
            new MouseEvent("mousedown", {
              bubbles: true,
              clientX: event.clientX,
              clientY: event.clientY,
            }),
          )
        }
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
                  <hr
                    aria-hidden="true"
                    data-divider-style={o.value}
                    className="divider-swatch m-0 ml-auto w-16"
                  />
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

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
      </div>
    </BubbleMenu>
  );
}
