import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import LoginPage from './LoginPage'

function LoginPreview() {
  return <LoginPage preview />
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.lang = 'en'
})

it('preserves the email and toggles password visibility in both languages', () => {
  render(<LoginPreview />)
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'sample@example.com' } })
  expect(screen.getByLabelText('Password').getAttribute('type')).toBe('password')
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'bg' } })
  expect(screen.getByLabelText<HTMLInputElement>('Имейл адрес').value).toBe('sample@example.com')
  expect(screen.getByLabelText('Парола').getAttribute('type')).toBe('text')
  fireEvent.click(screen.getByRole('button', { name: 'Скрий паролата' }))
  expect(screen.getByLabelText('Парола').getAttribute('type')).toBe('password')
})

it('simulates sign-in and links only to the recovery and registration previews', () => {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  render(<LoginPreview />)
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(screen.getByRole('status').textContent).toContain('Preview only')
  expect(screen.getByRole('link', { name: 'Forgot password?' }).getAttribute('href')).toBe('/design/forgot-password/')
  expect(screen.getByRole('link', { name: 'Create account' }).getAttribute('href')).toBe('/design/register/')
  expect(request).not.toHaveBeenCalled()
})
