import { dispatch } from '@/lib/planning/dispatch'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 110

export async function POST(request: Request) {
  return dispatch(request, {
    origin: process.env.TRACKER_ORIGIN ?? '',
    supabase: (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, ''),
    publishable: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
    capability: process.env.TRACKER_PLANNER_PROOF ?? '',
    model: process.env.TRACKER_PLATFORM_MODEL ?? '',
    apiKey: process.env.TRACKER_PLATFORM_OPENAI_KEY ?? '',
  })
}
