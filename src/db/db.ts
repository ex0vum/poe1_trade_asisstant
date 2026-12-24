import Dexie from 'dexie'
import type { Transaction } from 'dexie'
import currencySeed from './currencies.json'
import type { CurrencyType } from '../domain/types'

export const db = new Dexie('makler')

const LEGACY_STORES = {
  sessions: 'id, startedAt',
  deals: 'id, sessionId, [sessionId+createdAt]',
}

const CURRENT_STORES = {
  currencies: 'code, name',
  sessions: 'id, status, startedAt',
  deals: 'id, sessionId, startedAt, [sessionId+startedAt]',
}

async function seedCurrencies(tx: Transaction) {
  const currencies = tx.table<CurrencyType, string>('currencies')
  if ((await currencies.count()) === 0) {
    await currencies.bulkAdd(currencySeed)
  }
}

db.version(1).stores(LEGACY_STORES)
db.version(2)
  .stores(CURRENT_STORES)
  .upgrade(async (tx) => {
    await tx.table('sessions').clear()
    await tx.table('deals').clear()
    await seedCurrencies(tx)
  })

db.on('populate', (tx) => seedCurrencies(tx))
