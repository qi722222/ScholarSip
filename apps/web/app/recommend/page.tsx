import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Sparkles, Settings, Layers } from 'lucide-react'
import { auth } from '@/auth'
import { getTodayRecommendations } from '@/lib/recommendations'
import { getUserTopics } from '@/lib/topics'
import { AppShell } from '@/components/layout/app-shell'
import { RecommendationList } from '@/components/recommendations/recommendation-list'
import { GenerateButton } from '@/components/recommendations/generate-button'
import { AiSettingsCard } from '@/components/settings/ai-settings-card'
import { Button } from '@/components/ui/button'

export const dynamic = 'force-dynamic'

export default async function RecommendPage() {
  const session = await auth()
  if (!session) redirect('/login')

  const [recommendations, topics] = await Promise.all([
    getTodayRecommendations(session.user.id),
    getUserTopics(session.user.id),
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

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/settings/topics">
                <Settings className="mr-1.5 h-3.5 w-3.5" />
                管理领域
              </Link>
            </Button>
            <GenerateButton hasTopics={topics.length > 0} />
          </div>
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
        ) : recommendations.length === 0 ? (
          /* Has topics but no recs yet today */
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-20 text-center">
            <Sparkles className="mb-3 h-10 w-10 text-muted-foreground/50" />
            <p className="font-medium">今天还没有推荐</p>
            <p className="mt-1 text-sm text-muted-foreground">
              点击「生成今日推荐」，系统会从 arXiv 抓取最新论文并为你排序
            </p>
            <div className="mt-4">
              <GenerateButton hasTopics />
            </div>
          </div>
        ) : (
          /* Show recommendations */
          <RecommendationList initialRecommendations={recommendations} />
        )}

        {/* AI Recommendation Settings */}
        {topics.length > 0 && <AiSettingsCard />}
      </div>
    </AppShell>
  )
}
