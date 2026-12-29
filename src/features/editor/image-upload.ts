import type { Editor, JSONContent } from "@tiptap/core";
import { Fragment, Slice, type Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { toast } from "sonner";
import {
  isUploadConfigured,
  uploadImage,
  UploadRejectedError,
} from "@/lib/cloudinary";
import { registerImage } from "@/features/images/api";
import { appendImage } from "@/features/notes/api";
import { requestImage } from "./image-url-request";
import { DEFAULT_INLINE_IMAGE_WIDTH } from "./inline-image";

const isImageType = (name?: string) =>
  name === "image" || name === "inlineImage";

/**
 * Image upload (D76): pasted, dropped or picked image files are compressed in
 * the browser and uploaded to Cloudinary; the image block then holds the
 * returned https URL like any image by URL (D55).
 *
 * While uploading, the block shows the local file (a blob: URL) with a
 * spinner, and it is left out of what is saved (`withoutUploads`), so a reload
 * during an upload drops it. A failed upload stays on the page with Retry.
 */

export const ACCEPTED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
];
/** Larger files are refused before compressing. */
const MAX_INPUT_BYTES = 25 * 1024 * 1024;
/** Same limit as the upload preset. */
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Automatic retries after the first try, for network and server errors. */
const RETRY_DELAYS_MS = [2_000, 5_000];

/** Set by the editor panel: who uploads, and whether this note allows it. */
export type ImageUploadStorage = {
  uid: string;
  noteId: string;
  blocked: boolean;
};

export const uploadStorage = (editor: Editor) =>
  (editor.storage as unknown as { image: ImageUploadStorage }).image;

type Upload = {
  /** Original file; cleared once upload completes so large buffers do not linger. */
  file?: File;
  /** The compressed file, kept for a retry and cleared on completion. */
  ready?: File;
  blobUrl: string;
  uid: string;
  noteId: string;
  state: "uploading" | "failed" | "done";
  url?: string;
  width?: number;
  height?: number;
  /** Replace image: the link the block had before, kept in what is saved until the upload ends. */
  replaces?: string;
};

/** This tab's uploads by id; lost on reload, like the blocks that show them. */
const uploads = new Map<string, Upload>();

const pluginKey = new PluginKey("imageUpload");

export function isImageFile(file: File) {
  return ACCEPTED_IMAGE_TYPES.includes(file.type);
}

/** Image files among `files`; tells the user about the ones left out. */
function acceptable(files: File[]): File[] {
  const images = files.filter(isImageFile);
  if (images.length < files.length) {
    toast.error("Only PNG, JPEG, WebP and GIF images can be added.");
  }
  const sized = images.filter((file) => file.size <= MAX_INPUT_BYTES);
  if (sized.length < images.length) {
    toast.error("Images larger than 25 MB cannot be added.");
  }
  return sized;
}

/** Can files be uploaded into this editor now? Says why not. */
function canUpload(storage: ImageUploadStorage) {
  if (!isUploadConfigured()) {
    toast.error("Image upload is not set up. Paste an image link instead.");
    return false;
  }
  if (storage.blocked) {
    toast.error(
      "Images cannot be uploaded to a Secret page: uploaded images are not encrypted.",
    );
    return false;
  }
  if (!storage.uid) return false;
  return true;
}

/** Adds image blocks for `files` at `pos` and starts their uploads. */
export function insertImageFiles(
  view: EditorView,
  storage: ImageUploadStorage,
  files: File[],
  pos: number,
  inline = false,
) {
  if (!canUpload(storage)) return;
  const images = acceptable(files);
  if (images.length === 0) return;
  const { schema } = view.state;
  const nodeType = inline ? schema.nodes.inlineImage : schema.nodes.image;
  const ids: string[] = [];
  const nodes = images.map((file) => {
    const id = crypto.randomUUID();
    const blobUrl = URL.createObjectURL(file);
    uploads.set(id, {
      file,
      blobUrl,
      uid: storage.uid,
      noteId: storage.noteId,
      state: "uploading",
    });
    ids.push(id);
    return nodeType.create({
      src: blobUrl,
      alt: file.name,
      ...(inline ? { width: DEFAULT_INLINE_IMAGE_WIDTH } : {}),
      uploadId: id,
      uploadState: "uploading",
    });
  });
  const at = Math.min(pos, view.state.doc.content.size);
  view.dispatch(
    view.state.tr
      .replaceRange(at, at, new Slice(Fragment.from(nodes), 0, 0))
      .scrollIntoView(),
  );
  for (const id of ids) void runUpload(view, id);
}

