import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

export type CardAccent = "none" | "neon" | "gain" | "warn" | "bia" | "danger"

const ACCENT_LINE: Record<Exclude<CardAccent, "none">, string> = {
  neon: "via-neon/50",
  gain: "via-gain/50",
  warn: "via-warn/50",
  bia: "via-bia/50",
  danger: "via-danger/50",
}

const ACCENT_WASH: Record<Exclude<CardAccent, "none">, string> = {
  neon: "from-neon/[0.04]",
  gain: "from-gain/[0.04]",
  warn: "from-warn/[0.04]",
  bia: "from-bia/[0.04]",
  danger: "from-danger/[0.04]",
}

/** Superficie base Precision Biometric: nitida, tattile, zero backdrop-filter (60/120fps). */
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
        "relative min-w-0 max-w-full rounded-2xl",
        accent !== "none" && "overflow-hidden",
        className,
      )}
      {...props}
    >
      {accent !== "none" && (
        <>
          <span
            aria-hidden
            className={cn("pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b to-transparent opacity-50", ACCENT_WASH[accent])}
          />
          <span
            aria-hidden
            className={cn("pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent opacity-80", ACCENT_LINE[accent])}
          />
        </>
      )}
      {children}
    </div>
  )
}

export function GlassCardHeader({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex items-start justify-between gap-4 p-4 pb-0 sm:p-5 sm:pb-0", className)} {...props} />
}

export function GlassCardTitle({ className, ...props }: ComponentProps<"h3">) {
  return <h3 className={cn("text-sm font-semibold tracking-tight text-foreground/95", className)} {...props} />
}

export function GlassCardContent({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("p-4 sm:p-5", className)} {...props} />
}
