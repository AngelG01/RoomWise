import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.lang = 'en'
})

it('switches languages without refetching and restores Bulgarian on remount', async () => {
  const request = vi.fn().mockImplementation(async () => Response.json({ status: 'ok' }))
  vi.stubGlobal('fetch', request)
  const { unmount } = render(<App />)
  await screen.findByText('Backend connected')
  fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'bg' } })
  expect(screen.getByRole('status').textContent).toBe('Има връзка със сървъра')
  expect(document.documentElement.lang).toBe('bg')
  expect(request).toHaveBeenCalledTimes(1)

  unmount()
  render(<App />)
  expect(screen.getByRole('status').textContent).toBe('Проверка на връзката…')
  await screen.findByText('Има връзка със сървъра')
  fireEvent.change(screen.getByRole('combobox', { name: 'Език' }), { target: { value: 'en' } })
  expect(document.documentElement.lang).toBe('en')
  expect(screen.getByRole('status').textContent).toBe('Backend connected')
})

it('translates errors and retry even when storage is disabled', async () => {
  vi.stubGlobal('localStorage', undefined)
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Offline')))
  render(<App />)
  await screen.findByText('Backend unavailable')
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'bg' } })
  expect(screen.getByRole('status').textContent).toBe('Няма връзка със сървъра')
  expect(screen.getByRole('button').textContent).toBe('Опитай отново')
})

it('shows a pending check before reporting a healthy backend', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ status: 'ok' })))
  render(<App />)

  expect(screen.getByRole('status').textContent).toBe('Checking backend…')
  await screen.findByText('Backend connected')
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
})

it('lets the user retry a failed request and clears the error on success', async () => {
  const request = vi.fn()
    .mockRejectedValueOnce(new TypeError('Offline'))
    .mockResolvedValueOnce(Response.json({ status: 'ok' }))
  vi.stubGlobal('fetch', request)
  render(<App />)

  await screen.findByText('Backend unavailable')
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(screen.getByRole('status').textContent).toBe('Checking backend…')
  await screen.findByText('Backend connected')
  expect(request).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
})

it('rejects an unhealthy response even when HTTP succeeds', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ status: 'down' })))
  render(<App />)

  await screen.findByText('Backend unavailable')
  expect(screen.queryByText('Backend connected')).toBeNull()
})
