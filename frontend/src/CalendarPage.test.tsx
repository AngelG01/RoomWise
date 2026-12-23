import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import AccountPage from './AccountPage'

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

function setup(fail = false, calendarFailure = false) {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false }
  history.replaceState(null, '', '/account/?hotel=8&view=calendar')
  let created = false
  let cancelled = false
  let name = 'Ana'
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('auth/me/')) return Response.json({
      user: { email: 'owner@example.com' }, hotels: [{ id: 8, name: 'Park', city: 'Sofia', time_zone: 'Pacific/Kiritimati' }],
    })
    if (url.endsWith('auth/csrf/')) return Response.json({ csrfToken: 'token' })
    if (url.includes('/7/cancel/')) {
      cancelled = true
      return new Response(null, { status: 204 })
    }
    const room = { room_id: 1, number: '101', max_occupancy: 2, arrival: '2028-02-21', departure: '2028-02-25',
      agreed_amount: '160.00', status: 'confirmed', preserved: true }
    const rooms = [{ ...room, assignment_id: 11, check_in: 'clean' },
      { ...room, assignment_id: 12, check_in: 'dirty', room_id: 3, number: '301' }]
    if (url.endsWith('/check-in/')) return new Response(null, { status: 204 })
    if (url.endsWith('/8/reservations/') && init?.method === 'POST') {
      created = true
      return Response.json({ id: 8 }, { status: 201 })
    }
    if (url.includes('departure=2028-03-03')) return Response.json({ rooms: [{ id: 3, number: '301', max_occupancy: 2 }] })
    if (url.includes('/availability/')) return Response.json({ rooms: rooms.map(r => ({ ...r, id: r.room_id })) })
    if (url.includes('/quote/')) return Response.json({ rooms, total: '320.00', subtotal: '320.00', currency: 'EUR' })
    if (url.endsWith('/reservations/7/') || url.endsWith('/reservations/7/payments/')) {
      const paid = url.endsWith('/payments/')
      if (init?.method === 'PATCH') name = JSON.parse(String(init.body)).first_name
      return Response.json({ id: 7, version: 'v1', first_name: name, last_name: 'Park', phone: '123456',
        payment: paid ? { status: 'fully_paid', received: '320.00', outstanding: '0.00', excess: '0.00',
          receipts: [{ id: 5, amount: '320.00', currency: 'EUR', method: 'cash', kind: 'payment', received_on: '2026-01-01' }] }
          : { status: 'unpaid', received: '0.00', outstanding: '320.00', excess: '0.00', receipts: [] },
        internal_notes: 'Late arrival', headcount: 2, rooms, total: '320.00', currency: 'EUR' })
    }
    if (url.includes('/calendar/')) {
      if (cancelled) return Response.json({ stays: [] })
      if (calendarFailure) {
        calendarFailure = false
        return new Response(null, { status: 500 })
      }
      const stay = { room_id: 1, reservation_id: 7, headcount: 2, status: 'confirmed', deadline: null }
      if (url.includes('start=2028-04-28')) return Response.json({ stays: [
        { ...stay, id: 21, name: 'One', arrival: '2028-04-27', departure: '2028-04-29' },
        { ...stay, id: 22, name: 'Two', arrival: '2028-04-29', departure: '2028-04-30', status: 'pending' },
        { ...stay, id: 23, name: 'Three', arrival: '2028-04-30', departure: '2028-05-01', status: 'checked_out' },
        { ...stay, id: 24, name: 'Four', arrival: '2028-05-01', departure: '2028-05-02', status: 'pending', deadline: '2000-01-01T10:00:00Z' },
        { ...stay, id: 25, name: 'Five', arrival: '2028-05-02', departure: '2028-05-04', status: 'checked_in' },
      ] })
      if (created) return Response.json({ stays: [
        { ...stay, id: 3, name: 'Eva Petrova', arrival: '2028-02-29', departure: '2028-03-01' },
      ] })
      return Response.json({ stays: url.includes('start=2028-02-23') ? [
        { ...stay, id: 1, name: name + ' Park', arrival: '2028-02-21', departure: '2028-02-25' },
        { ...stay, id: 2, name: 'Ivan Petrov', arrival: '2028-02-25', departure: '2028-03-20', status: 'pending' },
      ] : [] })
    }
    if (fail) {
      fail = false
      return new Response(null, { status: 500 })
    }
    const last = url.endsWith('page=2')
    return Response.json({ next: last ? null : 'next', results: [{
      id: last ? 2 : 1, number: last ? 'Garden B' : '101', room_type_id: 7, room_type_name: 'Studio',
      housekeeping_status: last ? 'out_of_service' : 'clean',
    }] })
  })
  vi.stubGlobal('fetch', request)
  render(<AccountPage />)
  return request
}

