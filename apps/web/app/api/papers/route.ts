import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getUserPapers, createUserPaper } from '@/lib/papers'
import type { ReadingStatus } from '@/lib/papers'

const VALID_STATUSES = new Set<string>(['WANT_READ', 'READING', 'READ'])

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = req.nextUrl
  const rawStatus = searchParams.get('status')
  const status =
    rawStatus && VALID_STATUSES.has(rawStatus) ? (rawStatus as ReadingStatus) : undefined
  const tag = searchParams.get('tag') ?? undefined
  const q = searchParams.get('q') ?? undefined

  const papers = await getUserPapers(session.user.id, { status, tag, q })
  return NextResponse.json({ papers })
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (
    !body ||
    typeof body !== 'object' ||
    !('title' in body) ||
    typeof (body as Record<string, unknown>).title !== 'string' ||
    !(body as Record<string, unknown>).title
  ) {
    return NextResponse.json({ error: 'title is required' }, { status: 400 })
  }

  const b = body as Record<string, unknown>
  const status = typeof b.status === 'string' && VALID_STATUSES.has(b.status)
    ? (b.status as ReadingStatus)
    : undefined

  try {
    const userPaper = await createUserPaper(session.user.id, {
      title: b.title as string,
      authors: Array.isArray(b.authors) ? b.authors.filter((a): a is string => typeof a === 'string') : [],
      abstract: typeof b.abstract === 'string' ? b.abstract : '',
      url: typeof b.url === 'string' ? b.url : '',
      arxivId: typeof b.arxivId === 'string' ? b.arxivId : null,
      publishedAt: typeof b.publishedAt === 'string' ? b.publishedAt : null,
      status,
      tags: Array.isArray(b.tags) ? b.tags.filter((t): t is string => typeof t === 'string') : [],
    })
    return NextResponse.json({ userPaper }, { status: 201 })
  } catch (err) {
    // Duplicate: user already has this paper
    if (
      err instanceof Error &&
      err.message.includes('Unique constraint')
    ) {
      return NextResponse.json({ error: 'Paper already in your library' }, { status: 409 })
    }
    console.error('[POST /api/papers]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
