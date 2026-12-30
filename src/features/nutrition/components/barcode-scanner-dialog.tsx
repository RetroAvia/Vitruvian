"use client"

import { Camera, LoaderCircle, Plus, ScanBarcode, Search } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { formatNumber } from "@/lib/format"

import { useCustomFoods } from "../api/saved-meals"

interface ScannedProduct {
  barcode: string
  name: string
  brand: string | null
  servingSize: string | null
  kcal100g: number
  protein100g: number
  carbs100g: number
  fat100g: number
  fiber100g: number
}

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  userId: string
  onProductSaved?: (product: ScannedProduct, grams: number) => void
}

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>
}

export function BarcodeScannerDialog({ open, onOpenChange, userId, onProductSaved }: Props) {
  const { addCustomFood } = useCustomFoods(userId)
  const [code, setCode] = useState("")
  const [loading, setLoading] = useState(false)
  const [product, setProduct] = useState<ScannedProduct | null>(null)
  const [grams, setGrams] = useState("100")
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraSupported, setCameraSupported] = useState(false)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    setCameraSupported(typeof window !== "undefined" && "BarcodeDetector" in window && Boolean(navigator.mediaDevices?.getUserMedia))
  }, [])

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (streamRef.current) {
      for (const t of streamRef.current.getTracks()) t.stop()
      streamRef.current = null
    }
    setCameraActive(false)
  }, [])

  useEffect(() => {
    if (!open) stopCamera()
    return () => stopCamera()
  }, [open, stopCamera])

  async function lookupBarcode(rawCode: string) {
    const clean = rawCode.trim().replace(/\s+/g, "")
    if (!/^\d{8,14}$/.test(clean)) {
      toast.error("Inserisci un codice EAN/UPC valido (8–14 cifre)")
      return
    }
    setLoading(true)
    setProduct(null)
    try {
      const res = await fetch(`/api/nutrition/barcode?code=${encodeURIComponent(clean)}`)
      const data = (await res.json()) as ScannedProduct & { error?: string }
      if (!res.ok) {
        toast.error(data.error ?? "Prodotto non trovato")
        return
      }
      setProduct(data)
      setCode(clean)
      stopCamera()
    } catch {
      toast.error("Errore di rete durante la ricerca")
    } finally {
      setLoading(false)
    }
  }

  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
      streamRef.current = stream
      setCameraActive(true)
      const video = videoRef.current
      if (!video) return
      video.srcObject = stream
      await video.play()

      const Ctor = (window as unknown as { BarcodeDetector: new (o: { formats: string[] }) => BarcodeDetectorLike }).BarcodeDetector
      const detector = new Ctor({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] })

      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return
        try {
          const hits = await detector.detect(videoRef.current)
          const raw = hits[0]?.rawValue
          if (raw && /^\d{8,14}$/.test(raw)) {
            setCode(raw)
            void lookupBarcode(raw)
            return
          }
        } catch {
          /* ignore frame error */
        }
        rafRef.current = requestAnimationFrame(() => void tick())
      }
      rafRef.current = requestAnimationFrame(() => void tick())
    } catch {
      toast.error("Impossibile accedere alla fotocamera: inserisci il codice manualmente.")
      stopCamera()
    }
  }

  const gNum = Math.max(1, Number(grams) || 100)
  const factor = gNum / 100

  function handleSave() {
    if (!product) return
    addCustomFood({
      name: product.name,
      brand: product.brand,
      barcode: product.barcode,
      kcal100g: product.kcal100g,
      protein100g: product.protein100g,
      carbs100g: product.carbs100g,
      fat100g: product.fat100g,
      fiber100g: product.fiber100g,
    })
    onProductSaved?.(product, gNum)
    toast.success(`${product.name} salvato tra gli alimenti verificati`)
    setProduct(null)
    setCode("")
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ScanBarcode className="size-5 text-primary" />
            Scanner Codice a Barre
          </DialogTitle>
          <DialogDescription>
            Ricerca sicura via server su Open Food Facts (zero chiamate dirette dal browser).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              void lookupBarcode(code)
            }}
          >
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Es. 8000500310427 (EAN-13)"
              inputMode="numeric"
              className="rounded-xl tabular"
            />
            <Button type="submit" disabled={loading} className="shrink-0 rounded-xl">
              {loading ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />}
              Cerca
            </Button>
          </form>

          {cameraSupported && (
            <div className="space-y-2">
              {cameraActive ? (
                <div className="relative overflow-hidden rounded-xl border bg-black">
                  <video ref={videoRef} playsInline muted className="aspect-video w-full object-cover" />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={stopCamera}
                    className="absolute right-2 bottom-2 rounded-lg"
                  >
                    Chiudi camera
                  </Button>
                </div>
              ) : (
                <Button type="button" variant="outline" size="sm" className="w-full rounded-xl" onClick={() => void startCamera()}>
                  <Camera className="size-4" />
                  Inquadra codice a barre con fotocamera
                </Button>
              )}
            </div>
          )}

          {product && (
            <div className="surface-inset space-y-2.5 rounded-xl p-3.5">
              <div>
                <p className="text-sm font-semibold">{product.name}</p>
                <p className="text-xs text-muted-foreground">
                  {[product.brand, `EAN ${product.barcode}`].filter(Boolean).join(" · ")}
                </p>
              </div>
              <p className="text-xs tabular text-muted-foreground">
                Per 100 g: <span className="font-semibold text-foreground">{product.kcal100g} kcal</span> · P {formatNumber(product.protein100g, 1)}g · C{" "}
                {formatNumber(product.carbs100g, 1)}g · G {formatNumber(product.fat100g, 1)}g
              </p>
              <div className="flex items-center gap-2">
                <label className="text-xs text-muted-foreground" htmlFor="bc-grams">
                  Porzione (g)
                </label>
                <Input
                  id="bc-grams"
                  type="number"
                  min={1}
                  max={2000}
                  value={grams}
                  onChange={(e) => setGrams(e.target.value)}
                  className="h-8 w-24 rounded-lg text-xs tabular"
                />
                <span className="ml-auto text-xs font-semibold tabular">
                  {Math.round(product.kcal100g * factor)} kcal
                </span>
              </div>
              <Button type="button" className="w-full rounded-xl" onClick={handleSave}>
                <Plus className="size-4" />
                Salva alimento e aggiungi extra
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
