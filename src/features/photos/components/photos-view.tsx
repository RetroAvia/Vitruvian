"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeftRight, Camera, Eye, EyeOff, Layers, Plus, ShieldCheck, Sparkles, Trash2, TriangleAlert, X } from "lucide-react"
import dynamic from "next/dynamic"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { useCheckups } from "@/features/checkups/api/queries"
import { formatDate, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { ProgressPhoto } from "@/types/domain"

import {
  type PhotoAngle,
  type PhotoCategory,
  useDeleteProgressPhoto,
  usePhotoSignedUrls,
  useProgressPhotos,
  useUploadProgressPhoto,
} from "../api/photos"
import { BeforeAfterSlider } from "./before-after-slider"

const GhostCameraDialog = dynamic(() => import("./ghost-camera-dialog").then((m) => m.GhostCameraDialog), {
  ssr: false,
  loading: () => null,
})

const CATEGORY_TABS: Array<{ id: "all" | PhotoCategory; label: string }> = [
  { id: "all", label: "Tutte" },
  { id: "physique", label: "Fisico" },
  { id: "skincare", label: "Skincare" },
  { id: "hair", label: "Capelli" },
  { id: "other", label: "Altro" },
]

const ANGLE_LABELS: Record<PhotoAngle, string> = {
  front: "Fronte",
  side: "Profilo / Lato",
  back: "Schiena / Retro",
  face_front: "Viso frontale",
  face_left: "Viso sinistro",
  face_right: "Viso destro",
  crown: "Vertex / Corona",
  hairline: "Attaccatura / Frontale",
  other: "Altro",
}

export function PhotosView() {
  const photosQ = useProgressPhotos()
  const checkupsQ = useCheckups()
  const upload = useUploadProgressPhoto()
  const del = useDeleteProgressPhoto()

  const photos = photosQ.data ?? []
  const checkups = checkupsQ.data ?? []

  const [categoryFilter, setCategoryFilter] = useState<"all" | PhotoCategory>("all")
  const [angleFilter, setAngleFilter] = useState<"all" | PhotoAngle>("all")
  const [blurred, setBlurred] = useState(true)
  const [compareIds, setCompareIds] = useState<string[]>([])
  const [lightboxPhoto, setLightboxPhoto] = useState<ProgressPhoto | null>(null)
  const [confirmPhoto, setConfirmPhoto] = useState<ProgressPhoto | null>(null)

  const [file, setFile] = useState<File | null>(null)
  const [photoDate, setPhotoDate] = useState(todayISO())
  const [uploadCat, setUploadCat] = useState<PhotoCategory>("physique")
  const [uploadAngle, setUploadAngle] = useState<PhotoAngle>("front")
  const [notes, setNotes] = useState("")
  const [ghostOpen, setGhostOpen] = useState(false)

  const latestMatchingPhoto = useMemo(
    () =>
      photos
        .filter((p) => p.category === uploadCat && p.angle === uploadAngle)
        .toSorted((a, b) => b.photo_date.localeCompare(a.photo_date))[0] ?? null,
    [photos, uploadCat, uploadAngle],
  )

  const filtered = useMemo(
    () =>
      photos.filter((p) => {
        if (categoryFilter !== "all" && p.category !== categoryFilter) return false
        if (angleFilter !== "all" && p.angle !== angleFilter) return false
        return true
      }),
    [photos, categoryFilter, angleFilter],
  )

  const neededPaths = useMemo(() => {
    const out: string[] = []
    for (const p of filtered) {
      if (p.thumb_path) out.push(p.thumb_path)
      if (compareIds.includes(p.id) || lightboxPhoto?.id === p.id) out.push(p.storage_path)
    }
    if (ghostOpen && latestMatchingPhoto) out.push(latestMatchingPhoto.storage_path)
    return out
  }, [filtered, compareIds, lightboxPhoto, ghostOpen, latestMatchingPhoto])

  const urlsQ = usePhotoSignedUrls(neededPaths)
  const signedUrls = urlsQ.data ?? {}

  const comparePair = useMemo(() => {
    if (compareIds.length !== 2) return null
    const a = photos.find((p) => p.id === compareIds[0])
    const b = photos.find((p) => p.id === compareIds[1])
    if (!a || !b) return null
    return a.photo_date <= b.photo_date ? { before: a, after: b } : { before: b, after: a }
  }, [compareIds, photos])

  const header = (
    <PageHeader
      icon={Camera}
      eyebrow="Archivio Privato (MFA + Zero EXIF)"
      title="Foto Progressi"
      description="Le foto sono ridimensionate sul dispositivo (EXIF/GPS rimossi), cifrate in bucket privato con URL temporanei e protette da blur di privacy."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant={blurred ? "default" : "outline"} onClick={() => setBlurred((b) => !b)}>
            {blurred ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            {blurred ? "Privacy ON" : "Privacy OFF"}
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/skincare">
              <Sparkles className="size-4" />
              Skincare
            </Link>
          </Button>
        </div>
      }
    />
  )

  if (photosQ.isPending) {
    return (
      <>
        {header}
        <Skeleton className="h-96 rounded-2xl" />
      </>
    )
  }

  if (photosQ.error) {
    return (
      <>
        {header}
        <EmptyState icon={TriangleAlert} title="Impossibile caricare le foto" description={photosQ.error.message} />
      </>
    )
  }

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) {
      toast.error("Seleziona o scatta prima una foto")
      return
    }
    try {
      await upload.mutateAsync({
        file,
        photo_date: photoDate,
        category: uploadCat,
        angle: uploadAngle,
        notes,
      })
      setFile(null)
      setNotes("")
      toast.success("Foto caricata in archivio privato (metadati EXIF/GPS rimossi)")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore upload foto")
    }
  }

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= 2) return [prev[1]!, id]
      return [...prev, id]
    })
  }

  return (
    <>
      {header}
      <div className="space-y-6">
        <GlassCard className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold">Aggiungi foto</h2>
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="size-3.5 text-emerald-500" />
              Conversione locale WebP · zero metadati GPS/EXIF · mai salvate in cache offline
            </span>
          </div>

          <form onSubmit={handleUpload} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="sm:col-span-2 lg:col-span-2">
              <Label className="text-xs text-muted-foreground">Foto (galleria o fotocamera)</Label>
              <Input
                type="file"
                accept="image/*"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Data</Label>
              <Input type="date" value={photoDate} onChange={(e) => setPhotoDate(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Categoria</Label>
              <NativeSelect
                value={uploadCat}
                onChange={(e) => setUploadCat(e.target.value as PhotoCategory)}
                className="mt-1"
              >
                <option value="physique">Fisico</option>
                <option value="skincare">Skincare / Viso</option>
                <option value="hair">Capelli</option>
                <option value="other">Altro</option>
              </NativeSelect>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Angolo</Label>
              <NativeSelect
                value={uploadAngle}
                onChange={(e) => setUploadAngle(e.target.value as PhotoAngle)}
                className="mt-1"
              >
                {Object.entries(ANGLE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col justify-end">
              <Button type="submit" disabled={upload.isPending || !file}>
                <Plus className="size-4" />
                {upload.isPending ? "Caricamento..." : "Carica foto"}
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-6">
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Note opzionali (es. a digiuno al mattino, luce naturale, inizio ciclo creatina)..."
                className="min-w-0 flex-1"
              />
              {latestMatchingPhoto && (
                <Button type="button" variant="outline" size="sm" className="shrink-0 rounded-xl" onClick={() => setGhostOpen(true)}>
                  <Layers className="size-3.5" />
                  Guida Ghost Overlay
                </Button>
              )}
            </div>
          </form>
        </GlassCard>

        {ghostOpen && latestMatchingPhoto && (
          <GhostCameraDialog
            open={ghostOpen}
            onOpenChange={setGhostOpen}
            referenceUrl={signedUrls[latestMatchingPhoto.storage_path] ?? signedUrls[latestMatchingPhoto.thumb_path ?? ""]}
            referenceLabel={`${formatDate(latestMatchingPhoto.photo_date, "medium")} · ${ANGLE_LABELS[latestMatchingPhoto.angle as PhotoAngle] ?? latestMatchingPhoto.angle}`}
            onCapture={(captured) => setFile(captured)}
          />
        )}

        {comparePair && (
          <GlassCard className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="size-4 text-primary" />
                <h2 className="font-display text-lg font-semibold">Confronto Prima / Dopo</h2>
              </div>
              <Button type="button" size="sm" variant="ghost" onClick={() => setCompareIds([])}>
                <X className="size-4" />
                Chiudi confronto
              </Button>
            </div>
            <BeforeAfterSlider
              before={comparePair.before}
              after={comparePair.after}
              beforeUrl={signedUrls[comparePair.before.storage_path]}
              afterUrl={signedUrls[comparePair.after.storage_path]}
              blurred={blurred}
              checkups={checkups}
            />
          </GlassCard>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_TABS.map((t) => (
              <Button
                key={t.id}
                type="button"
                size="sm"
                variant={categoryFilter === t.id ? "default" : "outline"}
                onClick={() => setCategoryFilter(t.id)}
              >
                {t.label}
              </Button>
            ))}
          </div>

          <div className="w-full sm:w-[200px]">
            <NativeSelect
              value={angleFilter}
              onChange={(e) => setAngleFilter(e.target.value as "all" | PhotoAngle)}
              aria-label="Filtra per angolo"
            >
              <option value="all">Tutti gli angoli</option>
              {Object.entries(ANGLE_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Camera}
            title="Nessuna foto in questa vista"
            description="Carica almeno 2 foto con lo stesso angolo per sbloccare il cursore interattivo Prima/Dopo."
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {filtered.map((p) => {
              const thumbUrl = p.thumb_path ? signedUrls[p.thumb_path] : signedUrls[p.storage_path]
              const isSelected = compareIds.includes(p.id)
              return (
                <GlassCard key={p.id} className={cn("overflow-hidden p-2", isSelected && "ring-2 ring-primary")}>
                  <button
                    type="button"
                    onClick={() => setLightboxPhoto(p)}
                    className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-muted/40"
                  >
                    {thumbUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumbUrl}
                        alt={`${p.category} ${p.angle} ${p.photo_date}`}
                        className={cn("h-full w-full object-cover transition duration-200", blurred && "blur-xl")}
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">Caricamento...</div>
                    )}
                    <span className="absolute top-2 left-2 rounded-full bg-background/85 px-2 py-0.5 text-[10px] font-medium backdrop-blur-sm">
                      {formatDate(p.photo_date)}
                    </span>
                  </button>
                  <div className="mt-2 flex items-center justify-between gap-1 px-1">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{ANGLE_LABELS[p.angle as PhotoAngle] ?? p.angle}</p>
                      {p.notes && <p className="truncate text-[11px] text-muted-foreground">{p.notes}</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant={isSelected ? "default" : "ghost"}
                        aria-label={isSelected ? "Rimuovi dal confronto Prima/Dopo" : "Seleziona per confronto Prima/Dopo"}
                        aria-pressed={isSelected}
                        onClick={() => toggleCompare(p.id)}
                        title="Confronta Prima/Dopo"
                      >
                        <ArrowLeftRight className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Elimina foto"
                        onClick={() => setConfirmPhoto(p)}
                      >
                        <Trash2 className="size-3.5 text-muted-foreground hover:text-danger" />
                      </Button>
                    </div>
                  </div>
                </GlassCard>
              )
            })}
          </div>
        )}

        <Dialog open={Boolean(lightboxPhoto)} onOpenChange={(o) => !o && setLightboxPhoto(null)}>
          <DialogContent className="max-w-2xl p-4 sm:p-5">
            {lightboxPhoto && (
              <>
                <DialogHeader className="pr-8">
                  <DialogTitle className="text-base">
                    {formatDate(lightboxPhoto.photo_date)} · {ANGLE_LABELS[lightboxPhoto.angle as PhotoAngle] ?? lightboxPhoto.angle}
                  </DialogTitle>
                  <DialogDescription className={lightboxPhoto.notes ? undefined : "sr-only"}>
                    {lightboxPhoto.notes ?? "Anteprima foto progressi"}
                  </DialogDescription>
                </DialogHeader>
                <div className="flex justify-center">
                  {signedUrls[lightboxPhoto.storage_path] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={signedUrls[lightboxPhoto.storage_path]}
                      alt={`Foto ${lightboxPhoto.photo_date}`}
                      className={cn("max-h-[72vh] w-auto rounded-xl object-contain", blurred && "blur-xl")}
                    />
                  ) : (
                    <div className="flex h-64 w-64 items-center justify-center text-sm text-muted-foreground">Caricamento immagine...</div>
                  )}
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>

      <ConfirmDialog
        open={Boolean(confirmPhoto)}
        onOpenChange={(o) => {
          if (!o) setConfirmPhoto(null)
        }}
        title="Eliminare questa foto?"
        description={
          confirmPhoto
            ? `La foto del ${formatDate(confirmPhoto.photo_date)} verrà rimossa definitivamente dall'archivio privato.`
            : ""
        }
        pending={del.isPending}
        onConfirm={async () => {
          if (!confirmPhoto) return
          try {
            await del.mutateAsync(confirmPhoto)
            setConfirmPhoto(null)
            toast.success("Foto eliminata")
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Errore eliminazione foto")
          }
        }}
      />
    </>
  )
}
