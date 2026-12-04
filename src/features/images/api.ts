import { collection, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firestore";
import type { UploadedImageRecord } from "./types";

const imagesCol = (uid: string) => collection(db, "users", uid, "images");

/** Document id for a Cloudinary public id: its last segment (random, D76). */
export const imageDocId = (publicId: string) =>
  publicId.split("/").pop() || publicId;

/**
 * Records an upload (D77). The image works without it, so a failure is only
 * logged; the cleanup also lists the account's Cloudinary folder.
 */
export function registerImage(
  uid: string,
  image: Omit<UploadedImageRecord, "createdAt">,
): Promise<void> {
  const whole = (n: number) => Math.max(0, Math.round(n) || 0);
  return setDoc(doc(imagesCol(uid), imageDocId(image.publicId)), {
    publicId: image.publicId.slice(0, 255),
    url: image.url,
    bytes: whole(image.bytes),
    width: whole(image.width),
    height: whole(image.height),
    noteId: image.noteId.slice(0, 128),
    createdAt: serverTimestamp(),
  });
}
