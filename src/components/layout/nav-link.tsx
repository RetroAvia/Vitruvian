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
        "group relative flex h-10 items-center gap-3 rounded-xl px-3 text-[13.5px] font-medium outline-none transition-all duration-150",
        "focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-foreground/[0.08] text-foreground shadow-[inset_0_1px_0_0_rgb(255_255_255/0.12)] ring-1 ring-inset ring-foreground/[0.09] dark:bg-white/[0.10] dark:ring-white/[0.12]"
          : "text-muted-foreground hover:bg-foreground/[0.045] hover:text-foreground dark:hover:bg-white/[0.055]",
        collapsed && "justify-center px-0",
      )}
    >
      <Icon
        className={cn(
          "relative size-[18px] shrink-0 transition-colors",
          active ? "text-primary" : "text-muted-foreground group-hover:text-foreground",
        )}
        strokeWidth={active ? 2.2 : 1.75}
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
