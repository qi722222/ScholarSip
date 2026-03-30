import { db } from './db'
import { searchPapers, type SemanticScholarPaper } from './semantic-scholar'
import { type AiConfig, type AiProvider } from './ai-recommender'

// ─── Types ────────────────────────────────────────────────────────────────────

export type PaperRole = 'foundational' | 'breakthrough' | 'improvement' | 'sota'

export const ROLE_LABELS: Record<PaperRole, string> = {
  foundational: '奠基工作',
  breakthrough: '关键突破',
  improvement: '方法改进',
  sota: '当前 SOTA',
}

export interface LearningPathPaperItem {
  orderIndex: number
  role: PaperRole
  isCore: boolean
  reason: string
  paper: {
    id: string
    title: string
    authors: string[]
    abstract: string
    url: string
    year: number | null
    citationCount: number | null
    venue: string | null
  }
}

export interface LearningPathFull {
  id: string
  query: string
  summary: string
  createdAt: Date
  papers: LearningPathPaperItem[]
}

// ─── AI Prompt ────────────────────────────────────────────────────────────────

const DEFAULT_MODELS: Record<AiProvider, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-haiku-4-5-20251001',
  gemini: 'gemini-2.0-flash',
  custom: '',
}

interface AiPathResult {
  summary: string
  papers: {
    paperId: string
    orderIndex: number
    role: PaperRole
    isCore: boolean
    reason: string
  }[]
  readingOrder: number[]
}

function buildPathPrompt(
  query: string,
  papers: SemanticScholarPaper[]
): string {
  const paperList = papers
    .slice(0, 30)
    .map(
      (p, i) =>
        `[${i + 1}] ID: ${p.paperId}\nTitle: ${p.title}\nYear: ${p.year ?? 'N/A'}\nCitations: ${p.citationCount ?? 0}\nVenue: ${p.venue ?? 'N/A'}\nAbstract: ${(p.abstract ?? '').slice(0, 300)}`
    )
    .join('\n\n')

  return `You are a research mentor. A student wants to understand the research field "${query}".

Below are ${Math.min(papers.length, 30)} candidate papers from this field. Select 5-8 of the most important ones and arrange them into a structured learning path.

${paperList}

For each selected paper, assign:
- orderIndex: reading order position (1-based)
- role: one of "foundational" (field cornerstone), "breakthrough" (key innovation), "improvement" (method refinement), "sota" (current state-of-the-art)
- isCore: true if on the main reading track, false if extended reading
- reason: one sentence in Chinese explaining why to read this paper and what problem it solves

Also provide:
- summary: A 2-3 sentence overview in Chinese of how this field evolved
- readingOrder: the recommended reading sequence as an array of orderIndex values (core papers only)

Respond with ONLY valid JSON (no markdown):
{
  "summary": "...",
  "papers": [
    {"paperId": "...", "orderIndex": 1, "role": "foundational", "isCore": true, "reason": "..."},
    ...
  ],
  "readingOrder": [1, 3, 5, 7]
}`
}

