// ─── Enums ───────────────────────────────────────────────────────────────────

export type ReadingStatus = 'WANT_READ' | 'READING' | 'READ'

// ─── Domain Models ───────────────────────────────────────────────────────────

export interface User {
  id: string
  email: string
  name: string | null
  image: string | null
  createdAt: Date
}

export interface Paper {
  id: string
  title: string
  authors: string[]
  abstract: string
  arxivId: string | null
  url: string
  publishedAt: Date | null
  createdAt: Date
}

export interface UserPaper {
  id: string
  userId: string
  paperId: string
  status: ReadingStatus
  rating: number | null
  notes: string | null
  tags: string[]
  addedAt: Date
}

export interface Topic {
  id: string
  userId: string
  name: string
  arxivCategory: string
  keywords: string[]
  createdAt: Date
}

export interface Recommendation {
  id: string
  userId: string
  paperId: string
  topicId: string
  score: number
  recommendedAt: Date
  isRead: boolean
}

// ─── API Types ────────────────────────────────────────────────────────────────

export interface RecommendRequest {
  userId: string
  topics: Array<{
    name: string
    arxivCategory: string
    keywords: string[]
  }>
  topK?: number
}

export interface RecommendResponse {
  userId: string
  recommendedAt: string
  papers: Array<
    Paper & {
      score: number
    }
  >
}

// ─── ArXiv Categories ────────────────────────────────────────────────────────

export const ARXIV_CATEGORIES = {
  'cs.AI': 'Artificial Intelligence',
  'cs.CL': 'Computation and Language',
  'cs.CV': 'Computer Vision',
  'cs.LG': 'Machine Learning',
  'cs.NE': 'Neural and Evolutionary Computing',
  'cs.RO': 'Robotics',
  'stat.ML': 'Machine Learning (Statistics)',
  'math.OC': 'Optimization and Control',
  'physics.data-an': 'Data Analysis',
  'q-bio.NC': 'Neurons and Cognition',
} as const

export type ArxivCategory = keyof typeof ARXIV_CATEGORIES
