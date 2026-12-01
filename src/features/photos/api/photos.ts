"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { useSessionUser } from "@/components/layout/session-user-context"
import { queryKeys } from "@/lib/query-keys"
import { createClient } from "@/lib/supabase/client"
import type { ProgressPhoto } from "@/types/domain"

import { processProgressImage } from "../lib/image-process"

const BUCKET = "progress-photos"
const missingSchema = (code?: string) => code === "42P01" || code === "PGRST205" || code === "42703"

export type PhotoCategory = "physique" | "skincare" | "hair" | "other"
export type PhotoAngle =
  | "front"
  | "side"
  | "back"
  | "face_front"
  | "face_left"
  | "face_right"
  | "crown"
  | "hairline"
  | "other"

export function useProgressPhotos() {
  return useQuery({
    queryKey: queryKeys.photos.list,
    staleTime: 2 * 60_000,
    queryFn: async (): Promise<ProgressPhoto[]> => {
      const { data, error } = await createClient()
        .from("progress_photos")
        .select("*")
        .order("photo_date", { ascending: false })
        .order("created_at", { ascending: false })
      if (error) {
        if (missingSchema(error.code)) return []
        throw new Error(error.message)
      }
      return data ?? []
    },
  })
}

export function usePhotoSignedUrls(paths: string[]) {
  const uniquePaths = Array.from(new Set(paths.filter(Boolean))).sort()
  return useQuery({
    queryKey: queryKeys.photos.urls(uniquePaths),
    enabled: uniquePaths.length > 0,
    staleTime: 3 * 60_000,
    gcTime: 4 * 60_000,
    queryFn: async (): Promise<Record<string, string>> => {
      if (uniquePaths.length === 0) return {}
      const { data, error } = await createClient().storage.from(BUCKET).createSignedUrls(uniquePaths, 300)
      if (error) throw new Error(error.message)
      const map: Record<string, string> = {}
      for (const item of data ?? []) {
        if (item.path && item.signedUrl) map[item.path] = item.signedUrl
      }
      return map
    },
  })
}

export function useUploadProgressPhoto() {
  const user = useSessionUser()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      file: File
      photo_date: string
      category: PhotoCategory
      angle: PhotoAngle
      notes?: string | null
    }) => {
      const sb = createClient()
      const processed = await processProgressImage(input.file)
      const id = crypto.randomUUID()
      const storagePath = `${user.id}/${id}.${processed.ext}`
      const thumbPath = `${user.id}/${id}_thumb.${processed.ext}`

      const { error: upFullErr } = await sb.storage.from(BUCKET).upload(storagePath, processed.fullBlob, {
        contentType: processed.contentType,
        upsert: false,
      })
      if (upFullErr) throw new Error(upFullErr.message)

      const { error: upThumbErr } = await sb.storage.from(BUCKET).upload(thumbPath, processed.thumbBlob, {
        contentType: processed.contentType,
        upsert: false,
      })
      if (upThumbErr) {
        await sb.storage.from(BUCKET).remove([storagePath])
        throw new Error(upThumbErr.message)
      }

      const { data, error: dbErr } = await sb
        .from("progress_photos")
        .insert({
          id,
          user_id: user.id,
          photo_date: input.photo_date,
          category: input.category,
          angle: input.angle,
          storage_path: storagePath,
          thumb_path: thumbPath,
          notes: input.notes?.trim() || null,
        })
        .select("*")
        .single()

      if (dbErr) {
        await sb.storage.from(BUCKET).remove([storagePath, thumbPath])
        throw new Error(dbErr.message)
      }

      return data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.photos.list })
      qc.invalidateQueries({ queryKey: ["photos", "urls"] })
    },
  })
}

export function useDeleteProgressPhoto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (photo: ProgressPhoto) => {
      const sb = createClient()
      const paths = [photo.storage_path, photo.thumb_path].filter((p): p is string => Boolean(p))
      if (paths.length > 0) {
        const { error: stErr } = await sb.storage.from(BUCKET).remove(paths)
        if (stErr && !stErr.message.toLowerCase().includes("not found")) {
          throw new Error(stErr.message)
        }
      }
      const { error } = await sb.from("progress_photos").delete().eq("id", photo.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.photos.list })
      qc.invalidateQueries({ queryKey: ["photos", "urls"] })
    },
  })
}
