import { motion } from "motion/react";
import { DURATION, EASE_CALM, motionPreset, SPRING_CALM } from "@/lib/motion";

/**
 * The highlight of the selected item (book, sub-page tab, outline heading,
 * version), one shared element that slides from the old item to the new one
 * (D84). One spring everywhere; Minimal slides without overshoot. Reduced
 * motion and Disabled come from `MotionConfig`.
 */
export function ActiveIndicator({
  layoutId,
  className,
}: {
  layoutId: string;
  className: string;
}) {
  return (
    <motion.span
      layoutId={layoutId}
      aria-hidden="true"
      className={className}
      transition={
        motionPreset() === "minimal"
          ? { duration: DURATION.fast, ease: EASE_CALM }
          : SPRING_CALM
      }
    />
  );
}
