"use client"

import {
  AlertTriangle,
  ArrowRight,
  AudioLines,
  Bell,
  BellOff,
  Clock,
  Headphones,
  Info,
  Play,
  Sparkles,
  Square,
  Target,
  Volume2,
  VolumeX,
  Wind,
} from "lucide-react"
import dynamic from "next/dynamic"
import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { Button } from "@/components/ui/button"
import {
  DEFAULT_MEDITATION_VOICE,
  getCloseClipId,
  getPrepClipId,
  getReentryClipId,
  MEDITATION_VOICES,
  playMeditationBell,
  playMeditationVoiceClip,
  preloadMeditationVoiceClips,
  stopSpeaking,
  unlockMeditationAudio,
  type MeditationVoiceId,
} from "@/lib/meditation-audio"
import { playSound } from "@/lib/sound"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

import type { MindRegulationSession } from "../api/mental"
import {
  computePathProgress,
  extractMeditationStats,
  getMomentRecommendation,
  getRecommendedMomentForHour,
  MEDITATION_INTERVAL_OPTIONS,
  MEDITATION_LEVELS,
  MEDITATION_PROGRAMS,
  MEDITATION_SOUNDSCAPES,
  resolveMeditationTimeline,
  type MeditationEyeMode,
  type MeditationIntervalBell,
  type MeditationLevel,
  type MeditationMomentId,
  type MeditationPathId,
  type MeditationSoundscapeId,
} from "../engine/meditation"
import {
  MeditationConsistencyStrip,
  MeditationLevelPathsCard,
  MeditationMomentCard,
  MeditationRecentHistory,
} from "./meditation-overview"
import { EyeModeSelector, Scale10Picker } from "./meditation-shared"

const MeditationSanctuaryOverlay = dynamic(
  () => import("./meditation-sanctuary-overlay").then((m) => m.MeditationSanctuaryOverlay),
  { ssr: false, loading: () => null },
)

