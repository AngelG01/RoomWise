import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import AccountPage from './AccountPage'

vi.mock('./useDashboard', () => ({ default: () => ({ loading: true, failed: false }) }))

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.lang = 'en'
})

const profile = () => Response.json({
  user: { email: 'owner@example.com' }, hotels: [{ id: 1, name: 'Hotel Rila', city: 'Sofia' }],
})
const csrf = () => Response.json({ csrfToken: 'sample-token' })

it('updates the chosen hotel and distinguishes matching names in the switcher', async () => {
  history.replaceState(null, '', '/account/?hotel=8&view=settings')
  const hotels = [{ id: 2, name: 'Rila', city: 'Sofia' }, { id: 8, name: 'Park', city: 'Varna' }]
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('auth/me/')) return Response.json({ user: { email: 'owner@example.com' }, hotels })
    if (url.endsWith('auth/csrf/')) return csrf()
    return Response.json({ id: 8, ...JSON.parse(String(init?.body)) })
  })
  vi.stubGlobal('fetch', request)
  render(<AccountPage />)
  const name = await screen.findByLabelText(/Hotel name/)
  fireEvent.change(name, { target: { value: '  ' } })
  expect(screen.getByText('Enter a hotel name.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.getByDisplayValue('Park')).toBeTruthy()
  expect(request).toHaveBeenCalledTimes(1)
  fireEvent.change(name, { target: { value: ' Rila ' } })
  fireEvent.change(screen.getByDisplayValue('Varna'), { target: { value: 'Sofia' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await screen.findByText('Hotel details saved.')
  expect(request).toHaveBeenLastCalledWith(expect.stringMatching(/hotels\/8\/$/), expect.objectContaining({
    method: 'PATCH', body: JSON.stringify({ name: 'Rila', city: 'Sofia' }),
  }))
  fireEvent.change(name, { target: { value: 'Unsaved' } })
  fireEvent.click(screen.getByRole('button', { name: /Switch hotel.*Rila.*#8/ }))
  fireEvent.click(screen.getByRole('button', { name: /Rila.*#2/ }))
  expect(screen.getByDisplayValue('Rila')).toBeTruthy()
  expect(location.search).toBe('?hotel=2&view=settings')
})

it('keeps unsaved hotel settings after an error and allows clearing the city', async () => {
  history.replaceState(null, '', '/account/?hotel=1&view=settings')
  const request = vi.fn().mockResolvedValueOnce(profile()).mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(new Response(null, { status: 500 })).mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(Response.json({ id: 1, name: 'Hotel Rila', city: '' }))
  vi.stubGlobal('fetch', request)
  render(<AccountPage />)
  fireEvent.change(await screen.findByDisplayValue('Sofia'), { target: { value: '' } })
  const save = screen.getByRole('button', { name: 'Save changes' })
  fireEvent.click(save)
  await screen.findByRole('alert')
  fireEvent.click(save)
  await screen.findByText('Hotel details saved.')
  expect(request.mock.calls[4][1].body).toBe(JSON.stringify({ city: '' }))
})

it('opens the dashboard and routes between live room tools and the profile', async () => {
  const request = vi.fn(async (url: string) => {
    if (url.endsWith('auth/me/')) return Response.json({
      user: { first_name: 'Elena', last_name: 'Petrova', email: 'owner@example.com' },
      hotels: [{ id: 8, name: 'Rila', city: 'Sofia' }],
    })
    if (url.includes('/8/rooms/')) return Response.json({
      currency: 'EUR', count: 1, next: null, results: [{ id: 1, number: 'Garden Suite', room_type_name: 'Suite',
        max_occupancy: 3, nightly_rate: '150.00', housekeeping_status: 'clean' }],
    })
    if (url.includes('room-types')) return Response.json({
      results: [{ id: 32, name: 'Suite', default_nightly_rate: '150.00' }], next: null,
    })
    return Response.json({ currency: 'EUR' })
  })
  vi.stubGlobal('fetch', request)
  render(<AccountPage />)
  await screen.findByRole('heading', { name: 'Dashboard' })
  const sample = screen.getByRole('checkbox', { name: /Show sample data/ })
  expect(screen.queryByRole('slider')).toBeNull()
  fireEvent.click(sample)
  expect(screen.getByText('€18,640')).toBeTruthy()
  expect(screen.getByText(/Sample data · 1–14 Dec/)).toBeTruthy()
  expect(screen.getAllByText('75%')).toHaveLength(2)
  expect(within(screen.getByRole('region', { name: 'Occupancy' })).getAllByRole('listitem')).toHaveLength(7)
  const activity = within(screen.getByRole('region', { name: 'Recent activity' }))
  expect(activity.getByText('Sample data · 14 Dec 2026')).toBeTruthy()
  expect(activity.getAllByRole('listitem').map(row => row.querySelector('time')?.textContent))
    .toEqual(['14:35', '13:10', '11:45', '10:20'])
  expect(activity.getByText('Guest checked out')).toBeTruthy()
  expect(screen.getByRole('slider')).toBeTruthy()
  fireEvent.click(sample)
  expect(screen.queryByText('€18,640')).toBeNull()
  expect(screen.queryByText('Guest checked out')).toBeNull()
  expect(screen.getByText('Loading activity…')).toBeTruthy()
  expect(screen.queryByText('75%')).toBeNull()
  expect(screen.getByText('Loading revenue…')).toBeTruthy()
  expect(screen.getByText('Elena Petrova')).toBeTruthy()
  fireEvent.click(screen.getByRole('link', { name: 'Rooms' }))
  await screen.findByRole('rowheader', { name: 'Garden Suite' })
  expect(location.search).toBe('?hotel=8&view=rooms')
  fireEvent.click(screen.getByRole('link', { name: 'Room types' }))
  await screen.findByRole('rowheader', { name: 'Suite' })
  fireEvent.click(screen.getByRole('link', { name: 'Add room' }))
  await screen.findByRole('option', { name: 'Suite' })
  history.back()
  await screen.findByRole('rowheader', { name: 'Suite' })
  fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }))
  expect(location.search).toBe('?hotel=8')
  fireEvent.click(screen.getByRole('button', { name: 'Owner profile' }))
  expect(screen.getByText('owner@example.com')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy()
})

it('keeps quick actions scoped to the selected hotel and enables both stay actions', async () => {
  history.replaceState(null, '', '/account/?hotel=2')
  const hotels = [1, 2].map(id => ({ id, name: 'Rila', city: 'Sofia' }))
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.endsWith('auth/me/')) return Response.json({ user: { email: 'owner@example.com' }, hotels })
    if (url.includes('/hotels/2/room-types')) return Response.json({
      results: [{ id: 21, name: 'Studio', default_nightly_rate: '90.00' }], next: null,
    })
    return Response.json({ currency: 'EUR' })
  }))
  render(<AccountPage />)
  const actions = within(await screen.findByRole('group', { name: 'Quick actions' }))
  expect(actions.getByRole('link', { name: 'New reservation' }).getAttribute('href')).toBe('?hotel=2&view=new-reservation')
  expect(actions.getByRole('button', { name: 'Check in' }).hasAttribute('disabled')).toBe(false)
  expect(actions.getByRole('button', { name: 'Check out' }).hasAttribute('disabled')).toBe(false)
  fireEvent.click(actions.getByRole('link', { name: 'Add room' }))
  expect(location.search).toBe('?hotel=2&view=add-room')
  await screen.findByRole('option', { name: 'Studio' })
})

it('clears add-room details and loads the new hotel inventory on a switch', async () => {
  history.replaceState(null, '', '/account/?hotel=1&view=add-room')
  const hotels = [{ id: 1, name: 'Rila', city: '' }, { id: 2, name: 'Park', city: '' }]
  const request = vi.fn(async (url: string) => {
    if (url.endsWith('auth/me/')) return Response.json({ user: { email: 'owner@example.com' }, hotels })
    if (!url.includes('room-types')) return Response.json({ currency: 'EUR' })
    const name = url.includes('/1/') ? 'Suite' : 'Studio'
    return Response.json({ results: [{ id: 12, name, default_nightly_rate: '80.00' }], next: null })
  })
  vi.stubGlobal('fetch', request)
  render(<AccountPage />)
  await screen.findByRole('option', { name: 'Suite' })
  fireEvent.change(screen.getByLabelText(/Room name or number/), { target: { value: '01A' } })
  fireEvent.click(screen.getByRole('button', { name: 'Switch hotel: Rila' }))
  fireEvent.click(screen.getByRole('button', { name: 'Park' }))
  await screen.findByRole('option', { name: 'Studio' })
  expect(screen.queryByDisplayValue('01A')).toBeNull()
  expect(screen.queryByRole('option', { name: 'Suite' })).toBeNull()
  expect(location.search).toBe('?hotel=2&view=add-room')
})

it('opens setup from the selected hotel and cancels without writing', async () => {
  const request = vi.fn(async () => profile())
  vi.stubGlobal('fetch', request)
  history.replaceState(null, '', '/account/')
  const account = render(<AccountPage />)
  fireEvent.click(await screen.findByRole('button', { name: /Switch hotel/ }))
  const add = screen.getByRole('link', { name: 'Add another hotel' })
  expect(add.getAttribute('href')).toBe('?hotel=1&add=1')
  history.pushState(null, '', add.getAttribute('href')!)
  account.unmount()
  render(<AccountPage />)
  await screen.findByRole('heading', { name: 'Add another hotel' })
  fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'bg' } })
  fireEvent.click(screen.getByText('Отказ'))
  expect(location.search).toBe('?hotel=1')
  expect(screen.getByRole('button', { name: /Смяна на хотел.*Hotel Rila/ })).toBeTruthy()
  expect(request).toHaveBeenCalledTimes(2)
})

