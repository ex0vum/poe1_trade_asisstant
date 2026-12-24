import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useSessionLock } from './useSessionLock'

const originalLocksDescriptor = Object.getOwnPropertyDescriptor(navigator, 'locks')

function setLocks(value: unknown) {
  Object.defineProperty(navigator, 'locks', { value, configurable: true })
}

afterEach(() => {
  if (originalLocksDescriptor) {
    Object.defineProperty(navigator, 'locks', originalLocksDescriptor)
  } else {
    delete (navigator as { locks?: unknown }).locks
  }
})

describe('useSessionLock', () => {
  it('получает блокировку и переходит в состояние editing', async () => {
    let grantedPromise: Promise<void> | undefined
    const request = vi.fn(
      (
        name: string,
        _options: LockOptions,
        callback: (lock: Lock | null) => Promise<void> | void,
      ) => {
        return new Promise<void>((resolve) => {
          queueMicrotask(() => {
            const lock = { name, mode: 'exclusive' } as Lock
            grantedPromise = Promise.resolve(callback(lock))
            void grantedPromise.then(() => resolve())
          })
        })
      },
    )
    setLocks({ request })

    const { result } = renderHook(() => useSessionLock('session-1'))

    expect(result.current).toBe('checking')
    await waitFor(() => expect(result.current).toBe('editing'))
    expect(request).toHaveBeenCalledWith(
      'session:session-1',
      { ifAvailable: true },
      expect.any(Function),
    )
    expect(grantedPromise).toBeDefined()
  })

  it('переходит в readonly, если блокировка занята другой вкладкой (null)', async () => {
    const request = vi.fn(
      (
        _name: string,
        _options: LockOptions,
        callback: (lock: Lock | null) => Promise<void> | void,
      ) =>
        new Promise<void>((resolve) => {
          queueMicrotask(() => {
            void Promise.resolve(callback(null)).then(() => resolve())
          })
        }),
    )
    setLocks({ request })

    const { result } = renderHook(() => useSessionLock('session-1'))

    await waitFor(() => expect(result.current).toBe('readonly'))
    expect(request).toHaveBeenCalledWith(
      'session:session-1',
      { ifAvailable: true },
      expect.any(Function),
    )
  })

  it('освобождает блокировку при размонтировании', async () => {
    let requestPromise: Promise<void> | undefined
    const request = vi.fn(
      (
        _name: string,
        _options: LockOptions,
        callback: (lock: Lock | null) => Promise<void> | void,
      ) => {
        requestPromise = new Promise<void>((resolve) => {
          queueMicrotask(() => {
            const lockPromise = Promise.resolve(callback({} as Lock))
            void lockPromise.then(() => resolve())
          })
        })
        return requestPromise
      },
    )
    setLocks({ request })

    const { result, unmount } = renderHook(() => useSessionLock('session-1'))
    await waitFor(() => expect(result.current).toBe('editing'))

    let settled = false
    void requestPromise!.then(() => {
      settled = true
    })
    await Promise.resolve()
    expect(settled).toBe(false)

    unmount()
    await requestPromise
    expect(settled).toBe(true)
  })

  it('в StrictMode запрашивает блокировку один раз и получает editing', async () => {
    let held = false
    const request = vi.fn(
      (
        _name: string,
        _options: LockOptions,
        callback: (lock: Lock | null) => Promise<void> | void,
      ) => {
        if (held) {
          void Promise.resolve(callback(null))
          return Promise.resolve()
        }
        held = true
        return new Promise<void>((resolve) => {
          queueMicrotask(() => {
            void Promise.resolve(callback({} as Lock)).then(() => {
              held = false
              resolve()
            })
          })
        })
      },
    )
    setLocks({ request })

    const { result } = renderHook(() => useSessionLock('session-1'), {
      wrapper: StrictMode,
    })

    await waitFor(() => expect(result.current).toBe('editing'))
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('сообщает unsupported, если Web Locks API недоступен', () => {
    setLocks(undefined)

    const { result } = renderHook(() => useSessionLock('session-1'))

    expect(result.current).toBe('unsupported')
  })

  it('сообщает unsupported, если запрос блокировки завершился ошибкой', async () => {
    setLocks({ request: vi.fn(() => Promise.reject(new Error('security error'))) })

    const { result } = renderHook(() => useSessionLock('session-1'))

    await waitFor(() => expect(result.current).toBe('unsupported'))
  })
})
