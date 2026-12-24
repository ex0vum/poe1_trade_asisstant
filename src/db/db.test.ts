import Dexie from 'dexie'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db } from './db'

async function createLegacyDatabase() {
  const legacy = new Dexie('makler')
  legacy.version(1).stores({
    sessions: 'id, startedAt',
    deals: 'id, sessionId, [sessionId+createdAt]',
  })
  await legacy.open()
  await legacy.table('sessions').add({
    id: 'old-session',
    startedAt: '2026-12-22T10:00:00.000Z',
    initialBalances: { chaos: 100 },
  })
  await legacy.table('deals').add({
    id: 'old-deal',
    sessionId: 'old-session',
    createdAt: '2026-12-22T10:05:00.000Z',
    payCurrency: 'chaos',
    payAmount: 10,
    getCurrency: 'divine',
    getAmount: 1,
  })
  legacy.close()
}

describe('db schema', () => {
  beforeAll(async () => {
    db.close()
    await db.delete()
    await createLegacyDatabase()
    await db.open()
  })

  afterAll(async () => {
    db.close()
    await db.delete()
  })

  it('opens the database with the currencies, sessions and deals stores', () => {
    expect(db.isOpen()).toBe(true)
    expect(db.tables.map((table) => table.name).sort()).toEqual(['currencies', 'deals', 'sessions'])
  })

  it('declares primary key and indexes for currencies', () => {
    const currencies = db.table('currencies')

    expect(currencies.schema.primKey.keyPath).toBe('code')
    expect(currencies.schema.indexes.map((index) => index.name)).toEqual(['name'])
  })

  it('declares primary key and indexes for sessions', () => {
    const sessions = db.table('sessions')

    expect(sessions.schema.primKey.keyPath).toBe('id')
    expect(sessions.schema.indexes.map((index) => index.name)).toEqual(['status', 'startedAt'])
  })

  it('declares primary key and indexes for deals including the compound index', () => {
    const deals = db.table('deals')

    expect(deals.schema.primKey.keyPath).toBe('id')
    expect(deals.schema.indexes.map((index) => index.name)).toEqual([
      'sessionId',
      'startedAt',
      '[sessionId+startedAt]',
    ])
  })

  it('clears legacy sessions and deals during upgrade to v2', async () => {
    expect(await db.table('sessions').count()).toBe(0)
    expect(await db.table('deals').count()).toBe(0)
  })

  it('seeds 174 currencies on upgrade and on a fresh database', async () => {
    expect(await db.table('currencies').count()).toBe(174)
    expect(await db.table('currencies').get('CHAO')).toEqual({ code: 'CHAO', name: 'Chaos Orb' })

    db.close()
    await db.delete()
    await db.open()

    expect(await db.table('currencies').count()).toBe(174)
    const codes = (await db.table('currencies').toArray()).map((item) => item.code)
    expect(new Set(codes).size).toBe(174)
    expect(await db.table('currencies').get('DIVI')).toEqual({ code: 'DIVI', name: 'Divine Orb' })
  })
})
