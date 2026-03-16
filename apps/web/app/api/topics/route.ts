import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getUserTopics, createTopic } from '@/lib/topics'

export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const topics = await getUserTopics(session.user.id)
  return NextResponse.json({ topics })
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

  const b = (body ?? {}) as Record<string, unknown>
  const name = typeof b.name === 'string' ? b.name.trim() : ''
  const arxivCategory = typeof b.arxivCategory === 'string' ? b.arxivCategory.trim() : ''
  const keywords = Array.isArray(b.keywords)
    ? (b.keywords as unknown[]).filter((k): k is string => typeof k === 'string')
    : []

  if (!name) return NextResponse.json({ error: 'name is required' }, { status: 400 })
  if (!arxivCategory) return NextResponse.json({ error: 'arxivCategory is required' }, { status: 400 })

  const topic = await createTopic(session.user.id, { name, arxivCategory, keywords })
  return NextResponse.json({ topic }, { status: 201 })
}
