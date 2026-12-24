import { describe, expect, it } from 'vitest'
import {
  applyDealCancellation,
  applyDealClosing,
  applyDealCreation,
  applyDealPartial,
  applyFinishActiveDealCancellations,
  getDealSides,
  getSourceCurrencySlot,
} from './balances'

const deal1to2 = {
  direction: '1-to-2' as const,
  reserveCurrency1: 60,
  reserveCurrency2: 1,
}

const deal2to1 = {
  direction: '2-to-1' as const,
  reserveCurrency1: 1,
  reserveCurrency2: 60,
}

describe('getDealSides', () => {
  it('маппит направление 1-to-2', () => {
    expect(getDealSides(deal1to2)).toEqual({
      sourceKey: 'balance1',
      targetKey: 'balance2',
      reserveSource: 60,
      reserveTarget: 1,
    })
    expect(getSourceCurrencySlot('1-to-2')).toBe('currency1')
  })

  it('маппит направление 2-to-1', () => {
    expect(getDealSides(deal2to1)).toEqual({
      sourceKey: 'balance2',
      targetKey: 'balance1',
      reserveSource: 60,
      reserveTarget: 1,
    })
    expect(getSourceCurrencySlot('2-to-1')).toBe('currency2')
  })
})

describe('изменение остатков сделками', () => {
  it('создание списывает резерв отдаваемой валюты', () => {
    expect(applyDealCreation({ balance1: 100, balance2: 2 }, deal1to2)).toEqual({
      balance1: 40,
      balance2: 2,
    })
    expect(applyDealCreation({ balance1: 2, balance2: 100 }, deal2to1)).toEqual({
      balance1: 2,
      balance2: 40,
    })
  })

  it('отмена возвращает резерв отдаваемой валюты', () => {
    expect(applyDealCancellation({ balance1: 40, balance2: 2 }, deal1to2)).toEqual({
      balance1: 100,
      balance2: 2,
    })
    expect(applyDealCancellation({ balance1: 2, balance2: 40 }, deal2to1)).toEqual({
      balance1: 2,
      balance2: 100,
    })
  })

  it('полное закрытие зачисляет получаемую валюту', () => {
    expect(applyDealClosing({ balance1: 40, balance2: 2 }, deal1to2)).toEqual({
      balance1: 40,
      balance2: 3,
    })
    expect(applyDealClosing({ balance1: 2, balance2: 40 }, deal2to1)).toEqual({
      balance1: 3,
      balance2: 40,
    })
  })

  it('частичное закрытие возвращает неиспользованный резерв и зачисляет полученное', () => {
    expect(
      applyDealPartial(
        { balance1: 0, balance2: 0 },
        { ...deal1to2, reserveCurrency1: 5, reserveCurrency2: 3 },
        3,
        2,
      ),
    ).toEqual({ balance1: 2, balance2: 2 })
    expect(applyDealPartial({ balance1: 40, balance2: 2 }, deal1to2, 0, 0)).toEqual({
      balance1: 100,
      balance2: 2,
    })
  })

  it('автоотмена при завершении возвращает резервы только активных сделок', () => {
    const balances = { balance1: 0, balance2: 0 }
    const deals = [
      { ...deal1to2, reserveCurrency1: 60, reserveCurrency2: 1, status: 'ACTIVE' as const },
      { ...deal2to1, reserveCurrency1: 2, reserveCurrency2: 20, status: 'ACTIVE' as const },
      { ...deal1to2, reserveCurrency1: 10, reserveCurrency2: 1, status: 'CLOSED' as const },
    ]

    expect(applyFinishActiveDealCancellations(balances, deals)).toEqual({
      balance1: 60,
      balance2: 20,
    })
  })

  it('не допускает отрицательный остаток и некорректные фактические суммы', () => {
    expect(() => applyDealCreation({ balance1: 10, balance2: 0 }, deal1to2)).toThrow()
    expect(() => applyDealPartial({ balance1: 0, balance2: 0 }, deal1to2, 61, 1)).toThrow()
    expect(() => applyDealPartial({ balance1: 0, balance2: 0 }, deal1to2, 1.5, 1)).toThrow()
  })
})
