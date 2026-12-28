"use client"

import { ChevronDown, PanelLeftClose, PanelLeftOpen, Search } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"

import { Logo } from "@/components/brand/logo"
import { isActivePath, PRIMARY_NAV, SECONDARY_NAV_GROUPS, SETTINGS_ITEM } from "@/config/nav"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

import { openCommandPalette } from "./command-palette"
import { NavLink } from "./nav-link"
import { useSessionUser } from "./session-user-context"
import { initials } from "./user-menu"

export function Sidebar() {
  const pathname = usePathname()
  const user = useSessionUser()
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const experienceMode = useUiStore((s) => s.experienceMode)
  const setExperienceMode = useUiStore((s) => s.setExperienceMode)

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {}
    for (const g of SECONDARY_NAV_GROUPS) {
      init[g.id] = g.items.some((item) => isActivePath(pathname, item.href))
    }
    return init
  })

  useEffect(() => {
    setOpenGroups((prev) => {
      const next = { ...prev }
      let changed = false
      for (const g of SECONDARY_NAV_GROUPS) {
        const hasActive = g.items.some((item) => isActivePath(pathname, item.href))
        if (hasActive && !next[g.id]) {
          next[g.id] = true
          changed = true
        } else if (experienceMode === "pro" && prev[g.id] === undefined) {
          next[g.id] = true
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [pathname, experienceMode])

  const handleModeChange = (mode: "guided" | "pro") => {
    setExperienceMode(mode)
    setOpenGroups(() => {
      const next: Record<string, boolean> = {}
      for (const g of SECONDARY_NAV_GROUPS) {
        next[g.id] = mode === "pro" || g.items.some((item) => isActivePath(pathname, item.href))
      }
      return next
    })
  }

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <aside
      aria-label="Navigazione principale"
      className={cn(
        "glass-strong no-print fixed inset-y-3 left-3 z-40 hidden flex-col overflow-hidden rounded-[24px] border shadow-[var(--shadow-raised)] lg:flex",
        "transition-[width] duration-300 ease-out",
        collapsed ? "w-[68px]" : "w-[258px]",
      )}
    >
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px card-hairline opacity-75" />
      <Link
        href="/dashboard"
        className={cn("flex h-16 items-center rounded-t-[24px] outline-none focus-visible:ring-2 focus-visible:ring-ring", collapsed ? "justify-center" : "px-4")}
        aria-label="Vitruvian, vai alla dashboard"
      >
        <Logo collapsed={collapsed} />
      </Link>

      <div className="mx-3 h-px bg-sidebar-border" />

      {!collapsed && (
        <div className="px-3 pt-3">
          <button
            type="button"
            onClick={openCommandPalette}
            className="surface-inset flex h-9 w-full items-center gap-2 rounded-xl px-2.5 text-xs text-muted-foreground outline-none transition-colors hover:border-foreground/20 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Search className="size-3.5 shrink-0 opacity-75" />
            <span className="flex-1 truncate text-left">Cerca rapido…</span>
            <kbd className="rounded-md bg-background/60 px-1.5 py-0.5 font-mono text-[9.5px] text-muted-foreground">Ctrl K</kbd>
          </button>
        </div>
      )}

      <nav className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-3 py-4">
        <div className="space-y-0.5">
          {!collapsed && (
            <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
              Quotidiano
            </p>
          )}
          {PRIMARY_NAV.map((item) => (
            <NavLink key={item.href} item={item} active={isActivePath(pathname, item.href)} collapsed={collapsed} />
          ))}
        </div>

        {SECONDARY_NAV_GROUPS.map((group) => {
          const hasActive = group.items.some((item) => isActivePath(pathname, item.href))
          const isExpanded = collapsed || Boolean(openGroups[group.id]) || hasActive
          return (
            <div key={group.id} className="space-y-0.5">
              {collapsed ? (
                <div className="mx-auto my-2 h-px w-6 bg-sidebar-border" aria-hidden />
              ) : (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={isExpanded}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className={cn(hasActive && "text-primary")}>{group.label}</span>
                  <ChevronDown
                    className={cn(
                      "size-3.5 transition-transform duration-200",
                      isExpanded ? "rotate-0" : "-rotate-90",
                    )}
                  />
                </button>
              )}
              {isExpanded && (
                <div className="space-y-0.5">
                  {group.items.map((item) => (
                    <NavLink key={item.href} item={item} active={isActivePath(pathname, item.href)} collapsed={collapsed} />
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </nav>

      <div className="space-y-2 border-t border-sidebar-border px-3 py-3">
        {!collapsed && (
          <div className="spatial-segmented grid grid-cols-2 gap-1 rounded-xl p-1 text-[11px]" role="group" aria-label="Livello interfaccia">
            <button
              type="button"
              aria-pressed={experienceMode === "guided"}
              onClick={() => handleModeChange("guided")}
              className={cn(
                "rounded-lg py-1 font-medium transition-all",
                experienceMode === "guided"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Guidata
            </button>
            <button
              type="button"
              aria-pressed={experienceMode === "pro"}
              onClick={() => handleModeChange("pro")}
              className={cn(
                "rounded-lg py-1 font-medium transition-all",
                experienceMode === "pro"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Esperta
            </button>
          </div>
        )}
        <NavLink item={SETTINGS_ITEM} active={isActivePath(pathname, SETTINGS_ITEM.href)} collapsed={collapsed} />
        {!collapsed && (
          <div className="surface-inset mt-1 flex items-center gap-3 rounded-xl p-2.5 transition-colors hover:border-foreground/15">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/15 text-[11px] font-bold text-primary ring-1 ring-inset ring-primary/25">
              {initials(user.displayName) || "?"}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium">{user.displayName}</p>
              <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? "Espandi barra laterale" : "Comprimi barra laterale"}
          className={cn(
            "flex h-9 w-full items-center gap-3 rounded-xl px-3 text-xs text-muted-foreground transition-colors",
            "outline-none hover:bg-foreground/[0.045] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
            collapsed && "justify-center px-0",
          )}
        >
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          {!collapsed && <span>Comprimi</span>}
        </button>
      </div>
    </aside>
  )
}
