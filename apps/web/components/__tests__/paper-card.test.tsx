import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { PaperCard } from '../papers/paper-card'

vi.mock('next/link', () => ({
  default: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => (
    <a href={href} className={className}>{children}</a>
  ),
}))

const basePaper = {
  id: 'paper-1',
  title: 'Attention Is All You Need',
  authors: ['Ashish Vaswani', 'Noam Shazeer', 'Niki Parmar'],
  abstract: 'We propose a new simple network architecture, the Transformer, based solely on attention mechanisms.',
  arxivId: '1706.03762',
  url: 'https://arxiv.org/abs/1706.03762',
  publishedAt: new Date('2017-06-12'),
  createdAt: new Date(),
  updatedAt: new Date(),
}

const baseUserPaper = {
  id: 'up-1',
  userId: 'user-1',
  paperId: 'paper-1',
  status: 'WANT_READ' as const,
  rating: null,
  notes: '',
  tags: [],
  addedAt: new Date(),
  paper: basePaper,
}

describe('PaperCard', () => {
  it('renders paper title', () => {
    render(<PaperCard userPaper={baseUserPaper} />)
    expect(screen.getByText('Attention Is All You Need')).toBeInTheDocument()
  })

  it('renders up to 3 authors joined by comma', () => {
    render(<PaperCard userPaper={baseUserPaper} />)
    expect(screen.getByText('Ashish Vaswani, Noam Shazeer, Niki Parmar')).toBeInTheDocument()
  })

  it('appends 等 when there are more than 3 authors', () => {
    const userPaper = {
      ...baseUserPaper,
      paper: { ...basePaper, authors: ['A', 'B', 'C', 'D'] },
    }
    render(<PaperCard userPaper={userPaper} />)
    expect(screen.getByText('A, B, C 等')).toBeInTheDocument()
  })

  it('truncates abstract longer than 160 characters', () => {
    const longAbstract = 'x'.repeat(200)
    const userPaper = { ...baseUserPaper, paper: { ...basePaper, abstract: longAbstract } }
    render(<PaperCard userPaper={userPaper} />)
    expect(screen.getByText('x'.repeat(160) + '…')).toBeInTheDocument()
  })

  it('renders tags', () => {
    const userPaper = { ...baseUserPaper, tags: ['NLP', 'Transformer'] }
    render(<PaperCard userPaper={userPaper} />)
    expect(screen.getByText('NLP')).toBeInTheDocument()
    expect(screen.getByText('Transformer')).toBeInTheDocument()
  })

  it('shows +N when more than 3 tags', () => {
    const userPaper = { ...baseUserPaper, tags: ['A', 'B', 'C', 'D', 'E'] }
    render(<PaperCard userPaper={userPaper} />)
    expect(screen.getByText('+2')).toBeInTheDocument()
  })

  it('renders publish year when publishedAt is set', () => {
    render(<PaperCard userPaper={baseUserPaper} />)
    expect(screen.getByText('2017')).toBeInTheDocument()
  })

  it('renders star rating icons when rating is set', () => {
    const userPaper = { ...baseUserPaper, rating: 3 }
    const { container } = render(<PaperCard userPaper={userPaper} />)
    // 3 star SVG icons rendered by lucide-react
    const stars = container.querySelectorAll('svg')
    expect(stars.length).toBeGreaterThanOrEqual(3)
  })

  it('links to the paper detail page', () => {
    render(<PaperCard userPaper={baseUserPaper} />)
    expect(screen.getByRole('link')).toHaveAttribute('href', '/papers/up-1')
  })
})
