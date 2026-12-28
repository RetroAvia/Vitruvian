/**
 * Sfondo ambientale stile Apple Spatial / Room-OS:
 * due aloni radiali morbidi e silenziosi (niente griglia tecnica né linee neon).
 */
export function AuroraBackground() {
  return (
    <div aria-hidden className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background">
      <div className="aurora-blob absolute -left-[18%] -top-[28%] h-[68vmax] w-[68vmax] rounded-full opacity-60 dark:opacity-100 [background:radial-gradient(closest-side,color-mix(in_oklab,var(--neon)_9%,transparent),transparent_72%)]" />
      <div className="aurora-blob absolute -right-[18%] -top-[16%] h-[60vmax] w-[60vmax] rounded-full opacity-55 dark:opacity-100 [animation-delay:-11s] [background:radial-gradient(closest-side,color-mix(in_oklab,var(--bia)_7%,transparent),transparent_72%)]" />
    </div>
  )
}
