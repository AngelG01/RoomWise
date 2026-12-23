import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import AddRoomForm from './AddRoomForm'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function setup(response: Response) {
  const request = vi.fn().mockResolvedValueOnce(Response.json({ csrfToken: 'sample' }))
    .mockResolvedValueOnce(response)
  vi.stubGlobal('fetch', request)
  render(<AddRoomForm language="en" currency="USD" live={{ hotelId: '4', onSignedOut: vi.fn() }}
    rows={[{ id: 21, en: 'Park', bg: 'Park', rate: 154 }]} />)
  fireEvent.change(screen.getByLabelText(/Room name or number/), { target: { value: '01A' } })
  fireEvent.change(screen.getByLabelText(/Room type/), { target: { value: '21' } })
  fireEvent.change(screen.getByLabelText(/Maximum occupancy/), { target: { value: '3' } })
  return request
}

it.each([null, '0', '95,25'])('saves the selected rate override %s exactly once', async price => {
  const request = setup(Response.json({ id: 1 }, { status: 201 }))
  expect(screen.getByText(/\$154.00/)).toBeTruthy()
  if (price !== null) {
    fireEvent.click(screen.getByRole('switch'))
    fireEvent.change(screen.getByLabelText(/Custom nightly rate.*USD/), { target: { value: price } })
  }
  const submit = screen.getByText('Create room')
  fireEvent.click(submit)
  fireEvent.click(submit)
  await screen.findByText('Room created · 01A')
  expect(request).toHaveBeenCalledTimes(2)
  const [url, options] = request.mock.calls[1]
  expect(url).toBe('/api/v1/hotels/4/rooms/')
  expect(options.headers['X-CSRFToken']).toBe('sample')
  expect(JSON.parse(options.body)).toEqual({
    number: '01A', room_type_id: 21, max_occupancy: 3,
    housekeeping_status: 'clean', nightly_rate_override: price?.replace(',', '.') ?? null,
  })
})

it('sends a trimmed custom name with Cyrillic, spaces and punctuation', async () => {
  const request = setup(Response.json({ id: 2 }, { status: 201 }))
  fireEvent.change(screen.getByLabelText(/Room name or number/), { target: { value: '  Стая 2/Б - West  ' } })
  fireEvent.click(screen.getByText('Create room'))
  await screen.findByText('Room created · Стая 2/Б - West')
  expect(JSON.parse(request.mock.calls[1][1].body).number).toBe('Стая 2/Б - West')
})

it('retains the draft after a duplicate number', async () => {
  setup(Response.json({ errors: { number: [{ code: 'unique' }] } }, { status: 400 }))
  fireEvent.click(screen.getByText('Create room'))
  expect((await screen.findByRole('alert')).textContent).toContain('already in use')
  expect(screen.getByDisplayValue('01A')).toBeTruthy()
})
