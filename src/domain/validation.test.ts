import { describe, expect, it } from 'vitest'
import {
  parseInteger,
  parseRateInput,
  validateBalance,
  validateCurrencyCode,
  validateCurrencyName,
  validateDealInput,
  validateDraftSession,
  validatePartialInput,
} from './validation'

describe('validateCurrencyCode', () => {
  it('принимает 4 заглавные латинские буквы', () => {
    expect(validateCurrencyCode('CHAO')).toBeNull()
    expect(validateCurrencyCode('TEST')).toBeNull()
  })

  it('отклоняет неверный формат', () => {
    for (const code of ['chao', 'CHA', 'CHAOS', 'CHA0', 'CHA-', '']) {
      expect(validateCurrencyCode(code)).not.toBeNull()
    }
  })
})

describe('validateCurrencyName', () => {
  it('принимает непустое название и отклоняет пустое/пробельное', () => {
    expect(validateCurrencyName('Chaos Orb')).toBeNull()
    expect(validateCurrencyName('')).not.toBeNull()
    expect(validateCurrencyName('   ')).not.toBeNull()
  })
})

describe('parseInteger и validateBalance', () => {
  it('принимает целые неотрицательные значения', () => {
    expect(parseInteger('0')).toBe(0)
    expect(parseInteger('100')).toBe(100)
    expect(parseInteger(42)).toBe(42)
    expect(validateBalance('0')).toBeNull()
    expect(validateBalance('100')).toBeNull()
  })

  it('отклоняет дробные, отрицательные, нечисловые и небезопасные значения', () => {
    for (const value of ['1.5', '-3', '', 'abc', '1e3', 1.5, -3, Number.NaN]) {
      expect(parseInteger(value)).toBeNull()
      expect(validateBalance(value)).not.toBeNull()
    }
    expect(parseInteger('9007199254740992')).toBeNull()
  })
})

describe('validateDraftSession', () => {
  const valid = { currency1: 'CHAO', currency2: 'DIVI', balance1: '100', balance2: '0' }

  it('принимает пару разных валют и не оба нулевых остатка', () => {
    expect(validateDraftSession(valid)).toBeNull()
    expect(validateDraftSession({ ...valid, balance1: '0', balance2: '10' })).toBeNull()
  })

  it('отклоняет пустые валюты, одинаковые валюты и оба нулевых остатка', () => {
    expect(validateDraftSession({ ...valid, currency1: '' })).not.toBeNull()
    expect(validateDraftSession({ ...valid, currency2: '' })).not.toBeNull()
    expect(validateDraftSession({ ...valid, currency2: 'CHAO' })).toMatch(/различаться/)
    expect(validateDraftSession({ ...valid, balance1: '0', balance2: '0' })).toMatch(/больше нуля/)
  })

  it('отклоняет дробные и отрицательные остатки', () => {
    expect(validateDraftSession({ ...valid, balance1: '1.5' })).not.toBeNull()
    expect(validateDraftSession({ ...valid, balance2: '-3' })).not.toBeNull()
  })
})

describe('parseRateInput', () => {
  it('разбирает коэффициент X:Y', () => {
    expect(parseRateInput('60:1')).toEqual({ rateX: 60, rateY: 1 })
    expect(parseRateInput(' 3 : 2 ')).toEqual({ rateX: 3, rateY: 2 })
  })

  it('отклоняет неверные коэффициенты', () => {
    for (const value of ['60', '60:', ':1', '1:2:3', '60:0', '0:1', '-1:2', '1.5:2', 'a:b']) {
      expect(parseRateInput(value)).toBeNull()
    }
  })
})

describe('validateDealInput', () => {
  const base = { rateX: 60, rateY: 1, sourceBalance: 100 }

  it('принимает корректные параметры и примеры из спек', () => {
    expect(validateDealInput({ ...base, amount: '60' })).toBeNull()
    expect(validateDealInput({ ...base, amount: '61' })).toBeNull()
    expect(validateDealInput({ amount: '5', rateX: 3, rateY: 2, sourceBalance: 5 })).toBeNull()
  })

  it('отклоняет нулевую получаемую валюту', () => {
    expect(validateDealInput({ ...base, amount: '30' })).toMatch(/меньше 1/)
  })

  it('отклоняет превышение остатка', () => {
    expect(validateDealInput({ ...base, amount: '25', sourceBalance: 10 })).toMatch(/Недостаточно/)
  })

  it('отклоняет некорректные A, X и Y', () => {
    for (const amount of ['0', '-1', '1.5', '', 'abc']) {
      expect(validateDealInput({ ...base, amount })).toMatch(/Количество/)
    }
    for (const [rateX, rateY] of [
      [0, 1],
      [1, 0],
      [-1, 1],
      [1.5, 1],
      ['1', ''],
    ] as Array<[string | number, string | number]>) {
      expect(validateDealInput({ ...base, amount: '10', rateX, rateY })).toMatch(/Коэффициент/)
    }
  })

  it('отклоняет переполнение', () => {
    expect(
      validateDealInput({
        amount: Number.MAX_SAFE_INTEGER,
        rateX: 1,
        rateY: 2,
        sourceBalance: Number.MAX_SAFE_INTEGER,
      }),
    ).toMatch(/Слишком большое/)
  })
})

describe('validatePartialInput', () => {
  const base = { reserveSource: 5, reserveTarget: 3 }

  it('принимает корректные фактические суммы', () => {
    expect(validatePartialInput({ ...base, spent: '3', received: '2' })).toBeNull()
    expect(validatePartialInput({ ...base, spent: '5', received: '2' })).toBeNull()
    expect(validatePartialInput({ ...base, spent: '3', received: '3' })).toBeNull()
    expect(validatePartialInput({ ...base, spent: '0', received: '1' })).toBeNull()
  })

  it('отклоняет превышение резервов, оба нуля и полное закрытие', () => {
    expect(validatePartialInput({ ...base, spent: '6', received: '2' })).not.toBeNull()
    expect(validatePartialInput({ ...base, spent: '3', received: '4' })).not.toBeNull()
    expect(validatePartialInput({ ...base, spent: '0', received: '0' })).toMatch(/ненулевую/)
    expect(validatePartialInput({ ...base, spent: '5', received: '3' })).toMatch(/CLOSED/)
  })

  it('отклоняет дробные и отрицательные значения', () => {
    expect(validatePartialInput({ ...base, spent: '1.5', received: '2' })).not.toBeNull()
    expect(validatePartialInput({ ...base, spent: '-1', received: '2' })).not.toBeNull()
  })
})
