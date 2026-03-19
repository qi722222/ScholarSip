import { NextResponse } from 'next/server'
import { prismaBase } from '@/lib/db'

export async function GET() {
  const dbUrl = process.env.DATABASE_URL?.replace(/:([^:@]+)@/, ':***@') ?? 'NOT SET'
  try {
    const count = await prismaBase.user.count()
    return NextResponse.json({ ok: true, userCount: count, dbUrl })
  } catch (e) {
    const err = e as Error
    return NextResponse.json({ ok: false, error: err.message, dbUrl }, { status: 500 })
  }
}
