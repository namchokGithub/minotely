import {
  Code,
  Eye,
  EyeOff,
  FileCode,
  FileDown,
  FileText,
  Maximize2,
  MoreHorizontal,
  PictureInPicture2,
  Pin,
  PinOff,
  Search,
  ZoomIn,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FOCUS_MODE_KEYS, shortcut } from "@/lib/shortcuts";
import { useUiStore } from "@/stores/ui-store";
import { toZoom, ZOOM_LEVELS } from "./page-zoom";

/**
 * Secondary page actions (D129): kept out of the header so it shows only
 * Star, Lock, History, Share, Appearance and this menu. Each keeps its shortcut.
 */
export function PageMoreMenu({
  isPinned,
  onTogglePin,
  onFind,
  findDisabled,
  previewHidden,
  previewLocked,
  onTogglePreview,
  referenceOpen,
  referenceDisabled,
  onToggleReference,
  onViewMarkdown,
  onExportMarkdown,
  onExportHtml,
  onExportText,
}: {
  isPinned: boolean;
  onTogglePin: () => void;
  onFind: () => void;
  findDisabled: boolean;
  previewHidden: boolean;
  /** Preview is off for all notes in Settings; turned back on there. */
  previewLocked: boolean;
  onTogglePreview: () => void;
  referenceOpen: boolean;
  referenceDisabled: boolean;
  onToggleReference: () => void;
  onViewMarkdown: () => void;
  onExportMarkdown: () => void;
  onExportHtml: () => void;
  onExportText: () => void;
}) {
  const zoom = toZoom(useUiStore((state) => state.pageZoom));
  const setZoom = useUiStore((state) => state.setPageZoom);
  const setFocusMode = useUiStore((state) => state.setFocusMode);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="shrink-0"
          aria-label="More page actions"
          title="More page actions"
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-52">
        <DropdownMenuItem disabled={findDisabled} onSelect={onFind}>
          <Search /> Find in note
          <DropdownMenuShortcut>{shortcut("Mod+F").label}</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onTogglePin}>
          {isPinned ? <PinOff /> : <Pin />} {isPinned ? "Unpin" : "Pin"}
          <DropdownMenuShortcut>
            {shortcut("Mod+Shift+P").label}
          </DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem disabled={previewLocked} onSelect={onTogglePreview}>
          {previewHidden ? <Eye /> : <EyeOff />}
          {previewLocked
            ? "Preview is off for all notes"
            : previewHidden
              ? "Show preview"
              : "Hide preview"}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={referenceDisabled}
          onSelect={onToggleReference}
        >
          <PictureInPicture2 />
          {referenceOpen ? "Close Reference View" : "Open in Reference View"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {/* Page zoom (D81): 768px and up; phones pinch. */}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="hidden md:flex">
            <ZoomIn /> Zoom: {zoom}%
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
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
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuItem
          className="hidden md:flex"
          onSelect={() => setFocusMode(true)}
        >
          <Maximize2 /> Focus mode
          <DropdownMenuShortcut>
            {shortcut(FOCUS_MODE_KEYS).label}
          </DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onViewMarkdown}>
          <Code /> View Markdown source
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <FileDown /> Export
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="min-w-44">
            <DropdownMenuItem onSelect={onExportMarkdown}>
              <FileDown /> Markdown (.md)
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onExportHtml}>
              <FileCode /> HTML (.html)
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onExportText}>
              <FileText /> Plain text (.txt)
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
