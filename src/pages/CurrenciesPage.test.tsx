import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AppRoutes } from '../app/App'
import { getCurrency, listCurrencies } from '../db/currenciesRepository'
import { db } from '../db/db'
import { resetDatabase } from '../test/resetDatabase'

function renderCurrencies() {
  return render(
    <MemoryRouter initialEntries={['/currencies']}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

describe('CurrenciesPage', () => {
  beforeEach(async () => {
    await resetDatabase()
  })

  it('добавляет валюту и отображает её в справочнике', async () => {
    renderCurrencies()
    await screen.findByRole('table', { name: 'Справочник валют' })

    fireEvent.change(screen.getByLabelText('Код валюты'), { target: { value: 'TEST' } })
    fireEvent.change(screen.getByLabelText('Название валюты'), {
      target: { value: 'Test Currency' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Добавить валюту' }))

    const table = screen.getByRole('table', { name: 'Справочник валют' })
    expect(await within(table).findByText('TEST')).toBeInTheDocument()
    expect(within(table).getByText('Test Currency')).toBeInTheDocument()
  })

  it('редактирует неиспользуемую валюту', async () => {
    renderCurrencies()
    await screen.findByRole('table', { name: 'Справочник валют' })

    fireEvent.change(screen.getByLabelText('Код валюты'), { target: { value: 'TEST' } })
    fireEvent.change(screen.getByLabelText('Название валюты'), {
      target: { value: 'Test Currency' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Добавить валюту' }))
    await screen.findByText('Test Currency')

    fireEvent.click(screen.getByRole('button', { name: 'Редактировать TEST' }))
    fireEvent.change(screen.getByLabelText('Код валюты'), { target: { value: 'TSTX' } })
    fireEvent.change(screen.getByLabelText('Название валюты'), {
      target: { value: 'Test Currency 2' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))

    expect(await screen.findByText('TSTX')).toBeInTheDocument()
    expect(screen.getByText('Test Currency 2')).toBeInTheDocument()
    expect(screen.queryByText('TEST')).not.toBeInTheDocument()
  })

  it('удаляет неиспользуемую валюту из справочника', async () => {
    renderCurrencies()
    await screen.findByRole('table', { name: 'Справочник валют' })

    fireEvent.change(screen.getByLabelText('Код валюты'), { target: { value: 'TEST' } })
    fireEvent.change(screen.getByLabelText('Название валюты'), {
      target: { value: 'Test Currency' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Добавить валюту' }))
    await screen.findByText('Test Currency')

    fireEvent.click(screen.getByRole('button', { name: 'Удалить TEST' }))
    await waitFor(() => expect(screen.queryByText('Test Currency')).not.toBeInTheDocument())
    expect(await getCurrency('TEST')).toBeUndefined()
  })

  it('показывает ошибки валидации и запрет для используемой валюты', async () => {
    await db.table('sessions').add({
      id: 'session-1',
      currency1: 'CHAO',
      currency2: 'DIVI',
      balance1: 100,
      balance2: 2,
      status: 'draft',
    })
    renderCurrencies()
    await screen.findByRole('table', { name: 'Справочник валют' })

    fireEvent.change(screen.getByLabelText('Код валюты'), { target: { value: 'chao' } })
    fireEvent.change(screen.getByLabelText('Название валюты'), { target: { value: 'Chaos Orb' } })
    fireEvent.click(screen.getByRole('button', { name: 'Добавить валюту' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Код валюты должен состоять из 4 заглавных латинских букв',
    )

    fireEvent.change(screen.getByLabelText('Код валюты'), { target: { value: 'TEST' } })
    fireEvent.change(screen.getByLabelText('Название валюты'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Добавить валюту' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Укажите название валюты')

    fireEvent.change(screen.getByLabelText('Код валюты'), { target: { value: 'CHAO' } })
    fireEvent.change(screen.getByLabelText('Название валюты'), { target: { value: 'Duplicate' } })
    fireEvent.click(screen.getByRole('button', { name: 'Добавить валюту' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('уже существует')

    fireEvent.click(screen.getByRole('button', { name: 'Удалить CHAO' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('используется')
    expect((await listCurrencies()).some((currency) => currency.code === 'CHAO')).toBe(true)
  })
})
