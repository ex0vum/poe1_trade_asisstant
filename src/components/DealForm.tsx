import { useId, useState, type FormEvent } from 'react'
import { createDeal } from '../db/dealsRepository'
import { calculateDealReserves } from '../domain/dealMath'
import type { DealDirection, SessionRecord } from '../domain/types'
import { parseInteger, parseRateInput, validateDealInput } from '../domain/validation'

type AmountSource = 'empty' | 'manual' | 'max'

export function DealForm({ session }: { session: SessionRecord }) {
  const [direction, setDirection] = useState<DealDirection>('1-to-2')
  const [amount, setAmount] = useState('')
  const [amountSource, setAmountSource] = useState<AmountSource>('empty')
  const [rate, setRate] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const amountInputId = useId()

  const sourceCurrency = direction === '1-to-2' ? session.currency1 : session.currency2
  const targetCurrency = direction === '1-to-2' ? session.currency2 : session.currency1
  const sourceBalance = direction === '1-to-2' ? session.balance1 : session.balance2
  const hasAvailableCurrency = session.balance1 > 0 || session.balance2 > 0

  const handleAmountChange = (nextAmount: string) => {
    setAmount(nextAmount)
    setAmountSource(nextAmount === '' ? 'empty' : 'manual')
  }

  const handleMaxClick = () => {
    setAmount(String(sourceBalance))
    setAmountSource('max')
  }

  const handleDirectionChange = (nextDirection: DealDirection) => {
    const nextSourceBalance = nextDirection === '1-to-2' ? session.balance1 : session.balance2
    if (nextSourceBalance === 0) {
      return
    }

    setDirection(nextDirection)
    if (amountSource === 'manual') {
      setAmount('')
      setAmountSource('empty')
    } else {
      setAmount(String(nextSourceBalance))
      setAmountSource('max')
    }
  }

  const parsedRate = parseRateInput(rate)
  const validationError =
    parsedRate === null
      ? 'Коэффициент должен быть задан двумя целыми положительными числами'
      : validateDealInput({
          amount,
          rateX: parsedRate.rateX,
          rateY: parsedRate.rateY,
          sourceBalance,
        })

  let preview: { received: number; reserve: number } | null = null
  if (parsedRate && validationError === null) {
    const parsedAmount = parseInteger(amount)
    if (parsedAmount !== null) {
      preview = calculateDealReserves(parsedAmount, parsedRate.rateX, parsedRate.rateY)
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!hasAvailableCurrency) {
      return
    }

    const nextErrors: string[] = []
    if (parsedRate === null) {
      nextErrors.push('Коэффициент должен быть задан двумя целыми положительными числами')
    }
    const currentValidationError =
      parsedRate === null
        ? validateDealInput({ amount, rateX: 0, rateY: 0, sourceBalance })
        : validateDealInput({
            amount,
            rateX: parsedRate.rateX,
            rateY: parsedRate.rateY,
            sourceBalance,
          })
    if (currentValidationError && !nextErrors.includes(currentValidationError)) {
      nextErrors.push(currentValidationError)
    }

    setErrors(nextErrors)
    if (nextErrors.length > 0 || parsedRate === null) {
      return
    }

    try {
      const deal = await createDeal(session.id, {
        direction,
        amount,
        rateX: parsedRate.rateX,
        rateY: parsedRate.rateY,
      })
      setAmount('')
      setAmountSource('empty')
      setRate('')
      setErrors([])

      const nextSourceBalance =
        direction === '1-to-2'
          ? session.balance1 - deal.reserveCurrency1
          : session.balance2 - deal.reserveCurrency2
      if (nextSourceBalance === 0) {
        const nextDirection: DealDirection = direction === '1-to-2' ? '2-to-1' : '1-to-2'
        const nextDirectionBalance =
          nextDirection === '1-to-2' ? session.balance1 : session.balance2
        if (nextDirectionBalance > 0) {
          setDirection(nextDirection)
          setAmount(String(nextDirectionBalance))
          setAmountSource('max')
        }
      }
    } catch (submitError) {
      setErrors([
        submitError instanceof Error ? submitError.message : 'Не удалось сохранить сделку',
      ])
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="flex flex-col text-sm text-slate-300">
          Направление
          <select
            value={direction}
            onChange={(event) => handleDirectionChange(event.target.value as DealDirection)}
            className="mt-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
          >
            <option value="1-to-2" disabled={session.balance1 === 0}>
              {session.currency1} → {session.currency2}
            </option>
            <option value="2-to-1" disabled={session.balance2 === 0}>
              {session.currency2} → {session.currency1}
            </option>
          </select>
        </label>

        <div className="flex flex-col text-sm text-slate-300">
          <label htmlFor={amountInputId}>Количество ({sourceCurrency})</label>
          <div className="mt-1 flex gap-2">
            <input
              id={amountInputId}
              value={amount}
              onChange={(event) => handleAmountChange(event.target.value)}
              inputMode="numeric"
              placeholder="60"
              className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
            />
            <button
              type="button"
              onClick={handleMaxClick}
              disabled={sourceBalance === 0}
              className="rounded border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              MAX
            </button>
          </div>
        </div>

        <label className="flex flex-col text-sm text-slate-300">
          Коэффициент ({sourceCurrency} : {targetCurrency})
          <input
            value={rate}
            onChange={(event) => setRate(event.target.value)}
            placeholder="60:1"
            className="mt-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
          />
        </label>
      </div>

      <p className="text-sm text-slate-400">
        Доступно: {sourceBalance} {sourceCurrency}
      </p>

      {preview && (
        <div className="rounded border border-slate-800 p-3 text-sm text-slate-300">
          <p>
            Получите: {preview.received} {targetCurrency}
          </p>
          <p>
            Резерв: {preview.reserve} {sourceCurrency}
          </p>
        </div>
      )}

      <button
        type="submit"
        disabled={!hasAvailableCurrency}
        className="rounded bg-sky-600 px-3 py-1 text-sm font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Добавить сделку
      </button>

      {errors.length > 0 && (
        <div role="alert" className="space-y-1 text-sm text-red-400">
          {errors.map((error) => (
            <p key={error}>{error}</p>
          ))}
        </div>
      )}
    </form>
  )
}
