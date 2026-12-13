"use client"

/**
 * Documento A4 del piano alimentare ottimizzato per stampa fronte/retro:
 * - Pagina 1: copertina compatta, obiettivi, dati BIA/circonferenze, indicazioni e consigli
 * - 1 pagina per ciascun giorno del piano (layout a 2 colonne bilanciate, con alternative, note e varianti)
 * - Ricettario finale compatto (se presente e attivo)
 */
import { MEAL_SLOT_LABELS } from "@/config/constants"
import { BALANCE_LABELS } from "@/features/nutrition/engine/balance"
import { formatDate, formatNumber, formatSigned, isNum } from "@/lib/format"
import type { MealAlternative, MealSlot } from "@/types/domain"

import { dayShortLabel, type Macros } from "../engine/totals"
import type { MealItem } from "../types"
import type { DietDocumentData, DocDay, DocMetric } from "./build-diet-document"

import "./diet-document.css"

export interface DietDocumentOptions {
  body: boolean
  insights: boolean
  variants: boolean
  recipes: boolean
}

const DOW_FULL = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"]

const SLOT_TONE: Record<MealSlot, string> = {
  breakfast: "amber",
  morning_snack: "teal",
  lunch: "cyan",
  afternoon_snack: "teal",
  dinner: "indigo",
  evening_snack: "violet",
  pre_workout: "emerald",
  post_workout: "emerald",
  other: "slate",
}

/* ------------------------------ icone ------------------------------ */
function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden>
      <defs>
        <linearGradient id="dd-mark" x1="6" y1="6" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#5eead4" />
          <stop offset="1" stopColor="#a5b4fc" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="11" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.16)" />
      <rect x="9" y="9" width="22" height="22" rx="2" fill="none" stroke="url(#dd-mark)" strokeWidth="2" />
      <circle cx="20" cy="20" r="13" fill="none" stroke="url(#dd-mark)" strokeWidth="2" opacity="0.75" />
      <path d="M20 7v26M7 20h26" stroke="url(#dd-mark)" strokeWidth="1.25" opacity="0.45" />
      <circle cx="20" cy="20" r="2.5" fill="#5eead4" />
    </svg>
  )
}

function KindIcon({ kind }: { kind: string }) {
  const common = {
    width: 11,
    height: 11,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.3,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  }
  if (kind === "strength")
    return (
      <svg {...common}>
        <path d="M20 6 9 17l-5-5" />
      </svg>
    )
  if (kind === "alert" || kind === "watch")
    return (
      <svg {...common}>
        <path d="M12 9v4M12 17h.01" />
        <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      </svg>
    )
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4M12 8h.01" />
    </svg>
  )
}

/* ----------------------------- helpers ----------------------------- */
const n0 = (v: number | null | undefined) => formatNumber(v, 0)

function qty(it: { quantity?: number | null; unit?: string | null }) {
  if (!isNum(it.quantity)) return "q.b."
  return `${formatNumber(it.quantity, it.quantity % 1 === 0 ? 0 : 1)} ${it.unit ?? "g"}`
}

function deltaTone(d: DocMetric) {
  if (d.delta === null || Math.abs(d.delta) < 0.5 / 10 ** d.digits || d.polarity === "neutral") return "neutral"
  const up = d.delta > 0
  return (d.polarity === "higher-better") === up ? "good" : "bad"
}

function MacroLine({ m }: { m: Pick<Macros, "kcal" | "protein_g" | "carbs_g" | "fat_g"> }) {
  return (
    <span className="dd-macroline">
      <b>{n0(m.kcal)} kcal</b>
      <span className="dd-m dd-m--p">P{n0(m.protein_g)}</span>
      <span className="dd-m dd-m--c">C{n0(m.carbs_g)}</span>
      <span className="dd-m dd-m--f">G{n0(m.fat_g)}</span>
    </span>
  )
}

function SectionTitle({ eyebrow, title, aside }: { eyebrow: string; title: string; aside?: React.ReactNode }) {
  return (
    <div className="dd-section-title">
      <div>
        <p className="dd-eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
      </div>
      {aside && <div className="dd-section-aside">{aside}</div>}
    </div>
  )
}

