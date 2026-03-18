import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { StatusBadge } from '../papers/status-badge'

describe('StatusBadge', () => {
  it('renders 想读 for WANT_READ', () => {
    render(<StatusBadge status="WANT_READ" />)
    expect(screen.getByText('想读')).toBeInTheDocument()
  })

  it('renders 在读 for READING', () => {
    render(<StatusBadge status="READING" />)
    expect(screen.getByText('在读')).toBeInTheDocument()
  })

  it('renders 已读 for READ', () => {
    render(<StatusBadge status="READ" />)
    expect(screen.getByText('已读')).toBeInTheDocument()
  })
})
