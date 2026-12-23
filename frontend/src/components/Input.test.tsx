import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import InputPreview from '../InputPreview'
import Input from './Input'

afterEach(cleanup)

it('associates labels with distinct fields and respects a supplied ID', () => {
  render(<><Input label="First name" /><Input label="Last name" id="surname" /></>)
  const first = screen.getByLabelText('First name')
  expect(first.id).toBeTruthy()
  expect(first.id).not.toBe(screen.getByLabelText('Last name').id)
  expect(screen.getByLabelText('Last name').id).toBe('surname')
})

it('links the hint or error to the field without losing external descriptions', () => {
  const props = { label: 'Guests', hint: 'Enter a number', 'aria-describedby': 'extra' }
  const { rerender } = render(<Input {...props} />)
  const input = screen.getByLabelText('Guests')
  expect(input.getAttribute('aria-describedby')).toBe('extra ' + screen.getByText('Enter a number').id)
  rerender(<Input {...props} error="Invalid number" />)
  expect(input.getAttribute('aria-invalid')).toBe('true')
  expect(input.getAttribute('aria-describedby')).toBe('extra ' + screen.getByRole('alert').id)
  expect(screen.queryByText('Enter a number')).toBeNull()
})

it('masks the sample password and disables the currency field', () => {
  render(<InputPreview />)
  expect(screen.getByLabelText(/Sample password/).getAttribute('type')).toBe('password')
  expect(screen.getByLabelText('Currency').matches(':disabled')).toBe(true)
})

it.each([
  ['Hotel name', '   ', 'Хотел Рила'],
  ['Email address', 'invalid', 'owner@example.com'],
  ['Maximum occupancy', '1.5', '2'],
])('checks %s on blur and clears errors on correction', (label, invalid, valid) => {
  render(<InputPreview />)
  const input = screen.getByLabelText(new RegExp(label))
  fireEvent.change(input, { target: { value: invalid } })
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.blur(input)
  expect(input.getAttribute('aria-invalid')).toBe('true')
  fireEvent.change(input, { target: { value: valid } })
  expect(input.hasAttribute('aria-invalid')).toBe(false)
  expect(screen.queryByRole('alert')).toBeNull()
})
