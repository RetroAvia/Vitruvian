import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

import { GlassCard } from "./glass-card"

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description?: string
  badge?: string
  action?: ReactNode
  className?: string
}

export function EmptyState({ icon: Icon, title, description, badge, action, className }: EmptyStateProps) {
  return (
    <GlassCard accent="neon" className={cn("flex flex-col items-center px-6 py-14 text-center", className)}>
      <div className="relative mb-6 grid size-20 place-items-center">
        <div aria-hidden className="absolute inset-0 rounded-full ring-1 ring-neon/10" />
        <div aria-hidden className="absolute inset-2 rounded-full ring-1 ring-neon/15" />
        <div aria-hidden className="absolute inset-3 rounded-2xl bg-neon/22 blur-xl" />
        <div className="relative grid size-14 place-items-center rounded-2xl border border-neon/35 bg-neon/12 shadow-[inset_0_1px_0_0_rgb(255_255_255/0.12)]">
          <Icon className="size-6 text-neon" />
        </div>
      </div>
      {badge && (
        <span className="mb-3 rounded-full border border-bia/30 bg-bia/10 px-2.5 py-0.5 text-[11px] font-medium text-bia">
          {badge}
        </span>
      )}
      <h2 className="text-lg font-semibold">{title}</h2>
      {description && <p className="mt-1.5 max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </GlassCard>
  )
}
