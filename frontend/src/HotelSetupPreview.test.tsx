import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import HotelSetupPage from './HotelSetupPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.lang = 'en'
})

it('validates the name and previews submission without saving a hotel', () => {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  render(<HotelSetupPage preview />)
  expect(screen.getByDisplayValue('Sofia').getAttribute('name')).toBe('time_zone')
  expect(screen.getByDisplayValue('EUR · Euro').getAttribute('name')).toBe('currency')
  const name = screen.getByLabelText(/Hotel name/)
  const submit = screen.getByText('Create hotel')
  fireEvent.change(name, { target: { value: '  ' } })
  fireEvent.click(submit)
  expect(screen.getByRole('alert').textContent).toBe('Enter your hotel name.')
  expect(document.activeElement).toBe(name)
  fireEvent.change(name, { target: { value: 'Hotel Rila' } })
  fireEvent.click(submit)
  expect(screen.getByRole('status').textContent).toContain('No hotel was created')
  expect(request).not.toHaveBeenCalled()
})

it('keeps entered details and selected options when switching to Bulgarian', () => {
  render(<HotelSetupPage preview />)
  fireEvent.change(screen.getByLabelText(/Hotel name/), { target: { value: 'Рила' } })
  fireEvent.change(screen.getByLabelText('Time zone'), { target: { value: 'Europe/London' } })
  fireEvent.change(screen.getByLabelText('Currency'), { target: { value: 'GBP' } })
  fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'bg' } })
  expect(screen.getByLabelText(/Име на хотела/)).toBe(screen.getByDisplayValue('Рила'))
  expect(screen.getByDisplayValue('Лондон')).toBeTruthy()
  expect(screen.getByDisplayValue('GBP · Британска лира')).toBeTruthy()
})