export function MeditationStudio({ sessions = [] }: { sessions?: MindRegulationSession[] }) {
  const experienceMode = useUiStore((s) => s.experienceMode)
  const storedVoiceId = useUiStore((s) => s.meditationVoiceId)
  const storedVoiceEnabled = useUiStore((s) => s.meditationVoiceEnabled)
  const storedVoiceVolume = useUiStore((s) => s.meditationVoiceVolume)
  const storedEyeMode = useUiStore((s) => s.meditationEyeMode)
  const setMeditationVoiceId = useUiStore((s) => s.setMeditationVoiceId)
  const setMeditationVoiceEnabled = useUiStore((s) => s.setMeditationVoiceEnabled)
  const setMeditationVoiceVolume = useUiStore((s) => s.setMeditationVoiceVolume)
  const setMeditationEyeMode = useUiStore((s) => s.setMeditationEyeMode)

  const voiceId: MeditationVoiceId =
    storedVoiceId === "aura" || storedVoiceId === "enea" ? storedVoiceId : DEFAULT_MEDITATION_VOICE
  const voicePrefEnabled = typeof storedVoiceEnabled === "boolean" ? storedVoiceEnabled : true
  const voiceVolume =
    typeof storedVoiceVolume === "number" && Number.isFinite(storedVoiceVolume)
      ? Math.max(0.35, Math.min(1, storedVoiceVolume))
      : 0.88
  const eyeMode: MeditationEyeMode =
    storedEyeMode === "closed" || storedEyeMode === "open_soft" ? storedEyeMode : "open_soft"

  const [level, setLevel] = useState<MeditationLevel>(() => (experienceMode === "guided" ? "beginner" : "beginner"))
  const levelPrograms = useMemo(() => MEDITATION_PROGRAMS.filter((p) => p.level === level), [level])
  const [selectedId, setSelectedId] = useState<string>("breath_anchor")

  const program = useMemo(
    () => levelPrograms.find((p) => p.id === selectedId) ?? levelPrograms[0] ?? MEDITATION_PROGRAMS[0]!,
    [levelPrograms, selectedId],
  )

  const [momentId, setMomentId] = useState<MeditationMomentId>(() =>
    getRecommendedMomentForHour(new Date().getHours()),
  )
  const [pathId, setPathId] = useState<MeditationPathId>("7d")

  const [durationMin, setDurationMin] = useState<number>(program.defaultDurationMin)
  const [soundscape, setSoundscape] = useState<MeditationSoundscapeId>(program.defaultSoundscape)
  const [volume, setVolume] = useState<number>(0.42)
  const [intervalBell, setIntervalBell] = useState<MeditationIntervalBell>("none")
  const [bellsEnabled, setBellsEnabled] = useState<boolean>(() => !program.disableEndBellByDefault)
  const [prepEnabled, setPrepEnabled] = useState(true)

  // Check pre-sessione 1–10
  const [stressBefore, setStressBefore] = useState(6)
  const [focusBefore, setFocusBefore] = useState(5)
  const [sleepBefore, setSleepBefore] = useState(5)
  const [previewingVoice, setPreviewingVoice] = useState(false)

  // Stato apertura santuario: i tick del timer sono isolati dentro MeditationSanctuaryOverlay
  const [sanctuaryRunKey, setSanctuaryRunKey] = useState<number | null>(null)

  const stats = useMemo(() => extractMeditationStats(sessions), [sessions])
  const pathProgress = useMemo(() => computePathProgress(pathId, stats.recent), [pathId, stats.recent])
  const momentRec = useMemo(() => getMomentRecommendation(momentId, level), [momentId, level])

  const voiceEnabled = voicePrefEnabled && !program.isSilentTimer
  const isSleepProgram = Boolean(program.disableEndBellByDefault)
  const isEveningOrTense =
    isSleepProgram || momentId === "evening_sleep" || momentId === "after_conflict" || stressBefore >= 7

  const applyProgramDefaults = useCallback((found: (typeof MEDITATION_PROGRAMS)[number]) => {
    setLevel(found.level)
    setSelectedId(found.id)
    setDurationMin(found.defaultDurationMin)
    setSoundscape(found.defaultSoundscape)
    setBellsEnabled(!found.disableEndBellByDefault)
    if (found.disableEndBellByDefault) setIntervalBell("none")
  }, [])

  const selectLevel = useCallback(
    (next: MeditationLevel) => {
      setLevel(next)
      const first = MEDITATION_PROGRAMS.find((p) => p.level === next)
      if (first) applyProgramDefaults(first)
      playSound("tap")
    },
    [applyProgramDefaults],
  )

  const selectProgram = useCallback(
    (id: string) => {
      const found = MEDITATION_PROGRAMS.find((p) => p.id === id)
      if (!found) return
      applyProgramDefaults(found)
      playSound("tap")
    },
    [applyProgramDefaults],
  )

  const applyMomentRecommendation = useCallback(() => {
    applyProgramDefaults(momentRec.program)
    setDurationMin(momentRec.durationMin)
    setSoundscape(momentRec.soundscape)
    if (momentRec.moment.recommendedEyeMode) {
      setMeditationEyeMode(momentRec.moment.recommendedEyeMode)
    }
    playSound("tap")
    toast.success(`Impostata: ${momentRec.program.title} (${momentRec.durationMin} min)`)
  }, [applyProgramDefaults, momentRec, setMeditationEyeMode])

  const applyPathNextDay = useCallback(() => {
    const next = pathProgress.nextDay
    const found = MEDITATION_PROGRAMS.find((p) => p.id === next.programId)
    if (!found) return
    applyProgramDefaults(found)
    setDurationMin(next.durationMin)
    playSound("tap")
    toast.success(`Giorno ${next.day}: ${found.title} (${next.durationMin} min)`)
  }, [applyProgramDefaults, pathProgress.nextDay])

  const handleSelectVoice = (next: MeditationVoiceId) => {
    if (previewingVoice) {
      stopSpeaking()
      setPreviewingVoice(false)
    }
    setMeditationVoiceId(next)
    playSound("tap")
  }

  const toggleVoicePreview = () => {
    unlockMeditationAudio()
    if (previewingVoice) {
      stopSpeaking()
      setPreviewingVoice(false)
      return
    }
    setPreviewingVoice(true)
    void playMeditationVoiceClip({
      clipId: "voice_preview",
      voiceId,
      volume: voiceVolume,
      fadeInSec: 0.75,
      fadeOutSec: 0.65,
      fallbackText: "Benvenuto nel tuo spazio di quiete. Fai un respiro lento e profondo, e lascia andare ogni tensione.",
      onEnd: () => setPreviewingVoice(false),
    })
  }

  useEffect(() => {
    return () => {
      stopSpeaking()
    }
  }, [])

  const startSession = () => {
    unlockMeditationAudio()
    stopSpeaking()
    setPreviewingVoice(false)

    if (voiceEnabled) {
      const timeline = resolveMeditationTimeline(program, durationMin * 60, { eyeMode })
      const preloadIds = new Set<string>([
        getPrepClipId(eyeMode),
        getCloseClipId(eyeMode),
        getReentryClipId(1),
        getReentryClipId(2),
        getReentryClipId(3),
        ...timeline.map((s) => s.clipId),
      ])
      preloadMeditationVoiceClips(voiceId, [...preloadIds])
    }

    if (!prepEnabled && bellsEnabled && !isSleepProgram) {
      playMeditationBell("start")
    }

    setSanctuaryRunKey((prev) => (prev == null ? 1 : prev + 1))
  }

  const closeSanctuary = useCallback(() => {
    setSanctuaryRunKey(null)
  }, [])

  return (
    <div className="space-y-5">
      <MeditationConsistencyStrip stats={stats} />

      <MeditationMomentCard
        momentId={momentId}
        onSelectMoment={setMomentId}
        momentRec={momentRec}
        onApplyMoment={applyMomentRecommendation}
      />

      <MeditationLevelPathsCard
        level={level}
        pathId={pathId}
        pathProgress={pathProgress}
        levelPrograms={levelPrograms}
        selectedProgramId={program.id}
        onSelectLevel={selectLevel}
        onSelectPath={setPathId}
        onApplyPathNextDay={applyPathNextDay}
        onSelectProgram={selectProgram}
      />

      {/* Session Configurator */}
      <GlassCard raised accent={program.accent} className="space-y-5 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 rounded-full border border-neon/35 bg-neon/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-neon">
              <Sparkles className="size-3" /> {MEDITATION_LEVELS[program.level].label} · {program.category}
            </span>
            <h3 className="flex items-center gap-1.5 font-display text-lg font-semibold tracking-tight sm:text-xl">
              {program.title}
              {program.id === "open_monitoring" && <InfoTip term="open_monitoring" />}
            </h3>
            <p className="text-xs text-muted-foreground">Durata consigliata: {program.recommendedDurationLabel}</p>
          </div>
          <Button size="lg" onClick={startSession} className="h-11 w-full gap-2 rounded-xl sm:w-auto sm:min-w-48">
            <Play className="size-4" /> Avvia ({durationMin} min)
          </Button>
        </div>

        {/* Rich Practice Guide */}
        <div className="grid gap-3 md:grid-cols-2">
          <div className="surface-inset flex items-start gap-2.5 rounded-2xl p-3.5 text-xs">
            <Target className="mt-0.5 size-4 shrink-0 text-gain" />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Obiettivo &amp; beneficio tangibile</p>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">{program.goalAndBenefit}</p>
            </div>
          </div>
          <div className="surface-inset flex items-start gap-2.5 rounded-2xl p-3.5 text-xs">
            <Info className="mt-0.5 size-4 shrink-0 text-neon" />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Cosa è normale sentire</p>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">{program.normalToFeel}</p>
            </div>
          </div>
          <div className="surface-inset flex items-start gap-2.5 rounded-2xl p-3.5 text-xs">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Errori comuni da evitare</p>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">{program.commonMistakes}</p>
            </div>
          </div>
          <div className="surface-inset flex items-start gap-2.5 rounded-2xl p-3.5 text-xs">
            <Wind className="mt-0.5 size-4 shrink-0 text-bia" />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Postura &amp; progressione</p>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">{program.postureTip}</p>
              {program.progressionNext && (
                <button
                  type="button"
                  onClick={() => selectProgram(program.progressionNext!.programId)}
                  className="inline-flex items-center gap-1 pt-0.5 font-semibold text-bia hover:underline"
                >
                  Prossimo passo: {program.progressionNext.label} <ArrowRight className="size-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Mandatory Eye Mode Choice */}
        <EyeModeSelector value={eyeMode} onChange={setMeditationEyeMode} highlightOpen={isEveningOrTense} />

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Durata + Campane + Voce */}
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Durata sessione
                </p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDurationMin(program.shortDurationMin)}
                    className={cn(
                      "rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold transition-colors",
                      durationMin === program.shortDurationMin
                        ? "border-gain/50 bg-gain/15 text-gain"
                        : "border-border/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Breve ({program.shortDurationMin}m)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDurationMin(program.fullDurationMin)}
                    className={cn(
                      "rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold transition-colors",
                      durationMin === program.fullDurationMin
                        ? "border-bia/50 bg-bia/15 text-bia"
                        : "border-border/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Completa ({program.fullDurationMin}m)
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {program.durationsMin.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDurationMin(m)}
                    className={cn(
                      "min-w-[60px] rounded-xl border px-3 py-2 font-mono text-xs font-semibold transition-all active:scale-95",
                      durationMin === m
                        ? "border-neon/55 bg-neon/15 text-foreground"
                        : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {m} min
                  </button>
                ))}
              </div>
            </div>

            {!isSleepProgram && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Campane d&apos;intervallo (morbide)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {MEDITATION_INTERVAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setIntervalBell(opt.id)}
                      className={cn(
                        "rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
                        intervalBell === opt.id
                          ? "border-bia/55 bg-bia/15 text-foreground"
                          : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isSleepProgram && (
              <div className="rounded-2xl border border-bia/35 bg-bia/10 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
                <strong className="text-foreground">Modalità Notte sicura:</strong> nessuna campana finale, voce che
                scende gradualmente di volume, ancoraggio calmo nella stanza e dissolvenza finale del suono.
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {!isSleepProgram && (
                <button
                  type="button"
                  aria-pressed={bellsEnabled}
                  onClick={() => setBellsEnabled((v) => !v)}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors",
                    bellsEnabled ? "border-neon/45 bg-neon/12 text-foreground" : "border-border/60 text-muted-foreground",
                  )}
                >
                  {bellsEnabled ? <Bell className="size-3.5 text-neon" /> : <BellOff className="size-3.5" />}
                  Campane morbide
                </button>
              )}
              {!program.isSilentTimer && (
                <button
                  type="button"
                  aria-pressed={voicePrefEnabled}
                  onClick={() => {
                    const next = !voicePrefEnabled
                    setMeditationVoiceEnabled(next)
                    if (!next && previewingVoice) {
                      stopSpeaking()
                      setPreviewingVoice(false)
                    }
                  }}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors",
                    voicePrefEnabled ? "border-gain/45 bg-gain/12 text-foreground" : "border-border/60 text-muted-foreground",
                  )}
                >
                  <AudioLines className={cn("size-3.5", voicePrefEnabled && "text-gain")} />
                  Voce guida IT
                </button>
              )}
              <button
                type="button"
                aria-pressed={prepEnabled}
                onClick={() => setPrepEnabled((v) => !v)}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors",
                  prepEnabled ? "border-bia/45 bg-bia/12 text-foreground" : "border-border/60 text-muted-foreground",
                )}
              >
                <Clock className={cn("size-3.5", prepEnabled && "text-bia")} />
                Prep. dolce
              </button>
            </div>

            {!program.isSilentTimer && (
              <div className="surface-inset space-y-2.5 rounded-2xl p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    <AudioLines className="size-3.5 text-gain" />
                    Voce guida femminile · Gemini Studio
                  </div>
                  <button
                    type="button"
                    onClick={toggleVoicePreview}
                    aria-pressed={previewingVoice}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors active:scale-95",
                      previewingVoice
                        ? "border-gain/50 bg-gain/15 text-gain"
                        : "border-border/70 bg-background/50 text-foreground hover:border-gain/40 hover:text-gain",
                    )}
                  >
                    {previewingVoice ? <Square className="size-2.5 fill-current" /> : <Play className="size-2.5 fill-current" />}
                    {previewingVoice ? "Stop" : "Ascolta Aura"}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {MEDITATION_VOICES.map((v) => {
                    const active = voiceId === v.id
                    return (
                      <button
                        key={v.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleSelectVoice(v.id)}
                        className={cn(
                          "rounded-xl border px-2.5 py-2 text-left transition-colors active:scale-[0.99]",
                          active
                            ? "border-gain/50 bg-gain/12 text-foreground"
                            : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <p className="text-xs font-semibold text-foreground">{v.label}</p>
                        <p className="text-[10px] text-muted-foreground">{v.subtitle}</p>
                      </button>
                    )
                  })}
                </div>

                {voicePrefEnabled && (
                  <div className="flex items-center gap-2.5 pt-0.5">
                    <VolumeX className="size-3.5 shrink-0 text-muted-foreground" />
                    <input
                      type="range"
                      min={0.35}
                      max={1}
                      step={0.05}
                      value={voiceVolume}
                      onChange={(e) => setMeditationVoiceVolume(Number(e.target.value))}
                      aria-label="Volume voce guida"
                      className="h-1.5 flex-1 cursor-pointer accent-primary"
                    />
                    <span className="w-8 text-right font-mono text-[10px] tabular text-muted-foreground">
                      {Math.round(voiceVolume * 100)}%
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Soundscape + Volume + Check Pre 1–10 */}
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Ambiente sonoro (sotto la voce)
                </p>
                {soundscape !== "silence" && (
                  <span className="font-mono text-[10.5px] text-muted-foreground">{Math.round(volume * 100)}%</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {MEDITATION_SOUNDSCAPES.map((sc) => {
                  const active = soundscape === sc.id
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setSoundscape(sc.id)}
                      className={cn(
                        "rounded-xl border px-2.5 py-2 text-left transition-colors",
                        active
                          ? "border-neon/50 bg-neon/12 text-foreground"
                          : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <p className="flex items-center gap-1 truncate text-[11.5px] font-semibold">
                        {sc.headphonesRecommended && <Headphones className="size-3 shrink-0 text-bia" />}
                        <span className="truncate">{sc.label}</span>
                      </p>
                    </button>
                  )
                })}
              </div>
              {soundscape !== "silence" && (
                <div className="flex items-center gap-3 pt-1">
                  <VolumeX className="size-3.5 text-muted-foreground" />
                  <input
                    type="range"
                    min={0.05}
                    max={0.85}
                    step={0.05}
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    aria-label="Volume ambiente sonoro"
                    className="h-1.5 flex-1 cursor-pointer accent-primary"
                  />
                  <Volume2 className="size-3.5 text-muted-foreground" />
                </div>
              )}
              {soundscape === "binaural_theta" && (
                <p className="text-[11px] text-bia">
                  Consigliate cuffie stereo per percepire correttamente il battimento Theta 6 Hz.
                </p>
              )}
              {soundscape === "silence" && !program.isSilentTimer && (
                <p className="text-[11px] text-muted-foreground">
                  Fondo di stanza caldissimo e bassissimo attivo per evitare rientri vocali bruschi.
                </p>
              )}
            </div>

            <div className="surface-inset space-y-3 rounded-2xl p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Check rapido prima di iniziare (1–10)
              </p>
              <Scale10Picker
                label="Stress"
                value={stressBefore}
                onChange={setStressBefore}
                tone="stress"
                lowLabel="Calmo"
                highLabel="Alto"
              />
              <Scale10Picker
                label="Focus"
                value={focusBefore}
                onChange={setFocusBefore}
                tone="positive"
                lowLabel="Disperso"
                highLabel="Nitido"
              />
              <Scale10Picker
                label="Sonno / Riposo"
                value={sleepBefore}
                onChange={setSleepBefore}
                tone="positive"
                lowLabel="Stanco"
                highLabel="Riposato"
              />
            </div>
          </div>
        </div>
      </GlassCard>

      <MeditationRecentHistory recent={stats.recent} />

      {sanctuaryRunKey !== null && (
        <MeditationSanctuaryOverlay
          key={sanctuaryRunKey}
          program={program}
          durationMin={durationMin}
          soundscape={soundscape}
          volume={volume}
          intervalBell={intervalBell}
          bellsEnabled={bellsEnabled}
          prepEnabled={prepEnabled}
          voiceId={voiceId}
          voicePrefEnabled={voicePrefEnabled}
          voiceVolume={voiceVolume}
          eyeMode={eyeMode}
          stressBefore={stressBefore}
          focusBefore={focusBefore}
          sleepBefore={sleepBefore}
          onChangeEyeMode={setMeditationEyeMode}
          onToggleVoicePref={setMeditationVoiceEnabled}
          onClose={closeSanctuary}
        />
      )}
    </div>
  )
}
