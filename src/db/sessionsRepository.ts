import { applyDealCancellation, type BalancePair } from '../domain/balances'
import type { CurrencyType, DealRecord, SessionRecord } from '../domain/types'
import { parseInteger, validateDraftSession } from '../domain/validation'
import { db } from './db'

const sessionsTable = () => db.table<SessionRecord, string>('sessions')
const dealsTable = () => db.table<DealRecord, string>('deals')
const currenciesTable = () => db.table<CurrencyType, string>('currencies')

export type DraftSessionInput = {
  currency1: string
  currency2: string
  balance1: string | number
  balance2: string | number
}

type NormalizedDraftInput = {
  currency1: string
  currency2: string
  balance1: number
  balance2: number
}

function normalizeDraftInput(input: DraftSessionInput): NormalizedDraftInput {
  const currency1 = input.currency1.trim()
  const currency2 = input.currency2.trim()
  const error = validateDraftSession({
    currency1,
    currency2,
    balance1: input.balance1,
    balance2: input.balance2,
  })
  if (error) {
    throw new Error(error)
  }

  return {
    currency1,
    currency2,
    balance1: parseInteger(input.balance1)!,
    balance2: parseInteger(input.balance2)!,
  }
}

async function assertCurrenciesExist(currency1: string, currency2: string) {
  const currencies = currenciesTable()
  if (!(await currencies.get(currency1))) {
    throw new Error(`Валюта ${currency1} не найдена в справочнике`)
  }
  if (!(await currencies.get(currency2))) {
    throw new Error(`Валюта ${currency2} не найдена в справочнике`)
  }
}

export async function createDraft(input: DraftSessionInput): Promise<SessionRecord> {
  const normalized = normalizeDraftInput(input)

  return db.transaction('rw', sessionsTable(), currenciesTable(), async () => {
    await assertCurrenciesExist(normalized.currency1, normalized.currency2)
    const session: SessionRecord = {
      id: crypto.randomUUID(),
      ...normalized,
      status: 'draft',
    }
    await sessionsTable().add(session)
    return session
  })
}

export async function updateDraft(id: string, input: DraftSessionInput): Promise<SessionRecord> {
  const normalized = normalizeDraftInput(input)

  return db.transaction('rw', sessionsTable(), currenciesTable(), async () => {
    const sessions = sessionsTable()
    const existing = await sessions.get(id)
    if (!existing) {
      throw new Error('Сессия не найдена')
    }
    if (existing.status !== 'draft') {
      throw new Error('Редактировать можно только черновик')
    }
    await assertCurrenciesExist(normalized.currency1, normalized.currency2)

    const updated: SessionRecord = { ...existing, ...normalized }
    await sessions.put(updated)
    return updated
  })
}

export async function deleteDraft(id: string): Promise<void> {
  await db.transaction('rw', sessionsTable(), async () => {
    const sessions = sessionsTable()
    const existing = await sessions.get(id)
    if (!existing) {
      throw new Error('Сессия не найдена')
    }
    if (existing.status !== 'draft') {
      throw new Error('Удалить можно только черновик')
    }
    await sessions.delete(id)
  })
}

export async function startSession(
  id: string,
  now: string = new Date().toISOString(),
): Promise<SessionRecord> {
  return db.transaction('rw', sessionsTable(), async () => {
    const sessions = sessionsTable()
    const existing = await sessions.get(id)
    if (!existing) {
      throw new Error('Сессия не найдена')
    }
    if (existing.status !== 'draft') {
      throw new Error('Начать можно только черновик')
    }

    const updated: SessionRecord = {
      ...existing,
      status: 'active',
      startedAt: now,
    }
    await sessions.put(updated)
    return updated
  })
}

export async function finishSession(
  id: string,
  confirmActiveDeals = false,
  now: string = new Date().toISOString(),
): Promise<SessionRecord> {
  return db.transaction('rw', sessionsTable(), dealsTable(), async () => {
    const sessions = sessionsTable()
    const deals = dealsTable()
    const existing = await sessions.get(id)
    if (!existing) {
      throw new Error('Сессия не найдена')
    }
    if (existing.status !== 'active') {
      throw new Error('Завершить можно только активную сессию')
    }

    const activeDeals = await deals
      .where('sessionId')
      .equals(id)
      .filter((deal) => deal.status === 'ACTIVE')
      .toArray()

    if (activeDeals.length > 0 && !confirmActiveDeals) {
      throw new Error('В сессии есть активные сделки')
    }

    let balances: BalancePair = {
      balance1: existing.balance1,
      balance2: existing.balance2,
    }

    for (const deal of activeDeals) {
      balances = applyDealCancellation(balances, deal)
      await deals.put({ ...deal, status: 'CANCELLED', endedAt: now })
    }

    const updated: SessionRecord = {
      ...existing,
      ...balances,
      status: 'finished',
      endedAt: now,
    }
    await sessions.put(updated)
    return updated
  })
}

export async function listSessions(): Promise<SessionRecord[]> {
  const sessions = await sessionsTable().toArray()
  const statusRank = { active: 0, draft: 1, finished: 2 } as const
  return sessions.sort(
    (left, right) =>
      statusRank[left.status] - statusRank[right.status] ||
      (right.startedAt ?? '').localeCompare(left.startedAt ?? '') ||
      left.id.localeCompare(right.id),
  )
}

export async function getSession(id: string): Promise<SessionRecord | undefined> {
  return sessionsTable().get(id)
}
