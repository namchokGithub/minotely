import { useId, useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  finishImageUrl as finish,
  isImageUrl,
  useImageUrlRequest,
  type ImageUrlRequest as Request,
} from "./image-url-request";

/** Mounted once per editor; shows the request from `requestImageUrl`. */
export function ImageUrlDialog() {
  const request = useImageUrlRequest();
  return (
    <Dialog
      open={request !== null}
      onOpenChange={(open) => {
        if (!open) finish(null);
      }}
    >
      <DialogContent className="sm:max-w-md">
        {/* Remount per request so the field starts from its URL. */}
        {request && <ImageUrlForm key={request.initial} request={request} />}
      </DialogContent>
    </Dialog>
  );
}

function ImageUrlForm({ request }: { request: Request }) {
  const [text, setText] = useState(request.initial);
  const id = useId();
  const url = text.trim();
  const invalid = url !== "" && !isImageUrl(url);

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (isImageUrl(url)) finish(url);
      }}
    >
      <DialogHeader>
        <DialogTitle>{request.title}</DialogTitle>
        <DialogDescription>
          {request.allowUpload
            ? "Paste an image link, or upload an image from this device."
            : "The image loads from that site each time the note opens."}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1">
        <Input
          id={`${id}-url`}
          type="url"
          inputMode="url"
          autoFocus
          value={text}
          placeholder="https://…"
          aria-label="Image URL"
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-hint` : undefined}
          onChange={(event) => setText(event.target.value)}
          onFocus={(event) => event.currentTarget.select()}
        />
        {invalid && (
          <p
            id={`${id}-hint`}
            role="alert"
            className="text-xs text-destructive"
          >
            Use a link that starts with https://
          </p>
        )}
      </div>
      <DialogFooter>
        {request.allowUpload && (
          <Button
            type="button"
            variant="outline"
            className="sm:mr-auto"
            onClick={() => finish("upload")}
          >
            <Upload /> Upload from device…
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => finish(null)}>
          Cancel
        </Button>
        <Button type="submit" disabled={!isImageUrl(url)}>
          {request.initial ? "Save" : "Insert"}
        </Button>
      </DialogFooter>
    </form>
  );
}
