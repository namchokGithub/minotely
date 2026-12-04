import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { db } from "@/lib/firestore";
import { toDate } from "@/lib/firestore-utils";
import { useSnapshotQuery } from "@/lib/use-snapshot-query";
import { useUid } from "@/features/auth/auth-context";
import type { UploadedImage, UploadedImageRecord } from "./types";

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

const num = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;
const str = (value: unknown) => (typeof value === "string" ? value : "");
const optionalDate = (value: unknown) => (value ? toDate(value) : undefined);

function toImage(snap: QueryDocumentSnapshot): UploadedImage {
  const data = snap.data({ serverTimestamps: "estimate" });
  return {
    id: snap.id,
    publicId: str(data.publicId),
    url: str(data.url),
    bytes: num(data.bytes),
    width: num(data.width),
    height: num(data.height),
    noteId: str(data.noteId),
    createdAt: toDate(data.createdAt),
    unusedSince: optionalDate(data.unusedSince),
    deleteRequestedAt: optionalDate(data.deleteRequestedAt),
  };
}

/** This account's uploaded images, live (D79). */
export function useImages() {
  const uid = useUid();
  return useSnapshotQuery<UploadedImage[]>(["images", uid], (onData, onError) =>
    onSnapshot(
      imagesCol(uid),
      (snap) => onData(snap.docs.map(toImage)),
      onError,
    ),
  );
}

/** Asks the next cleanup to delete the file (D79); it checks again that no note uses it. */
export function requestImageDelete(uid: string, imageId: string) {
  return updateDoc(doc(imagesCol(uid), imageId), {
    deleteRequestedAt: serverTimestamp(),
  });
}

/** Delete all unused (D79): one request per image, written in batches. */
export async function requestImagesDelete(uid: string, imageIds: string[]) {
  for (let i = 0; i < imageIds.length; i += 400) {
    const batch = writeBatch(db);
    for (const id of imageIds.slice(i, i + 400)) {
      batch.update(doc(imagesCol(uid), id), {
        deleteRequestedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }
}

export function cancelImageDelete(uid: string, imageId: string) {
  return updateDoc(doc(imagesCol(uid), imageId), {
    deleteRequestedAt: deleteField(),
  });
}
