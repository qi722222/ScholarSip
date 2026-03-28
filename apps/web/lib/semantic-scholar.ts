// ─── Semantic Scholar API Client ─────────────────────────────────────────────

const BASE_URL = 'https://api.semanticscholar.org/graph/v1'
const FIELDS = 'paperId,externalIds,title,abstract,authors,year,citationCount,venue,url,publicationDate'

// ─── Types ───────────────────────────────────────────────────────────────────

export interface SemanticScholarPaper {
  paperId: string
  externalIds?: { ArXiv?: string; DOI?: string } | null
  title: string
  abstract: string | null
  authors: { authorId: string; name: string }[]
  year: number | null
  citationCount: number | null
  venue: string | null
  url: string
  publicationDate: string | null
}

interface SearchResponse {
  total: number
  offset: number
  data: SemanticScholarPaper[]
}

// ─── Top Venues ──────────────────────────────────────────────────────────────

const TOP_VENUES_BY_CATEGORY: Record<string, string[]> = {
  'cs.AI': ['NeurIPS', 'ICML', 'ICLR', 'AAAI', 'IJCAI'],
  'cs.LG': ['NeurIPS', 'ICML', 'ICLR', 'AAAI', 'IJCAI'],
  'cs.CV': ['CVPR', 'ICCV', 'ECCV', 'NeurIPS', 'ICML'],
  'cs.CL': ['ACL', 'EMNLP', 'NAACL', 'COLING', 'NeurIPS'],
  'cs.RO': ['ICRA', 'IROS', 'CoRL', 'RSS', 'NeurIPS'],
  'cs.IR': ['SIGIR', 'KDD', 'WWW', 'WSDM', 'RecSys'],
  'cs.SE': ['ICSE', 'FSE', 'ASE', 'ISSTA'],
  'cs.DB': ['SIGMOD', 'VLDB', 'ICDE', 'KDD'],
  'cs.NI': ['SIGCOMM', 'NSDI', 'INFOCOM', 'CoNEXT'],
  'cs.OS': ['OSDI', 'SOSP', 'NSDI', 'EuroSys'],
}

// Fallback list for categories not explicitly mapped
const TOP_VENUES_DEFAULT = ['NeurIPS', 'ICML', 'ICLR', 'AAAI', 'CVPR', 'ACL', 'KDD', 'SIGMOD']

export function getTopVenuesForCategory(arxivCategory: string): string[] {
  return TOP_VENUES_BY_CATEGORY[arxivCategory] ?? TOP_VENUES_DEFAULT
}

// ─── API Helpers ─────────────────────────────────────────────────────────────

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = {}
  const apiKey = process.env.SEMANTIC_SCHOLAR_API_KEY
  if (apiKey) headers['x-api-key'] = apiKey
  return headers
}

async function fetchWithRetry(url: string, retries = 2): Promise<Response> {
  const headers = buildHeaders()
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) })
    if (res.status === 429 && attempt < retries) {
      // Rate limited — wait and retry
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)))
      continue
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new Error(`Semantic Scholar API ${res.status}: ${body.slice(0, 200)}`)
    }
    return res
  }
  throw new Error('Semantic Scholar API: max retries exceeded')
}

// ─── Search Functions ────────────────────────────────────────────────────────

/**
 * Search Semantic Scholar for papers matching a query string,
 * optionally filtered by year range.
 */
export async function searchPapers(opts: {
  query: string
  yearFrom?: number
  yearTo?: number
  limit?: number
  offset?: number
}): Promise<SemanticScholarPaper[]> {
  const { query, yearFrom, yearTo, limit = 50, offset = 0 } = opts
  const params = new URLSearchParams({
    query,
    fields: FIELDS,
    limit: String(limit),
    offset: String(offset),
  })
  if (yearFrom || yearTo) {
    params.set('year', `${yearFrom ?? ''}-${yearTo ?? ''}`)
  }

  const res = await fetchWithRetry(`${BASE_URL}/paper/search?${params}`)
  const data = (await res.json()) as SearchResponse
  // Filter out papers without abstract (not useful for recommendation)
  return (data.data ?? []).filter((p) => p.abstract && p.abstract.length > 0)
}

/**
 * Search for foundational papers: old, highly cited.
 * Sorted by citation count (Semantic Scholar default relevance, then we sort client-side).
 */
export async function searchFoundationalPapers(
  query: string,
  currentYear: number,
  limit = 50
): Promise<SemanticScholarPaper[]> {
  const papers = await searchPapers({
    query,
    yearTo: currentYear - 5,
    limit,
  })
  // Sort by citation count descending
  return papers.sort((a, b) => (b.citationCount ?? 0) - (a.citationCount ?? 0))
}

/**
 * Search for cutting-edge papers: recent, from top venues.
 */
export async function searchCuttingEdgePapers(
  query: string,
  arxivCategory: string,
  currentYear: number,
  limit = 50
): Promise<SemanticScholarPaper[]> {
  const papers = await searchPapers({
    query,
    yearFrom: currentYear - 2,
    yearTo: currentYear,
    limit,
  })
  const topVenues = getTopVenuesForCategory(arxivCategory)
  // Prefer papers from top venues, then sort by citation count
  const venueSet = new Set(topVenues.map((v) => v.toLowerCase()))

  const inTopVenue: SemanticScholarPaper[] = []
  const others: SemanticScholarPaper[] = []

  for (const p of papers) {
    const v = (p.venue ?? '').toLowerCase()
    if (venueSet.has(v) || topVenues.some((tv) => v.includes(tv.toLowerCase()))) {
      inTopVenue.push(p)
    } else {
      others.push(p)
    }
  }

  inTopVenue.sort((a, b) => (b.citationCount ?? 0) - (a.citationCount ?? 0))
  others.sort((a, b) => (b.citationCount ?? 0) - (a.citationCount ?? 0))

  return [...inTopVenue, ...others]
}

/**
 * Search for transitional papers: 2-5 years old, moderate citations.
 */
export async function searchTransitionalPapers(
  query: string,
  currentYear: number,
  limit = 50
): Promise<SemanticScholarPaper[]> {
  const papers = await searchPapers({
    query,
    yearFrom: currentYear - 5,
    yearTo: currentYear - 2,
    limit,
  })
  return papers.sort((a, b) => (b.citationCount ?? 0) - (a.citationCount ?? 0))
}
