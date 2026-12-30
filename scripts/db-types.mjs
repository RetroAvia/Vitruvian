#!/usr/bin/env node
import { spawnSync } from "node:child_process"
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"

const ROOT = resolve(import.meta.dirname, "..")
const TYPES_PATH = join(ROOT, "src", "types", "database.types.ts")
const MIGRATIONS_DIR = join(ROOT, "supabase", "migrations")

const args = process.argv.slice(2)
const mode = args.includes("--check-static")
  ? "check-static"
  : args.includes("--check")
    ? "check"
    : args.includes("--write")
      ? "write"
      : null

const projectIdFlag = args.indexOf("--project-id")
const projectRef =
  projectIdFlag >= 0 && args[projectIdFlag + 1]
    ? args[projectIdFlag + 1]
    : process.env.SUPABASE_PROJECT_REF || "kftrfinditotlalxawtj"

function normalizeLf(text) {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n")
}

function generateLiveTypes(ref) {
  if (!/^[a-z0-9-]+$/i.test(ref)) {
    console.error(`[db:types] Invalid project ref: "${ref}"`)
    process.exit(1)
  }
  const cmd = `npx supabase gen types typescript --project-id ${ref} --schema public`
  const res =
    process.platform === "win32"
      ? spawnSync(cmd, {
          cwd: ROOT,
          encoding: "utf8",
          shell: true,
          maxBuffer: 20 * 1024 * 1024,
        })
      : spawnSync("npx", ["supabase", "gen", "types", "typescript", "--project-id", ref, "--schema", "public"], {
          cwd: ROOT,
          encoding: "utf8",
          maxBuffer: 20 * 1024 * 1024,
        })

  if (res.status !== 0) {
    if (res.stderr) process.stderr.write(res.stderr)
    console.error(`[db:types] Failed to generate live types for project "${ref}" (exit ${res.status ?? "unknown"}).`)
    process.exit(1)
  }

  const raw = normalizeLf(res.stdout ?? "")
  const start = raw.indexOf("export type Json =")
  if (start < 0) {
    console.error("[db:types] Could not locate 'export type Json =' in Supabase CLI output.")
    process.exit(1)
  }

  const endMarker = "} as const"
  const end = raw.lastIndexOf(endMarker)
  if (end < start) {
    console.error("[db:types] Could not locate closing '} as const' in Supabase CLI output.")
    process.exit(1)
  }

  const sliced = `${raw.slice(start, end + endMarker.length)}\n`
  if (!sliced.includes("export type Database =") || !sliced.includes("public: {")) {
    console.error("[db:types] Generated output is missing expected Database/public schema declarations.")
    process.exit(1)
  }
  return sliced
}

function stripComments(sql) {
  let out = ""
  let i = 0
  const n = sql.length

  while (i < n) {
    const ch = sql[i]
    const next = sql[i + 1]

    if (ch === "-" && next === "-") {
      while (i < n && sql[i] !== "\n") i++
      continue
    }

    if (ch === "/" && next === "*") {
      i += 2
      while (i < n && !(sql[i] === "*" && sql[i + 1] === "/")) i++
      i += 2
      out += " "
      continue
    }

    out += ch
    i++
  }

  return out
}

function stripSqlNoise(sql) {
  const noComments = stripComments(sql)
  let out = ""
  let i = 0
  const n = noComments.length

  while (i < n) {
    const ch = noComments[i]

    // Dollar-quoted string ($tag$...$tag$)
    if (ch === "$") {
      const tagMatch = /^\$[A-Za-z_0-9]*\$/.exec(noComments.slice(i))
      if (tagMatch) {
        const tag = tagMatch[0]
        const closeIdx = noComments.indexOf(tag, i + tag.length)
        if (closeIdx >= 0) {
          i = closeIdx + tag.length
          out += " '' "
          continue
        }
      }
    }

    // Single-quoted string
    if (ch === "'") {
      i++
      while (i < n) {
        if (noComments[i] === "'" && noComments[i + 1] === "'") {
          i += 2
          continue
        }
        if (noComments[i] === "'") {
          i++
          break
        }
        i++
      }
      out += " '' "
      continue
    }

    out += ch
    i++
  }

  return out
}

