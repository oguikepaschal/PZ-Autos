'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import type { AuthError } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { AlertCircle } from 'lucide-react'
import { Wordmark } from '@/components/theme/Logo'

const GOOGLE_FAILED = 'Google sign-in didn’t finish. Try again.'

// Codes app/auth/callback sends back in ?error=.
const CALLBACK_ERRORS: Record<string, string> = {
  not_allowed: 'That Google account can’t sign in here.',
  google_failed: GOOGLE_FAILED,
}

// Only a rejected password says so. Every other failure names its own cause,
// so a blocked or unreachable sign-in never looks like a forgotten password.
function passwordErrorMessage(error: AuthError): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'Incorrect email or password.'
    case 'captcha_failed':
      return 'Bot protection in Supabase is blocking sign-in. Your password was not checked.'
    case 'over_request_rate_limit':
      return 'Too many attempts. Wait a few minutes and try again.'
    default:
      return `Sign-in failed and your password may be fine. ${error.message}`
  }
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  )
}

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(
    CALLBACK_ERRORS[searchParams.get('error') ?? ''] ?? null
  )
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)

    const supabase = createClient()
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })

    if (signInError) {
      setError(passwordErrorMessage(signInError))
      setSubmitting(false)
      return
    }

    // Admin paths only, so a crafted link can't send a fresh sign-in off site.
    const redirectTo = searchParams.get('redirectTo')
    router.push(redirectTo?.startsWith('/admin') ? redirectTo : '/admin')
    router.refresh()
  }

  async function handleGoogle() {
    setSubmitting(true)
    setError(null)

    const { error: googleError } = await createClient().auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: { prompt: 'select_account' },
      },
    })

    // On success the browser is already leaving for Google.
    if (googleError) {
      setError(GOOGLE_FAILED)
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-svh flex items-center justify-center bg-bg-base px-4">
      <div className="w-full max-w-sm">
        <div className="flex justify-center mb-8">
          <Wordmark />
        </div>
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-surface p-6 space-y-4"
        >
          <button
            type="button"
            onClick={handleGoogle}
            disabled={submitting}
            className="flex w-full min-h-11 items-center justify-center gap-3 rounded-full bg-fill py-3 font-body text-base font-semibold text-ink disabled:opacity-60"
          >
            <GoogleMark />
            Continue with Google
          </button>
          <p className="text-center font-body text-sm text-text-muted">or use your password</p>
          <div>
            <label className="font-body text-xs font-semibold uppercase tracking-wide text-text-muted">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full mt-1 rounded-xl bg-fill px-3 py-2 font-body text-ink outline-offset-1"
            />
          </div>
          <div>
            <label className="font-body text-xs font-semibold uppercase tracking-wide text-text-muted">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full mt-1 rounded-xl bg-fill px-3 py-2 font-body text-ink outline-offset-1"
            />
          </div>
          {error && (
            <p role="alert" className="flex items-center gap-2 font-body text-sm font-semibold text-ink">
              <AlertCircle size={18} aria-hidden="true" className="shrink-0 text-signal-red" />
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-11 rounded-full bg-ink text-ink-inverse font-body font-semibold text-base py-3 disabled:opacity-60"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}

// Google's own mark. Its brand rules don't allow recolouring it.
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-5 shrink-0" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}
