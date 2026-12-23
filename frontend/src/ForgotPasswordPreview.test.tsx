import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import ForgotPasswordPage from './ForgotPasswordPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.lang = 'en'
})

it('shows localized validation and keeps focus on the email field', () => {
  render(<ForgotPasswordPage preview />)
  const email = screen.getByLabelText('Email address')
  fireEvent.change(email, { target: { value: 'invalid' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
  expect(document.activeElement).toBe(email)
  expect(screen.getByRole('alert').textContent).toBe('Enter a valid email address.')
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'bg' } })
  expect(screen.getByRole('alert').textContent).toBe('Въведете валиден имейл адрес.')
  expect(screen.getByDisplayValue('invalid')).toBe(email)
})

it('previews confirmation, change of address and return to login without sending email', () => {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  render(<ForgotPasswordPage preview />)
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'demo@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
  expect(screen.getByRole('heading').textContent).toBe('Check your email')
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'bg' } })
  expect(screen.getByRole('heading').textContent).toBe('Проверете пощата си')
  fireEvent.click(screen.getByRole('button', { name: 'Използвайте друг имейл' }))
  expect(screen.getByLabelText<HTMLInputElement>('Имейл адрес').value).toBe('')
  expect(screen.getByRole('link').getAttribute('href')).toBe('/design/login/')
  expect(request).not.toHaveBeenCalled()
})
