"use client"

import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ThemeProvider, useTheme } from "next-themes"
import { useEffect, useState, type ReactNode } from "react"

import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { normalizePaletteId, useUiStore } from "@/stores/ui-store"

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000, // i dati biometrici cambiano raramente
        gcTime: 24 * 60 * 60_000, // restano in memoria (e nella copia locale) anche le pagine non aperte: utile offline
        refetchOnWindowFocus: false,
        retry: 1,
      },
      mutations: { retry: 0 },
    },
  })
}

const THEME_COLORS = { light: "#F7F8FA", dark: "#090B0E" } as const

function ThemeColorSync() {
  const { resolvedTheme } = useTheme()
  useEffect(() => {
    if (!resolvedTheme) return
    const color = resolvedTheme === "light" ? THEME_COLORS.light : THEME_COLORS.dark
    const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    if (metas.length === 0) {
      const m = document.createElement("meta")
      m.name = "theme-color"
      m.content = color
      document.head.appendChild(m)
      return
    }
    for (const meta of metas) {
      meta.removeAttribute("media")
      meta.content = color
    }
  }, [resolvedTheme])
  return null
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient)

  const palette = useUiStore((s) => s.palette)

  // Reidrata lo store UI solo lato client (vedi skipHydration)
  useEffect(() => {
    void useUiStore.persist.rehydrate()
    // app aperta già senza rete: TanStack parte "online" finché non arriva un evento
    onlineManager.setOnline(navigator.onLine)
  }, [])

  // Sincronizza la palette colori selezionata sul tag <html>
  useEffect(() => {
    document.documentElement.dataset.palette = normalizePaletteId(palette)
  }, [palette])

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
      <ThemeColorSync />
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={150}>
          {children}
          <Toaster
            position="top-center"
            richColors
            closeButton
            offset={{ top: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
            mobileOffset={{ top: "calc(env(safe-area-inset-top, 0px) + 0.75rem)", left: "12px", right: "12px" }}
          />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
