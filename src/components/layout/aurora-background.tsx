/**
 * Sfondo ambientale: aloni di luce a gradiente radiale + griglia tecnica.
 * Niente filtri blur (costosi sulla GPU del telefono); l'animazione lenta
 * è attiva solo su schermi grandi con mouse e se non si chiede di ridurre il movimento.
 */
export function AuroraBackground() {
  return (
    <div aria-hidden className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background">
      <div className="aurora-blob absolute -left-[22%] -top-[28%] h-[74vmax] w-[74vmax] rounded-full [background:radial-gradient(closest-side,color-mix(in_oklab,var(--neon)_15%,transparent),transparent_72%)]" />
      <div className="aurora-blob absolute -right-[24%] -top-[6%] h-[68vmax] w-[68vmax] rounded-full [animation-delay:-7s] [background:radial-gradient(closest-side,color-mix(in_oklab,var(--bia)_15%,transparent),transparent_72%)]" />
      <div className="aurora-blob absolute -bottom-[36%] left-[18%] h-[62vmax] w-[62vmax] rounded-full [animation-delay:-14s] [background:radial-gradient(closest-side,color-mix(in_oklab,var(--gain)_9%,transparent),transparent_70%)]" />
      <div className="absolute inset-x-0 top-0 h-[42vh] [background:radial-gradient(ellipse_80%_100%_at_50%_0%,color-mix(in_oklab,var(--neon)_6%,transparent),transparent_75%)]" />
      <div className="absolute inset-0 bg-grid opacity-40 [mask-image:radial-gradient(ellipse_at_top,black_18%,transparent_70%)]" />
      <div className="absolute inset-0 [background:radial-gradient(ellipse_115%_90%_at_50%_50%,transparent_52%,color-mix(in_oklab,var(--background)_58%,transparent)_100%)]" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-neon/35 to-transparent" />
    </div>
  )
}