/** The position and node of the block showing upload `id`, if it is still there. */
function findUpload(doc: PmNode, id: string) {
  let found: { pos: number; node: PmNode } | null = null;
  doc.descendants((node, pos) => {
    if (found) return false;
    if (isImageType(node.type.name) && node.attrs.uploadId === id) {
      found = { pos, node };
      return false;
    }
    return true;
  });
  return found as { pos: number; node: PmNode } | null;
}

function setUploadState(view: EditorView, id: string, state: Upload["state"]) {
  if (view.isDestroyed) return;
  const found = findUpload(view.state.doc, id);
  if (!found) return;
  view.dispatch(
    view.state.tr
      .setNodeMarkup(found.pos, undefined, {
        ...found.node.attrs,
        uploadState: state,
      })
      // Not an edit: an uploading block is never saved.
      .setMeta("addToHistory", false),
  );
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Loads the uploaded image before showing it, so the block does not flash. */
function preload(url: string) {
  return new Promise<void>((resolve) => {
    const img = new window.Image();
    img.referrerPolicy = "no-referrer";
    img.onload = img.onerror = () => resolve();
    img.src = url;
  });
}

async function runUpload(view: EditorView, id: string) {
  const upload = uploads.get(id);
  if (!upload || upload.state === "done") return;
  upload.state = "uploading";
  setUploadState(view, id, "uploading");
  try {
    if (!upload.ready) {
      if (!upload.file)
        throw new Error("Upload source file is no longer available.");
      // Loaded on first upload: the compressor stays out of the main bundle.
      const { compressImage } = await import("./image-compress");
      upload.ready = await compressImage(upload.file);
    }
    if (upload.ready.size > MAX_UPLOAD_BYTES) {
      throw new UploadRejectedError(
        "This image is still larger than 5 MB after compressing.",
      );
    }
    let attempt = 0;
    for (;;) {
      try {
        const result = await uploadImage(upload.ready, upload.uid);
        upload.url = result.secureUrl;
        upload.width = result.width;
        upload.height = result.height;
        // Registry for cleanup and storage use (D77); the image works without it.
        registerImage(upload.uid, {
          publicId: result.publicId,
          url: result.secureUrl,
          bytes: result.bytes,
          width: result.width,
          height: result.height,
          noteId: upload.noteId,
        }).catch((error: unknown) =>
          console.error("Registering the uploaded image failed", error),
        );
        break;
      } catch (error) {
        if (
          error instanceof UploadRejectedError ||
          attempt >= RETRY_DELAYS_MS.length ||
          !navigator.onLine
        ) {
          throw error;
        }
        await wait(RETRY_DELAYS_MS[attempt]);
        attempt += 1;
      }
    }
    await preload(upload.url);
    upload.state = "done";
    finish(view, id);
  } catch (error) {
    console.error("Image upload failed", error);
    upload.state = "failed";
    setUploadState(view, id, "failed");
    // Removed from the page by the user: release the blob URL and file buffers.
    if (!view.isDestroyed && !findUpload(view.state.doc, id)) {
      URL.revokeObjectURL(upload.blobUrl);
      uploads.delete(id);
      return;
    }
    toast.error(
      error instanceof UploadRejectedError
        ? `Image not uploaded: ${error.message}`
        : navigator.onLine
          ? "Image upload failed."
          : "Image upload failed: you are offline.",
      error instanceof UploadRejectedError
        ? undefined
        : { action: { label: "Retry", onClick: () => retryUpload(view, id) } },
    );
  }
}

/** Asks the open editor of a note to add an image at its end (see `finish`). */
export type ImageAppendRequest = {
  noteId: string;
  src: string;
  /** Replace image: the link to swap for `src`; added at the end when it is gone. */
  replaces?: string;
  handled: boolean;
};

export const IMAGE_APPEND_EVENT = "minotely:append-image";

/**
 * Swaps the uploading block for the uploaded image; this change is saved. If
 * the note was closed during the upload, the image goes at the end of that
 * note: through its editor when it is open again, else written directly.
 */
function finish(view: EditorView, id: string) {
  const upload = uploads.get(id);
  if (!upload?.url) return;
  // Release File buffers immediately; only `url` is needed if the user hits Undo.
  upload.file = undefined;
  upload.ready = undefined;
  if (view.isDestroyed) {
    URL.revokeObjectURL(upload.blobUrl);
    uploads.delete(id);
    const detail: ImageAppendRequest = {
      noteId: upload.noteId,
      src: upload.url,
      replaces: upload.replaces,
      handled: false,
    };
    window.dispatchEvent(new CustomEvent(IMAGE_APPEND_EVENT, { detail }));
    if (detail.handled) return;
    appendImage(upload.uid, upload.noteId, upload.url, upload.replaces)
      .then((replaced) =>
        toast.success(
          replaced
            ? "The replaced image was saved in its note."
            : "The uploaded image was added at the end of its note.",
        ),
      )
      .catch((error: unknown) => {
        console.error("Adding the uploaded image to its note failed", error);
        toast.error(
          "An image finished uploading after its note was closed and could not be added to it.",
        );
      });
    return;
  }
  const found = findUpload(view.state.doc, id);
  // Removed from the page while uploading: release the temporary blob URL.
  if (!found) {
    URL.revokeObjectURL(upload.blobUrl);
    uploads.delete(id);
    return;
  }
  view.dispatch(
    view.state.tr.setNodeMarkup(found.pos, undefined, {
      ...found.node.attrs,
      src: upload.url,
      ...(upload.width && !found.node.attrs.naturalWidth
        ? { naturalWidth: upload.width }
        : {}),
      ...(upload.height && !found.node.attrs.naturalHeight
        ? { naturalHeight: upload.height }
        : {}),
      uploadId: null,
      uploadState: null,
      uploadReplaces: null,
    }),
  );
  URL.revokeObjectURL(upload.blobUrl);
}

/** Retry for a failed upload (image toolbar or the error message). */
export function retryUpload(view: EditorView, id: string) {
  if (uploads.get(id)?.state !== "failed") return;
  void runUpload(view, id);
}

/**
 * Paste and drop of image files. Undo back to an uploading block whose
 * upload has finished puts the uploaded image back at once.
 */
export function imageUploadPlugin(storage: ImageUploadStorage) {
  return new Plugin({
    key: pluginKey,
    appendTransaction: (transactions, _old, state) => {
      if (!transactions.some((tr) => tr.docChanged)) return null;
      let tr = null;
      const presentIds = new Set<string>();
      state.doc.descendants((node, pos) => {
        const id = isImageType(node.type.name) ? node.attrs.uploadId : null;
        if (typeof id === "string") presentIds.add(id);
        const upload = id ? uploads.get(id) : undefined;
        if (upload?.state === "done" && upload.url) {
          tr ??= state.tr;
          tr.setNodeMarkup(pos, undefined, {
            ...node.attrs,
            src: upload.url,
            uploadId: null,
            uploadState: null,
            uploadReplaces: null,
          });
        }
        return true;
      });
      // Release blob URLs for failed uploads whose blocks were deleted from the doc.
      for (const [id, upload] of uploads) {
        if (
          upload.noteId === storage.noteId &&
          upload.state === "failed" &&
          !presentIds.has(id)
        ) {
          URL.revokeObjectURL(upload.blobUrl);
          uploads.delete(id);
        }
      }
      return tr;
    },
    view: () => ({
      destroy: () => {
        // Release failed uploads left behind when closing a note.
        for (const [id, upload] of uploads) {
          if (upload.noteId === storage.noteId && upload.state === "failed") {
            URL.revokeObjectURL(upload.blobUrl);
            uploads.delete(id);
          }
        }
      },
    }),
    props: {
      handlePaste: (view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []);
        if (!files.some(isImageFile)) return false;
        if (view.state.selection.$from.parent.type.spec.code) return false;
        insertImageFiles(view, storage, files, view.state.selection.from);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (!files.some(isImageFile)) return false;
        const at = view.posAtCoords({
          left: event.clientX,
          top: event.clientY,
        });
        event.preventDefault();
        insertImageFiles(
          view,
          storage,
          files,
          at?.pos ?? view.state.selection.from,
        );
        return true;
      },
    },
  });
}

