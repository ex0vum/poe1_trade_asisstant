import { beforeEach, describe, expect, it } from 'vitest'
import { resetDatabase } from '../test/resetDatabase'
import {
  addCurrency,
  getCurrency,
  listCurrencies,
  removeCurrency,
  updateCurrency,
} from './currenciesRepository'
import { db } from './db'

describe('currenciesRepository', () => {
  beforeEach(async () => {
    await resetDatabase()
  })

  it('возвращает стартовый справочник из 174 валют с уникальными кодами', async () => {
    const currencies = await listCurrencies()

    expect(currencies).toHaveLength(174)
    expect(new Set(currencies.map((currency) => currency.code)).size).toBe(174)
    expect(await getCurrency('CHAO')).toEqual({ code: 'CHAO', name: 'Chaos Orb' })
    expect(await getCurrency('DIVI')).toEqual({ code: 'DIVI', name: 'Divine Orb' })
  })

  it('добавляет валюту с корректным кодом и названием', async () => {
    const created = await addCurrency('TEST', 'Test Currency')

    expect(created).toEqual({ code: 'TEST', name: 'Test Currency' })
    expect(await getCurrency('TEST')).toEqual(created)
  })

  it('отклоняет неверный формат кода, пустое название и дубликат кода', async () => {
    for (const code of ['chao', 'CHA', 'CHAOS', 'CHA0']) {
      await expect(addCurrency(code, 'Some Currency')).rejects.toThrow()
    }
    await expect(addCurrency('TEST', '   ')).rejects.toThrow()
    await expect(addCurrency('CHAO', 'Duplicate')).rejects.toThrow(/уже существует/)
    expect(await getCurrency('TEST')).toBeUndefined()
  })

  it('редактирует код и название неиспользуемой валюты', async () => {
    await addCurrency('TEST', 'Test Currency')

    const updated = await updateCurrency('TEST', 'TSTX', 'Test Currency 2')

    expect(updated).toEqual({ code: 'TSTX', name: 'Test Currency 2' })
    expect(await getCurrency('TEST')).toBeUndefined()
    expect(await getCurrency('TSTX')).toEqual(updated)
  })

  it('удаляет неиспользуемую валюту', async () => {
    await addCurrency('TEST', 'Test Currency')

    await removeCurrency('TEST')

    expect(await getCurrency('TEST')).toBeUndefined()
  })

  it('запрещает редактировать и удалять валюту, используемую в сессии', async () => {
    await db.table('sessions').add({
      id: 'session-1',
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 100,
      balance2: 2,
      status: 'draft',
    })

    await expect(updateCurrency('CHAO', 'CHAX', 'Chaos Orb X')).rejects.toThrow(/используется/)
    await expect(removeCurrency('CHAO')).rejects.toThrow(/используется/)
    expect(await getCurrency('CHAO')).toEqual({ code: 'CHAO', name: 'Chaos Orb' })
  })
})
