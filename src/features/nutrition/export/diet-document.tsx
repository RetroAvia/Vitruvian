"use client"

/**
 * Documento A4 del piano alimentare: copertina con dati BIA, obiettivi,
 * indicazioni, osservazioni, giorni completi (alternative "oppure",
 * note, varianti equimacro) e ricettario. Solo presentazione: i dati
 * arrivano già calcolati da buildDietDocument().
 */
import { MEAL_SLOT_LABELS } from "@/config/constants"
import { BALANCE_LABELS } from "@/features/nutrition/engine/balance"
import { formatDate, formatNumber, formatSigned, isNum } from "@/lib/format"
import type { MealAlternative, MealSlot } from "@/types/domain"

import { dayShortLabel, type Macros } from "../engine/totals"
import type { MealItem } from "../types"
import type { DietDocumentData, DocMetric } from "./build-diet-document"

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
function Mark({ size = 34 }: { size?: number }) {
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
  const common = { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true }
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

function MacroLine({ m, compact = false }: { m: Pick<Macros, "kcal" | "protein_g" | "carbs_g" | "fat_g">; compact?: boolean }) {
  return (
    <span className={compact ? "dd-macroline dd-macroline--compact" : "dd-macroline"}>
      <b>{n0(m.kcal)} kcal</b>
      <span className="dd-m dd-m--p">P {n0(m.protein_g)}</span>
      <span className="dd-m dd-m--c">C {n0(m.carbs_g)}</span>
      <span className="dd-m dd-m--f">G {n0(m.fat_g)}</span>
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
      <p className="dd-metric-label">{m.label}</p>
      <p className="dd-metric-value">
        {formatNumber(m.value, m.digits)}
        {m.unit && <span>{m.unit}</span>}
      </p>
      <div className="dd-metric-foot">
        {m.delta !== null ? (
          <span className={`dd-delta dd-delta--${tone}`}>
            {formatSigned(m.delta, m.digits)}
            {m.unit && m.unit !== "°" ? ` ${m.unit}` : m.unit}
          </span>
        ) : m.notComparable ? (
          <span className="dd-delta dd-delta--muted">n.c.</span>
        ) : null}
        {m.band && <span className={`dd-band dd-band--${m.band.band}`}>{m.band.label}</span>}
      </div>
    </div>
  )
}

function ItemRow({ it, prefix }: { it: MealItem; prefix?: string }) {
  return (
    <tr>
      <td className="dd-food">
        {prefix && <span className="dd-or">{prefix}</span>}
        {it.food_name}
        {it.notes && <span className="dd-item-note">{it.notes}</span>}
      </td>
      <td className="dd-num dd-qty">{qty(it)}</td>
      <td className="dd-num">{isNum(it.kcal) ? n0(it.kcal) : "—"}</td>
      <td className="dd-num dd-p">{isNum(it.protein_g) ? formatNumber(it.protein_g, 0) : "—"}</td>
      <td className="dd-num dd-c">{isNum(it.carbs_g) ? formatNumber(it.carbs_g, 0) : "—"}</td>
      <td className="dd-num dd-f">{isNum(it.fat_g) ? formatNumber(it.fat_g, 0) : "—"}</td>
    </tr>
  )
}

function dayTitle(d: DietDocumentData["days"][number]["day"]) {
  return d.day_of_week ? (DOW_FULL[d.day_of_week - 1] ?? d.label) : d.label
}

/* ------------------------------ documento ------------------------------ */
export function DietDocument({ data, options }: { data: DietDocumentData; options: DietDocumentOptions }) {
  const { plan, targets, body } = data
  const multiDay = data.days.length > 1
  const insights = [...(body && options.body ? body.insights : []), ...data.nutritionInsights]
  const validity = plan.valid_from
    ? `dal ${formatDate(plan.valid_from, "long")}${plan.valid_to ? ` al ${formatDate(plan.valid_to, "long")}` : ""}`
    : `importato il ${formatDate(plan.created_at.slice(0, 10), "long")}`

  return (
    <article className="dd-root" aria-label={`Piano alimentare ${plan.name}`}>
      {/* =============================== COPERTINA =============================== */}
      <header className="dd-cover">
        <div className="dd-cover-top">
          <div className="dd-brand">
            <Mark />
            <div>
              <p className="dd-brand-name">VITRUVIAN</p>
              <p className="dd-brand-sub">Body Intelligence</p>
            </div>
          </div>
          <p className="dd-cover-kicker">Piano alimentare personalizzato</p>
        </div>
        <h1 className="dd-cover-title">{plan.name}</h1>
        <p className="dd-cover-athlete">
          <b>{data.athlete.name}</b>
          {data.athlete.line && <span> · {data.athlete.line}</span>}
        </p>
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
            <dt>Ultima misura</dt>
            <dd>{body ? formatDate(body.date, "long") : "—"}</dd>
          </div>
          <div>
            <dt>Generato il</dt>
            <dd>{formatDate(data.generatedAt, "long")}</dd>
          </div>
        </dl>
        <div className="dd-cover-stats">
          <span>
            <b>{data.days.length}</b> {data.days.length === 1 ? "giorno tipo" : "giorni"}
          </span>
          <span>
            <b>{data.stats.meals}</b> pasti
          </span>
          {data.stats.alternatives > 0 && (
            <span>
              <b>{data.stats.alternatives}</b> gruppi di alternative
            </span>
          )}
          {options.variants && data.stats.variants > 0 && (
            <span>
              <b>{data.stats.variants}</b> varianti equimacro
            </span>
          )}
          {options.recipes && data.stats.recipes > 0 && (
            <span>
              <b>{data.stats.recipes}</b> ricette
            </span>
          )}
        </div>
      </header>

      {/* =============================== OBIETTIVI =============================== */}
      <section className="dd-section dd-avoid">
        <SectionTitle
          eyebrow="Energia e macronutrienti"
          title="Obiettivi giornalieri"
          aside={targets.source === "sum" ? <span className="dd-chip">Calcolati dalla somma degli alimenti</span> : <span className="dd-chip">Dichiarati nel piano</span>}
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
              </p>
              {pct > 0 && <p className="dd-target-sub">{formatNumber(pct, 0)}% kcal</p>}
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
        <div className="dd-energy-row">
          {data.balance.status !== "unknown" && (
            <div className={`dd-energy dd-energy--${data.balance.status}`}>
              <p className="dd-energy-label">Bilancio vs fabbisogno</p>
              <p className="dd-energy-value">
                {formatSigned(data.balance.delta, 0)} kcal/giorno
                <span>{BALANCE_LABELS[data.balance.status]}</span>
              </p>
              <p className="dd-energy-sub">
                TDEE stimato {n0(data.balance.tdee)} kcal ({formatSigned(data.balance.pct, 0)}%)
              </p>
            </div>
          )}
          {isNum(data.body?.energy.bmr) && (
            <div className="dd-energy">
              <p className="dd-energy-label">Metabolismo basale</p>
              <p className="dd-energy-value">{n0(data.body?.energy.bmr)} kcal</p>
              <p className="dd-energy-sub">misurato con la BIA</p>
            </div>
          )}
          {isNum(data.proteinPerKg) && (
            <div className="dd-energy">
              <p className="dd-energy-label">Proteine per kg</p>
              <p className="dd-energy-value">{formatNumber(data.proteinPerKg, 1)} g/kg</p>
              <p className="dd-energy-sub">
                {isNum(data.proteinPerFfm) ? `${formatNumber(data.proteinPerFfm, 1)} g/kg di massa magra` : "di peso corporeo"}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* =============================== BIA =============================== */}
      {options.body && body && (
        <section className="dd-section">
          <SectionTitle
            eyebrow="Bioimpedenza e antropometria"
            title="Composizione corporea"
            aside={
              <span className="dd-chip">
                {body.biaDate ? `BIA del ${formatDate(body.biaDate, "medium")}` : `Visita del ${formatDate(body.date, "medium")}`}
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
            <div className="dd-compo dd-avoid">
              <div className="dd-compo-bar">
                <span className="dd-compo-fat" style={{ width: `${body.composition.fatPct}%` }}>
                  {body.composition.fatPct >= 12 && `Grasso ${formatNumber(body.composition.fatKg, 1)} kg`}
                </span>
                <span className="dd-compo-ffm">Massa magra {formatNumber(body.composition.ffmKg, 1)} kg</span>
              </div>
            </div>
          )}

          {body.measures.length > 0 && (
            <div className="dd-measures dd-avoid">
              <p className="dd-sub-title">Circonferenze e indici</p>
              <div className="dd-measures-grid">
                {body.measures.map((m) => {
                  const tone = deltaTone(m)
                  return (
                    <div key={m.key} className="dd-measure">
                      <span className="dd-measure-label">{m.label}</span>
                      <span className="dd-measure-value">
                        {formatNumber(m.value, m.digits)}
                        {m.unit && <small> {m.unit}</small>}
                      </span>
                      {m.delta !== null && <span className={`dd-delta dd-delta--${tone}`}>{formatSigned(m.delta, m.digits)}</span>}
                      {m.band && <span className={`dd-band dd-band--${m.band.band}`}>{m.band.label}</span>}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {(body.recomp.length > 0 || body.goals.length > 0) && (
            <div className="dd-two dd-avoid">
              {body.recomp.length > 0 && (
                <div>
                  <p className="dd-sub-title">Ricomposizione</p>
                  <ul className="dd-recomp">
                    {body.recomp.map(({ label, r }) => (
                      <li key={label} className={`dd-recomp--${r.tone}`}>
                        <p>
                          <b>{label}</b> · {r.from ? formatDate(r.from.checkup_date, "medium") : ""} → {formatDate(r.to.checkup_date, "medium")}
                        </p>
                        <p className="dd-recomp-title">{r.title}</p>
                        <p className="dd-muted">
                          Grasso {formatSigned(r.dFatKg, 1)} kg · Massa magra {formatSigned(r.dFfmKg, 1)} kg
                          {r.dWaist !== null ? ` · Vita ${formatSigned(r.dWaist, 1)} cm` : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {body.goals.length > 0 && (
                <div>
                  <p className="dd-sub-title">Obiettivi personali</p>
                  <ul className="dd-goals">
                    {body.goals.map((g) => (
                      <li key={g.key}>
                        <div className="dd-goal-head">
                          <span>{g.label}</span>
                          <span>
                            {formatNumber(g.current, g.digits)} → <b>{formatNumber(g.target, g.digits)}</b> {g.unit}
                          </span>
                        </div>
                        <div className="dd-goal-bar">
                          <span style={{ width: `${Math.max(3, Math.min(100, (g.achieved ? 1 : (g.progress ?? 0)) * 100))}%` }} />
                        </div>
                        <p className="dd-muted">{g.achieved ? "Raggiunto" : `${formatNumber((g.progress ?? 0) * 100, 0)}% del percorso`}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          <p className="dd-footnote">
            Variazioni rispetto alla visita precedente{body.previousDate ? ` (${formatDate(body.previousDate, "medium")})` : ""}. n.c. = non confrontabile:
            misurato con uno strumento diverso.
          </p>
        </section>
      )}

      {/* ========================= INDICAZIONI + OSSERVAZIONI ========================= */}
      {plan.notes && (
        <section className="dd-section dd-avoid">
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

      {/* =============================== GIORNI =============================== */}
      {data.days.map((d, di) => (
        <section key={d.day.id} className="dd-section dd-day dd-break">
          <div className="dd-day-head">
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
              <span className="dd-pill dd-pill--p">P {n0(d.totals.protein_g)} g</span>
              <span className="dd-pill dd-pill--c">C {n0(d.totals.carbs_g)} g</span>
              <span className="dd-pill dd-pill--f">G {n0(d.totals.fat_g)} g</span>
              {d.totals.fiber_g > 0 && <span className="dd-pill">Fibre {n0(d.totals.fiber_g)} g</span>}
            </div>
          </div>

          <div className="dd-meals">
            {d.meals.map(({ meal, totals, structure }) => {
              const tone = SLOT_TONE[meal.slot] ?? "slate"
              const variants = Array.isArray(meal.alternatives) ? (meal.alternatives as unknown as MealAlternative[]) : []
              return (
                <div key={meal.id} className={`dd-meal dd-tone--${tone}`}>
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
                        <th className="dd-num">Quantità</th>
                        <th className="dd-num">kcal</th>
                        <th className="dd-num">P</th>
                        <th className="dd-num">C</th>
                        <th className="dd-num">G</th>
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
                          <td colSpan={6}>Scegli una opzione</td>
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

                  {options.variants && variants.length > 0 && (
                    <div className="dd-variants">
                      <p className="dd-variants-title">Pasti alternativi equivalenti ({variants.length})</p>
                      <div className="dd-variants-grid">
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
                                <p>
                                  <span className="dd-variant-n">{String.fromCharCode(65 + idx)}</span>
                                  {alt.title}
                                </p>
                                {hasMacros && sum ? (
                                  <MacroLine compact m={{ ...sum, kcal: isNum(alt.kcal) ? alt.kcal : sum.kcal }} />
                                ) : (
                                  isNum(alt.kcal) && <b className="dd-variant-kcal">{n0(alt.kcal)} kcal</b>
                                )}
                              </div>
                              {alt.items?.length > 0 && (
                                <ul>
                                  {alt.items.map((x, j) => (
                                    <li key={j}>
                                      <span>{x.food}</span>
                                      <span className="dd-variant-qty">
                                        {qty(x)}
                                        {isNum(x.kcal) ? ` · ${n0(x.kcal)} kcal` : ""}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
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
            })}
          </div>
          {d.totals.missing > 0 && (
            <p className="dd-footnote">
              {d.totals.missing} {d.totals.missing === 1 ? "alimento è" : "alimenti sono"} senza valori nutrizionali: i totali del giorno sono sottostimati.
            </p>
          )}
          {structureHasGroups(d) && (
            <p className="dd-footnote">Nei gruppi &ldquo;oppure&rdquo; i totali considerano la prima opzione: le alternative sono equivalenti.</p>
          )}
        </section>
      ))}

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
                        <span className={`dd-band dd-band--${r.difficulty === "quick" ? "optimal" : "info"}`}>{r.difficulty === "quick" ? "Veloce" : "Elaborata"}</span>
                        {isNum(r.prep_minutes) && <span>{r.prep_minutes} min</span>}
                        {slot && <span>{slot}</span>}
                      </p>
                    </div>
                    {isNum(r.kcal) && (
                      <span className="dd-recipe-kcal">
                        {n0(r.kcal)}
                        <small>kcal</small>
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
                  <div className="dd-recipe-body">
                    {r.ingredients.length > 0 && (
                      <div>
                        <p className="dd-recipe-label">Ingredienti</p>
                        <ul className="dd-ingredients">
                          {r.ingredients.map((it, idx) => (
                            <li key={idx}>
                              <span>{it.food}</span>
                              <span>{isNum(it.quantity) ? qty(it) : ""}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {r.steps.length > 0 && (
                      <div>
                        <p className="dd-recipe-label">Preparazione</p>
                        <ol className="dd-steps">
                          {r.steps.map((s, idx) => (
                            <li key={idx}>{s}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </div>
                  {r.notes && <p className="dd-variant-note">{r.notes}</p>}
                  {r.tags.length > 0 && (
                    <p className="dd-tags">
                      {r.tags.map((t) => (
                        <span key={t}>#{t}</span>
                      ))}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      <footer className="dd-footer">
        <Mark size={18} />
        <p>
          Documento generato da Vitruvian il {formatDate(data.generatedAt, "long")} sui dati inseriti. Valori nutrizionali e stime energetiche sono indicativi
          e non sostituiscono le indicazioni del professionista né costituiscono diagnosi medica.
        </p>
      </footer>
    </article>
  )
}

function structureHasGroups(d: DietDocumentData["days"][number]) {
  return d.meals.some((m) => m.structure.groups.length > 0)
}
