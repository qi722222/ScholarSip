/** arXiv URL parsing and metadata fetching. */

// Matches bare IDs like 2301.07041, 2301.07041v2, hep-th/0501001
const ARXIV_ID_RE = /(?:arxiv\.org\/(?:abs|pdf)\/|^)([a-z-]+\/\d+|\d{4}\.\d{4,5})(v\d+)?/i

export function parseArxivId(input: string): string | null {
  const trimmed = input.trim()
  const m = trimmed.match(ARXIV_ID_RE)
  if (!m) return null
  // Return without version suffix so we always point to the latest
  return m[1]
}

export interface ArxivPaper {
  arxivId: string
  title: string
  authors: string[]
  abstract: string
  url: string
  publishedAt: string | null
}

export async function fetchArxivMetadata(arxivId: string): Promise<ArxivPaper> {
  const apiUrl = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(arxivId)}`

  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000))
    }

    const res = await fetch(apiUrl, {
      headers: {
        'User-Agent': process.env.ARXIV_USER_AGENT ?? 'ScholarSip/0.1.0',
      },
      // Cache on server for 1 hour — metadata is stable
      next: { revalidate: 3600 },
    })

    if (res.status === 429) {
      if (attempt < 2) continue
      throw new Error('arXiv API 请求过于频繁，请稍等几秒后重试')
    }

    if (!res.ok) {
      throw new Error(`arXiv API responded with ${res.status}`)
    }

    const xml = await res.text()
    if (xml.trim().startsWith('Rate exceeded')) {
      if (attempt < 2) continue
      throw new Error('arXiv API 请求过于频繁，请稍等几秒后重试')
    }

    return parseArxivAtom(xml, arxivId)
  }

  throw new Error('arXiv API 请求过于频繁，请稍等几秒后重试')
}

export interface ArxivSearchResult {
  arxivId: string
  title: string
  authors: string[]
  abstract: string
  url: string
  publishedAt: string | null
}

/**
 * Search arXiv for recent papers matching a category + keywords.
 * Returns up to `maxResults` papers sorted by submission date (newest first).
 * Caller should space calls ≥ 3 seconds apart to respect arXiv rate limit.
 */
export async function searchArxivPapers(
  arxivCategory: string,
  keywords: string[],
  maxResults = 20
): Promise<ArxivSearchResult[]> {
  const catQuery = `cat:${arxivCategory}`
  const kwQuery =
    keywords.length > 0
      ? '+AND+(' + keywords.map((k) => `all:${encodeURIComponent(k)}`).join('+OR+') + ')'
      : ''
  const query = catQuery + kwQuery

  const url =
    `https://export.arxiv.org/api/query` +
    `?search_query=${query}` +
    `&sortBy=submittedDate&sortOrder=descending` +
    `&max_results=${maxResults}`

  const res = await fetch(url, {
    headers: { 'User-Agent': process.env.ARXIV_USER_AGENT ?? 'ScholarSip/0.1.0' },
  })

  if (!res.ok) throw new Error(`arXiv search failed: ${res.status}`)

  const xml = await res.text()
  return parseArxivSearchResults(xml)
}

/**
 * Search arXiv using free-text query across title + abstract (no category required).
 * Better suited for broad research direction queries like "Video Inpainting".
 */
export async function searchArxivByText(
  query: string,
  maxResults = 50
): Promise<ArxivSearchResult[]> {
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
  return parseArxivSearchResults(xml)
}

function parseArxivSearchResults(xml: string): ArxivSearchResult[] {
  const results: ArxivSearchResult[] = []
  const entryRe = /<entry>([\s\S]*?)<\/entry>/g
  let match: RegExpExecArray | null

  while ((match = entryRe.exec(xml)) !== null) {
    const entry = match[1]

    const idMatch = entry.match(/<id>.*\/abs\/([^<v]+)/)
    if (!idMatch) continue
    const arxivId = idMatch[1].trim()

    const title = getTagContent(entry, 'title').replace(/\s+/g, ' ')
    const abstract = getTagContent(entry, 'summary').replace(/\s+/g, ' ')
    const publishedRaw = getTagContent(entry, 'published')

    const authors: string[] = []
    const authorRe = /<author>\s*<name>([\s\S]*?)<\/name>/g
    let authorMatch: RegExpExecArray | null
    while ((authorMatch = authorRe.exec(entry)) !== null) {
      authors.push(authorMatch[1].trim())
    }

    results.push({
      arxivId,
      title,
      authors,
      abstract,
      url: `https://arxiv.org/abs/${arxivId}`,
      publishedAt: publishedRaw || null,
    })
  }

  return results
}

function getTagContent(xml: string, tag: string): string {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`))
  return m ? m[1].trim() : ''
}

function parseArxivAtom(xml: string, arxivId: string): ArxivPaper {
  // arXiv Atom feeds contain one <entry> per result
  const entryMatch = xml.match(/<entry>([\s\S]*?)<\/entry>/)
  if (!entryMatch) {
    throw new Error('No paper found for this arXiv ID')
  }
  const entry = entryMatch[1]

  // Title — first <title> in the entry (skip the feed-level one)
  const title = getTagContent(entry, 'title').replace(/\s+/g, ' ')

  // Abstract
  const abstract = getTagContent(entry, 'summary').replace(/\s+/g, ' ')

  // Published date
  const publishedRaw = getTagContent(entry, 'published')
  const publishedAt = publishedRaw || null

  // Authors: all <author><name>…</name></author>
  const authors: string[] = []
  const authorRe = /<author>\s*<name>([\s\S]*?)<\/name>/g
  let match: RegExpExecArray | null
  while ((match = authorRe.exec(entry)) !== null) {
    authors.push(match[1].trim())
  }

  return {
    arxivId,
    title,
    authors,
    abstract,
    url: `https://arxiv.org/abs/${arxivId}`,
    publishedAt,
  }
}
