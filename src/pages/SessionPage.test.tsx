import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AppRoutes } from '../app/App'
import { createDeal, listDealsBySession } from '../db/dealsRepository'
import { createDraft, finishSession, getSession, startSession } from '../db/sessionsRepository'
import { formatDateTime } from '../domain/format'
import { SESSION_BUSY_WARNING, SESSION_LOCK_UNSUPPORTED_MESSAGE } from '../domain/messages'
import { resetDatabase } from '../test/resetDatabase'
import { mockSessionLock, restoreSessionLock } from '../test/sessionLock'

function renderSession(sessionId: string) {
  return render(
    <MemoryRouter initialEntries={[`/sessions/${sessionId}`]}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

function balanceValue(currency: string) {
  const table = screen.getByRole('table', { name: 'Остатки' })
  const row = within(table).getByText(currency).closest('tr')!
  return row.querySelectorAll('td')[1].textContent
}

async function createActiveSession() {
  const draft = await createDraft({
    currency1: 'CHAO',
    currency2: 'DIVI',
    balance1: 100,
    balance2: 2,
  })
  return startSession(draft.id, '2026-12-23T10:00:00.000Z')
}

describe('SessionPage: жизненный цикл и остатки', () => {
  beforeEach(async () => {
    mockSessionLock('granted')
    await resetDatabase()
  })

  afterEach(() => {
    restoreSessionLock()
  })

  it('показывает черновик, позволяет редактировать пару и остатки и начать сессию', async () => {
    const draft = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 100,
      balance2: 2,
    })

    renderSession(draft.id)
    expect(await screen.findByRole('heading', { name: 'Торговая сессия' })).toBeInTheDocument()
    expect(balanceValue('CHAO')).toBe('100')
    expect(balanceValue('DIVI')).toBe('2')
    expect(screen.queryByRole('button', { name: 'Завершить сессию' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Количество/)).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Валюта 2'), { target: { value: 'EXAL' } })
    fireEvent.change(screen.getByLabelText('Остаток 2'), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить черновик' }))

    await waitFor(() => {
      expect(balanceValue('EXAL')).toBe('3')
    })
    expect(await getSession(draft.id)).toMatchObject({ currency2: 'EXAL', balance2: 3 })

    fireEvent.click(screen.getByRole('button', { name: 'Начать сессию' }))
    expect(await screen.findByText(/Активная/)).toBeInTheDocument()
    expect(await screen.findByText(/Начало: \d{2}:\d{2}:\d{2} \d{2}\.\d{2}/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Сохранить черновик' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Валюта 1')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Завершить сессию' })).toBeInTheDocument()
    const started = await getSession(draft.id)
    expect(started?.startedAt).toBeDefined()
  })

  it('удаляет черновик со страницы сессии', async () => {
    const draft = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 100,
      balance2: 2,
    })

    renderSession(draft.id)
    await screen.findByRole('heading', { name: 'Торговая сессия' })
    fireEvent.click(screen.getByRole('button', { name: 'Удалить черновик' }))

    expect(await screen.findByRole('heading', { name: 'Торговые сессии' })).toBeInTheDocument()
    expect(await getSession(draft.id)).toBeUndefined()
  })

  it('завершает активную сессию без активных сделок сразу и показывает только чтение', async () => {
    const session = await createActiveSession()

    renderSession(session.id)
    await screen.findByRole('heading', { name: 'Торговая сессия' })
    await screen.findByRole('button', { name: 'Завершить сессию' })

    fireEvent.click(screen.getByRole('button', { name: 'Завершить сессию' }))

    expect(await screen.findByText('Сессия завершена: доступно только чтение.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Завершить сессию' })).not.toBeInTheDocument()
    expect(await screen.findByText(/Конец: \d{2}:\d{2}:\d{2}/)).toBeInTheDocument()
    const finished = await getSession(session.id)
    expect(finished?.status).toBe('finished')
    expect(finished?.endedAt).toBeDefined()
  })

  it('показывает предупреждение об активных сделках, даёт вернуться или закрыть с отменой сделок', async () => {
    const session = await createActiveSession()
    const deal = await createDeal(
      session.id,
      { direction: '1-to-2', amount: 60, rateX: 60, rateY: 1 },
      '2026-12-23T10:05:00.000Z',
    )

    renderSession(session.id)
    await screen.findByRole('heading', { name: 'Торговая сессия' })
    expect(await screen.findByText('ACTIVE')).toBeInTheDocument()
    expect(balanceValue('CHAO')).toBe('40')

    fireEvent.click(screen.getByRole('button', { name: 'Завершить сессию' }))
    const dialog = await screen.findByRole('dialog', {
      name: 'Завершить сессию с активными сделками?',
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Вернуться к сделкам' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect((await getSession(session.id))?.status).toBe('active')
    expect((await listDealsBySession(session.id))[0].status).toBe('ACTIVE')

    fireEvent.click(screen.getByRole('button', { name: 'Завершить сессию' }))
    const confirmDialog = await screen.findByRole('dialog', {
      name: 'Завершить сессию с активными сделками?',
    })
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Закрыть сессию' }))

    expect(await screen.findByText('Сессия завершена: доступно только чтение.')).toBeInTheDocument()
    await waitFor(() => {
      expect(balanceValue('CHAO')).toBe('100')
      expect(balanceValue('DIVI')).toBe('2')
    })
    const finished = await getSession(session.id)
    const [cancelledDeal] = await listDealsBySession(session.id)
    expect(finished?.status).toBe('finished')
    expect(finished?.endedAt).toBeDefined()
    expect(cancelledDeal).toMatchObject({ status: 'CANCELLED' })
    expect(cancelledDeal.endedAt).toBe(finished?.endedAt)
    expect(cancelledDeal.id).toBe(deal.id)
  })

  it('показывает остатки, сделку, даты в формате HH:MM:SS DD.MM и не показывает данные другой сессии', async () => {
    const session = await createActiveSession()
    await createDeal(
      session.id,
      { direction: '1-to-2', amount: 60, rateX: 60, rateY: 1 },
      '2026-12-23T10:05:00.000Z',
    )
    const draftB = await createDraft({
      currency1: 'CHAO',
      currency2: 'EXAL',
      balance1: 5,
      balance2: 0,
    })

    const { unmount } = renderSession(session.id)
    await screen.findByRole('heading', { name: 'Торговая сессия' })

    const dealsTable = screen.getByRole('table', { name: 'Сделки' })
    const row = within(dealsTable).getByText('ACTIVE').closest('tr')!
    expect(row).toHaveTextContent(formatDateTime('2026-12-23T10:05:00.000Z'))
    expect(row).toHaveTextContent('CHAO → DIVI')
    expect(row).toHaveTextContent('60:1')
    expect(row).toHaveTextContent('60 CHAO')
    expect(row).toHaveTextContent('1 DIVI')
    expect(row.querySelectorAll('input, select, textarea')).toHaveLength(0)
    expect(balanceValue('CHAO')).toBe('40')
    expect(balanceValue('DIVI')).toBe('2')

    unmount()
    renderSession(draftB.id)
    await screen.findByRole('heading', { name: 'Торговая сессия' })
    expect(screen.getByText('Сделок пока нет.')).toBeInTheDocument()
    expect(balanceValue('CHAO')).toBe('5')
    expect(balanceValue('EXAL')).toBe('0')
  })

  it('в режиме readonly скрывает редактирование, показывает предупреждение и обновляет данные', async () => {
    mockSessionLock('denied')
    const session = await createActiveSession()

    renderSession(session.id)
    await screen.findByRole('heading', { name: 'Торговая сессия' })
    const dialog = await screen.findByRole('dialog', { name: 'Сессия уже редактируется' })
    expect(within(dialog).getByText(SESSION_BUSY_WARNING)).toBeInTheDocument()
    expect(screen.queryByLabelText(/Количество/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Добавить сделку' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Завершить сессию' })).not.toBeInTheDocument()
    expect(balanceValue('CHAO')).toBe('100')

    await act(async () => {
      await createDeal(
        session.id,
        { direction: '1-to-2', amount: 60, rateX: 60, rateY: 1 },
        '2026-12-23T10:05:00.000Z',
      )
    })

    const dealsTable = await screen.findByRole('table', { name: 'Сделки' })
    expect(await within(dealsTable).findByText('ACTIVE')).toBeInTheDocument()
    await waitFor(() => {
      expect(balanceValue('CHAO')).toBe('40')
    })
    expect(screen.queryByLabelText(/Количество/)).not.toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Понятно' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'Добавить сделку' })).not.toBeInTheDocument()
  })

  it('без Web Locks API показывает сообщение и не даёт редактировать', async () => {
    mockSessionLock('unsupported')
    const session = await createActiveSession()

    renderSession(session.id)
    await screen.findByRole('heading', { name: 'Торговая сессия' })

    expect(await screen.findByText(SESSION_LOCK_UNSUPPORTED_MESSAGE)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Количество/)).not.toBeInTheDocument()
  })

  it('завершённая сессия не показывает элементы редактирования', async () => {
    const session = await createActiveSession()
    await finishSession(session.id, false, '2026-12-23T11:00:00.000Z')

    renderSession(session.id)
    await screen.findByRole('heading', { name: 'Торговая сессия' })

    expect(await screen.findByText('Сессия завершена: доступно только чтение.')).toBeInTheDocument()
    expect(screen.queryByLabelText(/Количество/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Завершить сессию' })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
