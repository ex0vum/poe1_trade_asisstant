import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { SessionForm, type SessionFormValues } from '../components/SessionForm'
import { listCurrencies } from '../db/currenciesRepository'
import { createDraft, deleteDraft, listSessions } from '../db/sessionsRepository'
import type { SessionRecord, SessionStatus } from '../domain/types'

const STATUS_LABELS: Record<SessionStatus, string> = {
  draft: 'Черновик',
  active: 'Активная',
  finished: 'Завершённая',
}

export function SessionsPage() {
  const sessions = useLiveQuery(() => listSessions(), [])
  const currencies = useLiveQuery(() => listCurrencies(), [])
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  const handleCreate = async (values: SessionFormValues) => {
    const session = await createDraft(values)
    navigate(`/sessions/${session.id}`)
  }

  const handleDelete = async (session: SessionRecord) => {
    setError(null)
    try {
      await deleteDraft(session.id)
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Не удалось удалить черновик')
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-semibold">Торговые сессии</h1>
      </section>

      <section
        aria-labelledby="new-session-heading"
        className="rounded-lg border border-slate-800 p-4"
      >
        <h2 id="new-session-heading" className="text-lg font-semibold">
          Новая сессия
        </h2>

        {currencies === undefined ? (
          <p className="mt-3 text-slate-400">Загрузка справочника валют…</p>
        ) : (
          <div className="mt-4">
            <SessionForm
              currencies={currencies}
              submitLabel="Создать сессию"
              onSubmit={handleCreate}
            />
          </div>
        )}
      </section>

      <section aria-labelledby="saved-sessions-heading">
        <h2 id="saved-sessions-heading" className="text-lg font-semibold">
          Сохранённые сессии
        </h2>

        {error && (
          <p role="alert" className="mt-2 text-sm text-red-400">
            {error}
          </p>
        )}

        {sessions === undefined ? (
          <p className="mt-3 text-slate-400">Загрузка…</p>
        ) : sessions.length === 0 ? (
          <p className="mt-3 text-slate-400">Сессий пока нет.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {sessions.map((session) => (
              <li key={session.id} className="flex items-center gap-3">
                <Link
                  to={`/sessions/${session.id}`}
                  className="flex-1 rounded border border-slate-800 px-4 py-3 hover:border-sky-500"
                >
                  <span className="font-medium">{STATUS_LABELS[session.status]}</span>
                  <span className="ml-3 font-mono text-sm text-sky-300">
                    {session.currency1}/{session.currency2}
                  </span>
                  <span className="ml-3 text-sm text-slate-400">
                    {session.balance1} / {session.balance2}
                  </span>
                </Link>
                {session.status === 'draft' && (
                  <button
                    type="button"
                    onClick={() => handleDelete(session)}
                    aria-label={`Удалить черновик ${session.currency1}/${session.currency2}`}
                    className="rounded border border-slate-700 px-3 py-1 text-sm text-red-300"
                  >
                    Удалить
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
