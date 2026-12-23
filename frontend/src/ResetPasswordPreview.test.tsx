import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import ResetPasswordPage from './ResetPasswordPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.lang = 'en'
})

it('validates length and matching passwords before simulating a reset', () => {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  render(<ResetPasswordPage preview />)
  const first = screen.getByLabelText('New password')
  const second = screen.getByLabelText('Confirm new password')
  const submit = screen.getByRole('button', { name: 'Reset password' })
  fireEvent.change(first, { target: { value: 'short' } })
  fireEvent.click(submit)
  expect(document.activeElement).toBe(first)
  expect(screen.getByRole('alert').textContent).toContain('8 and 128')
  fireEvent.change(first, { target: { value: 'Example 245!' } })
  fireEvent.click(submit)
  expect(document.activeElement).toBe(second)
  expect(screen.getByRole('alert').textContent).toBe('Passwords do not match.')
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'bg' } })
  expect(screen.getByRole('alert').textContent).toBe('Паролите не съвпадат.')
  fireEvent.change(second, { target: { value: 'Example 245!' } })
  fireEvent.click(submit)
  expect(screen.getByRole('heading').textContent).toBe('Паролата е сменена')
  expect(screen.getByRole('link').getAttribute('href')).toBe('/design/login/')
  expect(request).not.toHaveBeenCalled()
})

it('toggles fields separately and discards input when previewing an expired link', () => {
  render(<ResetPasswordPage preview />)
  const first = screen.getByLabelText<HTMLInputElement>('New password')
  const second = screen.getByLabelText<HTMLInputElement>('Confirm new password')
  fireEvent.change(first, { target: { value: 'Sample 245!' } })
  fireEvent.click(screen.getByRole('button', { name: 'Show: New password' }))
  expect(first.type).toBe('text')
  expect(second.type).toBe('password')
  fireEvent.click(screen.getByRole('button', { name: 'Show: Confirm new password' }))
  expect(second.type).toBe('text')
  fireEvent.click(screen.getByText('Preview an expired link'))
  expect(screen.getByRole('link').getAttribute('href')).toBe('/design/forgot-password/')
  fireEvent.click(screen.getByText('Start preview again'))
  expect(screen.getByLabelText<HTMLInputElement>('New password').value).toBe('')
})
