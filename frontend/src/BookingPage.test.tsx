import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import AccountPage from './AccountPage'

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

async function setup(outcomes = [201], conflict = 'room_unavailable') {
  history.replaceState(null, '', '/account/?hotel=8&view=new-reservation')
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('auth/me/')) return Response.json({
      user: { email: 'owner@example.com' }, hotels: [{ id: 8, name: 'Park', city: 'Sofia' }],
    })
    if (url.endsWith('auth/csrf/')) return Response.json({ csrfToken: 'token' })
    if (url.includes('/8/availability/?')) return Response.json({ rooms: [
      { id: 6, number: '101', max_occupancy: 2 }, { id: 7, number: '102', max_occupancy: 2 },
    ] })
    if (url.endsWith('/8/reservations/quote/') && JSON.parse(String(init?.body)).rooms.length === 2) {
      return Response.json({ currency: 'EUR', total: '250.00', subtotal: '250.00', rooms: [
        { agreed_amount: '160.00', nights: [{ rate: '80' }, { rate: '80' }] },
        { agreed_amount: '90.00', nights: [{ rate: '90' }] },
      ] })
    }
    if (url.endsWith('/8/reservations/quote/')) return Response.json({
      currency: 'EUR', total: '160.00', subtotal: '160.00', rooms: [{ nights: [{ rate: '80' }, { rate: '80' }] }],
    })
    if (url.endsWith('/8/reservations/') && init?.method === 'POST') {
      const status = outcomes.shift()
      return Response.json(status === 409 ? { code: conflict } : { id: 12 }, { status })
    }
    throw new Error('Unexpected request')
  })
  vi.stubGlobal('fetch', request)
  render(<AccountPage />)
  fireEvent.change(await screen.findByLabelText(/First name/), { target: { value: 'Eva' } })
  fireEvent.change(screen.getByLabelText(/Last name/), { target: { value: 'Petrova' } })
  fireEvent.change(screen.getByLabelText(/Phone number/), { target: { value: '+359 12345' } })
  fireEvent.change(await screen.findByLabelText(/Arrival/), { target: { value: '2027-05-01' } })
  fireEvent.change(screen.getByLabelText(/Departure/), { target: { value: '2027-05-03' } })
  await screen.findByRole('option', { name: /101/ })
  fireEvent.change(screen.getByLabelText(/Available room/), { target: { value: '6' } })
  return request
}

async function review() {
  await screen.findByText('€160.00')
  return screen.getByRole('button', { name: 'Save reservation' })
}

it('books two rooms with different dates and rates under one guest and headcount', async () => {
  const request = await setup()
  fireEvent.click(screen.getByRole('button', { name: /Add another room/ }))
  const second = within(screen.getByRole('group', { name: 'Room 2' }))
  await second.findByRole('option', { name: /102/ })
  expect(second.queryByRole('option', { name: /101/ })).toBeNull()
  expect(second.getByLabelText(/Departure/)).toHaveProperty('value', '2027-05-03')
  fireEvent.change(second.getByLabelText(/Arrival/), { target: { value: '2027-05-02' } })
  await second.findByRole('option', { name: /102/ })
  fireEvent.change(second.getByLabelText(/Available room/), { target: { value: '7' } })
  fireEvent.change(second.getByLabelText(/Nightly rate/), { target: { value: '90,00' } })
  fireEvent.change(screen.getByLabelText(/Guests/), { target: { value: '4' } })
  expect(screen.queryByRole('checkbox')).toBeNull()
  await screen.findByText('€250.00')
  expect(screen.getByText('€90.00')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Save reservation' }))
  await screen.findByText('Reservation saved')
  expect(JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body))).toMatchObject({
    first_name: 'Eva', last_name: 'Petrova', phone: '+359 12345', headcount: 4, expected_total: '250.00', expected_amounts: ['160.00', '90.00'],
    rooms: [
      { room_id: 6, arrival: '2027-05-01', departure: '2027-05-03' },
      { room_id: 7, arrival: '2027-05-02', departure: '2027-05-03', nightly_rate: '90.00' },
    ],
  })
})

