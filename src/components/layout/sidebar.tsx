"use client"

import { PanelLeftClose, PanelLeftOpen, Search } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { Logo } from "@/components/brand/logo"
import { isActivePath, NAV_GROUPS, SETTINGS_ITEM } from "@/config/nav"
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

  return (
    <aside
      aria-label="Navigazione principale"
      className={cn(
        "glass-strong no-print fixed inset-y-3 left-3 z-40 hidden flex-col overflow-hidden rounded-[22px] border shadow-[var(--shadow-raised)] lg:flex",
        "transition-[width] duration-300 ease-out",
        collapsed ? "w-[68px]" : "w-[256px]",
      )}
    >
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px card-hairline opacity-70" />
      <Link
        href="/dashboard"
        className={cn("flex h-16 items-center rounded-t-[22px] outline-none focus-visible:ring-2 focus-visible:ring-ring", collapsed ? "justify-center" : "px-4")}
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
            className="surface-inset flex h-9 w-full items-center gap-2 rounded-xl px-2.5 text-xs text-muted-foreground outline-none transition-colors hover:border-neon/35 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Search className="size-3.5 shrink-0 text-neon/80" />
            <span className="flex-1 truncate text-left">Cerca rapido…</span>
            <kbd className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-[9.5px] text-muted-foreground">Ctrl K</kbd>
          </button>
        </div>
      )}

      <nav className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group, idx) => (
          <div key={group.label} className="space-y-0.5">
            {collapsed ? (
              idx > 0 && <div className="mx-auto mb-2 h-px w-6 bg-sidebar-border" aria-hidden />
            ) : (
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground/65">
                {group.label}
              </p>
            )}
            {group.items.map((item) => (
              <NavLink key={item.href} item={item} active={isActivePath(pathname, item.href)} collapsed={collapsed} />
            ))}
          </div>
        ))}
      </nav>

      <div className="space-y-1.5 border-t border-sidebar-border px-3 py-3">
        {!collapsed && (
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-sidebar-border bg-background/40 p-1 text-[11px]" role="group" aria-label="Livello interfaccia">
            <button
              type="button"
              aria-pressed={experienceMode === "guided"}
              onClick={() => setExperienceMode("guided")}
              className={cn(
                "rounded-lg py-1 font-medium transition-colors",
                experienceMode === "guided" ? "bg-gain/15 text-gain" : "text-muted-foreground hover:text-foreground",
              )}
            >
              Guidata
            </button>
            <button
              type="button"
              aria-pressed={experienceMode === "pro"}
              onClick={() => setExperienceMode("pro")}
              className={cn(
                "rounded-lg py-1 font-medium transition-colors",
                experienceMode === "pro" ? "bg-neon/15 text-neon" : "text-muted-foreground hover:text-foreground",
              )}
            >
              Esperta
            </button>
          </div>
        )}
        <NavLink item={SETTINGS_ITEM} active={isActivePath(pathname, SETTINGS_ITEM.href)} collapsed={collapsed} />
        {!collapsed && (
          <div className="surface-inset mt-2 flex items-center gap-3 rounded-xl p-2.5 transition-colors hover:border-neon/25">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-neon/85 to-bia/85 text-[11px] font-bold text-primary-foreground ring-1 ring-inset ring-white/20 shadow-[0_6px_16px_-6px_var(--neon)]">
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
            "outline-none hover:bg-sidebar-accent/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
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
