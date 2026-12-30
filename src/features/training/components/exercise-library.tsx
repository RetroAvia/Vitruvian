"use client"

import { Plus, Search, StickyNote, Trash2, Trophy } from "lucide-react"
import { useDeferredValue, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import { MuscleFigure } from "@/components/body/muscle-figure"
import { useSessionUser } from "@/components/layout/session-user-context"
import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { useProfile } from "@/features/profile/api/profile"
import { formatDate, formatNumber, formatSigned, isNum } from "@/lib/format"
import { cn } from "@/lib/utils"

import { toExerciseDef, useCustomExercises, useDeleteCustomExercise, useSaveCustomExercise, type CustomExercise } from "../api/custom-exercises"
import { resolveExercise, type ExerciseProgress } from "../engine/analysis"
import { EXERCISES, MUSCLE_KEYS, MUSCLES, PATTERN_LABELS, type Muscle, type Pattern } from "../engine/catalog"
import { exerciseCues } from "../engine/exercise-info"
import { computeExerciseProMetrics, REP_BUCKETS, type ExerciseVolumeStrengthPoint } from "../engine/rep-range-prs"
import { readPersonalCue, writePersonalCue } from "../session/exercise-cues-store"
import type { Workout, WorkoutSummary } from "../types"

const STATUS = {
  progress: { label: "In crescita", cls: "text-gain bg-gain/10 ring-gain/25" },
  stall: { label: "Fermo", cls: "text-warn bg-warn/10 ring-warn/25" },
  regress: { label: "In calo", cls: "text-danger bg-danger/10 ring-danger/25" },
  new: { label: "Pochi dati", cls: "text-muted-foreground bg-muted ring-border" },
} as const

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")

/** Libreria esercizi Pro: catalogo + esercizi personali illimitati + matrice PR 1/3/5/8/10/12RM + grafico volume vs forza. */
export function ExerciseLibrary({
  progress,
  workouts,
  recent = [],
}: {
  progress: ExerciseProgress[]
  workouts: WorkoutSummary[]
  recent?: Workout[]
}) {
  const user = useSessionUser()
  const { data: profile } = useProfile()
  const figure = profile?.sex === "female" ? "female" : "male"
  const customQ = useCustomExercises()
  const saveCustom = useSaveCustomExercise()
  const deleteCustom = useDeleteCustomExercise()

  const [q, setQ] = useState("")
  const [muscle, setMuscle] = useState<Muscle | "all">("all")
  const [open, setOpen] = useState<string | null>(null)
  const [newOpen, setNewOpen] = useState(false)
  const [draftName, setDraftName] = useState("")
  const [draftPrimary, setDraftPrimary] = useState<Muscle>("chest")
  const [draftSecondary, setDraftSecondary] = useState<Muscle[]>([])
  const [draftPattern, setDraftPattern] = useState<Pattern>("isolation")
  const [draftEquipment, setDraftEquipment] = useState("")
  const [draftCues, setDraftCues] = useState("")

  const dq = useDeferredValue(q)
  const byCode = useMemo(() => new Map(progress.map((p) => [p.code, p])), [progress])
  const customList = customQ.data ?? []
  const customByCode = useMemo(() => new Map<string, CustomExercise>(customList.map((c) => [c.code, c])), [customList])

  const list = useMemo(() => {
    const t = norm(dq.trim())
    const seen = new Set<string>()
    const rows: Array<{ code: string; name: string; def: ReturnType<typeof resolveExercise>; isCustom: boolean; equipment: string | null; custom?: CustomExercise }> = []

    for (const c of customList) {
      const def = toExerciseDef(c)
      seen.add(c.code)
      rows.push({
        code: c.code,
        name: c.name,
        def: { code: def.code, name: def.name, primary: def.primary, secondary: def.secondary, pattern: def.pattern, strength: false },
        isCustom: true,
        equipment: c.equipment,
        custom: c,
      })
    }
    for (const p of progress) {
      if (seen.has(p.code)) continue
      seen.add(p.code)
      rows.push({ code: p.code, name: p.name, def: resolveExercise(p.code, p.name), isCustom: false, equipment: null })
    }
    for (const e of EXERCISES) {
      if (seen.has(e.code)) continue
      seen.add(e.code)
      rows.push({ code: e.code, name: e.name, def: resolveExercise(e.code, e.name), isCustom: false, equipment: null })
    }

    return rows.filter(({ name, def, equipment }) => {
      if (muscle !== "all" && def.primary !== muscle && !def.secondary.includes(muscle)) return false
      return !t || norm(`${name} ${equipment ?? ""}`).includes(t)
    })
  }, [dq, muscle, progress, customList])

  const selected = open
    ? (list.find((x) => x.code === open) ?? {
        code: open,
        name: open,
        def: resolveExercise(open, open),
        isCustom: customByCode.has(open),
        equipment: customByCode.get(open)?.equipment ?? null,
        custom: customByCode.get(open),
      })
    : null

  async function handleCreateCustom() {
    if (!draftName.trim()) return toast.error("Inserisci il nome dell'esercizio")
    try {
      await saveCustom.mutateAsync({
        name: draftName,
        muscle_primary: draftPrimary,
        muscles_secondary: draftSecondary,
        pattern: draftPattern,
        equipment: draftEquipment || null,
        cues: draftCues.split("\n").map((s) => s.trim()).filter(Boolean),
      })
      toast.success("Esercizio personale salvato")
      setNewOpen(false)
      setDraftName("")
      setDraftSecondary([])
      setDraftEquipment("")
      setDraftCues("")
    } catch (err) {
      toast.error("Errore salvataggio esercizio", { description: err instanceof Error ? err.message : undefined })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca esercizio o attrezzatura" className="h-11 rounded-xl pl-9" aria-label="Cerca esercizio" />
        </div>
        <Button className="h-11 rounded-xl" onClick={() => setNewOpen(true)}>
          <Plus className="size-4" /> Nuovo esercizio
        </Button>
      </div>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        {(["all", ...MUSCLE_KEYS] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMuscle(m)}
            aria-pressed={muscle === m}
            className={cn("h-8 shrink-0 rounded-full border px-3 text-xs font-medium", muscle === m ? "border-neon/40 bg-neon/10 text-neon" : "text-muted-foreground")}
          >
            {m === "all" ? "Tutti" : MUSCLES[m]}
          </button>
        ))}
      </div>

      <div className="cv-auto grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {list.map(({ code, name, def, isCustom, equipment }) => {
          const p = byCode.get(code)
          return (
            <button key={code} type="button" onClick={() => setOpen(code)} className="glass hover-lift flex items-center gap-3 rounded-2xl p-3 text-left">
              <span className="h-16 w-8 shrink-0">
                <MuscleFigure primary={def.primary} secondary={def.secondary} figure={figure} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="block truncate text-sm font-semibold">{name}</span>
                  {isCustom && <span className="shrink-0 rounded-full bg-bia/15 px-1.5 py-px text-[9px] font-semibold text-bia">Personale</span>}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {def.primary ? MUSCLES[def.primary] : "Cardio"} · {PATTERN_LABELS[def.pattern]}
                  {equipment ? ` · ${equipment}` : ""}
                </span>
                {p ? (
                  <span className="mt-1 flex items-center gap-2 text-[11px]">
                    <span className="font-semibold tabular">
                      {formatNumber(p.best.value, p.kind === "load" ? 1 : 0)} {p.kind === "load" ? "kg" : "rip."}
                    </span>
                    <span className={cn("rounded-full px-1.5 py-px ring-1 ring-inset", STATUS[p.status].cls)}>{STATUS[p.status].label}</span>
                  </span>
                ) : (
                  <span className="mt-1 block text-[11px] text-muted-foreground">Mai eseguito</span>
                )}
              </span>
            </button>
          )
        })}
      </div>

      <Dialog open={selected !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          {selected && (
            <ExerciseDetail
              userId={user.id}
              code={selected.code}
              name={selected.name}
              equipment={selected.equipment}
              custom={selected.custom}
              progress={byCode.get(selected.code) ?? null}
              workouts={workouts}
              recent={recent}
              figure={figure}
              onDeleteCustom={async (id) => {
                await deleteCustom.mutateAsync(id)
                setOpen(null)
                toast.success("Esercizio personale eliminato")
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Crea esercizio personale</DialogTitle>
            <DialogDescription>Aggiungi varianti o macchinari specifici alla tua libreria illimitata.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-muted-foreground">Nome esercizio</span>
              <Input value={draftName} onChange={(e) => setDraftName(e.target.value)} placeholder="Es. Chest Press Convergente" className="h-10 rounded-xl" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">Muscolo principale</span>
                <NativeSelect value={draftPrimary} onChange={(e) => setDraftPrimary(e.target.value as Muscle)}>
                  {MUSCLE_KEYS.map((m) => (
                    <option key={m} value={m}>
                      {MUSCLES[m]}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">Schema motorio</span>
                <NativeSelect value={draftPattern} onChange={(e) => setDraftPattern(e.target.value as Pattern)}>
                  {(Object.keys(PATTERN_LABELS) as Pattern[]).map((p) => (
                    <option key={p} value={p}>
                      {PATTERN_LABELS[p]}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            </div>
            <div className="space-y-1 text-xs">
              <span className="font-medium text-muted-foreground">Muscoli secondari</span>
              <div className="flex flex-wrap gap-1">
                {MUSCLE_KEYS.filter((m) => m !== draftPrimary).map((m) => {
                  const active = draftSecondary.includes(m)
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDraftSecondary((prev) => (active ? prev.filter((x) => x !== m) : [...prev, m]))}
                      className={cn("rounded-full border px-2.5 py-0.5 text-[11px]", active ? "border-neon/50 bg-neon/10 text-neon" : "border-border text-muted-foreground")}
                    >
                      {MUSCLES[m]}
                    </button>
                  )
                })}
              </div>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-muted-foreground">Attrezzatura (opzionale)</span>
              <Input value={draftEquipment} onChange={(e) => setDraftEquipment(e.target.value)} placeholder="Es. Macchina Technogym, Cavi, Manubri" className="h-10 rounded-xl" />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-muted-foreground">Note / Cue tecnici (una riga ciascuno)</span>
              <textarea
                value={draftCues}
                onChange={(e) => setDraftCues(e.target.value)}
                rows={3}
                placeholder="Sedile foro 3&#10;Fermo 1s in allungamento"
                className="w-full rounded-xl border bg-background px-3 py-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" className="rounded-xl" onClick={() => setNewOpen(false)}>
                Annulla
              </Button>
              <Button className="rounded-xl" disabled={saveCustom.isPending} onClick={() => void handleCreateCustom()}>
                Salva esercizio
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ExerciseDetail({
  userId,
  code,
  name,
  equipment,
  custom,
  progress,
  workouts,
  recent,
  figure,
  onDeleteCustom,
}: {
  userId: string
  code: string
  name: string
  equipment?: string | null
  custom?: CustomExercise
  progress: ExerciseProgress | null
  workouts: WorkoutSummary[]
  recent: Workout[]
  figure: "male" | "female"
  onDeleteCustom: (id: string) => Promise<void>
}) {
  const def = custom ? toExerciseDef(custom) : resolveExercise(code, name)
  const [personalCue, setPersonalCue] = useState("")
  useEffect(() => {
    setPersonalCue(readPersonalCue(userId, code))
  }, [userId, code])

  const proMetrics = useMemo(() => computeExerciseProMetrics({ code, workouts, recent }), [code, workouts, recent])
  const hasRepPrs = REP_BUCKETS.some((b) => proMetrics.repPrs[b] !== null)

  const history = useMemo(
    () =>
      workouts
        .flatMap((w) => w.summary.filter((s) => resolveExercise(s.c, s.n).code === code).map((s) => ({ date: w.workout_date, title: w.title, s })))
        .slice(0, 12),
    [workouts, code],
  )

  const cuesList = custom?.cues?.length ? custom.cues : exerciseCues(def.code, def.pattern)

  return (
    <>
      <DialogHeader>
        <div className="flex items-start justify-between gap-2">
          <div>
            <DialogTitle className="flex items-center gap-2">
              {name}
              {custom && <span className="rounded-full bg-bia/15 px-2 py-0.5 text-[10px] font-semibold text-bia">Personale</span>}
            </DialogTitle>
            <DialogDescription>
              {def.primary ? MUSCLES[def.primary] : "Cardio"}
              {def.secondary.length > 0 && ` · ${def.secondary.map((m) => MUSCLES[m].toLowerCase()).join(", ")}`} · {PATTERN_LABELS[def.pattern]}
              {equipment ? ` · ${equipment}` : ""}
            </DialogDescription>
          </div>
          {custom && (
            <Button variant="ghost" size="icon" className="size-8 rounded-lg text-muted-foreground hover:text-danger" aria-label="Elimina esercizio personale" onClick={() => void onDeleteCustom(custom.id)}>
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-[120px_minmax(0,1fr)]">
        <div className="flex h-44 justify-center gap-1 rounded-2xl bg-accent/30 p-2">
          <MuscleFigure primary={def.primary} secondary={def.secondary} view="front" figure={figure} />
          <MuscleFigure primary={def.primary} secondary={def.secondary} view="back" figure={figure} />
        </div>
        <div className="space-y-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Esecuzione</p>
            <ul className="mt-1 space-y-1 text-sm">
              {cuesList.map((c) => (
                <li key={c}>• {c}</li>
              ))}
            </ul>
          </div>
          <label className="block space-y-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <StickyNote className="size-3 text-neon" /> Nota personale setup
            </span>
            <Input
              value={personalCue}
              onChange={(e) => {
                setPersonalCue(e.target.value)
                writePersonalCue(userId, code, e.target.value)
              }}
              placeholder="Es. panca 30°, pin 4…"
              className="h-9 rounded-lg text-xs"
            />
          </label>
        </div>
      </div>

      {hasRepPrs && (
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Record per fascia di ripetizioni</p>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {REP_BUCKETS.map((b) => {
              const pr = proMetrics.repPrs[b]
              return (
                <div key={b} className={cn("rounded-xl px-2 py-2 text-center ring-1 ring-inset", pr ? "bg-warn/[0.07] ring-warn/30" : "bg-muted/40 ring-border/50")}>
                  <p className="text-[10px] font-semibold uppercase text-muted-foreground">{b}RM</p>
                  <p className="mt-0.5 text-sm font-semibold tabular text-foreground">{pr ? `${formatNumber(pr.weight, pr.weight % 1 ? 1 : 0)}` : "—"}</p>
                  <p className="text-[9.5px] text-muted-foreground tabular">{pr ? `×${pr.reps} · ${formatDate(pr.date, "short")}` : "kg"}</p>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {progress ? (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            <Stat label={progress.kind === "load" ? "Massimale stimato" : "Ripetizioni max"} value={`${formatNumber(progress.best.value, progress.kind === "load" ? 1 : 0)}${progress.kind === "load" ? " kg" : ""}`} hint={formatDate(progress.best.date, "short")} icon />
            <Stat label="Volume record" value={`${formatNumber(progress.bestVolume.volume, 0)} kg`} hint={formatDate(progress.bestVolume.date, "short")} />
            <Stat label="Tendenza" value={isNum(progress.pctPerMonth) ? `${formatSigned(progress.pctPerMonth, 1)}%/mese` : "—"} hint={`${progress.sessions} sessioni`} tone={progress.status} />
          </div>
          {proMetrics.series.length >= 2 ? (
            <VolumeStrengthChart series={proMetrics.series} />
          ) : (
            <ProgressChart points={progress.points.slice(-24).map((p) => ({ date: p.date, value: p.value }))} unit={progress.kind === "load" ? "kg" : "rip."} />
          )}
        </div>
      ) : (
        <p className="surface-inset rounded-xl p-3 text-sm text-muted-foreground">Non hai ancora registrato questo esercizio.</p>
      )}

      {history.length > 0 && (
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Ultime sessioni</p>
          <ul className="divide-y text-sm">
            {history.map((h, i) => (
              <li key={`${h.date}-${i}`} className="flex items-center justify-between gap-3 py-1.5">
                <span className="text-muted-foreground">{formatDate(h.date, "medium")}</span>
                <span className="tabular">
                  {h.s.sets} serie · {h.s.top ? `top ${formatNumber(h.s.top[0], 1)}×${h.s.top[1]}` : `max ${h.s.maxr ?? "–"} rip.`}
                  {h.s.vol ? <span className="text-muted-foreground"> · {formatNumber(h.s.vol, 0)} kg</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

function Stat({ label, value, hint, icon, tone }: { label: string; value: string; hint: string; icon?: boolean; tone?: ExerciseProgress["status"] }) {
  return (
    <GlassCard className="p-3">
      <p className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {icon && <Trophy className="size-3 text-warn" />}
        {label}
      </p>
      <p className={cn("mt-1 text-base font-semibold tabular", tone === "progress" ? "text-gain" : tone === "regress" ? "text-danger" : tone === "stall" ? "text-warn" : "")}>{value}</p>
      <p className="text-[10px] text-muted-foreground">{hint}</p>
    </GlassCard>
  )
}

/** Grafico duale leggero (zero Recharts): barre volume sessione + curva e1RM stimato. */
function VolumeStrengthChart({ series }: { series: ExerciseVolumeStrengthPoint[] }) {
  const validE1 = series.filter((s) => isNum(s.e1rm) && s.e1rm > 0)
  const W = 560
  const H = 180
  const P = { l: 38, r: 12, t: 16, b: 24 }
  const innerW = W - P.l - P.r
  const innerH = H - P.t - P.b
  const maxVol = Math.max(...series.map((s) => s.volumeKg), 1)
  const vals = validE1.map((s) => s.e1rm as number)
  const minE = vals.length ? Math.min(...vals) : 0
  const maxE = vals.length ? Math.max(...vals) : 100
  const span = maxE - minE || maxE * 0.1 || 1
  const lo = minE - span * 0.15
  const hi = maxE + span * 0.15
  const x = (i: number) => P.l + (series.length > 1 ? (i / (series.length - 1)) * innerW : innerW / 2)
  const yE = (v: number) => P.t + (1 - (v - lo) / (hi - lo)) * innerH
  const barW = Math.max(4, Math.min(18, (innerW / Math.max(series.length, 1)) * 0.55))

  const linePath = series
    .map((s, i) => (isNum(s.e1rm) && s.e1rm > 0 ? { x: x(i), y: yE(s.e1rm) } : null))
    .filter((pt): pt is { x: number; y: number } => pt !== null)
    .map((pt, idx) => `${idx ? "L" : "M"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ")

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
        <span className="font-semibold uppercase tracking-wider">Volume vs Forza (e1RM)</span>
        <span className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-sm bg-bia/45" /> Volume (kg)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-0.5 w-3 rounded bg-neon" /> e1RM (kg)
          </span>
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Grafico volume e forza nel tempo">
        {[lo + (hi - lo) * 0.25, lo + (hi - lo) * 0.75].map((v) => (
          <g key={v}>
            <line x1={P.l} x2={W - P.r} y1={yE(v)} y2={yE(v)} stroke="var(--border)" strokeDasharray="3 4" />
            <text x={P.l - 6} y={yE(v) + 3} textAnchor="end" className="fill-muted-foreground text-[10px]">
              {formatNumber(v, 0)}
            </text>
          </g>
        ))}
        {series.map((s, i) => {
          const bh = (s.volumeKg / maxVol) * (innerH * 0.65)
          return (
            <rect
              key={`${s.date}-${i}`}
              x={x(i) - barW / 2}
              y={H - P.b - bh}
              width={barW}
              height={Math.max(2, bh)}
              rx={2}
              fill="var(--bia)"
              fillOpacity={0.28}
            >
              <title>{`${formatDate(s.date, "medium")}: ${formatNumber(s.volumeKg, 0)} kg volume${s.e1rm ? ` · e1RM ${formatNumber(s.e1rm, 1)} kg` : ""}`}</title>
            </rect>
          )
        })}
        {linePath && <path d={linePath} fill="none" stroke="var(--neon)" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />}
        {series.map((s, i) =>
          isNum(s.e1rm) && s.e1rm > 0 ? <circle key={`pt-${s.date}-${i}`} cx={x(i)} cy={yE(s.e1rm)} r={2.6} fill="var(--neon)" /> : null,
        )}
        <text x={P.l} y={H - 6} className="fill-muted-foreground text-[10px]">
          {formatDate(series[0]?.date ?? null, "monthYear")}
        </text>
        <text x={W - P.r} y={H - 6} textAnchor="end" className="fill-muted-foreground text-[10px]">
          {formatDate(series[series.length - 1]?.date ?? null, "monthYear")}
        </text>
      </svg>
    </div>
  )
}

/** Grafico SVG leggero (nessuna libreria) del massimale stimato nel tempo. */
export function ProgressChart({ points, unit }: { points: Array<{ date: string; value: number }>; unit: string }) {
  if (points.length < 2) return null
  const W = 560
  const H = 160
  const P = { l: 36, r: 12, t: 12, b: 22 }
  const vals = points.map((p) => p.value)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const span = max - min || max * 0.1 || 1
  const lo = min - span * 0.15
  const hi = max + span * 0.15
  const x = (i: number) => P.l + (i / (points.length - 1)) * (W - P.l - P.r)
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b)
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ")
  const area = `${path} L${x(points.length - 1).toFixed(1)},${H - P.b} L${P.l},${H - P.b} Z`
  const bestIdx = vals.indexOf(max)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Andamento: da ${formatNumber(vals[0], 1)} a ${formatNumber(vals[vals.length - 1], 1)} ${unit}`}>
      <defs>
        <linearGradient id="pc-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--neon)" stopOpacity="0.25" />
          <stop offset="1" stopColor="var(--neon)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[lo + (hi - lo) * 0.25, lo + (hi - lo) * 0.75].map((v) => (
        <g key={v}>
          <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeDasharray="3 4" />
          <text x={P.l - 6} y={y(v) + 3} textAnchor="end" className="fill-muted-foreground text-[10px]">
            {formatNumber(v, 0)}
          </text>
        </g>
      ))}
      <path d={area} fill="url(#pc-fill)" />
      <path d={path} fill="none" stroke="var(--neon)" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <circle key={p.date + i} cx={x(i)} cy={y(p.value)} r={i === bestIdx ? 4.5 : 2.5} fill={i === bestIdx ? "var(--warn)" : "var(--neon)"} />
      ))}
      <text x={P.l} y={H - 6} className="fill-muted-foreground text-[10px]">
        {formatDate(points[0]?.date ?? null, "monthYear")}
      </text>
      <text x={W - P.r} y={H - 6} textAnchor="end" className="fill-muted-foreground text-[10px]">
        {formatDate(points[points.length - 1]?.date ?? null, "monthYear")}
      </text>
    </svg>
  )
}
