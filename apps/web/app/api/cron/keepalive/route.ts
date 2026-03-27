import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

/**
 * GET /api/cron/keepalive
 *
 * Triggered every 5 days by Vercel Cron to prevent Supabase free-tier
 * from pausing the database due to inactivity (pause threshold: 7 days).
 * Authentication: same Bearer token as /api/cron/recommend (CRON_SECRET).
 */

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (secret) {
    const auth = req.headers.get('authorization')
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  }

  await db.$queryRaw`SELECT 1`
  return NextResponse.json({ status: 'ok', timestamp: new Date().toISOString() })
}
