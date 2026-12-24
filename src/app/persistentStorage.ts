/**
 * Просит браузер не вытеснять данные приложения при нехватке места.
 * Если Storage API недоступен или запрос завершился ошибкой, возвращает false.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return false
  }

  try {
    return await navigator.storage.persist()
  } catch {
    return false
  }
}
