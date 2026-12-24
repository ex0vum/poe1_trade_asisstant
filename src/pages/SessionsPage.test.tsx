import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AppRoutes } from '../app/App'
import { addCurrency, removeCurrency } from '../db/currenciesRepository'
import { createDraft, finishSession, listSessions, startSession } from '../db/sessionsRepository'
import { resetDatabase } from '../test/resetDatabase'
import { mockSessionLock, restoreSessionLock } from '../test/sessionLock'

function renderApp() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

async function fillDraftForm(values: {
  currency1: string
  currency2: string
  balance1: string
  balance2: string
}) {
  await screen.findByLabelText('Валюта 1')
  fireEvent.change(screen.getByLabelText('Валюта 1'), { target: { value: values.currency1 } })
  fireEvent.change(screen.getByLabelText('Валюта 2'), { target: { value: values.currency2 } })
  fireEvent.change(screen.getByLabelText('Остаток 1'), { target: { value: values.balance1 } })
  fireEvent.change(screen.getByLabelText('Остаток 2'), { target: { value: values.balance2 } })
}

describe('SessionsPage', () => {
  beforeEach(async () => {
    mockSessionLock('granted')
    await resetDatabase()
  })

  afterEach(() => {
    restoreSessionLock()
  })

  it('создаёт черновик с валютной парой, переходит на него и показывает в списке', async () => {
    renderApp()
    await fillDraftForm({ currency1: 'CHAO', currency2: 'DIVI', balance1: '100', balance2: '2' })
    fireEvent.click(screen.getByRole('button', { name: 'Создать сессию' }))

    expect(await screen.findByRole('heading', { name: 'Торговая сессия' })).toBeInTheDocument()
    const balancesTable = await screen.findByRole('table', { name: 'Остатки' })
    expect(within(balancesTable).getByText('CHAO')).toBeInTheDocument()
    expect(within(balancesTable).getByText('100')).toBeInTheDocument()
    expect(within(balancesTable).getByText('DIVI')).toBeInTheDocument()
    expect(within(balancesTable).getByText('2')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: '← К списку сессий' }))
    const savedHeading = await screen.findByRole('heading', { name: 'Сохранённые сессии' })
    const section = savedHeading.closest('section')!
    const link = await within(section).findByRole('link')
    expect(link).toHaveAttribute('href', expect.stringMatching(/^\/sessions\//))
    expect(link).toHaveTextContent('Черновик')
    expect(link).toHaveTextContent('CHAO/DIVI')
    expect(link).toHaveTextContent('100 / 2')
  })

  it('показывает ошибки валидации пары и остатков и не сохраняет сессию', async () => {
    renderApp()
    await screen.findByLabelText('Валюта 1')

    fireEvent.click(screen.getByRole('button', { name: 'Создать сессию' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Выберите обе валюты')

    await fillDraftForm({ currency1: 'CHAO', currency2: 'CHAO', balance1: '1', balance2: '2' })
    fireEvent.click(screen.getByRole('button', { name: 'Создать сессию' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('должны различаться')

    await fillDraftForm({ currency1: 'CHAO', currency2: 'DIVI', balance1: '0', balance2: '0' })
    fireEvent.click(screen.getByRole('button', { name: 'Создать сессию' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('больше нуля')

    await fillDraftForm({ currency1: 'CHAO', currency2: 'DIVI', balance1: '1.5', balance2: '2' })
    fireEvent.click(screen.getByRole('button', { name: 'Создать сессию' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Остаток должен быть целым неотрицательным числом',
    )

    await waitFor(async () => {
      expect(await listSessions()).toEqual([])
    })
  })

  it('разрешает один нулевой остаток', async () => {
    renderApp()
    await fillDraftForm({ currency1: 'CHAO', currency2: 'DIVI', balance1: '0', balance2: '10' })
    fireEvent.click(screen.getByRole('button', { name: 'Создать сессию' }))

    expect(await screen.findByRole('heading', { name: 'Торговая сессия' })).toBeInTheDocument()
    const sessions = await listSessions()
    expect(sessions).toHaveLength(1)
    expect(sessions[0]).toMatchObject({ balance1: 0, balance2: 10, status: 'draft' })
  })

  it('показывает сохранённые сессии со статусами и удаляет черновик', async () => {
    const draft = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 100,
      balance2: 2,
    })
    const activeDraft = await createDraft({
      currency1: 'EXAL',
      currency2: 'CHAO',
      balance1: 3,
      balance2: 1,
    })
    const active = await startSession(activeDraft.id, '2026-12-23T10:00:00.000Z')
    const finishedDraft = await createDraft({
      currency1: 'CHAO',
      currency2: 'MIRR',
      balance1: 1,
      balance2: 1,
    })
    const activeForFinish = await startSession(finishedDraft.id, '2026-12-23T10:00:00.000Z')
    await finishSession(activeForFinish.id, false, '2026-12-23T11:00:00.000Z')

    renderApp()

    expect(await screen.findByRole('link', { name: /Черновик.*CHAO\/DIVI/ })).toHaveAttribute(
      'href',
      `/sessions/${draft.id}`,
    )
    expect(screen.getByRole('link', { name: /Активная.*EXAL\/CHAO/ })).toHaveAttribute(
      'href',
      `/sessions/${active.id}`,
    )
    expect(screen.getByRole('link', { name: /Завершённая.*CHAO\/MIRR/ })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Удалить черновик/ })).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Удалить черновик CHAO/DIVI' }))
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /Черновик.*CHAO\/DIVI/ })).not.toBeInTheDocument()
    })
    expect((await listSessions()).some((session) => session.id === draft.id)).toBe(false)
  })

  it('не показывает удалённую валюту в выборе', async () => {
    await addCurrency('TEST', 'Test Currency')
    renderApp()
    const select = await screen.findByLabelText('Валюта 1')
    expect(within(select).getByRole('option', { name: 'TEST — Test Currency' })).toBeInTheDocument()

    await removeCurrency('TEST')

    await waitFor(() => {
      expect(within(select).queryByRole('option', { name: /TEST/ })).not.toBeInTheDocument()
    })
  })
})
