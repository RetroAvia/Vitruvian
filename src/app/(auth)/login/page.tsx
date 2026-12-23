import type { Metadata } from "next"

import { LoginForm, LoginThemeButton } from "@/features/auth/components/login-form"

export const metadata: Metadata = { title: "Accedi" }

/** Accetta solo percorsi interni per il redirect post-login (niente open redirect). */
function safeNext(next: string | undefined) {
  if (!next?.startsWith("/") || /[\\\u0000-\u001f]/.test(next)) return "/dashboard"
  try {
    // "/\\evil.com" o "//evil.com" verrebbero risolti come un altro sito
    const u = new URL(next, "http://vitruvian.local")
    return u.origin === "http://vitruvian.local" ? `${u.pathname}${u.search}${u.hash}` : "/dashboard"
  } catch {
    return "/dashboard"
  }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; mfa?: string }>
}) {
  const { next, mfa } = await searchParams

  return (
    <main className="relative grid min-h-dvh place-items-center px-4 py-10">
      <div className="fixed right-4 top-[calc(env(safe-area-inset-top,0px)+1rem)] z-20">
        <LoginThemeButton />
      </div>
      <LoginForm next={safeNext(next)} mfa={mfa === "1"} />
    </main>
  )
}
