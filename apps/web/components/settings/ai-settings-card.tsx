'use client'

import { useEffect, useState } from 'react'
import { Bot, Eye, EyeOff } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

type Provider = 'openai' | 'anthropic' | 'gemini' | 'custom'

interface AiSettings {
  useAI: boolean
  provider: Provider
  apiKey: string
  model: string
  baseUrl: string
}

const STORAGE_KEY = 'ai-recommendation-settings'

const PROVIDER_LABELS: Record<Provider, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic (Claude)',
  gemini: 'Google Gemini',
  custom: '自定义（兼容 OpenAI 格式）',
}

const PROVIDER_MODELS: Record<Exclude<Provider, 'custom'>, { value: string; label: string }[]> = {
  openai: [
    { value: 'gpt-4o-mini', label: 'GPT-4o Mini' },
    { value: 'gpt-4o', label: 'GPT-4o' },
    { value: 'gpt-4.1-mini', label: 'GPT-4.1 Mini' },
    { value: 'gpt-4.1', label: 'GPT-4.1' },
  ],
  anthropic: [
    { value: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5' },
    { value: 'claude-sonnet-4-5-20250514', label: 'Claude Sonnet 4.5' },
  ],
  gemini: [
    { value: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
    { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
    { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
  ],
}

const DEFAULT_SETTINGS: AiSettings = {
  useAI: false,
  provider: 'openai',
  apiKey: '',
  model: '',
  baseUrl: '',
}

export function AiSettingsCard() {
  const [settings, setSettings] = useState<AiSettings>(DEFAULT_SETTINGS)
  const [showKey, setShowKey] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) setSettings(JSON.parse(raw) as AiSettings)
    } catch {
      // ignore parse errors
    }
  }, [])

  function update(patch: Partial<AiSettings>) {
    const next = { ...settings, ...patch }
    setSettings(next)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">AI 推荐</CardTitle>
          </div>
          <div className="flex items-center gap-2">
            {saved && <span className="text-xs text-muted-foreground">已保存</span>}
            <Switch
              checked={settings.useAI}
              onCheckedChange={(v) => update({ useAI: v })}
              aria-label="启用 AI 推荐"
            />
          </div>
        </div>
        <CardDescription>
          开启后，每日推荐将使用你指定的 AI 模型从 arXiv 候选论文中挑选并生成推荐理由。API Key 只存储在本地浏览器，不上传服务器。
        </CardDescription>
      </CardHeader>

      {settings.useAI && (
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ai-provider">AI 提供商</Label>
            <select
              id="ai-provider"
              value={settings.provider}
              onChange={(e) => update({ provider: e.target.value as Provider, model: '' })}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {(Object.keys(PROVIDER_LABELS) as Provider[]).map((p) => (
                <option key={p} value={p}>{PROVIDER_LABELS[p]}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ai-api-key">API Key</Label>
            <div className="relative">
              <Input
                id="ai-api-key"
                type={showKey ? 'text' : 'password'}
                placeholder="sk-..."
                value={settings.apiKey}
                onChange={(e) => update({ apiKey: e.target.value })}
                className="pr-9"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ai-model">模型</Label>
            {settings.provider !== 'custom' ? (
              <select
                id="ai-model"
                value={settings.model || ''}
                onChange={(e) => update({ model: e.target.value })}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">默认</option>
                {PROVIDER_MODELS[settings.provider].map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            ) : (
              <Input
                id="ai-model"
                placeholder="模型名称"
                value={settings.model}
                onChange={(e) => update({ model: e.target.value })}
              />
            )}
          </div>

          {settings.provider === 'custom' && (
            <div className="space-y-1.5">
              <Label htmlFor="ai-base-url">Base URL</Label>
              <Input
                id="ai-base-url"
                placeholder="https://api.example.com/v1"
                value={settings.baseUrl}
                onChange={(e) => update({ baseUrl: e.target.value })}
              />
            </div>
          )}
        </CardContent>
      )}
    </Card>
  )
}
