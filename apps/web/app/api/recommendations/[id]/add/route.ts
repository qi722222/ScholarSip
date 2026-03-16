import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { addRecommendedPaper } from '@/lib/recommendations'

interface RouteContext {
  params: { id: string }
}

export async function POST(_req: NextRequest, { params }: RouteContext) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const result = await addRecommendedPaper(params.id, session.user.id)
    return NextResponse.json(result)
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'Not found') {
        return NextResponse.json({ error: 'Not found' }, { status: 404 })
      }
      // Duplicate: paper already in library — still a success for the user
      if (err.message.includes('Unique constraint')) {
        return NextResponse.json({ alreadyAdded: true })
      }
    }
    console.error('[POST /api/recommendations/:id/add]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
