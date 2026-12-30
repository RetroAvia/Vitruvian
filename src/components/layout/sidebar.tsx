"use client"

import { PanelLeftClose, PanelLeftOpen, Search } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { Logo } from "@/components/brand/logo"
import { HUBS, isActivePath, isHubActive, SETTINGS_ITEM } from "@/config/nav"
import { useExperienceTier } from "@/core/experience/use-experience-tier"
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
  const { mode: experienceMode, setMode: setExperienceMode } = useExperienceTier()

  return (
    <aside
      aria-label="Navigazione principale"
      className={cn(
        "glass-strong no-print fixed inset-y-3 left-3 z-40 hidden flex-col overflow-hidden rounded-2xl border shadow-[var(--shadow-raised)] lg:flex",
        "transition-[width] duration-200 ease-out",
        collapsed ? "w-[68px]" : "w-[252px]",
      )}
    >
      <Link
        href="/dashboard"
        className={cn(
          "flex h-16 items-center rounded-t-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring",
          collapsed ? "justify-center" : "px-4",
        )}
        aria-label="Vitruvian, vai a Oggi"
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
            <kbd className="rounded-md bg-background/70 px-1.5 py-0.5 font-mono text-[9.5px] text-muted-foreground">Ctrl K</kbd>
          </button>
        </div>
      )}

      <nav className="no-scrollbar flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {!collapsed && (
          <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/75">
            Hub
          </p>
        )}
        {HUBS.map((hub) => {
          const active = isHubActive(pathname, hub)
          const showSub = !collapsed && active && hub.items.length > 1
          return (
            <div key={hub.id} className="space-y-0.5">
              <NavLink item={hub} active={active} collapsed={collapsed} />
              {showSub && (
                <div className="ml-5 space-y-0.5 border-l border-sidebar-border py-1 pl-2.5">
                  {hub.items.map((item) => {
                    const subActive = isActivePath(pathname, item.href)
                    const Icon = item.icon
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={subActive ? "page" : undefined}
                        className={cn(
                          "flex h-8 items-center gap-2 rounded-lg px-2 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                          subActive
                            ? "bg-primary/10 text-primary"
                            : "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground",
                        )}
                      >
                        <Icon className="size-3.5 shrink-0 opacity-85" strokeWidth={subActive ? 2.2 : 1.75} />
                        <span className="truncate">{item.short}</span>
                      </Link>
                    )
                  })}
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
              onClick={() => setExperienceMode("guided")}
              className={cn(
                "rounded-lg py-1 font-medium transition-colors",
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
              onClick={() => setExperienceMode("pro")}
              className={cn(
                "rounded-lg py-1 font-medium transition-colors",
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
          <div className="surface-inset mt-1 flex items-center gap-3 rounded-xl p-2.5">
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
