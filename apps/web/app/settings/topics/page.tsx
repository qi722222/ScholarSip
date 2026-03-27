import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft, Layers } from 'lucide-react'
import { auth } from '@/auth'
import { getUserTopics, type Topic } from '@/lib/topics'
import { AppShell } from '@/components/layout/app-shell'
import { TopicCard } from '@/components/topics/topic-card'
import { AddTopicDialog } from '@/components/topics/add-topic-dialog'
import { Button } from '@/components/ui/button'
import { AiSettingsCard } from '@/components/settings/ai-settings-card'

export default async function TopicsSettingsPage() {
  const session = await auth()
  if (!session) redirect('/login')

  const topics = await getUserTopics(session.user.id)

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Back */}
        <Button variant="ghost" size="sm" asChild>
          <Link href="/dashboard">
            <ChevronLeft className="mr-1 h-4 w-4" />
            返回文库
          </Link>
        </Button>

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">关注领域</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              推荐系统每天根据这些领域为你抓取并排序相关论文
            </p>
          </div>
          <AddTopicDialog />
        </div>

        {/* Topic grid */}
        {topics.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-20 text-center">
            <Layers className="mb-3 h-10 w-10 text-muted-foreground/50" />
            <p className="font-medium">还没有关注领域</p>
            <p className="mt-1 text-sm text-muted-foreground">
              添加第一个领域，推荐系统就能开始工作了
            </p>
            <div className="mt-4">
              <AddTopicDialog />
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {topics.map((topic: Topic) => (
              <TopicCard key={topic.id} topic={topic} />
            ))}
          </div>
        )}

        {/* Tip */}
        {topics.length > 0 && (
          <p className="text-xs text-muted-foreground border-t pt-4">
            共 {topics.length} 个领域 · 每天凌晨 UTC 00:00 自动运行推荐
          </p>
        )}

        {/* AI Recommendation Settings */}
        <AiSettingsCard />
      </div>
    </AppShell>
  )
}
