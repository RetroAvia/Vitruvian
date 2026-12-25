"use client"

import * as DialogPrimitive from "@radix-ui/react-dialog"
import { LayoutGrid, Monitor, Moon, Search, Sun, Volume2, VolumeX, X } from "lucide-react"
import { useTheme } from "next-themes"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"

import { isActivePath, MOBILE_NAV, NAV_GROUPS, SETTINGS_ITEM } from "@/config/nav"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import { PALETTES, useUiStore } from "@/stores/ui-store"

import { openCommandPalette } from "./command-palette"

/** Tab bar inferiore per smartphone (sotto il breakpoint lg) + foglio "Altro" con tutte le sezioni. */
export function MobileNav() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const { theme, setTheme } = useTheme()
  const soundEnabled = useUiStore((s) => s.soundEnabled)
  const setSoundEnabled = useUiStore((s) => s.setSoundEnabled)
  const palette = useUiStore((s) => s.palette)
  const setPalette = useUiStore((s) => s.setPalette)
  const experienceMode = useUiStore((s) => s.experienceMode)
  const setExperienceMode = useUiStore((s) => s.setExperienceMode)
  const inMore = !MOBILE_NAV.some((i) => isActivePath(pathname, i.href))

  const tab =
    "relative flex h-[58px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[10.5px] font-medium outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ring"
  const pill =
    "absolute inset-x-1.5 inset-y-1 rounded-xl bg-neon/12 ring-1 ring-inset ring-neon/28 shadow-[0_0_16px_-6px_var(--neon)] transition-all duration-300 ease-out"

  return (
    <>
      <nav
        aria-label="Navigazione principale"
        className="glass-strong no-print fixed inset-x-2.5 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-40 overflow-hidden rounded-[22px] border shadow-[var(--shadow-raised)] lg:hidden"
      >
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px card-hairline opacity-65" />
        <ul className="grid grid-cols-5 p-1">
          {MOBILE_NAV.map((item) => {
            const active = isActivePath(pathname, item.href)
            const Icon = item.icon
            return (
              <li key={item.href} className="min-w-0">
                <Link href={item.href} aria-current={active ? "page" : undefined} className={cn(tab, active ? "text-neon" : "text-muted-foreground")}>
                  <span aria-hidden className={cn(pill, active ? "scale-100 opacity-100" : "scale-90 opacity-0")} />
                  <Icon className={cn("relative size-[19px] transition-transform duration-200", active && "-translate-y-0.5")} strokeWidth={active ? 2.25 : 1.8} />
                  <span className="relative max-w-full truncate">{item.short}</span>
                  {active && <span aria-hidden className="absolute bottom-1 size-1 rounded-full bg-neon shadow-[0_0_8px_var(--neon)]" />}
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
              className={cn(tab, "w-full", inMore ? "text-neon" : "text-muted-foreground")}
            >
              <span aria-hidden className={cn(pill, inMore ? "scale-100 opacity-100" : "scale-90 opacity-0")} />
              <LayoutGrid className={cn("relative size-[19px] transition-transform duration-200", inMore && "-translate-y-0.5")} strokeWidth={inMore ? 2.25 : 1.8} />
              <span className="relative max-w-full truncate">Altro</span>
              {inMore && <span aria-hidden className="absolute bottom-1 size-1 rounded-full bg-neon shadow-[0_0_8px_var(--neon)]" />}
            </button>
          </li>
        </ul>
      </nav>

      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 lg:hidden" />
          <DialogPrimitive.Content
            className="animate-sheet-up glass-strong fixed inset-x-0 bottom-0 z-50 max-h-[86dvh] overflow-y-auto overscroll-contain rounded-t-3xl border-t px-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-3 shadow-2xl outline-none lg:hidden"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted-foreground/30" aria-hidden />
            <div className="mb-3 flex items-center justify-between">
              <DialogPrimitive.Title className="text-base font-semibold">Tutte le sezioni</DialogPrimitive.Title>
              <DialogPrimitive.Close className="grid size-8 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
                <X className="size-4" />
                <span className="sr-only">Chiudi</span>
              </DialogPrimitive.Close>
            </div>
            <DialogPrimitive.Description className="sr-only">Navigazione completa dell&apos;app</DialogPrimitive.Description>

            {/* Azioni rapide smartphone: ricerca, tema, suoni */}
            <div className="mb-4 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  setTimeout(() => openCommandPalette(), 120)
                }}
                className="surface-inset flex h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-medium text-foreground/90 transition-transform active:scale-95"
              >
                <Search className="size-3.5 text-neon" />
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
                  <Monitor className="size-3.5 text-neon" />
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

            {/* Livello interfaccia + Palette colori */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/70 bg-background/40 p-2.5">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted/60 p-0.5 text-[11px]" role="group" aria-label="Livello interfaccia">
                <button
                  type="button"
                  onClick={() => {
                    setExperienceMode("guided")
                    playSound("tap")
                  }}
                  className={cn(
                    "rounded-lg px-2.5 py-1 font-medium transition-colors",
                    experienceMode === "guided" ? "bg-gain/18 text-gain" : "text-muted-foreground",
                  )}
                >
                  Guidata
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExperienceMode("pro")
                    playSound("tap")
                  }}
                  className={cn(
                    "rounded-lg px-2.5 py-1 font-medium transition-colors",
                    experienceMode === "pro" ? "bg-neon/18 text-neon" : "text-muted-foreground",
                  )}
                >
                  Esperta
                </button>
              </div>
              <div className="flex items-center gap-1.5" role="group" aria-label="Palette colori">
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
                    style={{ background: `linear-gradient(135deg, ${p.swatches[0]} 50%, ${p.swatches[1]} 50%)` }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {[...NAV_GROUPS, { label: "Account", items: [SETTINGS_ITEM] }].map((g) => (
                <div key={g.label}>
                  <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/80">{g.label}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {g.items.map((item) => {
                      const active = isActivePath(pathname, item.href)
                      const Icon = item.icon
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setOpen(false)}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex min-h-[58px] items-center gap-2.5 rounded-2xl border p-3 outline-none transition-all active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring",
                            active ? "border-neon/40 bg-neon/10 shadow-[0_0_20px_-10px_var(--neon)]" : "surface-inset hover:border-border",
                          )}
                        >
                          <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl ring-1 ring-inset", active ? "bg-neon/15 text-neon ring-neon/30" : "bg-muted/60 text-muted-foreground ring-border/70")}>
                            <Icon className="size-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium">{item.label}</span>
                            <span className="block truncate text-[11px] text-muted-foreground">{item.description}</span>
                          </span>
                        </Link>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  )
}
