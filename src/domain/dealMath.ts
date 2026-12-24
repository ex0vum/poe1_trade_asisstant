export type DealReserves = {
  received: number
  reserve: number
}

/**
 * Считает получаемую валюту B = floor(A * Y / X) и резерв отдаваемой валюты
 * C = ceil(B * X / Y). Все вычисления целочисленные и защищены от переполнения.
 */
export function calculateDealReserves(amount: number, rateX: number, rateY: number): DealReserves {
  for (const value of [amount, rateX, rateY]) {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new Error('Некорректные параметры сделки')
    }
  }

  const receivedProduct = amount * rateY
  if (!Number.isSafeInteger(receivedProduct)) {
    throw new Error('Слишком большое значение')
  }

  const received = Math.floor(receivedProduct / rateX)
  if (received === 0) {
    return { received: 0, reserve: 0 }
  }

  const costProduct = received * rateX
  if (!Number.isSafeInteger(costProduct)) {
    throw new Error('Слишком большое значение')
  }

  return { received, reserve: Math.ceil(costProduct / rateY) }
}
