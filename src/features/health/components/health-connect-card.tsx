"use client"

import {
  Activity,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Dumbbell,
  HeartPulse,
  KeyRound,
  LoaderCircle,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Unplug,
  Watch,
} from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { APPLE_SHORTCUT_NAME, buildTestAppleFitnessShortcutUrl } from "@/features/training/engine/apple-fitness"
import { formatDate } from "@/lib/format"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

import { useCreateHealthToken, useDisconnectHealth, useHealthDays, useHealthLink } from "../api/health"
import { formatMetric } from "../engine/health"
import { HealthDiagnosticsCard } from "./health-diagnostics-card"

function CopyField({ label, value, secret }: { label: string; value: string; secret?: boolean }) {
  const [copied, setCopied] = useState(false)
  return (
    <div>
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className="flex items-center gap-2">
        <code className={cn("min-w-0 flex-1 truncate rounded-lg bg-accent/50 px-3 py-2 text-xs", secret && "font-semibold text-neon")}>{value}</code>
        <Button
          size="icon"
          variant="outline"
          className="size-10 shrink-0 rounded-lg"
          aria-label={`Copia ${label}`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value)
              setCopied(true)
              playSound("check")
              setTimeout(() => setCopied(false), 1500)
            } catch {
              toast.error("Copia non riuscita: tieni premuto il testo e copialo a mano")
            }
          }}
        >
          {copied ? <Check className="size-4 text-gain" /> : <Copy className="size-4" />}
        </Button>
      </div>
    </div>
  )
}

function CopyPill({ label, value }: { label?: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied(true)
          playSound("check")
          setTimeout(() => setCopied(false), 1400)
        } catch {
          toast.error("Copia non riuscita")
        }
      }}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border bg-background/70 px-2.5 py-1 text-xs font-medium transition-colors hover:border-neon/40 active:scale-[0.98]"
    >
      {label && <span className="text-muted-foreground">{label}:</span>}
      <code className="font-mono text-foreground">{value}</code>
      {copied ? <Check className="size-3.5 text-gain" /> : <Copy className="size-3 text-muted-foreground" />}
    </button>
  )
}

const V = ({ children }: { children: React.ReactNode }) => (
  <span className="rounded bg-accent/70 px-1.5 py-0.5 font-medium text-foreground">{children}</span>
)

type HealthTab = "workouts" | "daily"