/* ------------------------------ blocchi ------------------------------ */
function MetricTile({ m }: { m: DocMetric }) {
  const tone = deltaTone(m)
  return (
    <div className="dd-metric">
      <div className="dd-metric-top">
        <p className="dd-metric-label">{m.label}</p>
        {m.delta !== null ? (
          <span className={`dd-delta dd-delta--${tone}`}>
            {formatSigned(m.delta, m.digits)}
            {m.unit && m.unit !== "°" ? ` ${m.unit}` : m.unit}
          </span>
        ) : m.notComparable ? (
          <span className="dd-delta dd-delta--muted">n.c.</span>
        ) : null}
      </div>
      <div className="dd-metric-bottom">
        <p className="dd-metric-value">
          {formatNumber(m.value, m.digits)}
          {m.unit && <span>{m.unit}</span>}
        </p>
        {m.band && <span className={`dd-band dd-band--${m.band.band}`}>{m.band.label}</span>}
      </div>
    </div>
  )
}

function ItemRow({ it, prefix }: { it: MealItem; prefix?: string }) {
  const hasMacros = isNum(it.protein_g) || isNum(it.carbs_g) || isNum(it.fat_g)
  return (
    <tr>
      <td className="dd-food">
        {prefix && <span className="dd-or">{prefix}</span>}
        {it.food_name}
        {it.notes && <span className="dd-item-note">{it.notes}</span>}
      </td>
      <td className="dd-num dd-qty">{qty(it)}</td>
      <td className="dd-num">{isNum(it.kcal) ? n0(it.kcal) : "—"}</td>
      <td className="dd-num dd-pcg">
        {hasMacros ? (
          <>
            <span className="dd-p">{isNum(it.protein_g) ? n0(it.protein_g) : "·"}</span>
            <span className="dd-sep">/</span>
            <span className="dd-c">{isNum(it.carbs_g) ? n0(it.carbs_g) : "·"}</span>
            <span className="dd-sep">/</span>
            <span className="dd-f">{isNum(it.fat_g) ? n0(it.fat_g) : "·"}</span>
          </>
        ) : (
          "—"
        )}
      </td>
    </tr>
  )
}

function dayTitle(d: DocDay["day"]) {
  if (!d.day_of_week) return d.label
  const weekday = DOW_FULL[d.day_of_week - 1]
  if (!weekday) return d.label
  const label = d.label.trim()
  if (label && label.toLowerCase() !== weekday.toLowerCase()) return label
  return weekday
}

function mealWeight(m: DocDay["meals"][number], includeVariants: boolean) {
  const items = m.structure.fixed.length + m.structure.groups.reduce((n, g) => n + g.options.length + 0.7, 0)
  const variants = includeVariants && Array.isArray(m.meal.alternatives) ? m.meal.alternatives.length * 2.1 : 0
  const note = m.meal.notes ? 1 : 0
  return 2.4 + items + variants + note
}

function columnWeight(meals: DocDay["meals"], includeVariants: boolean) {
  return meals.reduce((sum, m) => sum + mealWeight(m, includeVariants), 0)
}

function splitMeals(meals: DocDay["meals"], includeVariants: boolean): [DocDay["meals"], DocDay["meals"], number] {
  if (meals.length <= 1) {
    const w = columnWeight(meals, includeVariants)
    return [meals, [], w]
  }
  const weights = meals.map((m) => mealWeight(m, includeVariants))
  const total = weights.reduce((a, b) => a + b, 0)
  let bestIdx = 1
  let bestDiff = Infinity
  let acc = 0
  for (let i = 1; i < meals.length; i++) {
    acc += weights[i - 1] ?? 0
    const diff = Math.abs(total - 2 * acc)
    if (diff < bestDiff) {
      bestDiff = diff
      bestIdx = i
    }
  }
  const left = meals.slice(0, bestIdx)
  const right = meals.slice(bestIdx)
  const maxCol = Math.max(columnWeight(left, includeVariants), columnWeight(right, includeVariants))
  return [left, right, maxCol]
}

