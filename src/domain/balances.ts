import type { DealDirection, DealRecord, DealStatus } from './types'

export type BalancePair = {
  balance1: number
  balance2: number
}

type DealReserves = Pick<DealRecord, 'direction' | 'reserveCurrency1' | 'reserveCurrency2'>

export type DealSides = {
  sourceKey: 'balance1' | 'balance2'
  targetKey: 'balance1' | 'balance2'
  reserveSource: number
  reserveTarget: number
}

/** Сопоставляет направление сделки с валютами 1/2 сессии и резервами. */
export function getDealSides(deal: DealReserves): DealSides {
  if (deal.direction === '1-to-2') {
    return {
      sourceKey: 'balance1',
      targetKey: 'balance2',
      reserveSource: deal.reserveCurrency1,
      reserveTarget: deal.reserveCurrency2,
    }
  }
  return {
    sourceKey: 'balance2',
    targetKey: 'balance1',
    reserveSource: deal.reserveCurrency2,
    reserveTarget: deal.reserveCurrency1,
  }
}

function changeBalance(
  balances: BalancePair,
  key: 'balance1' | 'balance2',
  delta: number,
): BalancePair {
  const nextValue = balances[key] + delta
  if (!Number.isSafeInteger(nextValue) || nextValue < 0) {
    throw new Error('Остаток не может быть отрицательным')
  }
  return { ...balances, [key]: nextValue }
}

/** Создание сделки: списывает резерв отдаваемой валюты. */
export function applyDealCreation(balances: BalancePair, deal: DealReserves): BalancePair {
  const { sourceKey, reserveSource } = getDealSides(deal)
  return changeBalance(balances, sourceKey, -reserveSource)
}

/** Отмена сделки: возвращает резерв отдаваемой валюты. */
export function applyDealCancellation(balances: BalancePair, deal: DealReserves): BalancePair {
  const { sourceKey, reserveSource } = getDealSides(deal)
  return changeBalance(balances, sourceKey, reserveSource)
}

/** Закрытие сделки: зачисляет резерв получаемой валюты. */
export function applyDealClosing(balances: BalancePair, deal: DealReserves): BalancePair {
  const { targetKey, reserveTarget } = getDealSides(deal)
  return changeBalance(balances, targetKey, reserveTarget)
}

/** Частичное закрытие: возвращает неиспользованный резерв и зачисляет полученное. */
export function applyDealPartial(
  balances: BalancePair,
  deal: DealReserves,
  spent: number,
  received: number,
): BalancePair {
  const { sourceKey, targetKey, reserveSource } = getDealSides(deal)
  if (
    !Number.isSafeInteger(spent) ||
    !Number.isSafeInteger(received) ||
    spent < 0 ||
    received < 0
  ) {
    throw new Error('Некорректные фактические суммы')
  }
  if (spent > reserveSource) {
    throw new Error('Потрачено не может быть больше резерва отдаваемой валюты')
  }
  let next = changeBalance(balances, sourceKey, reserveSource - spent)
  next = changeBalance(next, targetKey, received)
  return next
}

/** Автоотмена всех активных сделок при завершении сессии. */
export function applyFinishActiveDealCancellations(
  balances: BalancePair,
  deals: ReadonlyArray<DealReserves & { status: DealStatus }>,
): BalancePair {
  return deals.reduce(
    (current, deal) => (deal.status === 'ACTIVE' ? applyDealCancellation(current, deal) : current),
    balances,
  )
}

export function getSourceCurrencySlot(direction: DealDirection): 'currency1' | 'currency2' {
  return direction === '1-to-2' ? 'currency1' : 'currency2'
}
