import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "@/lib/firestore";
import { useSnapshotQuery } from "@/lib/use-snapshot-query";
import { useUid } from "@/features/auth/auth-context";
import { isFontFamily, type FontFamily } from "./fonts";

export type { FontFamily };
export type FontSize = "sm" | "md" | "lg";

/** `users/{uid}/preferences/settings`, synced across devices. */
export type Settings = {
  fontFamily: FontFamily;
  fontSize: FontSize;
};

export const DEFAULT_SETTINGS: Settings = {
  fontFamily: "sans",
  fontSize: "md",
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
          const settings = { ...DEFAULT_SETTINGS, ...snap.data() };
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
