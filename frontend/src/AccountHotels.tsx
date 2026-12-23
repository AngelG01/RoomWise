import { ArrowLeft, LogOut, UserRound } from 'lucide-react'
import { useEffect, useState, type MouseEvent } from 'react'
import type { Account, HotelSummary } from './auth'
import PaymentsPage from './PaymentsPage'
import HotelSettings from './HotelSettings'
import Header from './components/Header'
import Sidebar, { sections } from './components/Sidebar'
import RoomTypesPage from './RoomTypesPage'
import RoomsPage from './RoomsPage'
import Dashboard from './Dashboard'
import ReservationList from './ReservationList'
import BookingPage from './BookingPage'
import CalendarPage from './CalendarPage'
import HousekeepingPage from './HousekeepingPage'
import type { Language } from './language'

type Props = {
  account: Account
  language: Language
  changeLanguage: (language: Language) => void
  onSignOut: () => void
  onSignedOut: () => void
  onHotelSaved: (hotel: HotelSummary) => void
}

function readRoute() {
  const params = new URLSearchParams(location.search)
  return { selected: params.get('hotel'), view: params.get('view') ?? 'dashboard' }
}

export default function AccountHotels({ account, language, changeLanguage, onSignOut, onSignedOut, onHotelSaved }: Props) {
  const [{ selected, view }, setRoute] = useState(readRoute)
  const choices = account.hotels.map(({ id, name, city, time_zone }) => ({ id: String(id), name, city, time_zone }))
  const firstId = choices[0].id
  const hotel = choices.find(item => item.id === (selected ?? firstId))
  const inventory = view === 'add-room' || view === 'room-types'
  const section = sections.find(item => item.id === (inventory ? 'rooms' : view === 'new-reservation' ? 'reservations' : view)) ?? sections[0]
  const bg = language === 'bg'

  useEffect(() => {
    if (selected === null) {
      const url = new URL(location.href)
      url.searchParams.set('hotel', firstId)
      history.replaceState(history.state, '', url)
      setRoute(readRoute())
    }
  }, [selected, firstId])

  useEffect(() => {
    const restore = () => setRoute(readRoute())
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])

  useEffect(() => {
    document.title = (view === 'add-room' ? (bg ? 'Добавяне на стая' : 'Add room')
      : view === 'new-reservation' ? (bg ? 'Нова резервация' : 'New reservation')
      : view === 'room-types' ? (bg ? 'Типове стаи' : 'Room types') : section[language]) + ' · RoomWise'
    document.documentElement.scrollTop = 0
  }, [section, view, language, bg])

  function choose(id: string) {
    if (id === selected) return
    const url = new URL(location.href)
    url.searchParams.set('hotel', id)
    if (hotel) history.pushState(null, '', url)
    else history.replaceState(null, '', url)
    setRoute(readRoute())
  }

  function navigate(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const link = (event.target as Element).closest('a')
    if (!link || link.target || link.origin !== location.origin || link.pathname !== location.pathname) return
    const query = new URLSearchParams(link.search)
    if (query.has('add') || query.get('hotel') !== hotel?.id) return
    event.preventDefault()
    if (link.href !== location.href) history.pushState(null, '', link.href)
    setRoute(readRoute())
  }

  if (!hotel) return (
    <main className="grid min-h-dvh place-content-center gap-3 text-center">
      <p role="alert">{language === 'bg' ? 'Този хотел не е достъпен.' : 'This hotel is unavailable.'}</p>
      <button type="button" className="min-h-11 cursor-pointer font-semibold text-brand hover:underline"
        onClick={() => choose(firstId)}>
        {language === 'bg' ? 'Отворете първия си хотел' : 'Open your first hotel'}
      </button>
    </main>
  )

  const hrefFor = (id: string) => '?hotel=' + hotel.id + (id === 'dashboard' ? '' : '&view=' + id)

  return (
    <div className="hotel-theme flex min-h-dvh" onClick={navigate}>
      <Sidebar language={language} active={section.id} hrefFor={hrefFor} />
      <div className="min-w-0 flex-1">
        <Header hotels={choices} hotel={hotel} onHotelChange={choose}
          owner={account.owner} language={language} onLanguageChange={changeLanguage}
          live={{ email: account.email, settingsHref: hrefFor('settings'), onSignOut }} />
        <main key={hotel.id + ':' + view} className="mx-auto max-w-[96rem] px-4 pb-8 sm:px-6">
          {section.id === 'dashboard' ? (
            <Dashboard hotelId={hotel.id} timeZone={hotel.time_zone} language={language} hrefFor={hrefFor} onSignedOut={onSignedOut} />
          ) : section.id === 'calendar' ? (
            <CalendarPage hotelId={hotel.id} timeZone={hotel.time_zone} language={language}
              onSignedOut={onSignedOut} newHref={hrefFor('new-reservation')} addRoomHref={hrefFor('add-room')} />
          ) : view === 'new-reservation' ? (
            <BookingPage hotelId={hotel.id} timeZone={hotel.time_zone} language={language} onSignedOut={onSignedOut}
              cancelHref={hrefFor('reservations')} />
          ) : section.id === 'reservations' ? (
            <ReservationList hotelId={hotel.id} timeZone={hotel.time_zone} language={language} onSignedOut={onSignedOut}
              newHref={hrefFor('new-reservation')} />
          ) : section.id === 'housekeeping' ? (
            <HousekeepingPage hotelId={hotel.id} language={language} onSignedOut={onSignedOut}
              addRoomHref={hrefFor('add-room')} />
          ) : view === 'rooms' ? (
            <RoomsPage hotelId={hotel.id} language={language} onSignedOut={onSignedOut} hrefFor={hrefFor} />
          ) : section.id === 'rooms' ? (
            <>
              <nav aria-label={bg ? 'Управление на стаите' : 'Room management'} className="flex justify-between gap-x-2 border-b border-line pt-3 text-xs font-semibold sm:justify-start sm:gap-x-6 sm:text-sm">
                {['rooms', 'room-types', 'add-room'].map((id, i) => (
                  <a key={id} href={hrefFor(id)} aria-current={view === id ? 'page' : undefined}
                    className="border-b-2 border-transparent py-3 text-muted hover:text-brand aria-[current=page]:border-brand aria-[current=page]:text-brand">
                    {(bg ? ['Всички стаи', 'Типове стаи', 'Добавяне на стая'] : ['All rooms', 'Room types', 'Add room'])[i]}
                  </a>
                ))}
              </nav>
              <RoomTypesPage hotelId={hotel.id} language={language} onSignedOut={onSignedOut} addRoom={view === 'add-room'} />
            </>
          ) : section.id === 'settings' ? (
            <section className="space-y-5 py-5 sm:space-y-7 sm:py-[30px]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="hotel-page-title">{section[language]}</h1>
                <a className="flex items-center gap-2 text-sm font-semibold text-brand hover:underline" href={hrefFor('dashboard')}>
                  <ArrowLeft size={16} aria-hidden="true" />
                  {bg ? 'Към таблото' : 'Back to dashboard'}
                </a>
              </div>
              <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(19rem,1fr)]">
                <HotelSettings hotel={hotel} language={language} onSaved={onHotelSaved} onSignedOut={onSignedOut} />
                <section className="min-w-0 rounded-panel border border-line bg-surface p-4 shadow-panel sm:p-6">
                  <h2 className="type-section mb-5 flex items-center gap-3">
                    <UserRound className="size-8 shrink-0 rounded-full bg-highlight p-1.5 text-brand" strokeWidth={1.6} aria-hidden="true" />
                    {bg ? 'Профил' : 'Account'}
                  </h2>
                  {account.owner !== account.email && <p className="wrap-anywhere font-semibold">{account.owner}</p>}
                  <p className="mt-1 wrap-anywhere text-sm text-muted">{account.email}</p>
                  <div className="mt-5 border-t border-line pt-4">
                    <button className="flex min-h-10 cursor-pointer items-center gap-2 font-semibold text-brand hover:underline" onClick={onSignOut}>
                      <LogOut size={16} aria-hidden="true" />
                      {bg ? 'Изход' : 'Sign out'}
                    </button>
                  </div>
                </section>
              </div>
            </section>
          ) : (
            <PaymentsPage hotelId={hotel.id} timeZone={hotel.time_zone} language={language} onSignedOut={onSignedOut} dashboardHref={hrefFor('dashboard')} />
          )}
        </main>
      </div>
    </div>
  )
}
