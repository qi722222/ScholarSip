import { redirect } from 'next/navigation'
import { Sparkles, Settings, Layers } from 'lucide-react'
import Link from 'next/link'
import { auth } from '@/auth'
import { getUserTopics } from '@/lib/topics'
import { getTodayRecommendations } from '@/lib/recommendations'
import { AppShell } from '@/components/layout/app-shell'
import { AiSettingsCard } from '@/components/settings/ai-settings-card'
import { Button } from '@/components/ui/button'
import { RecommendClient } from './recommend-client'

export const dynamic = 'force-dynamic'

export default async function RecommendPage() {
  const session = await auth()
  if (!session) redirect('/login')

  const [topics, todayRecs] = await Promise.all([
    getUserTopics(session.user.id),
    getTodayRecommendations(session.user.id),
  ])

  const today = new Date().toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              <h1 className="text-2xl font-bold">每日推荐</h1>
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">{today}</p>
          </div>

          <Button variant="outline" size="sm" asChild>
            <Link href="/settings/topics">
              <Settings className="mr-1.5 h-3.5 w-3.5" />
              管理领域
            </Link>
          </Button>
        </div>

        {/* No topics → prompt to set up */}
        {topics.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-20 text-center">
            <Layers className="mb-3 h-10 w-10 text-muted-foreground/50" />
            <p className="font-medium">还没有设置关注领域</p>
            <p className="mt-1 text-sm text-muted-foreground">
              先添加至少一个领域，推荐系统才能开始为你工作
            </p>
            <Button asChild className="mt-4">
              <Link href="/settings/topics">
                <Settings className="mr-1.5 h-4 w-4" />
                设置关注领域
              </Link>
            </Button>
          </div>
        ) : (
          <RecommendClient
            topics={topics.map((t) => ({
              id: t.id,
              name: t.name,
              arxivCategory: t.arxivCategory,
            }))}
            initialRecommendations={todayRecs}
          />
        )}

        {/* AI Recommendation Settings */}
        {topics.length > 0 && <AiSettingsCard />}
      </div>
    </AppShell>
  )
}
