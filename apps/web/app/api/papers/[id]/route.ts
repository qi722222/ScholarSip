import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { updateUserPaper, deleteUserPaper } from '@/lib/papers'
import type { ReadingStatus } from '@prisma/client'

const VALID_STATUSES = new Set<string>(['WANT_READ', 'READING', 'READ'])

interface RouteContext {
  params: { id: string }
}

export async function PUT(req: NextRequest, { params }: RouteContext) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const b = (body ?? {}) as Record<string, unknown>
  const status =
    typeof b.status === 'string' && VALID_STATUSES.has(b.status)
      ? (b.status as ReadingStatus)
      : undefined
  const rating =
    b.rating === null ? null : typeof b.rating === 'number' ? b.rating : undefined
  const notes = b.notes === null ? null : typeof b.notes === 'string' ? b.notes : undefined
  const tags = Array.isArray(b.tags) ? (b.tags as string[]) : undefined

  try {
    const userPaper = await updateUserPaper(params.id, session.user.id, {
      status,
      rating,
      notes,
      tags,
    })
    return NextResponse.json({ userPaper })
  } catch (err) {
    if (err instanceof Error && err.message === 'Not found') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    console.error('[PUT /api/papers/:id]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    await deleteUserPaper(params.id, session.user.id)
    return NextResponse.json({ success: true })
  } catch (err) {
    if (err instanceof Error && err.message === 'Not found') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    console.error('[DELETE /api/papers/:id]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
