import { describe, expect, it } from "vitest"

import type { TrainingTree } from "../../types"
import { planVolume, setsLabel } from "../analysis"
import { defaultSetScheme, extractSetSchemeFromNotes, formatSetScheme, parseSetScheme, planSets, resizeSetScheme } from "../techniques"

describe("piramide flessibile e schema serie personalizzato", () => {
  it("genera uno schema iniziale modificabile per piramide, piramide inversa e serie classiche", () => {
    expect(defaultSetScheme("pyramid", 4, 6, 12).map((s) => s.reps)).toEqual([12, 10, 8, 6])
    expect(defaultSetScheme("pyramid", 4, 12, null).map((s) => s.reps)).toEqual([12, 10, 8, 6])
    expect(defaultSetScheme("reverse_pyramid", 4, 6, null).map((s) => s.reps)).toEqual([6, 8, 10, 12])
    expect(defaultSetScheme("straight", 3, 10, 12).map((s) => s.reps)).toEqual([10, 10, 10])
  })

  it("ridimensiona lo schema serie preservando le ripetizioni personalizzate (es. 12-10-14-6)", () => {
    const custom = [
      { reps: 12, load_pct: 80 },
      { reps: 10, load_pct: 90 },
      { reps: 14, load_pct: null },
      { reps: 6, load_pct: 100 },
    ]
    const expanded = resizeSetScheme(custom, 5)
    expect(expanded.map((s) => s.reps)).toEqual([12, 10, 14, 6, 6])
    const shrunk = resizeSetScheme(custom, 3)
    expect(shrunk.map((s) => s.reps)).toEqual([12, 10, 14])
  })

  it("formatta e costruisce planSets rispettando set_scheme personalizzati", () => {
    const schemeA = [
      { reps: 12, load_pct: null },
      { reps: 12, load_pct: null },
      { reps: 10, load_pct: null },
      { reps: 10, load_pct: null },
    ]
    expect(formatSetScheme(schemeA)).toBe("12-12-10-10")
    expect(formatSetScheme(null)).toBeNull()

    const plannedA = planSets(
      { sets: 4, reps_min: 10, reps_max: 12, rest_seconds: 90, technique: "pyramid", set_scheme: schemeA, duration_min: null },
      80,
    )
    expect(plannedA.map((s) => s.reps)).toEqual([12, 12, 10, 10])
    expect(plannedA.map((s) => s.weight)).toEqual([80, 80, 80, 80])

    const schemeB = [
      { reps: 12, load_pct: 75 },
      { reps: 10, load_pct: 85 },
      { reps: 14, load_pct: 80 },
      { reps: 6, load_pct: 100 },
    ]
    const plannedB = planSets(
      { sets: 4, reps_min: 6, reps_max: 14, rest_seconds: 120, technique: "pyramid", set_scheme: schemeB, duration_min: null },
      100,
    )
    expect(plannedB.map((s) => s.reps)).toEqual([12, 10, 14, 6])
    expect(plannedB.map((s) => s.weight)).toEqual([75, 85, 80, 100])
  })

  it("setsLabel e planVolume usano set_scheme quando presente", () => {
    const scheme = [
      { reps: 12, load_pct: null },
      { reps: 12, load_pct: null },
      { reps: 10, load_pct: null },
      { reps: 10, load_pct: null },
    ]
    expect(setsLabel({ sets: 4, reps_min: 10, reps_max: 12, set_scheme: scheme })).toBe("12-12-10-10")

    const tree: TrainingTree = {
      plan: {
        id: "p1",
        user_id: "u1",
        name: "Test",
        coach: null,
        goal: "hypertrophy",
        split: null,
        days_per_week: 1,
        valid_from: null,
        valid_to: null,
        is_active: true,
        notes: null,
        source: "manual",
        raw_payload: null,
        created_at: "",
        updated_at: "",
      },
      days: [
        {
          id: "d1",
          plan_id: "p1",
          user_id: "u1",
          label: "Push",
          day_of_week: 1,
          focus: null,
          sort_order: 1,
          created_at: "",
          updated_at: "",
          exercises: [
            {
              id: "e1",
              day_id: "d1",
              user_id: "u1",
              exercise_code: "bench_press",
              name: "Panca piana",
              muscle_primary: "chest",
              muscles_secondary: ["front_delts", "triceps"],
              pattern: "horizontal_push",
              sets: null,
              reps_min: 10,
              reps_max: 12,
              target_rir: 2,
              rest_seconds: 120,
              tempo: null,
              load_kg: null,
              duration_min: null,
              superset_group: null,
              notes: null,
              alternatives: [],
              sort_order: 1,
              technique: "pyramid",
              set_scheme: scheme,
              created_at: "",
              updated_at: "",
            },
          ],
        },
      ],
    }
    const vol = planVolume(tree)
    expect(vol.totalSets).toBe(4)
    expect(vol.perMuscle.chest).toBe(4)
  })

  it("usa defaultSetScheme per piramidi senza set_scheme, rispetta finisher e arrotonda manubri", () => {
    const pyramid = planSets(
      { sets: 4, reps_min: 12, reps_max: null, rest_seconds: 90, technique: "pyramid", set_scheme: null, duration_min: null, name: "Panca manubri" },
      24,
    )
    expect(pyramid.map((s) => s.reps)).toEqual([12, 10, 8, 6])
    expect(pyramid.map((s) => s.weight)).toEqual([20, 20, 22, 24])

    const amrapWithScheme = planSets(
      {
        sets: 3,
        reps_min: 8,
        reps_max: 10,
        rest_seconds: 120,
        technique: "amrap",
        set_scheme: [
          { reps: 10, load_pct: 90 },
          { reps: 8, load_pct: 100 },
          { reps: 8, load_pct: 100 },
        ],
        duration_min: null,
      },
      100,
    )
    expect(amrapWithScheme[2]?.type).toBe(4)
    expect(amrapWithScheme[2]?.target).toBe("8+")

    const dropWithScheme = planSets(
      {
        sets: 2,
        reps_min: 10,
        reps_max: 12,
        rest_seconds: 90,
        technique: "drop_set",
        set_scheme: [
          { reps: 12, load_pct: 100 },
          { reps: 10, load_pct: 100 },
        ],
        duration_min: null,
      },
      50,
    )
    expect(dropWithScheme.map((s) => s.type)).toEqual([0, 0, 2, 2])
  })

  it("risolve lo schema piramide 10-6-6-10 da set_scheme, stringhe e note, ignorando il tempo 3-1-1-0", () => {
    expect(parseSetScheme("10-6-6-10")?.map((s) => s.reps)).toEqual([10, 6, 6, 10])
    expect(parseSetScheme([10, 6, 6, 10])?.map((s) => s.reps)).toEqual([10, 6, 6, 10])
    expect(extractSetSchemeFromNotes("Schema 10-6-6-10")?.map((s) => s.reps)).toEqual([10, 6, 6, 10])
    expect(extractSetSchemeFromNotes("Piramide 12-10-8-6 controllata")?.map((s) => s.reps)).toEqual([12, 10, 8, 6])
    // Mai confondere cadenza/tempo o date con uno schema serie
    expect(extractSetSchemeFromNotes("tempo 3-1-1-0")).toBeNull()
    expect(extractSetSchemeFromNotes("cadenza 4-2-1-0")).toBeNull()
    expect(extractSetSchemeFromNotes("aggiornato 2026-12-22")).toBeNull()

    expect(
      setsLabel({
        sets: 4,
        reps_min: 6,
        reps_max: 10,
        set_scheme: null,
        notes: "Schema 10-6-6-10",
        technique: "pyramid",
      }),
    ).toBe("10-6-6-10")

    const planned = planSets(
      {
        sets: 4,
        reps_min: 6,
        reps_max: 10,
        rest_seconds: 120,
        technique: "pyramid",
        set_scheme: null,
        notes: "Schema 10-6-6-10",
        duration_min: null,
      },
      80,
    )
    expect(planned.map((s) => s.reps)).toEqual([10, 6, 6, 10])
    expect(planned.map((s) => s.target)).toEqual(["10", "6", "6", "10"])
  })
})
