import { redirect } from 'next/navigation'
import { MapPin } from 'lucide-react'
import { auth } from '@/auth'
import { getUserLearningPaths } from '@/lib/learning-path'
import { AppShell } from '@/components/layout/app-shell'
import { LearningPathClient } from './learning-path-client'

export const dynamic = 'force-dynamic'

export default async function LearningPathPage() {
  const session = await auth()
  if (!session) redirect('/login')

  const history = await getUserLearningPaths(session.user.id)

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Header */}
        <div>
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-bold">领域学习路径</h1>
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            输入一个研究方向，生成结构化的论文阅读路线图
          </p>
        </div>

        <LearningPathClient
          initialHistory={history.map((h) => ({
            id: h.id,
            query: h.query,
            summary: h.summary,
            createdAt: h.createdAt.toISOString(),
            _count: h._count,
          }))}
        />
      </div>
    </AppShell>
  )
}
