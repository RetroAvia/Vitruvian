import type { NextConfig } from "next"

/** Header di sicurezza applicati a tutte le risposte. */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
]

const isPreview = process.env.VERCEL_ENV === "preview"

/**
 * Content Security Policy (solo in produzione: in sviluppo Next usa eval per l'hot reload).
 * Il browser può parlare solo con questo sito e con Supabase: anche un eventuale
 * script malevolo non potrebbe inviare i dati altrove.
 */
const csp = [
  "default-src 'self'",
  isPreview ? "script-src 'self' 'unsafe-inline' https://vercel.live" : "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.supabase.co",
  "font-src 'self' data:",
  "worker-src 'self'",
  "manifest-src 'self'",
  isPreview
    ? "connect-src 'self' http://127.0.0.1:3131 https://*.supabase.co wss://*.supabase.co https://vercel.live wss://ws-us3.pusher.com"
    : "connect-src 'self' http://127.0.0.1:3131 https://*.supabase.co wss://*.supabase.co",
  isPreview ? "frame-src https://vercel.live" : "frame-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ")

if (process.env.NODE_ENV === "production") {
  securityHeaders.push({ key: "Content-Security-Policy", value: csp })
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "recharts",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-tooltip",
      "@tanstack/react-query",
    ],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // il service worker va sempre ricontrollato: gli aggiornamenti arrivano subito
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ]
  },
}

export default nextConfig
