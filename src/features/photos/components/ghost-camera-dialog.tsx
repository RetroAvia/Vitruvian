"use client"

import { Camera, Layers } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  referenceUrl: string | undefined
  referenceLabel: string
  onCapture: (file: File) => void
}

/**
 * Fotocamera guidata con Ghost Overlay semi-trasparente della foto precedente.
 * Il frame catturato viene passato come normale File e poi processato da
 * image-process.ts (compressione WebP e rimozione completa EXIF/GPS).
 */
export function GhostCameraDialog({ open, onOpenChange, referenceUrl, referenceLabel, onCapture }: Props) {
  const [opacity, setOpacity] = useState(35)
  const [ready, setReady] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const stop = useCallback(() => {
    if (streamRef.current) {
      for (const t of streamRef.current.getTracks()) t.stop()
      streamRef.current = null
    }
    setReady(false)
  }, [])

  useEffect(() => {
    if (!open) {
      stop()
      return
    }
    let cancelled = false
    void navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "user" } })
      .then(async (stream) => {
        if (cancelled) {
          for (const t of stream.getTracks()) t.stop()
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
          setReady(true)
        }
      })
      .catch(() => {
        toast.error("Fotocamera non disponibile: carica una foto dal dispositivo.")
        onOpenChange(false)
      })
    return () => {
      cancelled = true
      stop()
    }
  }, [open, stop, onOpenChange])

  function captureFrame() {
    const video = videoRef.current
    if (!video?.videoWidth || !video.videoHeight) return
    const canvas = document.createElement("canvas")
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (!blob) return
        const file = new File([blob], `vitruvian-ghost-${Date.now()}.jpg`, { type: "image/jpeg" })
        onCapture(file)
        stop()
        onOpenChange(false)
        toast.success("Scatto acquisito: premi “Carica foto” per salvarlo (EXIF rimossi).")
      },
      "image/jpeg",
      0.92,
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="size-4 text-primary" />
            Guida Ghost Overlay
          </DialogTitle>
          <DialogDescription>
            Allinea postura e distanza rispetto alla foto precedente ({referenceLabel}).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="relative mx-auto aspect-[3/4] max-h-[420px] w-full overflow-hidden rounded-2xl border bg-black">
            <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
            {referenceUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={referenceUrl}
                alt="Riferimento Ghost Overlay"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                style={{ opacity: opacity / 100 }}
              />
            )}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="shrink-0 text-muted-foreground">Opacità guida</span>
            <input
              type="range"
              min={15}
              max={65}
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
              aria-label="Opacità ghost overlay"
              className="w-full accent-primary"
            />
            <span className="w-9 text-right font-semibold tabular">{opacity}%</span>
          </div>

          <Button type="button" className="w-full rounded-xl" disabled={!ready} onClick={captureFrame}>
            <Camera className="size-4" />
            Scatta con allineamento
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
