import { toast } from "sonner";
import { DEFAULT_FRAME, httpsUrl } from "@/features/notes/note-background";
import type { NoteCover } from "@/features/notes/note-cover";
import { requestImageUrl } from "./image-url-request";

/**
 * Asks for a cover image URL (D83). A new image starts centered at 100%; the
 * same URL keeps its frame. Resolves with the cover, or null when cancelled.
 */
export async function askCoverUrl(
  current: NoteCover | null,
): Promise<NoteCover | null> {
  const answer = await requestImageUrl(
    current ? "Change cover" : "Add cover",
    current?.imageUrl ?? "",
  );
  if (!answer) return null;
  const imageUrl = httpsUrl(answer);
  if (!imageUrl) {
    toast.error("Use an https link of at most 2,000 characters");
    return null;
  }
  return imageUrl === current?.imageUrl
    ? current
    : { imageUrl, ...DEFAULT_FRAME };
}
