'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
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
  hasTopics: boolean
}

export function GenerateButton({ hasTopics }: GenerateButtonProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleGenerate() {
    if (!hasTopics) return
    setLoading(true)
    setError(null)

    try {
      const ai = getAiSettings()

      if (ai?.useAI) {
        if (!ai.apiKey.trim()) {
          setError('请先在下方 AI 设置中填写 API Key')
          return
        }
        const res = await fetch('/api/recommendations/generate-ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: ai.provider,
            apiKey: ai.apiKey,
            model: ai.model || undefined,
            baseUrl: ai.baseUrl || undefined,
          }),
        })
        const data = (await res.json()) as { error?: string; recommendations?: unknown[] }
        if (!res.ok) throw new Error(data.error ?? '生成失败')
        if (data.recommendations?.length === 0) {
          setError('未找到匹配论文，请检查关注领域的关键词设置')
          return
        }
      } else {
        const res = await fetch('/api/recommendations/generate', { method: 'POST' })
        const data = (await res.json()) as { error?: string; recommendations?: unknown[] }
        if (!res.ok) throw new Error(data.error ?? '生成失败')
        if (data.recommendations?.length === 0) {
          setError('未找到匹配论文，请检查关注领域的关键词设置')
          return
        }
      }

      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button onClick={handleGenerate} disabled={loading || !hasTopics} variant="outline">
        {loading ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <RefreshCw className="mr-2 h-4 w-4" />
        )}
        {loading ? '生成中…' : '生成今日推荐'}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
