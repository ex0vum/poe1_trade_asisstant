import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AppRoutes } from './App'

describe('App', () => {
  it('renders the sessions page on the root route', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Торговые сессии' })).toBeInTheDocument()
  })

  it('renders the not-found state for an unknown session', async () => {
    render(
      <MemoryRouter initialEntries={['/sessions/unknown-session']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Сессия не найдена' })).toBeInTheDocument()
  })
})
