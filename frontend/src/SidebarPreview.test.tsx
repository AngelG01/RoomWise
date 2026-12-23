import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import SidebarPreview from './SidebarPreview'
import Header from './components/Header'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.lang = 'en'
  history.replaceState(null, '', '/')
})

it('marks only the current destination and follows URL changes', () => {
  render(<SidebarPreview />)
  const nav = within(screen.getByRole('complementary'))
  expect(nav.getAllByRole('link')).toHaveLength(7)
  expect(nav.queryByRole('link', { name: 'Guests' })).toBeNull()
  expect(nav.getByRole('link', { current: 'page' }).textContent).toBe('Dashboard')
  expect(nav.getByRole('link', { name: 'Rooms' }).getAttribute('href')).toBe('#rooms')
  history.replaceState(null, '', '#rooms')
  fireEvent(window, new HashChangeEvent('hashchange'))
  expect(nav.getByRole('link', { current: 'page' }).textContent).toBe('Rooms')
  expect(screen.getByRole('heading').textContent).toBe('Rooms')
})

it('keeps the active page while translating the navigation', () => {
  history.replaceState(null, '', '#settings')
  render(<SidebarPreview />)
  fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'bg' } })
  expect(screen.getByRole('heading').textContent).toBe('Настройки')
  expect(screen.getByRole('button', { name: /Смяна на хотел/ })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Профил на собственика' })).toBeTruthy()
  expect(screen.getByRole('link', { current: 'page' }).textContent).toBe('Настройки')
})

it('distinguishes hotels with the same name by ID without changing the page', () => {
  history.replaceState(null, '', '#rooms')
  render(<SidebarPreview />)
  const select = screen.getByRole('button', { name: /Switch hotel/ })
  for (const city of ['Bansko', 'Borovets']) {
    fireEvent.click(select)
    fireEvent.click(screen.getByRole('button', { name: 'Hotel Rila · ' + city }))
    expect(document.activeElement).toBe(select)
    expect(screen.getByRole('main').textContent).toContain('Hotel Rila · ' + city)
    expect(screen.getByRole('heading').textContent).toBe('Rooms')
  }
})

it('retains the full Bulgarian hotel name in the picker and profile', () => {
  const hotel = { id: '9', name: 'Семеен хотел и уелнес център Стара планина', city: 'Троян' }
  render(<Header hotels={[hotel]} hotel={hotel} onHotelChange={vi.fn()}
    language="bg" onLanguageChange={vi.fn()} owner="Елена Петрова" />)
  const fullName = hotel.name + ' · ' + hotel.city
  expect(screen.getByTitle(fullName).textContent).toBe(fullName)
  fireEvent.click(screen.getByRole('button', { name: /Смяна на хотел/ }))
  expect(screen.getByRole('button', { name: fullName, pressed: true })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Профил на собственика' }))
  expect(screen.getByText(fullName, { selector: 'p' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Настройки' })).toBeTruthy()
})

it('distinguishes identical properties, supports keyboard movement and closes on dismissal', async () => {
  render(<SidebarPreview />)
  const trigger = screen.getByRole('button', { name: /Switch hotel.*#1/ })
  fireEvent.keyDown(trigger, { key: 'ArrowDown' })
  const first = screen.getByRole('button', { name: /Vitosha.*#1/, pressed: true })
  await vi.waitFor(() => expect(document.activeElement).toBe(first))
  fireEvent.keyDown(first, { key: 'ArrowDown' })
  const second = screen.getByRole('button', { name: /Vitosha.*#4/, pressed: false })
  await vi.waitFor(() => expect(document.activeElement).toBe(second))
  fireEvent.click(second)
  expect(trigger.textContent).toContain('#4')
  fireEvent.click(trigger)
  const add = screen.getByRole('link', { name: 'Add another hotel' })
  expect(add.getAttribute('href')).toBe('/design/hotel-setup/')
  fireEvent.keyDown(add, { key: 'Escape' })
  expect(document.activeElement).toBe(trigger)
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(trigger)
  fireEvent.pointerDown(screen.getByRole('main'))
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
})

it('closes the profile with Escape and restores focus', () => {
  render(<SidebarPreview />)
  const header = within(screen.getByRole('banner'))
  const button = header.getByRole('button', { name: 'Owner profile' })
  fireEvent.click(button)
  const settings = header.getByRole('link', { name: 'Settings' })
  expect(settings.getAttribute('href')).toBe('#settings')
  settings.focus()
  fireEvent.keyDown(settings, { key: 'Escape' })
  expect(document.activeElement).toBe(button)
  expect(button.getAttribute('aria-expanded')).toBe('false')
})

it('shows only one header panel and dismisses it on outside interaction', () => {
  render(<SidebarPreview />)
  const profile = screen.getByRole('button', { name: 'Owner profile' })
  const bell = screen.getByRole('button', { name: 'Notifications' })
  fireEvent.click(profile)
  fireEvent.click(bell)
  expect(profile.getAttribute('aria-expanded')).toBe('false')
  expect(screen.getByText(/later release/)).toBeTruthy()
  fireEvent.pointerDown(screen.getByRole('main'))
  expect(bell.getAttribute('aria-expanded')).toBe('false')
})

it('opens the mobile menu and dismisses it on selection', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const { container } = render(<SidebarPreview />)
  const dialog = container.querySelector('dialog')!
  // jsdom does not implement native modal behavior.
  dialog.showModal = () => { dialog.open = true }
  dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')) }
  const trigger = screen.getByRole('button', { name: 'Open menu' })
  fireEvent.click(trigger)
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('link', { name: 'Calendar' }))
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  expect(dialog.open).toBe(false)
})