/**
 * Replace image (image toolbar): uploads a file in place of the image at
 * `pos`, keeping its width and alignment; its height follows the new picture.
 * Until the upload ends, the old link is what is saved.
 */
export function replaceImageFile(editor: Editor, pos: number) {
  const storage = uploadStorage(editor);
  if (!canUpload(storage)) return;
  const before = editor.state.doc.nodeAt(pos);
  if (!isImageType(before?.type.name) || before?.attrs.uploadId) return;
  const oldSrc = String(before.attrs.src ?? "");
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ACCEPTED_IMAGE_TYPES.join(",");
  input.addEventListener("change", () => {
    const [file] = acceptable(Array.from(input.files ?? []).slice(0, 1));
    if (!file || editor.isDestroyed) return;
    const node = editor.state.doc.nodeAt(pos);
    // The image moved or changed while the file was being picked.
    if (!isImageType(node?.type.name) || node?.attrs.src !== oldSrc) return;
    const id = crypto.randomUUID();
    const blobUrl = URL.createObjectURL(file);
    uploads.set(id, {
      file,
      blobUrl,
      uid: storage.uid,
      noteId: storage.noteId,
      state: "uploading",
      replaces: oldSrc,
    });
    const { view } = editor;
    view.dispatch(
      view.state.tr.setNodeMarkup(pos, undefined, {
        ...node.attrs,
        src: blobUrl,
        height: null,
        uploadId: id,
        uploadState: "uploading",
        uploadReplaces: oldSrc,
      }),
    );
    void runUpload(view, id);
  });
  input.click();
}

