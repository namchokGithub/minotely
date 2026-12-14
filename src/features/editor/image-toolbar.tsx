import { useEditorState, type Editor } from "@tiptap/react";
import { editorFocusScope } from "./bubble-focus";
import { BubbleMenu } from "@tiptap/react/menus";
import { NodeSelection } from "@tiptap/pm/state";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Columns2,
  ImageUp,
  Link2,
  RectangleHorizontal,
  RefreshCw,
  RotateCw,
  WrapText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { HintTooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { isUploadConfigured } from "@/lib/cloudinary";
import { IMAGE_ALIGNS, IMAGE_RELOAD_EVENT, type ImageAlign } from "./image";
import { getSelectedBlockPositions } from "./block-selection";
import { DEFAULT_INLINE_IMAGE_WIDTH } from "./inline-image";
import { requestImageUrl } from "./image-url-request";
import {
  failedUploadId,
  replaceImageFile,
  retryUpload,
  uploadStorage,
} from "./image-upload";

const ALIGN_ICON = { left: AlignLeft, center: AlignCenter, right: AlignRight };

const selectedImage = (editor: Editor) => {
  const { selection } = editor.state;
  if (!(selection instanceof NodeSelection)) return null;
  const name = selection.node.type.name;
  return name === "image" || name === "inlineImage" ? selection.node : null;
};

/**
 * Left / center / right above a selected image (D55), Side by side (D66), and
 * Block ↔ Inline toggle (D86).
 */
export function ImageToolbar({ editor }: { editor: Editor }) {
  const isInline = useEditorState({
    editor,
    selector: ({ editor: e }) => selectedImage(e)?.type.name === "inlineImage",
  });

  const align = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const img = selectedImage(e);
      if (!img) return "left" as ImageAlign;
      if (img.type.name === "inlineImage") {
        const parent = e.state.selection.$from.parent;
        return ((parent.attrs.textAlign as ImageAlign | undefined) ??
          "left") as ImageAlign;
      }
      return (img.attrs.align as ImageAlign | undefined) ?? "left";
    },
  });

  // Only a block image on the page itself, not one already in columns or a list.
  const topLevel = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      selectedImage(e)?.type.name === "image" &&
      e.state.selection.$from.depth === 0,
  });

  // A failed upload (D76): Retry in place of the other tools.
  const failedId = useEditorState({
    editor,
    selector: ({ editor: e }) => failedUploadId(selectedImage(e)),
  });
  const uploading = useEditorState({
    editor,
    selector: ({ editor: e }) => selectedImage(e)?.attrs.uploadId != null,
  });

  const setAlign = (value: ImageAlign) => {
    const img = selectedImage(editor);
    if (!img) return;
    if (img.type.name === "inlineImage") {
      const pos = editor.state.selection.from;
      const $pos = editor.state.doc.resolve(pos);
      const parentPos = $pos.before();
      const parent = $pos.parent;
      if (parent.type.name === "paragraph" || parent.type.name === "heading") {
        const tr = editor.state.tr.setNodeMarkup(parentPos, undefined, {
          ...parent.attrs,
          textAlign: value === "left" ? null : value,
        });
        tr.setSelection(NodeSelection.create(tr.doc, pos));
        editor.view.dispatch(tr);
        editor.view.focus();
      }
      return;
    }
    editor.chain().focus().updateAttributes("image", { align: value }).run();
  };

  return (
    <BubbleMenu
      editor={editor}
      pluginKey="imageToolbar"
      shouldShow={({ editor: e, state }) => {
        if (getSelectedBlockPositions(state).length > 0) return false;
        const image = selectedImage(e);
        // Nothing to do while an upload runs; a failed one offers Retry.
        return (
          e.isEditable &&
          editorFocusScope(e.view) &&
          image !== null &&
          (image.attrs.uploadId == null || failedUploadId(image) !== null)
        );
      }}
      options={{ placement: "top", offset: 8, flip: true }}
      className="editor-bubble motion-pop z-40 flex origin-bottom gap-0.5 rounded-lg border bg-popover p-0.5 shadow-md"
    >
      {failedId && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => retryUpload(editor.view, failedId)}
        >
          <RotateCw /> Retry upload
        </Button>
      )}
      {!uploading &&
        IMAGE_ALIGNS.map(({ value, label }) => {
          const Icon = ALIGN_ICON[value];
          return (
            <HintTooltip key={value} label={label} side="top">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={label}
                aria-pressed={align === value}
                className={cn(align === value && "bg-muted text-foreground")}
                onClick={() => setAlign(value)}
              >
                <Icon />
              </Button>
            </HintTooltip>
          );
        })}
      {!uploading && (
        <HintTooltip
          label={
            isInline ? "Convert to block image" : "Convert to inline image"
          }
          side="top"
        >
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={
              isInline ? "Convert to block image" : "Convert to inline image"
            }
            onClick={() =>
              isInline
                ? convertInlineToBlock(editor)
                : convertBlockToInline(editor)
            }
          >
            {isInline ? <RectangleHorizontal /> : <WrapText />}
          </Button>
        </HintTooltip>
      )}
      {!uploading && (
        <HintTooltip label="Edit image URL" side="top">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Edit image URL"
            onClick={() => editImageUrl(editor)}
          >
            <Link2 />
          </Button>
        </HintTooltip>
      )}
      {!uploading && (
        <HintTooltip label="Reload image" side="top">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Reload image"
            onClick={() => reloadImage(editor)}
          >
            <RefreshCw />
          </Button>
        </HintTooltip>
      )}
      {!uploading && isUploadConfigured() && !uploadStorage(editor).blocked && (
        <HintTooltip label="Replace image" side="top">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Replace image"
            onClick={() =>
              replaceImageFile(editor, editor.state.selection.from)
            }
          >
            <ImageUp />
          </Button>
        </HintTooltip>
      )}
      {!uploading && topLevel && (
        <HintTooltip label="Side by side with next" side="top">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Side by side with the next block"
            onClick={() =>
              editor
                .chain()
                .focus()
                .setSideBySide(editor.state.selection.from)
                .run()
            }
          >
            <Columns2 />
          </Button>
        </HintTooltip>
      )}
    </BubbleMenu>
  );
}

