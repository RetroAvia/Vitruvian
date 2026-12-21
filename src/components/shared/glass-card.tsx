import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

export type CardAccent = "none" | "neon" | "gain" | "warn" | "bia" | "danger"

const ACCENT_LINE: Record<Exclude<CardAccent, "none">, string> = {
  neon: "via-neon/55",
  gain: "via-gain/55",
  warn: "via-warn/55",
  bia: "via-bia/55",
  danger: "via-danger/55",
}

/** Superficie base dell'interfaccia: vetro con gradiente direzionale, bordo sottile e riflesso superiore. */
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
        "relative rounded-2xl sm:rounded-[22px]",
        accent !== "none" && "overflow-hidden",
        className,
      )}
      {...props}
    >
      {accent !== "none" && (
        <span
          aria-hidden
          className={cn("pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent opacity-90", ACCENT_LINE[accent])}
        />
      )}
      {children}
    </div>
  )
}

export function GlassCardHeader({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex items-start justify-between gap-4 p-4 pb-0 sm:p-5 sm:pb-0", className)} {...props} />
}

export function GlassCardTitle({ className, ...props }: ComponentProps<"h3">) {
  return <h3 className={cn("text-sm font-semibold text-foreground/95", className)} {...props} />
}

export function GlassCardContent({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("p-4 sm:p-5", className)} {...props} />
}
