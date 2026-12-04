import { lazy, Suspense } from "react";
import {
  closeSuggestionData,
  useSuggestionDataOpen,
} from "./suggestion-data-request";

// Loaded on first open, with the word counts it reads.
const SuggestionDataDialog = lazy(() => import("./suggestion-data-dialog"));

export function SuggestionDataHost() {
  const open = useSuggestionDataOpen();
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <SuggestionDataDialog onClose={closeSuggestionData} />
    </Suspense>
  );
}
