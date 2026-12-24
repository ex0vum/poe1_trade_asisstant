import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  addCurrency,
  listCurrencies,
  removeCurrency,
  updateCurrency,
} from '../db/currenciesRepository'
import type { CurrencyType } from '../domain/types'

export function CurrenciesPage() {
  const currencies = useLiveQuery(() => listCurrencies(), [])
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [editingCode, setEditingCode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const resetForm = () => {
    setCode('')
    setName('')
    setEditingCode(null)
    setError(null)
  }

  const startEdit = (currency: CurrencyType) => {
    setCode(currency.code)
    setName(currency.name)
    setEditingCode(currency.code)
    setError(null)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    try {
      if (editingCode) {
        await updateCurrency(editingCode, code, name)
      } else {
        await addCurrency(code, name)
      }
      resetForm()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Не удалось сохранить валюту')
    }
  }

  const handleDelete = async (currencyCode: string) => {
    setError(null)
    try {
      await removeCurrency(currencyCode)
      if (editingCode === currencyCode) {
        resetForm()
      }
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Не удалось удалить валюту')
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <Link to="/" className="text-sm text-sky-400 hover:underline">
          ← К списку сессий
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">Справочник валют</h1>
      </section>

      <section
        aria-labelledby="currency-form-heading"
        className="rounded-lg border border-slate-800 p-4"
      >
        <h2 id="currency-form-heading" className="text-lg font-semibold">
          {editingCode ? 'Редактирование валюты' : 'Новая валюта'}
        </h2>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col text-sm text-slate-300">
              Код валюты
              <input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="TEST"
                maxLength={4}
                className="mt-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
              />
            </label>
            <label className="flex flex-col text-sm text-slate-300">
              Название валюты
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Test Currency"
                className="mt-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
              />
            </label>
            <button
              type="submit"
              className="rounded bg-sky-600 px-3 py-1 text-sm font-medium text-white hover:bg-sky-500"
            >
              {editingCode ? 'Сохранить' : 'Добавить валюту'}
            </button>
            {editingCode && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded border border-slate-700 px-3 py-1 text-sm text-slate-300"
              >
                Отмена
              </button>
            )}
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}
        </form>
      </section>

      <section aria-labelledby="currencies-list-heading">
        <h2 id="currencies-list-heading" className="text-lg font-semibold">
          Валюты
        </h2>

        {currencies === undefined ? (
          <p className="mt-3 text-slate-400">Загрузка…</p>
        ) : (
          <table aria-label="Справочник валют" className="mt-3 w-full text-left text-sm">
            <thead className="text-slate-400">
              <tr>
                <th className="py-1">Код</th>
                <th className="py-1">Название</th>
                <th className="py-1">Действия</th>
              </tr>
            </thead>
            <tbody>
              {currencies.map((currency) => (
                <tr key={currency.code} className="border-t border-slate-800">
                  <td className="py-1 font-mono">{currency.code}</td>
                  <td className="py-1">{currency.name}</td>
                  <td className="py-1">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(currency)}
                        aria-label={`Редактировать ${currency.code}`}
                        className="rounded border border-slate-700 px-2 py-0.5 text-xs text-slate-300"
                      >
                        Редактировать
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(currency.code)}
                        aria-label={`Удалить ${currency.code}`}
                        className="rounded border border-slate-700 px-2 py-0.5 text-xs text-red-300"
                      >
                        Удалить
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
