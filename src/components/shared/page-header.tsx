import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

interface PageHeaderProps {
  eyebrow?: string
  title: string
  description?: string
  icon?: LucideIcon
  badge?: ReactNode
  actions?: ReactNode
  className?: string
}

export function PageHeader({ eyebrow, title, description, icon: Icon, badge, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("mb-5 flex flex-col gap-3 sm:mb-8 sm:gap-4 lg:flex-row lg:items-end lg:justify-between", className)}>
      <div className="flex min-w-0 items-start gap-3.5 sm:gap-4">
        {Icon && (
          <span className="hidden size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-neon/20 via-bia/15 to-transparent text-neon ring-1 ring-inset ring-neon/28 shadow-[0_12px_28px_-14px_var(--neon)] sm:grid">
            <Icon className="size-5.5" />
          </span>
        )}
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.22em] text-neon/90 sm:text-[11px]">{eyebrow}</p>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-[22px] font-semibold leading-tight tracking-tight sm:text-[30px]">{title}</h1>
            {badge}
          </div>
          {description && <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted-foreground sm:mt-1.5 sm:text-sm">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
