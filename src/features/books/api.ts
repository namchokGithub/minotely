import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { reportWriteError } from "@/lib/firestore-error";
import { db } from "@/lib/firestore";
import { toDate } from "@/lib/firestore-utils";
import { generatePublicId, isValidPublicId } from "@/lib/slug";
import { useSnapshotQuery } from "@/lib/use-snapshot-query";
import { useUid } from "@/features/auth/auth-context";
import type { Book, BookInput } from "./types";

export const booksCol = (uid: string) => collection(db, "users", uid, "books");

export function toBook(snap: QueryDocumentSnapshot): Book {
  const data = snap.data({ serverTimestamps: "estimate" });
  return {
    id: snap.id,
    publicId: isValidPublicId(data.publicId) ? data.publicId : undefined,
    name: data.name ?? "",
    color: data.color ?? "gray",
    icon: data.icon ?? "book",
    order: data.order ?? 0,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export function useBooks() {
  const uid = useUid();
  return useSnapshotQuery<Book[]>(["books", uid], (onData, onError) =>
    onSnapshot(
      booksCol(uid),
      (snap) => onData(snap.docs.map(toBook).sort((a, b) => a.order - b.order)),
      onError,
    ),
  );
}

/** Creates the book locally right away and returns its id; the write syncs in the background. */
export function createBook(
  uid: string,
  input: BookInput,
  order: number,
  takenPublicIds?: ReadonlySet<string>,
) {
  const ref = doc(booksCol(uid));
  const publicId = generatePublicId(takenPublicIds);
  setDoc(ref, {
    ...input,
    publicId,
    order,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }).catch((error: unknown) => reportWriteError("Create book", error));
  return ref.id;
}

/**
 * Quietly assigns a short `publicId` to existing books that do not have one
 * yet (D93). Never touches `updatedAt` so custom/date ordering stays intact.
 */
export async function backfillBookPublicIds(uid: string, books: Book[]) {
  const missing = books.filter((b) => !b.publicId);
  if (missing.length === 0) return;
  const taken = new Set(
    books.map((b) => b.publicId).filter((id): id is string => Boolean(id)),
  );
  const BATCH_LIMIT = 400;
  for (let i = 0; i < missing.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const book of missing.slice(i, i + BATCH_LIMIT)) {
      const publicId = generatePublicId(taken);
      taken.add(publicId);
      batch.update(doc(booksCol(uid), book.id), { publicId });
    }
    await batch.commit();
  }
}

export function updateBook(uid: string, bookId: string, input: BookInput) {
  return updateDoc(doc(booksCol(uid), bookId), {
    ...input,
    updatedAt: serverTimestamp(),
  });
}

/** Places a book at a new position (drag and drop, D24). */
export function setBookOrder(uid: string, bookId: string, order: number) {
  return updateDoc(doc(booksCol(uid), bookId), { order });
}

/** Swaps the order of two books. */
export function swapBookOrder(
  uid: string,
  a: Book,
  b: Book,
  direction: "up" | "down" = "up",
) {
  const batch = writeBatch(db);
  const nextAOrder =
    a.order === b.order
      ? direction === "down"
        ? b.order + 1
        : b.order - 1
      : b.order;
  batch.update(doc(booksCol(uid), a.id), { order: nextAOrder });
  batch.update(doc(booksCol(uid), b.id), { order: a.order });
  return batch.commit();
}

/** Deletes the book and moves its notes to Trash (soft delete), in one batch. */
export async function deleteBook(uid: string, bookId: string) {
  const notes = await getDocs(
    query(
      collection(db, "users", uid, "notes"),
      where("bookId", "==", bookId),
      where("deletedAt", "==", null),
    ),
  );
  const batch = writeBatch(db);
  for (const note of notes.docs) {
    batch.update(note.ref, {
      deletedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  batch.delete(doc(booksCol(uid), bookId));
  await batch.commit();
}
