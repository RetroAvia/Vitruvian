import { describe, expect, it } from "vitest"

import { extractJson } from "../extract-json"

describe("extractJson tolerant repair", () => {
  it("ripara blocchi markdown, commenti inline, virgolette tipografiche e trailing comma", () => {
    const dirty = `Ecco il risultato richiesto:
\`\`\`json
{
  // nota dell'LLM
  “schema”: “test_v1”,
  "url": "https://example.com/a//b",
  "items": [1, 2, 3,],
}
\`\`\`
Fammi sapere!`
    const res = extractJson(dirty)
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.data).toEqual({
        schema: "test_v1",
        url: "https://example.com/a//b",
        items: [1, 2, 3],
      })
    }
  })

  it("seleziona il blocco corretto quando ci sono più JSON e expectSchema è impostato", () => {
    const multi = `
\`\`\`json
{"schema":"training_v1","name":"Upper/Lower"}
\`\`\`
\`\`\`json
{"schema":"diet_v1","name":"Cut 2200"}
\`\`\`
`
    const res = extractJson(multi, "diet_v1")
    expect(res.ok).toBe(true)
    if (res.ok) expect((res.data as { name: string }).name).toBe("Cut 2200")
  })
})
