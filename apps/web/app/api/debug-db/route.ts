import { NextResponse } from 'next/server'
import { prismaBase, db } from '@/lib/db'
import { auth } from '@/auth'

export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const dbUrl = process.env.DATABASE_URL?.replace(/:([^:@]+)@/, ':***@') ?? 'NOT SET'
  const results: Record<string, unknown> = { dbUrl }

  try {
    results.userCount = await prismaBase.user.count()
    results.baseOk = true
  } catch (e) {
    results.baseOk = false
    results.baseError = (e as Error).message
  }

  try {
    results.paperCount = await db.paper.count()
    results.extOk = true
  } catch (e) {
    results.extOk = false
    results.extError = (e as Error).message
  }

  const ok = results.baseOk === true && results.extOk === true
  return NextResponse.json({ ok, ...results }, { status: ok ? 200 : 500 })
}
