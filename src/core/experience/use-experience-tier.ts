"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useRef } from "react"

import { useProfile, useUpdateProfile } from "@/features/profile/api/profile"
import { queryKeys } from "@/lib/query-keys"
import { useUiStore, type ExperienceMode } from "@/stores/ui-store"
import type { Profile } from "@/types/domain"

function isExperienceMode(value: unknown): value is ExperienceMode {
  return value === "guided" || value === "pro"
}

/**
 * Sorgente unica del livello interfaccia per account ("guided" | "pro").
 * Legato a `profiles.experience_mode` su Supabase con aggiornamento ottimistico
 * locale in Zustand (nessun flash e funzionamento offline garantito).
 */
export function useExperienceTier() {
  const queryClient = useQueryClient()
  const profileQ = useProfile()
  const updateProfile = useUpdateProfile()
  const localMode = useUiStore((s) => s.experienceMode)
  const setLocalMode = useUiStore((s) => s.setExperienceMode)

  const remoteMode = isExperienceMode(profileQ.data?.experience_mode) ? profileQ.data.experience_mode : null
  const syncedKeyRef = useRef<string | null>(null)

  useEffect(() => {
    const profileId = profileQ.data?.id
    if (!profileId || !remoteMode || updateProfile.isPending) return
    const key = `${profileId}:${remoteMode}`
    if (syncedKeyRef.current === key) return
    syncedKeyRef.current = key
    if (useUiStore.getState().experienceMode !== remoteMode) {
      setLocalMode(remoteMode)
    }
  }, [profileQ.data?.id, remoteMode, updateProfile.isPending, setLocalMode])

  const setMode = useCallback(
    (next: ExperienceMode) => {
      const profileId = profileQ.data?.id
      if (profileId) syncedKeyRef.current = `${profileId}:${next}`
      setLocalMode(next)
      if (profileQ.data) {
        queryClient.setQueryData<Profile | null>(queryKeys.profile, (prev) =>
          prev ? { ...prev, experience_mode: next } : prev,
        )
      }
      // Aggiornamento silenzioso su Supabase: se offline o prima della migrazione non blocca la UX
      updateProfile.mutate({ experience_mode: next }, { onError: () => {} })
    },
    [profileQ.data, queryClient, setLocalMode, updateProfile],
  )

  const mode: ExperienceMode = updateProfile.isPending ? localMode : (remoteMode ?? localMode)

  return {
    mode,
    isPro: mode === "pro",
    isGuided: mode === "guided",
    setMode,
    isSyncing: updateProfile.isPending,
  }
}
