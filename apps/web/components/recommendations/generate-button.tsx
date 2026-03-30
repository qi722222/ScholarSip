'use client'

import { useState } from 'react'
import { RefreshCw, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

const STORAGE_KEY = 'ai-recommendation-settings'

interface AiSettings {
  useAI: boolean
  provider: string
  apiKey: string
  model?: string
  baseUrl?: string
}

function getAiSettings(): AiSettings | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as AiSettings) : null
  } catch {
    return null
  }
}

interface GenerateButtonProps {
  topicId: string | null
  disabled?: boolean
  onResult?: (recommendations: unknown[]) => void
  onError?: (error: string) => void
}

export function GenerateButton({ topicId, disabled, onResult, onError }: GenerateButtonProps) {
  const [loading, setLoading] = useState(false)

  async function handleGenerate() {
    if (!topicId) return
    setLoading(true)
    onError?.(null as unknown as string)

    try {
      const ai = getAiSettings()

      let res: Response
      if (ai?.useAI) {
        if (!ai.apiKey.trim()) {
          onError?.('请先在下方 AI 设置中填写 API Key')
          return
        }
        res = await fetch('/api/recommendations/generate-ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topicId,
            provider: ai.provider,
            apiKey: ai.apiKey,
            model: ai.model || undefined,
            baseUrl: ai.baseUrl || undefined,
          }),
        })
      } else {
        res = await fetch('/api/recommendations/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topicId }),
        })
      }

      let data: { error?: string; errors?: string[]; recommendations?: unknown[] }
      try {
        data = (await res.json()) as typeof data
      } catch {
        throw new Error(res.status === 504 ? '生成超时，请稍后重试' : '服务器错误，请稍后重试')
      }
      if (!res.ok) throw new Error(data.error ?? '生成失败')

      if (data.recommendations && data.recommendations.length > 0) {
        onResult?.(data.recommendations)
      } else {
        onError?.(data.errors?.[0] ?? '未找到匹配论文，请检查关注领域设置')
      }
    } catch (err) {
      onError?.(err instanceof Error ? err.message : '生成失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Button
      onClick={handleGenerate}
      disabled={loading || disabled || !topicId}
      variant="outline"
    >
      {loading ? (
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      ) : (
        <RefreshCw className="mr-2 h-4 w-4" />
      )}
      {loading ? '生成中…' : '生成推荐'}
    </Button>
  )
}
