import { redirect } from 'next/navigation'
import { Plus } from 'lucide-react'
import Link from 'next/link'
import { auth } from '@/auth'
import { db } from '@/lib/db'
import { getUserPapers, getUserTags } from '@/lib/papers'
import { AppShell } from '@/components/layout/app-shell'
import { PaperCard } from '@/components/papers/paper-card'
import { PaperFilters } from '@/components/papers/paper-filters'
import { RecommendationBanner } from '@/components/dashboard/recommendation-banner'
import { Button } from '@/components/ui/button'
import type { ReadingStatus, UserPaperFull } from '@/lib/papers'

const VALID_STATUSES = new Set<string>(['WANT_READ', 'READING', 'READ'])

function todayUtcStart(): Date {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  return d
}

interface DashboardPageProps {
  searchParams: { status?: string; tag?: string; q?: string }
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const session = await auth()
  if (!session) redirect('/login')

  const userId = session.user.id

  const status =
    searchParams.status && VALID_STATUSES.has(searchParams.status)
      ? (searchParams.status as ReadingStatus)
      : undefined

  // Parallel fetch: paper list, tag list, and banner data (3 counts — fast)
  const [papers, allTags, topicCount, unreadRecCount] = await Promise.all([
    getUserPapers(userId, { status, tag: searchParams.tag, q: searchParams.q }),
    getUserTags(userId),
    db.topic.count({ where: { userId } }),
    db.recommendation.count({
      where: {
        userId,
        dismissed: false,
        isRead: false,
        recommendedAt: { gte: todayUtcStart() },
      },
    }),
  ])

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">我的论文</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              管理你收藏的所有论文
            </p>
          </div>
          <Button asChild>
            <Link href="/papers/add">
              <Plus className="mr-1.5 h-4 w-4" />
              添加论文
            </Link>
          </Button>
        </div>

        {/* Today's recommendation banner */}
        <RecommendationBanner topicCount={topicCount} unreadRecCount={unreadRecCount} />

        {/* Filters */}
        <PaperFilters
          allTags={allTags}
          currentStatus={searchParams.status ?? null}
          currentTag={searchParams.tag ?? null}
          currentQ={searchParams.q ?? null}
          totalCount={papers.length}
        />

        {/* Paper grid */}
        {papers.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16 text-center">
            <p className="text-muted-foreground">
              {searchParams.q || searchParams.status || searchParams.tag
                ? '没有匹配的论文'
                : '文库还是空的，去添加第一篇吧！'}
            </p>
            {!searchParams.q && !searchParams.status && !searchParams.tag && (
              <Button asChild className="mt-4">
                <Link href="/papers/add">添加论文</Link>
              </Button>
            )}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {papers.map((up: UserPaperFull) => (
              <PaperCard key={up.id} userPaper={up} />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  )
}
