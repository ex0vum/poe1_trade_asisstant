import { beforeEach, describe, expect, it } from 'vitest'
import { resetDatabase } from '../test/resetDatabase'
import {
  cancelDeal,
  closeDeal,
  createDeal,
  listDealsBySession,
  partialDeal,
} from './dealsRepository'
import { getSession, createDraft, startSession } from './sessionsRepository'

async function createActiveSession(
  input = { currency1: 'CHAO', currency2: 'DIVI', balance1: 100, balance2: 2 },
) {
  const draft = await createDraft(input)
  return startSession(draft.id, '2026-12-23T10:00:00.000Z')
}

describe('dealsRepository', () => {
  beforeEach(async () => {
    await resetDatabase()
  })

  it('создаёт сделку ACTIVE, сохраняет поля и списывает резерв отдаваемой валюты', async () => {
    const session = await createActiveSession()

    const deal = await createDeal(
      session.id,
      { direction: '1-to-2', amount: '60', rateX: '60', rateY: '1' },
      '2026-12-23T10:05:00.000Z',
    )

    expect(deal).toMatchObject({
      sessionId: session.id,
      direction: '1-to-2',
      rateX: 60,
      rateY: 1,
      reserveCurrency1: 60,
      reserveCurrency2: 1,
      status: 'ACTIVE',
      startedAt: '2026-12-23T10:05:00.000Z',
    })
    expect(deal.endedAt).toBeUndefined()
    expect(deal.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(await getSession(session.id)).toMatchObject({ balance1: 40, balance2: 2 })
    expect(await listDealsBySession(session.id)).toEqual([deal])
  })

  it('рассчитывает резервы по примерам 61 и 3:2', async () => {
    const session = await createActiveSession()
    const deal61 = await createDeal(session.id, {
      direction: '1-to-2',
      amount: 61,
      rateX: 60,
      rateY: 1,
    })
    expect(deal61).toMatchObject({ reserveCurrency1: 60, reserveCurrency2: 1 })
    expect(await getSession(session.id)).toMatchObject({ balance1: 40, balance2: 2 })

    const session2 = await createActiveSession({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 5,
      balance2: 0,
    })
    const deal32 = await createDeal(session2.id, {
      direction: '1-to-2',
      amount: 5,
      rateX: 3,
      rateY: 2,
    })
    expect(deal32).toMatchObject({ reserveCurrency1: 5, reserveCurrency2: 3 })
    expect(await getSession(session2.id)).toMatchObject({ balance1: 0, balance2: 0 })
  })

  it('поддерживает обратное направление 2-to-1 и сопоставляет резервы валютам 1 и 2', async () => {
    const session = await createActiveSession({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 10,
      balance2: 1,
    })

    const deal = await createDeal(session.id, {
      direction: '2-to-1',
      amount: 1,
      rateX: 1,
      rateY: 60,
    })

    expect(deal).toMatchObject({
      direction: '2-to-1',
      reserveCurrency1: 60,
      reserveCurrency2: 1,
    })
    expect(await getSession(session.id)).toMatchObject({ balance1: 10, balance2: 0 })
  })

  it('отклоняет невалидный ввод, B=0, черновик и завершённую сессию', async () => {
    const draft = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 100,
      balance2: 2,
    })
    await expect(
      createDeal(draft.id, { direction: '1-to-2', amount: 10, rateX: 60, rateY: 1 }),
    ).rejects.toThrow(/активной/)

    const session = await startSession(draft.id, '2026-12-23T10:00:00.000Z')
    await expect(
      createDeal(session.id, { direction: '1-to-2', amount: 30, rateX: 60, rateY: 1 }),
    ).rejects.toThrow(/меньше 1/)
    await expect(
      createDeal(session.id, { direction: '1-to-2', amount: 101, rateX: 60, rateY: 1 }),
    ).rejects.toThrow(/Недостаточно/)
    await expect(
      createDeal(session.id, { direction: '1-to-2', amount: 0, rateX: 60, rateY: 1 }),
    ).rejects.toThrow(/Количество/)
    expect(await listDealsBySession(session.id)).toEqual([])
    expect(await getSession(session.id)).toMatchObject({ balance1: 100, balance2: 2 })
  })

  it('отменяет сделку, возвращает резерв и проставляет endedAt', async () => {
    const session = await createActiveSession()
    const deal = await createDeal(session.id, {
      direction: '1-to-2',
      amount: 60,
      rateX: 60,
      rateY: 1,
    })
    expect(await getSession(session.id)).toMatchObject({ balance1: 40, balance2: 2 })

    const cancelled = await cancelDeal(deal.id, '2026-12-23T10:10:00.000Z')

    expect(cancelled).toMatchObject({ status: 'CANCELLED', endedAt: '2026-12-23T10:10:00.000Z' })
    expect(await getSession(session.id)).toMatchObject({ balance1: 100, balance2: 2 })
    await expect(closeDeal(deal.id)).rejects.toThrow(/только активную/)
  })

  it('закрывает сделку, зачисляет получаемую валюту и не позволяет вернуть ACTIVE', async () => {
    const session = await createActiveSession()
    const deal = await createDeal(session.id, {
      direction: '1-to-2',
      amount: 60,
      rateX: 60,
      rateY: 1,
    })

    const closed = await closeDeal(deal.id, '2026-12-23T10:10:00.000Z')

    expect(closed).toMatchObject({ status: 'CLOSED', endedAt: '2026-12-23T10:10:00.000Z' })
    expect(await getSession(session.id)).toMatchObject({ balance1: 40, balance2: 3 })
    await expect(cancelDeal(deal.id)).rejects.toThrow(/только активную/)
    await expect(partialDeal(deal.id, 1, 1)).rejects.toThrow(/только активную/)
  })

  it('частично закрывает сделку: остатки 0/0 → 2/2, фактические суммы не хранятся', async () => {
    const session = await createActiveSession({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 5,
      balance2: 0,
    })
    const deal = await createDeal(session.id, {
      direction: '1-to-2',
      amount: 5,
      rateX: 3,
      rateY: 2,
    })
    expect(await getSession(session.id)).toMatchObject({ balance1: 0, balance2: 0 })

    const partial = await partialDeal(deal.id, 3, 2, '2026-12-23T10:10:00.000Z')

    expect(partial).toMatchObject({
      status: 'PARTIAL',
      endedAt: '2026-12-23T10:10:00.000Z',
      reserveCurrency1: 5,
      reserveCurrency2: 3,
    })
    expect('actualSpent' in partial).toBe(false)
    expect('actualReceived' in partial).toBe(false)
    expect(await getSession(session.id)).toMatchObject({ balance1: 2, balance2: 2 })
  })

  it('отклоняет некорректные суммы PARTIAL и не меняет сделку и остатки', async () => {
    const session = await createActiveSession({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 5,
      balance2: 0,
    })
    const deal = await createDeal(session.id, {
      direction: '1-to-2',
      amount: 5,
      rateX: 3,
      rateY: 2,
    })

    for (const [spent, received] of [
      [6, 2],
      [3, 4],
      [0, 0],
      [5, 3],
      [1.5, 2],
    ]) {
      await expect(partialDeal(deal.id, spent, received)).rejects.toThrow()
    }

    expect((await listDealsBySession(session.id))[0].status).toBe('ACTIVE')
    expect(await getSession(session.id)).toMatchObject({ balance1: 0, balance2: 0 })
  })

  it('сортирует сделки сессии по startedAt по убыванию', async () => {
    const session = await createActiveSession()
    const earlier = await createDeal(
      session.id,
      { direction: '1-to-2', amount: 10, rateX: 10, rateY: 1 },
      '2026-12-23T10:00:00.000Z',
    )
    const later = await createDeal(
      session.id,
      { direction: '1-to-2', amount: 10, rateX: 10, rateY: 1 },
      '2026-12-23T11:00:00.000Z',
    )

    expect((await listDealsBySession(session.id)).map((deal) => deal.id)).toEqual([
      later.id,
      earlier.id,
    ])
  })

  it('изолирует сделки разных сессий', async () => {
    const sessionA = await createActiveSession()
    const sessionB = await createActiveSession({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 100,
      balance2: 0,
    })
    const dealA = await createDeal(sessionA.id, {
      direction: '1-to-2',
      amount: 10,
      rateX: 10,
      rateY: 1,
    })
    const dealB = await createDeal(sessionB.id, {
      direction: '1-to-2',
      amount: 20,
      rateX: 10,
      rateY: 1,
    })

    expect(await listDealsBySession(sessionA.id)).toEqual([dealA])
    expect(await listDealsBySession(sessionB.id)).toEqual([dealB])
    expect(await listDealsBySession('session-c')).toEqual([])
  })
})
