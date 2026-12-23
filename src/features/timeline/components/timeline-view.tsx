"use client"

import { CalendarHeart, Camera, Eye, EyeOff, History, ScanLine, Trophy, TriangleAlert } from "lucide-react"
import Link from "next/link"
import { useMemo, useState } from "react"

import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useCheckins } from "@/features/checkin/api/checkin"
import { useCheckups } from "@/features/checkups/api/queries"
import { usePhotoSignedUrls, useProgressPhotos } from "@/features/photos/api/photos"
import { useTraining } from "@/features/training/hooks/use-training"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"

import { buildProgressTimeline, type TimelineEventKind } from "../engine/build-timeline"

const FILTERS: Array<{ id: "all" | TimelineEventKind; label: string }> = [
  { id: "all", label: "Tutto" },
  { id: "checkup", label: "Visite" },
  { id: "photo", label: "Foto" },
  { id: "pr", label: "Record PR" },
  { id: "checkin", label: "Check-in" },
]

const KIND_META: Record<TimelineEventKind, { icon: typeof ScanLine; badge: string; cls: string }> = {
  checkup: { icon: ScanLine, badge: "Visita", cls: "bg-neon/15 text-neon" },
  photo: { icon: Camera, badge: "Foto", cls: "bg-bia/15 text-bia" },
  pr: { icon: Trophy, badge: "Record", cls: "bg-gain/15 text-gain" },
  checkin: { icon: CalendarHeart, badge: "Check-in", cls: "bg-warn/15 text-warn" },
}

export function TimelineView() {
  const checkupsQ = useCheckups()
  const photosQ = useProgressPhotos()
  const training = useTraining()
  const checkinsQ = useCheckins()

  const [filter, setFilter] = useState<"all" | TimelineEventKind>("all")
  const [blurred, setBlurred] = useState(true)

  const photos = photosQ.data ?? []
  const thumbPaths = useMemo(
    () => photos.map((p) => p.thumb_path ?? p.storage_path).filter(Boolean),
    [photos],
  )
  const urlsQ = usePhotoSignedUrls(thumbPaths)
  const signedUrls = urlsQ.data ?? {}

  const groups = useMemo(() => {
    const all = buildProgressTimeline({
      checkups: checkupsQ.data ?? [],
      photos,
      prs: training.report?.progress ?? [],
      checkins: checkinsQ.data ?? [],
    })
    return all
  }, [checkupsQ.data, photos, training.report, checkinsQ.data])

  const counts = useMemo(() => {
    const map: Record<"all" | TimelineEventKind, number> = { all: 0, checkup: 0, photo: 0, pr: 0, checkin: 0 }
    for (const g of groups) {
      for (const e of g.events) {
        map.all++
        map[e.kind]++
      }
    }
    return map
  }, [groups])

  const visibleGroups = useMemo(() => {
    if (filter === "all") return groups
    return groups
      .map((g) => ({ ...g, events: g.events.filter((e) => e.kind === filter) }))
      .filter((g) => g.events.length > 0)
  }, [groups, filter])

  const latestDate = useMemo(() => groups[0]?.events[0]?.date ?? null, [groups])

  const header = (
    <PageHeader
      icon={History}
      eyebrow="Evoluzione Unificata"
      title="Timeline dei Progressi"
      description="Visite BIA, record in palestra, foto progressi e check-in mese per mese su un'unica linea temporale."
      actions={
        <Button type="button" size="sm" variant={blurred ? "default" : "outline"} onClick={() => setBlurred((b) => !b)}>
          {blurred ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          {blurred ? "Privacy foto ON" : "Privacy foto OFF"}
        </Button>
      }
    />
  )

  if (checkupsQ.isPending || photosQ.isPending || checkinsQ.isPending) {
    return (
      <>
        {header}
        <Skeleton className="h-96 rounded-2xl" />
      </>
    )
  }

  const err = checkupsQ.error ?? photosQ.error ?? checkinsQ.error
  if (err) {
    return (
      <>
        {header}
        <EmptyState icon={TriangleAlert} title="Impossibile caricare la timeline" description={err.message} />
      </>
    )
  }

  return (
    <>
      {header}
      <div className="space-y-6">
        {counts.all > 0 && (
          <div className="stagger grid grid-cols-3 gap-2.5 sm:gap-3">
            <GlassCard accent="neon" className="p-3 sm:p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Tappe totali</p>
              <p className="mt-1 font-display text-xl font-semibold tabular sm:text-2xl">{counts.all}</p>
            </GlassCard>
            <GlassCard accent="bia" className="p-3 sm:p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Mesi tracciati</p>
              <p className="mt-1 font-display text-xl font-semibold tabular sm:text-2xl">{groups.length}</p>
            </GlassCard>
            <GlassCard accent="gain" className="p-3 sm:p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Ultimo evento</p>
              <p className="mt-1 truncate font-display text-base font-semibold tabular sm:text-xl">
                {latestDate ? formatDate(latestDate, "medium") : "—"}
              </p>
            </GlassCard>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <Button
              key={f.id}
              type="button"
              size="sm"
              className="rounded-xl"
              variant={filter === f.id ? "default" : "outline"}
              onClick={() => setFilter(f.id)}
            >
              {f.label} <span className="ml-1 opacity-70 tabular">({counts[f.id]})</span>
            </Button>
          ))}
        </div>

        {visibleGroups.length === 0 ? (
          <EmptyState
            icon={History}
            title="Nessun evento da mostrare"
            description="Registra una visita, carica una foto, completa un allenamento o fai un check-in per costruire la tua storia."
          />
        ) : (
          <div className="space-y-6">
            {visibleGroups.map((g) => (
              <section key={g.monthKey} className="space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">{g.label}</h2>
                <div className="relative space-y-2.5 border-l border-border/80 pl-5">
                  {g.events.map((ev) => {
                    const meta = KIND_META[ev.kind]
                    const Icon = meta.icon
                    const thumb = ev.photo ? signedUrls[ev.photo.thumb_path ?? ev.photo.storage_path] : undefined
                    const dotCls =
                      ev.kind === "checkup" ? "bg-neon" : ev.kind === "photo" ? "bg-bia" : ev.kind === "pr" ? "bg-gain" : "bg-warn"
                    return (
                      <Link
                        key={ev.id}
                        href={ev.href}
                        className="glass hover-lift relative flex items-center justify-between gap-3 rounded-2xl p-3.5 transition-colors hover:border-neon/35"
                      >
                        <span
                          aria-hidden
                          className={cn("absolute -left-[25px] top-1/2 size-2.5 -translate-y-1/2 rounded-full ring-4 ring-background", dotCls)}
                        />
                        <div className="flex min-w-0 items-center gap-3">
                          <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", meta.cls)}>
                            <Icon className="size-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold">{ev.title}</span>
                              <span className="text-[11px] text-muted-foreground">{formatDate(ev.date, "medium")}</span>
                            </div>
                            <p className="truncate text-xs text-muted-foreground">{ev.detail}</p>
                          </div>
                        </div>
                        {ev.photo && thumb && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt={ev.title}
                            className={cn("size-12 shrink-0 rounded-lg object-cover transition", blurred && "blur-md")}
                          />
                        )}
                      </Link>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
