/**
 * Sfondo Precision Biometric: superficie pulita OLED/porcellana con un velo
 * radiale superiore statico solo su desktop (zero animazioni GPU costose).
 */
export function AuroraBackground() {
  return (
    <div aria-hidden className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background">
      <div className="hidden lg:block [background:radial-gradient(60%_42%_at_50%_-6%,color-mix(in_oklab,var(--primary)_7%,transparent),transparent_72%)] absolute inset-0" />
    </div>
  )
}
