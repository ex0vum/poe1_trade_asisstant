import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { DealForm } from '../components/DealForm'
import { Modal } from '../components/Modal'
import { SessionForm, type SessionFormValues } from '../components/SessionForm'
import { listCurrencies } from '../db/currenciesRepository'
import { cancelDeal, closeDeal, listDealsBySession, partialDeal } from '../db/dealsRepository'
import {
  deleteDraft,
  finishSession,
  getSession,
  startSession,
  updateDraft,
} from '../db/sessionsRepository'
import { getDealSides } from '../domain/balances'
import { formatDateTime } from '../domain/format'
import { SESSION_BUSY_WARNING, SESSION_LOCK_UNSUPPORTED_MESSAGE } from '../domain/messages'
import type { DealRecord, SessionRecord, SessionStatus } from '../domain/types'
import { validatePartialInput } from '../domain/validation'
import { useSessionLock } from '../hooks/useSessionLock'

const STATUS_LABELS: Record<SessionStatus, string> = {
  draft: 'Черновик',
  active: 'Активная',
  finished: 'Завершённая',
}

function directionLabel(session: SessionRecord, deal: DealRecord): string {
  return deal.direction === '1-to-2'
    ? `${session.currency1} → ${session.currency2}`
    : `${session.currency2} → ${session.currency1}`
}

