'use client'

import { useState } from 'react'
import type { RecommendationFull } from '@/lib/recommendations'
import { RecommendationCard } from './recommendation-card'

interface RecommendationListProps {
  initialRecommendations: RecommendationFull[]
}

export function RecommendationList({ initialRecommendations }: RecommendationListProps) {
  const [items, setItems] = useState(initialRecommendations)

  function handleDismiss(id: string) {
    setItems((prev) => prev.filter((r) => r.id !== id))
  }

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed py-16 text-center">
        <p className="text-muted-foreground">今日推荐已全部处理，明天再来看看吧 ✨</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        共 {items.length} 篇 · 基于你的 {new Set(items.map((r) => r.topicId)).size} 个关注领域
      </p>
      <div className="grid gap-4">
        {items.map((rec: RecommendationFull) => (
          <RecommendationCard key={rec.id} recommendation={rec} onDismiss={handleDismiss} />
        ))}
      </div>
    </div>
  )
}
