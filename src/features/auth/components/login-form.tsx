"use client"

import { ArrowRight, Eye, EyeOff, LoaderCircle, Lock, Mail, Moon, Smartphone, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useEffect, useState, type FormEvent } from "react"
import { toast } from "sonner"

import { Logo } from "@/components/brand/logo"
import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

export function LoginThemeButton() {
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const isDark = !mounted || resolvedTheme === "dark"

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Passa al tema chiaro" : "Passa al tema scuro"}
      className="h-9 gap-1.5 rounded-xl border-border/70 bg-card/65 px-3 text-xs backdrop-blur-md"
    >
      {isDark ? <Sun className="size-3.5 text-warn" /> : <Moon className="size-3.5 text-bia" />}
      <span>{isDark ? "Chiaro" : "Scuro"}</span>
    </Button>
  )
}

export function LoginForm({ next, mfa = false }: { next: string; mfa?: boolean }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [code, setCode] = useState("")
  const [step, setStep] = useState<"password" | "mfa">(mfa ? "mfa" : "password")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  /** Secondo passaggio: codice TOTP dell'app di autenticazione. */
  async function onVerify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (code.trim().length !== 6) return
    setPending(true)
    setError(null)
    const client = createClient()
    const { data: factors, error: fe } = await client.auth.mfa.listFactors()
    const factor = factors?.totp.find((f) => f.status === "verified")
    if (fe || !factor) {
      setPending(false)
      setError(fe?.message ?? "Nessun dispositivo di verifica trovato.")
      return
    }
    const { error } = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() })
    if (error) {
      setPending(false)
      setCode("")
      setError("Codice non valido o scaduto. Usa il codice attuale dell'app.")
      return
    }
    // nessun dato di un account precedente nella cache in memoria
    queryClient.clear()
    router.replace(next)
    router.refresh()
  }

  async function cancelMfa() {
    await createClient().auth.signOut({ scope: "local" }).catch(() => undefined)
    setStep("password")
    setCode("")
    setError(null)
    if (typeof window !== "undefined" && window.location.search.includes("mfa=")) {
      router.replace(next && next !== "/dashboard" ? `/login?next=${encodeURIComponent(next)}` : "/login")
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setPending(true)
    setError(null)

    const { error } = await createClient().auth.signInWithPassword({ email: email.trim(), password })

    if (error) {
      setPending(false)
      const message =
        error.message === "Invalid login credentials" ? "Email o password non corretti." : error.message
      setError(message)
      toast.error("Accesso non riuscito", { description: message })
      return
    }

    // Verifica in due passaggi attiva → serve il codice prima di entrare
    const { data: aal } = await createClient().auth.mfa.getAuthenticatorAssuranceLevel()
    if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
      setPending(false)
      setStep("mfa")
      return
    }

    // nessun dato di un account precedente nella cache in memoria
    queryClient.clear()
    router.replace(next)
    router.refresh()
  }

  if (step === "mfa") {
    return (
      <div className="animate-page-in w-full max-w-sm">
        <div className="relative mb-8 flex justify-center">
          <div aria-hidden className="pointer-events-none absolute -inset-x-8 -inset-y-6 rounded-full [background:radial-gradient(closest-side,color-mix(in_oklab,var(--neon)_18%,transparent),transparent_72%)]" />
          <Logo className="relative" />
        </div>
        <GlassCard raised accent="neon" className="relative overflow-hidden p-6 sm:p-7">
          <span className="mb-4 grid size-11 place-items-center rounded-xl bg-neon/10 text-neon ring-1 ring-inset ring-neon/25">
            <Smartphone className="size-5" />
          </span>
          <h1 className="text-xl font-semibold">Verifica in due passaggi</h1>
          <p className="mt-1 text-sm text-muted-foreground">Inserisci il codice a 6 cifre dell&apos;app di autenticazione.</p>
          <form onSubmit={onVerify} className="mt-6 space-y-4" noValidate>
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              aria-label="Codice di verifica"
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? "mfa-error" : undefined}
              className="h-12 rounded-xl text-center font-mono text-xl tracking-[0.5em]"
              placeholder="••••••"
            />
            <div className="flex justify-center gap-2" aria-hidden="true">
              {Array.from({ length: 6 }).map((_, idx) => (
                <span
                  key={idx}
                  className={cn(
                    "size-2 rounded-full transition-all duration-200",
                    idx < code.length ? "scale-110 bg-neon shadow-[0_0_8px_var(--neon)]" : "bg-muted-foreground/25",
                  )}
                />
              ))}
            </div>
            {error && (
              <p id="mfa-error" role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={pending || code.length !== 6} className="h-11 w-full rounded-xl font-semibold">
              {pending ? <LoaderCircle className="size-4 animate-spin" /> : "Verifica"}
            </Button>
            <button type="button" onClick={() => void cancelMfa()} className="w-full rounded-md py-1 text-center text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
              Usa un altro account
            </button>
          </form>
        </GlassCard>
      </div>
    )
  }

  return (
    <div className="animate-page-in w-full max-w-sm">
      <div className="relative mb-8 flex justify-center">
        <div aria-hidden className="pointer-events-none absolute -inset-x-8 -inset-y-6 rounded-full [background:radial-gradient(closest-side,color-mix(in_oklab,var(--neon)_18%,transparent),transparent_72%)]" />
        <Logo className="relative" />
      </div>

      <GlassCard raised accent="neon" className="relative overflow-hidden p-6 sm:p-7">

        <h1 className="text-xl font-semibold">Accedi a Vitruvian</h1>
        <p className="mt-1 text-sm text-muted-foreground">Ogni account vede solo i propri dati.</p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="nome@esempio.it"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 rounded-xl pl-9"
                aria-invalid={Boolean(error) || undefined}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Inserisci la password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                onBlur={() => setCapsLock(false)}
                className="h-11 rounded-xl pl-9 pr-11"
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error ? "login-error" : capsLock ? "caps-lock-hint" : undefined}
              />
              <button
                type="button"
                aria-label={showPassword ? "Nascondi password" : "Mostra password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {capsLock && (
              <p id="caps-lock-hint" className="text-[11px] font-medium text-warn">
                Blocco maiuscole attivo
              </p>
            )}
          </div>

          {error && (
            <p id="login-error" role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={pending || !email || !password}
            className="h-11 w-full rounded-xl font-semibold shadow-[0_0_28px_-8px_var(--neon)]"
          >
            {pending ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <>
                Accedi <ArrowRight className="size-4" />
              </>
            )}
          </Button>
        </form>
      </GlassCard>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        Accesso riservato · i tuoi dati sono visibili solo a te
      </p>
    </div>
  )
}
