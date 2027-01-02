import { useState, type ReactNode } from "react";
import {
  BookText,
  ChevronRight,
  Download,
  EyeOff,
  Globe,
  Images,
  Settings2,
  Shield,
  Upload,
  X,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { openVault } from "@/features/vault/vault-request";
import { openImages } from "@/features/images/images-request";
import { openSharedNotes } from "@/features/share/shared-notes-request";
import { openSuggestionData } from "@/features/editor/suggestion-data-request";
import { useUiStore } from "@/stores/ui-store";
import { openExportBackup, openRestoreBackup } from "./backup-request";

/**
 * Workspace Settings Control Center: Data & Backup, Storage, Privacy & Security,
 * and Device Preferences. `side="right"` opens beside the collapsed Library rail;
 * the expanded dock opens upward.
 */
export function DataMenu({
  side = "top",
  align = "end",
}: {
  side?: "top" | "right";
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const previewHidden = useUiStore((state) => state.previewHidden);
  const setPreviewHidden = useUiStore((state) => state.setPreviewHidden);

  const launch = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Workspace settings"
          title="Workspace settings"
          className={cn(
            "text-muted-foreground hover:text-sidebar-foreground",
            open && "bg-brand-soft text-brand hover:bg-brand-soft",
          )}
        >
          <Settings2 />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        side={side}
        sideOffset={side === "right" ? 10 : 8}
        collisionPadding={12}
        className="w-[21rem] max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl p-0 shadow-lg ring-1 ring-border/80"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <Settings2 className="size-3.5" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold leading-tight text-foreground">
                Workspace Settings
              </div>
              <div className="truncate text-[11px] text-muted-foreground">
                Backup, storage, privacy &amp; device
              </div>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Close workspace settings"
            onClick={() => setOpen(false)}
          >
            <X />
          </Button>
        </div>

        {/* Scrollable sections */}
        <div className="max-h-[min(72vh,34rem)] space-y-3.5 overflow-y-auto p-3">
          <SettingsGroup title="Data & Backup">
            <SettingsRow
              icon={<Download className="size-4" aria-hidden />}
              label="Export backup"
              description="Download library, books & notes as JSON"
              onClick={() => launch(openExportBackup)}
            />
            <SettingsRow
              icon={<Upload className="size-4" aria-hidden />}
              label="Restore backup"
              description="Preview and selectively restore from file"
              onClick={() => launch(openRestoreBackup)}
            />
          </SettingsGroup>

          <SettingsGroup title="Storage">
            <SettingsRow
              icon={<Images className="size-4" aria-hidden />}
              label="Image manager"
              description="Inspect and clean up uploaded images"
              onClick={() => launch(openImages)}
            />
          </SettingsGroup>

          <SettingsGroup title="Privacy & Security">
            <SettingsRow
              icon={<Globe className="size-4" aria-hidden />}
              label="Shared notes"
              description="Manage active public share links"
              onClick={() => launch(openSharedNotes)}
            />
            <SettingsRow
              icon={<Shield className="size-4" aria-hidden />}
              label="Secret pages"
              description="Passphrase lock and client encryption"
              onClick={() => launch(() => void openVault())}
            />
          </SettingsGroup>

          <SettingsGroup title="Device Preferences" scope="This device">
            <SettingsRow
              icon={<BookText className="size-4" aria-hidden />}
              label="Suggestion data"
              description="Local dictionary for autocomplete hints"
              onClick={() => launch(openSuggestionData)}
            />
            <SettingsToggleRow
              icon={<EyeOff className="size-4" aria-hidden />}
              label="Hide note previews"
              description="Mask note snippets in lists and editor"
              checked={previewHidden}
              onCheckedChange={setPreviewHidden}
            />
          </SettingsGroup>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function SettingsGroup({
  title,
  scope,
  children,
}: {
  title: string;
  scope?: string;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
        <h3 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          {title}
        </h3>
        {scope && (
          <span className="text-[10px] text-muted-foreground/80">{scope}</span>
        )}
      </div>
      <div className="space-y-1 rounded-xl border border-border/60 bg-card/50 p-1">
        {children}
      </div>
    </section>
  );
}

function SettingsRow({
  icon,
  label,
  description,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors duration-(--motion-fast) hover:bg-muted/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground transition-colors duration-(--motion-fast) group-hover:bg-brand-soft group-hover:text-brand">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium text-foreground">
          {label}
        </span>
        <span className="block truncate text-[11px] text-muted-foreground">
          {description}
        </span>
      </span>
      <ChevronRight
        className="size-3.5 shrink-0 text-muted-foreground/60 transition-transform duration-(--motion-fast) group-hover:translate-x-0.5 group-hover:text-foreground"
        aria-hidden
      />
    </button>
  );
}

function SettingsToggleRow({
  icon,
  label,
  description,
  checked,
  onCheckedChange,
}: {
  icon: ReactNode;
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className="group flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors duration-(--motion-fast) hover:bg-muted/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors duration-(--motion-fast)",
          checked
            ? "bg-brand-soft text-brand"
            : "bg-muted/70 text-muted-foreground group-hover:text-foreground",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium text-foreground">
          {label}
        </span>
        <span className="block truncate text-[11px] text-muted-foreground">
          {description}
        </span>
      </span>
      <span
        aria-hidden
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent transition-colors duration-(--motion-fast)",
          checked ? "bg-brand" : "bg-muted-foreground/25",
        )}
      >
        <span
          className={cn(
            "pointer-events-none block size-4 rounded-full bg-background shadow-xs transition-transform duration-(--motion-fast)",
            checked ? "translate-x-4" : "translate-x-0.5",
          )}
        />
      </span>
    </button>
  );
}
