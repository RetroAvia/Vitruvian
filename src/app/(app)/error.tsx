"use client"

import { Compass, RotateCcw, TriangleAlert } from "lucide-react"
import Link from "next/link"
import { useEffect } from "react"

import { EmptyState } from "@/components/shared/empty-state"
import { Button } from "@/components/ui/button"

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <EmptyState
      icon={TriangleAlert}
      title="Qualcosa è andato storto"
      description={error.message || "Errore imprevisto durante il caricamento della pagina."}
      action={
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button onClick={reset} variant="outline" className="rounded-xl">
            <RotateCcw className="size-4" /> Riprova
          </Button>
          <Button asChild className="rounded-xl">
            <Link href="/dashboard">
              <Compass className="size-4" /> Torna alla dashboard
            </Link>
          </Button>
        </div>
      }
    />
  )
}
