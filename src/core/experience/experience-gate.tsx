"use client"

import type { ReactNode } from "react"

import { useExperienceTier } from "./use-experience-tier"

/** Mostra il contenuto solo in modalità Esperta (`pro`), evitando ternari sparsi. */
export function ProOnly({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const { isPro } = useExperienceTier()
  return isPro ? children : fallback
}

/** Mostra il contenuto solo in modalità Guidata (`guided`). */
export function GuidedOnly({ children }: { children: ReactNode }) {
  const { isGuided } = useExperienceTier()
  return isGuided ? children : null
}
