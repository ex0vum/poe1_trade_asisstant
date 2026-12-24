function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** Форматирует ISO-дату в локальное время HH:MM:SS DD.MM. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())} ${pad(
    date.getDate(),
  )}.${pad(date.getMonth() + 1)}`
}
