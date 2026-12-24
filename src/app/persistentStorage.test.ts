import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestPersistentStorage } from './persistentStorage'

const originalStorageDescriptor = Object.getOwnPropertyDescriptor(navigator, 'storage')

function setStorage(value: unknown) {
  Object.defineProperty(navigator, 'storage', { value, configurable: true })
}

afterEach(() => {
  if (originalStorageDescriptor) {
    Object.defineProperty(navigator, 'storage', originalStorageDescriptor)
  } else {
    delete (navigator as { storage?: unknown }).storage
  }
})

describe('requestPersistentStorage', () => {
  it('вызывает navigator.storage.persist(), если API доступен', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    setStorage({ persist })

    await expect(requestPersistentStorage()).resolves.toBe(true)
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('возвращает false при отказе браузера без ошибки', async () => {
    setStorage({ persist: vi.fn().mockResolvedValue(false) })

    await expect(requestPersistentStorage()).resolves.toBe(false)
  })

  it('не падает, если Storage API отсутствует', async () => {
    setStorage(undefined)

    await expect(requestPersistentStorage()).resolves.toBe(false)
  })

  it('не падает, если persist отсутствует', async () => {
    setStorage({})

    await expect(requestPersistentStorage()).resolves.toBe(false)
  })

  it('возвращает false, если persist завершился ошибкой', async () => {
    setStorage({ persist: vi.fn().mockRejectedValue(new Error('denied')) })

    await expect(requestPersistentStorage()).resolves.toBe(false)
  })
})
