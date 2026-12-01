"use client"

import { TriangleAlert } from "lucide-react"

import { Button } from "@/components/ui/button"

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="it" className="dark">
      <body className="flex min-h-dvh items-center justify-center bg-background p-6 text-foreground">
        <div className="max-w-md space-y-4 rounded-2xl border bg-card p-6 text-center shadow-xl">
          <div className="mx-auto grid size-12 place-items-center rounded-xl bg-danger/10 text-danger ring-1 ring-inset ring-danger/25">
            <TriangleAlert className="size-6" />
          </div>
          <h1 className="text-lg font-semibold">Qualcosa è andato storto</h1>
          <p className="text-sm text-muted-foreground">
            {error.message || "Errore imprevisto durante il caricamento dell'applicazione."}
          </p>
          <Button onClick={reset} className="rounded-xl">
            Riprova
          </Button>
        </div>
      </body>
    </html>
  )
}
