import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

export type CardAccent = "none" | "neon" | "gain" | "warn" | "bia" | "danger"

const ACCENT_LINE: Record<Exclude<CardAccent, "none">, string> = {
  neon: "via-neon/45",
  gain: "via-gain/45",
  warn: "via-warn/45",
  bia: "via-bia/45",
  danger: "via-danger/45",
}

const ACCENT_WASH: Record<Exclude<CardAccent, "none">, string> = {
  neon: "from-neon/[0.045]",
  gain: "from-gain/[0.045]",
  warn: "from-warn/[0.045]",
  bia: "from-bia/[0.045]",
  danger: "from-danger/[0.045]",
}

/** Superficie base dell'interfaccia: vetro stile Apple Spatial / Room-OS con bordo speculare 1px. */
export function GlassCard({
  className,
  raised,
  interactive,
  accent = "none",
  children,
  ...props
}: ComponentProps<"div"> & { raised?: boolean; interactive?: boolean; accent?: CardAccent }) {
  return (
    <div
      className={cn(
        raised ? "glass-raised" : "glass",
        interactive && "card-interactive",
        "relative rounded-[20px] sm:rounded-[24px]",
        accent !== "none" && "overflow-hidden",
        className,
      )}
      {...props}
    >
      {accent !== "none" && (
        <>
          <span
            aria-hidden
            className={cn("pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b to-transparent opacity-70", ACCENT_WASH[accent])}
          />
          <span
            aria-hidden
            className={cn("pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent opacity-65", ACCENT_LINE[accent])}
          />
        </>
      )}
      {children}
    </div>
  )
}

export function GlassCardHeader({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex items-start justify-between gap-4 p-4 pb-0 sm:p-6 sm:pb-0", className)} {...props} />
}

export function GlassCardTitle({ className, ...props }: ComponentProps<"h3">) {
  return <h3 className={cn("text-sm font-semibold tracking-tight text-foreground/95", className)} {...props} />
}

export function GlassCardContent({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("p-4 sm:p-6", className)} {...props} />
}
