import { beforeEach, describe, expect, it } from 'vitest'
import { resetDatabase } from '../test/resetDatabase'
import { createDeal, listDealsBySession } from './dealsRepository'
import { db } from './db'
import {
  createDraft,
  deleteDraft,
  finishSession,
  getSession,
  listSessions,
  startSession,
  updateDraft,
} from './sessionsRepository'

describe('sessionsRepository', () => {
  beforeEach(async () => {
    await resetDatabase()
  })

  it('создаёт черновик с валютной парой и остатками без дат', async () => {
    const created = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: '100',
      balance2: '2',
    })

    expect(created.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(created).toMatchObject({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 100,
      balance2: 2,
      status: 'draft',
    })
    expect(created.startedAt).toBeUndefined()
    expect(created.endedAt).toBeUndefined()
    expect(await getSession(created.id)).toEqual(created)
    expect(await listSessions()).toEqual([created])
  })

  it('отклоняет невалидные пару, остатки и неизвестные валюты', async () => {
    await expect(
      createDraft({ currency1: 'CHAO', currency2: 'CHAO', balance1: 1, balance2: 2 }),
    ).rejects.toThrow(/различаться/)
    await expect(
      createDraft({ currency1: 'CHAO', currency2: 'DIVI', balance1: 0, balance2: 0 }),
    ).rejects.toThrow(/больше нуля/)
    await expect(
      createDraft({ currency1: 'CHAO', currency2: 'DIVI', balance1: 1.5, balance2: 2 }),
    ).rejects.toThrow(/целым/)
    await expect(
      createDraft({ currency1: 'QQQQ', currency2: 'DIVI', balance1: 1, balance2: 2 }),
    ).rejects.toThrow(/не найдена/)
    expect(await listSessions()).toEqual([])
  })

  it('редактирует черновик до старта и запрещает редактирование после старта', async () => {
    const draft = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 100,
      balance2: 2,
    })

    const updated = await updateDraft(draft.id, {
      currency1: 'CHAO',
      currency2: 'EXAL',
      balance1: 100,
      balance2: 3,
    })
    expect(updated).toMatchObject({ currency2: 'EXAL', balance2: 3, status: 'draft' })

    await startSession(draft.id, '2026-12-23T10:00:00.000Z')
    await expect(
      updateDraft(draft.id, { currency1: 'CHAO', currency2: 'DIVI', balance1: 1, balance2: 1 }),
    ).rejects.toThrow(/только черновик/)
  })

  it('удаляет черновик и запрещает удалять начатую или завершённую сессию', async () => {
    const draft = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 1,
      balance2: 0,
    })
    await deleteDraft(draft.id)
    expect(await getSession(draft.id)).toBeUndefined()

    const activeDraft = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 1,
      balance2: 0,
    })
    await startSession(activeDraft.id)
    await expect(deleteDraft(activeDraft.id)).rejects.toThrow(/только черновик/)

    await finishSession(activeDraft.id)
    await expect(deleteDraft(activeDraft.id)).rejects.toThrow(/только черновик/)
  })

  it('стартует сессию, проставляет startedAt и не даёт стартовать повторно', async () => {
    const draft = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 10,
      balance2: 0,
    })

    const started = await startSession(draft.id, '2026-12-23T10:00:00.000Z')

    expect(started.status).toBe('active')
    expect(started.startedAt).toBe('2026-12-23T10:00:00.000Z')
    expect(started.endedAt).toBeUndefined()
    await expect(startSession(draft.id)).rejects.toThrow(/только черновик/)
  })

  it('завершает активную сессию без активных сделок сразу', async () => {
    const draft = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 10,
      balance2: 0,
    })
    await startSession(draft.id, '2026-12-23T10:00:00.000Z')
    const freshDraft = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 1,
      balance2: 0,
    })
    await expect(finishSession(freshDraft.id)).rejects.toThrow(/только активную/)

    const finished = await finishSession(draft.id, false, '2026-12-23T11:00:00.000Z')
    expect(finished.status).toBe('finished')
    expect(finished.endedAt).toBe('2026-12-23T11:00:00.000Z')
  })

  it('требует подтверждения при активных сделках и отменяет их с возвратом резервов', async () => {
    const draft = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 100,
      balance2: 2,
    })
    const active = await startSession(draft.id, '2026-12-23T10:00:00.000Z')
    const deal = await createDeal(
      active.id,
      { direction: '1-to-2', amount: 60, rateX: 60, rateY: 1 },
      '2026-12-23T10:05:00.000Z',
    )
    expect((await getSession(active.id))?.balance1).toBe(40)

    await expect(finishSession(active.id, false, '2026-12-23T11:00:00.000Z')).rejects.toThrow(
      /активные сделки/,
    )
    expect((await getSession(active.id))?.status).toBe('active')

    const finished = await finishSession(active.id, true, '2026-12-23T11:00:00.000Z')
    expect(finished).toMatchObject({
      status: 'finished',
      endedAt: '2026-12-23T11:00:00.000Z',
      balance1: 100,
      balance2: 2,
    })
    expect(await listDealsBySession(active.id)).toEqual([
      { ...deal, status: 'CANCELLED', endedAt: '2026-12-23T11:00:00.000Z' },
    ])
  })

  it('сохраняет данные после повторного открытия БД', async () => {
    const created = await createDraft({
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 7,
      balance2: 1,
    })

    db.close()
    await db.open()

    expect(await getSession(created.id)).toEqual(created)
  })
})
