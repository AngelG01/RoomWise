import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import RegistrationPage from './RegistrationPage'

function RegistrationPreview() {
  return <RegistrationPage preview />
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.lang = 'en'
})

it('preserves typed names when switching to Bulgarian', () => {
  render(<RegistrationPreview />)
  fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Елена' } })
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'bg' } })
  expect(screen.getByLabelText<HTMLInputElement>('Име').value).toBe('Елена')
  expect(screen.getByRole('heading').textContent).toBe('Създайте своя профил')
  expect(screen.getByLabelText('Потвърдете паролата').getAttribute('type')).toBe('password')
})

it('toggles password visibility independently', () => {
  render(<RegistrationPreview />)
  fireEvent.click(screen.getByRole('button', { name: 'Show: Password' }))
  expect(screen.getByLabelText('Password').getAttribute('type')).toBe('text')
  expect(screen.getByLabelText('Confirm password').getAttribute('type')).toBe('password')
  fireEvent.click(screen.getByRole('button', { name: 'Hide: Password' }))
  expect(screen.getByLabelText('Password').getAttribute('type')).toBe('password')
})

it('keeps both account actions local to the preview', () => {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  render(<RegistrationPreview />)
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
  expect(screen.getByRole('status').textContent).toContain('No account was created')
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(screen.getByRole('status').textContent).toContain('not available')
  expect(request).not.toHaveBeenCalled()
})
