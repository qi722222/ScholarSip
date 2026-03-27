import { db } from './db'
import { createUserPaper } from './papers'
import { searchArxivPapers } from './arxiv'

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
 * Generates recommendations for each of the user's topics (1 paper per topic).
 * Uses the Python recommender service when RECOMMENDER_SERVICE_URL is set,
 * otherwise falls back to searching arXiv directly and picking the latest paper.
 *
 * Throws 'NO_TOPICS' when the user has no topics configured.
 */
export async function generateRecommendations(userId: string): Promise<RecommendationFull[]> {
  const topics = await db.topic.findMany({ where: { userId } })
  if (topics.length === 0) throw new Error('NO_TOPICS')

  const rawUrl = process.env.RECOMMENDER_SERVICE_URL ?? ''
  // Ignore localhost / empty URLs — those are local dev values that shouldn't reach production
  const serviceUrl = rawUrl && !rawUrl.includes('localhost') && !rawUrl.includes('127.0.0.1') ? rawUrl : ''
  const results: RecommendationFull[] = []

  for (let i = 0; i < topics.length; i++) {
    const topic = topics[i]

    // Skip if already have a recommendation for this topic today
    const alreadyToday = await db.recommendation.findMany({
      where: { userId, topicId: topic.id, recommendedAt: { gte: todayUtcStart() } },
      select: { paperId: true },
    })
    const alreadyPaperIds = new Set(alreadyToday.map((r) => r.paperId))

    if (serviceUrl) {
      // ── Python service path ──────────────────────────────────────────────
      const apiKey = process.env.RECOMMENDER_API_KEY ?? ''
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
            topics: [{ name: topic.name, arxiv_category: topic.arxivCategory, keywords: topic.keywords }],
            top_k: Math.min(alreadyToday.length + 5, 10),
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
        let paper = p.arxiv_id ? await db.paper.findUnique({ where: { arxivId: p.arxiv_id } }) : null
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
        if (alreadyPaperIds.has(paper.id)) continue
        const rec = await db.recommendation.create({
          data: { userId, paperId: paper.id, topicId: topic.id, score: p.score },
          include: { paper: true, topic: true },
        })
        results.push(rec)
        break
      }
    } else {
      // ── arXiv fallback (no Python service configured) ────────────────────
      if (i > 0) await new Promise((r) => setTimeout(r, 3000)) // respect rate limit

      let candidates
      try {
        // First try with keywords; if arXiv returns nothing (short/uncommon terms),
        // fall back to category-only so we always get results.
        candidates = await searchArxivPapers(topic.arxivCategory, topic.keywords as string[], 20)
        if (candidates.length === 0) {
          candidates = await searchArxivPapers(topic.arxivCategory, [], 20)
        }
      } catch (err) {
        console.error(`[recommendations] arXiv search failed for topic ${topic.id}:`, err instanceof Error ? err.message : String(err))
        continue
      }

      for (const c of candidates) {
        let paper = await db.paper.findUnique({ where: { arxivId: c.arxivId } })
        if (!paper) {
          paper = await db.paper.create({
            data: {
              title: c.title,
              authors: JSON.stringify(c.authors),
              abstract: c.abstract,
              url: c.url,
              arxivId: c.arxivId,
              publishedAt: c.publishedAt ? new Date(c.publishedAt) : null,
            },
          })
        }
        if (alreadyPaperIds.has(paper.id)) continue
        const rec = await db.recommendation.create({
          data: { userId, paperId: paper.id, topicId: topic.id, score: 0.5 },
          include: { paper: true, topic: true },
        })
        results.push(rec)
        break
      }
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
