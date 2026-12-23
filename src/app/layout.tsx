import type { Metadata, Viewport } from "next"
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google"

import { AuroraBackground } from "@/components/layout/aurora-background"
import { APP_NAME, APP_TAGLINE } from "@/config/constants"
import { AppProviders } from "@/providers/app-providers"

import "./globals.css"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" })
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk", display: "swap" })
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" })

export const metadata: Metadata = {
  title: { default: `${APP_NAME} · ${APP_TAGLINE}`, template: `%s · ${APP_NAME}` },
  description: "Monitoraggio di composizione corporea, circonferenze e nutrizione.",
  robots: { index: false, follow: false }, // app privata
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: APP_NAME,
  },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f6f2" },
    { media: "(prefers-color-scheme: dark)", color: "#090c14" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

const PALETTE_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem("vitruvian-ui");if(!raw)return;var data=JSON.parse(raw);var p=data&&data.state&&data.state.palette;var valid=["equilibrio","obsidian_gold","botanical","nordic_coral","cyber_cyan"];if(valid.indexOf(p)!==-1)document.documentElement.dataset.palette=p;}catch(e){}})();`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="it"
      className={`dark ${inter.variable} ${spaceGrotesk.variable} ${jetbrains.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: script statico senza input utente per evitare FOUC della palette */}
        <script dangerouslySetInnerHTML={{ __html: PALETTE_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh">
        <AppProviders>
          <AuroraBackground />
          {children}
        </AppProviders>
      </body>
    </html>
  )
}