function MealCard({ entry, includeVariants }: { entry: DocDay["meals"][number]; includeVariants: boolean }) {
  const { meal, totals, structure } = entry
  const tone = SLOT_TONE[meal.slot] ?? "slate"
  const variants = Array.isArray(meal.alternatives) ? (meal.alternatives as unknown as MealAlternative[]) : []
  return (
    <div className={`dd-meal dd-tone--${tone}`}>
      <div className="dd-meal-head">
        <div className="dd-meal-name">
          {meal.time_hint && <span className="dd-time">{meal.time_hint.slice(0, 5)}</span>}
          <h3>{meal.label ?? MEAL_SLOT_LABELS[meal.slot]}</h3>
          {meal.label && meal.label !== MEAL_SLOT_LABELS[meal.slot] && <span className="dd-slot">{MEAL_SLOT_LABELS[meal.slot]}</span>}
        </div>
        <MacroLine m={totals} />
      </div>

      <table className="dd-items">
        <thead>
          <tr>
            <th>Alimento</th>
            <th className="dd-num">Qtà</th>
            <th className="dd-num">kcal</th>
            <th className="dd-num">P/C/G</th>
          </tr>
        </thead>
        <tbody>
          {structure.fixed.map((it) => (
            <ItemRow key={it.id} it={it} />
          ))}
        </tbody>
        {structure.groups.map((g) => (
          <tbody key={g.group} className="dd-group">
            <tr className="dd-group-label">
              <td colSpan={4}>Scegli una opzione</td>
            </tr>
            {g.options.map((it, i) => (
              <ItemRow key={it.id} it={it} prefix={i > 0 ? "oppure" : undefined} />
            ))}
          </tbody>
        ))}
      </table>

      {meal.notes && (
        <p className="dd-meal-note">
          <b>Nota</b> {meal.notes}
        </p>
      )}

      {includeVariants && variants.length > 0 && (
        <div className="dd-variants">
          <p className="dd-variants-title">Pasti alternativi ({variants.length})</p>
          <div className="dd-variants-list">
            {variants.map((alt, idx) => {
              const sum = alt.items?.reduce(
                (a, x) => ({
                  kcal: a.kcal + (x.kcal ?? 0),
                  protein_g: a.protein_g + (x.protein_g ?? 0),
                  carbs_g: a.carbs_g + (x.carbs_g ?? 0),
                  fat_g: a.fat_g + (x.fat_g ?? 0),
                }),
                { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
              )
              const hasMacros = sum && (sum.protein_g > 0 || sum.carbs_g > 0 || sum.fat_g > 0)
              return (
                <div key={idx} className="dd-variant">
                  <div className="dd-variant-head">
                    <p className="dd-variant-title">
                      <span className="dd-variant-n">{String.fromCharCode(65 + idx)}</span>
                      <span>{alt.title}</span>
                    </p>
                    <span className="dd-variant-macros">
                      {hasMacros && sum ? (
                        <MacroLine m={{ ...sum, kcal: isNum(alt.kcal) ? alt.kcal : sum.kcal }} />
                      ) : (
                        isNum(alt.kcal) && <b className="dd-variant-kcal">{n0(alt.kcal)} kcal</b>
                      )}
                    </span>
                  </div>
                  {alt.items?.length > 0 && (
                    <p className="dd-variant-items">
                      {alt.items.map((x, j) => (
                        <span key={j}>
                          {j > 0 && " · "}
                          {x.food} <b>{qty(x)}</b>
                          {isNum(x.kcal) ? ` (${n0(x.kcal)})` : ""}
                        </span>
                      ))}
                    </p>
                  )}
                  {alt.notes && <p className="dd-variant-note">{alt.notes}</p>}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

/* ------------------------------ documento ------------------------------ */
export function DietDocument({ data, options }: { data: DietDocumentData; options: DietDocumentOptions }) {
  const { plan, targets, body } = data
  const multiDay = data.days.length > 1
  const insights = [...(body && options.body ? body.insights : []), ...data.nutritionInsights]
  const validity = plan.valid_from
    ? `dal ${formatDate(plan.valid_from, "medium")}${plan.valid_to ? ` al ${formatDate(plan.valid_to, "medium")}` : ""}`
    : `dal ${formatDate(plan.created_at.slice(0, 10), "medium")}`

  return (
    <article className="dd-root" aria-label={`Piano alimentare ${plan.name}`}>
      {/* =========================== PAGINA 1: RIEPILOGO =========================== */}
      <div className="dd-overview-page">
        <header className="dd-cover">
          <div className="dd-cover-main">
            <div>
              <div className="dd-brand">
                <Mark />
                <div>
                  <p className="dd-brand-name">VITRUVIAN</p>
                  <p className="dd-brand-sub">Body Intelligence · Piano alimentare</p>
                </div>
              </div>
              <h1 className="dd-cover-title">{plan.name}</h1>
              <p className="dd-cover-athlete">
                <b>{data.athlete.name}</b>
                {data.athlete.line && <span> · {data.athlete.line}</span>}
              </p>
            </div>
            <dl className="dd-cover-meta">
              <div>
                <dt>Professionista</dt>
                <dd>{plan.professional || "—"}</dd>
              </div>
              <div>
                <dt>Validità</dt>
                <dd>{validity}</dd>
              </div>
              <div>
                <dt>Ultima BIA</dt>
                <dd>{body ? formatDate(body.date, "medium") : "—"}</dd>
              </div>
              <div>
                <dt>Generato il</dt>
                <dd>{formatDate(data.generatedAt, "medium")}</dd>
              </div>
            </dl>
          </div>
          <div className="dd-cover-stats">
            <span>
              <b>{data.days.length}</b> {data.days.length === 1 ? "giorno tipo" : "giorni"}
            </span>
            <span>
              <b>{data.stats.meals}</b> pasti
            </span>
            {data.stats.alternatives > 0 && (
              <span>
                <b>{data.stats.alternatives}</b> scelte alternative
              </span>
            )}
            {options.variants && data.stats.variants > 0 && (
              <span>
                <b>{data.stats.variants}</b> pasti alternativi
              </span>
            )}
            {options.recipes && data.stats.recipes > 0 && (
              <span>
                <b>{data.stats.recipes}</b> ricette
              </span>
            )}
          </div>
        </header>

        <section className="dd-section">
          <SectionTitle
            eyebrow="Energia e macronutrienti"
            title="Obiettivi giornalieri"
            aside={
              <span className="dd-chip">{targets.source === "sum" ? "Somma alimenti" : "Dichiarati nel piano"}</span>
            }
          />
          <div className="dd-targets">
            <div className="dd-target dd-target--kcal">
              <p>Energia</p>
              <p className="dd-target-value">
                {n0(targets.kcal)}
                {isNum(targets.kcal) && <span>kcal</span>}
              </p>
            </div>
            {(
              [
                ["Proteine", targets.protein_g, "p", data.split.protein],
                ["Carboidrati", targets.carbs_g, "c", data.split.carbs],
                ["Grassi", targets.fat_g, "f", data.split.fat],
              ] as const
            ).map(([label, g, k, pct]) => (
              <div key={k} className={`dd-target dd-target--${k}`}>
                <p>{label}</p>
                <p className="dd-target-value">
                  {n0(g)}
                  {isNum(g) && <span>g</span>}
                  {pct > 0 && <small className="dd-target-pct">{formatNumber(pct, 0)}%</small>}
                </p>
              </div>
            ))}
            <div className="dd-target dd-target--fiber">
              <p>Fibre</p>
              <p className="dd-target-value">
                {n0(targets.fiber_g)}
                {isNum(targets.fiber_g) && <span>g</span>}
              </p>
            </div>
          </div>
          {data.split.protein + data.split.carbs + data.split.fat > 0 && (
            <div className="dd-split" aria-label="Ripartizione delle calorie">
              <span className="dd-split-p" style={{ width: `${data.split.protein}%` }} />
              <span className="dd-split-c" style={{ width: `${data.split.carbs}%` }} />
              <span className="dd-split-f" style={{ width: `${data.split.fat}%` }} />
            </div>
          )}
          {(data.balance.status !== "unknown" || isNum(data.body?.energy.bmr) || isNum(data.proteinPerKg)) && (
            <div className="dd-energy-strip">
              {data.balance.status !== "unknown" && (
                <span>
                  Bilancio: <b>{formatSigned(data.balance.delta, 0)} kcal/gg</b>{" "}
                  <em className={`dd-ebadge dd-ebadge--${data.balance.status}`}>{BALANCE_LABELS[data.balance.status]}</em>{" "}
                  <small className="dd-muted">(TDEE {n0(data.balance.tdee)} kcal, {formatSigned(data.balance.pct, 0)}%)</small>
                </span>
              )}
              {isNum(data.body?.energy.bmr) && (
                <span>
                  BMR BIA: <b>{n0(data.body?.energy.bmr)} kcal</b>
                </span>
              )}
              {isNum(data.proteinPerKg) && (
                <span>
                  Proteine: <b>{formatNumber(data.proteinPerKg, 1)} g/kg</b>
                  {isNum(data.proteinPerFfm) ? ` (${formatNumber(data.proteinPerFfm, 1)} g/kg FFM)` : ""}
                </span>
              )}
            </div>
          )}
        </section>

        {options.body && body && (
          <section className="dd-section">
            <SectionTitle
              eyebrow="Bioimpedenza e antropometria"
              title="Composizione corporea"
              aside={
                <span className="dd-chip">
                  {body.biaDate ? `BIA ${formatDate(body.biaDate, "medium")}` : `Visita ${formatDate(body.date, "medium")}`}
                  {body.instrument ? ` · ${body.instrument}` : ""}
                </span>
              }
            />
            <div className="dd-metrics">
              {body.primary.map((m) => (
                <MetricTile key={m.key} m={m} />
              ))}
            </div>

            {body.composition && (
              <div className="dd-compo">
                <div className="dd-compo-bar">
                  <span className="dd-compo-fat" style={{ width: `${body.composition.fatPct}%` }}>
                    {body.composition.fatPct >= 12 && `Grasso ${formatNumber(body.composition.fatKg, 1)} kg`}
                  </span>
                  <span className="dd-compo-ffm">Massa magra {formatNumber(body.composition.ffmKg, 1)} kg</span>
                </div>
              </div>
            )}

            {body.measures.length > 0 && (
              <div className="dd-measures">
                <div className="dd-measures-grid">
                  {body.measures.map((m) => {
                    const tone = deltaTone(m)
                    return (
                      <div key={m.key} className="dd-measure">
                        <span className="dd-measure-label">{m.label}</span>
                        <span className="dd-measure-right">
                          <b>
                            {formatNumber(m.value, m.digits)}
                            {m.unit && <small> {m.unit}</small>}
                          </b>
                          {m.delta !== null && <span className={`dd-delta dd-delta--${tone}`}>{formatSigned(m.delta, m.digits)}</span>}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {(body.recomp.length > 0 || body.goals.length > 0) && (
              <div className="dd-two">
                {body.recomp.length > 0 && (
                  <div>
                    <p className="dd-sub-title">Ricomposizione</p>
                    <ul className="dd-recomp">
                      {body.recomp.map(({ label, r }) => (
                        <li key={label} className={`dd-recomp--${r.tone}`}>
                          <span>
                            <b>{label}</b>: {r.title.toLowerCase()}
                          </span>
                          <span className="dd-muted">
                            Grasso {formatSigned(r.dFatKg, 1)} kg · Magra {formatSigned(r.dFfmKg, 1)} kg
                            {r.dWaist !== null ? ` · Vita ${formatSigned(r.dWaist, 1)} cm` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {body.goals.length > 0 && (
                  <div>
                    <p className="dd-sub-title">Obiettivi</p>
                    <ul className="dd-goals">
                      {body.goals.map((g) => (
                        <li key={g.key}>
                          <div className="dd-goal-head">
                            <span>{g.label}</span>
                            <span>
                              {formatNumber(g.current, g.digits)} → <b>{formatNumber(g.target, g.digits)}</b> {g.unit}{" "}
                              <small className="dd-muted">
                                ({g.achieved ? "OK" : `${formatNumber((g.progress ?? 0) * 100, 0)}%`})
                              </small>
                            </span>
                          </div>
                          <div className="dd-goal-bar">
                            <span style={{ width: `${Math.max(3, Math.min(100, (g.achieved ? 1 : (g.progress ?? 0)) * 100))}%` }} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {plan.notes && (
          <section className="dd-section">
            <SectionTitle eyebrow="Dal professionista" title="Indicazioni generali" />
            <div className="dd-notes">{plan.notes}</div>
          </section>
        )}

        {options.insights && insights.length > 0 && (
          <section className="dd-section">
            <SectionTitle eyebrow="Analisi Vitruvian" title="Osservazioni e consigli" />
            <ul className="dd-insights">
              {insights.map((i) => (
                <li key={i.id} className={`dd-insight dd-insight--${i.kind}`}>
                  <span className="dd-insight-icon">
                    <KindIcon kind={i.kind} />
                  </span>
                  <div>
                    <p className="dd-insight-title">{i.title}</p>
                    {i.detail && <p className="dd-insight-detail">{i.detail}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <footer className="dd-overview-foot">
          Valori indicativi elaborati da Vitruvian{body?.previousDate ? ` · delta BIA vs ${formatDate(body.previousDate, "short")} (n.c. = strumento diverso)` : ""}.
        </footer>
      </div>

      {/* =========================== 1 PAGINA PER GIORNO =========================== */}
      {data.days.map((d, di) => {
        const [leftMeals, rightMeals, maxColWeight] = splitMeals(d.meals, options.variants)
        const isDenseDay = maxColWeight > 28
        const hasGroups = structureHasGroups(d)
        const dayKcal = d.totals.kcal
        const dayMacroKcal = d.totals.protein_g * 4 + d.totals.carbs_g * 4 + d.totals.fat_g * 9
        const pPct = dayMacroKcal > 0 ? ((d.totals.protein_g * 4) / dayMacroKcal) * 100 : 0
        const cPct = dayMacroKcal > 0 ? ((d.totals.carbs_g * 4) / dayMacroKcal) * 100 : 0
        const fPct = dayMacroKcal > 0 ? ((d.totals.fat_g * 9) / dayMacroKcal) * 100 : 0
        return (
          <section key={d.day.id} className={`dd-day dd-break${isDenseDay ? " dd-day--compact" : ""}`}>
            <div className="dd-day-head">
              <div className="dd-day-head-top">
                <div>
                  <p className="dd-eyebrow">
                    {multiDay ? `Giorno ${di + 1} di ${data.days.length}` : "Schema alimentare"}
                    {d.day.day_of_week ? ` · ${dayShortLabel(d.day)}` : ""}
                  </p>
                  <h2>{dayTitle(d.day)}</h2>
                </div>
                <div className="dd-day-totals">
                  <span className="dd-day-kcal">
                    {n0(d.totals.kcal)}
                    <small>kcal</small>
                  </span>
                  <span className="dd-pill dd-pill--p">P {n0(d.totals.protein_g)} g{pPct > 0 ? ` (${formatNumber(pPct, 0)}%)` : ""}</span>
                  <span className="dd-pill dd-pill--c">C {n0(d.totals.carbs_g)} g{cPct > 0 ? ` (${formatNumber(cPct, 0)}%)` : ""}</span>
                  <span className="dd-pill dd-pill--f">G {n0(d.totals.fat_g)} g{fPct > 0 ? ` (${formatNumber(fPct, 0)}%)` : ""}</span>
                  {d.totals.fiber_g > 0 && <span className="dd-pill">Fibre {n0(d.totals.fiber_g)} g</span>}
                </div>
              </div>
              {dayMacroKcal > 0 && (
                <div className="dd-day-split" aria-hidden>
                  <span className="dd-split-p" style={{ width: `${pPct}%` }} />
                  <span className="dd-split-c" style={{ width: `${cPct}%` }} />
                  <span className="dd-split-f" style={{ width: `${fPct}%` }} />
                </div>
              )}
            </div>

            <div className={rightMeals.length > 0 ? "dd-meals-cols" : "dd-meals-single"}>
              <div className="dd-meals-col">
                {leftMeals.map((entry) => (
                  <MealCard key={entry.meal.id} entry={entry} includeVariants={options.variants} />
                ))}
              </div>
              {rightMeals.length > 0 && (
                <div className="dd-meals-col">
                  {rightMeals.map((entry) => (
                    <MealCard key={entry.meal.id} entry={entry} includeVariants={options.variants} />
                  ))}
                </div>
              )}
            </div>

            <div className="dd-day-bottom">
              <div className="dd-day-summary-card">
                {dayKcal > 0 && d.meals.length > 1 && (
                  <div className="dd-day-dist">
                    <div className="dd-day-dist-head">
                      <span className="dd-sub-title">Energia per pasto</span>
                      <span className="dd-day-dist-legend">
                        {d.meals.map((entry) => {
                          const pct = Math.round((entry.totals.kcal / dayKcal) * 100)
                          const tone = SLOT_TONE[entry.meal.slot] ?? "slate"
                          return (
                            <span key={entry.meal.id} className={`dd-dist-item dd-tone--${tone}`}>
                              <i />
                              {entry.meal.label ?? MEAL_SLOT_LABELS[entry.meal.slot]} <b>{pct}%</b>
                            </span>
                          )
                        })}
                      </span>
                    </div>
                    <div className="dd-day-dist-bar">
                      {d.meals
                        .filter((entry) => entry.totals.kcal > 0)
                        .map((entry) => {
                          const w = (entry.totals.kcal / dayKcal) * 100
                          const tone = SLOT_TONE[entry.meal.slot] ?? "slate"
                          return <span key={entry.meal.id} className={`dd-tone--${tone}`} style={{ width: `${w}%` }} />
                        })}
                    </div>
                  </div>
                )}

                <div className="dd-day-tracker">
                  <div className="dd-tracker-group">
                    <span className="dd-tracker-label">Pasti</span>
                    <div className="dd-checks">
                      {d.meals.map((entry) => (
                        <span key={entry.meal.id} className="dd-check">
                          <i />
                          {entry.meal.label ?? MEAL_SLOT_LABELS[entry.meal.slot]}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="dd-tracker-group">
                    <span className="dd-tracker-label">Acqua</span>
                    <div className="dd-checks">
                      {["0,5L", "1,0L", "1,5L", "2,0L", "2,5L"].map((l) => (
                        <span key={l} className="dd-check">
                          <i />
                          {l}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {(hasGroups || d.totals.missing > 0) && (
                <p className="dd-footnote">
                  {hasGroups && "Nei gruppi «oppure» i totali contano la prima opzione (alternative equivalenti)."}
                  {hasGroups && d.totals.missing > 0 && " · "}
                  {d.totals.missing > 0 && `${d.totals.missing} alimenti senza valori nutrizionali.`}
                </p>
              )}
            </div>
          </section>
        )
      })}

      {/* =============================== RICETTARIO =============================== */}
      {options.recipes && data.recipes.length > 0 && (
        <section className="dd-section dd-break">
          <SectionTitle
            eyebrow="In linea con i tuoi macro"
            title="Ricettario del piano"
            aside={
              <span className="dd-chip">
                {data.recipes.filter((r) => r.difficulty === "quick").length} veloci · {data.recipes.filter((r) => r.difficulty === "elaborate").length} elaborate
              </span>
            }
          />
          <div className="dd-recipes">
            {data.recipes.map((r) => {
              const slot = r.meal_slot && r.meal_slot in MEAL_SLOT_LABELS ? MEAL_SLOT_LABELS[r.meal_slot as MealSlot] : r.meal_slot
              return (
                <div key={r.id} className="dd-recipe">
                  <div className="dd-recipe-head">
                    <div>
                      <h3>{r.title}</h3>
                      <p className="dd-recipe-meta">
                        <span className={`dd-band dd-band--${r.difficulty === "quick" ? "optimal" : "info"}`}>
                          {r.difficulty === "quick" ? "Veloce" : "Elaborata"}
                        </span>
                        {isNum(r.prep_minutes) && <span>{r.prep_minutes}′</span>}
                        {slot && <span>{slot}</span>}
                      </p>
                    </div>
                    {isNum(r.kcal) && (
                      <span className="dd-recipe-kcal">
                        {n0(r.kcal)} <small>kcal</small>
                      </span>
                    )}
                  </div>
                  {(isNum(r.protein_g) || isNum(r.carbs_g) || isNum(r.fat_g)) && (
                    <p className="dd-recipe-macros">
                      <span className="dd-m dd-m--p">P {n0(r.protein_g)} g</span>
                      <span className="dd-m dd-m--c">C {n0(r.carbs_g)} g</span>
                      <span className="dd-m dd-m--f">G {n0(r.fat_g)} g</span>
                    </p>
                  )}
                  {r.ingredients.length > 0 && (
                    <p className="dd-recipe-inline">
                      <b>Ingredienti:</b>{" "}
                      {r.ingredients.map((it, idx) => `${idx > 0 ? " · " : ""}${it.food}${isNum(it.quantity) ? ` ${qty(it)}` : ""}`)}
                    </p>
                  )}
                  {r.steps.length > 0 && (
                    <ol className="dd-steps">
                      {r.steps.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ol>
                  )}
                  {r.notes && <p className="dd-variant-note">{r.notes}</p>}
                </div>
              )
            })}
          </div>
        </section>
      )}
    </article>
  )
}

function structureHasGroups(d: DocDay) {
  return d.meals.some((m) => m.structure.groups.length > 0)
}
