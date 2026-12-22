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
      <div className="flex min-w-0 items-start gap-3 sm:gap-4">
        {Icon && (
          <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-neon/24 via-bia/14 to-transparent text-neon ring-1 ring-inset ring-neon/35 shadow-[inset_0_1px_0_0_rgb(255_255_255/0.14),0_12px_28px_-14px_var(--neon)] sm:mt-0 sm:size-12 sm:rounded-2xl">
            <Icon className="size-4.5 sm:size-5.5" />
          </span>
        )}
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-0.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-neon/95 sm:mb-1 sm:text-[11px]">
              <span aria-hidden className="size-1.5 rounded-full bg-neon shadow-[0_0_8px_var(--neon)]" />
              {eyebrow}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <h1 className="font-display text-[21px] font-semibold leading-tight tracking-tight sm:text-[30px]">{title}</h1>
            {badge}
          </div>
          {description && <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-muted-foreground sm:mt-1.5 sm:text-sm">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