function parseTypesTables(content) {
  const tables = new Map()
  const lines = normalizeLf(content).split("\n")

  let inPublic = false
  let inTables = false
  let currentTable = null
  let inRow = false
  let braceDepth = 0
  let publicDepth = -1
  let tablesDepth = -1
  let tableDepth = -1
  let rowDepth = -1

  for (const line of lines) {
    if (!inPublic && /^\s*public:\s*\{\s*$/.test(line)) {
      inPublic = true
      publicDepth = braceDepth + 1
    } else if (inPublic && !inTables && braceDepth === publicDepth && /^\s*Tables:\s*\{\s*$/.test(line)) {
      inTables = true
      tablesDepth = braceDepth + 1
    } else if (inTables && !currentTable && braceDepth === tablesDepth) {
      const tm = /^\s*([A-Za-z_][A-Za-z0-9_]*):\s*\{\s*$/.exec(line)
      if (tm) {
        currentTable = tm[1]
        tableDepth = braceDepth + 1
        tables.set(currentTable, new Set())
      }
    } else if (currentTable && !inRow && braceDepth === tableDepth && /^\s*Row:\s*\{\s*$/.test(line)) {
      inRow = true
      rowDepth = braceDepth + 1
    } else if (currentTable && inRow && braceDepth === rowDepth) {
      const cm = /^\s*([A-Za-z_][A-Za-z0-9_]*)\??:\s*/.exec(line)
      if (cm) {
        tables.get(currentTable).add(cm[1])
      }
    }

    for (const ch of line) {
      if (ch === "{") braceDepth++
      else if (ch === "}") braceDepth--
    }

    if (inRow && braceDepth < rowDepth) {
      inRow = false
      rowDepth = -1
    }
    if (currentTable && braceDepth < tableDepth) {
      currentTable = null
      tableDepth = -1
    }
    if (inTables && braceDepth < tablesDepth) {
      inTables = false
      tablesDepth = -1
    }
    if (inPublic && braceDepth < publicDepth) {
      inPublic = false
      publicDepth = -1
    }
  }

  return tables
}

function runCheckStatic() {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort()

  const errors = []
  const seenPrefixes = new Map()
  const createdTables = new Set()
  const addedColumns = new Map()

  const ensureColSet = (table) => {
    if (!addedColumns.has(table)) addedColumns.set(table, new Set())
    return addedColumns.get(table)
  }

  for (const file of files) {
    const match = /^(\d{14})_.*\.sql$/.exec(file)
    if (!match) {
      errors.push(`Invalid migration filename (expected 14-digit timestamp prefix): ${file}`)
      continue
    }
    const prefix = match[1]
    if (seenPrefixes.has(prefix)) {
      errors.push(`Duplicate migration timestamp prefix ${prefix}: ${seenPrefixes.get(prefix)} and ${file}`)
    } else {
      seenPrefixes.set(prefix, file)
    }

    const rawSql = readFileSync(join(MIGRATIONS_DIR, file), "utf8")
    const noComments = stripComments(rawSql)
    const cleaned = stripSqlNoise(rawSql)
    const statements = cleaned.split(";")

    // Also catch `drop table` statements executed inside `do $$ ... $$` blocks
    const doDropRe = /\bdrop\s+table\s+(?:if\s+exists\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)"?(?:\s|;|$)/gi
    let dropMatch
    while ((dropMatch = doDropRe.exec(noComments)) !== null) {
      const tbl = dropMatch[1].toLowerCase()
      if (createdTables.has(tbl)) {
        createdTables.delete(tbl)
        addedColumns.delete(tbl)
      }
    }

    for (const rawStmt of statements) {
      const stmt = rawStmt.replace(/\s+/g, " ").trim()
      if (!stmt) continue

      const createMatch = /^create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)"?\s*\(/i.exec(stmt)
      if (createMatch) {
        createdTables.add(createMatch[1].toLowerCase())
        continue
      }

      const dropTableMatch = /^drop\s+table\s+(?:if\s+exists\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)"?(?:\s|$)/i.exec(stmt)
      if (dropTableMatch) {
        const tbl = dropTableMatch[1].toLowerCase()
        createdTables.delete(tbl)
        addedColumns.delete(tbl)
        continue
      }

      const alterMatch = /^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)"?\s+([\s\S]+)$/i.exec(stmt)
      if (alterMatch) {
        const tbl = alterMatch[1].toLowerCase()
        const body = alterMatch[2]

        // Split clauses while ignoring commas inside parentheses
        const clauses = []
        let depth = 0
        let start = 0
        for (let i = 0; i < body.length; i++) {
          const ch = body[i]
          if (ch === "(") depth++
          else if (ch === ")" && depth > 0) depth--
          else if (ch === "," && depth === 0) {
            clauses.push(body.slice(start, i).trim())
            start = i + 1
          }
        }
        clauses.push(body.slice(start).trim())

        for (const clause of clauses) {
          const addColMatch = /^add\s+column\s+(?:if\s+not\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?(?:\s|$)/i.exec(clause)
          if (addColMatch) {
            ensureColSet(tbl).add(addColMatch[1].toLowerCase())
            continue
          }
          const dropColMatch = /^drop\s+column\s+(?:if\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?(?:\s|$)/i.exec(clause)
          if (dropColMatch) {
            addedColumns.get(tbl)?.delete(dropColMatch[1].toLowerCase())
          }
        }
      }
    }
  }

  const typesContent = readFileSync(TYPES_PATH, "utf8")
  const typeTables = parseTypesTables(typesContent)

  const missingTables = []
  for (const tbl of [...createdTables].sort()) {
    if (!typeTables.has(tbl)) {
      missingTables.push(tbl)
    }
  }

  let totalAddedCols = 0
  const missingColumns = []
  for (const tbl of [...addedColumns.keys()].sort()) {
    const cols = [...addedColumns.get(tbl)].sort()
    for (const col of cols) {
      totalAddedCols++
      const rowCols = typeTables.get(tbl)
      if (!rowCols || !rowCols.has(col)) {
        missingColumns.push(`${tbl}.${col}`)
      }
    }
  }

  if (missingTables.length > 0) {
    errors.push(`Tables created in migrations but missing from database.types.ts: ${missingTables.join(", ")}`)
  }
  if (missingColumns.length > 0) {
    errors.push(`Columns added in migrations but missing from database.types.ts: ${missingColumns.join(", ")}`)
  }

  if (errors.length > 0) {
    console.error("[db:schema:check] FAILED:")
    for (const err of errors) console.error(`  - ${err}`)
    process.exit(1)
  }

  console.log(
    `[db:schema:check] OK — ${createdTables.size} tables and ${totalAddedCols} migration-added columns verified against src/types/database.types.ts (${files.length} migrations).`,
  )
}

function runWrite() {
  const generated = generateLiveTypes(projectRef)
  writeFileSync(TYPES_PATH, generated, { encoding: "utf8" })
  const lineCount = generated.trimEnd().split("\n").length
  console.log(`[db:types] Wrote ${lineCount} lines to src/types/database.types.ts (project: ${projectRef}).`)
}

function runCheck() {
  const expected = generateLiveTypes(projectRef)
  const actual = normalizeLf(readFileSync(TYPES_PATH, "utf8"))

  if (actual === expected) {
    console.log(`[db:types:check] OK — src/types/database.types.ts matches live Supabase (${projectRef}).`)
    return
  }

  const expLines = expected.split("\n")
  const actLines = actual.split("\n")
  const maxLen = Math.max(expLines.length, actLines.length)
  let firstDiff = 1
  for (let i = 0; i < maxLen; i++) {
    if (expLines[i] !== actLines[i]) {
      firstDiff = i + 1
      break
    }
  }

  console.error(`[db:types:check] DRIFT DETECTED at line ${firstDiff} (project: ${projectRef}).`)
  console.error(`  local : ${actLines[firstDiff - 1] ?? "<EOF>"}`)
  console.error(`  live  : ${expLines[firstDiff - 1] ?? "<EOF>"}`)
  console.error('Run "npm run db:types" to update src/types/database.types.ts')
  process.exit(1)
}

if (!mode) {
  console.error("Usage: node scripts/db-types.mjs --write | --check | --check-static [--project-id <ref>]")
  process.exit(1)
}

if (mode === "write") runWrite()
else if (mode === "check") runCheck()
else runCheckStatic()
