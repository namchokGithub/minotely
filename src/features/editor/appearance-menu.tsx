import { Fragment } from "react";
import { Code, FileCode, FileDown, FileText, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { dropdownKit, type MenuKit } from "@/components/menu-kit";
import { useUid } from "@/features/auth/auth-context";
import { setNoteFont, setNotePaperStyle } from "@/features/notes/api";
import { reportWriteError } from "@/lib/firestore-error";
import { withViewTransition } from "@/lib/motion";
import type { Note, PaperStyle } from "@/features/notes/types";
import {
  updateSettings,
  useSettings,
  type FontFamily,
  type FontSize,
} from "@/features/settings/api";
import {
  FONT_GROUPS,
  fontLabel,
  isFontFamily,
} from "@/features/settings/fonts";
import { useUiStore } from "@/stores/ui-store";
import { MotionMenuSub } from "@/features/settings/motion-menu";
import { ThemeColorMenuSub } from "@/features/settings/theme-color-menu";
import { PAGE_WIDTHS, type PageWidth } from "./page-width";
import { CODE_THEMES, toCodeTheme, type CodeTheme } from "./code-theme";
import { LINK_COLORS, toLinkColor, type LinkColor } from "./links";

const PAPER: Record<PaperStyle, string> = {
  plain: "Plain",
  margin: "Margin",
  lined: "Lined",
  grid: "Grid",
  dotted: "Dotted",
};
const SIZES: Record<FontSize, string> = {
  sm: "Small",
  md: "Medium",
  lg: "Large",
};

function logError(action: string) {
  return (error: unknown) => reportWriteError(action, error);
}

type AppearanceItemsProps = {
  kit: MenuKit;
  note: Note;
  /** "Background…" was chosen; the dialog opens once the menu has closed (D43). */
  onBackground: () => void;
  /** "Add cover…" or "Change cover…" was chosen (D83); asked once the menu has closed. */
  onCover: () => void;
  /** Downloads this page as Markdown, without its sub-pages. */
  onViewMarkdown: () => void;
  onExportMarkdown: () => void;
  onExportHtml: () => void;
  /** Downloads this page as plain text (.txt), without formatting. */
  onExportText: () => void;
};

/**
 * Paper style (per note), page width (this device, D45), typography (synced
 * setting for all notes) and the background around the page (this device, D43). One list for the header
 * button and the right-click menu on the background (D26).
 */
export function AppearanceItems({
  kit: k,
  note,
  onBackground,
  onCover,
  onViewMarkdown,
  onExportMarkdown,
  onExportHtml,
  onExportText,
}: AppearanceItemsProps) {
  const uid = useUid();
  const settings = useSettings();
  const pageWidth = useUiStore((state) => state.pageWidth);
  const setPageWidth = useUiStore((state) => state.setPageWidth);
  const codeTheme = toCodeTheme(useUiStore((state) => state.codeTheme));
  const setCodeTheme = useUiStore((state) => state.setCodeTheme);
  const linkColor = toLinkColor(useUiStore((state) => state.linkColor));
  const setLinkColor = useUiStore((state) => state.setLinkColor);

  return (
    <>
      <k.Label>Paper (this note)</k.Label>
      <k.RadioGroup
        value={note.paperStyle}
        onValueChange={(value) =>
          // Soft crossfade of the paper only; the text moves at once (D84).
          withViewTransition(
            () =>
              void setNotePaperStyle(uid, note.id, value as PaperStyle).catch(
                logError("Paper style"),
              ),
            {
              kind: "paper",
              settled: () => document.querySelector(`.paper-${value}`) !== null,
            },
          )
        }
      >
        {(Object.keys(PAPER) as PaperStyle[]).map((key) => (
          <k.RadioItem key={key} value={key}>
            {PAPER[key]}
          </k.RadioItem>
        ))}
      </k.RadioGroup>
      <k.Separator />
      <k.Label>Page width (this device)</k.Label>
      <k.RadioGroup
        value={pageWidth}
        onValueChange={(value) => setPageWidth(value as PageWidth)}
      >
        {(Object.keys(PAGE_WIDTHS) as PageWidth[]).map((key) => (
          <k.RadioItem key={key} value={key}>
            {PAGE_WIDTHS[key].label}
          </k.RadioItem>
        ))}
      </k.RadioGroup>
      <k.Separator />
      {/* This note's font (D69): Default follows the setting for all notes. */}
      <k.Sub>
        <k.SubTrigger>
          Font (this note):{" "}
          {note.fontFamily ? fontLabel(note.fontFamily) : "Default"}
        </k.SubTrigger>
        <k.SubContent>
          <k.RadioGroup
            value={note.fontFamily ?? "default"}
            onValueChange={(value) =>
              setNoteFont(
                uid,
                note.id,
                isFontFamily(value) ? value : null,
              ).catch(logError("Note font"))
            }
          >
            <k.RadioItem value="default">
              Default ({fontLabel(settings.fontFamily)})
            </k.RadioItem>
            {FONT_GROUPS.map((group) => (
              <Fragment key={group.label}>
                <k.Separator />
                <k.Label>{group.label}</k.Label>
                {group.fonts.map((font) => (
                  <k.RadioItem key={font.value} value={font.value}>
                    {font.label}
                  </k.RadioItem>
                ))}
              </Fragment>
            ))}
          </k.RadioGroup>
        </k.SubContent>
      </k.Sub>
      {/* Many fonts (D68): a submenu, grouped like Settings. */}
      <k.Sub>
        <k.SubTrigger>
          Font (all notes): {fontLabel(settings.fontFamily)}
        </k.SubTrigger>
        <k.SubContent>
          <k.RadioGroup
            value={settings.fontFamily}
            onValueChange={(value) =>
              updateSettings(uid, { fontFamily: value as FontFamily }).catch(
                logError("Font"),
              )
            }
          >
            {FONT_GROUPS.map((group, index) => (
              <Fragment key={group.label}>
                {index > 0 && <k.Separator />}
                <k.Label>{group.label}</k.Label>
                {group.fonts.map((font) => (
                  <k.RadioItem key={font.value} value={font.value}>
                    {font.label}
                  </k.RadioItem>
                ))}
              </Fragment>
            ))}
          </k.RadioGroup>
        </k.SubContent>
      </k.Sub>
      <k.Separator />
      <k.Label>Size (all notes)</k.Label>
      <k.RadioGroup
        value={settings.fontSize}
        onValueChange={(value) =>
          updateSettings(uid, { fontSize: value as FontSize }).catch(
            logError("Font size"),
          )
        }
      >
        {(Object.keys(SIZES) as FontSize[]).map((key) => (
          <k.RadioItem key={key} value={key}>
            {SIZES[key]}
          </k.RadioItem>
        ))}
      </k.RadioGroup>
      <k.Separator />
      <k.Sub>
        <k.SubTrigger>Code theme (this device)</k.SubTrigger>
        <k.SubContent>
          <k.RadioGroup
            value={codeTheme}
            onValueChange={(value) => setCodeTheme(value as CodeTheme)}
          >
            {(Object.keys(CODE_THEMES) as CodeTheme[]).map((key) => (
              <k.RadioItem key={key} value={key}>
                {CODE_THEMES[key]}
              </k.RadioItem>
            ))}
          </k.RadioGroup>
        </k.SubContent>
      </k.Sub>
      <k.Sub>
        <k.SubTrigger>Link color (this device)</k.SubTrigger>
        <k.SubContent>
          <k.RadioGroup
            value={linkColor}
            onValueChange={(value) => setLinkColor(value as LinkColor)}
          >
            {LINK_COLORS.map((c) => (
              <k.RadioItem key={c.id} value={c.id}>
                <span
                  className="size-3 rounded-full border border-foreground/15"
                  style={{ background: c.value }}
                />
                {c.label}
              </k.RadioItem>
            ))}
          </k.RadioGroup>
        </k.SubContent>
      </k.Sub>
      <k.Item onSelect={onBackground}>Background…</k.Item>
      {!note.isLocked && (
        <k.Item onSelect={onCover}>
          {note.cover ? "Change cover…" : "Add cover…"}
        </k.Item>
      )}
      <k.Separator />
      <k.Item onSelect={onViewMarkdown}>
        <Code /> View Markdown source
      </k.Item>
      <k.Item onSelect={onExportMarkdown}>
        <FileDown /> Export Markdown
      </k.Item>
      <k.Item onSelect={onExportHtml}>
        <FileCode /> Export HTML
      </k.Item>
      <k.Item onSelect={onExportText}>
        <FileText /> Export plain text
      </k.Item>
    </>
  );
}

type AppearanceMenuProps = Omit<AppearanceItemsProps, "kit"> & {
  /** Runs when the menu has closed, before focus returns to the button. */
  onCloseAutoFocus: (event: Event) => void;
};

/** Header button for the appearance menu. */
export function AppearanceMenu({
  note,
  onBackground,
  onCover,
  onViewMarkdown,
  onExportMarkdown,
  onExportHtml,
  onExportText,
  onCloseAutoFocus,
}: AppearanceMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Page appearance"
          title="Page appearance"
          className="shrink-0"
        >
          <Type />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-44"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <AppearanceItems
          kit={dropdownKit}
          note={note}
          onBackground={onBackground}
          onCover={onCover}
          onViewMarkdown={onViewMarkdown}
          onExportMarkdown={onExportMarkdown}
          onExportHtml={onExportHtml}
          onExportText={onExportText}
        />
        {/* Motion (D130), also here where page appearance is set. */}
        <DropdownMenuSeparator />
        <ThemeColorMenuSub />
        <MotionMenuSub />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
