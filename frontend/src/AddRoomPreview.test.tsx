import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import AddRoomPreview from './AddRoomPreview'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('inherits rates, accepts zero and decimal commas and never saves', () => {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  render(<AddRoomPreview language="en" />)
  expect(screen.getByDisplayValue('Clean')).toBeTruthy()
  fireEvent.change(screen.getByLabelText(/Room name or number/), { target: { value: 'Garden Suite #1' } })
  fireEvent.change(screen.getByLabelText(/Maximum occupancy/), { target: { value: '2' } })
  const type = screen.getByLabelText(/Room type/)
  fireEvent.change(type, { target: { value: '2' } })
  expect(screen.getByText('€80.00')).toBeTruthy()
  fireEvent.click(screen.getByRole('switch'))
  const price = screen.getByLabelText(/Custom nightly/)
  fireEvent.change(price, { target: { value: '99,50' } })
  fireEvent.change(type, { target: { value: '1' } })
  expect(screen.getByText('€99.50')).toBeTruthy()
  fireEvent.change(price, { target: { value: '0' } })
  fireEvent.click(screen.getByText('Create room'))
  expect(screen.getByText('€0.00')).toBeTruthy()
  expect(screen.getByRole('status').textContent).toContain('valid')
  fireEvent.click(screen.getByRole('switch'))
  expect(screen.getByText('€50.00')).toBeTruthy()
  expect(request).not.toHaveBeenCalled()
})

it('validates input and translates errors without losing the draft', () => {
  const view = render(<AddRoomPreview language="en" />)
  fireEvent.change(screen.getByLabelText(/Room name or number/), { target: { value: 'A'.repeat(33) } })
  fireEvent.change(screen.getByLabelText(/Maximum occupancy/), { target: { value: '0' } })
  fireEvent.click(screen.getByRole('switch'))
  fireEvent.change(screen.getByLabelText(/Custom nightly/), { target: { value: '-1' } })
  fireEvent.click(screen.getByText('Create room'))
  expect(screen.getAllByRole('alert')).toHaveLength(4)
  expect(document.activeElement).toBe(screen.getByDisplayValue('A'.repeat(33)))
  view.rerender(<AddRoomPreview language="bg" />)
  expect(screen.getByDisplayValue('A'.repeat(33))).toBeTruthy()
  expect(screen.getByText(/Въведете цяло число/)).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Отказ' }).getAttribute('href')).toBe('/design/sidebar/#rooms')
})
