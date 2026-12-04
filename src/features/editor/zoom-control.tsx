import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useUiStore } from "@/stores/ui-store";
import { DEFAULT_ZOOM, nextZoom, toZoom, ZOOM_LEVELS } from "./page-zoom";

/** − 100% + in the note header (D81); 768px and up only. */
export function ZoomControl() {
  const zoom = toZoom(useUiStore((state) => state.pageZoom));
  const setZoom = useUiStore((state) => state.setPageZoom);
  return (
    <div className="hidden shrink-0 items-center md:flex">
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Zoom out"
        title="Zoom out"
        disabled={zoom === ZOOM_LEVELS[0]}
        onClick={() => setZoom(nextZoom(zoom, -1))}
      >
        <Minus />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="xs"
            className="w-12 justify-center tabular-nums"
            aria-label={`Zoom ${zoom}%`}
            title="Zoom"
          >
            {zoom}%
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto min-w-32">
          <DropdownMenuRadioGroup
            value={String(zoom)}
            onValueChange={(value) => setZoom(Number(value))}
          >
            {ZOOM_LEVELS.map((level) => (
              <DropdownMenuRadioItem key={level} value={String(level)}>
                {level}%
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={zoom === DEFAULT_ZOOM}
            onSelect={() => setZoom(DEFAULT_ZOOM)}
          >
            Reset to 100%
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Zoom in"
        title="Zoom in"
        disabled={zoom === ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
        onClick={() => setZoom(nextZoom(zoom, 1))}
      >
        <Plus />
      </Button>
    </div>
  );
}
