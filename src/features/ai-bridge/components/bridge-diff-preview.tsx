"use client"

import { ArrowRight, GitCompare } from "lucide-react"

import { cn } from "@/lib/utils"

export interface DiffEntry {
  label: string
  before: string | null
  after: string | null
  kind: "added" | "changed" | "removed" | "same"
}

export function BridgeDiffPreview({ title, entries }: { title: string; entries: DiffEntry[] }) {
  if (entries.length === 0) return null

  return (
    <div className="surface-inset space-y-2 rounded-xl p-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold">
        <GitCompare className="size-3.5 text-primary" />
        {title}
      </p>
      <ul className="space-y-1.5 text-[11px]">
        {entries.map((e, i) => (
          <li
            key={`${e.label}-${i}`}
            className={cn(
              "flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5",
              e.kind === "added"
                ? "border-gain/30 bg-gain/[0.06]"
                : e.kind === "changed"
                  ? "border-warn/30 bg-warn/[0.06]"
                  : e.kind === "removed"
                    ? "border-danger/30 bg-danger/[0.06]"
                    : "border-border/60 bg-background/40",
            )}
          >
            <span className="font-medium text-foreground">{e.label}</span>
            <span className="inline-flex items-center gap-1.5 tabular text-muted-foreground">
              {e.before !== null && <span className={cn(e.kind === "removed" && "line-through")}>{e.before}</span>}
              {e.before !== null && e.after !== null && <ArrowRight className="size-3" />}
              {e.after !== null && (
                <span className={cn("font-semibold", e.kind === "added" ? "text-gain" : e.kind === "changed" ? "text-warn" : "text-foreground")}>
                  {e.after}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
