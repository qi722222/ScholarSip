import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { db } from '@/lib/db'
import { rateLimit } from '@/lib/rate-limit'
import {
  searchFoundationalPapers,
  searchCuttingEdgePapers,
  searchTransitionalPapers,
  type SemanticScholarPaper,
} from '@/lib/semantic-scholar'
import { type AiConfig, type AiProvider } from '@/lib/ai-recommender'
import type { RecommendationFull, PaperType } from '@/lib/recommendations'
import { PAPER_TYPE_LABELS } from '@/lib/recommendations'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const VALID_PROVIDERS = new Set<string>(['openai', 'anthropic', 'gemini', 'custom'])

function todayUtcStart(): Date {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  return d
}

// ─── AI Pick for Semantic Scholar papers ─────────────────────────────────────

interface AiPickFromSSResult {
  paperId: string
  reasoning: string
}

const DEFAULT_MODELS: Record<AiProvider, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-haiku-4-5-20251001',
  gemini: 'gemini-2.0-flash',
  custom: '',
}

function buildSSPrompt(
  topicName: string,
  paperType: PaperType,
  papers: SemanticScholarPaper[]
): string {
  const typeDesc: Record<PaperType, string> = {
    foundational: 'a foundational/classic paper that is widely cited and serves as a cornerstone of the field',
    cutting_edge: 'a cutting-edge paper from a top venue that presents novel research directions',
    transitional: 'a transitional paper (2-5 years old) that bridges foundational work with recent advances',
  }

  const paperList = papers
    .slice(0, 15)
    .map(
      (p, i) =>
        `[${i + 1}] ID: ${p.paperId}\nTitle: ${p.title}\nYear: ${p.year ?? 'N/A'}\nCitations: ${p.citationCount ?? 0}\nVenue: ${p.venue ?? 'N/A'}\nAbstract: ${(p.abstract ?? '').slice(0, 250)}`
    )
    .join('\n\n')

  return `You are a research assistant. Pick ${typeDesc[paperType]} for the topic "${topicName}".

Below are ${Math.min(papers.length, 15)} candidate papers. Pick the single best one.

${paperList}

Respond with ONLY valid JSON (no markdown):
{"paperId": "<the chosen paper's ID>", "reasoning": "<one sentence in Chinese explaining why>"}`
}

async function aiPickFromCandidates(
  topicName: string,
  paperType: PaperType,
  candidates: SemanticScholarPaper[],
  config: AiConfig
): Promise<AiPickFromSSResult> {
  if (candidates.length === 0) throw new Error('No candidates')
  const prompt = buildSSPrompt(topicName, paperType, candidates)
  const model = config.model || DEFAULT_MODELS[config.provider]

  let text = ''
  switch (config.provider) {
    case 'openai':
    case 'custom': {
      const { default: OpenAI } = await import('openai')
      const client = new OpenAI({
        apiKey: config.apiKey,
        ...(config.baseUrl ? { baseURL: config.baseUrl } : {}),
      })
      const res = await client.chat.completions.create({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
        max_tokens: 200,
      })
      text = res.choices[0]?.message?.content ?? ''
      break
    }
    case 'anthropic': {
      const Anthropic = (await import('@anthropic-ai/sdk')).default
      const client = new Anthropic({ apiKey: config.apiKey })
      const res = await client.messages.create({
        model,
        max_tokens: 200,
        messages: [{ role: 'user', content: prompt }],
      })
      const block = res.content[0]
      text = block.type === 'text' ? block.text : ''
      break
    }
    case 'gemini': {
      const { GoogleGenerativeAI } = await import('@google/generative-ai')
      const client = new GoogleGenerativeAI(config.apiKey)
      const genModel = client.getGenerativeModel({ model })
      const result = await genModel.generateContent(prompt)
      text = result.response.text()
      break
    }
  }

  const cleaned = text.replace(/```json\n?|\n?```/g, '').trim()
  const parsed = JSON.parse(cleaned) as { paperId: unknown; reasoning: unknown }
  if (typeof parsed.paperId !== 'string' || typeof parsed.reasoning !== 'string') {
    throw new Error('Invalid AI response shape')
  }
  return { paperId: parsed.paperId, reasoning: parsed.reasoning }
}

