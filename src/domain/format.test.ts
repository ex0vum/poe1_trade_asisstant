import { describe, expect, it } from 'vitest'
import { formatDateTime } from './format'

describe('formatDateTime', () => {
  it('форматирует дату как HH:MM:SS DD.MM в локальном времени', () => {
    const localDate = new Date(2026, 11, 23, 9, 5, 7)
    expect(formatDateTime(localDate.toISOString())).toBe('09:05:07 23.12')
  })

  it('форматирует полночь и двузначные значения', () => {
    const localDate = new Date(2026, 0, 2, 0, 0, 0)
    expect(formatDateTime(localDate.toISOString())).toBe('00:00:00 02.01')
  })

  it('возвращает пустую строку для некорректной даты', () => {
    expect(formatDateTime('not-a-date')).toBe('')
  })
})
