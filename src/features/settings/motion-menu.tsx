import { Sparkles } from "lucide-react";
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import {
  BOOK_TRANSITIONS,
  MOTION_PRESETS,
  MOTION_SPEEDS,
  PAGE_TRANSITIONS,
  type BookTransition,
  type MotionPreset,
  type MotionSpeed,
  type PageTransition,
} from "@/lib/motion";
import {
  BOOK_TRANSITION_LABELS,
  MOTION_PRESET_LABELS,
  MOTION_SPEED_LABELS,
  PAGE_TRANSITION_LABELS,
  useMotionSettings,
} from "./motion-settings";

/**
 * "Motion ▸" submenu for the Library footer menu (D130): preset and speed
 * right inside, the two custom transitions one level deeper so the menu
 * stays short enough to see whole.
 */
export function MotionMenuSub() {
  const motion = useMotionSettings();
  const off = motion.preset === "disabled";
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Sparkles /> Motion
        <span className="ml-auto pl-3 text-xs text-muted-foreground">
          {MOTION_PRESET_LABELS[motion.preset]}
          {!off &&
            motion.speed !== "normal" &&
            ` · ${MOTION_SPEED_LABELS[motion.speed]}`}
        </span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="min-w-48">
        <Group
          label="Animations"
          value={motion.preset}
          options={MOTION_PRESETS}
          labels={MOTION_PRESET_LABELS}
          onChange={(value) => motion.setPreset(value as MotionPreset)}
        />
        <DropdownMenuSeparator />
        <Group
          label={off ? "Speed (animations off)" : "Speed"}
          value={motion.speed}
          options={MOTION_SPEEDS}
          labels={MOTION_SPEED_LABELS}
          disabled={off}
          onChange={(value) => motion.setSpeed(value as MotionSpeed)}
        />
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger
            disabled={off}
            className="data-disabled:opacity-50"
          >
            Page transition
            <span className="ml-auto pl-3 text-xs text-muted-foreground">
              {PAGE_TRANSITION_LABELS[motion.page]}
            </span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="min-w-44">
            <Group
              value={motion.page}
              options={PAGE_TRANSITIONS}
              labels={PAGE_TRANSITION_LABELS}
              onChange={(value) => motion.setPage(value as PageTransition)}
            />
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger
            disabled={off}
            className="data-disabled:opacity-50"
          >
            Book transition
            <span className="ml-auto pl-3 text-xs text-muted-foreground">
              {BOOK_TRANSITION_LABELS[motion.book]}
            </span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="min-w-44">
            <Group
              value={motion.book}
              options={BOOK_TRANSITIONS}
              labels={BOOK_TRANSITION_LABELS}
              onChange={(value) => motion.setBook(value as BookTransition)}
            />
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

function Group<T extends string>({
  label,
  value,
  options,
  labels,
  disabled,
  onChange,
}: {
  label?: string;
  value: T;
  options: T[];
  labels: Record<T, string>;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <>
      {label && (
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          {label}
        </DropdownMenuLabel>
      )}
      <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
        {options.map((option) => (
          <DropdownMenuRadioItem
            key={option}
            value={option}
            disabled={disabled}
            // Keep the menu open so several settings can be tried in a row.
            onSelect={(event) => event.preventDefault()}
          >
            {labels[option]}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}
