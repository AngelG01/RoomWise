import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import RoomsPage from './RoomsPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function setupEditor() {
  const room = {
    id: 8, number: 'Garden', room_type_name: 'Studio', room_type_id: 3, max_occupancy: 2,
    nightly_rate_override: '0.00', nightly_rate: '0.00', housekeeping_status: 'dirty',
  }
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('auth/csrf/')) return Response.json({ csrfToken: 'token' })
    if (url.includes('room-types')) return Response.json({
      results: [{ id: 3, name: 'Studio', default_nightly_rate: '123.00' }], next: null,
    })
    if (init?.method === 'PATCH') {
      const changes = JSON.parse(String(init.body))
      if (changes.number === 'Taken') return Response.json({ errors: { number: [{ code: 'unique' }] } }, { status: 400 })
      Object.assign(room, changes)
      room.nightly_rate = room.nightly_rate_override ?? '123.00'
      return Response.json(room)
    }
    return Response.json({ currency: 'EUR', count: 1, next: null, results: [room] })
  })
  vi.stubGlobal('fetch', request)
  render(<RoomsPage language="en" hotelId="7" onSignedOut={vi.fn()} />)
  const dialog = document.querySelector('dialog')!
  dialog.showModal = () => { dialog.open = true }
  dialog.close = () => { dialog.open = false }
  return request
}

it('prefills the saved room including a zero price and cancels without writing', async () => {
  const request = setupEditor()
  fireEvent.click(await screen.findByRole('button', { name: 'Edit Garden' }))
  const name = await screen.findByDisplayValue('Garden')
  expect(screen.getByText('Room type rate · €123.00')).toBeTruthy()
  expect(screen.getByDisplayValue('Studio')).toBeTruthy()
  expect(screen.getByDisplayValue('Dirty')).toBeTruthy()
  expect(screen.getByDisplayValue('0.00')).toBeTruthy()
  fireEvent.change(name, { target: { value: 'Ignore' } })
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('rowheader', { name: 'Garden' })).toBeTruthy()
  expect(request.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false)
})

it('keeps duplicate edits open and sends only changed values to the selected room', async () => {
  const request = setupEditor()
  fireEvent.click(await screen.findByRole('button', { name: 'Edit Garden' }))
  const name = await screen.findByDisplayValue('Garden')
  fireEvent.change(name, { target: { value: 'Taken' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await screen.findByText(/already in use/)
  fireEvent.change(name, { target: { value: 'Garden / 2' } })
  fireEvent.click(screen.getByRole('switch'))
  expect(screen.getByText('€123.00')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await screen.findByRole('rowheader', { name: 'Garden / 2' })
  expect(screen.getByText('Room type rate')).toBeTruthy()
  expect(screen.getByText('€123.00')).toBeTruthy()
  const [url, init] = request.mock.calls.filter(([, options]) => options?.method === 'PATCH')[1]
  expect(url).toMatch(/hotels\/7\/rooms\/8\/$/)
  expect(JSON.parse(String(init?.body))).toEqual({ number: 'Garden / 2', nightly_rate_override: null })
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('distinguishes inherited, matching custom and free rates for the same room type', async () => {
  const results = [null, '125.00', '0.00'].map((override, i) => ({
    id: i + 1, number: String(101 + i), room_type_id: 3, room_type_name: 'Studio', max_occupancy: 2,
    nightly_rate_override: override, nightly_rate: override ?? '125.00', housekeeping_status: 'clean',
  }))
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ results, count: 3, next: null, currency: 'EUR' })))
  render(<RoomsPage language="en" hotelId="7" onSignedOut={vi.fn()} />)
  await screen.findByRole('row', { name: /101.*€125.00.*Room type rate/ })
  expect(screen.getByRole('row', { name: /102.*€125.00.*Custom rate/ })).toBeTruthy()
  expect(screen.getByRole('row', { name: /103.*€0.00.*Custom rate/ })).toBeTruthy()
})

it('pages through hotel rooms with localized prices and housekeeping labels', async () => {
  const request = vi.fn(async (url: string) => {
    const first = url.endsWith('?page=1')
    return Response.json({
      currency: 'EUR', count: 26, next: first ? 'page2' : null,
      results: [{ id: 1, number: first ? '101-A' : 'Стая 2/Б', room_type_name: 'Studio',
        max_occupancy: 2, nightly_rate_override: first ? '0.00' : null,
        nightly_rate: first ? '0.00' : '95.50', housekeeping_status: first ? 'dirty' : 'out_of_service' }],
    })
  })
  vi.stubGlobal('fetch', request)
  render(<RoomsPage language="bg" hotelId="7" onSignedOut={vi.fn()} />)
  expect(screen.getByRole('status')).toBeTruthy()
  await screen.findByText('101-A')
  expect(screen.getByText('Мръсна')).toBeTruthy()
  expect(screen.getByText(/0,00/)).toBeTruthy()
  expect(screen.getByText('Индивидуална цена')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Напред' }))
  await screen.findByText('Стая 2/Б')
  expect(request.mock.calls[1][0]).toMatch(/hotels\/7\/rooms\/\?page=2$/)
  expect(screen.getByText(/95,50/)).toBeTruthy()
  expect(screen.getByText('Цена за типа стая')).toBeTruthy()
  expect(screen.getByText('Извън експлоатация')).toBeTruthy()
  expect(screen.queryByText('101-A')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Назад' }))
  await screen.findByText('101-A')
})

it('retries a failed request and distinguishes an empty hotel', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(Response.json({ currency: 'EUR', count: 0, next: null, results: [] })))
  render(<RoomsPage language="en" hotelId="2" onSignedOut={vi.fn()} />)
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await screen.findByText('No rooms yet')
  expect(screen.queryByRole('alert')).toBeNull()
})
