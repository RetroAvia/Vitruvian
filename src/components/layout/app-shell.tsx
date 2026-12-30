"use client"

import { useEffect, useState, type ReactNode } from "react"

import { Skeleton } from "@/components/ui/skeleton"
import { UniversalOutboxProvider } from "@/core/offline/outbox-provider"
import { OutboxSync } from "@/features/training/session/outbox-sync"
import { WorkoutHost } from "@/features/training/session/workout-host"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"
import type { SessionUser } from "@/types/domain"

import { CommandPalette } from "./command-palette"
import { HubSubNav } from "./hub-subnav"
import { IdleLogout } from "./idle-logout"
import { MobileNav } from "./mobile-nav"
import { NetworkStatus } from "./network-status"
import { Onboarding } from "./onboarding"
import { QueryPersistence, useCacheOwner } from "./query-persistence"
import { SessionUserProvider } from "./session-user-context"
import { Sidebar } from "./sidebar"
import { Topbar } from "./topbar"

export function AppShell({ user, children }: { user: SessionUser; children: ReactNode }) {
  useCacheOwner(user.id)
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  const collapsed = useUiStore((s) => s.sidebarCollapsed)

  return (
    <SessionUserProvider user={user}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Vai al contenuto
      </a>

      <Sidebar />

      <div
        className={cn(
          "flex min-h-dvh w-full min-w-0 max-w-full flex-col overflow-x-clip transition-[padding] duration-200 ease-out",
          collapsed ? "lg:pl-[84px]" : "lg:pl-[268px]",
          "print:pl-0",
        )}
      >
        <Topbar />
        <main
          id="main"
          className="mx-auto w-full min-w-0 max-w-[1360px] flex-1 px-3.5 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-16 lg:pt-8 xl:px-10"
        >
          {ready && <HubSubNav />}
          {ready ? children : <PageFallback />}
        </main>
      </div>

      <MobileNav />
      <CommandPalette />
      <IdleLogout />
      <QueryPersistence userId={user.id} />
      <WorkoutHost userId={user.id} />
      <OutboxSync userId={user.id} />
      <UniversalOutboxProvider userId={user.id} />
      <NetworkStatus />
      <Onboarding />
    </SessionUserProvider>
  )
}

function PageFallback() {
  return (
    <div aria-busy="true" aria-label="Caricamento">
      <Skeleton className="mb-2 h-4 w-24 rounded-full" />
      <Skeleton className="mb-8 h-8 w-64 rounded-lg" />
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  )
}