/** A drag that carries files from the device. */
export function hasFiles(data: DataTransfer | null) {
  return data?.types.includes("Files") ?? false;
}

/**
 * Where a file dropped outside the text goes: the nearest place in the text,
 * the start when dropped above it, the end otherwise.
 */
export function dropPosition(editor: Editor, x: number, y: number) {
  const { view } = editor;
  const hit = view.posAtCoords({ left: x, top: y });
  if (hit) return hit.pos;
  const box = view.dom.getBoundingClientRect();
  return y < box.top ? 0 : view.state.doc.content.size;
}

/** Picks image files from the device for `editor`, inserted at `pos`. */
export function pickImageFiles(editor: Editor, pos: number, inline = false) {
  const storage = uploadStorage(editor);
  if (!canUpload(storage)) return;
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ACCEPTED_IMAGE_TYPES.join(",");
  input.multiple = true;
  input.addEventListener("change", () => {
    const files = Array.from(input.files ?? []);
    if (files.length && !editor.isDestroyed) {
      insertImageFiles(editor.view, storage, files, pos, inline);
      editor.commands.focus();
    }
  });
  input.click();
}

/**
 * Insert image (`/` menu and toolbar): asks for a link, or files from the
 * device when upload is available; the image goes at `pos`.
 */
export function insertImage(editor: Editor, pos: number, inline = false) {
  const storage = uploadStorage(editor);
  void requestImage(
    inline ? "Insert inline image" : "Insert image",
    isUploadConfigured() && !storage.blocked,
  ).then((choice) => {
    if (!choice || editor.isDestroyed) return;
    const at = Math.min(pos, editor.state.doc.content.size);
    if (choice === "upload") {
      pickImageFiles(editor, at, inline);
      return;
    }
    if (inline) {
      editor
        .chain()
        .focus()
        .setTextSelection(at)
        .setInlineImage({ src: choice })
        .run();
      return;
    }
    editor.chain().focus().setTextSelection(at).setImage({ src: choice }).run();
  });
}

/** Block containers that require at least one child block (cannot be empty). */
const BLOCK_CONTAINERS = new Set([
  "column",
  "listItem",
  "taskItem",
  "blockquote",
  "callout",
  "tableCell",
  "tableHeader",
]);

/**
 * The document to save: blocks still uploading (and any blob: image) are left
 * out, and the upload attributes are not stored.
 */
export function withoutUploads(doc: JSONContent): JSONContent {
  const clean = (node: JSONContent): JSONContent | null => {
    if (isImageType(node.type)) {
      const src = node.attrs?.src;
      const replaces = node.attrs?.uploadReplaces;
      if (node.attrs?.uploadId && typeof replaces === "string" && replaces) {
        // Replace image in progress: the old link stays saved until the new one is up.
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { uploadId, uploadState, uploadReplaces, ...attrs } = node.attrs;
        return { ...node, attrs: { ...attrs, src: replaces } };
      }
      if (
        node.attrs?.uploadId ||
        (typeof src === "string" && src.startsWith("blob:"))
      ) {
        return null;
      }
      if (
        node.attrs &&
        ("uploadId" in node.attrs ||
          "uploadState" in node.attrs ||
          "uploadReplaces" in node.attrs)
      ) {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { uploadId, uploadState, uploadReplaces, ...attrs } = node.attrs;
        return { ...node, attrs };
      }
      return node;
    }
    if (!node.content) return node;
    const content = node.content
      .map(clean)
      .filter((child): child is JSONContent => child !== null);
    if (content.length === 0 && node.content.length > 0) {
      // Block containers (column, list item, callout, quote, cell) keep an empty line.
      if (node.type && BLOCK_CONTAINERS.has(node.type)) {
        content.push({ type: "paragraph" });
        return { ...node, content };
      }
      // Textblocks (paragraph, heading) stay valid when empty without a nested paragraph.
      if (node.type !== "doc") {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { content: _empty, ...rest } = node;
        return rest;
      }
    }
    return { ...node, content };
  };
  return clean(doc) ?? { type: "doc", content: [] };
}

/** The upload id of a failed upload shown by `node`, for Retry. */
export function failedUploadId(node: PmNode | null): string | null {
  const id = node?.attrs.uploadId as string | null | undefined;
  return id && uploads.get(id)?.state === "failed" ? id : null;
}
