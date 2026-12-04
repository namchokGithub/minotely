/**
 * An image uploaded to Cloudinary (D76), registered in `users/{uid}/images`
 * (D77) so unused files can be found and removed, and storage shown (D79).
 */
export type UploadedImageRecord = {
  /** Cloudinary public id; the document id is its last path segment. */
  publicId: string;
  /** The `secure_url` placed in the note. */
  url: string;
  bytes: number;
  width: number;
  height: number;
  /** The note it was uploaded into; it may have moved or been copied since. */
  noteId: string;
  createdAt: Date;
  /** Set by the cleanup (D78) while no note uses it; deleted after 30 days. */
  unusedSince?: Date;
  /** Delete asked in Images (D79): the next cleanup deletes it if still unused. */
  deleteRequestedAt?: Date;
};

export type UploadedImage = UploadedImageRecord & { id: string };
