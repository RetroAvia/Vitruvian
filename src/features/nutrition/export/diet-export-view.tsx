"use client"

import { ArrowLeft, Download, FileText, Salad, TriangleAlert } from "lucide-react"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"

import { useSessionUser } from "@/components/layout/session-user-context"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { NativeSelect } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { useBiometricReport } from "@/features/biometrics/hooks/use-biometric-report"
import { cn } from "@/lib/utils"

import { useDietPlans, usePlanTree } from "../api/nutrition"
import { useDietRecipes } from "../api/recipes"
import { buildDietDocument, pdfFileName } from "./build-diet-document"
import { DietDocument, type DietDocumentOptions } from "./diet-document"

const OPTIONS_KEY = "vitruvian-diet-pdf-options"
const DEFAULT_OPTIONS: DietDocumentOptions = { body: true, insights: true, variants: true, recipes: true }

const TOGGLES: Array<{ key: keyof DietDocumentOptions; label: string }> = [
  { key: "body", label: "Dati BIA" },
  { key: "insights", label: "Osservazioni e consigli" },
  { key: "variants", label: "Pasti alternativi" },
  { key: "recipes", label: "Ricettario" },
]

export function DietExportView({ initialPlanId }: { initialPlanId?: string }) {
  const user = useSessionUser()
  const plansQ = useDietPlans()
  const plans = plansQ.data ?? []
  const [selected, setSelected] = useState<string | null>(initialPlanId ?? null)
  const planId =
    (selected && plans.some((p) => p.id === selected) ? selected : null) ?? plans.find((p) => p.is_active)?.id ?? plans[0]?.id ?? null
  const treeQ = usePlanTree(planId)
  const recipesQ = useDietRecipes(planId)
  const { report, profile, isPending: bioPending } = useBiometricReport()

  const [options, setOptions] = useState<DietDocumentOptions>(DEFAULT_OPTIONS)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(OPTIONS_KEY)
      if (raw) setOptions({ ...DEFAULT_OPTIONS, ...(JSON.parse(raw) as Partial<DietDocumentOptions>) })
    } catch {
      /* preferenze non disponibili */
    }
  }, [])
  function toggle(key: keyof DietDocumentOptions) {
    setOptions((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      try {
        localStorage.setItem(OPTIONS_KEY, JSON.stringify(next))
      } catch {
        /* ignora */
      }
      return next
    })
  }

  const data = useMemo(
    () =>
      treeQ.data
        ? buildDietDocument({ tree: treeQ.data, recipes: recipesQ.data ?? [], report, profile, fallbackName: user.displayName })
        : null,
    [treeQ.data, recipesQ.data, report, profile, user.displayName],
  )

  async function exportPdf() {
    if (!data) return
    const prevTitle = document.title
    // Il browser propone il titolo della pagina come nome del file PDF
    document.title = pdfFileName(data)
    const restore = () => {
      document.title = prevTitle
      window.removeEventListener("afterprint", restore)
    }
    window.addEventListener("afterprint", restore)
    try {
      await document.fonts?.ready
    } catch {
      /* font già pronti */
    }
    window.print()
    // Safari iOS non emette sempre afterprint
    window.setTimeout(restore, 4000)
  }

  const header = (
    <PageHeader
      icon={FileText}
      eyebrow="Nutrizione"
      title="Esporta la dieta in PDF"
      description="Il piano completo, con alternative, varianti, consigli e ricettario, insieme ai dati della tua ultima bioimpedenza. Premi Scarica PDF e scegli Salva come PDF."
      className="no-print"
      actions={
        <>
          <Button asChild variant="outline" className="rounded-xl">
            <Link href="/nutrition">
              <ArrowLeft className="size-4" /> Nutrizione
            </Link>
          </Button>
          <Button className="rounded-xl" onClick={() => void exportPdf()} disabled={!data}>
            <Download className="size-4" /> Scarica PDF
          </Button>
        </>
      }
    />
  )

  if (plansQ.isPending || (planId && (treeQ.isPending || recipesQ.isPending)) || bioPending) {
    return (
      <>
        {header}
        <Skeleton className="mx-auto h-[900px] max-w-[210mm] rounded-2xl" />
      </>
    )
  }
  if (plansQ.error || treeQ.error) {
    return (
      <>
        {header}
        <EmptyState icon={TriangleAlert} title="Impossibile caricare il piano" description={(plansQ.error ?? treeQ.error)?.message} />
      </>
    )
  }
  if (!data) {
    return (
      <>
        {header}
        <EmptyState
          icon={Salad}
          title="Nessun piano alimentare"
          description="Importa prima la dieta dall'AI Bridge: poi potrai esportarla in PDF."
          action={
            <Button asChild className="rounded-xl">
              <Link href="/bridge?tab=diet">Importa la dieta</Link>
            </Button>
          }
        />
      </>
    )
  }

  const basePages = 1 + data.days.length
  const hasRecipesShown = options.recipes && data.recipes.length > 0

  return (
    <>
      {header}
      <div className="no-print mx-auto mb-5 flex max-w-[210mm] flex-col gap-3 rounded-2xl border bg-card/60 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sezioni da includere">
          {TOGGLES.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={options[t.key]}
              onClick={() => toggle(t.key)}
              className={cn(
                "h-8 rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                options[t.key] ? "border-neon/40 bg-neon/10 text-neon" : "text-muted-foreground line-through decoration-1 hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
          <span className="ml-1 text-[11px] text-muted-foreground">
            {basePages} pag.{hasRecipesShown ? " + ricettario" : ` (${Math.ceil(basePages / 2)} fogli F/R)`}
          </span>
        </div>
        {plans.length > 1 && (
          <NativeSelect aria-label="Piano da esportare" value={planId ?? ""} onChange={(e) => setSelected(e.target.value)} className="h-9 rounded-lg sm:w-64">
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.is_active ? " (attivo)" : ""}
              </option>
            ))}
          </NativeSelect>
        )}
      </div>
      {options.body && !data.body && (
        <p className="no-print mx-auto mb-4 max-w-[210mm] rounded-xl surface-inset px-4 py-2.5 text-xs text-muted-foreground">
          Nessuna visita registrata: il PDF conterrà solo il piano alimentare.
        </p>
      )}
      <DietDocument data={data} options={options} />
    </>
  )
}
