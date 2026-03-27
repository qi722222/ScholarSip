import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { RecommendationCard } from '../recommendations/recommendation-card'

const baseRec = {
  id: 'rec-1',
  userId: 'user-1',
  paperId: 'paper-1',
  topicId: 'topic-1',
  score: 0.87,
  recommendedAt: new Date(),
  isRead: false,
  dismissed: false,
  aiReasoning: null,
  paper: {
    id: 'paper-1',
    title: 'BERT: Pre-training of Deep Bidirectional Transformers',
    authors: ['Jacob Devlin', 'Ming-Wei Chang'],
    abstract: 'We introduce a new language representation model called BERT.',
    arxivId: '1810.04805',
    url: 'https://arxiv.org/abs/1810.04805',
    publishedAt: new Date('2018-10-11'),
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  topic: {
    id: 'topic-1',
    userId: 'user-1',
    name: '自然语言处理',
    arxivCategory: 'cs.CL',
    keywords: ['bert', 'language model'],
    createdAt: new Date(),
    updatedAt: new Date(),
  },
}

describe('RecommendationCard', () => {
  const onDismiss = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders paper title as a link', () => {
    render(<RecommendationCard recommendation={baseRec} onDismiss={onDismiss} />)
    const link = screen.getByRole('link', { name: /BERT/ })
    expect(link).toHaveAttribute('href', 'https://arxiv.org/abs/1810.04805')
  })

  it('renders topic name and arXiv category', () => {
    render(<RecommendationCard recommendation={baseRec} onDismiss={onDismiss} />)
    expect(screen.getByText('cs.CL')).toBeInTheDocument()
    expect(screen.getByText(/自然语言处理/)).toBeInTheDocument()
  })

  it('renders relevance score as percentage', () => {
    render(<RecommendationCard recommendation={baseRec} onDismiss={onDismiss} />)
    expect(screen.getByText('87%')).toBeInTheDocument()
  })

  it('shows 已加入阅读列表 after successful add', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }))
    render(<RecommendationCard recommendation={baseRec} onDismiss={onDismiss} />)
    fireEvent.click(screen.getByText('加入阅读列表'))
    await waitFor(() => expect(screen.getByText('已加入阅读列表')).toBeInTheDocument())
  })

  it('calls onDismiss after successful dismiss', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }))
    render(<RecommendationCard recommendation={baseRec} onDismiss={onDismiss} />)
    fireEvent.click(screen.getByTitle('不感兴趣，不再推荐这篇论文'))
    await waitFor(() => expect(onDismiss).toHaveBeenCalledWith('rec-1'))
  })

  it('shows error message when add fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: '服务错误' }),
    }))
    render(<RecommendationCard recommendation={baseRec} onDismiss={onDismiss} />)
    fireEvent.click(screen.getByText('加入阅读列表'))
    await waitFor(() => expect(screen.getByText('服务错误')).toBeInTheDocument())
  })
})
