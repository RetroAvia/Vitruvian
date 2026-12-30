"use client"

import { ArrowDown, ArrowUp, BatteryCharging, Check, CheckCircle2, ChevronDown, CloudOff, Copy, Flag, HeartPulse, Pause, Pencil, ShieldCheck, Trash2, Trophy } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { formatNumber, formatSigned } from "@/lib/format"
import { cn } from "@/lib/utils"

import type { Result } from "./player-types"

export function ResultScreen({
  result,
  autoLaunch,
  onToggleAutoLaunch,
  onLaunchApple,
  onConfirmAppleSynced,
  onClose,
  onEdit,
}: {
  result: Result
  autoLaunch: boolean
  onToggleAutoLaunch: (v: boolean) => void
  onLaunchApple: () => void
  onConfirmAppleSynced: () => void
  onClose: () => void
  onEdit: () => void
}) {
  const router = useRouter()
  const [copiedManual, setCopiedManual] = useState(false)
  const manualText = `${result.activityLabel} · Inizio ${result.startedAtLabel} · Durata ${result.durationMin} min · ~${result.kcal ?? 0} kcal`

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+1.25rem)] sm:p-6">
      <div className="mx-auto flex min-h-full max-w-sm flex-col items-center justify-center gap-4 text-center sm:gap-5">
        <div className={cn("relative grid size-20 place-items-center rounded-full ring-1 sm:size-24", result.isDeload ? "bg-bia/10 ring-bia/30" : "bg-gain/10 ring-gain/30")}>
          <span className={cn("animate-ring-burst absolute inset-0 rounded-full ring-2", result.isDeload ? "ring-bia" : "ring-gain")} aria-hidden />
          {result.isDeload ? <BatteryCharging className="size-9 text-bia sm:size-10" /> : result.prs.length ? <Trophy className="size-9 text-warn sm:size-10" /> : <Check className="size-9 text-gain sm:size-10" />}
        </div>
        <h2 className="text-2xl font-semibold">
          {result.isDeload ? "Sessione di scarico salvata" : result.prs.length ? "Nuovo record!" : "Allenamento salvato"}
        </h2>
        {result.isDeload && (
          <p className="flex max-w-sm items-center gap-2 rounded-xl bg-bia/10 px-3.5 py-2 text-xs text-bia ring-1 ring-inset ring-bia/25">
            <ShieldCheck className="size-4 shrink-0" />
            Progressi, carichi base e record restano protetti — nessuna penalità sui trend.
          </p>
        )}
        <dl className="grid w-full max-w-sm grid-cols-3 gap-2">
          {[
            { label: "serie", value: String(result.sets) },
            { label: "sollevate", value: result.volume > 0 ? `${formatNumber(result.volume / 1000, result.volume >= 10_000 ? 1 : 2)} t` : "—" },
            { label: "durata", value: result.minutes ? `${result.minutes}′` : "—" },
          ].map((x) => (
            <div key={x.label} className="flex flex-col-reverse rounded-2xl bg-accent/40 px-2 py-3">
              <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">{x.label}</dt>
              <dd className="font-display text-xl font-semibold tabular">{x.value}</dd>
            </div>
          ))}
        </dl>
        {result.kcal && (
          <p className="text-xs text-muted-foreground">
            Dispendio stimato: <strong className="text-foreground tabular">~{result.kcal} kcal</strong>
          </p>
        )}
        {!result.queued && (
          <div className="w-full max-w-sm space-y-2.5 rounded-2xl border border-danger/25 bg-danger/[0.05] p-3.5 text-left">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <HeartPulse className="size-4 text-danger" />
                <span>Apple Salute / Fitness</span>
              </div>
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-[11px] font-medium",
                  result.appleStatus === "synced" ? "text-gain" : result.appleStatus === "launched" ? "text-neon" : "text-muted-foreground",
                )}
              >
                {result.appleStatus === "synced" && <CheckCircle2 className="size-3.5" />}
                {result.appleStatus === "synced" ? "Salvato" : result.appleStatus === "launched" ? "Aperto su iPhone" : "Pronto (1 tap)"}
              </span>
            </div>

            <p className="text-[11px] text-muted-foreground tabular">
              {result.activityLabel} · {result.durationMin} min · ~{result.kcal ?? 0} kcal · inizio {result.startedAtLabel.slice(11)}
            </p>

            {result.appleStatus === "launched" ? (
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <Button size="sm" className="h-10 rounded-xl" onClick={onConfirmAppleSynced}>
                  <CheckCircle2 className="size-3.5" /> Conferma salvato in Salute
                </Button>
                <Button asChild variant="outline" size="sm" className="h-10 rounded-xl">
                  <a href={result.shortcutUrl} onClick={onLaunchApple}>
                    Riprova
                  </a>
                </Button>
              </div>
            ) : (
              <Button asChild variant="outline" size="sm" className="h-10 w-full rounded-xl">
                <a href={result.shortcutUrl} onClick={onLaunchApple}>
                  <HeartPulse className="size-3.5 text-danger" />
                  {result.appleStatus === "synced" ? "Reinvia ad Apple Salute" : "Salva in Apple Salute (1 tap)"}
                </a>
              </Button>
            )}

            <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-muted-foreground">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={autoLaunch}
                  onChange={(e) => onToggleAutoLaunch(e.target.checked)}
                  className="size-4 accent-[var(--neon)]"
                />
                <span>Apri in automatico su iPhone</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  setTimeout(() => router.push("/settings#salute"), 60)
                }}
                className="shrink-0 font-medium text-neon hover:underline"
              >
                Guida in 2 min →
              </button>
            </div>

            <details className="border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-medium text-foreground/85 [&::-webkit-details-marker]:hidden">
                <span>Oppure inserisci a mano in Salute</span>
                <ChevronDown className="size-3.5" />
              </summary>
              <div className="mt-2 space-y-1.5 rounded-xl bg-background/60 p-2.5">
                <p>Attività: <strong className="text-foreground">{result.activityLabel}</strong></p>
                <p>Inizio: <strong className="text-foreground tabular">{result.startedAtLabel}</strong></p>
                <p>Durata: <strong className="text-foreground tabular">{result.durationMin} minuti</strong></p>
                <p>Calorie attive: <strong className="text-foreground tabular">~{result.kcal ?? 0} kcal</strong></p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 w-full justify-center rounded-lg text-xs"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(manualText)
                      setCopiedManual(true)
                      setTimeout(() => setCopiedManual(false), 1500)
                    } catch {
                      toast.error("Copia non riuscita")
                    }
                  }}
                >
                  {copiedManual ? <Check className="size-3.5 text-gain" /> : <Copy className="size-3.5" />}
                  {copiedManual ? "Copiato" : "Copia riepilogo"}
                </Button>
              </div>
            </details>
          </div>
        )}
        {result.queued && (
          <p className="flex max-w-sm items-start gap-2 rounded-xl bg-bia/10 px-4 py-2.5 text-left text-sm text-bia ring-1 ring-inset ring-bia/25">
            <CloudOff className="mt-0.5 size-4 shrink-0" />
            Sei offline: la sessione è al sicuro sul telefono e verrà sincronizzata da sola appena torna la connessione.
          </p>
        )}
        {result.prs.length > 0 && (
          <p className="rounded-xl bg-warn/10 px-4 py-2 text-sm text-warn ring-1 ring-inset ring-warn/25">
            Nuovo record: <strong>{result.prs.join(", ")}</strong>
          </p>
        )}
        {result.changes.length > 0 && (
          <ul className="w-full max-w-sm space-y-1.5 text-left text-sm">
            <li className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Rispetto all&apos;ultima volta</li>
            {result.changes.map((c) => (
              <li key={c.name} className="flex items-center justify-between gap-3 rounded-xl bg-accent/40 px-3 py-2">
                <span className="truncate">{c.name}</span>
                <span className={cn("flex items-center gap-1 tabular", c.pct > 0.5 ? "text-gain" : c.pct < -0.5 ? "text-danger" : "text-muted-foreground")}>
                  {c.pct > 0.5 ? <ArrowUp className="size-3.5" /> : c.pct < -0.5 ? <ArrowDown className="size-3.5" /> : null}
                  {formatSigned(c.pct, 1)}%
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="w-full max-w-sm space-y-2">
          <Button className="h-12 w-full rounded-xl" onClick={onClose}>
            Chiudi
          </Button>
          {!result.queued && (
            <Button variant="ghost" className="w-full rounded-xl text-muted-foreground" onClick={onEdit}>
              <Pencil className="size-4" /> Hai sbagliato qualcosa? Modifica la sessione
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

/** Conferma in basso: concludere l'allenamento, oppure metterlo in pausa / annullarlo. */
export function ConfirmSheet({
  kind,
  done,
  total,
  onCancel,
  onFinish,
  onPause,
  onDiscard,
}: {
  kind: "finish" | "close"
  done: number
  total: number
  onCancel: () => void
  onFinish: () => void
  onPause: () => void
  onDiscard: () => void
}) {
  const [discard, setDiscard] = useState(false)
  return (
    <div className="absolute inset-0 z-10 flex items-end bg-background/70 backdrop-blur-sm sm:items-center sm:justify-center" onClick={onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-sheet-title"
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up w-full space-y-3 rounded-t-3xl border-t bg-popover p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-2xl sm:max-w-sm sm:rounded-3xl sm:border"
      >
        {kind === "finish" ? (
          <>
            <h2 id="confirm-sheet-title" className="flex items-center gap-2 text-lg font-semibold">
              <Flag className="size-5 shrink-0 text-neon" aria-hidden />
              <span>Concludere l&apos;allenamento?</span>
            </h2>
            <p className="text-sm text-muted-foreground">
              Hai completato <strong className="text-foreground">{done}</strong> serie su {total}.
              {done > 0 && done < total && " Verranno salvate solo le serie spuntate."}
            </p>
            <Button className="h-12 w-full rounded-xl" onClick={onFinish}>
              <Check className="size-4" /> Salva e termina
            </Button>
            <Button variant="outline" className="h-12 w-full rounded-xl" onClick={onCancel} autoFocus>
              Continua ad allenarmi
            </Button>
          </>
        ) : (
          <>
            <h2 id="confirm-sheet-title" className="text-lg font-semibold">
              Uscire dall&apos;allenamento?
            </h2>
            <p className="text-sm text-muted-foreground">
              {done > 0 ? `Hai già ${done} serie registrate.` : "Non hai ancora registrato serie."}
            </p>
            <Button className="h-12 w-full rounded-xl" onClick={onCancel} autoFocus>
              Torna all&apos;allenamento
            </Button>
            <Button variant="outline" className="h-12 w-full rounded-xl" onClick={onPause}>
              <Pause className="size-4" /> Metti in pausa (riprendi dopo)
            </Button>
            <Button
              variant="ghost"
              className={cn("h-12 w-full rounded-xl text-danger hover:bg-danger/10 hover:text-danger", discard && "bg-danger/10")}
              onClick={() => (discard ? onDiscard() : setDiscard(true))}
            >
              <Trash2 className="size-4" /> {discard ? "Sicuro? Tocca per eliminare tutto" : "Annulla allenamento"}
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
