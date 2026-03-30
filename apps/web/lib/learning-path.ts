import { db } from './db'
import { searchPapers, type SemanticScholarPaper } from './semantic-scholar'
import { searchArxivPapers, type ArxivSearchResult } from './arxiv'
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

// Unified candidate type for both Semantic Scholar and arXiv papers
interface UnifiedCandidate {
  id: string // paperId (SS) or arxivId (arXiv)
  source: 'ss' | 'arxiv'
  title: string
  year: number | null
  citationCount: number | null
  venue: string | null
  abstract: string | null
  ssPaper?: SemanticScholarPaper
  arxivPaper?: ArxivSearchResult
}

function buildPathPrompt(
  query: string,
  papers: UnifiedCandidate[]
): string {
  const paperList = papers
    .slice(0, 30)
    .map(
      (p, i) =>
        `[${i + 1}] ID: ${p.id}\nTitle: ${p.title}\nYear: ${p.year ?? 'N/A'}\nCitations: ${p.citationCount ?? 'N/A'}\nVenue: ${p.venue ?? 'N/A'}\nAbstract: ${(p.abstract ?? '').slice(0, 300)}`
    )
    .join('\n\n')

  return `You are a research mentor. A student wants to understand the research field "${query}".

Below are ${Math.min(papers.length, 30)} candidate papers from this field. Select 5-8 of the most important ones and arrange them into a structured learning path.

${paperList}

For each selected paper, assign:
- paperId: the exact ID string from the list above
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

// ─── arXiv Paper Upsert ──────────────────────────────────────────────────────

async function upsertArxivPaper(ap: ArxivSearchResult) {
  let paper = await db.paper.findUnique({ where: { arxivId: ap.arxivId } })
  if (paper) return paper

  return db.paper.create({
    data: {
      title: ap.title,
      authors: JSON.stringify(ap.authors),
      abstract: ap.abstract,
      url: ap.url,
      arxivId: ap.arxivId,
      publishedAt: ap.publishedAt ? new Date(ap.publishedAt) : null,
      year: ap.publishedAt ? new Date(ap.publishedAt).getFullYear() : null,
    },
  })
}

// ─── arXiv Free-Text Search ──────────────────────────────────────────────────

/**
 * Search arXiv using free-text query across title+abstract (no category required).
 * Better suited for research direction queries like "Video Inpainting".
 */
async function searchArxivByText(query: string, maxResults = 50): Promise<ArxivSearchResult[]> {
  const encoded = encodeURIComponent(query)
  const url =
    `https://export.arxiv.org/api/query` +
    `?search_query=ti:${encoded}+OR+abs:${encoded}` +
    `&sortBy=relevance&sortOrder=descending` +
    `&max_results=${maxResults}`

  const res = await fetch(url, {
    headers: { 'User-Agent': process.env.ARXIV_USER_AGENT ?? 'ScholarSip/0.1.0' },
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`arXiv search failed: ${res.status}`)

  const xml = await res.text()
  // Reuse the same XML parser from arxiv.ts via inline parsing
  const results: ArxivSearchResult[] = []
  const entryRe = /<entry>([\s\S]*?)<\/entry>/g
  let match: RegExpExecArray | null
  while ((match = entryRe.exec(xml)) !== null) {
    const entry = match[1]
    const idMatch = entry.match(/<id>.*\/abs\/([^<v]+)/)
    if (!idMatch) continue
    const arxivId = idMatch[1].trim()
    const title = (entry.match(/<title[^>]*>([\s\S]*?)<\/title>/))?.[1]?.replace(/\s+/g, ' ').trim() ?? ''
    const abstract = (entry.match(/<summary[^>]*>([\s\S]*?)<\/summary>/))?.[1]?.replace(/\s+/g, ' ').trim() ?? ''
    const publishedRaw = (entry.match(/<published>([\s\S]*?)<\/published>/))?.[1]?.trim() ?? ''
    const authors: string[] = []
    const authorRe = /<author>\s*<name>([\s\S]*?)<\/name>/g
    let am: RegExpExecArray | null
    while ((am = authorRe.exec(entry)) !== null) authors.push(am[1].trim())
    if (title && abstract) {
      results.push({ arxivId, title, authors, abstract, url: `https://arxiv.org/abs/${arxivId}`, publishedAt: publishedRaw || null })
    }
  }
  return results
}

// ─── Generate Learning Path ───────────────────────────────────────────────────

export async function generateLearningPath(
  userId: string,
  query: string,
  config: AiConfig
): Promise<LearningPathFull> {
  // 1. Try Semantic Scholar first, fall back to arXiv
  let unified: UnifiedCandidate[] = []

  try {
    const ssCandidates = await searchPapers({ query, limit: 50 })
    unified = ssCandidates.map((p) => ({
      id: p.paperId,
      source: 'ss' as const,
      title: p.title,
      year: p.year,
      citationCount: p.citationCount,
      venue: p.venue,
      abstract: p.abstract,
      ssPaper: p,
    }))
  } catch {
    // Semantic Scholar failed (likely 429), fall back to arXiv
  }

  if (unified.length === 0) {
    // arXiv fallback: free-text search across all fields, no category constraint
    try {
      const arxivResults = await searchArxivByText(query, 50)
      unified = arxivResults.map((p) => ({
        id: p.arxivId,
        source: 'arxiv' as const,
        title: p.title,
        year: p.publishedAt ? new Date(p.publishedAt).getFullYear() : null,
        citationCount: null,
        venue: null,
        abstract: p.abstract,
        arxivPaper: p,
      }))
    } catch {
      // Both sources failed
    }
  }

  if (unified.length === 0) {
    throw new Error('未找到相关论文，请尝试更换关键词或稍后重试')
  }

  // Sort by citation count (SS papers first since they have citations)
  unified.sort((a, b) => (b.citationCount ?? 0) - (a.citationCount ?? 0))

  // 2. Ask AI to select and arrange papers
  const prompt = buildPathPrompt(query, unified)
  const aiResult = await callAiForPath(prompt, config)

  // 3. Match AI picks with actual candidates
  const candidateMap = new Map(unified.map((c) => [c.id, c]))

  const validPicks: { aiPick: AiPathResult['papers'][0]; candidate: UnifiedCandidate }[] = []
  for (const pick of aiResult.papers) {
    const candidate = candidateMap.get(pick.paperId)
    if (candidate) {
      validPicks.push({ aiPick: pick, candidate })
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

  for (const { aiPick, candidate } of validPicks) {
    const paper = candidate.source === 'ss' && candidate.ssPaper
      ? await upsertPaper(candidate.ssPaper)
      : await upsertArxivPaper(candidate.arxivPaper!)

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
