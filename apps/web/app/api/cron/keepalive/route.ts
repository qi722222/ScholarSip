import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

/**
 * GET /api/cron/keepalive
 *
 * Triggered every 5 days by Vercel Cron to prevent Supabase free-tier
 * from pausing the database due to inactivity (pause threshold: 7 days).
 */

export const dynamic = 'force-dynamic'

export async function GET() {
  await db.$queryRaw`SELECT 1`
  return NextResponse.json({ status: 'ok', timestamp: new Date().toISOString() })
}
