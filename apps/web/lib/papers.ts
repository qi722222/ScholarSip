import type { Prisma, ReadingStatus } from '@prisma/client'
import { db } from './db'

// ─── Types ────────────────────────────────────────────────────────────────────

export type UserPaperFull = Prisma.UserPaperGetPayload<{ include: { paper: true } }>

export interface PaperFilters {
  status?: ReadingStatus
  tag?: string
  q?: string
}

export interface CreatePaperInput {
  title: string
  authors: string[]
  abstract: string
  url: string
  arxivId?: string | null
  publishedAt?: string | null
  status?: ReadingStatus
  tags?: string[]
}

export interface UpdateUserPaperInput {
  status?: ReadingStatus
  rating?: number | null
  notes?: string | null
  tags?: string[]
}

// ─── Queries ─────────────────────────────────────────────────────────────────

export async function getUserPapers(
  userId: string,
  filters: PaperFilters = {}
): Promise<UserPaperFull[]> {
  const { status, tag, q } = filters

  const where: Prisma.UserPaperWhereInput = {
    userId,
    ...(status && { status }),
    ...(tag && { tags: { has: tag } }),
    ...(q && {
      paper: {
        OR: [
          { title: { contains: q, mode: 'insensitive' } },
          { abstract: { contains: q, mode: 'insensitive' } },
        ],
      },
    }),
  }

  return db.userPaper.findMany({
    where,
    include: { paper: true },
    orderBy: { addedAt: 'desc' },
  })
}

export async function getUserPaperById(
  id: string,
  userId: string
): Promise<UserPaperFull | null> {
  return db.userPaper.findFirst({
    where: { id, userId },
    include: { paper: true },
  })
}

export async function getUserTags(userId: string): Promise<string[]> {
  const rows = await db.userPaper.findMany({
    where: { userId },
    select: { tags: true },
  })
  const all = rows.flatMap((r) => r.tags)
  return [...new Set(all)].sort()
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export async function createUserPaper(
  userId: string,
  input: CreatePaperInput
): Promise<UserPaperFull> {
  // Reuse existing Paper row if the arxivId is known
  let paper = input.arxivId
    ? await db.paper.findUnique({ where: { arxivId: input.arxivId } })
    : null

  if (!paper) {
    paper = await db.paper.create({
      data: {
        title: input.title,
        authors: input.authors,
        abstract: input.abstract,
        url: input.url,
        arxivId: input.arxivId ?? null,
        publishedAt: input.publishedAt ? new Date(input.publishedAt) : null,
      },
    })
  }

  return db.userPaper.create({
    data: {
      userId,
      paperId: paper.id,
      status: input.status ?? 'WANT_READ',
      tags: input.tags ?? [],
    },
    include: { paper: true },
  })
}

export async function updateUserPaper(
  id: string,
  userId: string,
  input: UpdateUserPaperInput
): Promise<UserPaperFull> {
  // Ownership check before mutating
  const existing = await db.userPaper.findFirst({ where: { id, userId } })
  if (!existing) throw new Error('Not found')

  return db.userPaper.update({
    where: { id },
    data: {
      ...(input.status !== undefined && { status: input.status }),
      ...(input.rating !== undefined && { rating: input.rating }),
      ...(input.notes !== undefined && { notes: input.notes }),
      ...(input.tags !== undefined && { tags: input.tags }),
    },
    include: { paper: true },
  })
}

export async function deleteUserPaper(id: string, userId: string): Promise<void> {
  const existing = await db.userPaper.findFirst({ where: { id, userId } })
  if (!existing) throw new Error('Not found')
  await db.userPaper.delete({ where: { id } })
}
