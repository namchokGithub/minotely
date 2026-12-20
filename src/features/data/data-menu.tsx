import {
  BookText,
  Download,
  Globe,
  Images,
  Settings2,
  Shield,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { openVault } from "@/features/vault/vault-request";
import { openImages } from "@/features/images/images-request";
import { openSharedNotes } from "@/features/share/shared-notes-request";
import { openSuggestionData } from "@/features/editor/suggestion-data-request";
import { useUiStore } from "@/stores/ui-store";
import { openExportBackup, openRestoreBackup } from "./backup-request";

/** Library-wide JSON backup, storage, suggestions, display, and security menu. */
/** `side="right"` opens it beside the collapsed Library rail (D44); the footer opens it upward. */
export function DataMenu({ side = "top" }: { side?: "top" | "right" }) {
  const previewHidden = useUiStore((state) => state.previewHidden);
  const setPreviewHidden = useUiStore((state) => state.setPreviewHidden);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Data and security"
          title="Data and security"
        >
          <Settings2 />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        side={side}
        // Room from the screen edge: the rail's gear sits near the bottom.
        sideOffset={side === "right" ? 8 : 4}
        collisionPadding={12}
        className="w-auto min-w-44"
      >
        <DropdownMenuLabel>Backup (JSON)</DropdownMenuLabel>
        <DropdownMenuItem onSelect={openExportBackup}>
          <Download /> Export backup…
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={openRestoreBackup}>
          <Upload /> Restore backup…
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Storage</DropdownMenuLabel>
        <DropdownMenuItem onSelect={openImages}>
          <Images /> Images…
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Suggestions (this device)</DropdownMenuLabel>
        <DropdownMenuItem onSelect={openSuggestionData}>
          <BookText /> Suggestion data…
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Display (this device)</DropdownMenuLabel>
        <DropdownMenuCheckboxItem
          checked={previewHidden}
          onCheckedChange={(checked) => setPreviewHidden(checked === true)}
        >
          Hide preview of all notes
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Security</DropdownMenuLabel>
        <DropdownMenuItem onSelect={openSharedNotes}>
          <Globe /> Shared notes…
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void openVault()}>
          <Shield /> Secret pages…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