/** Collegamento con Apple Salute / Apple Fitness tramite Comandi Rapidi (e Mi Band tramite Mi Fitness). */
export function HealthConnectCard() {
  const linkQ = useHealthLink()
  const daysQ = useHealthDays()
  const create = useCreateHealthToken()
  const disconnect = useDisconnectHealth()
  const autoLaunch = useUiStore((s) => s.autoLaunchAppleFitness)
  const setAutoLaunch = useUiStore((s) => s.setAutoLaunchAppleFitness)

  const [tab, setTab] = useState<HealthTab>("workouts")
  const [token, setToken] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [origin, setOrigin] = useState("")

  useEffect(() => {
    setOrigin(window.location.origin)
    if (window.location.hash === "#salute") {
      setTimeout(() => document.getElementById("salute")?.scrollIntoView({ behavior: "smooth", block: "start" }), 200)
    }
  }, [])

  const link = linkQ.data
  const latestDay = daysQ.data?.[0] ?? null
  const url = `${origin}/api/health`
  const workoutsPullUrl = `${origin}/api/health/workouts`

  async function generate() {
    try {
      const t = await create.mutateAsync()
      setToken(t)
      playSound("success")
    } catch (e) {
      playSound("error")
      toast.error("Codice non creato", { description: e instanceof Error ? e.message : undefined })
    }
  }

  return (
    <GlassCard className="p-4 sm:p-6" id="salute">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-danger/10 text-danger ring-1 ring-inset ring-danger/25">
          <HeartPulse className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Apple Salute e Fitness</h2>
          <p className="text-xs text-muted-foreground">Invia gli allenamenti su iPhone e ricevi passi, sonno e battiti.</p>
        </div>
      </div>

      {link?.available === false ? (
        <p className="rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn ring-1 ring-inset ring-warn/25">
          L&apos;integrazione Apple Salute non è ancora attiva su questo database: completa l&apos;aggiornamento dello schema per collegarla.
        </p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
            {link ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gain/15 px-2.5 py-1 font-medium text-gain">
                <CheckCircle2 className="size-3.5" />
                Collegato{link.last_used_at ? ` · ultimo invio ${formatDate(link.last_used_at.slice(0, 10), "medium")}` : " · pronto"}
              </span>
            ) : (
              <span className="rounded-full bg-accent px-2.5 py-1 text-muted-foreground">Sync giornaliera non collegata</span>
            )}
            {latestDay && (
              <span className="text-muted-foreground">dati fino al {formatDate(latestDay.day, "medium")}</span>
            )}
          </div>

          <div role="tablist" aria-label="Modalità Apple Salute" className="mb-4 grid grid-cols-2 gap-1 rounded-xl border bg-background/40 p-1">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "workouts"}
              onClick={() => setTab("workouts")}
              className={cn(
                "flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors",
                tab === "workouts" ? "bg-neon/15 text-neon ring-1 ring-inset ring-neon/30" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Dumbbell className="size-3.5 shrink-0" />
              <span className="truncate">Allenamenti → Salute</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "daily"}
              onClick={() => setTab("daily")}
              className={cn(
                "flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors",
                tab === "daily" ? "bg-neon/15 text-neon ring-1 ring-inset ring-neon/30" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Activity className="size-3.5 shrink-0" />
              <span className="truncate">Salute → Vitruvian</span>
            </button>
          </div>

          {tab === "workouts" && (
            <div className="space-y-3.5 text-xs">
              <div className="surface-inset space-y-2.5 rounded-xl p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Smartphone className="size-3.5 text-neon" /> Setup facile (2 blocchi, 30 sec)
                  </p>
                  <span className="rounded-full bg-gain/10 px-2 py-0.5 text-[10px] font-medium text-gain">Zero JSON</span>
                </div>
                <p className="leading-relaxed text-muted-foreground">
                  Niente dizionari né codici complessi: Vitruvian invia solo i minuti e il tuo iPhone registra l&apos;allenamento in Salute con <strong>2 blocchi</strong>.
                </p>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <CopyPill label="Nome comando" value={APPLE_SHORTCUT_NAME} />
                </div>
                <p className="text-[11px] text-warn">
                  Se avevi già creato un comando chiamato &ldquo;{APPLE_SHORTCUT_NAME}&rdquo;, <strong>eliminalo prima</strong> così parti pulito.
                </p>
              </div>

              {/* Anteprima visiva dei 2 blocchi */}
              <div className="space-y-2 rounded-xl border border-neon/25 bg-neon/[0.04] p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-neon">Come deve apparire su iPhone</p>

                <div className="rounded-lg border bg-background/80 p-2.5">
                  <p className="text-[11px] font-semibold text-foreground">Blocco 1 · Calcola</p>
                  <p className="mt-1 text-muted-foreground">
                    <V>Input comando rapido</V> <V>×</V> <V>6</V>
                  </p>
                </div>

                <div className="rounded-lg border bg-background/80 p-2.5">
                  <p className="text-[11px] font-semibold text-foreground">Blocco 2 · Registra allenamento (Salute)</p>
                  <ul className="mt-1 space-y-1 text-muted-foreground">
                    <li>• <strong>Tipo</strong>: <V>Allenamento della forza tradizionale</V></li>
                    <li>• <strong>Data</strong>: <V>Data attuale</V> <em>(non toccare)</em></li>
                    <li>• <strong>Durata</strong>: <V>Input comando rapido</V> · <V>minuti</V></li>
                    <li>• <strong>Calorie</strong>: <V>Risultato calcolo</V> · <V>kcal</V></li>
                    <li>• <strong>Distanza</strong> <em>(se visibile)</em>: <V>0</V></li>
                  </ul>
                </div>
              </div>

              <ol className="surface-inset list-decimal space-y-1.5 rounded-xl p-3 pl-7 leading-relaxed text-muted-foreground">
                <li>
                  Apri <strong className="text-foreground">Comandi Rapidi</strong> → <V>+</V> → rinomina esattamente in <V>{APPLE_SHORTCUT_NAME}</V>.
                </li>
                <li>
                  Aggiungi <V>Calcola</V> → tocca il primo numero → scegli <V>Input comando rapido</V> → operazione <V>×</V> → scrivi <V>6</V>.
                </li>
                <li>
                  Aggiungi <V>Registra allenamento</V> → in <strong>Durata</strong> tieni premuto sul numero e scegli <V>Input comando rapido</V> (unità <V>minuti</V>).
                </li>
                <li>
                  In <strong>Calorie</strong> tieni premuto sul numero e scegli <V>Risultato calcolo</V> (unità <V>kcal</V>); se c&apos;è <strong>Distanza</strong> scrivi <V>0</V>. Lascia <strong>Data</strong> su <V>Data attuale</V>.
                </li>
              </ol>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Button asChild size="sm" className="h-11 rounded-xl">
                  <a href={buildTestAppleFitnessShortcutUrl()} onClick={() => playSound("tap")}>
                    <Play className="size-3.5" /> Testa Comando Rapido (prova 1 min)
                  </a>
                </Button>
              </div>

              <div className="space-y-1 rounded-xl border border-warn/30 bg-warn/[0.07] p-3 text-[11px] leading-relaxed text-muted-foreground">
                <p className="font-semibold text-warn">Controllo permessi iPhone (1 volta sola)</p>
                <p>
                  Se al test esce ancora errore, apri <strong className="text-foreground">Impostazioni iPhone → Salute → Accesso dati e dispositivi → Comandi Rapidi</strong> e attiva{" "}
                  <V>Allenamenti</V> ed <V>Energia attiva</V>. Avvia il test sempre dal pulsante qui sopra (non da ▶ in Comandi Rapidi).
                </p>
              </div>

              <label className="surface-inset flex cursor-pointer items-center justify-between gap-3 rounded-xl p-3 text-xs">
                <span className="min-w-0">
                  <span className="block font-medium text-foreground">Apri automaticamente a fine allenamento</span>
                  <span className="block text-[11px] text-muted-foreground">Su iPhone lancia subito il Comando Rapido appena salvi la seduta.</span>
                </span>
                <input
                  type="checkbox"
                  checked={autoLaunch}
                  onChange={(e) => setAutoLaunch(e.target.checked)}
                  className="size-5 shrink-0 accent-[var(--neon)]"
                />
              </label>

              <details className="surface-inset group rounded-xl p-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold text-foreground [&::-webkit-details-marker]:hidden">
                  <span>Opzionale: sincronizzazione automatica notturna (zero tap)</span>
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-2.5 space-y-2 border-t pt-2.5 leading-relaxed text-muted-foreground">
                  <p>
                    Se non vuoi toccare nulla a fine seduta, crea un Comando Rapido con <strong>1 sola chiamata HTTP</strong> e impostalo come Automazione alle 23:35:
                  </p>
                  <ol className="list-decimal space-y-1.5 pl-4">
                    <li>
                      <V>Ottieni contenuti di URL</V> → Metodo <V>POST</V>, Corpo <V>JSON</V> con campi Testo <V>token</V> (il tuo codice personale), <V>auto_ack</V> = <V>true</V> e <V>latest_only</V> = <V>true</V>.
                    </li>
                    <li>
                      <V>Ottieni valore dizionario</V> per chiave <V>latest</V> (l&apos;ultimo allenamento non sincronizzato, già confermato lato server).
                    </li>
                    <li>
                      <V>Registra allenamento</V> usando da quel dizionario <V>started_at_local</V> (Data), <V>duration_min</V> (Durata) e <V>active_kcal</V> (Calorie).
                    </li>
                  </ol>
                  <CopyField label="Endpoint Sync Automatica (POST)" value={workoutsPullUrl} />
                </div>
              </details>
            </div>
          )}

          {tab === "daily" && (
            <div className="space-y-3.5 text-xs">
              {latestDay && (
                <div className="surface-inset flex flex-wrap items-center justify-between gap-2 rounded-xl p-3">
                  <span className="font-semibold text-foreground">Ultimo giorno ricevuto ({formatDate(latestDay.day, "medium")})</span>
                  <span className="text-muted-foreground tabular">
                    {[
                      latestDay.steps !== null ? `${formatMetric("steps", latestDay.steps)} passi` : null,
                      latestDay.sleep_min !== null ? formatMetric("sleep_min", latestDay.sleep_min / 60) : null,
                      latestDay.resting_hr !== null ? formatMetric("resting_hr", latestDay.resting_hr) : null,
                      latestDay.active_kcal !== null ? formatMetric("active_kcal", latestDay.active_kcal) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Nessuna metrica"}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button size="sm" className="h-10 rounded-xl" onClick={() => void generate()} disabled={create.isPending || linkQ.isPending}>
                  {create.isPending ? <LoaderCircle className="size-4 animate-spin" /> : link ? <RefreshCw className="size-4" /> : <KeyRound className="size-4" />}
                  {link ? "Nuovo codice" : "Collega Apple Salute"}
                </Button>
                {link && (
                  <Button size="sm" variant="ghost" className="h-10 rounded-xl text-muted-foreground" onClick={() => setConfirm(true)}>
                    <Unplug className="size-4" /> Scollega
                  </Button>
                )}
              </div>

              {token && (
                <div className="space-y-2.5 rounded-xl border border-neon/30 bg-neon/[0.04] p-3.5">
                  <p className="text-xs text-muted-foreground">
                    Copia questi valori nel Comando Rapido. <strong className="text-foreground">Il codice si vede solo adesso</strong>: se lo perdi, generane uno nuovo.
                  </p>
                  <CopyField label="Indirizzo invio dati (URL)" value={url} />
                  <CopyField label="Codice personale (token)" value={token} secret />
                </div>
              )}

              <div className="surface-inset flex gap-2.5 rounded-xl p-3">
                <Watch className="mt-0.5 size-4 shrink-0 text-neon" />
                <div className="min-w-0 space-y-1 text-muted-foreground">
                  <p className="font-semibold text-foreground">Mi Band / Xiaomi (facoltativo)</p>
                  <p className="leading-relaxed">
                    In <V>Mi Fitness</V> → <V>Profilo</V> → <V>Servizi di terze parti</V> attiva <V>Apple Salute</V> e consenti tutte le categorie. Se usi iPhone o Apple Watch salta questo passo.
                  </p>
                </div>
              </div>

              <ol className="space-y-2 text-muted-foreground">
                <li className="surface-inset flex gap-2.5 rounded-xl p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-neon/15 text-[11px] font-bold text-neon">1</span>
                  <div className="min-w-0 space-y-1">
                    <p className="font-semibold text-foreground">Raccogli passi, energia e battiti</p>
                    <p className="leading-relaxed">
                      In <V>Comandi Rapidi</V> → <V>+</V> → <V>Trova campioni Salute</V> per <V>Passi</V> (Data: Oggi) → <V>Calcola statistiche</V> → <V>Somma</V>. Ripeti per <V>Energia attiva</V> e <V>Frequenza cardiaca a riposo</V> (Ordina: più recente, Limite 1).
                    </p>
                  </div>
                </li>
                <li className="surface-inset flex gap-2.5 rounded-xl p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-neon/15 text-[11px] font-bold text-neon">2</span>
                  <div className="min-w-0 space-y-1">
                    <p className="font-semibold text-foreground">Sonno (facoltativo)</p>
                    <p className="leading-relaxed">
                      <V>Trova campioni Salute</V> (<V>Analisi del sonno</V>, ultimo 1 giorno, Valore diverso da <em>A letto</em> e <em>Sveglio</em>) → <V>Ottieni dettagli dei campioni Salute</V> (<V>Durata</V>) → <V>Calcola statistiche</V> (<V>Somma</V>).
                    </p>
                  </div>
                </li>
                <li className="surface-inset flex gap-2.5 rounded-xl p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-neon/15 text-[11px] font-bold text-neon">3</span>
                  <div className="min-w-0 space-y-1">
                    <p className="font-semibold text-foreground">Invia a Vitruvian ogni sera</p>
                    <p className="leading-relaxed">
                      <V>Ottieni contenuti di URL</V> → <V>POST</V> verso <V>/api/health</V> → Corpo <V>JSON</V> con <V>token</V>, <V>steps</V>, <V>active_kcal</V>, <V>resting_hr</V>, <V>sleep_hours</V>. Poi crea un&apos;Automazione alle <strong>23:30</strong> con <V>Esegui immediatamente</V>.
                    </p>
                  </div>
                </li>
              </ol>

              <p className="flex items-start gap-2 rounded-xl bg-accent/40 px-3 py-2 text-[11px] text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-gain" />
                <span>Il codice permette solo di inviare i dati al tuo account (nel database c&apos;è solo l&apos;impronta SHA-256). Puoi scollegarlo quando vuoi.</span>
              </p>
            </div>
          )}
        </>
      )}

      <HealthDiagnosticsCard rows={daysQ.data ?? []} />

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Scollegare Apple Salute?"
        description="Il codice smette di funzionare. I dati già ricevuti restano nell'app."
        confirmLabel="Scollega"
        pending={disconnect.isPending}
        onConfirm={async () => {
          try {
            await disconnect.mutateAsync(false)
            setToken(null)
            setConfirm(false)
            toast.success("Apple Salute scollegata")
          } catch (e) {
            toast.error("Operazione non riuscita", { description: e instanceof Error ? e.message : undefined })
          }
        }}
      />
    </GlassCard>
  )
}
