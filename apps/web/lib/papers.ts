import type { Prisma } from '@prisma/client'

export type ReadingStatus = 'WANT_READ' | 'READING' | 'READ'
import { db } from './db'

// ─── Types ────────────────────────────────────────────────────────────────────

// Derive types from the extended client so computed fields (authors, tags) are
// already typed as string[] rather than the raw string stored in SQLite.
const _findUserPaper = () => db.userPaper.findFirst({ include: { paper: true } })
export type UserPaperFull = NonNullable<Awaited<ReturnType<typeof _findUserPaper>>>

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

  // SQLite does not support `has` (array operator) or `mode: 'insensitive'`,
  // so tag-filtering and case-insensitive search are done in memory.
  const where: Prisma.UserPaperWhereInput = {
    userId,
    ...(status && { status }),
    ...(q && {
      paper: {
        OR: [
          { title: { contains: q } },
          { abstract: { contains: q } },
        ],
      },
    }),
  }

  const rows = await db.userPaper.findMany({
    where,
    include: { paper: true },
    orderBy: { addedAt: 'desc' },
  })

  return tag ? rows.filter((up) => up.tags.includes(tag)) : rows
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
  // tags is string[] thanks to the Prisma result extension in db.ts
  const all = rows.flatMap((r) => r.tags as unknown as string[])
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
        authors: JSON.stringify(input.authors),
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
      tags: JSON.stringify(input.tags ?? []),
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
      ...(input.tags !== undefined && { tags: JSON.stringify(input.tags) }),
    },
    include: { paper: true },
  })
}

export async function deleteUserPaper(id: string, userId: string): Promise<void> {
  const existing = await db.userPaper.findFirst({ where: { id, userId } })
  if (!existing) throw new Error('Not found')
  await db.userPaper.delete({ where: { id } })
}
