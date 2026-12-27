import type { SupabaseClient } from '@supabase/supabase-js'
import type { Language } from '../languages'

export type EmailPurpose = 'otp' | 'enroll' | 'verify' | 'reset'

// Supabase delivers a confirmation email for a new address, a sign-in email for
// an existing address. Both are verified with type "email". Password signups
// and recovery keep their original, separate verification paths.
export async function sendCode(
  client: SupabaseClient,
  purpose: EmailPurpose,
  email: string,
  language: Language,
  acceptance?: string,
) {
  if (purpose === 'reset') return client.auth.resetPasswordForEmail(email)
  if (purpose === 'verify') return client.auth.resend({ type: 'signup', email })
  return client.auth.signInWithOtp({
    email,
    options:
      purpose === 'enroll'
        ? { shouldCreateUser: true, data: { language, ...(acceptance && {terms_version:acceptance}) } }
        : { shouldCreateUser: false },
  })
}

export function confirmCode(
  client: SupabaseClient,
  purpose: Exclude<EmailPurpose, 'reset'>,
  email: string,
  token: string,
) {
  return client.auth.verifyOtp({ email, token, type: purpose === 'verify' ? 'signup' : 'email' })
}

export const cleanCode = (raw: string) => raw.replace(/[\s\u200b-]+/g, '')

export function secondsLeft(until: number, now = Date.now()) {
  return Math.max(0, Math.ceil((until - now) / 1000))
}
