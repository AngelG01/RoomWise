import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import RegistrationPage from './RegistrationPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.lang = 'en'
})

const fields = {
  'First name': ' Елена ',
  'Last name': 'Петрова',
  'Email address': 'owner@example.com',
  Password: 'Rila sample 437!',
  'Confirm password': 'Rila sample 437!',
}

function fill(onSuccess?: () => void) {
  render(<RegistrationPage onSuccess={onSuccess} />)
  for (const [label, value] of Object.entries(fields)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
  return screen.getByRole('button', { name: 'Create account' })
}

it('blocks missing fields and mismatched passwords locally', () => {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  const submit = fill()
  fireEvent.change(screen.getByLabelText('First name'), { target: { value: ' ' } })
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'wrong' } })
  fireEvent.click(submit)
  expect(screen.getAllByRole('alert')).toHaveLength(2)
  expect(screen.getByText('Passwords do not match.')).toBeTruthy()
  expect(request).not.toHaveBeenCalled()
})

it('redirects after registration without sending the password again', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ csrfToken: 'test-token' }))
    .mockResolvedValueOnce(Response.json({ id: 1 }, { status: 201 }))
  vi.stubGlobal('fetch', request)
  const redirect = vi.fn()
  const submit = fill(redirect)
  fireEvent.click(submit)
  expect(submit.matches(':disabled')).toBe(true)
  fireEvent.click(submit)
  await waitFor(() => expect(redirect).toHaveBeenCalledTimes(1))
  expect(request).toHaveBeenCalledTimes(2)
  expect(request.mock.calls[0][0]).toBe('/api/v1/auth/csrf/')
  const [url, options] = request.mock.calls[1]
  expect(url).toBe('/api/v1/auth/register/')
  expect(options.method).toBe('POST')
  expect(options.headers['X-CSRFToken']).toBe('test-token')
  expect(JSON.parse(options.body)).toEqual({
    first_name: 'Елена', last_name: 'Петрова', email: 'owner@example.com', password: fields.Password,
  })
  expect(screen.getByLabelText<HTMLInputElement>('Password').value).toBe('')
})

it('translates server errors without clearing input or repeating the request', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ csrfToken: 'test-token' }))
    .mockResolvedValueOnce(Response.json({ errors: { email: [{ code: 'unique' }] } }, { status: 400 }))
  vi.stubGlobal('fetch', request)
  fireEvent.click(fill())
  await screen.findByText('This email is already registered.')
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'bg' } })
  expect(screen.getByRole('alert').textContent).toBe('Този имейл вече е регистриран.')
  expect(screen.getByDisplayValue('owner@example.com')).toBeTruthy()
  expect(request).toHaveBeenCalledTimes(2)
})

it('allows retry after connection failure', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
  const submit = fill()
  fireEvent.click(submit)
  await screen.findByRole('alert')
  expect(submit.matches(':disabled')).toBe(false)
})