function PartialDealModal({
  session,
  deal,
  onClose,
}: {
  session: SessionRecord
  deal: DealRecord
  onClose: () => void
}) {
  const [spent, setSpent] = useState('')
  const [received, setReceived] = useState('')
  const [error, setError] = useState<string | null>(null)
  const sides = getDealSides(deal)
  const sourceCurrency = sides.sourceKey === 'balance1' ? session.currency1 : session.currency2
  const targetCurrency = sides.targetKey === 'balance1' ? session.currency1 : session.currency2

  const handleSubmit = async () => {
    setError(null)
    const validationError = validatePartialInput({
      spent,
      received,
      reserveSource: sides.reserveSource,
      reserveTarget: sides.reserveTarget,
    })
    if (validationError) {
      setError(validationError)
      return
    }

    try {
      await partialDeal(deal.id, spent, received)
      onClose()
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : 'Не удалось закрыть сделку частично',
      )
    }
  }

  return (
    <Modal title="Частичное закрытие сделки">
      <div className="space-y-3">
        <p>
          Резерв: {sides.reserveSource} {sourceCurrency} → {sides.reserveTarget} {targetCurrency}
        </p>
        <label className="flex flex-col text-sm text-slate-300">
          Потрачено ({sourceCurrency})
          <input
            value={spent}
            onChange={(event) => setSpent(event.target.value)}
            inputMode="numeric"
            className="mt-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
          />
        </label>
        <label className="flex flex-col text-sm text-slate-300">
          Получено ({targetCurrency})
          <input
            value={received}
            onChange={(event) => setReceived(event.target.value)}
            inputMode="numeric"
            className="mt-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-700 px-3 py-1 text-sm text-slate-300"
          >
            Отмена
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="rounded bg-sky-600 px-3 py-1 text-sm font-medium text-white hover:bg-sky-500"
          >
            Подтвердить
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function SessionPage() {
  const { sessionId = '' } = useParams()
  const navigate = useNavigate()
  const session = useLiveQuery(async () => (await getSession(sessionId)) ?? null, [sessionId])
  const deals = useLiveQuery(() => listDealsBySession(sessionId), [sessionId])
  const currencies = useLiveQuery(() => listCurrencies(), [])
  const lockStatus = useSessionLock(sessionId)
  const [warningDismissedFor, setWarningDismissedFor] = useState<string | null>(null)
  const [showFinishWarning, setShowFinishWarning] = useState(false)
  const [partialDealTarget, setPartialDealTarget] = useState<DealRecord | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  if (session === undefined || deals === undefined || currencies === undefined) {
    return <p className="text-slate-400">Загрузка…</p>
  }

  if (session === null) {
    return (
      <section>
        <Link to="/" className="text-sm text-sky-400 hover:underline">
          ← К списку сессий
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">Сессия не найдена</h1>
      </section>
    )
  }

  const currencyName = (code: string) =>
    currencies.find((currency) => currency.code === code)?.name ?? code
  const isFinished = session.status === 'finished'
  const canEdit = lockStatus === 'editing' && !isFinished
  const showBusyWarning =
    !isFinished && lockStatus === 'readonly' && warningDismissedFor !== session.id
  const activeDeals = deals.filter((deal) => deal.status === 'ACTIVE')

  const handleDraftSubmit = async (values: SessionFormValues) => {
    await updateDraft(session.id, values)
  }

  const handleStart = async () => {
    setActionError(null)
    try {
      await startSession(session.id)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Не удалось начать сессию')
    }
  }

  const handleDeleteDraft = async () => {
    setActionError(null)
    try {
      await deleteDraft(session.id)
      navigate('/')
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Не удалось удалить черновик')
    }
  }

  const handleFinishClick = async () => {
    setActionError(null)
    if (activeDeals.length > 0) {
      setShowFinishWarning(true)
      return
    }
    try {
      await finishSession(session.id)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Не удалось завершить сессию')
    }
  }

  const handleFinishConfirm = async () => {
    setActionError(null)
    try {
      await finishSession(session.id, true)
      setShowFinishWarning(false)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Не удалось завершить сессию')
    }
  }

  const runDealAction = async (action: () => Promise<unknown>) => {
    setActionError(null)
    try {
      await action()
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Не удалось изменить сделку')
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <Link to="/" className="text-sm text-sky-400 hover:underline">
          ← К списку сессий
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">Торговая сессия</h1>
        <p className="mt-1 text-sm text-slate-400">
          {session.currency1} / {session.currency2} · {STATUS_LABELS[session.status]}
        </p>
        {session.startedAt && (
          <p className="mt-1 text-sm text-slate-400">Начало: {formatDateTime(session.startedAt)}</p>
        )}
        {session.endedAt && (
          <p className="mt-1 text-sm text-slate-400">Конец: {formatDateTime(session.endedAt)}</p>
        )}
      </section>

      <section aria-labelledby="balances-heading">
        <h2 id="balances-heading" className="text-lg font-semibold">
          Остатки
        </h2>
        <table aria-label="Остатки" className="mt-2 w-full text-left text-sm">
          <thead className="text-slate-400">
            <tr>
              <th className="py-1">Валюта</th>
              <th className="py-1">Остаток</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                [session.currency1, session.balance1],
                [session.currency2, session.balance2],
              ] as const
            ).map(([code, balance]) => (
              <tr key={code} className="border-t border-slate-800">
                <td className="py-1">
                  <span className="font-mono">{code}</span>{' '}
                  <span className="text-slate-400">{currencyName(code)}</span>
                </td>
                <td className="py-1">{balance}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {isFinished && (
        <section aria-label="Режим чтения">
          <p className="text-slate-400">Сессия завершена: доступно только чтение.</p>
        </section>
      )}

      {session.status === 'draft' && (
        <section aria-labelledby="draft-heading" className="rounded-lg border border-slate-800 p-4">
          <h2 id="draft-heading" className="text-lg font-semibold">
            Черновик сессии
          </h2>
          {canEdit && (
            <div className="mt-4">
              <SessionForm
                key={`${session.id}:${session.currency1}:${session.currency2}:${session.balance1}:${session.balance2}`}
                currencies={currencies}
                initialValues={{
                  currency1: session.currency1,
                  currency2: session.currency2,
                  balance1: String(session.balance1),
                  balance2: String(session.balance2),
                }}
                submitLabel="Сохранить черновик"
                onSubmit={handleDraftSubmit}
                secondaryActions={
                  <>
                    <button
                      type="button"
                      onClick={handleStart}
                      className="rounded bg-emerald-600 px-3 py-1 text-sm font-medium text-white hover:bg-emerald-500"
                    >
                      Начать сессию
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteDraft}
                      className="rounded border border-slate-700 px-3 py-1 text-sm text-red-300"
                    >
                      Удалить черновик
                    </button>
                  </>
                }
              />
            </div>
          )}
          {lockStatus === 'checking' && (
            <p className="mt-3 text-slate-400">Проверка доступа на редактирование…</p>
          )}
          {lockStatus === 'readonly' && (
            <p className="mt-3 text-slate-400">
              Режим только чтения: сессия редактируется в другой вкладке.
            </p>
          )}
          {lockStatus === 'unsupported' && (
            <p role="alert" className="mt-3 text-sm text-amber-400">
              {SESSION_LOCK_UNSUPPORTED_MESSAGE}
            </p>
          )}
        </section>
      )}

      {session.status === 'active' && (
        <section aria-labelledby="session-actions-heading">
          <h2 id="session-actions-heading" className="text-lg font-semibold">
            Управление сессией
          </h2>
          {canEdit ? (
            <button
              type="button"
              onClick={handleFinishClick}
              className="mt-3 rounded bg-amber-600 px-3 py-1 text-sm font-medium text-white hover:bg-amber-500"
            >
              Завершить сессию
            </button>
          ) : (
            <p className="mt-2 text-slate-400">
              {lockStatus === 'checking'
                ? 'Проверка доступа на редактирование…'
                : lockStatus === 'readonly'
                  ? 'Режим только чтения: сессия редактируется в другой вкладке.'
                  : SESSION_LOCK_UNSUPPORTED_MESSAGE}
            </p>
          )}
        </section>
      )}

      {actionError && (
        <p role="alert" className="text-sm text-red-400">
          {actionError}
        </p>
      )}

      <section aria-labelledby="deals-heading">
        <h2 id="deals-heading" className="text-lg font-semibold">
          Сделки
        </h2>
        {deals.length === 0 ? (
          <p className="mt-2 text-slate-400">Сделок пока нет.</p>
        ) : (
          <table aria-label="Сделки" className="mt-2 w-full text-left text-sm">
            <thead className="text-slate-400">
              <tr>
                <th className="py-1">Начало</th>
                <th className="py-1">Конец</th>
                <th className="py-1">Статус</th>
                <th className="py-1">Направление</th>
                <th className="py-1">Курс</th>
                <th className="py-1">Резерв 1</th>
                <th className="py-1">Резерв 2</th>
                <th className="py-1">Действия</th>
              </tr>
            </thead>
            <tbody>
              {deals.map((deal) => (
                <tr key={deal.id} className="border-t border-slate-800">
                  <td className="py-1">{formatDateTime(deal.startedAt)}</td>
                  <td className="py-1">{deal.endedAt ? formatDateTime(deal.endedAt) : ''}</td>
                  <td className="py-1">{deal.status}</td>
                  <td className="py-1">{directionLabel(session, deal)}</td>
                  <td className="py-1">
                    {deal.rateX}:{deal.rateY}
                  </td>
                  <td className="py-1">
                    {deal.reserveCurrency1} {session.currency1}
                  </td>
                  <td className="py-1">
                    {deal.reserveCurrency2} {session.currency2}
                  </td>
                  <td className="py-1">
                    {canEdit && deal.status === 'ACTIVE' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => runDealAction(() => closeDeal(deal.id))}
                          className="rounded border border-slate-700 px-2 py-0.5 text-xs text-emerald-300"
                        >
                          Закрыть
                        </button>
                        <button
                          type="button"
                          onClick={() => runDealAction(() => cancelDeal(deal.id))}
                          className="rounded border border-slate-700 px-2 py-0.5 text-xs text-red-300"
                        >
                          Отменить
                        </button>
                        <button
                          type="button"
                          onClick={() => setPartialDealTarget(deal)}
                          className="rounded border border-slate-700 px-2 py-0.5 text-xs text-amber-300"
                        >
                          Частично
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {session.status === 'active' && (
        <section aria-labelledby="add-deal-heading">
          <h2 id="add-deal-heading" className="text-lg font-semibold">
            Новая сделка
          </h2>
          <div className="mt-3">
            {canEdit && <DealForm session={session} />}
            {lockStatus === 'checking' && (
              <p className="text-slate-400">Проверка доступа на редактирование…</p>
            )}
            {lockStatus === 'readonly' && (
              <p className="text-slate-400">
                Режим только чтения: сессия редактируется в другой вкладке.
              </p>
            )}
          </div>
        </section>
      )}

      {showBusyWarning && (
        <Modal title="Сессия уже редактируется" onClose={() => setWarningDismissedFor(session.id)}>
          <p>{SESSION_BUSY_WARNING}</p>
        </Modal>
      )}

      {showFinishWarning && (
        <Modal title="Завершить сессию с активными сделками?">
          <p>
            В сессии есть активные сделки. Если завершить сессию, они будут отменены, а резервы
            вернутся на остатки.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowFinishWarning(false)}
              className="rounded border border-slate-700 px-3 py-1 text-sm text-slate-300"
            >
              Вернуться к сделкам
            </button>
            <button
              type="button"
              onClick={handleFinishConfirm}
              className="rounded bg-amber-600 px-3 py-1 text-sm font-medium text-white hover:bg-amber-500"
            >
              Закрыть сессию
            </button>
          </div>
        </Modal>
      )}

      {partialDealTarget && (
        <PartialDealModal
          session={session}
          deal={partialDealTarget}
          onClose={() => setPartialDealTarget(null)}
        />
      )}
    </div>
  )
}
