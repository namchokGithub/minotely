import {
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firestore";
import { useSnapshotQuery } from "@/lib/use-snapshot-query";
import { useUid } from "@/features/auth/auth-context";
import {
  formatRecoveryKey,
  fromBase64,
  newDataKey,
  newRecoveryBytes,
  newSalt,
  parseRecoveryKey,
  passwordKey,
  PBKDF2_ITERATIONS,
  recoveryWrapKey,
  toBase64,
  toSealed,
  unwrapDataKey,
  wrapDataKey,
  type Sealed,
} from "./crypto";
import { unlockSession } from "./vault-session";

/**
 * `users/{uid}/preferences/vault` (D72): what unlocks Secret pages. Only the
 * data key wrapped twice (by the master password, by the recovery key) and
 * the password's salt are stored; never a password or a usable key.
 */
export type Vault = {
  version: 1;
  salt: string;
  iterations: number;
  passwordWrap: Sealed;
  recoveryWrap: Sealed;
};

export const MIN_PASSWORD_LENGTH = 8;

const vaultDoc = (uid: string) => doc(db, "users", uid, "preferences", "vault");

function toVault(data: Record<string, unknown> | undefined): Vault | null {
  if (
    !data ||
    typeof data.salt !== "string" ||
    typeof data.iterations !== "number" ||
    !toSealed(data.passwordWrap) ||
    !toSealed(data.recoveryWrap)
  ) {
    return null;
  }
  return {
    version: 1,
    salt: data.salt,
    iterations: data.iterations,
    passwordWrap: toSealed(data.passwordWrap) as Sealed,
    recoveryWrap: toSealed(data.recoveryWrap) as Sealed,
  };
}

/** The vault, null when Secret pages are not set up; undefined while loading. */
export function useVault(): Vault | null | undefined {
  const uid = useUid();
  const { data } = useSnapshotQuery<Vault | null>(
    ["vault", uid],
    (onData, onError) =>
      onSnapshot(
        vaultDoc(uid),
        (snap) => onData(toVault(snap.data())),
        onError,
      ),
  );
  return data;
}

/** Thrown when a password or recovery key does not open the vault. */
export class WrongKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WrongKeyError";
  }
}

/**
 * Sets up Secret pages: a new data key, wrapped by `password` and by a new
 * recovery key. Unlocks this tab and returns the recovery key, shown once.
 * Refuses if a vault exists (another device set one up), so its key is never replaced.
 */
export async function createVault(
  uid: string,
  password: string,
): Promise<string> {
  const salt = newSalt();
  const recovery = newRecoveryBytes();
  const dataKey = await newDataKey();
  const [passwordWrap, recoveryWrap] = await Promise.all([
    passwordKey(password, salt).then((key) => wrapDataKey(dataKey, key)),
    recoveryWrapKey(recovery).then((key) => wrapDataKey(dataKey, key)),
  ]);
  await runTransaction(db, async (transaction) => {
    const ref = vaultDoc(uid);
    if ((await transaction.get(ref)).exists()) {
      throw new Error(
        "Secret pages are already set up (perhaps on another device). Close this and unlock with that password.",
      );
    }
    transaction.set(ref, {
      version: 1,
      salt: toBase64(salt),
      iterations: PBKDF2_ITERATIONS,
      passwordWrap,
      recoveryWrap,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  unlockSession(uid, await reimport(dataKey));
  return formatRecoveryKey(recovery);
}

/** The data key from the master password; throws WrongKeyError if it is wrong. */
async function openWithPassword(
  vault: Vault,
  password: string,
  extractable = false,
): Promise<CryptoKey> {
  const key = await passwordKey(
    password,
    fromBase64(vault.salt),
    vault.iterations,
  );
  try {
    return await unwrapDataKey(vault.passwordWrap, key, extractable);
  } catch {
    throw new WrongKeyError("Wrong master password.");
  }
}

async function openWithRecovery(
  vault: Vault,
  recoveryKey: string,
): Promise<CryptoKey> {
  const bytes = parseRecoveryKey(recoveryKey);
  if (!bytes) throw new WrongKeyError("That is not a recovery key.");
  try {
    return await unwrapDataKey(
      vault.recoveryWrap,
      await recoveryWrapKey(bytes),
      true,
    );
  } catch {
    throw new WrongKeyError("Wrong recovery key.");
  }
}

/** A non-extractable copy of an extractable data key, for the unlocked session. */
async function reimport(dataKey: CryptoKey): Promise<CryptoKey> {
  const raw = await crypto.subtle.exportKey("raw", dataKey);
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

export async function unlockVault(uid: string, vault: Vault, password: string) {
  unlockSession(uid, await openWithPassword(vault, password));
}

/** Wraps the data key with a new password (new salt). Notes stay as they are. */
async function setPassword(uid: string, dataKey: CryptoKey, password: string) {
  const salt = newSalt();
  const passwordWrap = await wrapDataKey(
    dataKey,
    await passwordKey(password, salt),
  );
  await updateDoc(vaultDoc(uid), {
    salt: toBase64(salt),
    iterations: PBKDF2_ITERATIONS,
    passwordWrap,
    updatedAt: serverTimestamp(),
  });
}

export async function changePassword(
  uid: string,
  vault: Vault,
  current: string,
  next: string,
) {
  const dataKey = await openWithPassword(vault, current, true);
  await setPassword(uid, dataKey, next);
  unlockSession(uid, await reimport(dataKey));
}

/** Forgot the password: the recovery key opens the vault and sets a new password. */
export async function resetPasswordWithRecovery(
  uid: string,
  vault: Vault,
  recoveryKey: string,
  next: string,
) {
  const dataKey = await openWithRecovery(vault, recoveryKey);
  await setPassword(uid, dataKey, next);
  unlockSession(uid, await reimport(dataKey));
}

/** A new recovery key (the old one stops working); returns it, shown once. */
export async function newRecoveryKey(
  uid: string,
  vault: Vault,
  password: string,
): Promise<string> {
  const dataKey = await openWithPassword(vault, password, true);
  const recovery = newRecoveryBytes();
  const recoveryWrap = await wrapDataKey(
    dataKey,
    await recoveryWrapKey(recovery),
  );
  await updateDoc(vaultDoc(uid), {
    recoveryWrap,
    updatedAt: serverTimestamp(),
  });
  return formatRecoveryKey(recovery);
}
