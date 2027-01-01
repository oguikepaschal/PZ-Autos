import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'

// Where Google sign-in lands. Trades the one-time code for a session, then
// keeps that session only if is_owner() accepts it. Anything else goes back to
// /login with a code the page turns into a message.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const code = searchParams.get('code')

  if (!code) {
    // Supabase refuses an unknown Google account with signup_disabled, because
    // public sign-up is off.
    const refused = searchParams.get('error_code') === 'signup_disabled'
    return toLogin(request, refused ? 'not_allowed' : 'google_failed')
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    console.error('[auth] Google code exchange failed', error)
    return toLogin(request, 'google_failed')
  }

  const { data: isOwner, error: ownerError } = await supabase.rpc('is_owner')
  if (ownerError || isOwner !== true) {
    if (ownerError) console.error('[auth] is_owner failed', ownerError)
    await supabase.auth.signOut({ scope: 'local' })
    return toLogin(request, ownerError ? 'google_failed' : 'not_allowed')
  }

  return NextResponse.redirect(new URL('/admin', request.url))
}

function toLogin(request: NextRequest, error: 'not_allowed' | 'google_failed') {
  return NextResponse.redirect(new URL(`/login?error=${error}`, request.url))
}
