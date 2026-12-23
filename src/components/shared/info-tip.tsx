"use client"

import { HelpCircle } from "lucide-react"
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

import { GLOSSARY, type GlossaryKey } from "@/config/glossary"
import { cn } from "@/lib/utils"

interface InfoTipProps {
  term?: GlossaryKey | string
  text?: string
  className?: string
}

interface TipCoords {
  left: number
  top: number
  width: number
  below: boolean
}

/**
 * Icona informativa accessibile su desktop (hover/focus) e smartphone (tap toggle).
 * Renderizza in portal con posizionamento viewport-clamped per non essere mai tagliata
 * da card con overflow-hidden o uscire dai bordi su smartphone.
 */
export function InfoTip({ term, text, className }: InfoTipProps) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState<TipCoords | null>(null)
  const rootRef = useRef<HTMLSpanElement | null>(null)
  const btnRef = useRef<HTMLButtonElement | null>(null)
  const popRef = useRef<HTMLSpanElement | null>(null)
  const popId = useId()

  const copy = text ?? (term && term in GLOSSARY ? GLOSSARY[term as GlossaryKey] : undefined)

  const updatePosition = useCallback(() => {
    const el = btnRef.current ?? rootRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const vw = window.innerWidth
    const width = Math.min(240, Math.max(180, vw - 24))
    const rawLeft = rect.left + rect.width / 2 - width / 2
    const left = Math.max(12, Math.min(vw - width - 12, rawLeft))
    const below = rect.top < 110
    const top = below ? rect.bottom + 8 : rect.top - 8
    setCoords({ left, top, width, below })
  }, [])

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null)
      return
    }
    updatePosition()
  }, [open, updatePosition])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (rootRef.current?.contains(target) || popRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    const onScroll = () => setOpen(false)
    const onResize = () => updatePosition()

    document.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("keydown", onKey)
    window.addEventListener("scroll", onScroll, true)
    window.addEventListener("resize", onResize)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKey)
      window.removeEventListener("scroll", onScroll, true)
      window.removeEventListener("resize", onResize)
    }
  }, [open, updatePosition])

  if (!copy) return null

  return (
    <span
      ref={rootRef}
      className={cn("relative inline-flex items-center", className)}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setOpen(true)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setOpen(false)
      }}
    >
      <button
        ref={btnRef}
        type="button"
        aria-label={term ? `Informazioni su ${term.replace(/_/g, " ")}` : "Informazioni"}
        aria-expanded={open}
        aria-describedby={open ? popId : undefined}
        onFocus={() => setOpen(true)}
        onBlur={(e) => {
          const next = e.relatedTarget as Node | null
          if (!rootRef.current?.contains(next) && !popRef.current?.contains(next)) setOpen(false)
        }}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        className="inline-flex size-7 items-center justify-center rounded-full text-muted-foreground/75 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <HelpCircle className="size-3.5" />
      </button>
      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <span
            ref={popRef}
            id={popId}
            role="tooltip"
            style={{
              position: "fixed",
              left: coords.left,
              top: coords.top,
              width: coords.width,
              transform: coords.below ? undefined : "translateY(-100%)",
            }}
            className="z-[70] rounded-xl border border-border/80 bg-popover px-3 py-2 text-xs font-normal leading-relaxed text-popover-foreground shadow-xl"
          >
            {copy}
          </span>,
          document.body,
        )}
    </span>
  )
}
