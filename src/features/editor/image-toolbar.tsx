import { useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { NodeSelection } from "@tiptap/pm/state";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Columns2,
  ImageUp,
  Link2,
  RotateCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { IMAGE_ALIGNS, type ImageAlign } from "./image";
import { requestImageUrl } from "./image-url-request";
import { isUploadConfigured } from "@/lib/cloudinary";
import {
  failedUploadId,
  replaceImageFile,
  retryUpload,
  uploadStorage,
} from "./image-upload";

const ALIGN_ICON = { left: AlignLeft, center: AlignCenter, right: AlignRight };

const selectedImage = (editor: Editor) => {
  const { selection } = editor.state;
  return selection instanceof NodeSelection &&
    selection.node.type.name === "image"
    ? selection.node
    : null;
};

/** Left / center / right above a selected image (D55), and Side by side (D66). */
export function ImageToolbar({ editor }: { editor: Editor }) {
  const align = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      (selectedImage(e)?.attrs.align as ImageAlign | undefined) ?? "left",
  });
  // Only an image on the page itself, not one already in columns or a list.
  const topLevel = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      selectedImage(e) !== null && e.state.selection.$from.depth === 0,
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

  return (
    <BubbleMenu
      editor={editor}
      pluginKey="imageToolbar"
      shouldShow={({ editor: e }) => {
        const image = selectedImage(e);
        // Nothing to do while an upload runs; a failed one offers Retry.
        return (
          e.isEditable &&
          image !== null &&
          (image.attrs.uploadId == null || failedUploadId(image) !== null)
        );
      }}
      options={{ placement: "top", offset: 8, flip: true }}
      className="z-40 flex gap-0.5 rounded-lg border bg-popover p-0.5 shadow-md"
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
            <Button
              key={value}
              variant="ghost"
              size="icon-sm"
              aria-label={label}
              title={label}
              aria-pressed={align === value}
              className={cn(align === value && "bg-muted text-foreground")}
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .updateAttributes("image", { align: value })
                  .run()
              }
            >
              <Icon />
            </Button>
          );
        })}
      {!uploading && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Edit image URL"
          title="Edit image URL"
          onClick={() => editImageUrl(editor)}
        >
          <Link2 />
        </Button>
      )}
      {!uploading && isUploadConfigured() && !uploadStorage(editor).blocked && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Replace image"
          title="Replace image (upload a file)"
          onClick={() => replaceImageFile(editor, editor.state.selection.from)}
        >
          <ImageUp />
        </Button>
      )}
      {!uploading && topLevel && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Side by side with the next block"
          title="Side by side with the next block"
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
      )}
    </BubbleMenu>
  );
}

/** Asks for a new https URL for the selected image (D55); the size and alignment stay. */
function editImageUrl(editor: Editor) {
  const image = selectedImage(editor);
  if (!image) return;
  const pos = editor.state.selection.from;
  void requestImageUrl("Edit image URL", image.attrs.src ?? "").then((url) => {
    // The image may have moved or gone while the dialog was open.
    const node = editor.state.doc.nodeAt(pos);
    if (!url || node?.type.name !== "image" || url === node.attrs.src) return;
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
