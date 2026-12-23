import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import SelectPreview from '../SelectPreview'
import Select from './Select'

afterEach(cleanup)

it('links the required error on blur and clears it after a choice', () => {
  render(<SelectPreview />)
  const room = screen.getByRole('combobox', { name: 'Room type' })
  expect(room.matches(':required:invalid')).toBe(true)
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.blur(room)
  expect(room.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id)
  expect(room.getAttribute('aria-invalid')).toBe('true')
  fireEvent.change(room, { target: { value: 'double' } })
  expect(room.matches(':valid')).toBe(true)
  expect(screen.getByDisplayValue('Double room')).toBe(room)
  expect(screen.queryByRole('alert')).toBeNull()
})

it('supports preset, disabled and unavailable options', () => {
  render(<SelectPreview />)
  expect(screen.getByDisplayValue('Confirmed')).toBe(screen.getByLabelText('Reservation status'))
  expect(screen.getByLabelText('Hotel').matches(':disabled')).toBe(true)
  expect(screen.getByRole('option', { name: /Suite/ }).matches(':disabled')).toBe(true)
})

it('keeps form values independent of translated labels', () => {
  render(
    <form aria-label="Payment">
      <Select name="method" label="Начин на плащане" options={[{ value: 'cash', label: 'В брой' }]} />
    </form>,
  )
  const form = screen.getByRole<HTMLFormElement>('form')
  expect(new FormData(form).get('method')).toBe('cash')
})
