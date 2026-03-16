import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft, Calendar, Users } from 'lucide-react'
import { auth } from '@/auth'
import { getUserPaperById } from '@/lib/papers'
import { AppShell } from '@/components/layout/app-shell'
import { PaperDetailEditor } from '@/components/papers/paper-detail-editor'
import { StatusBadge } from '@/components/papers/status-badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'

interface PaperDetailPageProps {
  params: { id: string }
}

export default async function PaperDetailPage({ params }: PaperDetailPageProps) {
  const session = await auth()
  if (!session) redirect('/login')

  const userPaper = await getUserPaperById(params.id, session.user.id)
  if (!userPaper) notFound()

  const { paper } = userPaper
  const publishedYear = paper.publishedAt ? new Date(paper.publishedAt).getFullYear() : null

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Back button */}
        <Button variant="ghost" size="sm" asChild>
          <Link href="/dashboard">
            <ChevronLeft className="mr-1 h-4 w-4" />
            返回文库
          </Link>
        </Button>

        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          {/* ── Paper metadata ─────────────────────────────────── */}
          <div className="space-y-4 min-w-0">
            {/* Title + status */}
            <div className="flex flex-wrap items-start gap-3">
              <h1 className="flex-1 text-2xl font-bold leading-snug">{paper.title}</h1>
              <StatusBadge status={userPaper.status} />
            </div>

            {/* Authors */}
            {paper.authors.length > 0 && (
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground flex-wrap">
                <Users className="h-4 w-4 shrink-0" />
                <span>{paper.authors.join(', ')}</span>
              </div>
            )}

            {/* Date */}
            {publishedYear && (
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Calendar className="h-4 w-4 shrink-0" />
                <span>{publishedYear} 年</span>
              </div>
            )}

            <Separator />

            {/* Abstract */}
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                摘要
              </h2>
              <p className="text-sm leading-relaxed whitespace-pre-line">{paper.abstract}</p>
            </div>
          </div>

          {/* ── User editor (client) ───────────────────────────── */}
          <div className="rounded-lg border p-4">
            <h2 className="text-sm font-semibold mb-4">我的记录</h2>
            <PaperDetailEditor userPaper={userPaper} />
          </div>
        </div>
      </div>
    </AppShell>
  )
}
