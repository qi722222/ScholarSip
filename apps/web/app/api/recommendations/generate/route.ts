import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { generateRecommendations, getTodayRecommendations } from '@/lib/recommendations'
import { rateLimit } from '@/lib/rate-limit'

export async function POST() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // 5 requests per hour per user (recommendations are expensive to generate)
  const rl = rateLimit(`generate-recommendations:${session.user.id}`, 5, 3_600_000)
  if (!rl.success) {
    return NextResponse.json(
      { error: '请求过于频繁，请稍后再试', code: 'RATE_LIMITED' },
      {
        status: 429,
        headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) },
      }
    )
  }

  try {
    await generateRecommendations(session.user.id)
    // Return the full today's set (may include previously generated ones)
    const recommendations = await getTodayRecommendations(session.user.id)
    return NextResponse.json({ recommendations })
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'NO_TOPICS') {
        return NextResponse.json(
          { error: '请先在设置中添加关注领域', code: 'NO_TOPICS' },
          { status: 400 }
        )
      }
      if (err.message === 'SERVICE_UNAVAILABLE') {
        return NextResponse.json(
          { error: '推荐服务暂未配置', code: 'SERVICE_UNAVAILABLE' },
          { status: 503 }
        )
      }
    }
    console.error('[POST /api/recommendations/generate]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
