import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getTodayRecommendations } from '@/lib/recommendations'

export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const recommendations = await getTodayRecommendations(session.user.id)
  return NextResponse.json({ recommendations })
}
