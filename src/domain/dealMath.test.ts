import { describe, expect, it } from 'vitest'
import { calculateDealReserves } from './dealMath'

describe('calculateDealReserves', () => {
  it('считает 60:1 при A=60', () => {
    expect(calculateDealReserves(60, 60, 1)).toEqual({ received: 1, reserve: 60 })
  })

  it('считает 60:1 при A=61 и оставляет 1 на остатке', () => {
    expect(calculateDealReserves(61, 60, 1)).toEqual({ received: 1, reserve: 60 })
  })

  it('округляет получаемую валюту вниз, а резерв — вверх: 3:2 при A=5', () => {
    expect(calculateDealReserves(5, 3, 2)).toEqual({ received: 3, reserve: 5 })
  })

  it('возвращает нулевую получаемую валюту при 30 и 60:1', () => {
    expect(calculateDealReserves(30, 60, 1)).toEqual({ received: 0, reserve: 0 })
  })

  it('считает минимальный курс 1:1', () => {
    expect(calculateDealReserves(1, 1, 1)).toEqual({ received: 1, reserve: 1 })
  })

  it('отклоняет неположительные и дробные параметры', () => {
    expect(() => calculateDealReserves(0, 1, 1)).toThrow()
    expect(() => calculateDealReserves(1, 0, 1)).toThrow()
    expect(() => calculateDealReserves(1, 1, 1.5)).toThrow()
    expect(() => calculateDealReserves(-1, 1, 1)).toThrow()
  })

  it('отклоняет переполнение safe integer', () => {
    expect(() => calculateDealReserves(Number.MAX_SAFE_INTEGER, 1, 2)).toThrow(/Слишком большое/)
  })
})
