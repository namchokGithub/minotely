# Security

Minotely is a static site; all access control lives in Firebase. Decisions: D22, D6, D17 (access), D72 (Secret pages), D76–D79 (images), D96
and D112 (public links), D111 (newer-build notes) in `docs/DECISIONS.md`.

## Model

- Any Google account can sign in. Each user can read and write only `users/{their uid}/…`, enforced by
  `firestore.rules` (sign-in provider must be `google.com`).
- Private data lives under `users/{uid}/…` (books, notes, preferences, shares, images). Public links use
  `sharedNotes/{token}` (D96) and an empty `shareTokens/{token}` tombstone (D112). Every other path is denied.
- Writes are shape-checked: allowed fields only, types, `paperStyle`/font enums, title ≤ 200, book name ≤ 80,
  ≤ 20 tags, and `createdAt` cannot change on update.
- **Secret pages (D72):** title, content and plain text are encrypted in the browser (AES-256-GCM, bound to the
  note id) with a key wrapped by the master password and by the recovery key in `preferences/vault`. Firestore
  holds only ciphertext; the rules require the plain fields to be empty, and the vault can never be deleted.
  A Secret page's title is never copied into other notes (Page lines and `@` links store "Secret page").
- **Public links (D96, D112):** `sharedNotes/{token}` holds a sanitized copy (no hidden comments, sub-page lines,
  block ids, upload ids, owner or note ids; `@` links as plain text). Anyone may get it by exact token until it
  expires (at most 30 days); it can never be listed. Only the account that first published a token can write it,
  and a stopped token can never be published again. Secret pages cannot be shared.
- **Delete protection (D126):** a note can be deleted for good only while it is in Trash (`deletedAt` set), so
  a bug or a stray request cannot delete a page in use. Delete forever waits for Undo and keeps a copy on the
  device first.
- **Images (D76–D79):** uploads go to Cloudinary with an unsigned upload preset; the browser never has the API
  secret. Image records allow only `deleteRequestedAt` to change; deletion runs in the image-cleanup workflow.
- **Page content:** links are limited to safe URL schemes, Mermaid runs with `securityLevel: "strict"`, KaTeX
  without `trust`, and Export HTML files carry a CSP of `default-src 'none'`.

## Manual rules check (Firebase Console → Firestore → Rules → Rules Playground)

Publish `firestore.rules` first. Use Authenticated requests with the provider `google.com`.

| Case                                                                                                | Expected |
| --------------------------------------------------------------------------------------------------- | -------- |
| Google user, get `users/<own uid>/notes/x`                                                          | Allow    |
| Google user, get `users/<other uid>/notes/x`                                                        | Deny     |
| Signed in with a provider other than `google.com`                                                   | Deny     |
| Unauthenticated read                                                                                | Deny     |
| Create note with an extra field                                                                     | Deny     |
| Create note with `paperStyle: "wood"`                                                               | Deny     |
| Create book with `color: "red; x"`                                                                  | Deny     |
| Update note changing `createdAt`                                                                    | Deny     |
| Delete own note with `deletedAt: null`                                                              | Deny     |
| Delete own note with `deletedAt` set (in Trash)                                                     | Allow    |
| Write `users/<own uid>/preferences/other`                                                           | Deny     |
| Write `users/<own uid>/somethingElse/x`                                                             | Deny     |
| Create `users/<own uid>/shares/<token>` alone (no `shareTokens/<token>` in the same batch)          | Deny     |
| Create `users/<own uid>/shares/<token>` where `sharedNotes/<token>` exists (another account's link) | Deny     |
| Get or delete `shareTokens/<token>`                                                                 | Deny     |
| Update `sharedNotes/<token>` without `users/<own uid>/shares/<token>`                               | Deny     |
| Unauthenticated get `sharedNotes/<token>` (unexpired)                                               | Allow    |
| Unauthenticated get `sharedNotes/<token>` (expired) or list `sharedNotes`                           | Deny     |
| Create note with `secret` and a non-empty `title`                                                   | Deny     |
| Delete `users/<own uid>/preferences/vault`                                                          | Deny     |
| Update `users/<own uid>/images/x` changing `url`                                                    | Deny     |

Then in the app: create, edit, pin, move, tag, delete, restore, empty Trash, change paper and font, import a
backup, make a page secret and back, upload and delete an image, and share, update, regenerate and stop a link —
every action must succeed. A failure shows as an Auto Save error or a console `permission-denied`.

## Recommended project settings

- Google Cloud Console → APIs & Services → Credentials: restrict the browser API key to HTTP referrers
  `https://<project-id>.web.app/*`, `https://<project-id>.firebaseapp.com/*` and `http://localhost:*/*`.
- Firebase Console → Authentication → Settings → Authorized domains: only `localhost`, `<project-id>.web.app`
  and `<project-id>.firebaseapp.com`.
- Deploy rules with `firebase deploy --only firestore:rules` (never from CI, D31). When a release changes both
  the rules and the client (as 1.8.0 does, D112), publish the rules and deploy the app together.
- The GitHub secret `FIREBASE_SERVICE_ACCOUNT_MINOTELY` can deploy Hosting: keep `production` protected
  (GitHub → Settings → Branches: require a pull request) and rotate the key if it leaks.
- `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` and `FIREBASE_SERVICE_ACCOUNT_CLEANUP` live only in GitHub
  Secrets (image-cleanup workflow). Never put them in `.env` or `VITE_*` variables: those are built into the
  public bundle. Files deleted from Cloudinary cannot be recovered.
- Watch usage in Firebase Console → Usage and billing; set a budget alert if the project is on the Blaze plan,
  since anyone with a Google account can create data.
- Optional: Firebase App Check (reCAPTCHA Enterprise) to block scripted traffic to Firestore.

## Known limits

- Anyone with a Google account can sign up and store data, which counts against the project's quota. Limiting
  sign-up needs Identity Platform blocking functions (Blaze plan) or going back to an allowlist.
- Unsaved drafts are stored unencrypted in the browser's IndexedDB until they sync. Sign out and clear site
  data on shared devices.
- Secret pages: drafts, local version history and suggestion words learned from them are plain text in this
  device's IndexedDB (D72). Titles copied into other notes before 1.8.0 stay in backups, local versions and
  snapshot shares made then.
- Share tokens stopped before the 1.8.0 rules have no tombstone; anyone who still has such a link could publish
  on it again (D112).
- Tabs still running a build older than 1.8.0 can turn a note with newer blocks into an empty page; reload
  every device after a deploy (D111).