it('selects the new property and retains the original even with matching names and cities', async () => {
  history.replaceState(null, '', '/account/?hotel=1&add=1')
  const added = { id: 8, name: 'Hotel Rila', city: 'Sofia' }
  const request = vi.fn().mockResolvedValueOnce(profile()).mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(Response.json(added, { status: 201 }))
  vi.stubGlobal('fetch', request)
  render(<AccountPage />)
  fireEvent.change(await screen.findByLabelText(/Hotel name/), { target: { value: added.name } })
  fireEvent.change(screen.getByLabelText(/City/), { target: { value: added.city } })
  fireEvent.click(screen.getByText('Create hotel'))
  const trigger = await screen.findByRole('button', { name: /Switch hotel.*#8/ })
  expect(location.search).toBe('?hotel=8')
  expect(request.mock.calls[2][0]).toBe('/api/v1/hotels/')
  fireEvent.click(trigger)
  fireEvent.click(screen.getByRole('button', { name: 'Hotel Rila · Sofia · #1' }))
  expect(location.search).toBe('?hotel=1')
})

it('keeps the active hotel in the URL through switching, refresh and history navigation', async () => {
  const hotels = [12, 45].map(id => ({ id, name: 'Rila', city: 'Sofia' }))
  const request = vi.fn(async () => Response.json({ user: { email: 'owner@example.com' }, hotels }))
  vi.stubGlobal('fetch', request)
  history.replaceState(null, '', '/account/')
  const page = render(<AccountPage />)
  const trigger = await screen.findByRole('button', { name: /Switch hotel.*#12/ })
  await waitFor(() => expect(location.search).toBe('?hotel=12'))
  fireEvent.click(trigger)
  fireEvent.click(screen.getByRole('button', { name: 'Rila · Sofia · #45' }))
  expect(location.search).toBe('?hotel=45')
  expect(trigger.textContent).toContain('#45')
  expect(request).toHaveBeenCalledOnce()
  page.unmount()
  render(<AccountPage />)
  await screen.findByRole('button', { name: /Switch hotel.*#45/ })
  history.back()
  await screen.findByRole('button', { name: /Switch hotel.*#12/ })
})

it('keeps the newer hotel selection when an earlier session refresh finishes', async () => {
  const hotels = [{ id: 1, name: 'Rila', city: '' }, { id: 2, name: 'Park', city: '' }]
  const response = () => Response.json({ user: { email: 'owner@example.com' }, hotels })
  let finish!: (response: Response) => void
  const pending = new Promise<Response>(resolve => { finish = resolve })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(response()).mockReturnValueOnce(pending))
  render(<AccountPage />)
  const trigger = await screen.findByRole('button', { name: 'Switch hotel: Rila' })
  fireEvent(document, new Event('visibilitychange'))
  fireEvent.click(trigger)
  fireEvent.click(screen.getByRole('button', { name: 'Park' }))
  finish(Response.json({ user: { email: 'verified@example.com' }, hotels }))
  await screen.findByText(/verified@example.com/)
  expect(screen.getByRole('button', { name: 'Switch hotel: Park' })).toBeTruthy()
  expect(location.search).toBe('?hotel=2')
})

it('does not silently select a different hotel for an inaccessible link', async () => {
  history.replaceState(null, '', '/account/?hotel=999')
  vi.stubGlobal('fetch', vi.fn(async () => profile()))
  render(<AccountPage />)
  await screen.findByRole('alert')
  expect(screen.queryByRole('button', { name: /Switch hotel/ })).toBeNull()
  fireEvent.click(screen.getByText('Open your first hotel'))
  expect(location.search).toBe('?hotel=1')
  expect(screen.getByRole('button', { name: /Switch hotel: Hotel Rila/ })).toBeTruthy()
})

async function submitFirstHotel(response: () => Promise<Response>) {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ user: { email: 'owner@example.com' }, hotels: [] }))
    .mockResolvedValueOnce(csrf())
    .mockImplementationOnce(response)
  vi.stubGlobal('fetch', request)
  const redirect = vi.fn()
  render(<AccountPage onSignedOut={redirect} />)
  fireEvent.change(await screen.findByLabelText(/Hotel name/), { target: { value: 'Hotel Rila' } })
  fireEvent.change(screen.getByLabelText(/City/), { target: { value: 'Sofia' } })
  const submit = screen.getByText('Create hotel')
  fireEvent.click(submit)
  fireEvent.click(submit)
  return { request, redirect }
}

it('creates the first hotel once and shows the saved property on return', async () => {
  const hotel = { id: 1, name: 'Hotel Rila', city: 'Sofia' }
  const { request } = await submitFirstHotel(async () => Response.json(hotel, { status: 201 }))
  await screen.findByRole('button', { name: /Switch hotel: Hotel Rila · Sofia/ })
  expect(request).toHaveBeenCalledTimes(3)
  const [url, options] = request.mock.calls[2]
  expect(url).toBe('/api/v1/hotels/')
  expect(options.headers['X-CSRFToken']).toBe('sample-token')
  expect(JSON.parse(options.body)).toEqual({
    name: hotel.name, city: hotel.city, time_zone: 'Europe/Sofia', currency: 'EUR',
  })
  cleanup()
  request.mockResolvedValueOnce(profile())
  render(<AccountPage />)
  await screen.findByRole('button', { name: /Switch hotel: Hotel Rila · Sofia/ })
  expect(screen.queryByText('Create hotel')).toBeNull()
})

it('redirects when the session expires during setup', async () => {
  const { redirect } = await submitFirstHotel(async () => new Response(null, { status: 403 }))
  await waitFor(() => expect(redirect).toHaveBeenCalledOnce())
})

it('keeps entered details when creation cannot be confirmed', async () => {
  await submitFirstHotel(async () => { throw new Error('offline') })
  expect((await screen.findByRole('alert')).textContent).toContain('Reload')
  expect(screen.getByDisplayValue('Hotel Rila')).toBeTruthy()
})

it('redirects an anonymous visitor without showing account details', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 403 })))
  const redirect = vi.fn()
  render(<AccountPage onSignedOut={redirect} />)
  await waitFor(() => expect(redirect).toHaveBeenCalledOnce())
  expect(screen.queryByText(/Signed in as/)).toBeNull()
})

