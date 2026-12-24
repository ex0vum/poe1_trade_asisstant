import { beforeEach, describe, expect, it } from 'vitest'
import {
  addCurrency,
  listCurrencies,
  removeCurrency,
  updateCurrency,
} from '../db/currenciesRepository'
import { db } from '../db/db'
import {
  cancelDeal,
  closeDeal,
  createDeal,
  listDealsBySession,
  partialDeal,
} from '../db/dealsRepository'
import { createDraft, finishSession, getSession, startSession } from '../db/sessionsRepository'
import { resetDatabase } from './resetDatabase'

async function reopenDatabase() {
  db.close()
  await db.open()
}

describe('сохранение данных между перезагрузками', () => {
  beforeEach(async () => {
    await resetDatabase()
  })

  it('сохраняет справочник валют, сессию, закрытую сделку и остатки после переоткрытия БД', async () => {
    const draft = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 100,
      balance2: 2,
    })
    await startSession(draft.id, '2026-12-23T10:00:00.000Z')
    const deal = await createDeal(
      draft.id,
      { direction: '1-to-2', amount: 60, rateX: 60, rateY: 1 },
      '2026-12-23T10:05:00.000Z',
    )
    await closeDeal(deal.id, '2026-12-23T10:10:00.000Z')

    await reopenDatabase()

    expect(await db.table('currencies').count()).toBe(174)
    expect(await getSession(draft.id)).toMatchObject({
      status: 'active',
      balance1: 40,
      balance2: 3,
    })
    expect(await listDealsBySession(draft.id)).toEqual([
      expect.objectContaining({ status: 'CLOSED', endedAt: '2026-12-23T10:10:00.000Z' }),
    ])
  })

  it('сохраняет изменения справочника после переоткрытия БД', async () => {
    await addCurrency('TEST', 'Test Currency')
    await updateCurrency('TEST', 'TSTX', 'Test Currency 2')
    await addCurrency('TEMP', 'Temporary')
    await removeCurrency('TEMP')

    await reopenDatabase()

    const currencies = await listCurrencies()
    expect(currencies.some((currency) => currency.code === 'TEST')).toBe(false)
    expect(currencies.find((currency) => currency.code === 'TSTX')).toEqual({
      code: 'TSTX',
      name: 'Test Currency 2',
    })
    expect(currencies.some((currency) => currency.code === 'TEMP')).toBe(false)
  })

  it('сохраняет остатки после PARTIAL и отмены сделки', async () => {
    const draft = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 5,
      balance2: 0,
    })
    await startSession(draft.id, '2026-12-23T10:00:00.000Z')
    const deal = await createDeal(
      draft.id,
      { direction: '1-to-2', amount: 5, rateX: 3, rateY: 2 },
      '2026-12-23T10:05:00.000Z',
    )
    await partialDeal(deal.id, 3, 2, '2026-12-23T10:10:00.000Z')

    await reopenDatabase()

    expect(await getSession(draft.id)).toMatchObject({ balance1: 2, balance2: 2 })
    const [restoredDeal] = await listDealsBySession(draft.id)
    expect(restoredDeal.status).toBe('PARTIAL')
    expect('actualSpent' in restoredDeal).toBe(false)

    const draft2 = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 100,
      balance2: 2,
    })
    await startSession(draft2.id, '2026-12-23T10:00:00.000Z')
    const deal2 = await createDeal(
      draft2.id,
      { direction: '1-to-2', amount: 60, rateX: 60, rateY: 1 },
      '2026-12-23T10:05:00.000Z',
    )
    await cancelDeal(deal2.id, '2026-12-23T10:10:00.000Z')

    await reopenDatabase()

    expect(await getSession(draft2.id)).toMatchObject({ balance1: 100, balance2: 2 })
    expect((await listDealsBySession(draft2.id))[0].status).toBe('CANCELLED')
  })

  it('сохраняет завершение сессии с автоотменой активных сделок', async () => {
    const draft = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 100,
      balance2: 2,
    })
    await startSession(draft.id, '2026-12-23T10:00:00.000Z')
    const deal = await createDeal(
      draft.id,
      { direction: '1-to-2', amount: 60, rateX: 60, rateY: 1 },
      '2026-12-23T10:05:00.000Z',
    )
    await finishSession(draft.id, true, '2026-12-23T11:00:00.000Z')

    await reopenDatabase()

    expect(await getSession(draft.id)).toMatchObject({
      status: 'finished',
      endedAt: '2026-12-23T11:00:00.000Z',
      balance1: 100,
      balance2: 2,
    })
    expect(await listDealsBySession(draft.id)).toEqual([
      { ...deal, status: 'CANCELLED', endedAt: '2026-12-23T11:00:00.000Z' },
    ])
  })
})
