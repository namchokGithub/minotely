import type { CSSProperties } from "react";
import { useUiStore } from "@/stores/ui-store";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from "lucide-react";

const Toaster = ({ ...props }: ToasterProps) => {
  // App theme lives in the UI store, not next-themes (D28).
  const theme = useUiStore((state) => state.theme);

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4 text-emerald-600" />,
        info: <InfoIcon className="size-4 text-sky-600" />,
        warning: <TriangleAlertIcon className="size-4 text-amber-600" />,
        error: <OctagonXIcon className="size-4 text-destructive" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as CSSProperties
      }
      toastOptions={{
        classNames: {
          // Easy to notice on any page: solid card, clear border, deeper shadow.
          toast:
            "cn-toast !border-foreground/10 !shadow-[0_10px_30px_-6px_rgb(0_0_0/0.25),0_2px_6px_rgb(0_0_0/0.08)]",
          title: "!font-medium",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
