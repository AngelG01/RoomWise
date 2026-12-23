import { useEffect, useRef, useState } from 'react'
import { BedDouble, ChevronDown, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { availableRoomsOn, CalendarLegend, CalendarStays, useCalendarStays } from './CalendarStays'
import CalendarReservation from './CalendarReservation'
import BookingPage from './BookingPage'
import useHotelRooms, { groupRooms } from './useHotelRooms'
import Button from './components/Button'
import type { Language } from './language'

type Props = {
  hotelId: string
  timeZone?: string
  language: Language
  newHref: string
  addRoomHref: string
  onSignedOut: () => void
}

function shift(date: string, days: number) {
  const result = new Date(date)
  result.setUTCDate(result.getUTCDate() + days)
  return result
}

export default function CalendarPage({ hotelId, timeZone = 'Europe/Sofia', language, newHref, addRoomHref, onSignedOut }: Props) {
  const bg = language === 'bg'
  const locale = bg ? 'bg-BG' : 'en-GB'
  const { rooms, failed, refresh } = useHotelRooms(hotelId, onSignedOut)
  const [collapsed, setCollapsed] = useState<number[]>([])
  const [period, setPeriod] = useState(14)
  const [clock, setClock] = useState(Date.now)
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone }).format(clock)
  const [selected, setSelected] = useState('')
  const [incomplete, setIncomplete] = useState(false)
  const start = selected || today
  const bookings = useCalendarStays(hotelId, start, period, onSignedOut)
  const [reservation, setReservation] = useState<number | null>(null)
  const [draft, setDraft] = useState<{ roomId: number; arrival: string; departure: string } | null>(null)
  const [notice, setNotice] = useState('')
  const grid = useRef<HTMLDivElement>(null)
  const dates = Array.from({ length: period }, (_, i) => shift(start, i))
  const heading = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' })
  const range = heading.formatRange(dates[0], dates[period - 1])

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  function navigate(value: string) {
    if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return
    setIncomplete(false)
    setSelected(value)
    if (grid.current) grid.current.scrollLeft = 0
  }

  const columns = dates.map(date => ({
    date, iso: date.toISOString().slice(0, 10), weekend: [0, 6].includes(date.getUTCDay()),
  }))
  const inventory = bookings.rooms
  const arrow = 'grid size-11 cursor-pointer place-items-center rounded-control text-brand hover:bg-highlight disabled:opacity-40'
  return <section className="space-y-5 pt-5 sm:space-y-7 sm:pt-[30px]">
    {draft && <BookingPage hotelId={hotelId} timeZone={timeZone} language={language} onSignedOut={onSignedOut}
      draft={draft} onClose={() => setDraft(null)} onSaved={() => {
        setDraft(null)
        bookings.refresh()
        setNotice(bg ? 'Резервацията е записана.' : 'Reservation saved.')
      }} />}
    {reservation !== null && <CalendarReservation hotelId={hotelId} reservationId={reservation}
      language={language} timeZone={timeZone} onSignedOut={onSignedOut}
      onClose={action => {
        setReservation(null)
        if (action) bookings.refresh()
        if (action === 'saved') setNotice(bg ? 'Промените са запазени.' : 'Reservation updated.')
        if (action === 'checked_in') setNotice(bg ? 'Успешно настаняване.' : 'Check-in complete.')
        if (action === 'checked_out') setNotice(bg ? 'Успешно освобождаване.' : 'Checkout complete.')
        if (action === 'cancelled') setNotice(bg ? 'Резервацията е отменена.' : 'Reservation cancelled.')
      }} />}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="hotel-page-title">{bg ? 'Календар' : 'Calendar'}</h1>
      <a href={newHref} className="inline-flex min-h-11 items-center gap-2 rounded-control bg-brand px-4 text-sm font-[550] text-white hover:bg-teal-900">
        <Plus size={18} />{bg ? 'Нова резервация' : 'New reservation'}
      </a>
    </div>
    {notice && <div role="status" className="flex items-center justify-between rounded-lg bg-highlight px-4 text-sm text-brand">
      {notice}<Button variant="ghost" onClick={() => setNotice('')}>{bg ? 'Затвори' : 'Dismiss'}</Button>
    </div>}
    <div className="overflow-hidden rounded-panel border border-line bg-surface shadow-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-control border border-line">
            <button className={arrow} aria-label={bg ? 'Предишен период' : 'Previous period'}
              disabled={shift(start, -period).getUTCFullYear() < 1}
              onClick={() => navigate(shift(start, -period).toISOString().slice(0, 10))}><ChevronLeft size={18} /></button>
            <button className="min-h-11 cursor-pointer px-2 text-sm font-semibold text-brand hover:underline"
              onClick={() => navigate('')}>{bg ? 'Днес' : 'Today'}</button>
            <button className={arrow} aria-label={bg ? 'Следващ период' : 'Next period'}
              disabled={shift(start, period).getUTCFullYear() > 9999}
              onClick={() => navigate(shift(start, period).toISOString().slice(0, 10))}><ChevronRight size={18} /></button>
          </div>
          <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {bg ? 'Начална дата' : 'Start date'}
            <input type="date" value={incomplete ? '' : start} min="0001-01-01" max="9999-12-31"
              onChange={event => {
                // Native date inputs report an empty value while one segment is unfinished.
                if (!event.target.value) setIncomplete(true)
                else navigate(event.target.value)
              }}
              onBlur={() => setIncomplete(false)}
              className="min-h-11 min-w-0 rounded-control border border-line px-3 text-sm focus:outline-brand" />
          </label>
        </div>
        <div role="group" aria-label={bg ? 'Период' : 'Date range'} className="grid w-full grid-cols-3 rounded-control bg-highlight p-1 sm:w-auto">
          {[7, 14, 30].map(days => <button key={days} aria-pressed={days === period}
            onClick={() => { setPeriod(days); if (grid.current) grid.current.scrollLeft = 0 }}
            className="min-h-10 cursor-pointer rounded-lg px-2 text-sm font-medium text-brand motion-safe:transition-colors hover:bg-white/60 aria-pressed:bg-brand aria-pressed:text-white sm:px-3">
            {days} {bg ? 'дни' : 'days'}
          </button>)}
        </div>
      </div>
      {failed ? <div role="alert" className="space-y-3 p-6">
        <p>{bg ? 'Стаите не се заредиха.' : 'Could not load rooms.'}</p>
        <Button variant="secondary" onClick={refresh}>{bg ? 'Опитай пак' : 'Try again'}</Button>
      </div> : !rooms ? <p role="status" className="p-6">{bg ? 'Зареждане…' : 'Loading rooms…'}</p>
        : !rooms.length ? <div className="space-y-4 border-t border-line py-14 text-center">
          <BedDouble className="mx-auto text-brand" size={32} />
          <p>{bg ? 'Все още няма стаи в този хотел.' : 'This hotel has no rooms yet.'}</p>
          <a className="font-semibold text-brand hover:underline" href={addRoomHref}>{bg ? 'Добавяне на стая' : 'Add room'}</a>
        </div> : inventory === null ? <div role="alert" className="space-y-3 p-6">
          <p>{bg ? 'Резервациите не се заредиха.' : 'Could not load reservations.'}</p>
          <Button variant="secondary" onClick={bookings.retry}>{bg ? 'Опитай пак' : 'Try again'}</Button>
        </div> : !inventory ? <p role="status" className="p-6">{bg ? 'Зареждане…' : 'Loading reservations…'}</p> : <>
          <div className="flex flex-wrap items-center justify-between gap-2 border-y border-line px-5 py-3">
            <h2 aria-live="polite" className="type-section">{range}</h2>
            <CalendarLegend language={language} />
          </div>
          <p className="px-4 py-2 text-xs text-muted md:hidden">
            {bg ? 'Докоснете празна клетка за нова резервация.' : 'Tap an empty cell to start a reservation.'}
          </p>
          <div ref={grid} tabIndex={0} role="region" aria-label={range} className="max-h-[65dvh] overflow-auto">
            <table aria-label={bg ? 'Календар на стаите' : 'Room calendar'}
              className="w-full table-fixed border-separate border-spacing-0 text-sm" style={{ minWidth: 132 + period * 54 }}>
              <thead>
                <tr>
                  <th scope="col" className="sticky top-0 left-0 z-30 w-[132px] border-r border-b border-line bg-white px-4 text-left">
                    {bg ? 'Стаи' : 'Rooms'} <span className="ml-1 font-normal text-muted">{rooms.length}</span>
                  </th>
                  {columns.map(({ date, iso, weekend }) => <th key={iso} scope="col" aria-current={iso === today ? 'date' : undefined}
                    className={'sticky top-0 z-20 border-r border-b border-line font-medium ' +
                      (iso === today ? 'bg-highlight text-brand' : weekend ? 'bg-workspace' : 'bg-white')}>
                    <button type="button" className="w-full cursor-pointer py-2 hover:bg-highlight focus-visible:outline-brand"
                      title={(bg ? 'Покажи от ' : 'Start from ') + heading.format(date)}
                      aria-label={(bg ? 'Покажи от ' : 'Start from ') + heading.format(date)}
                      onClick={() => navigate(iso)}>
                      <time dateTime={iso}>
                        <span className="block text-xs capitalize">{weekday.format(date)}</span>
                        <span className={'mx-auto mt-1 grid size-7 place-items-center rounded-full font-semibold ' +
                          (iso === today ? 'bg-brand text-white' : '')}>{date.getUTCDate()}</span>
                      </time>
                    </button>
                  </th>)}
                </tr>
              </thead>
              {groupRooms(rooms).map(([id, group]) => {
                const open = !collapsed.includes(id)
                return <tbody key={id}>
                  <tr><th scope="rowgroup" colSpan={period + 1} className="border-b border-line bg-[#eef2ee] text-left text-brand">
                    <button aria-expanded={open} onClick={() => setCollapsed(open ? [...collapsed, id] : collapsed.filter(key => key !== id))}
                      className="sticky left-0 flex min-h-11 max-w-[16rem] cursor-pointer items-center gap-2 px-4 text-left text-sm font-semibold wrap-anywhere">
                      <ChevronDown size={16} className={'shrink-0 text-brand ' + (open ? '' : '-rotate-90')} />
                      {group[0].room_type_name} <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-muted">{group.length}</span>
                    </button>
                  </th></tr>
                  {open && group.map(room => {
                    const offline = room.housekeeping_status === 'out_of_service'
                    return <tr key={room.id}>
                      <th scope="row" className="sticky left-0 z-10 h-14 border-r border-b border-line bg-white px-4 text-left font-semibold wrap-anywhere">
                        {room.number}
                        {offline && <span className="block text-xs text-red-700">{bg ? 'Извън употреба' : 'Out of service'}</span>}
                      </th>
                      <CalendarStays columns={columns} language={language} clock={clock} heading={heading}
                        roomNumber={room.number} onCreate={arrival => {
                          setNotice('')
                          setDraft({ roomId: room.id, arrival, departure: shift(arrival, 1).toISOString().slice(0, 10) })
                        }}
                        onOpen={id => { setNotice(''); setReservation(id) }}
                        today={today} offline={offline} stays={inventory.get(room.id) ?? []} />
                    </tr>
                  })}
                </tbody>
              })}
              <tfoot>
                <tr>
                  <th scope="row" className="sticky bottom-0 left-0 z-30 h-12 border-t border-r border-line bg-highlight px-4 text-left font-semibold text-brand">
                    {bg ? 'Свободни' : 'Available'}
                  </th>
                  {columns.map(({ iso, date }) => {
                    const count = availableRoomsOn(iso, rooms, inventory, clock)
                    const label = heading.format(date) + (bg ? ' · Свободни стаи ' : ' · Available rooms ') + count
                    return <td key={iso} title={label} aria-label={label}
                      className={'sticky bottom-0 z-20 border-t border-r border-line text-center font-semibold tabular-nums ' +
                        (count === 0 ? 'bg-red-50 text-red-800' : 'bg-highlight text-brand')}>
                      {count}
                    </td>
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        </>}
    </div>
  </section>
}
