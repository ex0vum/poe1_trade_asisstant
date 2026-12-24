import { db } from '../db/db'

/** Сбрасывает тестовую БД между тестами. */
export async function resetDatabase() {
  db.close()
  await db.delete()
  await db.open()
}
