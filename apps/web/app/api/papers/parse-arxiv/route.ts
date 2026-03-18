import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { parseArxivId, fetchArxivMetadata } from '@/lib/arxiv'
import { rateLimit } from '@/lib/rate-limit'

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // 10 requests per minute per user
  const rl = rateLimit(`parse-arxiv:${session.user.id}`, 10, 60_000)
  if (!rl.success) {
    return NextResponse.json(
      { error: 'Too many requests, please slow down' },
      {
        status: 429,
        headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) },
      }
    )
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const url =
    body && typeof body === 'object' && 'url' in body && typeof (body as Record<string, unknown>).url === 'string'
      ? ((body as Record<string, unknown>).url as string)
      : null

  if (!url) {
    return NextResponse.json({ error: 'url is required' }, { status: 400 })
  }

  const arxivId = parseArxivId(url)
  if (!arxivId) {
    return NextResponse.json({ error: 'Could not extract an arXiv ID from the given URL' }, { status: 422 })
  }

  try {
    const paper = await fetchArxivMetadata(arxivId)
    return NextResponse.json({ paper })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch from arXiv'
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
