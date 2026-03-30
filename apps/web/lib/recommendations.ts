import { db } from './db'
import { createUserPaper } from './papers'
import {
  searchFoundationalPapers,
  searchCuttingEdgePapers,
  searchTransitionalPapers,
  type SemanticScholarPaper,
} from './semantic-scholar'
import { searchArxivPapers, type ArxivSearchResult } from './arxiv'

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

// ─── arXiv Fallback ──────────────────────────────────────────────────────────

function arxivPaperType(publishedAt: string | null, currentYear: number): PaperType {
  if (!publishedAt) return 'transitional'
  const year = new Date(publishedAt).getFullYear()
  if (year <= currentYear - 5) return 'foundational'
  if (year >= currentYear - 2) return 'cutting_edge'
  return 'transitional'
}

/**
 * arXiv fallback: one search call, distribute results into 3 types by year.
 * Used when Semantic Scholar is rate-limited.
 */
async function generateFromArxiv(
  userId: string,
  topicId: string,
  arxivCategory: string,
  keywords: string[],
  excludedIds: Set<string>,
  currentYear: number
): Promise<RecommendationFull[]> {
  let candidates: ArxivSearchResult[] = []
  try {
    candidates = await searchArxivPapers(arxivCategory, keywords, 50)
    if (candidates.length === 0) {
      candidates = await searchArxivPapers(arxivCategory, [], 50)
    }
  } catch {
    return []
  }

  // Group by type based on publication year
  const byType: Record<PaperType, ArxivSearchResult[]> = {
    foundational: [],
    cutting_edge: [],
    transitional: [],
  }
  for (const c of candidates) {
    byType[arxivPaperType(c.publishedAt, currentYear)].push(c)
  }

  // If a type has no papers, redistribute from others
  const order: PaperType[] = ['foundational', 'cutting_edge', 'transitional']
  const results: RecommendationFull[] = []

  for (const type of order) {
    // Try this type first, then fall back to any remaining candidate
    const pool = byType[type].length > 0 ? byType[type] : candidates
    const picked = pool.find((c) => !excludedIds.has(c.arxivId))
    if (!picked) continue

    try {
      let paper = await db.paper.findUnique({ where: { arxivId: picked.arxivId } })
      if (!paper) {
        paper = await db.paper.create({
          data: {
            title: picked.title,
            authors: JSON.stringify(picked.authors),
            abstract: picked.abstract,
            url: picked.url,
            arxivId: picked.arxivId,
            publishedAt: picked.publishedAt ? new Date(picked.publishedAt) : null,
            year: picked.publishedAt ? new Date(picked.publishedAt).getFullYear() : null,
          },
        })
      }
      excludedIds.add(picked.arxivId)
      if (paper.semanticScholarId) excludedIds.add(paper.semanticScholarId)

      const rec = await db.recommendation.create({
        data: { userId, paperId: paper.id, topicId, score: 0.5, paperType: type },
        include: { paper: true, topic: true },
      })
      results.push(rec)
    } catch (err) {
      if (err instanceof Error && err.message.includes('Unique constraint')) continue
    }
  }

  return results
}

// ─── Generation ───────────────────────────────────────────────────────────────

/**
 * Generate 3 recommendations (foundational, cutting_edge, transitional) for a single topic.
 * Each call returns fresh results, deduped against user's library and today's prior recommendations.
 *
 * Throws 'NO_TOPICS' if topicId not found for the user.
 */
// Default topic used when user has no topics configured
const DEFAULT_TOPIC = {
  id: 'DEFAULT',
  name: 'Deep Learning & AI',
  arxivCategory: 'cs.LG',
  keywords: ['deep learning', 'machine learning', 'neural network'],
}

export async function generateRecommendations(
  userId: string,
  topicId: string
): Promise<RecommendationFull[]> {
  // Support a special DEFAULT topic for users who haven't set up topics yet
  const isDefault = topicId === 'DEFAULT'
  let dbTopic
  if (isDefault) {
    // Find or create a system default topic for this user
    dbTopic = await db.topic.findFirst({
      where: { userId, name: DEFAULT_TOPIC.name, arxivCategory: DEFAULT_TOPIC.arxivCategory },
    })
    if (!dbTopic) {
      dbTopic = await db.topic.create({
        data: {
          userId,
          name: DEFAULT_TOPIC.name,
          arxivCategory: DEFAULT_TOPIC.arxivCategory,
          keywords: JSON.stringify(DEFAULT_TOPIC.keywords),
        },
      })
    }
  } else {
    dbTopic = await db.topic.findFirst({ where: { id: topicId, userId } })
  }
  if (!dbTopic) throw new Error('NO_TOPICS')

  const topic = isDefault
    ? { ...dbTopic, keywords: DEFAULT_TOPIC.keywords }
    : { ...dbTopic, keywords: dbTopic.keywords as string[] }

  const excludedIds = await getExcludedPaperIds(userId, dbTopic.id)
  const query = buildSearchQuery(topic.name, topic.keywords as string[])
  const currentYear = new Date().getFullYear()

  const results: RecommendationFull[] = []

  // ── Try Semantic Scholar first ──────────────────────────────────────────────
  let ssSucceeded = false
  let foundationalCandidates: SemanticScholarPaper[] = []
  let cuttingEdgeCandidates: SemanticScholarPaper[] = []
  let transitionalCandidates: SemanticScholarPaper[] = []

  try {
    foundationalCandidates = await searchFoundationalPapers(query, currentYear)
    await new Promise((r) => setTimeout(r, 2000))
    cuttingEdgeCandidates = await searchCuttingEdgePapers(query, topic.arxivCategory, currentYear)
    await new Promise((r) => setTimeout(r, 2000))
    transitionalCandidates = await searchTransitionalPapers(query, currentYear)
    ssSucceeded = true
  } catch {
    // Semantic Scholar failed (likely rate limit) — fall back to arXiv
  }

  if (ssSucceeded) {
    const typeSearches: { type: PaperType; candidates: SemanticScholarPaper[] }[] = [
      { type: 'foundational', candidates: foundationalCandidates },
      { type: 'cutting_edge', candidates: cuttingEdgeCandidates },
      { type: 'transitional', candidates: transitionalCandidates },
    ]

    for (const { type, candidates } of typeSearches) {
      const picked = candidates.find((c) => !isExcluded(c, excludedIds))
      if (!picked) continue

      try {
        const paper = await upsertPaper(picked)
        excludedIds.add(picked.paperId)
        if (picked.externalIds?.ArXiv) excludedIds.add(picked.externalIds.ArXiv)

        const rec = await db.recommendation.create({
          data: {
            userId,
            paperId: paper.id,
            topicId: dbTopic.id,
            score: Math.min((picked.citationCount ?? 0) / 1000, 1.0),
            paperType: type,
          },
          include: { paper: true, topic: true },
        })
        results.push(rec)
      } catch (err) {
        if (err instanceof Error && err.message.includes('Unique constraint')) continue
      }
    }
  }

  // ── arXiv fallback if Semantic Scholar failed or returned nothing ───────────
  if (results.length === 0) {
    const arxivResults = await generateFromArxiv(
      userId,
      dbTopic.id,
      topic.arxivCategory,
      topic.keywords as string[],
      excludedIds,
      currentYear
    )
    results.push(...arxivResults)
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
