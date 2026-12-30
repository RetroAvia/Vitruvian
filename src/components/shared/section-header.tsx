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
    <div className={cn("mb-3.5 flex flex-col gap-2 sm:mb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-3", className)}>
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon && (
          <span className="surface-inset mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl text-primary">
            <Icon className="size-4" strokeWidth={1.9} />
          </span>
        )}
        <div className="min-w-0">
          <h2 id={id} className="font-display text-[17px] font-semibold tracking-tight text-foreground sm:text-[18px]">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground sm:text-[13px]">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
