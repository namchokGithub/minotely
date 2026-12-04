import { lazy, Suspense } from "react";
import { closeImages, useImagesOpen } from "./images-request";

// Loaded on first open: the list, thumbnails and usage check stay out of the main bundle.
const ImagesDialog = lazy(() => import("./images-dialog"));

export function ImagesDialogHost() {
  const open = useImagesOpen();
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <ImagesDialog onClose={closeImages} />
    </Suspense>
  );
}
