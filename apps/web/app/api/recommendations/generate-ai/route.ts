import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { db } from '@/lib/db'
import { rateLimit } from '@/lib/rate-limit'
import { searchArxivPapers, type ArxivSearchResult } from '@/lib/arxiv'
import { pickBestPaper, type AiConfig, type AiProvider, type AiPickResult } from '@/lib/ai-recommender'
import type { RecommendationFull } from '@/lib/recommendations'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const VALID_PROVIDERS = new Set<string>(['openai', 'anthropic', 'gemini', 'custom'])

function todayUtcStart(): Date {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  return d
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const userId = session.user.id

  const rl = rateLimit(`generate-ai:${userId}`, 5, 3_600_000)
  if (!rl.success) {
    return NextResponse.json(
      { error: '请求过于频繁，请稍后再试', code: 'RATE_LIMITED' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
    )
  }

  let body: { provider?: unknown; apiKey?: unknown; model?: unknown; baseUrl?: unknown }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const { provider, apiKey, model, baseUrl } = body
  if (typeof provider !== 'string' || !VALID_PROVIDERS.has(provider)) {
    return NextResponse.json({ error: 'Invalid provider' }, { status: 400 })
  }
  if (typeof apiKey !== 'string' || apiKey.trim() === '') {
    return NextResponse.json({ error: 'apiKey is required' }, { status: 400 })
  }

  const aiConfig: AiConfig = {
    provider: provider as AiProvider,
    apiKey: apiKey.trim(),
    model: typeof model === 'string' && model.trim() ? model.trim() : undefined,
    baseUrl: typeof baseUrl === 'string' && baseUrl.trim() ? baseUrl.trim() : undefined,
  }

  const topics = await db.topic.findMany({ where: { userId } })
  if (topics.length === 0) {
    return NextResponse.json({ error: '请先在设置中添加关注领域', code: 'NO_TOPICS' }, { status: 400 })
  }

  const results: RecommendationFull[] = []

  for (let i = 0; i < topics.length; i++) {
    const topic = topics[i]

    const alreadyToday = await db.recommendation.findFirst({
      where: { userId, topicId: topic.id, recommendedAt: { gte: todayUtcStart() } },
    })
    if (alreadyToday) continue

    // Respect arXiv rate limit between topics
    if (i > 0) {
      await new Promise((r) => setTimeout(r, 3000))
    }

    let candidates: ArxivSearchResult[]
    try {
      candidates = await searchArxivPapers(topic.arxivCategory, topic.keywords as string[], 20)
      // Short/uncommon keywords may return nothing — fall back to category-only
      if (candidates.length === 0) {
        candidates = await searchArxivPapers(topic.arxivCategory, [], 20)
      }
    } catch (err) {
      console.error(
        `[generate-ai] arXiv search failed for topic ${topic.id}:`,
        err instanceof Error ? err.message : String(err)
      )
      continue
    }

    if (candidates.length === 0) continue

    let picked: AiPickResult
    try {
      picked = await pickBestPaper(
        topic.name,
        topic.arxivCategory,
        topic.keywords as string[],
        candidates,
        aiConfig
      )
    } catch (err) {
      console.error(
        `[generate-ai] AI pick failed for topic ${topic.id}:`,
        err instanceof Error ? err.message : String(err)
      )
      continue
    }

    let paper = await db.paper.findUnique({ where: { arxivId: picked.arxivId } })
    if (!paper) {
      const meta = candidates.find((c) => c.arxivId === picked.arxivId)
      if (!meta) continue
      paper = await db.paper.create({
        data: {
          title: meta.title,
          authors: JSON.stringify(meta.authors),
          abstract: meta.abstract,
          url: meta.url,
          arxivId: meta.arxivId,
          publishedAt: meta.publishedAt ? new Date(meta.publishedAt) : null,
        },
      })
    }

    let rec
    try {
      rec = await db.recommendation.create({
        data: {
          userId,
          paperId: paper.id,
          topicId: topic.id,
          score: 1.0,
          aiReasoning: picked.reasoning,
        },
        include: { paper: true, topic: true },
      })
    } catch (err) {
      // Another concurrent request created this recommendation — skip silently
      if (err instanceof Error && err.message.includes('Unique constraint')) continue
      console.error(`[generate-ai] Failed to save recommendation for topic ${topic.id}:`, err instanceof Error ? err.message : String(err))
      continue
    }
    results.push(rec)
  }

  return NextResponse.json({ recommendations: results })
}
