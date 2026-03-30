import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getUserLearningPaths } from '@/lib/learning-path'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const paths = await getUserLearningPaths(session.user.id)
  return NextResponse.json({ paths })
}
