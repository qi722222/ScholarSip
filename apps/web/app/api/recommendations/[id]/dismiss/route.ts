import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { dismissRecommendation } from '@/lib/recommendations'

interface RouteContext {
  params: { id: string }
}

export async function POST(_req: NextRequest, { params }: RouteContext) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    await dismissRecommendation(params.id, session.user.id)
    return NextResponse.json({ success: true })
  } catch (err) {
    if (err instanceof Error && err.message === 'Not found') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    console.error('[POST /api/recommendations/:id/dismiss]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
