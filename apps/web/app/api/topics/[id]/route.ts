import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { updateTopic, deleteTopic } from '@/lib/topics'

interface RouteContext {
  params: { id: string }
}

export async function PUT(req: NextRequest, { params }: RouteContext) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  if (!body || typeof body.name !== 'string' || !body.name.trim()) {
    return NextResponse.json({ error: '领域名称不能为空' }, { status: 400 })
  }

  try {
    const topic = await updateTopic(params.id, session.user.id, {
      name: body.name.trim(),
      arxivCategory: body.arxivCategory ?? 'cs.LG',
      keywords: Array.isArray(body.keywords) ? body.keywords.filter((k: unknown): k is string => typeof k === 'string') : [],
    })
    return NextResponse.json({ topic })
  } catch (err) {
    if (err instanceof Error && err.message === 'Not found') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    console.error('[PUT /api/topics/:id]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    await deleteTopic(params.id, session.user.id)
    return NextResponse.json({ success: true })
  } catch (err) {
    if (err instanceof Error && err.message === 'Not found') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    console.error('[DELETE /api/topics/:id]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