it('invalidates the previous review when adding and removing rooms', async () => {
  await setup()
  await review()
  fireEvent.click(screen.getByRole('button', { name: /Add another room/ }))
  expect(screen.getByRole('button', { name: 'Save reservation' })).toHaveProperty('disabled', true)
  fireEvent.click(screen.getAllByRole('button', { name: 'Remove room' })[1])
  expect(screen.getByLabelText(/Available room/)).toHaveProperty('value', '6')
  expect(await review()).toHaveProperty('disabled', false)
})

it('reviews before booking and requires explicit approval for extra guests', async () => {
  const request = await setup()
  await review()
  fireEvent.change(screen.getByLabelText(/Guests/), { target: { value: '3' } })
  expect(screen.getByText('€160.00')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Save reservation' })).toHaveProperty('disabled', true)
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'pending' } })
  fireEvent.click(await review())
  await screen.findByText('Reservation saved')
  expect(JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body))).toMatchObject({
    first_name: 'Eva', last_name: 'Petrova', phone: '+359 12345', headcount: 3, capacity_override: true, status: 'pending', pending_deadline: null,
    rooms: [{ room_id: 6, arrival: '2027-05-01', departure: '2027-05-03' }], expected_total: '160.00',
  })
})

it('refreshes available rooms after a competing booking', async () => {
  await setup([409])
  fireEvent.click(await review())
  await screen.findByRole('alert')
  expect(screen.queryByText('Reservation saved')).toBeNull()
  expect(screen.getByLabelText(/Available room/)).toHaveProperty('value', '')
})

it('requires a new review after the stored price changes', async () => {
  await setup([409], 'price_changed')
  fireEvent.click(await review())
  await screen.findByText('The price changed. Review it again.')
  expect(screen.getByRole('button', { name: 'Save reservation' })).toHaveProperty('disabled', true)
  expect(await review()).toHaveProperty('disabled', false)
})

it('reuses the request key when retrying a save after a server error', async () => {
  const request = await setup([500, 200])
  const save = await review()
  fireEvent.click(save)
  await screen.findByRole('alert')
  fireEvent.click(save)
  await screen.findByText('Reservation saved')
  const writes = request.mock.calls.filter(([url]) => url.endsWith('/reservations/'))
  expect(writes).toHaveLength(2)
  expect(writes[0][1]?.body).toBe(writes[1][1]?.body)
})

it('saves contact details only on the booking and resets the next form', async () => {
  const request = await setup()
  expect(screen.queryByRole('link', { name: 'Guests' })).toBeNull()
  const save = await review()
  fireEvent.change(screen.getByLabelText(/Internal notes/), { target: { value: 'Quiet room' } })
  fireEvent.change(screen.getByLabelText(/Phone number/), { target: { value: 'bad' } })
  fireEvent.click(save)
  await screen.findByText('Enter a valid phone number.')
  expect(request.mock.calls.some(([url]) => url.endsWith('/reservations/'))).toBe(false)
  fireEvent.change(screen.getByLabelText(/Phone number/), { target: { value: '0123 4567' } })
  fireEvent.click(save)
  await screen.findByText('Reservation saved')
  expect(request.mock.calls.some(([url]) => url.includes('/guests/'))).toBe(false)
  const data = JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body))
  expect(data).not.toHaveProperty('guest_id')
  expect(data).toMatchObject({ first_name: 'Eva', last_name: 'Petrova', phone: '0123 4567', internal_notes: 'Quiet room' })
  fireEvent.click(screen.getByRole('button', { name: 'New reservation' }))
  expect(screen.getByLabelText(/First name/)).toHaveProperty('value', '')
  expect(screen.getByLabelText(/Internal notes/)).toHaveProperty('value', '')
})
