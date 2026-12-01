/**
 * Ridimensiona e ricodifica un'immagine client-side tramite <canvas> HTML5:
 *  - rimuove al 100% tutti i metadati EXIF / GPS / dispositivo;
 *  - produce una versione full (max 1600px sul lato lungo) e una thumb (max 400px);
 *  - usa WebP (fallback automatico a JPEG su browser datati).
 */
export interface ProcessedProgressImage {
  fullBlob: Blob
  thumbBlob: Blob
  ext: "webp" | "jpg"
  contentType: "image/webp" | "image/jpeg"
}

function loadImageFromFile(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => resolve({ img, cleanup: () => URL.revokeObjectURL(url) })
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("Immagine non leggibile o formato non supportato."))
    }
    img.src = url
  })
}

async function encodeScaled(
  img: HTMLImageElement,
  maxSide: number,
  quality: number,
  mime: "image/webp" | "image/jpeg",
): Promise<Blob | null> {
  const srcW = img.naturalWidth || img.width
  const srcH = img.naturalHeight || img.height
  if (!srcW || !srcH) return null

  const scale = Math.min(1, maxSide / Math.max(srcW, srcH))
  const dstW = Math.max(1, Math.round(srcW * scale))
  const dstH = Math.max(1, Math.round(srcH * scale))

  const canvas = document.createElement("canvas")
  canvas.width = dstW
  canvas.height = dstH
  const ctx = canvas.getContext("2d")
  if (!ctx) return null

  ctx.drawImage(img, 0, 0, dstW, dstH)

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality)
  })
}

export async function processProgressImage(file: File): Promise<ProcessedProgressImage> {
  const { img, cleanup } = await loadImageFromFile(file)
  try {
    let contentType: "image/webp" | "image/jpeg" = "image/webp"
    let ext: "webp" | "jpg" = "webp"
    let fullBlob = await encodeScaled(img, 1600, 0.84, "image/webp")
    if (!fullBlob || fullBlob.type !== "image/webp") {
      contentType = "image/jpeg"
      ext = "jpg"
      fullBlob = await encodeScaled(img, 1600, 0.86, "image/jpeg")
    }
    if (!fullBlob) throw new Error("Impossibile elaborare la foto.")

    const thumbBlob = await encodeScaled(img, 400, 0.78, contentType)
    if (!thumbBlob) throw new Error("Impossibile generare l'anteprima.")

    return { fullBlob, thumbBlob, ext, contentType }
  } finally {
    cleanup()
  }
}
