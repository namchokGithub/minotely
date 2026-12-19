// Removes uploaded images no note uses any more (D78). Run by
// .github/workflows/image-cleanup.yml; never from the app.
//
// For every account folder `minotely/{uid}` on Cloudinary:
//   1. list its image files;
//   2. read all of the account's notes (Trash included): content, background and cover URLs;
//   3. a file whose public id appears there is in use: its `unusedSince` is cleared;
//      otherwise `unusedSince` is set the first time, and after UNUSED_DAYS the file is
//      deleted from Cloudinary and its record from users/{uid}/images.
// Files without a record get one, so the registry (D77) becomes complete.
//
// Env: FIREBASE_SERVICE_ACCOUNT (JSON), CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY,
// CLOUDINARY_API_SECRET, CLEANUP_DELETE ("true" deletes; anything else only reports).
// Logs show counts and a short hash of each uid, never URLs or note text.

import { createHash } from "node:crypto";
import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";

const ROOT_FOLDER = "minotely";
const UNUSED_DAYS = 30;
/** Stop deleting in an account when a run would remove more than this share of its files… */
const MAX_SHARE = 0.5;
/** …and more than this many (small accounts may lose their last few images normally). */
const SHARE_MIN_FILES = 20;
/** At most this many deletions in one run, all accounts together. */
const MAX_DELETES_PER_RUN = 200;

const env = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
};

const cloudName = env("CLOUDINARY_CLOUD_NAME");
const auth = `Basic ${Buffer.from(
  `${env("CLOUDINARY_API_KEY")}:${env("CLOUDINARY_API_SECRET")}`,
).toString("base64")}`;
const deleting = process.env.CLEANUP_DELETE?.trim() === "true";

initializeApp({
  credential: cert(JSON.parse(env("FIREBASE_SERVICE_ACCOUNT"))),
});
const db = getFirestore();

const short = (uid) =>
  createHash("sha256").update(uid).digest("hex").slice(0, 8);

