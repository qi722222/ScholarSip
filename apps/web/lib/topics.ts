import { db } from './db'

// Derive Topic type from the extended client so keywords is typed as string[].
const _findTopic = () => db.topic.findFirst()
export type Topic = NonNullable<Awaited<ReturnType<typeof _findTopic>>>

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
    data: {
      userId,
      name: input.name,
      arxivCategory: input.arxivCategory,
      keywords: JSON.stringify(input.keywords),
    },
  })
}

export async function updateTopic(
  id: string,
  userId: string,
  input: CreateTopicInput
): Promise<Topic> {
  const existing = await db.topic.findFirst({ where: { id, userId } })
  if (!existing) throw new Error('Not found')
  return db.topic.update({
    where: { id },
    data: {
      name: input.name,
      arxivCategory: input.arxivCategory,
      keywords: JSON.stringify(input.keywords),
    },
  })
}

export async function deleteTopic(id: string, userId: string): Promise<void> {
  const existing = await db.topic.findFirst({ where: { id, userId } })
  if (!existing) throw new Error('Not found')
  await db.topic.delete({ where: { id } })
}
