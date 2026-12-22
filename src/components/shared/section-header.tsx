import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

interface SectionHeaderProps {
  title: string
  description?: string
  icon?: LucideIcon
  actions?: ReactNode
  className?: string
  id?: string
}

/** Titolo di sezione fuori dalle card: dà struttura alla pagina. */
export function SectionHeader({ title, description, icon: Icon, actions, className, id }: SectionHeaderProps) {
  return (
    <div className={cn("mb-3.5 flex flex-col gap-2 border-b border-border/50 pb-2.5 sm:mb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-3", className)}>
      <div className="flex items-start gap-3">
        {Icon && (
          <span className="mt-0.5 grid size-8.5 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-neon/18 via-accent/65 to-transparent text-neon ring-1 ring-inset ring-neon/26 shadow-[inset_0_1px_0_0_rgb(255_255_255/0.1),0_8px_18px_-12px_var(--neon)]">
            <Icon className="size-4" />
          </span>
        )}
        <div>
          <h2 id={id} className="font-display text-[15.5px] font-semibold tracking-tight text-foreground sm:text-[16.5px]">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground sm:text-[13px]">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
