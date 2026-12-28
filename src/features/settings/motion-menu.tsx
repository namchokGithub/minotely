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

/** "Motion ▸" submenu for the Library footer menu (D130). */
export function MotionMenuSub() {
  const motion = useMotionSettings();
  const off = motion.preset === "disabled";
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Sparkles /> Motion
        <span className="ml-auto pl-3 text-xs text-muted-foreground">
          {MOTION_PRESET_LABELS[motion.preset]}
        </span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="max-h-[70vh] min-w-48 overflow-y-auto">
        <Group
          label="Animations"
          value={motion.preset}
          options={MOTION_PRESETS}
          labels={MOTION_PRESET_LABELS}
          onChange={(value) => motion.setPreset(value as MotionPreset)}
        />
        <DropdownMenuSeparator />
        <Group
          label="Speed"
          value={motion.speed}
          options={MOTION_SPEEDS}
          labels={MOTION_SPEED_LABELS}
          disabled={off}
          onChange={(value) => motion.setSpeed(value as MotionSpeed)}
        />
        <DropdownMenuSeparator />
        <Group
          label="Page transition"
          value={motion.page}
          options={PAGE_TRANSITIONS}
          labels={PAGE_TRANSITION_LABELS}
          disabled={off}
          onChange={(value) => motion.setPage(value as PageTransition)}
        />
        <DropdownMenuSeparator />
        <Group
          label="Book transition"
          value={motion.book}
          options={BOOK_TRANSITIONS}
          labels={BOOK_TRANSITION_LABELS}
          disabled={off}
          onChange={(value) => motion.setBook(value as BookTransition)}
        />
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
  label: string;
  value: T;
  options: T[];
  labels: Record<T, string>;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <>
      <DropdownMenuLabel className="text-xs text-muted-foreground">
        {label}
      </DropdownMenuLabel>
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
