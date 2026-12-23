import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import Dashboard from './Dashboard'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const counts = (clean: number) => Response.json({
  housekeeping: { clean, dirty: 0, cleaning: 0, out_of_service: 0 },
})

it('distinguishes an empty hotel from a failed request and refreshes the counts', async () => {
  const request = vi.fn().mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(counts(0)).mockResolvedValueOnce(counts(3))
  vi.stubGlobal('fetch', request)
  render(<Dashboard hrefFor={id => id} hotelId="12" language="en" onSignedOut={vi.fn()} />)
  fireEvent.click(await screen.findByText('Try again'))
  await screen.findByText(/Add a room/)
  fireEvent.click(screen.getByLabelText('Refresh housekeeping'))
  await screen.findByText('100%')
  expect(screen.getByText('3')).toBeTruthy()
  expect(request.mock.calls[2][0]).toBe('/api/v1/hotels/12/dashboard/')
})

it('shows only the new hotel after switching, including rooms out of service', async () => {
  const request = vi.fn().mockResolvedValueOnce(counts(9)).mockResolvedValueOnce(Response.json({
    housekeeping: { clean: 1, dirty: 2, cleaning: 3, out_of_service: 4 },
  }))
  vi.stubGlobal('fetch', request)
  const view = render(<Dashboard hrefFor={id => id} key="1" hotelId="1" language="en" onSignedOut={vi.fn()} />)
  await screen.findByText('9')
  view.rerender(<Dashboard hrefFor={id => id} key="2" hotelId="2" language="bg" onSignedOut={vi.fn()} />)
  expect(screen.queryByText('9')).toBeNull()
  const row = (await screen.findByText('Извън експлоатация')).parentElement!
  expect(within(row).getByText('4')).toBeTruthy()
  expect(screen.getByText('40%')).toBeTruthy()
})
