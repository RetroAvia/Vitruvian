"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Droplets,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  TriangleAlert,
} from "lucide-react"
import { toast } from "sonner"

import { useSessionUser } from "@/components/layout/session-user-context"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { extractJson } from "@/features/ai-bridge/lib/extract-json"
import { useBridgeSnapshot } from "@/features/ai-bridge/lib/use-bridge-snapshot"
import { formatDate, shiftISO, todayISO } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { SkincareProduct } from "@/types/domain"

import {
  useAddSkincareProduct,
  useDeleteSkincareProduct,
  useImportSkincareRoutine,
  useSkincareLogs,
  useSkincareProducts,
  useSkincareRoutines,
  useToggleSkincareProduct,
  useUpsertSkincareLog,
} from "../api/skincare"
import { analyzeSkincare } from "../engine/conflicts"
import { buildSkincarePrompt } from "../engine/skincare-prompt"
import { skincareImportSchema } from "../schema"

type SkincareCategory = SkincareProduct["category"]

const CATEGORY_LABELS: Record<SkincareCategory, string> = {
  cleanser: "Detergente",
  toner: "Tonico / Essence",
  serum: "Siero",
  treatment: "Trattamento",
  moisturizer: "Idratante",
  spf: "Protezione Solare (SPF)",
  exfoliant: "Esfoliante (AHA/BHA)",
  mask: "Maschera",
  eye: "Contorno Occhi",
  lip: "Labbra",
  hair: "Capelli / Cuoio capelluto",
  other: "Altro",
}

const SLOT_LABELS: Record<string, { label: string; icon: typeof Sun }> = {
  am: { label: "Mattina (AM)", icon: Sun },
  pm: { label: "Sera (PM)", icon: Moon },
  weekly: { label: "Settimanale / Extra", icon: Droplets },
}

