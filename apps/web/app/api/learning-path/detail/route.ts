import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getLearningPathById, deleteLearningPath } from '@/lib/learning-path'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const pathId = req.nextUrl.searchParams.get('id')
  if (!pathId) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const path = await getLearningPathById(pathId, session.user.id)
  if (!path) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  return NextResponse.json({ learningPath: path })
}

export async function DELETE(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const pathId = req.nextUrl.searchParams.get('id')
  if (!pathId) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  try {
    await deleteLearningPath(pathId, session.user.id)
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
}
