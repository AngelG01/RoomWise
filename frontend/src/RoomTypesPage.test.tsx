import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import RoomTypesPage from './RoomTypesPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const suite = { id: 8, name: 'Suite', default_nightly_rate: '140.50' }
const hotel = () => Response.json({ currency: 'USD' })
const list = () => Response.json({ results: [suite], next: null })

it('retries failed reads and loads all pages using the hotel currency', async () => {
  const request = vi.fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(hotel())
    .mockResolvedValueOnce(Response.json({
      results: [{ ...suite, id: 1, name: 'Twin' }], next: 'http://example.test/?page=2',
    }))
    .mockResolvedValueOnce(list())
  vi.stubGlobal('fetch', request)
  render(<RoomTypesPage hotelId="2" language="en" onSignedOut={vi.fn()} />)
  fireEvent.click(await screen.findByText('Try again'))
  await screen.findByText('Suite')
  expect(screen.getByText('Twin')).toBeTruthy()
  expect(request.mock.calls[3][0]).toBe('/api/v1/hotels/2/room-types/?page=2')
  expect(screen.getAllByText(/\$140.50/)).toHaveLength(2)
})

it('keeps the row and explains a protected deletion', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(hotel())
    .mockResolvedValueOnce(list())
    .mockResolvedValueOnce(Response.json({ csrfToken: 'test-token' }))
    .mockResolvedValueOnce(Response.json({
      errors: { non_field_errors: [{ code: 'in_use' }] },
    }, { status: 400 }))
  vi.stubGlobal('fetch', request)
  const view = render(<RoomTypesPage hotelId="3" language="en" onSignedOut={vi.fn()} />)
  const button = await screen.findByLabelText('Delete Suite')
  const dialog = view.container.querySelector('dialog')!
  dialog.showModal = () => { dialog.open = true }
  fireEvent.click(button)
  fireEvent.click(within(dialog).getByText('Delete'))
  expect((await screen.findByRole('alert')).textContent).toContain('in use')
  const [url, options] = request.mock.calls[3]
  expect(url).toBe('/api/v1/hotels/3/room-types/8/')
  expect(options.method).toBe('DELETE')
  expect(options.headers['X-CSRFToken']).toBe('test-token')
  expect(screen.getByRole('rowheader').textContent).toBe('Suite')
})
