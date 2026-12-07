import * as React from "react";
import { Tooltip as TooltipPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";
import { shortcut } from "@/lib/shortcuts";

function TooltipProvider({
  delayDuration = 250,
  skipDelayDuration = 200,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delayDuration={delayDuration}
      skipDelayDuration={skipDelayDuration}
      {...props}
    />
  );
}

function Tooltip({
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />;
}

function TooltipTrigger({
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
}

function TooltipContent({
  className,
  sideOffset = 6,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={cn(
          "z-50 inline-flex items-center gap-1.5 rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background shadow-md transition-opacity duration-(--motion-fast) ease-(--ease-calm) data-[state=closed]:opacity-0",
          className,
        )}
        {...props}
      >
        {children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
}

/** Hover tooltip for toolbar & floating menu icon buttons, with optional shortcut pill. */
function HintTooltip({
  label,
  keys,
  side = "bottom",
  children,
}: {
  label: string;
  /** Shortcut string like "Mod+B", or a raw display string when `rawKeys` is not needed. */
  keys?: string;
  side?: "top" | "bottom" | "left" | "right";
  children: React.ReactElement;
}) {
  const hint = keys ? shortcut(keys).label : null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>
        <span>{label}</span>
        {hint && <span className="opacity-70">{hint}</span>}
      </TooltipContent>
    </Tooltip>
  );
}

export {
  HintTooltip,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
};
