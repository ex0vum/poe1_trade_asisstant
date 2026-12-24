import { useEffect, useState } from 'react'

export type SessionLockStatus = 'checking' | 'editing' | 'readonly' | 'unsupported'

type LockResult = {
  sessionId: string
  status: 'editing' | 'readonly' | 'unsupported'
}

/**
 * Захватывает эксклюзивную блокировку `session:<id>` на время жизни компонента.
 * Пока блокировка удерживается, вкладка может редактировать сессию.
 */
export function useSessionLock(sessionId: string): SessionLockStatus {
  const [result, setResult] = useState<LockResult | null>(null)

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.locks) {
      return
    }

    let active = true
    let release: (() => void) | null = null
    let requestStarted = false

    const startRequest = () => {
      if (!active || requestStarted) {
        return
      }
      requestStarted = true
      navigator.locks
        ?.request(`session:${sessionId}`, { ifAvailable: true }, (lock) => {
          if (!active) {
            return
          }
          if (lock === null) {
            setResult({ sessionId, status: 'readonly' })
            return
          }
          setResult({ sessionId, status: 'editing' })
          return new Promise<void>((resolve) => {
            release = resolve
          })
        })
        .catch(() => {
          if (active) {
            setResult({ sessionId, status: 'unsupported' })
          }
        })
    }

    // Откладываем запрос, чтобы StrictMode не успел захватить блокировку
    // в первом, уже отменённом монтировании.
    const timer = setTimeout(startRequest, 0)

    return () => {
      active = false
      clearTimeout(timer)
      release?.()
    }
  }, [sessionId])

  if (typeof navigator === 'undefined' || !navigator.locks) {
    return 'unsupported'
  }

  return result !== null && result.sessionId === sessionId ? result.status : 'checking'
}
