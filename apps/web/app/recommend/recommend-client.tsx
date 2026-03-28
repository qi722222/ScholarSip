'use client'

import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import type { RecommendationFull } from '@/lib/recommendations'
import { TopicSelector } from '@/components/recommendations/topic-selector'
import { GenerateButton } from '@/components/recommendations/generate-button'
import { RecommendationCard } from '@/components/recommendations/recommendation-card'

interface Topic {
  id: string
  name: string
  arxivCategory: string
}

interface RecommendClientProps {
  topics: Topic[]
  initialRecommendations: RecommendationFull[]
}

export function RecommendClient({ topics, initialRecommendations }: RecommendClientProps) {
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(
    topics.length === 1 ? topics[0].id : null
  )
  const [recommendations, setRecommendations] = useState<RecommendationFull[]>(initialRecommendations)
  const [error, setError] = useState<string | null>(null)
  const [hasGenerated, setHasGenerated] = useState(initialRecommendations.length > 0)

  function handleResult(recs: unknown[]) {
    setRecommendations(recs as RecommendationFull[])
    setHasGenerated(true)
    setError(null)
  }

  function handleError(err: string) {
    setError(err)
  }

  function handleDismiss(id: string) {
    setRecommendations((prev) => prev.filter((r) => r.id !== id))
  }

  return (
    <div className="space-y-6">
      {/* Topic selector + generate button */}
      <div className="space-y-4">
        <TopicSelector
          topics={topics}
          selectedId={selectedTopicId}
          onSelect={setSelectedTopicId}
        />

        <div className="flex items-center gap-3">
          <GenerateButton
            topicId={selectedTopicId}
            onResult={handleResult}
            onError={handleError}
          />
          {!selectedTopicId && topics.length > 1 && (
            <span className="text-sm text-muted-foreground">请先选择一个领域</span>
          )}
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>

      {/* Results */}
      {recommendations.length > 0 ? (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            共 {recommendations.length} 篇推荐论文，点击可加入阅读列表
          </p>
          <div className="grid gap-4">
            {recommendations.map((rec) => (
              <RecommendationCard
                key={rec.id}
                recommendation={rec}
                onDismiss={handleDismiss}
              />
            ))}
          </div>
        </div>
      ) : hasGenerated ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16 text-center">
          <p className="text-muted-foreground">推荐已全部处理，可以重新生成获取新论文</p>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-20 text-center">
          <Sparkles className="mb-3 h-10 w-10 text-muted-foreground/50" />
          <p className="font-medium">选择领域并生成推荐</p>
          <p className="mt-1 text-sm text-muted-foreground">
            系统将从 Semantic Scholar 为你推荐三种不同类型的论文：经典基石、前沿顶会、中间过渡
          </p>
        </div>
      )}
    </div>
  )
}