// ─── Dedup helpers ───────────────────────────────────────────────────────────

async function getExcludedIds(userId: string, topicId: string): Promise<Set<string>> {
  const [userPapers, todayRecs] = await Promise.all([
    db.userPaper.findMany({
      where: { userId },
      select: { paper: { select: { semanticScholarId: true, arxivId: true } } },
    }),
    db.recommendation.findMany({
      where: { userId, topicId, recommendedAt: { gte: todayUtcStart() } },
      select: { paper: { select: { semanticScholarId: true, arxivId: true } } },
    }),
  ])
  const ids = new Set<string>()
  for (const up of userPapers) {
    if (up.paper.semanticScholarId) ids.add(up.paper.semanticScholarId)
    if (up.paper.arxivId) ids.add(up.paper.arxivId)
  }
  for (const r of todayRecs) {
    if (r.paper.semanticScholarId) ids.add(r.paper.semanticScholarId)
    if (r.paper.arxivId) ids.add(r.paper.arxivId)
  }
  return ids
}

function filterExcluded(papers: SemanticScholarPaper[], excluded: Set<string>): SemanticScholarPaper[] {
  return papers.filter((p) => {
    if (excluded.has(p.paperId)) return false
    if (p.externalIds?.ArXiv && excluded.has(p.externalIds.ArXiv)) return false
    return true
  })
}

// ─── Upsert paper ────────────────────────────────────────────────────────────

async function upsertPaper(sp: SemanticScholarPaper) {
  let paper = await db.paper.findUnique({ where: { semanticScholarId: sp.paperId } })
  if (!paper && sp.externalIds?.ArXiv) {
    paper = await db.paper.findUnique({ where: { arxivId: sp.externalIds.ArXiv } })
  }
  if (paper) {
    if (!paper.semanticScholarId || !paper.citationCount) {
      paper = await db.paper.update({
        where: { id: paper.id },
        data: { semanticScholarId: sp.paperId, year: sp.year, citationCount: sp.citationCount, venue: sp.venue },
      })
    }
    return paper
  }
  return db.paper.create({
    data: {
      title: sp.title,
      authors: JSON.stringify(sp.authors.map((a) => a.name)),
      abstract: sp.abstract ?? '',
      url: sp.url,
      arxivId: sp.externalIds?.ArXiv ?? null,
      semanticScholarId: sp.paperId,
      publishedAt: sp.publicationDate ? new Date(sp.publicationDate) : null,
      year: sp.year,
      citationCount: sp.citationCount,
      venue: sp.venue,
    },
  })
}

