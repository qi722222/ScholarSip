import type { Topic } from '@prisma/client'
import { db } from './db'

export type { Topic }

export async function getUserTopics(userId: string): Promise<Topic[]> {
  return db.topic.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
  })
}

export interface CreateTopicInput {
  name: string
  arxivCategory: string
  keywords: string[]
}

export async function createTopic(userId: string, input: CreateTopicInput): Promise<Topic> {
  return db.topic.create({
    data: { userId, ...input },
  })
}

export async function deleteTopic(id: string, userId: string): Promise<void> {
  const existing = await db.topic.findFirst({ where: { id, userId } })
  if (!existing) throw new Error('Not found')
  await db.topic.delete({ where: { id } })
}