export function SkincareView() {
  const user = useSessionUser()
  const today = todayISO()
  const productsQ = useSkincareProducts()
  const routinesQ = useSkincareRoutines()
  const logsQ = useSkincareLogs()
  const addProduct = useAddSkincareProduct()
  const toggleProduct = useToggleSkincareProduct()
  const deleteProduct = useDeleteSkincareProduct()
  const upsertLog = useUpsertSkincareLog()
  const importRoutine = useImportSkincareRoutine()
  const snapshot = useBridgeSnapshot()

  const products = productsQ.data ?? []
  const routines = routinesQ.data ?? []
  const logs = logsQ.data ?? []

  const analysis = useMemo(
    () => analyzeSkincare({ products, routines, logs, today }),
    [products, routines, logs, today],
  )

  const [selectedDate, setSelectedDate] = useState(today)
  const [confirmDeleteProd, setConfirmDeleteProd] = useState<SkincareProduct | null>(null)
  const earliestDate = useMemo(() => shiftISO(today, -30), [today])

  const selectedLog = useMemo(() => logs.find((l) => l.log_date === selectedDate) ?? null, [logs, selectedDate])

  const last14 = useMemo(() => {
    const logMap = new Map(logs.map((l) => [l.log_date, l]))
    const out: Array<{ date: string; am: boolean; pm: boolean }> = []
    for (let i = 13; i >= 0; i--) {
      const d = shiftISO(today, -i)
      const l = logMap.get(d)
      out.push({ date: d, am: Boolean(l?.am_done), pm: Boolean(l?.pm_done) })
    }
    return out
  }, [logs, today])

  const [amDone, setAmDone] = useState(false)
  const [pmDone, setPmDone] = useState(false)
  const [skinFeel, setSkinFeel] = useState<number>(4)
  const [irritation, setIrritation] = useState(false)
  const [breakout, setBreakout] = useState(false)
  const [logNotes, setLogNotes] = useState("")

  useEffect(() => {
    setAmDone(selectedLog?.am_done ?? false)
    setPmDone(selectedLog?.pm_done ?? false)
    setSkinFeel(selectedLog?.skin_feel ?? 4)
    setIrritation(selectedLog?.irritation ?? false)
    setBreakout(selectedLog?.breakout ?? false)
    setLogNotes(selectedLog?.notes ?? "")
  }, [selectedLog])

  const [name, setName] = useState("")
  const [brand, setBrand] = useState("")
  const [category, setCategory] = useState<SkincareCategory>("serum")
  const [activesRaw, setActivesRaw] = useState("")
  const [paoMonths, setPaoMonths] = useState("")
  const [openedAt, setOpenedAt] = useState("")

  const [aiRaw, setAiRaw] = useState("")
  const [copiedPrompt, setCopiedPrompt] = useState(false)

  const header = (
    <PageHeader
      icon={Sparkles}
      eyebrow="Routine, Attivi & PAO"
      title="Skincare & Cura Personale"
      description="Gestisci prodotti, routine AM/PM, scadenze PAO, conflitti tra principi attivi e ottimizza il protocollo con il Coach Skincare AI."
      actions={
        <Button asChild variant="outline" size="sm">
          <Link href="/photos">
            <Camera className="size-4" />
            Foto Progressi
          </Link>
        </Button>
      }
    />
  )

  if (productsQ.isPending || routinesQ.isPending || logsQ.isPending) {
    return (
      <>
        {header}
        <Skeleton className="h-96 rounded-2xl" />
      </>
    )
  }

  if (productsQ.error || routinesQ.error || logsQ.error) {
    const err = productsQ.error ?? routinesQ.error ?? logsQ.error
    return (
      <>
        {header}
        <EmptyState icon={TriangleAlert} title="Impossibile caricare la Skincare" description={err?.message} />
      </>
    )
  }

  const handleSaveToday = async (next?: Partial<{ am_done: boolean; pm_done: boolean; irritation: boolean; breakout: boolean }>) => {
    try {
      await upsertLog.mutateAsync({
        log_date: selectedDate,
        am_done: next?.am_done ?? amDone,
        pm_done: next?.pm_done ?? pmDone,
        skin_feel: skinFeel,
        irritation: next?.irritation ?? irritation,
        breakout: next?.breakout ?? breakout,
        notes: logNotes.trim() || null,
      })
      toast.success(selectedDate === today ? "Check skincare di oggi salvato" : `Check skincare del ${formatDate(selectedDate, "short")} salvato`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Errore salvataggio check")
    }
  }

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const actives = activesRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
    const paoNum = paoMonths.trim() ? Number(paoMonths) : null
    try {
      await addProduct.mutateAsync({
        name: name.trim(),
        brand: brand.trim() || null,
        category,
        actives,
        pao_months: paoNum && Number.isFinite(paoNum) ? paoNum : null,
        opened_at: openedAt || null,
        is_active: true,
        notes: null,
      })
      setName("")
      setBrand("")
      setActivesRaw("")
      setPaoMonths("")
      setOpenedAt("")
      toast.success("Prodotto aggiunto")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore inserimento prodotto")
    }
  }

  const handleCopyPrompt = async () => {
    const prompt = buildSkincarePrompt({
      products,
      routines,
      alerts: analysis.alerts,
      logs,
      snapshot,
      name: user.displayName || null,
    })
    try {
      await navigator.clipboard.writeText(prompt)
      setCopiedPrompt(true)
      toast.success("Prompt Skincare copiato! Allega se vuoi una foto viso/capelli nella tua chat AI.")
      setTimeout(() => setCopiedPrompt(false), 2500)
    } catch {
      toast.error("Copia non riuscita")
    }
  }

  const handleImportAi = async () => {
    const extracted = extractJson(aiRaw, "vitruvian.skincare.v1")
    if (!extracted.ok) {
      toast.error(extracted.error)
      return
    }
    const parsed = skincareImportSchema.safeParse(extracted.data)
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "JSON skincare non valido")
      return
    }
    try {
      const res = await importRoutine.mutateAsync(parsed.data)
      setAiRaw("")
      toast.success(`Importati ${res?.products ?? parsed.data.products.length} prodotti e ${res?.routines ?? parsed.data.routines.length} routine`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore import routine skincare")
    }
  }

  const paoMap = new Map(analysis.pao.map((p) => [p.product.id, p]))

  return (
    <>
      {header}
      <div className="space-y-6">
        <GlassCard accent={amDone && pmDone ? "gain" : "neon"} className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">
                {selectedDate === today ? "Check di oggi" : `Check · ${formatDate(selectedDate, "medium")}`}
              </h2>
              <p className="text-xs text-muted-foreground">Segna aderenza mattina/sera e risposta della pelle.</p>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="surface-inset flex items-center gap-0.5 rounded-xl p-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7 rounded-lg"
                  aria-label="Giorno precedente"
                  disabled={selectedDate <= earliestDate}
                  onClick={() => setSelectedDate(shiftISO(selectedDate, -1))}
                >
                  <ChevronLeft className="size-3.5" />
                </Button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(today)}
                  className="min-w-[68px] px-1.5 text-center text-xs font-medium hover:text-neon"
                >
                  {selectedDate === today ? "Oggi" : formatDate(selectedDate, "short")}
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7 rounded-lg"
                  aria-label="Giorno successivo"
                  disabled={selectedDate >= today}
                  onClick={() => setSelectedDate(shiftISO(selectedDate, 1))}
                >
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
              <Button
                type="button"
                size="sm"
                className="h-9 flex-1 rounded-xl sm:h-8 sm:flex-none"
                variant={amDone ? "default" : "outline"}
                onClick={() => {
                  const next = !amDone
                  setAmDone(next)
                  void handleSaveToday({ am_done: next })
                }}
              >
                <Sun className="size-4" />
                {amDone ? "Mattina OK" : "Mattina"}
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-9 flex-1 rounded-xl sm:h-8 sm:flex-none"
                variant={pmDone ? "default" : "outline"}
                onClick={() => {
                  const next = !pmDone
                  setPmDone(next)
                  void handleSaveToday({ pm_done: next })
                }}
              >
                <Moon className="size-4" />
                {pmDone ? "Sera OK" : "Sera"}
              </Button>
            </div>
          </div>

          <div className="mt-3 flex h-8 items-end gap-1" aria-label="Costanza skincare ultimi 14 giorni">
            {last14.map((d) => {
              const score = (d.am ? 0.5 : 0) + (d.pm ? 0.5 : 0)
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setSelectedDate(d.date)}
                  title={`${formatDate(d.date, "short")}: AM ${d.am ? "OK" : "—"} · PM ${d.pm ? "OK" : "—"}`}
                  className={cn(
                    "flex h-full flex-1 flex-col justify-end rounded-sm bg-muted/50 transition-all",
                    d.date === selectedDate && "ring-1 ring-neon",
                  )}
                >
                  <span
                    className={cn("block rounded-sm transition-[height] duration-300", score === 1 ? "bg-gain" : score > 0 ? "bg-warn" : "bg-transparent")}
                    style={{ height: `${score * 100}%` }}
                  />
                </button>
              )
            })}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div>
              <Label className="text-xs text-muted-foreground">Sensazione pelle (1–5)</Label>
              <div className="mt-1.5 flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSkinFeel(n)}
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-lg border text-sm font-medium transition",
                      skinFeel === n
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-border/70 bg-muted/30 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label className="text-xs text-muted-foreground">Segnali cutanei</Label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={irritation ? "destructive" : "outline"}
                  onClick={() => setIrritation((v) => !v)}
                >
                  Irritazione / Rossore
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={breakout ? "secondary" : "outline"}
                  onClick={() => setBreakout((v) => !v)}
                >
                  Breakout / Imperfezioni
                </Button>
              </div>
            </div>

            <div className="flex flex-col justify-end gap-2">
              <Input
                value={logNotes}
                onChange={(e) => setLogNotes(e.target.value)}
                placeholder="Note rapide (es. pelle secca post retinolo)..."
              />
              <Button type="button" size="sm" onClick={() => void handleSaveToday()} disabled={upsertLog.isPending}>
                <Check className="size-4" />
                {upsertLog.isPending ? "Salvataggio..." : "Salva log giornaliero"}
              </Button>
            </div>
          </div>
        </GlassCard>

        <GlassCard className="p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-primary" />
            <h2 className="font-display text-lg font-semibold">Analisi Attivi, SPF & Scadenze PAO</h2>
          </div>
          {analysis.alerts.length === 0 ? (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-gain/30 bg-gain/[0.08] p-3 text-sm text-gain">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>Nessun conflitto tra principi attivi o scadenza critica rilevata nelle routine attive.</span>
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {analysis.alerts.map((a) => (
                <div
                  key={a.id}
                  className={cn(
                    "rounded-xl border p-3 text-sm",
                    a.tone === "danger"
                      ? "border-danger/35 bg-danger/10 text-danger"
                      : a.tone === "warn"
                        ? "border-warn/35 bg-warn/10 text-warn"
                        : "border-neon/25 bg-neon/[0.06] text-foreground",
                  )}
                >
                  <p className="font-medium">{a.title}</p>
                  <p className="mt-0.5 text-xs opacity-90">{a.detail}</p>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <div className="grid gap-4 lg:grid-cols-2">
          {routines.length === 0 ? (
            <GlassCard className="p-5 lg:col-span-2">
              <EmptyState
                icon={Droplets}
                title="Nessuna routine salvata"
                description="Aggiungi i tuoi prodotti qui sotto e usa il Coach Skincare AI per generare o importare la routine mattina e sera in 1 tocco."
              />
            </GlassCard>
          ) : (
            routines.map((r) => {
              const meta = SLOT_LABELS[r.slot] ?? { label: r.slot.toUpperCase(), icon: Droplets }
              const Icon = meta.icon
              return (
                <GlassCard key={r.id} className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon className="size-4 text-primary" />
                      <h3 className="font-display text-base font-semibold">{r.name}</h3>
                    </div>
                    <span className="rounded-full border border-border/70 px-2.5 py-0.5 text-xs font-medium">{meta.label}</span>
                  </div>
                  {r.notes && <p className="mt-1 text-xs text-muted-foreground">{r.notes}</p>}
                  <ol className="mt-3 space-y-2">
                    {r.steps.map((s) => (
                      <li key={s.id} className="flex items-start justify-between gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-sm">
                        <div>
                          <span className="mr-2 font-mono text-xs text-muted-foreground">{s.step_order}.</span>
                          <span className="font-medium">{s.product?.name ?? s.custom_label ?? "Passaggio"}</span>
                          {s.product?.brand && <span className="ml-1.5 text-xs text-muted-foreground">({s.product.brand})</span>}
                          {s.notes && <p className="mt-0.5 pl-5 text-xs text-muted-foreground">{s.notes}</p>}
                        </div>
                        <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] text-secondary-foreground">
                          {s.frequency}
                        </span>
                      </li>
                    ))}
                  </ol>
                </GlassCard>
              )
            })
          )}
        </div>

        <GlassCard className="p-5">
          <h2 className="font-display text-lg font-semibold">Prodotti in uso e PAO</h2>
          <form onSubmit={handleAddProduct} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <Input
              className="sm:col-span-2 lg:col-span-2"
              placeholder="Nome prodotto (es. Retinolo 0.3%)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Input placeholder="Brand (opzionale)" value={brand} onChange={(e) => setBrand(e.target.value)} />
            <NativeSelect
              value={category}
              onChange={(e) => setCategory(e.target.value as SkincareCategory)}
              aria-label="Categoria prodotto"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </NativeSelect>
            <Input
              placeholder="Attivi (es. retinol, niacinamide)"
              value={activesRaw}
              onChange={(e) => setActivesRaw(e.target.value)}
            />
            <div className="flex gap-2">
              <Input
                type="number"
                min={1}
                max={60}
                placeholder="PAO mesi"
                value={paoMonths}
                onChange={(e) => setPaoMonths(e.target.value)}
              />
              <Button type="submit" disabled={addProduct.isPending}>
                <Plus className="size-4" />
                Aggiungi
              </Button>
            </div>
            <div className="sm:col-span-2 lg:col-span-2">
              <Label className="text-[11px] text-muted-foreground">Data apertura (per scadenza PAO)</Label>
              <Input type="date" value={openedAt} onChange={(e) => setOpenedAt(e.target.value)} className="mt-1" />
            </div>
          </form>

          {products.length > 0 && (
            <div className="mt-4 grid gap-2 md:grid-cols-2">
              {products.map((p) => {
                const pao = paoMap.get(p.id)
                return (
                  <div
                    key={p.id}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-xl border p-3",
                      p.is_active ? "border-border/70 bg-card/40" : "border-border/40 bg-muted/20 opacity-65",
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-medium">{p.name}</p>
                        {p.brand && <span className="text-xs text-muted-foreground">· {p.brand}</span>}
                        <span className="rounded-full border border-border/70 px-2 py-0.5 text-[10px]">
                          {CATEGORY_LABELS[p.category] ?? p.category}
                        </span>
                        {pao && (
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-medium",
                              pao.state === "expired"
                                ? "bg-danger/15 text-danger"
                                : pao.state === "expiring"
                                  ? "bg-warn/15 text-warn"
                                  : "border border-border/70 text-muted-foreground",
                            )}
                          >
                            {pao.state === "expired" ? "PAO scaduto" : `PAO ${pao.daysLeft}g`}
                          </span>
                        )}
                      </div>
                      {p.actives.length > 0 && (
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">Attivi: {p.actives.join(", ")}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => toggleProduct.mutate({ id: p.id, is_active: !p.is_active })}
                      >
                        {p.is_active ? "Sospendi" : "Riattiva"}
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Elimina ${p.name}`}
                        onClick={() => setConfirmDeleteProd(p)}
                      >
                        <Trash2 className="size-4 text-muted-foreground hover:text-danger" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </GlassCard>

        <GlassCard className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">Coach Skincare AI (Zero Costi API)</h2>
              <p className="text-xs text-muted-foreground">
                Copia il prompt con prodotti, conflitti e log reali, allega se vuoi una foto in ChatGPT/Claude/Gemini e incolla il JSON qui sotto.
              </p>
            </div>
            <Button type="button" variant="outline" onClick={handleCopyPrompt}>
              <ClipboardCopy className="size-4" />
              {copiedPrompt ? "Prompt copiato" : "Copia Prompt Skincare AI"}
            </Button>
          </div>

          <div className="mt-4 space-y-2">
            <Label htmlFor="skincare-ai-json" className="text-xs text-muted-foreground">
              Incolla la risposta dell&apos;IA (contiene il blocco `vitruvian.skincare.v1`)
            </Label>
            <Textarea
              id="skincare-ai-json"
              rows={5}
              value={aiRaw}
              onChange={(e) => setAiRaw(e.target.value)}
              placeholder='Incolla qui la risposta completa o il blocco JSON "vitruvian.skincare.v1"...'
            />
            <div className="flex justify-end">
              <Button type="button" onClick={handleImportAi} disabled={!aiRaw.trim() || importRoutine.isPending}>
                <Sparkles className="size-4" />
                {importRoutine.isPending ? "Importazione..." : "Importa routine in 1 tocco"}
              </Button>
            </div>
          </div>
        </GlassCard>
      </div>

      <ConfirmDialog
        open={Boolean(confirmDeleteProd)}
        onOpenChange={(o) => {
          if (!o) setConfirmDeleteProd(null)
        }}
        title={`Eliminare ${confirmDeleteProd?.name ?? "prodotto"}?`}
        description="Verrà rimosso dall'elenco prodotti. Se lo stai solo interrompendo temporaneamente, usa “Sospendi”."
        pending={deleteProduct.isPending}
        onConfirm={async () => {
          if (!confirmDeleteProd) return
          try {
            await deleteProduct.mutateAsync(confirmDeleteProd.id)
            setConfirmDeleteProd(null)
            toast.success("Prodotto eliminato")
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Errore eliminazione")
          }
        }}
      />
    </>
  )
}