async function callAiForPath(
  prompt: string,
  config: AiConfig
): Promise<AiPathResult> {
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
        max_tokens: 2000,
      })
      text = res.choices[0]?.message?.content ?? ''
      break
    }
    case 'anthropic': {
      const Anthropic = (await import('@anthropic-ai/sdk')).default
      const client = new Anthropic({ apiKey: config.apiKey })
      const res = await client.messages.create({
        model,
        max_tokens: 2000,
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
  const parsed = JSON.parse(cleaned) as AiPathResult
  if (!parsed.summary || !Array.isArray(parsed.papers)) {
    throw new Error('Invalid AI response for learning path')
  }
  return parsed
}

// ─── Upsert Paper ─────────────────────────────────────────────────────────────

async function upsertPaper(sp: SemanticScholarPaper) {
  let paper = await db.paper.findUnique({ where: { semanticScholarId: sp.paperId } })
  if (!paper && sp.externalIds?.ArXiv) {
    paper = await db.paper.findUnique({ where: { arxivId: sp.externalIds.ArXiv } })
  }
  if (paper) {
    if (!paper.semanticScholarId || !paper.citationCount) {
      paper = await db.paper.update({
        where: { id: paper.id },
        data: {
          semanticScholarId: sp.paperId,
          year: sp.year,
          citationCount: sp.citationCount,
          venue: sp.venue,
        },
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

// ─── Generate Learning Path ───────────────────────────────────────────────────

export async function generateLearningPath(
  userId: string,
  query: string,
  config: AiConfig
): Promise<LearningPathFull> {
  // 1. Search Semantic Scholar for papers in this field
  const candidates = await searchPapers({
    query,
    limit: 50,
  })

  if (candidates.length === 0) {
    throw new Error('未找到相关论文，请尝试更换关键词')
  }

  // Sort by citation count to give AI the best candidates
  candidates.sort((a, b) => (b.citationCount ?? 0) - (a.citationCount ?? 0))

  // 2. Ask AI to select and arrange papers
  const prompt = buildPathPrompt(query, candidates)
  const aiResult = await callAiForPath(prompt, config)

  // 3. Match AI picks with actual Semantic Scholar papers, upsert to DB
  const candidateMap = new Map(candidates.map((c) => [c.paperId, c]))
  const validPicks: { aiPick: AiPathResult['papers'][0]; ssPaper: SemanticScholarPaper }[] = []

  for (const pick of aiResult.papers) {
    const ssPaper = candidateMap.get(pick.paperId)
    if (ssPaper) {
      validPicks.push({ aiPick: pick, ssPaper })
    }
  }

  if (validPicks.length === 0) {
    throw new Error('AI 未能从候选论文中选择有效论文，请重试')
  }

  // 4. Create learning path in DB
  const learningPath = await db.learningPath.create({
    data: {
      userId,
      query,
      summary: aiResult.summary,
    },
  })

  // 5. Upsert papers and create path entries
  const pathPapers: LearningPathPaperItem[] = []

  for (const { aiPick, ssPaper } of validPicks) {
    const paper = await upsertPaper(ssPaper)
    await db.learningPathPaper.create({
      data: {
        learningPathId: learningPath.id,
        paperId: paper.id,
        orderIndex: aiPick.orderIndex,
        role: aiPick.role,
        isCore: aiPick.isCore,
        reason: aiPick.reason,
      },
    })
    pathPapers.push({
      orderIndex: aiPick.orderIndex,
      role: aiPick.role as PaperRole,
      isCore: aiPick.isCore,
      reason: aiPick.reason,
      paper: {
        id: paper.id,
        title: paper.title,
        authors: paper.authors,
        abstract: paper.abstract,
        url: paper.url,
        year: paper.year,
        citationCount: paper.citationCount,
        venue: paper.venue,
      },
    })
  }

  pathPapers.sort((a, b) => a.orderIndex - b.orderIndex)

  return {
    id: learningPath.id,
    query: learningPath.query,
    summary: learningPath.summary,
    createdAt: learningPath.createdAt,
    papers: pathPapers,
  }
}

// ─── Queries ──────────────────────────────────────────────────────────────────

export async function getUserLearningPaths(userId: string) {
  return db.learningPath.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      query: true,
      summary: true,
      createdAt: true,
      _count: { select: { papers: true } },
    },
  })
}

export async function getLearningPathById(
  pathId: string,
  userId: string
): Promise<LearningPathFull | null> {
  const path = await db.learningPath.findFirst({
    where: { id: pathId, userId },
    include: {
      papers: {
        include: { paper: true },
        orderBy: { orderIndex: 'asc' },
      },
    },
  })
  if (!path) return null

  return {
    id: path.id,
    query: path.query,
    summary: path.summary,
    createdAt: path.createdAt,
    papers: path.papers.map((lpp) => ({
      orderIndex: lpp.orderIndex,
      role: lpp.role as PaperRole,
      isCore: lpp.isCore,
      reason: lpp.reason,
      paper: {
        id: lpp.paper.id,
        title: lpp.paper.title,
        authors: lpp.paper.authors,
        abstract: lpp.paper.abstract,
        url: lpp.paper.url,
        year: lpp.paper.year,
        citationCount: lpp.paper.citationCount,
        venue: lpp.paper.venue,
      },
    })),
  }
}

export async function deleteLearningPath(pathId: string, userId: string): Promise<void> {
  const path = await db.learningPath.findFirst({ where: { id: pathId, userId } })
  if (!path) throw new Error('Not found')
  await db.learningPath.delete({ where: { id: pathId } })
}
