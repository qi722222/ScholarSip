import { db } from './db'
import { createUserPaper } from './papers'
import {
  searchFoundationalPapers,
  searchCuttingEdgePapers,
  searchTransitionalPapers,
  type SemanticScholarPaper,
} from './semantic-scholar'

// ─── Types ────────────────────────────────────────────────────────────────────

const _findRecommendation = () =>
  db.recommendation.findFirst({ include: { paper: true, topic: true } })
export type RecommendationFull = NonNullable<Awaited<ReturnType<typeof _findRecommendation>>>

export type PaperType = 'foundational' | 'cutting_edge' | 'transitional'

const PAPER_TYPE_LABELS: Record<PaperType, string> = {
  foundational: '经典基石',
  cutting_edge: '前沿顶会',
  transitional: '中间过渡',
}

export { PAPER_TYPE_LABELS }

// ─── Helpers ─────────────────────────────────────────────────────────────────

function todayUtcStart(): Date {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  return d
}

function buildSearchQuery(topicName: string, keywords: string[]): string {
  const parts = [topicName, ...keywords]
  return parts.join(' ')
}

// ─── Queries ─────────────────────────────────────────────────────────────────

export async function getTodayRecommendations(userId: string): Promise<RecommendationFull[]> {
  return db.recommendation.findMany({
    where: {
      userId,
      dismissed: false,
      recommendedAt: { gte: todayUtcStart() },
    },
    include: { paper: true, topic: true },
    orderBy: [{ topic: { createdAt: 'asc' } }, { score: 'desc' }],
  })
}

/** Get the latest batch of recommendations for a specific topic. */
export async function getLatestTopicRecommendations(
  userId: string,
  topicId: string
): Promise<RecommendationFull[]> {
  return db.recommendation.findMany({
    where: {
      userId,
      topicId,
      dismissed: false,
      recommendedAt: { gte: todayUtcStart() },
    },
    include: { paper: true, topic: true },
    orderBy: { recommendedAt: 'desc' },
    take: 3,
  })
}

// ─── Dedup ────────────────────────────────────────────────────────────────────

