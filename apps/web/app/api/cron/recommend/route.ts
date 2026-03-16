import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { generateRecommendations } from '@/lib/recommendations'
import { sendRecommendationEmail } from '@/lib/email'
import type { RecommendationFull } from '@/lib/recommendations'

/**
 * GET /api/cron/recommend
 *
 * Triggered daily at UTC 00:00 by Vercel Cron.
 * Authentication: Bearer token matched against CRON_SECRET env var.
 *
 * For each user that has at least one Topic configured:
 *   1. Calls the Python recommender service (per topic).
 *   2. Persists Recommendation rows in the database.
 *   3. Optionally sends an email notification via Resend.
 *
 * Returns a JSON summary of results.
 */

// Allow up to 5 minutes for this route (Vercel Pro / cron routes support 300 s)
export const maxDuration = 300
export const dynamic = 'force-dynamic'

// ─── Auth ─────────────────────────────────────────────────────────────────────

function isAuthorised(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET

  if (!secret) {
    // No secret configured → allow only in development to avoid accidental exposure
    if (process.env.NODE_ENV === 'production') {
      console.warn('[cron] CRON_SECRET is not set in production — rejecting request')
      return false
    }
    console.warn('[cron] CRON_SECRET not set; allowing request in development mode')
    return true
  }

  const auth = req.headers.get('authorization')
  return auth === `Bearer ${secret}`
}

// ─── Handler ──────────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  if (!isAuthorised(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Verify the recommender service is configured before doing any DB work
  if (!process.env.RECOMMENDER_SERVICE_URL) {
    console.error('[cron] RECOMMENDER_SERVICE_URL is not configured')
    return NextResponse.json(
      { error: 'Recommender service not configured', code: 'SERVICE_UNAVAILABLE' },
      { status: 503 }
    )
  }

  const startedAt = Date.now()
  console.log('[cron] Daily recommendation run started at', new Date().toISOString())

  // ── 1. Find all users with at least one topic ──────────────────────────────
  const users = await db.user.findMany({
    where: { topics: { some: {} } },
    select: { id: true, email: true, name: true },
  })

  console.log(`[cron] Found ${users.length} user(s) with topics`)

  if (users.length === 0) {
    return NextResponse.json({
      processed: 0,
      succeeded: 0,
      failed: 0,
      emailsSent: 0,
      durationMs: Date.now() - startedAt,
    })
  }

  // ── 2. Generate recommendations per user ───────────────────────────────────
  const summary = {
    processed: users.length,
    succeeded: 0,
    failed: 0,
    emailsSent: 0,
    errors: [] as string[],
  }

  for (const user of users) {
    let recs: RecommendationFull[] = []

    try {
      recs = await generateRecommendations(user.id)
      summary.succeeded++
      console.log(
        `[cron] user=${user.id}  generated=${recs.length} recommendations`
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      // NO_TOPICS should not occur since we filtered above, but handle gracefully
      if (msg === 'NO_TOPICS') {
        summary.succeeded++ // not a real failure
        continue
      }
      summary.failed++
      summary.errors.push(`user=${user.id}: ${msg}`)
      console.error(`[cron] Failed for user=${user.id}:`, err)
      continue
    }

    // ── 3. Email notification (optional) ──────────────────────────────────
    if (recs.length > 0 && user.email) {
      try {
        const sent = await sendRecommendationEmail({
          to: user.email,
          userName: user.name ?? undefined,
          recommendations: recs,
        })
        if (sent) {
          summary.emailsSent++
          console.log(`[cron] Email sent to user=${user.id}`)
        }
      } catch (err) {
        // Email failure is non-fatal — log and continue
        console.error(`[cron] Email failed for user=${user.id}:`, err)
      }
    }
  }

  const result = {
    ...summary,
    durationMs: Date.now() - startedAt,
    timestamp: new Date().toISOString(),
  }

  console.log('[cron] Run complete', result)
  return NextResponse.json(result)
}
