import {
  applyDealCancellation,
  applyDealClosing,
  applyDealCreation,
  applyDealPartial,
  getDealSides,
  type BalancePair,
} from '../domain/balances'
import { calculateDealReserves } from '../domain/dealMath'
import type { DealDirection, DealRecord, SessionRecord } from '../domain/types'
import { parseInteger, validateDealInput, validatePartialInput } from '../domain/validation'
import { db } from './db'

const dealsTable = () => db.table<DealRecord, string>('deals')
const sessionsTable = () => db.table<SessionRecord, string>('sessions')

export type CreateDealInput = {
  direction: DealDirection
  amount: string | number
  rateX: string | number
  rateY: string | number
}

function isDealDirection(value: string): value is DealDirection {
  return value === '1-to-2' || value === '2-to-1'
}

export async function createDeal(
  sessionId: string,
  input: CreateDealInput,
  now: string = new Date().toISOString(),
): Promise<DealRecord> {
  if (!isDealDirection(input.direction)) {
    throw new Error('Некорректное направление сделки')
  }

  return db.transaction('rw', sessionsTable(), dealsTable(), async () => {
    const sessions = sessionsTable()
    const session = await sessions.get(sessionId)
    if (!session) {
      throw new Error('Сессия не найдена')
    }
    if (session.status !== 'active') {
      throw new Error('Сделки можно создавать только в активной сессии')
    }

    const sourceBalance = input.direction === '1-to-2' ? session.balance1 : session.balance2
    const validationError = validateDealInput({
      amount: input.amount,
      rateX: input.rateX,
      rateY: input.rateY,
      sourceBalance,
    })
    if (validationError) {
      throw new Error(validationError)
    }

    const amount = parseInteger(input.amount)!
    const rateX = parseInteger(input.rateX)!
    const rateY = parseInteger(input.rateY)!
    const { received, reserve } = calculateDealReserves(amount, rateX, rateY)

    const reserveCurrency1 = input.direction === '1-to-2' ? reserve : received
    const reserveCurrency2 = input.direction === '1-to-2' ? received : reserve

    const deal: DealRecord = {
      id: crypto.randomUUID(),
      sessionId,
      direction: input.direction,
      rateX,
      rateY,
      reserveCurrency1,
      reserveCurrency2,
      status: 'ACTIVE',
      startedAt: now,
    }

    const balances: BalancePair = {
      balance1: session.balance1,
      balance2: session.balance2,
    }
    const nextBalances = applyDealCreation(balances, deal)

    await dealsTable().add(deal)
    await sessions.put({ ...session, ...nextBalances })
    return deal
  })
}

async function updateActiveDeal(
  dealId: string,
  now: string,
  nextStatus: 'CLOSED' | 'CANCELLED' | 'PARTIAL',
  applyBalances: (balances: BalancePair, deal: DealRecord) => BalancePair,
): Promise<DealRecord> {
  return db.transaction('rw', sessionsTable(), dealsTable(), async () => {
    const deals = dealsTable()
    const sessions = sessionsTable()
    const deal = await deals.get(dealId)
    if (!deal) {
      throw new Error('Сделка не найдена')
    }
    if (deal.status !== 'ACTIVE') {
      throw new Error('Изменять можно только активную сделку')
    }
    const session = await sessions.get(deal.sessionId)
    if (!session) {
      throw new Error('Сессия не найдена')
    }
    if (session.status !== 'active') {
      throw new Error('Сессия не активна')
    }

    const balances: BalancePair = {
      balance1: session.balance1,
      balance2: session.balance2,
    }
    const nextBalances = applyBalances(balances, deal)
    const updatedDeal: DealRecord = { ...deal, status: nextStatus, endedAt: now }

    await deals.put(updatedDeal)
    await sessions.put({ ...session, ...nextBalances })
    return updatedDeal
  })
}

export async function cancelDeal(
  dealId: string,
  now: string = new Date().toISOString(),
): Promise<DealRecord> {
  return updateActiveDeal(dealId, now, 'CANCELLED', (balances, deal) =>
    applyDealCancellation(balances, deal),
  )
}

export async function closeDeal(
  dealId: string,
  now: string = new Date().toISOString(),
): Promise<DealRecord> {
  return updateActiveDeal(dealId, now, 'CLOSED', (balances, deal) =>
    applyDealClosing(balances, deal),
  )
}

export async function partialDeal(
  dealId: string,
  spentInput: string | number,
  receivedInput: string | number,
  now: string = new Date().toISOString(),
): Promise<DealRecord> {
  return db.transaction('rw', sessionsTable(), dealsTable(), async () => {
    const deals = dealsTable()
    const sessions = sessionsTable()
    const deal = await deals.get(dealId)
    if (!deal) {
      throw new Error('Сделка не найдена')
    }
    if (deal.status !== 'ACTIVE') {
      throw new Error('Изменять можно только активную сделку')
    }
    const session = await sessions.get(deal.sessionId)
    if (!session) {
      throw new Error('Сессия не найдена')
    }
    if (session.status !== 'active') {
      throw new Error('Сессия не активна')
    }

    const sides = getDealSides(deal)
    const validationError = validatePartialInput({
      spent: spentInput,
      received: receivedInput,
      reserveSource: sides.reserveSource,
      reserveTarget: sides.reserveTarget,
    })
    if (validationError) {
      throw new Error(validationError)
    }

    const spent = parseInteger(spentInput)!
    const received = parseInteger(receivedInput)!
    const balances: BalancePair = {
      balance1: session.balance1,
      balance2: session.balance2,
    }
    const nextBalances = applyDealPartial(balances, deal, spent, received)
    const updatedDeal: DealRecord = { ...deal, status: 'PARTIAL', endedAt: now }

    await deals.put(updatedDeal)
    await sessions.put({ ...session, ...nextBalances })
    return updatedDeal
  })
}

export async function listDealsBySession(sessionId: string): Promise<DealRecord[]> {
  const deals = await dealsTable().where('sessionId').equals(sessionId).sortBy('startedAt')
  return deals.reverse()
}
