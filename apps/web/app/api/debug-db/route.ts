import { NextResponse } from 'next/server'
import { prismaBase } from '@/lib/db'

export async function GET() {
  try {
    const count = await prismaBase.user.count()
    return NextResponse.json({ ok: true, userCount: count, dbUrl: process.env.DATABASE_URL?.replace(/:([^:@]+)@/, ':***@') })
  } catch (e) {
    const err = e as Error
    return NextResponse.json({ ok: false, error: err.message, stack: err.stack }, { status: 500 })
  }
}
