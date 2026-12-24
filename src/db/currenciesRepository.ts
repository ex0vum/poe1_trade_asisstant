import type { CurrencyType, SessionRecord } from '../domain/types'
import { validateCurrencyCode, validateCurrencyName } from '../domain/validation'
import { db } from './db'

const currenciesTable = () => db.table<CurrencyType, string>('currencies')
const sessionsTable = () => db.table<SessionRecord, string>('sessions')

async function isCurrencyUsed(code: string, sessions = sessionsTable()): Promise<boolean> {
  const count = await sessions
    .filter((session) => session.currency1 === code || session.currency2 === code)
    .count()
  return count > 0
}

export async function listCurrencies(): Promise<CurrencyType[]> {
  const currencies = await currenciesTable().toArray()
  return currencies.sort(
    (left, right) =>
      left.name.localeCompare(right.name, 'en') || left.code.localeCompare(right.code, 'en'),
  )
}

export async function getCurrency(code: string): Promise<CurrencyType | undefined> {
  return currenciesTable().get(code)
}

export async function addCurrency(codeInput: string, nameInput: string): Promise<CurrencyType> {
  const code = codeInput.trim()
  const name = nameInput.trim()
  const error = validateCurrencyCode(code) ?? validateCurrencyName(name)
  if (error) {
    throw new Error(error)
  }

  return db.transaction('rw', currenciesTable(), async () => {
    const currencies = currenciesTable()
    if (await currencies.get(code)) {
      throw new Error(`Валюта с кодом ${code} уже существует`)
    }
    const currency: CurrencyType = { code, name }
    await currencies.add(currency)
    return currency
  })
}

export async function updateCurrency(
  originalCode: string,
  codeInput: string,
  nameInput: string,
): Promise<CurrencyType> {
  const code = codeInput.trim()
  const name = nameInput.trim()
  const error = validateCurrencyCode(code) ?? validateCurrencyName(name)
  if (error) {
    throw new Error(error)
  }

  return db.transaction('rw', currenciesTable(), sessionsTable(), async () => {
    const currencies = currenciesTable()
    const existing = await currencies.get(originalCode)
    if (!existing) {
      throw new Error('Валюта не найдена')
    }
    if (await isCurrencyUsed(originalCode)) {
      throw new Error('Валюта используется в сессиях и не может быть изменена')
    }
    if (code !== originalCode && (await currencies.get(code))) {
      throw new Error(`Валюта с кодом ${code} уже существует`)
    }

    const updated: CurrencyType = { code, name }
    if (code !== originalCode) {
      await currencies.delete(originalCode)
      await currencies.add(updated)
    } else {
      await currencies.put(updated)
    }
    return updated
  })
}

export async function removeCurrency(code: string): Promise<void> {
  await db.transaction('rw', currenciesTable(), sessionsTable(), async () => {
    const currencies = currenciesTable()
    const existing = await currencies.get(code)
    if (!existing) {
      throw new Error('Валюта не найдена')
    }
    if (await isCurrencyUsed(code)) {
      throw new Error('Валюта используется в сессиях и не может быть удалена')
    }
    await currencies.delete(code)
  })
}

export async function isCurrencyUsedInSessions(code: string): Promise<boolean> {
  return isCurrencyUsed(code)
}
