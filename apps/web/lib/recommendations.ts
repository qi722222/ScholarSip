import { db } from './db'
import { createUserPaper } from './papers'

// ─── Types ────────────────────────────────────────────────────────────────────

// Derive types from the extended client so array fields (paper.authors,
// topic.keywords) are already typed as string[].
const _findRecommendation = () =>
  db.recommendation.findFirst({ include: { paper: true, topic: true } })
export type RecommendationFull = NonNullable<Awaited<ReturnType<typeof _findRecommendation>>>

// ─── Helpers ─────────────────────────────────────────────────────────────────

function todayUtcStart(): Date {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  return d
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

// ─── Generation ───────────────────────────────────────────────────────────────

interface ServicePaper {
  arxiv_id: string
  title: string
  authors: string[]
  abstract: string
  url: string
  published_at: string | null
  score: number
}

/**
 * Calls the Python recommender service for each of the user's topics (1 paper
 * per topic), persists the results and returns the new Recommendation rows.
 *
 * Throws 'NO_TOPICS' when the user has no topics configured, and
 * 'SERVICE_UNAVAILABLE' when the recommender URL is not set.
 */
export async function generateRecommendations(userId: string): Promise<RecommendationFull[]> {
  const topics = await db.topic.findMany({ where: { userId } })
  if (topics.length === 0) throw new Error('NO_TOPICS')

  const serviceUrl = process.env.RECOMMENDER_SERVICE_URL
  if (!serviceUrl) throw new Error('SERVICE_UNAVAILABLE')

  const apiKey = process.env.RECOMMENDER_API_KEY ?? ''
  const results: RecommendationFull[] = []

  for (const topic of topics) {
    let papers: ServicePaper[] = []

    try {
      const res = await fetch(`${serviceUrl}/recommend`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          user_id: userId,
          topics: [
            {
              name: topic.name,
              arxiv_category: topic.arxivCategory,
              keywords: topic.keywords,
            },
          ],
          top_k: 1,
        }),
        signal: AbortSignal.timeout(30_000),
      })

      if (!res.ok) {
        console.error(`[recommendations] service ${res.status} for topic ${topic.id}`)
        continue
      }

      const data = (await res.json()) as { papers: ServicePaper[] }
      papers = data.papers ?? []
    } catch (err) {
      console.error(`[recommendations] fetch failed for topic ${topic.id}:`, err)
      continue
    }

    for (const p of papers) {
      // Reuse an existing Paper row when possible
      let paper = p.arxiv_id
        ? await db.paper.findUnique({ where: { arxivId: p.arxiv_id } })
        : null

      if (!paper) {
        paper = await db.paper.create({
          data: {
            title: p.title,
            authors: JSON.stringify(p.authors),
            abstract: p.abstract,
            url: p.url,
            arxivId: p.arxiv_id || null,
            publishedAt: p.published_at ? new Date(p.published_at) : null,
          },
        })
      }

      // Skip duplicates already generated today for this topic
      const existing = await db.recommendation.findFirst({
        where: {
          userId,
          paperId: paper.id,
          topicId: topic.id,
          recommendedAt: { gte: todayUtcStart() },
        },
      })
      if (existing) continue

      const rec = await db.recommendation.create({
        data: { userId, paperId: paper.id, topicId: topic.id, score: p.score },
        include: { paper: true, topic: true },
      })
      results.push(rec)
    }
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
