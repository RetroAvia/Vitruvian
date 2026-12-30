"use client"

import * as DialogPrimitive from "@radix-ui/react-dialog"
import { LayoutGrid, Monitor, Moon, Search, Sun, Volume2, VolumeX, X } from "lucide-react"
import { useTheme } from "next-themes"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"

import { HUBS, isActivePath, isHubActive, MOBILE_NAV, SETTINGS_ITEM } from "@/config/nav"
import { useExperienceTier } from "@/core/experience/use-experience-tier"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import { PALETTES, useUiStore } from "@/stores/ui-store"

import { openCommandPalette } from "./command-palette"

/** Dock inferiore mobile (4 Hub quotidiani + foglio "Esplora" con tutti gli Hub e le sotto-sezioni). */
export function MobileNav() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const { theme, setTheme } = useTheme()
  const soundEnabled = useUiStore((s) => s.soundEnabled)
  const setSoundEnabled = useUiStore((s) => s.setSoundEnabled)
  const palette = useUiStore((s) => s.palette)
  const setPalette = useUiStore((s) => s.setPalette)
  const { mode: experienceMode, setMode: setExperienceMode } = useExperienceTier()
  const inMore = !MOBILE_NAV.some((hub) => isHubActive(pathname, hub))

  const tab =
    "relative flex h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10.5px] font-medium outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ring"
  const pill =
    "absolute inset-x-1.5 inset-y-1 rounded-xl bg-primary/12 ring-1 ring-inset ring-primary/20 transition-all duration-150 ease-out"

  return (
    <>
      <nav
        aria-label="Navigazione principale"
        className="spatial-pill no-print fixed inset-x-3 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-40 overflow-hidden rounded-2xl lg:hidden"
      >
        <ul className="grid grid-cols-5 p-1">
          {MOBILE_NAV.map((hub) => {
            const active = isHubActive(pathname, hub)
            const Icon = hub.icon
            return (
              <li key={hub.id} className="min-w-0">
                <Link
                  href={hub.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(tab, active ? "text-primary" : "text-muted-foreground")}
                >
                  <span aria-hidden className={cn(pill, active ? "scale-100 opacity-100" : "scale-95 opacity-0")} />
                  <Icon className="relative size-[19px]" strokeWidth={active ? 2.2 : 1.75} />
                  <span className="relative max-w-full truncate">{hub.short}</span>
                </Link>
              </li>
            )
          })}
          <li className="min-w-0">
            <button
              type="button"
              onClick={() => {
                setOpen(true)
                playSound("tap")
              }}
              aria-haspopup="dialog"
              className={cn(tab, "w-full", inMore ? "text-primary" : "text-muted-foreground")}
            >
              <span aria-hidden className={cn(pill, inMore ? "scale-100 opacity-100" : "scale-95 opacity-0")} />
              <LayoutGrid className="relative size-[19px]" strokeWidth={inMore ? 2.2 : 1.75} />
              <span className="relative max-w-full truncate">Esplora</span>
            </button>
          </li>
        </ul>
      </nav>

      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 lg:hidden" />
          <DialogPrimitive.Content className="animate-sheet-up glass-strong fixed inset-x-0 bottom-0 z-50 max-h-[86dvh] overflow-y-auto overscroll-contain rounded-t-3xl border-t px-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-3 shadow-2xl outline-none lg:hidden">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted-foreground/30" aria-hidden />
            <div className="mb-3 flex items-center justify-between">
              <DialogPrimitive.Title className="font-display text-lg font-semibold tracking-tight">Esplora Hub</DialogPrimitive.Title>
              <DialogPrimitive.Close className="grid size-8 place-items-center rounded-full text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
                <X className="size-4" />
                <span className="sr-only">Chiudi</span>
              </DialogPrimitive.Close>
            </div>
            <DialogPrimitive.Description className="sr-only">Navigazione completa dei 6 Hub di Vitruvian</DialogPrimitive.Description>

            <div className="mb-3.5 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  setTimeout(() => openCommandPalette(), 120)
                }}
                className="surface-inset flex h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-medium text-foreground/90 transition-transform active:scale-95"
              >
                <Search className="size-3.5 text-primary" />
                Cerca
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = theme === "dark" ? "light" : theme === "light" ? "system" : "dark"
                  setTheme(next)
                  playSound("tap")
                }}
                aria-label="Cambia tema (Scuro, Chiaro, Auto)"
                className="surface-inset flex h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-medium text-foreground/90 transition-transform active:scale-95"
              >
                {theme === "system" ? (
                  <Monitor className="size-3.5 text-primary" />
                ) : theme === "light" ? (
                  <Sun className="size-3.5 text-warn" />
                ) : (
                  <Moon className="size-3.5 text-bia" />
                )}
                {theme === "system" ? "Auto" : theme === "light" ? "Chiaro" : "Scuro"}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !soundEnabled
                  setSoundEnabled(next)
                  if (next) setTimeout(() => playSound("tap"), 40)
                }}
                className="surface-inset flex h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-medium text-foreground/90 transition-transform active:scale-95"
              >
                {soundEnabled ? <Volume2 className="size-3.5 text-gain" /> : <VolumeX className="size-3.5 text-muted-foreground" />}
                {soundEnabled ? "Suoni on" : "Muto"}
              </button>
            </div>

            <div className="surface-inset mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl p-2.5">
              <div className="spatial-segmented grid grid-cols-2 gap-1 rounded-xl p-0.5 text-[11px]" role="group" aria-label="Livello interfaccia">
                <button
                  type="button"
                  aria-pressed={experienceMode === "guided"}
                  onClick={() => {
                    setExperienceMode("guided")
                    playSound("tap")
                  }}
                  className={cn(
                    "rounded-lg px-2.5 py-1 font-medium transition-colors",
                    experienceMode === "guided" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
                  )}
                >
                  Guidata
                </button>
                <button
                  type="button"
                  aria-pressed={experienceMode === "pro"}
                  onClick={() => {
                    setExperienceMode("pro")
                    playSound("tap")
                  }}
                  className={cn(
                    "rounded-lg px-2.5 py-1 font-medium transition-colors",
                    experienceMode === "pro" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
                  )}
                >
                  Esperta
                </button>
              </div>
              <div className="flex items-center gap-2" role="group" aria-label="Accento interfaccia">
                {PALETTES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-label={p.label}
                    aria-pressed={palette === p.id}
                    onClick={() => {
                      setPalette(p.id)
                      playSound("tap")
                    }}
                    className={cn(
                      "size-6 rounded-full ring-2 ring-offset-2 ring-offset-background transition-transform active:scale-90",
                      palette === p.id ? "scale-105 ring-foreground" : "ring-transparent",
                    )}
                    style={{ background: p.swatches[0] }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {HUBS.filter((h) => h.items.length > 1).map((hub) => {
                const HubIcon = hub.icon
                const activeHub = isHubActive(pathname, hub)
                return (
                  <div
                    key={hub.id}
                    className={cn(
                      "rounded-2xl border p-3",
                      activeHub ? "border-primary/35 bg-primary/[0.04]" : "surface-inset",
                    )}
                  >
                    <Link
                      href={hub.href}
                      onClick={() => setOpen(false)}
                      className="mb-2.5 flex items-center gap-2.5 outline-none"
                    >
                      <span
                        className={cn(
                          "grid size-8 shrink-0 place-items-center rounded-xl",
                          activeHub ? "bg-primary/15 text-primary" : "bg-card text-muted-foreground",
                        )}
                      >
                        <HubIcon className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold leading-tight text-foreground">{hub.label}</p>
                        <p className="truncate text-[11px] text-muted-foreground">{hub.description}</p>
                      </div>
                    </Link>
                    <div className="flex flex-wrap gap-1.5">
                      {hub.items.map((item) => {
                        const active = isActivePath(pathname, item.href)
                        const ItemIcon = item.icon
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setOpen(false)}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                              "inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors",
                              active
                                ? "border-primary/45 bg-primary/12 text-foreground"
                                : "border-border bg-card text-muted-foreground hover:text-foreground",
                            )}
                          >
                            <ItemIcon className="size-3.5" />
                            <span>{item.short}</span>
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                )
              })}

              <Link
                href={SETTINGS_ITEM.href}
                onClick={() => setOpen(false)}
                aria-current={isActivePath(pathname, SETTINGS_ITEM.href) ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-2xl border p-3 transition-colors",
                  isActivePath(pathname, SETTINGS_ITEM.href)
                    ? "border-primary/35 bg-primary/[0.06]"
                    : "surface-inset hover:border-foreground/15",
                )}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-card text-muted-foreground">
                  <SETTINGS_ITEM.icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{SETTINGS_ITEM.label}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{SETTINGS_ITEM.description}</p>
                </div>
              </Link>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  )
}
