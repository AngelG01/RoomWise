import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import AccountPage from './AccountPage'

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

function setup(conflict = false) {
  history.replaceState(null, '', '/account/?hotel=8&view=housekeeping')
  const rooms = [
    { id: 1, number: '101', room_type_id: 1, room_type_name: 'Studio', housekeeping_status: 'dirty', occupied: false },
    { id: 2, number: 'Garden', room_type_id: 2, room_type_name: 'Suite', housekeeping_status: 'clean', occupied: true },
  ]
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('auth/me/')) return Response.json({
      user: { email: 'owner@example.com' }, hotels: [{ id: 8, name: 'Park', city: 'Sofia' }],
    })
    if (url.endsWith('auth/csrf/')) return Response.json({ csrfToken: 'token' })
    if (init?.method === 'PATCH') {
      if (conflict) {
        rooms[0].occupied = true
        return Response.json({ errors: { housekeeping_status: [{ code: 'occupied' }] } }, { status: 400 })
      }
      Object.assign(rooms[0], JSON.parse(String(init.body)))
      return Response.json(rooms[0])
    }
    const last = url.endsWith('page=2')
    return Response.json({ results: [rooms[last ? 1 : 0]], next: last ? null : 'next' })
  })
  vi.stubGlobal('fetch', request)
  render(<AccountPage />)
  return request
}

it('filters paginated rooms and protects occupied rooms', async () => {
  setup()
  const garden = within(await screen.findByRole('article', { name: 'Room Garden' }))
  expect(garden.getByText('Occupied')).toBeTruthy()
  expect(garden.getByRole('option', { name: 'Out of service' })).toHaveProperty('disabled', true)
  fireEvent.click(screen.getByRole('button', { name: 'Dirty 1' }))
  expect(screen.queryByRole('article', { name: 'Room Garden' })).toBeNull()
  fireEvent.change(screen.getByLabelText('Room type'), { target: { value: '2' } })
  expect(screen.getByText('No rooms match these filters.')).toBeTruthy()
  fireEvent.click(screen.getByText('Clear filters'))
  expect(screen.getAllByRole('article')).toHaveLength(2)
})

it('moves a dirty room through cleaning and updates counts', async () => {
  const request = setup()
  fireEvent.click(await screen.findByText('Start cleaning'))
  fireEvent.click(await screen.findByText('Mark clean'))
  await screen.findByRole('button', { name: 'Clean 2' })
  const writes = request.mock.calls.filter(([, init]) => init?.method === 'PATCH')
  expect(writes.map(([url, init]) => [url, JSON.parse(String(init?.body))])).toEqual([
    ['/api/v1/hotels/8/rooms/1/', { housekeeping_status: 'cleaning' }],
    ['/api/v1/hotels/8/rooms/1/', { housekeeping_status: 'clean' }],
  ])
})

it('reloads occupancy after a rejected out-of-service change', async () => {
  setup(true)
  fireEvent.change(await screen.findByLabelText('Change status · Room 101'), { target: { value: 'out_of_service' } })
  await screen.findByText(/cannot be taken out of service/)
  await waitFor(() => {
    const card = within(screen.getByRole('article', { name: 'Room 101' }))
    expect(card.getByText('Occupied')).toBeTruthy()
    expect(card.getByRole('option', { name: 'Out of service' })).toHaveProperty('disabled', true)
  })
})
