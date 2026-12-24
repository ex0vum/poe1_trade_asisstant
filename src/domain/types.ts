export type CurrencyType = {
  code: string
  name: string
}

export type SessionStatus = 'draft' | 'active' | 'finished'

export type SessionRecord = {
  id: string
  currency1: string
  currency2: string
  balance1: number
  balance2: number
  status: SessionStatus
  startedAt?: string
  endedAt?: string
}

export type DealDirection = '1-to-2' | '2-to-1'

export type DealStatus = 'ACTIVE' | 'PARTIAL' | 'CLOSED' | 'CANCELLED'

export type DealRecord = {
  id: string
  sessionId: string
  direction: DealDirection
  rateX: number
  rateY: number
  reserveCurrency1: number
  reserveCurrency2: number
  status: DealStatus
  startedAt: string
  endedAt?: string
}
