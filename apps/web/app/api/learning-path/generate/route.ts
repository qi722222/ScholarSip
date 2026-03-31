import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { rateLimit } from '@/lib/rate-limit'
import { generateLearningPath } from '@/lib/learning-path'
import type { AiProvider, AiConfig } from '@/lib/ai-recommender'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const VALID_PROVIDERS = new Set<string>(['openai', 'anthropic', 'gemini', 'custom'])

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const userId = session.user.id

  const rl = rateLimit(`learning-path:${userId}`, 10, 3_600_000)
  if (!rl.success) {
    return NextResponse.json(
      { error: '请求过于频繁，请稍后再试' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
    )
  }

  let body: { query?: unknown; provider?: unknown; apiKey?: unknown; model?: unknown; baseUrl?: unknown }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const { query, provider, apiKey, model, baseUrl } = body

  if (typeof query !== 'string' || !query.trim()) {
    return NextResponse.json({ error: '请输入研究方向' }, { status: 400 })
  }
  if (query.trim().length > 200) {
    return NextResponse.json({ error: '研究方向描述过长，请精简到 200 字以内' }, { status: 400 })
  }
  if (typeof provider !== 'string' || !VALID_PROVIDERS.has(provider)) {
    return NextResponse.json({ error: '请先配置 AI 设置' }, { status: 400 })
  }
  if (typeof apiKey !== 'string' || !apiKey.trim()) {
    return NextResponse.json({ error: '请先在 AI 设置中填写 API Key' }, { status: 400 })
  }

  const aiConfig: AiConfig = {
    provider: provider as AiProvider,
    apiKey: apiKey.trim(),
    model: typeof model === 'string' && model.trim() ? model.trim() : undefined,
    baseUrl: typeof baseUrl === 'string' && baseUrl.trim() ? baseUrl.trim() : undefined,
  }

  try {
    const path = await generateLearningPath(userId, query.trim(), aiConfig)
    return NextResponse.json({ learningPath: path })
  } catch (err) {
    const msg = err instanceof Error ? err.message : '生成失败，请稍后重试'
    console.error('[learning-path/generate]', msg)
    return NextResponse.json({ error: msg }, { status: 502 })
  }
}
