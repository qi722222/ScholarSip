import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { generateRecommendations } from '@/lib/recommendations'
import { rateLimit } from '@/lib/rate-limit'

export const maxDuration = 60
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const userId = session.user.id

  const rl = rateLimit(`generate-recommendations:${userId}`, 30, 3_600_000)
  if (!rl.success) {
    return NextResponse.json(
      { error: '请求过于频繁，请稍后再试', code: 'RATE_LIMITED' },
      {
        status: 429,
        headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) },
      }
    )
  }

  let body: { topicId?: unknown }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const { topicId } = body
  if (typeof topicId !== 'string' || !topicId.trim()) {
    return NextResponse.json({ error: '请选择一个关注领域', code: 'NO_TOPIC_ID' }, { status: 400 })
  }

  try {
    const recommendations = await generateRecommendations(userId, topicId === 'DEFAULT' ? 'DEFAULT' : topicId)
    return NextResponse.json({ recommendations })
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'NO_TOPICS') {
        return NextResponse.json(
          { error: '关注领域不存在，请检查设置', code: 'NO_TOPICS' },
          { status: 400 }
        )
      }
      // Surface search/generation errors to the client
      return NextResponse.json(
        { error: err.message, recommendations: [] },
        { status: 502 }
      )
    }
    console.error('[POST /api/recommendations/generate]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
