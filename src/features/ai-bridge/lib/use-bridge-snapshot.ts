"use client"

import { useMemo } from "react"

import { useHealthContext } from "@/features/advice/hooks/use-health-context"
import { buildSnapshot, type SnapshotSections } from "@/features/coach/coach-data"
import { useDietPlans, usePlanTree } from "@/features/nutrition/api/nutrition"

const ALL_SECTIONS: SnapshotSections = {
  body: true,
  labs: true,
  medical: true,
  supplements: true,
  training: true,
  diet: true,
}

export function useBridgeSnapshot(sections: SnapshotSections = ALL_SECTIONS): string {
  const { input } = useHealthContext()
  const plansQ = useDietPlans()
  const activeDiet = (plansQ.data ?? []).find((p) => p.is_active) ?? null
  const dietTreeQ = usePlanTree(activeDiet?.id ?? null)

  return useMemo(
    () => (input ? buildSnapshot(input, dietTreeQ.data?.days ?? null, sections) : ""),
    [input, dietTreeQ.data, sections],
  )
}
