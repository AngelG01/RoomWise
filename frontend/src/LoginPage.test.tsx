import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import LoginPage from './LoginPage'
import AccountPage from './AccountPage'

vi.mock('./useDashboard', () => ({ default: () => ({ loading: true, failed: false }) }))

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.lang = 'en'
})

const user = { email: 'owner@example.com' }
const password = '  sample password  '

function fill() {
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: user.email } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
  return screen.getByRole('button', { name: 'Sign in' })
}

it('sends one CSRF-protected login, then checks the session on every account load', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ csrfToken: 'test-token' }))
    .mockResolvedValueOnce(Response.json({ user }))
    .mockImplementation(async () => Response.json({ user, hotels: [{ id: 1, name: 'Hotel Rila', city: '' }] }))
  vi.stubGlobal('fetch', request)
  const redirect = vi.fn()
  const login = render(<LoginPage onSuccess={redirect} />)
  const button = fill()
  fireEvent.click(button)
  expect(button.matches(':disabled')).toBe(true)
  fireEvent.click(button)
  await waitFor(() => expect(redirect).toHaveBeenCalledTimes(1))
  expect(request).toHaveBeenCalledTimes(2)
  expect(request.mock.calls[0][0]).toBe('/api/v1/auth/csrf/')
  const [url, options] = request.mock.calls[1]
  expect(url).toBe('/api/v1/auth/login/')
  expect(options.method).toBe('POST')
  expect(options.headers['X-CSRFToken']).toBe('test-token')
  expect(JSON.parse(options.body)).toEqual({ email: user.email, password })
  login.unmount()
  for (let i = 0; i < 2; i++) {
    const page = render(<AccountPage />)
    await screen.findByRole('heading', { name: 'Dashboard' })
    expect(screen.getByText('owner@example.com')).toBeTruthy()
    expect(request.mock.lastCall?.[0]).toBe('/api/v1/auth/me/')
    page.unmount()
  }
  expect(request).toHaveBeenCalledTimes(4)
})

it('keeps credential errors generic in both languages', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json({ csrfToken: 'test-token' }))
    .mockResolvedValueOnce(Response.json({ errors: { non_field_errors: [] } }, { status: 400 })))
  const redirect = vi.fn()
  render(<LoginPage onSuccess={redirect} />)
  fireEvent.click(fill())
  await screen.findByText('Incorrect email or password.')
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'bg' } })
  expect(screen.getByRole('alert').textContent).toBe('Грешен имейл или парола.')
  expect(redirect).not.toHaveBeenCalled()
})

it('blocks missing fields and allows retry after a network error', async () => {
  const request = vi.fn().mockRejectedValue(new Error('offline'))
  vi.stubGlobal('fetch', request)
  render(<LoginPage />)
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(request).not.toHaveBeenCalled()
  const button = fill()
  fireEvent.click(button)
  await screen.findByText('Could not sign in. Please try again.')
  expect(button.matches(':disabled')).toBe(false)
})

it('does not display an identity when the session check fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })))
  render(<AccountPage />)
  await screen.findByRole('alert')
  expect(screen.queryByText(/Signed in as/)).toBeNull()
})