// ─── Main handler ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const userId = session.user.id

  const rl = rateLimit(`generate-ai:${userId}`, 30, 3_600_000)
  if (!rl.success) {
    return NextResponse.json(
      { error: '请求过于频繁，请稍后再试', code: 'RATE_LIMITED' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
    )
  }

  let body: { topicId?: unknown; provider?: unknown; apiKey?: unknown; model?: unknown; baseUrl?: unknown }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const { topicId, provider, apiKey, model, baseUrl } = body

  if (typeof topicId !== 'string' || !topicId.trim()) {
    return NextResponse.json({ error: '请选择一个关注领域', code: 'NO_TOPIC_ID' }, { status: 400 })
  }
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

  const DEFAULT_TOPIC_DEF = {
    name: 'Deep Learning & AI',
    arxivCategory: 'cs.LG',
    keywords: ['deep learning', 'machine learning', 'neural network'],
  }
  const isDefault = topicId === 'DEFAULT'

  let dbTopic
  if (isDefault) {
    dbTopic = await db.topic.findFirst({
      where: { userId, name: DEFAULT_TOPIC_DEF.name, arxivCategory: DEFAULT_TOPIC_DEF.arxivCategory },
    })
    if (!dbTopic) {
      dbTopic = await db.topic.create({
        data: {
          userId,
          name: DEFAULT_TOPIC_DEF.name,
          arxivCategory: DEFAULT_TOPIC_DEF.arxivCategory,
          keywords: JSON.stringify(DEFAULT_TOPIC_DEF.keywords),
        },
      })
    }
  } else {
    dbTopic = await db.topic.findFirst({ where: { id: topicId, userId } })
  }
  if (!dbTopic) {
    return NextResponse.json({ error: '关注领域不存在', code: 'NO_TOPICS' }, { status: 400 })
  }

  const topicKeywords = isDefault ? DEFAULT_TOPIC_DEF.keywords : (dbTopic.keywords as string[])
  const topicCategory = isDefault ? DEFAULT_TOPIC_DEF.arxivCategory : dbTopic.arxivCategory

  const excludedIds = await getExcludedIds(userId, dbTopic.id)
  const query = `${dbTopic.name} ${topicKeywords.join(' ')}`
  const currentYear = new Date().getFullYear()

  const results: RecommendationFull[] = []
  const errors: string[] = []

  // Search sequentially to avoid Semantic Scholar rate limits
  let foundCandidates: SemanticScholarPaper[] = []
  let cuttingCandidates: SemanticScholarPaper[] = []
  let transCandidates: SemanticScholarPaper[] = []

  try {
    foundCandidates = await searchFoundationalPapers(query, currentYear)
  } catch (err) {
    errors.push(`经典基石搜索失败: ${err instanceof Error ? err.message : String(err)}`)
  }

  await new Promise((r) => setTimeout(r, 2000))

  try {
    cuttingCandidates = await searchCuttingEdgePapers(query, topicCategory, currentYear)
  } catch (err) {
    errors.push(`前沿顶会搜索失败: ${err instanceof Error ? err.message : String(err)}`)
  }

  await new Promise((r) => setTimeout(r, 2000))

  try {
    transCandidates = await searchTransitionalPapers(query, currentYear)
  } catch (err) {
    errors.push(`中间过渡搜索失败: ${err instanceof Error ? err.message : String(err)}`)
  }

  const typeSearches: { type: PaperType; candidates: SemanticScholarPaper[] }[] = [
    { type: 'foundational', candidates: filterExcluded(foundCandidates, excludedIds) },
    { type: 'cutting_edge', candidates: filterExcluded(cuttingCandidates, excludedIds) },
    { type: 'transitional', candidates: filterExcluded(transCandidates, excludedIds) },
  ]

  for (const { type, candidates } of typeSearches) {
    if (candidates.length === 0) {
      errors.push(`${PAPER_TYPE_LABELS[type]}：未找到候选论文`)
      continue
    }

    let pickedPaper: SemanticScholarPaper | undefined
    let reasoning = ''

    // Try AI pick, fall back to first candidate
    try {
      const aiResult = await aiPickFromCandidates(dbTopic.name, type, candidates, aiConfig)
      pickedPaper = candidates.find((c) => c.paperId === aiResult.paperId)
      reasoning = aiResult.reasoning
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error(`[generate-ai] AI pick failed for ${type}:`, msg)
      // Fall back to first candidate (already sorted by relevance)
    }

    if (!pickedPaper) {
      pickedPaper = candidates[0]
    }

    try {
      const paper = await upsertPaper(pickedPaper)
      excludedIds.add(pickedPaper.paperId)
      if (pickedPaper.externalIds?.ArXiv) excludedIds.add(pickedPaper.externalIds.ArXiv)

      const rec = await db.recommendation.create({
        data: {
          userId,
          paperId: paper.id,
          topicId: dbTopic.id,
          score: Math.min((pickedPaper.citationCount ?? 0) / 1000, 1.0),
          paperType: type,
          aiReasoning: reasoning || null,
        },
        include: { paper: true, topic: true },
      })
      results.push(rec)
    } catch (err) {
      if (err instanceof Error && err.message.includes('Unique constraint')) continue
      const msg = err instanceof Error ? err.message : String(err)
      errors.push(`${PAPER_TYPE_LABELS[type]}保存失败: ${msg}`)
    }
  }

  if (results.length === 0 && errors.length > 0) {
    return NextResponse.json(
      { error: errors.join('; '), recommendations: [], errors },
      { status: 502 }
    )
  }

  return NextResponse.json({ recommendations: results })
}
