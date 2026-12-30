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
    <div className={cn("mb-5 flex flex-col gap-3 sm:mb-7 sm:gap-4 lg:flex-row lg:items-end lg:justify-between", className)}>
      <div className="flex min-w-0 items-start gap-3 sm:gap-3.5">
        {Icon && (
          <span className="surface-inset mt-0.5 grid size-10 shrink-0 place-items-center rounded-2xl text-primary sm:mt-0 sm:size-12">
            <Icon className="size-5 sm:size-5.5" strokeWidth={1.85} />
          </span>
        )}
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground sm:mb-1">
              {eyebrow}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <h1 className="font-display text-2xl font-semibold leading-tight tracking-tight sm:text-[32px]">{title}</h1>
            {badge}
          </div>
          {description && <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted-foreground sm:mt-1.5 sm:text-sm">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
