import { PrismaClient } from '@prisma/client'

// Wrap the raw Prisma client with a result extension that transparently
// parses JSON-encoded array fields (authors, tags, keywords) on every read,
// so the rest of the codebase can treat them as plain string[].
function createExtendedClient() {
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  }).$extends({
    result: {
      paper: {
        authors: {
          needs: { authors: true },
          compute: (p) => JSON.parse(p.authors) as string[],
        },
      },
      userPaper: {
        tags: {
          needs: { tags: true },
          compute: (up) => JSON.parse(up.tags) as string[],
        },
      },
      topic: {
        keywords: {
          needs: { keywords: true },
          compute: (t) => JSON.parse(t.keywords) as string[],
        },
      },
    },
  })
}

type ExtendedPrismaClient = ReturnType<typeof createExtendedClient>

const globalForPrisma = globalThis as unknown as { prisma: ExtendedPrismaClient }

export const db = globalForPrisma.prisma ?? createExtendedClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
