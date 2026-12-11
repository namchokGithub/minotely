import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "@/lib/firestore";
import { useSnapshotQuery } from "@/lib/use-snapshot-query";
import { useUid } from "@/features/auth/auth-context";
import {
  toCustomStatuses,
  type CustomStatus,
} from "@/features/notes/note-properties";
import { isFontFamily, type FontFamily } from "./fonts";

export type { FontFamily };
export type FontSize = "sm" | "md" | "lg";

/** `users/{uid}/preferences/settings`, synced across devices. */
export type Settings = {
  fontFamily: FontFamily;
  fontSize: FontSize;
  customStatuses: CustomStatus[];
};

export const DEFAULT_SETTINGS: Settings = {
  fontFamily: "sans",
  fontSize: "md",
  customStatuses: [],
};

const settingsDoc = (uid: string) =>
  doc(db, "users", uid, "preferences", "settings");

export function useSettings(): Settings {
  const uid = useUid();
  const { data } = useSnapshotQuery<Settings>(
    ["settings", uid],
    (onData, onError) =>
      onSnapshot(
        settingsDoc(uid),
        (snap) => {
          const raw = snap.data();
          const settings: Settings = {
            ...DEFAULT_SETTINGS,
            ...raw,
            customStatuses: toCustomStatuses(raw?.customStatuses),
          };
          // A font this build does not know (set by a newer one) shows as Sans.
          if (!isFontFamily(settings.fontFamily)) settings.fontFamily = "sans";
          onData(settings);
        },
        onError,
      ),
  );
  return data ?? DEFAULT_SETTINGS;
}

export function updateSettings(uid: string, settings: Partial<Settings>) {
  return setDoc(settingsDoc(uid), settings, { merge: true });
}