/** Converts a selected block `image` into a paragraph holding an `inlineImage` (D86). */
function convertBlockToInline(editor: Editor) {
  const image = selectedImage(editor);
  if (!image || image.type.name !== "image") return;
  const pos = editor.state.selection.from;
  const { schema } = editor.state;
  const align = image.attrs.align as ImageAlign | undefined;
  const inlineNode = schema.nodes.inlineImage.create({
    src: image.attrs.src,
    alt: image.attrs.alt,
    title: image.attrs.title,
    width: image.attrs.width ?? DEFAULT_INLINE_IMAGE_WIDTH,
    height: image.attrs.width ? image.attrs.height : null,
  });
  const paragraph = schema.nodes.paragraph.create(
    align && align !== "left" ? { textAlign: align } : null,
    inlineNode,
  );
  const tr = editor.state.tr.replaceWith(pos, pos + image.nodeSize, paragraph);
  tr.setSelection(NodeSelection.create(tr.doc, pos + 1));
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
}

/** Converts a selected `inlineImage` into a standalone block `image` (D86). */
function convertInlineToBlock(editor: Editor) {
  const image = selectedImage(editor);
  if (!image || image.type.name !== "inlineImage") return;
  const pos = editor.state.selection.from;
  const { doc, schema } = editor.state;
  const $pos = doc.resolve(pos);
  const parent = $pos.parent;
  const parentPos = $pos.before();
  const parentEnd = $pos.after();
  const align = (parent.attrs.textAlign as ImageAlign | undefined) ?? "left";
  const blockImage = schema.nodes.image.create({
    src: image.attrs.src,
    alt: image.attrs.alt,
    title: image.attrs.title,
    width: image.attrs.width,
    height: image.attrs.height,
    align,
  });

  // Split surrounding inline content cleanly around the new block image.
  const beforeSlice = parent.content.cut(0, pos - parentPos - 1);
  const afterSlice = parent.content.cut(pos - parentPos - 1 + image.nodeSize);
  const replacement = [];
  const grandParent = $pos.depth >= 2 ? $pos.node($pos.depth - 1) : null;
  const firstInListItem =
    (grandParent?.type.name === "listItem" ||
      grandParent?.type.name === "taskItem") &&
    $pos.index($pos.depth - 1) === 0;
  if (beforeSlice.size > 0) {
    replacement.push(parent.type.create(parent.attrs, beforeSlice));
  } else if (firstInListItem) {
    // listItem / taskItem schema requires a leading paragraph before block nodes.
    replacement.push(schema.nodes.paragraph.create());
  }
  const imageOffset = replacement.reduce((sum, n) => sum + n.nodeSize, 0);
  replacement.push(blockImage);
  if (afterSlice.size > 0) {
    replacement.push(parent.type.create(parent.attrs, afterSlice));
  }

  const tr = editor.state.tr.replaceWith(parentPos, parentEnd, replacement);
  tr.setSelection(NodeSelection.create(tr.doc, parentPos + imageOffset));
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
}

/**
 * Loads the selected image again (slow or failed to load): sets the same
 * address on the shown image, which starts a new request. Only the page
 * changes; the note does not, so nothing is saved.
 */
function reloadImage(editor: Editor) {
  const dom = editor.view.nodeDOM(editor.state.selection.from);
  const img =
    dom instanceof HTMLImageElement
      ? dom
      : dom instanceof HTMLElement
        ? dom.querySelector("img")
        : null;
  const src = img?.getAttribute("src");
  if (!img || !src || src.startsWith("blob:")) return;
  // Shows the loading placeholder again, and Slow if it stalls (D90).
  const markLoading = () => img.dispatchEvent(new Event(IMAGE_RELOAD_EVENT));
  if (img.complete) {
    // Loaded or failed: the same address loads it again.
    img.src = src;
    markLoading();
  } else {
    // Still loading: drop the stalled request first, then ask again.
    img.removeAttribute("src");
    requestAnimationFrame(() => {
      img.setAttribute("src", src);
      markLoading();
    });
  }
  editor.commands.focus();
}

/** Asks for a new https URL for the selected image (D55, D86); the size and alignment stay. */
function editImageUrl(editor: Editor) {
  const image = selectedImage(editor);
  if (!image) return;
  const pos = editor.state.selection.from;
  const nodeName = image.type.name;
  void requestImageUrl("Edit image URL", image.attrs.src ?? "").then((url) => {
    if (editor.isDestroyed) return;
    // The image may have moved or gone while the dialog was open.
    const node = editor.state.doc.nodeAt(pos);
    if (!url || node?.type.name !== nodeName || url === node.attrs.src) return;
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(pos, undefined, {
        ...node.attrs,
        src: url,
      }),
    );
    editor.commands.setNodeSelection(pos);
    editor.commands.focus();
  });
}
