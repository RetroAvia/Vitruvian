"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef } from "react"

import { findHubForPath, isActivePath } from "@/config/nav"
import { cn } from "@/lib/utils"

/**
 * Navigazione secondaria contestuale dell'Hub attivo (route-backed: usa <nav> + <Link aria-current="page">,
 * mai ARIA tablist). Scorre su una singola riga su mobile con indicatore inferiore geometrico (WCAG 1.4.1).
 */
export function HubSubNav() {
  const pathname = usePathname()
  const hub = findHubForPath(pathname)
  const activeRef = useRef<HTMLAnchorElement>(null)

  const activeHref = hub?.items.find((item) => isActivePath(pathname, item.href))?.href

  useEffect(() => {
    if (!activeHref) return
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [activeHref])

  if (!hub || hub.items.length <= 1) return null

  return (
    <nav
      aria-label={`Sezioni ${hub.label}`}
      className="hub-subnav no-print no-scrollbar -mx-3.5 mb-4 flex items-center gap-1 overflow-x-auto border-b border-border/80 px-3.5 pb-px sm:mx-0 sm:mb-5 sm:px-0"
    >
      {hub.items.map((item) => {
        const active = isActivePath(pathname, item.href)
        const Icon = item.icon
        return (
          <Link
            key={item.href}
            ref={active ? activeRef : undefined}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-[13px] font-medium outline-none transition-colors",
              "focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-ring",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className={cn("size-3.5 shrink-0", active ? "text-primary" : "opacity-75")} strokeWidth={active ? 2.2 : 1.8} />
            <span>{item.short}</span>
          </Link>
        )
      })}
    </nav>
  )
}
