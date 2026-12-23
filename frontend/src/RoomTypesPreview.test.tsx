import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import RoomTypesPreview from './RoomTypesPreview'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function setup() {
  const view = render(<RoomTypesPreview hotelId="1" language="en" />)
  const dialog = view.container.querySelector('dialog')!
  dialog.showModal = () => { dialog.open = true }
  dialog.close = () => { dialog.open = false; fireEvent(dialog, new Event('close')) }
  return { view, modal: within(dialog) }
}

it('checks names and rates, saves decimal commas and keeps preview edits hotel-specific', async () => {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  const { view, modal } = setup()
  fireEvent.click(screen.getByText('Add room type'))
  const name = modal.getByLabelText(/Room type/)
  const price = modal.getByLabelText(/Nightly rate/)
  const save = modal.getByRole('button', { name: 'Add room type' })
  fireEvent.change(name, { target: { value: ' suite ' } })
  fireEvent.click(save)
  expect(modal.getByRole('alert').textContent).toContain('already')
  fireEvent.change(name, { target: { value: 'Loft' } })
  fireEvent.change(price, { target: { value: '-1' } })
  fireEvent.click(save)
  expect(modal.getByRole('alert').textContent).toContain('decimal')
  fireEvent.change(price, { target: { value: '94,50' } })
  fireEvent.click(save)
  expect(await screen.findByText(/94.50/)).toBeTruthy()
  fireEvent.click(screen.getByLabelText('Edit Loft'))
  fireEvent.change(modal.getByLabelText(/Room type/), { target: { value: 'Garden Loft' } })
  fireEvent.click(modal.getByText('Save changes'))
  expect(await screen.findByText('Garden Loft')).toBeTruthy()
  view.rerender(<RoomTypesPreview hotelId="2" language="bg" />)
  expect(screen.queryByText('Garden Loft')).toBeNull()
  expect(screen.getByText('Единична стая')).toBeTruthy()
  expect(request).not.toHaveBeenCalled()
})

it('only removes a type after explicit confirmation', async () => {
  const { modal } = setup()
  fireEvent.click(screen.getByLabelText('Delete Suite'))
  fireEvent.click(modal.getByText('Cancel'))
  fireEvent.click(screen.getByLabelText('Delete Suite'))
  fireEvent.click(modal.getByText('Delete'))
  await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(screen.queryByText('Suite')).toBeNull()
})
