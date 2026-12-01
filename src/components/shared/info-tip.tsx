"use client"

import { HelpCircle } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"

import { GLOSSARY, type GlossaryKey } from "@/config/glossary"
import { cn } from "@/lib/utils"

interface InfoTipProps {
  term?: GlossaryKey | string
  text?: string
  className?: string
}

/**
 * Icona informativa accessibile su desktop (hover/focus) e smartphone (tap toggle),
 * compatibile con chiavi del GLOSSARY (`term`) o testo libero (`text`).
 */
export function InfoTip({ term, text, className }: InfoTipProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLSpanElement | null>(null)
  const popId = useId()

  const copy = text ?? (term && term in GLOSSARY ? GLOSSARY[term as GlossaryKey] : undefined)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  if (!copy) return null

  return (
    <span
      ref={rootRef}
      className={cn("relative inline-flex items-center", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={copy}
        aria-expanded={open}
        aria-controls={popId}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        className="inline-flex size-7 items-center justify-center rounded-full text-muted-foreground/75 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <HelpCircle className="size-3.5" />
      </button>
      {open && (
        <span
          id={popId}
          role="tooltip"
          className="absolute bottom-full left-1/2 z-50 mb-1.5 w-60 -translate-x-1/2 rounded-xl border border-border/80 bg-popover px-3 py-2 text-xs font-normal leading-relaxed text-popover-foreground shadow-lg"
        >
          {copy}
        </span>
      )}
    </span>
  )
}
