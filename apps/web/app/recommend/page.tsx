import { redirect } from 'next/navigation'
import { Sparkles, Settings } from 'lucide-react'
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

  const hasTopics = topics.length > 0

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

        {/* Guidance banner when no topics configured */}
        {!hasTopics && (
          <div className="flex items-start justify-between gap-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-800 dark:bg-amber-900/20">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
                💡 当前显示的是通用 CS/AI 推荐
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-300">
                设置你的关注领域后，系统将根据你的兴趣精准推荐
              </p>
            </div>
            <Button size="sm" variant="outline" className="shrink-0 border-amber-300 text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:text-amber-200" asChild>
              <Link href="/settings/topics">
                <Settings className="mr-1.5 h-3.5 w-3.5" />
                去设置
              </Link>
            </Button>
          </div>
        )}

        {/* Recommend client — always shown */}
        <RecommendClient
          topics={topics.map((t) => ({
            id: t.id,
            name: t.name,
            arxivCategory: t.arxivCategory,
          }))}
          initialRecommendations={todayRecs}
          hasTopics={hasTopics}
        />

        {/* AI Recommendation Settings */}
        <AiSettingsCard />
      </div>
    </AppShell>
  )
}
