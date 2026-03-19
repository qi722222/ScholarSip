import { PrismaClient } from '@prisma/client'

// Base client — used by PrismaAdapter (NextAuth) which requires a plain PrismaClient.
function createBaseClient() {
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  })
}

// Extended client — wraps the base client with result extensions that transparently
// parse JSON-encoded array fields (authors, tags, keywords) on every read,
// so the rest of the codebase can treat them as plain string[].
function createExtendedClient(base: PrismaClient) {
  return base.$extends({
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

type BaseClient = PrismaClient
type ExtendedPrismaClient = ReturnType<typeof createExtendedClient>

const globalForPrisma = globalThis as unknown as {
  prismaBase: BaseClient
  prisma: ExtendedPrismaClient
}

export const prismaBase: BaseClient =
  globalForPrisma.prismaBase ?? createBaseClient()

export const db: ExtendedPrismaClient =
  globalForPrisma.prisma ?? createExtendedClient(prismaBase)

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prismaBase = prismaBase
  globalForPrisma.prisma = db
}
