import type { ArxivSearchResult } from './arxiv'

export type AiProvider = 'openai' | 'anthropic' | 'gemini' | 'custom'

export interface AiConfig {
  provider: AiProvider
  apiKey: string
  model?: string
  baseUrl?: string
}

export interface AiPickResult {
  arxivId: string
  reasoning: string
}

const DEFAULT_MODELS: Record<AiProvider, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-haiku-4-5-20251001',
  gemini: 'gemini-2.0-flash',
  custom: '',
}

function buildPrompt(
  topicName: string,
  arxivCategory: string,
  keywords: string[],
  papers: ArxivSearchResult[]
): string {
  const paperList = papers
    .map(
      (p, i) =>
        `[${i + 1}] ID: ${p.arxivId}\nTitle: ${p.title}\nAbstract: ${p.abstract.slice(0, 300)}`
    )
    .join('\n\n')

  return `You are a research assistant helping a user find the most relevant academic paper.

Topic: "${topicName}" (arXiv category: ${arxivCategory})
Keywords of interest: ${keywords.join(', ')}

Below are ${papers.length} candidate papers from arXiv. Pick the single most relevant one.

${paperList}

Respond with ONLY valid JSON in this exact format (no markdown, no extra text):
{"arxivId": "<the chosen paper's ID>", "reasoning": "<one sentence explaining why this paper is most relevant>"}`
}

async function callOpenAI(prompt: string, config: AiConfig): Promise<AiPickResult> {
  const { default: OpenAI } = await import('openai')
  const client = new OpenAI({
    apiKey: config.apiKey,
    ...(config.baseUrl ? { baseURL: config.baseUrl } : {}),
  })
  const model = config.model || DEFAULT_MODELS[config.provider]
  const response = await client.chat.completions.create({
    model,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.3,
    max_tokens: 200,
  })
  const text = response.choices[0]?.message?.content ?? ''
  return parseAiResponse(text)
}

async function callAnthropic(prompt: string, config: AiConfig): Promise<AiPickResult> {
  const Anthropic = (await import('@anthropic-ai/sdk')).default
  const client = new Anthropic({ apiKey: config.apiKey })
  const model = config.model || DEFAULT_MODELS.anthropic
  const response = await client.messages.create({
    model,
    max_tokens: 200,
    messages: [{ role: 'user', content: prompt }],
  })
  const block = response.content[0]
  const text = block.type === 'text' ? block.text : ''
  return parseAiResponse(text)
}

async function callGemini(prompt: string, config: AiConfig): Promise<AiPickResult> {
  const { GoogleGenerativeAI } = await import('@google/generative-ai')
  const client = new GoogleGenerativeAI(config.apiKey)
  const model = config.model || DEFAULT_MODELS.gemini
  const genModel = client.getGenerativeModel({ model })
  const result = await genModel.generateContent(prompt)
  const text = result.response.text()
  return parseAiResponse(text)
}

function parseAiResponse(text: string): AiPickResult {
  const cleaned = text.replace(/```json\n?|\n?```/g, '').trim()
  try {
    const parsed = JSON.parse(cleaned) as { arxivId: unknown; reasoning: unknown }
    if (typeof parsed.arxivId !== 'string' || typeof parsed.reasoning !== 'string') {
      throw new Error('Invalid AI response shape')
    }
    return { arxivId: parsed.arxivId, reasoning: parsed.reasoning }
  } catch {
    throw new Error(`Failed to parse AI response: ${text.slice(0, 100)}`)
  }
}

export async function pickBestPaper(
  topicName: string,
  arxivCategory: string,
  keywords: string[],
  candidates: ArxivSearchResult[],
  config: AiConfig
): Promise<AiPickResult> {
  if (candidates.length === 0) throw new Error('No candidates provided')
  const prompt = buildPrompt(topicName, arxivCategory, keywords, candidates)
  switch (config.provider) {
    case 'openai':
    case 'custom':
      return callOpenAI(prompt, config)
    case 'anthropic':
      return callAnthropic(prompt, config)
    case 'gemini':
      return callGemini(prompt, config)
  }
}
