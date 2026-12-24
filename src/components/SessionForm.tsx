import { useState, type FormEvent, type ReactNode } from 'react'
import type { CurrencyType } from '../domain/types'
import { validateDraftSession } from '../domain/validation'

export type SessionFormValues = {
  currency1: string
  currency2: string
  balance1: string
  balance2: string
}

type SessionFormProps = {
  currencies: CurrencyType[]
  initialValues?: Partial<SessionFormValues>
  submitLabel: string
  onSubmit: (values: SessionFormValues) => Promise<void>
  secondaryActions?: ReactNode
}

export function SessionForm({
  currencies,
  initialValues,
  submitLabel,
  onSubmit,
  secondaryActions,
}: SessionFormProps) {
  const [currency1, setCurrency1] = useState(initialValues?.currency1 ?? '')
  const [currency2, setCurrency2] = useState(initialValues?.currency2 ?? '')
  const [balance1, setBalance1] = useState(initialValues?.balance1 ?? '0')
  const [balance2, setBalance2] = useState(initialValues?.balance2 ?? '0')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    const validationError = validateDraftSession({ currency1, currency2, balance1, balance2 })
    if (validationError) {
      setError(validationError)
      return
    }

    try {
      await onSubmit({ currency1, currency2, balance1, balance2 })
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Не удалось сохранить сессию')
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset className="space-y-2 rounded border border-slate-800 p-3">
          <legend className="px-1 text-sm font-medium text-slate-300">Валюта 1</legend>
          <label className="flex flex-col text-sm text-slate-300">
            Валюта 1
            <select
              value={currency1}
              onChange={(event) => setCurrency1(event.target.value)}
              className="mt-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
            >
              <option value="">Выберите валюту</option>
              {currencies.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.code} — {currency.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col text-sm text-slate-300">
            Остаток 1
            <input
              value={balance1}
              onChange={(event) => setBalance1(event.target.value)}
              inputMode="numeric"
              className="mt-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
            />
          </label>
        </fieldset>

        <fieldset className="space-y-2 rounded border border-slate-800 p-3">
          <legend className="px-1 text-sm font-medium text-slate-300">Валюта 2</legend>
          <label className="flex flex-col text-sm text-slate-300">
            Валюта 2
            <select
              value={currency2}
              onChange={(event) => setCurrency2(event.target.value)}
              className="mt-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
            >
              <option value="">Выберите валюту</option>
              {currencies.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.code} — {currency.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col text-sm text-slate-300">
            Остаток 2
            <input
              value={balance2}
              onChange={(event) => setBalance2(event.target.value)}
              inputMode="numeric"
              className="mt-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
            />
          </label>
        </fieldset>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          className="rounded bg-sky-600 px-3 py-1 text-sm font-medium text-white hover:bg-sky-500"
        >
          {submitLabel}
        </button>
        {secondaryActions}
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
    </form>
  )
}