it('groups all room pages and toggles the entire type', async () => {
  const request = setup()
  const table = within(await screen.findByRole('table'))
  expect(request.mock.calls.at(-1)?.[0]).toContain('/hotels/8/rooms/?page=2')
  expect(table.getByRole('rowheader', { name: '101' })).toBeTruthy()
  expect(table.getByRole('rowheader', { name: /Garden B/ })).toBeTruthy()
  expect(table.getByText('Out of service')).toBeTruthy()
  const group = table.getByRole('button', { name: /Studio/ })
  fireEvent.click(group)
  expect(table.queryByText('101')).toBeNull()
  fireEvent.click(group)
  expect(table.getByText('101')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'New reservation' }).getAttribute('href')).toBe('?hotel=8&view=new-reservation')
})

it('navigates periods across a leap day and returns to hotel today without reloading rooms', async () => {
  const request = setup()
  await screen.findByRole('table')
  expect(within(screen.getByRole('table')).getAllByRole('columnheader')).toHaveLength(15)
  const input = screen.getByLabelText('Start date') as HTMLInputElement
  fireEvent.change(input, { target: { value: '2028-02-23' } })
  fireEvent.click(screen.getByText('7 days'))
  const table = within(await screen.findByRole('table'))
  expect(table.getAllByRole('columnheader')).toHaveLength(8)
  const first = table.getByRole('button', { name: /Ana Park · Confirmed/ })
  const second = table.getByRole('button', { name: /Ivan Petrov · Pending/ })
  expect(first.style.gridColumn).toBe('1 / 3')
  expect(second.style.gridColumn).toBe('3 / 8')
  expect(first.style.gridRow).toBe(second.style.gridRow)
  fireEvent.click(screen.getByLabelText('Next period'))
  expect(input.value).toBe('2028-03-01')
  fireEvent.click(screen.getByLabelText('Previous period'))
  expect(input.value).toBe('2028-02-23')
  fireEvent.click(screen.getByText('30 days'))
  expect(within(await screen.findByRole('table')).getAllByRole('columnheader')).toHaveLength(31)
  fireEvent.click(screen.getByText('Today'))
  await screen.findByRole('table')
  expect(screen.queryByText('Ana Park')).toBeNull()
  expect(input.value).toBe(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Pacific/Kiritimati' }).format(new Date()))
  expect(request.mock.calls.filter(([url]) => url.includes('/rooms/'))).toHaveLength(2)
})

it('retries failed room loading', async () => {
  setup(true)
  fireEvent.click(await screen.findByText('Try again'))
  await screen.findByRole('table')
})

it('hides the grid until failed reservations have been reloaded', async () => {
  setup(false, true)
  await screen.findByText('Could not load reservations.')
  expect(screen.queryByRole('table')).toBeNull()
  fireEvent.click(screen.getByText('Try again'))
  await screen.findByRole('table')
})

async function openPanel() {
  const request = setup()
  await screen.findByRole('table')
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2028-02-23' } })
  fireEvent.click(await screen.findByRole('button', { name: /Ana Park · Confirmed/ }))
  await screen.findByText('Late arrival')
  return request
}

it('requires dirty room approval and sends the selected assignment IDs', async () => {
  const request = await openPanel()
  fireEvent.click(screen.getByText('Check in'))
  const panel = within(screen.getByRole('dialog', { name: 'Check in' }))
  const submit = panel.getByRole('button', { name: 'Confirm check-in' })
  expect(submit).toHaveProperty('disabled', true)
  fireEvent.click(panel.getByRole('radio', { name: /101/ }))
  expect(submit).toHaveProperty('disabled', false)
  fireEvent.click(panel.getByRole('radio', { name: /All eligible/ }))
  expect(submit).toHaveProperty('disabled', true)
  fireEvent.click(panel.getByRole('checkbox'))
  fireEvent.click(submit)
  await screen.findByText('Check-in complete.')
  const post = request.mock.calls.find(([url]) => url.endsWith('/reservations/7/check-in/'))
  expect(JSON.parse(String(post?.[1]?.body))).toEqual({
    version: 'v1', assignment_ids: [11, 12], dirty_overrides: [12],
  })
})

it('opens the full booking from one bar and preserves the calendar position', async () => {
  const request = await openPanel()
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByText('Room 301')).toBeTruthy()
  expect(dialog.getByText('123456')).toBeTruthy()
  expect(request.mock.calls.at(-1)?.[0]).toContain('/hotels/8/reservations/7/')
  fireEvent.click(dialog.getByLabelText('Close'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByLabelText('Start date')).toHaveProperty('value', '2028-02-23')
})

it('updates the calendar after editing', async () => {
  await openPanel()
  fireEvent.click(screen.getByText('Edit reservation'))
  await screen.findAllByText('Original room price retained')
  fireEvent.change(screen.getByLabelText(/First name/), { target: { value: 'Eva' } })
  fireEvent.click(screen.getByText('Save changes'))
  await screen.findByRole('button', { name: /Eva Park · Confirmed/ })
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('keeps the panel on dismissal and reloads the same dates after confirmed cancellation', async () => {
  await openPanel()
  fireEvent.click(screen.getByText('Cancel rooms'))
  fireEvent.click(screen.getByLabelText('Select all'))
  fireEvent.click(screen.getByText('Keep reservation'))
  expect(screen.getByText('Late arrival')).toBeTruthy()
  fireEvent.click(screen.getByText('Cancel rooms'))
  expect(screen.getByLabelText('Select all')).toHaveProperty('checked', false)
  fireEvent.click(screen.getByLabelText('Select all'))
  expect(screen.getByText(/entire reservation will be cancelled/)).toBeTruthy()
  fireEvent.click(screen.getByText('Confirm cancellation'))
  await screen.findByText('Reservation cancelled.')
  await waitFor(() => expect(screen.queryByText('Ana Park')).toBeNull())
  expect(screen.getByLabelText('Start date')).toHaveProperty('value', '2028-02-23')
})

async function openDraft() {
  const request = setup()
  await screen.findByRole('table')
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2028-02-29' } })
  fireEvent.click(await screen.findByRole('button', { name: /New reservation · Room 101 · 29 Feb 2028/ }))
  const panel = within(screen.getByRole('dialog'))
  await waitFor(() => expect(panel.getByLabelText(/Available room/)).toHaveProperty('value', '1'))
  return { request, panel }
}

it('prefills the chosen room for one night, saves and reloads the same range', async () => {
  const { request, panel } = await openDraft()
  expect(panel.getByLabelText(/Arrival/)).toHaveProperty('value', '2028-02-29')
  expect(panel.getByLabelText(/Departure/)).toHaveProperty('value', '2028-03-01')
  expect(panel.getByLabelText(/Available room/)).toHaveProperty('value', '1')
  fireEvent.change(panel.getByLabelText(/First name/), { target: { value: 'Eva' } })
  fireEvent.change(panel.getByLabelText(/Last name/), { target: { value: 'Petrova' } })
  fireEvent.change(panel.getByLabelText(/Phone number/), { target: { value: '123456' } })
  await panel.findByText('€320.00')
  fireEvent.click(panel.getByText('Save reservation'))
  await screen.findByRole('button', { name: /Eva Petrova · Confirmed/ })
  const post = request.mock.calls.find(([url]) => url.endsWith('/8/reservations/'))
  expect(JSON.parse(String(post?.[1]?.body)).rooms).toEqual([{ room_id: 1, arrival: '2028-02-29', departure: '2028-03-01' }])
  expect(screen.getByLabelText('Start date')).toHaveProperty('value', '2028-02-29')
})

it('does not silently substitute another room if a longer stay conflicts', async () => {
  const { request, panel } = await openDraft()
  fireEvent.change(panel.getByLabelText(/Departure/), { target: { value: '2028-03-03' } })
  await panel.findByText(/selected room is unavailable/)
  expect(panel.getByLabelText(/Available room/)).toHaveProperty('value', '')
  expect(panel.getByRole('button', { name: 'Save reservation' })).toHaveProperty('disabled', true)
  fireEvent.click(panel.getByText('Cancel'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(request.mock.calls.some(([url]) => url.endsWith('/8/reservations/'))).toBe(false)
})

it('only enables empty nights in service from today onwards', async () => {
  setup()
  await screen.findByRole('table')
  const input = screen.getByLabelText('Start date')
  fireEvent.change(input, { target: { value: '2028-02-23' } })
  await screen.findByText('Ana Park')
  expect(screen.queryAllByRole('button', { name: /New reservation · Room/ })).toHaveLength(0)
  fireEvent.change(input, { target: { value: '2000-01-01' } })
  await screen.findByRole('table')
  expect(screen.queryAllByRole('button', { name: /New reservation · Room/ })).toHaveLength(0)
  fireEvent.click(screen.getByText('Today'))
  await screen.findByRole('table')
  expect(screen.getAllByRole('button', { name: /New reservation · Room 101/ })).toHaveLength(14)
  expect(screen.queryByRole('button', { name: /New reservation · Room Garden B/ })).toBeNull()
})

it('counts available rooms by night across month boundaries even when groups collapse', async () => {
  setup()
  await screen.findByRole('table')
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2028-04-28' } })
  fireEvent.click(screen.getByText('7 days'))
  const table = within(await screen.findByRole('table'))
  const counts = () => within(table.getByText('Available').closest('tr')!).getAllByRole('cell').map(cell => cell.textContent)
  expect(counts()).toEqual(['0', '0', '1', '1', '0', '0', '1'])
  fireEvent.click(table.getByRole('button', { name: /Studio/ }))
  expect(counts()).toEqual(['0', '0', '1', '1', '0', '0', '1'])
})

it('allows clearing and replacing the start date and jumping from a day heading', async () => {
  const request = setup()
  await screen.findByRole('table')
  const input = screen.getByLabelText('Start date') as HTMLInputElement
  fireEvent.change(input, { target: { value: '2028-12-30' } })
  await screen.findByRole('table')
  fireEvent.change(input, { target: { value: '' } })
  expect(input.value).toBe('')
  expect(request.mock.calls.at(-1)?.[0]).toContain('start=2028-12-30')
  fireEvent.blur(input)
  expect(input.value).toBe('2028-12-30')
  fireEvent.change(input, { target: { value: '' } })
  fireEvent.change(input, { target: { value: '2029-01-30' } })
  fireEvent.click(await screen.findByRole('button', { name: 'Start from 1 Feb 2029' }))
  expect(input.value).toBe('2029-02-01')
  await screen.findByRole('table')
  expect(request.mock.calls.at(-1)?.[0]).toContain('start=2029-02-01')
})

it('updates the calendar panel after a payment for both rooms', async () => {
  await openPanel()
  fireEvent.click(screen.getByText('Record payment'))
  fireEvent.change(screen.getByLabelText('Amount (EUR)'), { target: { value: '320' } })
  fireEvent.click(screen.getByText('Save payment'))
  await screen.findByText('Fully paid')
  expect(screen.getByText('Payment · Cash')).toBeTruthy()
  expect(screen.getByText('Late arrival')).toBeTruthy()
})