it('hides the email immediately and redirects only after logout succeeds', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(profile())
    .mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', request)
  const redirect = vi.fn()
  render(<AccountPage onSignedOut={redirect} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Owner profile' }))
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
  expect(screen.queryByText(/owner@example.com/)).toBeNull()
  expect(redirect).not.toHaveBeenCalled()
  await waitFor(() => expect(redirect).toHaveBeenCalledOnce())
  const [url, options] = request.mock.calls[2]
  expect(url).toBe('/api/v1/auth/logout/')
  expect(options.method).toBe('POST')
  expect(options.headers['X-CSRFToken']).toBe('sample-token')
})

it('rechecks the session before displaying a restored page', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(profile())
    .mockResolvedValueOnce(new Response(null, { status: 403 })))
  const redirect = vi.fn()
  render(<AccountPage onSignedOut={redirect} />)
  await screen.findByText(/owner@example.com/)
  fireEvent(window, new PageTransitionEvent('pagehide', { persisted: true }))
  expect(screen.queryByText(/owner@example.com/)).toBeNull()
  fireEvent(window, new PageTransitionEvent('pageshow', { persisted: true }))
  await waitFor(() => expect(redirect).toHaveBeenCalledOnce())
  expect(screen.queryByText(/owner@example.com/)).toBeNull()
})

it('offers a Bulgarian retry after failed sign-out', async () => {
  localStorage.setItem('roomwise.language', 'bg')
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(profile())
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(new Response(null, { status: 204 })))
  const redirect = vi.fn()
  render(<AccountPage onSignedOut={redirect} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Профил на собственика' }))
  fireEvent.click(screen.getByRole('button', { name: 'Изход' }))
  expect((await screen.findByRole('alert')).textContent).toContain('Опитайте отново')
  expect(redirect).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Изход' }))
  await waitFor(() => expect(redirect).toHaveBeenCalledOnce())
})
