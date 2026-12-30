"use client"

import { Activity, ChevronRight, Moon, Sparkles } from "lucide-react"

import { GlassCard } from "@/components/shared/glass-card"
import { relativeDay } from "@/lib/format"
import { cn } from "@/lib/utils"

import {
  autoTitleFromDream,
  DREAM_EMOTION_MAP,
  DREAM_FLAGS,
  type DreamContext,
  type DreamEntry,
} from "../../engine/dreams"
import type { DreamInspectorTab } from "./dream-inspector-drawer"

const EMOTION_BADGE_TONE: Record<string, string> = {
  gain: "border-gain/40 bg-gain/12 text-gain",
  neon: "border-neon/40 bg-neon/12 text-neon",
  warn: "border-warn/40 bg-warn/12 text-warn",
  danger: "border-danger/40 bg-danger/12 text-danger",
  muted: "border-border/70 bg-muted/60 text-muted-foreground",
}

const EMOTION_ACCENT_BAR: Record<string, string> = {
  gain: "bg-gain",
  neon: "bg-neon",
  warn: "bg-warn",
  danger: "bg-danger",
  muted: "bg-bia",
}

function formatRecordedTime(iso: string): string | null {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

interface DreamCardProps {
  dream: DreamEntry
  context: DreamContext
  isSelected?: boolean
  onOpen: (dream: DreamEntry, tab?: DreamInspectorTab) => void
}

export function DreamCard({ dream, context, isSelected = false, onOpen }: DreamCardProps) {
  const emotionMeta = DREAM_EMOTION_MAP[dream.waking_emotion] ?? DREAM_EMOTION_MAP.confusione
  const activeFlags = DREAM_FLAGS.filter((f) => dream[f.key])
  const title = dream.title?.trim() || autoTitleFromDream(dream.content)
  const timeStr = formatRecordedTime(dream.recorded_at)
  const hasAnalysis = Boolean(dream.ai_analysis?.trim())
  const visibleTags = dream.tags.slice(0, 3)
  const extraTagCount = Math.max(0, dream.tags.length - visibleTags.length)

  return (
    <GlassCard
      role="button"
      tabIndex={0}
      onClick={() => onOpen(dream, "story")}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onOpen(dream, "story")
        }
      }}
      className={cn(
        "group relative cursor-pointer overflow-hidden p-4 pl-5 transition-all hover:border-neon/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon/50",
        isSelected && "border-neon/55 bg-neon/[0.04]",
      )}
    >
      {/* Indicatore laterale semantico dell'emozione */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-y-3 left-0 w-[3px] rounded-r-full opacity-80",
          EMOTION_ACCENT_BAR[emotionMeta.tone] ?? EMOTION_ACCENT_BAR.muted,
        )}
      />

      <div className="space-y-2.5">
        {/* Top row: data/ora + badge emozione + stato AI */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] text-muted-foreground">
            {relativeDay(dream.dream_date)}
            {timeStr ? ` · ${timeStr}` : ""}
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                EMOTION_BADGE_TONE[emotionMeta.tone] ?? EMOTION_BADGE_TONE.muted,
              )}
            >
              {emotionMeta.label} · {dream.emotion_intensity}/5
            </span>

            {hasAnalysis ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-gain/40 bg-gain/12 px-2 py-0.5 text-[10.5px] font-semibold text-gain">
                <Sparkles className="size-2.5" />
                Analisi AI
              </span>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onOpen(dream, "ai")
                }}
                className="inline-flex items-center gap-1 rounded-full border border-neon/40 bg-neon/10 px-2 py-0.5 text-[10.5px] font-semibold text-neon transition hover:border-neon/70 hover:bg-neon/20"
              >
                <Sparkles className="size-2.5" />
                Studio AI
              </button>
            )}
          </div>
        </div>

        {/* Titolo ed estratto pulito */}
        <div className="space-y-1">
          <h3 className="font-display text-sm font-semibold leading-snug text-foreground transition-colors group-hover:text-neon sm:text-[15px]">
            {title}
          </h3>
          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {dream.content}
          </p>
        </div>

        {/* Footer metadata discreta */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {activeFlags.map((flag) => (
              <span
                key={flag.key}
                className="rounded-full border border-border/55 bg-background/45 px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
              >
                {flag.shortLabel}
              </span>
            ))}

            {visibleTags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-border/45 bg-background/35 px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
              >
                #{tag}
              </span>
            ))}

            {extraTagCount > 0 && (
              <span className="font-mono text-[10px] text-muted-foreground">+{extraTagCount}</span>
            )}

            {(context.sleepHours != null || context.hrvMs != null) && (
              <span className="inline-flex items-center gap-1.5 pl-1 font-mono text-[10.5px] text-muted-foreground">
                {context.sleepHours != null && (
                  <span className="inline-flex items-center gap-1">
                    <Moon className="size-3 text-neon/80" />
                    {context.sleepHours.toFixed(1)}h
                  </span>
                )}
                {context.hrvMs != null && (
                  <span className="inline-flex items-center gap-1">
                    <Activity className="size-3 text-neon/80" />
                    {context.hrvMs}ms
                  </span>
                )}
              </span>
            )}
          </div>

          <ChevronRight
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground/70 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-neon"
          />
        </div>
      </div>
    </GlassCard>
  )
}
