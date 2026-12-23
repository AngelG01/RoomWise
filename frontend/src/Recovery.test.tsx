import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import ForgotPasswordPage from './ForgotPasswordPage'
import ResetPasswordPage from './ResetPasswordPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  history.replaceState(null, '', '/')
})

function mockApi(response: Response) {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ csrfToken: 'csrf' }))
    .mockResolvedValueOnce(response)
  vi.stubGlobal('fetch', request)
  return request
}

it('requests a localized email with CSRF protection', async () => {
  const request = mockApi(Response.json({ status: 'accepted' }, { status: 202 }))
  render(<ForgotPasswordPage />)
  const email = 'owner@example.com'
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: email } })
  fireEvent.click(screen.getByText('Send reset link'))
  await screen.findByText('Check your email')
  expect(request).toHaveBeenCalledWith('/api/v1/auth/password-reset/', expect.objectContaining({
    headers: expect.objectContaining({ 'X-CSRFToken': 'csrf' }),
    body: JSON.stringify({ email, language: 'en' }),
  }))
})

const password = 'Example 245!'
function submitReset() {
  history.replaceState(null, '', '/reset-password/#uid=MQ&token=sample')
  render(<ResetPasswordPage />)
  for (const label of ['New password', 'Confirm new password']) {
    fireEvent.change(screen.getByLabelText(label), { target: { value: password } })
  }
  fireEvent.click(screen.getByText('Reset password'))
}

it('posts the fragment in the body and clears it after success', async () => {
  const request = mockApi(new Response(null, { status: 204 }))
  submitReset()
  await screen.findByText('Password reset')
  expect(location.hash).toBe('')
  expect(request).toHaveBeenCalledWith('/api/v1/auth/password-reset/confirm/', expect.objectContaining({
    body: JSON.stringify({ uid: 'MQ', token: 'sample', password, confirm: password }),
  }))
  expect(screen.getByRole('link').getAttribute('href')).toBe('/login/')
})

it('offers a fresh link when Django rejects a used token', async () => {
  mockApi(Response.json({ errors: { token: [{ code: 'invalid_token' }] } }, { status: 400 }))
  submitReset()
  expect((await screen.findByRole('link')).getAttribute('href')).toBe('/forgot-password/')
})

it('keeps the form open after throttling', async () => {
  mockApi(new Response(null, { status: 429 }))
  submitReset()
  expect((await screen.findByRole('alert')).textContent).toContain('Too many attempts')
  expect(screen.getByLabelText('New password')).toBeTruthy()
})
