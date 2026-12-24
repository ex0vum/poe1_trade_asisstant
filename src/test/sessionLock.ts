import { vi } from 'vitest'

const originalLocksDescriptor = Object.getOwnPropertyDescriptor(navigator, 'locks')

type LockCallback = (lock: Lock | null) => Promise<void> | void

/** Подменяет navigator.locks для компонентных тестов. */
export function mockSessionLock(mode: 'granted' | 'denied' | 'unsupported') {
  if (mode === 'unsupported') {
    Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true })
    return { request: vi.fn() }
  }

  const request = vi.fn(
    (_name: string, _options: LockOptions, callback: LockCallback) =>
      new Promise<void>((resolve) => {
        queueMicrotask(() => {
          const lock = mode === 'granted' ? ({ mode: 'exclusive' } as Lock) : null
          void Promise.resolve(callback(lock)).then(() => resolve())
        })
      }),
  )
  Object.defineProperty(navigator, 'locks', { value: { request }, configurable: true })
  return { request }
}

export function restoreSessionLock() {
  if (originalLocksDescriptor) {
    Object.defineProperty(navigator, 'locks', originalLocksDescriptor)
  } else {
    delete (navigator as { locks?: unknown }).locks
  }
}
