import { calculateDealReserves } from './dealMath'

const CURRENCY_CODE_PATTERN = /^[A-Z]{4}$/
const INTEGER_PATTERN = /^\d+$/

/** Разбирает строку/число как целое неотрицательное safe-число. */
export function parseInteger(value: string | number): number | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 ? value : null
  }
  const trimmed = value.trim()
  if (!INTEGER_PATTERN.test(trimmed)) {
    return null
  }
  const parsed = Number(trimmed)
  return Number.isSafeInteger(parsed) ? parsed : null
}

export function validateCurrencyCode(value: string): string | null {
  if (!CURRENCY_CODE_PATTERN.test(value.trim())) {
    return 'Код валюты должен состоять из 4 заглавных латинских букв'
  }
  return null
}

export function validateCurrencyName(value: string): string | null {
  if (value.trim().length === 0) {
    return 'Укажите название валюты'
  }
  return null
}

export function validateBalance(value: string | number): string | null {
  if (parseInteger(value) === null) {
    return 'Остаток должен быть целым неотрицательным числом'
  }
  return null
}

export function validateDraftSession(input: {
  currency1: string
  currency2: string
  balance1: string | number
  balance2: string | number
}): string | null {
  if (!input.currency1.trim() || !input.currency2.trim()) {
    return 'Выберите обе валюты'
  }
  if (input.currency1 === input.currency2) {
    return 'Валюты в паре должны различаться'
  }

  const balance1 = parseInteger(input.balance1)
  const balance2 = parseInteger(input.balance2)
  if (balance1 === null || balance2 === null) {
    return 'Остаток должен быть целым неотрицательным числом'
  }
  if (balance1 === 0 && balance2 === 0) {
    return 'Хотя бы один остаток должен быть больше нуля'
  }
  return null
}

export function parseRateInput(value: string): { rateX: number; rateY: number } | null {
  const parts = value.split(':')
  if (parts.length !== 2) {
    return null
  }
  const rateX = parseInteger(parts[0])
  const rateY = parseInteger(parts[1])
  if (rateX === null || rateY === null || rateX <= 0 || rateY <= 0) {
    return null
  }
  return { rateX, rateY }
}

export function validateDealInput(input: {
  amount: string | number
  rateX: string | number
  rateY: string | number
  sourceBalance: number
}): string | null {
  const amount = parseInteger(input.amount)
  if (amount === null || amount <= 0) {
    return 'Количество должно быть целым положительным числом'
  }

  const rateX = parseInteger(input.rateX)
  const rateY = parseInteger(input.rateY)
  if (rateX === null || rateY === null || rateX <= 0 || rateY <= 0) {
    return 'Коэффициент должен быть задан двумя целыми положительными числами'
  }

  if (amount > input.sourceBalance) {
    return 'Недостаточно валюты на остатке'
  }

  try {
    const { received } = calculateDealReserves(amount, rateX, rateY)
    if (received < 1) {
      return 'Сумма слишком мала: получится меньше 1 единицы получаемой валюты'
    }
  } catch (error) {
    return error instanceof Error ? error.message : 'Некорректные параметры сделки'
  }

  return null
}

export function validatePartialInput(input: {
  spent: string | number
  received: string | number
  reserveSource: number
  reserveTarget: number
}): string | null {
  const spent = parseInteger(input.spent)
  const received = parseInteger(input.received)
  if (spent === null || received === null) {
    return 'Количество должно быть целым неотрицательным числом'
  }
  if (spent > input.reserveSource) {
    return 'Потрачено не может быть больше резерва отдаваемой валюты'
  }
  if (received > input.reserveTarget) {
    return 'Получено не может быть больше резерва получаемой валюты'
  }
  if (spent === 0 && received === 0) {
    return 'Укажите хотя бы одну ненулевую сумму'
  }
  if (spent === input.reserveSource && received === input.reserveTarget) {
    return 'Для полного закрытия используйте статус CLOSED'
  }
  return null
}
