import type { Metadata } from "next"
import { Suspense } from "react"

import { Skeleton } from "@/components/ui/skeleton"
import { DietExportView } from "@/features/nutrition/export/diet-export-view"

export const metadata: Metadata = { title: "Esporta dieta PDF" }

export default async function NutritionPdfPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[] }>
}) {
  const { plan } = await searchParams
  const initialPlanId = typeof plan === "string" ? plan : undefined

  return (
    <Suspense fallback={<Skeleton className="mx-auto h-[900px] max-w-[210mm] rounded-2xl" />}>
      <DietExportView initialPlanId={initialPlanId} />
    </Suspense>
  )
}
