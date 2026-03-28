import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { generateRecommendations } from '@/lib/recommendations'
import { sendRecommendationEmail } from '@/lib/email'
import type { RecommendationFull } from '@/lib/recommendations'

/**
 * GET /api/cron/recommend
 *
 * Triggered daily at UTC 00:00 by Vercel Cron.
 * For each user with topics: generates 3 recommendations per topic via Semantic Scholar.
 */

export const maxDuration = 300
export const dynamic = 'force-dynamic'

function isAuthorised(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      console.warn('[cron] CRON_SECRET is not set in production — rejecting request')
      return false
    }
    return true
  }
  const auth = req.headers.get('authorization')
  return auth === `Bearer ${secret}`
}

export async function GET(req: NextRequest) {
  if (!isAuthorised(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const startedAt = Date.now()
  console.log('[cron] Daily recommendation run started at', new Date().toISOString())

  const users = await db.user.findMany({
    where: { topics: { some: {} } },
    select: { id: true, email: true, name: true, topics: { select: { id: true } } },
  })

  console.log(`[cron] Found ${users.length} user(s) with topics`)

  if (users.length === 0) {
    return NextResponse.json({
      processed: 0, succeeded: 0, failed: 0, emailsSent: 0,
      durationMs: Date.now() - startedAt,
    })
  }

  const summary = {
    processed: users.length,
    succeeded: 0,
    failed: 0,
    emailsSent: 0,
    errors: [] as string[],
  }

  for (const user of users) {
    const allRecs: RecommendationFull[] = []

    for (const topic of user.topics) {
      try {
        const recs = await generateRecommendations(user.id, topic.id)
        allRecs.push(...recs)
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (msg !== 'NO_TOPICS') {
          summary.errors.push(`user=${user.id} topic=${topic.id}: ${msg}`)
        }
      }
    }

    if (allRecs.length > 0) {
      summary.succeeded++
      console.log(`[cron] user=${user.id}  generated=${allRecs.length} recommendations`)
    } else {
      summary.failed++
    }

    // Email notification (optional)
    if (allRecs.length > 0 && user.email) {
      try {
        const sent = await sendRecommendationEmail({
          to: user.email,
          userName: user.name ?? undefined,
          recommendations: allRecs,
        })
        if (sent) {
          summary.emailsSent++
        }
      } catch (err) {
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
