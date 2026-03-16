'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2, Loader2, Tag } from 'lucide-react'
import type { Topic } from '@prisma/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

interface TopicCardProps {
  topic: Topic
}

export function TopicCard({ topic }: TopicCardProps) {
  const router = useRouter()
  const [confirm, setConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleDelete() {
    setDeleting(true)
    setError(null)
    try {
      const res = await fetch(`/api/topics/${topic.id}`, { method: 'DELETE' })
      if (!res.ok) {
        const d = await res.json()
        throw new Error(d.error ?? 'Delete failed')
      }
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete')
      setDeleting(false)
    }
  }

  return (
    <Card className="relative flex flex-col gap-0">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base leading-snug">{topic.name}</CardTitle>
          <Badge variant="secondary" className="shrink-0 font-mono text-xs">
            {topic.arxivCategory}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-3">
        {/* Keywords */}
        {topic.keywords.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {topic.keywords.map((kw) => (
              <span
                key={kw}
                className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs text-muted-foreground"
              >
                <Tag className="h-2.5 w-2.5" />
                {kw}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">暂无关键词</p>
        )}

        {error && <p className="text-xs text-destructive">{error}</p>}

        {/* Delete controls */}
        <div className="flex justify-end gap-2">
          {confirm ? (
            <>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                确认删除
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirm(false)}
                disabled={deleting}
              >
                取消
              </Button>
            </>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-destructive"
              onClick={() => setConfirm(true)}
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" />
              删除
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