/** Get all paper IDs the user has already saved or been recommended today. */
async function getExcludedPaperIds(userId: string, topicId: string): Promise<Set<string>> {
  const [userPapers, todayRecs] = await Promise.all([
    // All papers in user's library
    db.userPaper.findMany({
      where: { userId },
      select: { paper: { select: { semanticScholarId: true, arxivId: true } } },
    }),
    // All recommendations for this topic today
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

function isExcluded(paper: SemanticScholarPaper, excludedIds: Set<string>): boolean {
  if (excludedIds.has(paper.paperId)) return true
  if (paper.externalIds?.ArXiv && excludedIds.has(paper.externalIds.ArXiv)) return true
  return false
}

// ─── Paper Upsert ─────────────────────────────────────────────────────────────

async function upsertPaper(sp: SemanticScholarPaper) {
  // Try to find existing paper by semanticScholarId or arxivId
  let paper = await db.paper.findUnique({ where: { semanticScholarId: sp.paperId } })
  if (!paper && sp.externalIds?.ArXiv) {
    paper = await db.paper.findUnique({ where: { arxivId: sp.externalIds.ArXiv } })
  }

  if (paper) {
    // Update with Semantic Scholar data if missing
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

// ─── Generation ───────────────────────────────────────────────────────────────

/**
 * Generate 3 recommendations (foundational, cutting_edge, transitional) for a single topic.
 * Each call returns fresh results, deduped against user's library and today's prior recommendations.
 *
 * Throws 'NO_TOPICS' if topicId not found for the user.
 */
export async function generateRecommendations(
  userId: string,
  topicId: string
): Promise<RecommendationFull[]> {
  const topic = await db.topic.findFirst({ where: { id: topicId, userId } })
  if (!topic) throw new Error('NO_TOPICS')

  const excludedIds = await getExcludedPaperIds(userId, topicId)
  const query = buildSearchQuery(topic.name, topic.keywords as string[])
  const currentYear = new Date().getFullYear()

  const results: RecommendationFull[] = []
  const errors: string[] = []

  // Search sequentially to avoid Semantic Scholar rate limits (no API key = 100 req/5min)
  let foundationalCandidates: SemanticScholarPaper[] = []
  let cuttingEdgeCandidates: SemanticScholarPaper[] = []
  let transitionalCandidates: SemanticScholarPaper[] = []

  try {
    foundationalCandidates = await searchFoundationalPapers(query, currentYear)
  } catch (err) {
    errors.push(`经典基石搜索失败: ${err instanceof Error ? err.message : String(err)}`)
  }

  await new Promise((r) => setTimeout(r, 1500))

  try {
    cuttingEdgeCandidates = await searchCuttingEdgePapers(query, topic.arxivCategory, currentYear)
  } catch (err) {
    errors.push(`前沿顶会搜索失败: ${err instanceof Error ? err.message : String(err)}`)
  }

  await new Promise((r) => setTimeout(r, 1500))

  try {
    transitionalCandidates = await searchTransitionalPapers(query, currentYear)
  } catch (err) {
    errors.push(`中间过渡搜索失败: ${err instanceof Error ? err.message : String(err)}`)
  }

  const typeSearches: { type: PaperType; candidates: SemanticScholarPaper[] }[] = [
    { type: 'foundational', candidates: foundationalCandidates },
    { type: 'cutting_edge', candidates: cuttingEdgeCandidates },
    { type: 'transitional', candidates: transitionalCandidates },
  ]

  for (const { type, candidates } of typeSearches) {
    // Find the first candidate not in excluded set
    const picked = candidates.find((c) => !isExcluded(c, excludedIds))
    if (!picked) {
      errors.push(`${PAPER_TYPE_LABELS[type]}：未找到符合条件的论文`)
      continue
    }

    try {
      const paper = await upsertPaper(picked)

      // Add to excluded set to avoid duplicate across types
      excludedIds.add(picked.paperId)
      if (picked.externalIds?.ArXiv) excludedIds.add(picked.externalIds.ArXiv)

      const rec = await db.recommendation.create({
        data: {
          userId,
          paperId: paper.id,
          topicId: topic.id,
          score: Math.min((picked.citationCount ?? 0) / 1000, 1.0),
          paperType: type,
        },
        include: { paper: true, topic: true },
      })
      results.push(rec)
    } catch (err) {
      if (err instanceof Error && err.message.includes('Unique constraint')) continue
      errors.push(`${PAPER_TYPE_LABELS[type]}保存失败: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  if (results.length === 0 && errors.length > 0) {
    throw new Error(errors.join('; '))
  }

  return results
}

// ─── Actions ─────────────────────────────────────────────────────────────────

/** Add the recommended paper to the user's reading library. */
export async function addRecommendedPaper(
  recId: string,
  userId: string
): Promise<{ userPaperId: string }> {
  const rec = await db.recommendation.findFirst({
    where: { id: recId, userId },
    include: { paper: true },
  })
  if (!rec) throw new Error('Not found')

  const userPaper = await createUserPaper(userId, {
    title: rec.paper.title,
    authors: rec.paper.authors,
    abstract: rec.paper.abstract,
    url: rec.paper.url,
    arxivId: rec.paper.arxivId,
    publishedAt: rec.paper.publishedAt?.toISOString() ?? null,
    status: 'WANT_READ',
    tags: [],
  })

  // Mark the recommendation as read
  await db.recommendation.update({ where: { id: recId }, data: { isRead: true } })

  return { userPaperId: userPaper.id }
}

/** Dismiss a recommendation so it no longer appears today. */
export async function dismissRecommendation(recId: string, userId: string): Promise<void> {
  const rec = await db.recommendation.findFirst({ where: { id: recId, userId } })
  if (!rec) throw new Error('Not found')
  await db.recommendation.update({ where: { id: recId }, data: { dismissed: true } })
}
