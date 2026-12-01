/**
 * Genera lato client un collage affiancato Prima / Dopo su <canvas> HTML5:
 *  - scarica le immagini tramite fetch() -> Blob (evita canvas tainting)
 *  - rimuove automaticamente 100% dei metadati EXIF/GPS
 *  - esporta un PNG ad alta leggibilità da allegare al Coach AI o Skincare AI.
 */

async function loadImageViaBlob(url: string): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  const res = await fetch(url)
  if (!res.ok) throw new Error("Impossibile scaricare una delle foto per il collage.")
  const blob = await res.blob()
  const objUrl = URL.createObjectURL(blob)
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ img, cleanup: () => URL.revokeObjectURL(objUrl) })
    img.onerror = () => {
      URL.revokeObjectURL(objUrl)
      reject(new Error("Immagine non valida per il collage."))
    }
    img.src = objUrl
  })
}

function drawContainedCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  if (!iw || !ih) return
  const scale = Math.max(dw / iw, dh / ih)
  const sw = dw / scale
  const sh = dh / scale
  const sx = Math.max(0, (iw - sw) / 2)
  const sy = Math.max(0, (ih - sh) / 2)
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)
}

export async function exportBeforeAfterCollage(opts: {
  beforeUrl: string
  afterUrl: string
  beforeLabel: string
  afterLabel: string
  beforeMeta?: string
  afterMeta?: string
  filename: string
}): Promise<void> {
  const [a, b] = await Promise.all([loadImageViaBlob(opts.beforeUrl), loadImageViaBlob(opts.afterUrl)])
  try {
    const W = 1600
    const H = 1120
    const pad = 36
    const headerH = 92
    const footerH = 44
    const gap = 24
    const boxW = (W - pad * 2 - gap) / 2
    const boxH = H - headerH - footerH - pad

    const canvas = document.createElement("canvas")
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("Canvas non supportato dal browser.")

    // Sfondo scuro elegante
    ctx.fillStyle = "#0e121b"
    ctx.fillRect(0, 0, W, H)

    // Titoli colonne
    ctx.fillStyle = "#f8fafc"
    ctx.font = "600 28px system-ui, -apple-system, sans-serif"
    ctx.fillText(`PRIMA · ${opts.beforeLabel}`, pad, 52)
    ctx.fillText(`DOPO · ${opts.afterLabel}`, pad + boxW + gap, 52)

    ctx.fillStyle = "#94a3b8"
    ctx.font = "400 20px system-ui, -apple-system, sans-serif"
    if (opts.beforeMeta) ctx.fillText(opts.beforeMeta, pad, 80)
    if (opts.afterMeta) ctx.fillText(opts.afterMeta, pad + boxW + gap, 80)

    // Foto affiancate
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(pad, headerH, boxW, boxH, 20)
    ctx.clip()
    drawContainedCover(ctx, a.img, pad, headerH, boxW, boxH)
    ctx.restore()

    ctx.save()
    ctx.beginPath()
    ctx.roundRect(pad + boxW + gap, headerH, boxW, boxH, 20)
    ctx.clip()
    drawContainedCover(ctx, b.img, pad + boxW + gap, headerH, boxW, boxH)
    ctx.restore()

    // Footer neutro
    ctx.fillStyle = "#64748b"
    ctx.font = "500 18px system-ui, -apple-system, sans-serif"
    ctx.fillText("Vitruvian · Confronto Prima/Dopo (metadati EXIF/GPS rimossi)", pad, H - 16)

    const outBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob((bl) => resolve(bl), "image/png"))
    if (!outBlob) throw new Error("Impossibile esportare l'immagine.")

    const url = URL.createObjectURL(outBlob)
    const link = document.createElement("a")
    link.href = url
    link.download = opts.filename
    link.click()
    URL.revokeObjectURL(url)
  } finally {
    a.cleanup()
    b.cleanup()
  }
}
