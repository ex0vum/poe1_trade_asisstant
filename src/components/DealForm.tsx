import { useState, type FormEvent } from 'react'
import { createDeal } from '../db/dealsRepository'
import { calculateDealReserves } from '../domain/dealMath'
import type { DealDirection, SessionRecord } from '../domain/types'
import { parseInteger, parseRateInput, validateDealInput } from '../domain/validation'

export function DealForm({ session }: { session: SessionRecord }) {
  const [direction, setDirection] = useState<DealDirection>('1-to-2')
  const [amount, setAmount] = useState('')
  const [rate, setRate] = useState('')
  const [errors, setErrors] = useState<string[]>([])

  const sourceCurrency = direction === '1-to-2' ? session.currency1 : session.currency2
  const targetCurrency = direction === '1-to-2' ? session.currency2 : session.currency1
  const sourceBalance = direction === '1-to-2' ? session.balance1 : session.balance2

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
      await createDeal(session.id, {
        direction,
        amount,
        rateX: parsedRate.rateX,
        rateY: parsedRate.rateY,
      })
      setAmount('')
      setRate('')
      setErrors([])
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
            onChange={(event) => setDirection(event.target.value as DealDirection)}
            className="mt-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
          >
            <option value="1-to-2">
              {session.currency1} → {session.currency2}
            </option>
            <option value="2-to-1">
              {session.currency2} → {session.currency1}
            </option>
          </select>
        </label>

        <label className="flex flex-col text-sm text-slate-300">
          Количество ({sourceCurrency})
          <input
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="numeric"
            placeholder="60"
            className="mt-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
          />
        </label>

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
        className="rounded bg-sky-600 px-3 py-1 text-sm font-medium text-white hover:bg-sky-500"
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