async function cloudinary(path, init = {}) {
  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}${path}`,
    { ...init, headers: { Authorization: auth, ...init.headers } },
  );
  if (!response.ok) {
    const error = new Error(
      `Cloudinary ${init.method ?? "GET"} failed: ${response.status}`,
    );
    error.status = response.status;
    throw error;
  }
  return response.json();
}

/** All pages of a Cloudinary list. */
async function listAll(path, key) {
  const items = [];
  let cursor;
  do {
    const join = path.includes("?") ? "&" : "?";
    const page = await cloudinary(
      `${path}${join}max_results=500${cursor ? `&next_cursor=${encodeURIComponent(cursor)}` : ""}`,
    );
    items.push(...(page[key] ?? []));
    cursor = page.next_cursor;
  } while (cursor);
  return items;
}

/** Image files of one account: dynamic folders first, then fixed folders (public id prefix). */
async function accountFiles(uid) {
  const folder = `${ROOT_FOLDER}/${uid}`;
  let files;
  try {
    files = await listAll(
      `/resources/by_asset_folder?asset_folder=${encodeURIComponent(folder)}`,
      "resources",
    );
  } catch (error) {
    if (error.status !== 400 && error.status !== 404) throw error;
    files = await listAll(
      `/resources/image/upload?prefix=${encodeURIComponent(`${folder}/`)}`,
      "resources",
    );
  }
  return files.filter(
    (file) =>
      (file.resource_type ?? "image") === "image" &&
      (file.type ?? "upload") === "upload",
  );
}

/** Every string a note can hold an image URL in, Trash included. Secret pages are encrypted (D72). */
const DELIVERY_URL =
  /https:\/\/res\.cloudinary\.com\/[^/\s"'\\]+\/image\/upload\/([^\s"'\\<>)]+)/g;

/** Public ids linked in `text`; same rule as `cloudinaryIdsIn` in src/lib/cloudinary.ts. */
function cloudinaryIdsIn(text) {
  const ids = new Set();
  for (const match of text.matchAll(DELIVERY_URL)) {
    const parts = match[1].split(/[?#]/)[0].split("/");
    const version = parts.findIndex((part) => /^v\d+$/.test(part));
    const id = parts
      .slice(version + 1)
      .join("/")
      .replace(/\.[a-z0-9]+$/i, "");
    if (!id) continue;
    try {
      ids.add(decodeURIComponent(id));
    } catch {
      ids.add(id);
    }
  }
  return ids;
}

async function referencedNotes(uid) {
  const [notes, shares] = await Promise.all([
    db.collection(`users/${uid}/notes`).get(),
    db.collection(`users/${uid}/shares`).get(),
  ]);
  const parts = [];
  const secretNoteIds = new Set();
  for (const note of notes.docs) {
    const data = note.data();
    // Encrypted Secret pages cannot be scanned for URLs; keep images uploaded to them.
    if (data.secret) secretNoteIds.add(note.id);
    if (typeof data.content === "string") parts.push(data.content);
    // Background (D65) and cover (D83) image links.
    for (const imageUrl of [data.background?.imageUrl, data.cover?.imageUrl]) {
      if (typeof imageUrl === "string") parts.push(imageUrl);
    }
  }
  // Keep images still referenced by active (unexpired) Snapshot/Live shared notes (D96).
  const now = Date.now();
  const activeTokens = shares.docs
    .filter((d) => {
      const exp = d.data().expiresAt;
      const ms = exp && typeof exp.toMillis === "function" ? exp.toMillis() : 0;
      return ms > now;
    })
    .map((d) => d.id);
  for (let i = 0; i < activeTokens.length; i += 100) {
    const refs = activeTokens
      .slice(i, i + 100)
      .map((token) => db.doc(`sharedNotes/${token}`));
    const sharedSnaps = await db.getAll(...refs);
    for (const snap of sharedSnaps) {
      if (!snap.exists) continue;
      const data = snap.data();
      if (typeof data.content === "string") parts.push(data.content);
      for (const imageUrl of [
        data.background?.imageUrl,
        data.cover?.imageUrl,
      ]) {
        if (typeof imageUrl === "string") parts.push(imageUrl);
      }
    }
  }
  return { text: parts.join("\n"), secretNoteIds };
}

/**
 * Deletes Cloudinary resources in chunks of 100 and returns the set of
 * publicIds confirmed deleted (or already not_found) by Cloudinary.
 */
async function deleteFiles(publicIds) {
  const confirmed = new Set();
  for (let i = 0; i < publicIds.length; i += 100) {
    const chunk = publicIds.slice(i, i + 100);
    const query = chunk
      .map((id) => `public_ids[]=${encodeURIComponent(id)}`)
      .join("&");
    const res = await cloudinary(`/resources/image/upload?${query}`, {
      method: "DELETE",
    });
    const map = res && typeof res.deleted === "object" ? res.deleted : null;
    if (map) {
      for (const [id, status] of Object.entries(map)) {
        if (status === "deleted" || status === "not_found") {
          confirmed.add(id);
        }
      }
    }
    if (res?.partial) {
      console.warn(
        `::warning::Cloudinary returned partial=true while deleting ${chunk.length} files; only confirmed deletions will be removed from Firestore.`,
      );
    }
  }
  return confirmed;
}

const docId = (publicId) => publicId.split("/").pop() || publicId;

/** Firestore batches hold at most 500 writes: commits every 400. */
function writer() {
  let batch = db.batch();
  let count = 0;
  const commits = [];
  return {
    set: (ref, data) => add(() => batch.set(ref, data)),
    update: (ref, data) => add(() => batch.update(ref, data)),
    delete: (ref) => add(() => batch.delete(ref)),
    done: async () => {
      if (count > 0) commits.push(batch.commit());
      await Promise.all(commits);
    },
  };
  function add(write) {
    write();
    count++;
    if (count === 400) {
      commits.push(batch.commit());
      batch = db.batch();
      count = 0;
    }
  }
}

async function cleanAccount(uid, budget) {
  const tag = short(uid);
  const files = await accountFiles(uid);
  // A failed read must never look like "no references": skip the account.
  const { text, secretNoteIds } = await referencedNotes(uid);
  const linked = cloudinaryIdsIn(text);
  const records = new Map(
    (await db.collection(`users/${uid}/images`).get()).docs.map((d) => [
      d.id,
      d,
    ]),
  );
  const limit = Date.now() - UNUSED_DAYS * 24 * 60 * 60 * 1000;
  const batch = writer();
  const expired = [];
  const requested = [];
  const seen = new Set();
  let marked = 0;
  let inUse = 0;

  for (const file of files) {
    const ref = db.doc(`users/${uid}/images/${docId(file.public_id)}`);
    seen.add(ref.id);
    const record = records.get(ref.id);
    // A link written another way (no version) is still found by a plain search.
    // Images whose owning note was converted to a Secret page stay protected.
    const ownerNoteId = record?.get("noteId");
    const used =
      linked.has(file.public_id) ||
      text.includes(file.public_id) ||
      (typeof ownerNoteId === "string" &&
        ownerNoteId !== "" &&
        secretNoteIds.has(ownerNoteId));
    if (!record) {
      // Registered by the cleanup: the upload's own write failed (D77).
      batch.set(ref, {
        publicId: file.public_id,
        url: file.secure_url ?? "",
        bytes: Math.round(file.bytes ?? 0),
        width: Math.round(file.width ?? 0),
        height: Math.round(file.height ?? 0),
        noteId: "",
        createdAt: file.created_at
          ? Timestamp.fromDate(new Date(file.created_at))
          : Timestamp.now(),
        ...(used ? {} : { unusedSince: Timestamp.now() }),
      });
      if (used) inUse++;
      else marked++;
      continue;
    }
    const since = record.get("unusedSince");
    const asked = record.get("deleteRequestedAt");
    if (used) {
      inUse++;
      if (since || asked) {
        // In use again: no longer unused, and a delete asked in Images (D79) is dropped.
        batch.update(ref, {
          unusedSince: FieldValue.delete(),
          deleteRequestedAt: FieldValue.delete(),
        });
      }
    } else if (asked) {
      // Asked in Images (D79): deleted now, without the 30 days.
      requested.push({ publicId: file.public_id, ref });
    } else if (!since) {
      batch.update(ref, { unusedSince: Timestamp.now() });
      marked++;
    } else if (since.toMillis() <= limit) {
      expired.push({ publicId: file.public_id, ref });
    }
  }
  // Records whose file is gone (deleted in the Cloudinary console): removed when deleting is on.
  const stale = deleting
    ? [...records.keys()].filter((id) => !seen.has(id))
    : [];
  for (const id of stale) batch.delete(records.get(id).ref);
  await batch.done();

  const result = {
    tag,
    files: files.length,
    inUse,
    marked,
    expired: expired.length,
    requested: requested.length,
    stale: stale.length,
    deleted: 0,
    tripped: false,
  };
  // Asked deletions are the owner's choice; only the 30-day ones are capped by share.
  let candidates = expired;
  if (
    expired.length > SHARE_MIN_FILES &&
    expired.length > files.length * MAX_SHARE
  ) {
    result.tripped = true;
    candidates = [];
  }
  if (!deleting || budget <= 0) return result;
  const toDelete = [...requested, ...candidates].slice(0, budget);
  if (toDelete.length === 0) return result;
  const confirmed = await deleteFiles(toDelete.map((e) => e.publicId));
  const deletedEntries = toDelete.filter((e) => confirmed.has(e.publicId));
  if (deletedEntries.length > 0) {
    const remove = writer();
    for (const e of deletedEntries) remove.delete(e.ref);
    await remove.done();
  }
  result.deleted = deletedEntries.length;
  return result;
}

async function main() {
  console.log(
    `Image cleanup: ${deleting ? "DELETE" : "report only (CLEANUP_DELETE is not true)"}`,
  );
  const folders = await listAll(`/folders/${ROOT_FOLDER}`, "folders").catch(
    (error) => {
      if (error.status === 404) return [];
      throw error;
    },
  );
  let budget = MAX_DELETES_PER_RUN;
  let failed = false;
  let limitWarned = false;
  for (const folder of folders) {
    const uid = folder.name;
    // Firebase uids only; anything else in the folder is not ours to touch.
    if (!/^[A-Za-z0-9]{1,128}$/.test(uid)) continue;
    try {
      const r = await cleanAccount(uid, budget);
      budget -= r.deleted;
      console.log(
        `account ${r.tag}: ${r.files} files, ${r.inUse} in use, ${r.marked} newly unused, ` +
          `${r.expired} unused ${UNUSED_DAYS}+ days, ${r.requested} asked to delete, ` +
          `${r.deleted} deleted, ${r.stale} stale records removed`,
      );
      if (r.tripped) {
        failed = true;
        console.error(
          `::error::account ${r.tag}: ${r.expired} of ${r.files} files would be deleted; nothing deleted. Check before the next run.`,
        );
      }
    } catch (error) {
      failed = true;
      console.error(`::error::account ${short(uid)} skipped: ${error.message}`);
    }
    if (budget <= 0 && !limitWarned) {
      limitWarned = true;
      console.error(
        "::warning::Deletion limit for this run reached; the rest waits for the next run.",
      );
    }
  }
  if (failed) process.exitCode = 1;
}

await main();
