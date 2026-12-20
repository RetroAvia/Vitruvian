"use client"

import Link from "next/link"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { NavItem } from "@/config/nav"
import { cn } from "@/lib/utils"

interface NavLinkProps {
  item: NavItem
  active: boolean
  collapsed: boolean
}

export function NavLink({ item, active, collapsed }: NavLinkProps) {
  const Icon = item.icon

  const link = (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-10 items-center gap-3 rounded-xl px-3 text-[13.5px] font-medium outline-none transition-colors",
        "focus-visible:ring-2 focus-visible:ring-ring",
        active ? "text-foreground" : "text-muted-foreground hover:bg-sidebar-accent/55 hover:text-foreground",
        collapsed && "justify-center px-0",
      )}
    >
      {/* Indicatore attivo: solo CSS (opacità + scala), nessuna libreria di animazione */}
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 rounded-xl bg-neon/10 ring-1 ring-inset ring-neon/30 shadow-[0_0_24px_-6px_var(--neon)] transition-all duration-300 ease-out",
          active ? "scale-100 opacity-100" : "scale-95 opacity-0",
        )}
      />
      <span
        aria-hidden
        className={cn(
          "absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-neon shadow-[0_0_12px_var(--neon)] transition-all duration-300 ease-out",
          active ? "opacity-100" : "h-0 opacity-0",
        )}
      />
      <Icon
        className={cn(
          "relative size-[18px] shrink-0 transition-colors",
          active ? "text-neon" : "text-muted-foreground group-hover:text-foreground",
        )}
        strokeWidth={active ? 2.25 : 1.75}
      />
      {!collapsed && <span className="relative truncate">{item.label}</span>}
    </Link>
  )

  if (!collapsed) return link

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={12}>
        {item.label}
      </TooltipContent>
    </Tooltip>
  )
}
