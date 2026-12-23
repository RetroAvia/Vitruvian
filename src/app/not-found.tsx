import { Compass, Dumbbell } from "lucide-react"
import Link from "next/link"

import { LogoMark } from "@/components/brand/logo"
import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <GlassCard raised accent="neon" className="w-full max-w-md p-8 text-center">
        <LogoMark className="mx-auto size-12" />
        <p className="mt-6 font-display text-5xl font-semibold text-gradient">404</p>
        <h1 className="mt-2 text-lg font-semibold">Pagina non trovata</h1>
        <p className="mt-1 text-sm text-muted-foreground">L&apos;indirizzo non esiste o è stato spostato.</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Button asChild className="rounded-xl">
            <Link href="/dashboard">
              <Compass className="size-4" /> Torna alla dashboard
            </Link>
          </Button>
          <Button asChild variant="outline" className="rounded-xl">
            <Link href="/training">
              <Dumbbell className="size-4" /> Vai all&apos;allenamento
            </Link>
          </Button>
        </div>
      </GlassCard>
    </main>
  )
}
