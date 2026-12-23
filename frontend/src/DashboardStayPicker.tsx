import { useEffect, useRef, useState } from 'react'
import { apiBase } from './auth'
import CheckIn from './CheckIn'
import CheckOut from './CheckOut'
import Button from './components/Button'
import type { Language } from './language'
import type { Booking } from './ReservationList'

type Props = {
  action: 'check-in' | 'check-out'
  hotelId: string
  timeZone?: string
  language: Language
  onSignedOut: () => void
  onClose: () => void
  onComplete: () => void
}

type Page = { results: Booking[]; next: string | null }

export default function DashboardStayPicker({
  action, hotelId, timeZone = 'Europe/Sofia', language, onSignedOut, onClose, onComplete,
}: Props) {
  const bg = language === 'bg'
  const departing = action === 'check-out'
  const StayAction = departing ? CheckOut : CheckIn
  const dialog = useRef<HTMLDialogElement>(null)
  const [page, setPage] = useState(1)
  const [retry, setRetry] = useState(0)
  const [data, setData] = useState<Page | 'error' | null>(null)
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date())
  const day = new Intl.DateTimeFormat(bg ? 'bg-BG' : 'en-GB', { dateStyle: 'medium', timeZone: 'UTC' })

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    // Include early and overdue departures, even when tonight is outside the stay.
    const params = new URLSearchParams(departing
      ? { status: 'checked_in', page: String(page) }
      : { date: today, status: 'confirmed', page: String(page) })
    async function load() {
      setData(null)
      try {
        const response = await fetch(apiBase + '/hotels/' + hotelId + '/reservations/?' + params, {
          cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        })
        if (controller.signal.aborted) return
        if ([401, 403].includes(response.status)) return onSignedOut()
        if (!response.ok) throw new Error('Reservations unavailable')
        const result: Page = await response.json()
        if (!controller.signal.aborted) setData(result)
      } catch {
        if (!controller.signal.aborted) setData('error')
      }
    }
    void load()
    return () => controller.abort()
  }, [hotelId, today, departing, page, retry, onSignedOut])

  function reload() {
    setPage(1)
    setRetry(value => value + 1)
  }

  return <dialog ref={dialog} aria-labelledby="stay-picker-title" onCancel={onClose}
    className="m-auto w-[calc(100%-2rem)] max-w-xl rounded-panel bg-white text-sm text-ink shadow-xl backdrop:bg-slate-950/45">
    <div className="flex items-center justify-between gap-2 border-b border-line p-4 sm:px-6">
      <div className="min-w-0">
        <h2 id="stay-picker-title" className="type-section">{bg ? 'Изберете резервация' : 'Choose a reservation'}</h2>
        <p className="mt-1 text-muted">
          {departing ? (bg ? 'Напускане' : 'Check out') : (bg ? 'Настаняване' : 'Check in')}
          {' · '}<span className="whitespace-nowrap">{day.format(new Date(today))}</span>
        </p>
      </div>
      <Button variant="ghost" onClick={onClose}>{bg ? 'Затвори' : 'Close'}</Button>
    </div>
    <div className="max-h-[65dvh] space-y-3 overflow-y-auto p-4 sm:p-6">
      {!data ? <p role="status">{bg ? 'Зареждане…' : 'Loading reservations…'}</p>
        : data === 'error' ? <>
          <p role="alert">{bg ? 'Грешка при зареждане на резервациите.' : 'Could not load reservations.'}</p>
          <Button variant="secondary" onClick={reload}>{bg ? 'Опитай пак' : 'Try again'}</Button>
        </> : <>
          {!data.results.length && <p>{departing
            ? (bg ? 'Няма настанени гости.' : 'No guests are currently checked in.')
            : (bg ? 'Няма потвърдени резервации за настаняване днес.' : 'No confirmed reservations awaiting check-in today.')}</p>}
          {data.results.map(booking => <article key={booking.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-4">
            <div className="min-w-0 space-y-1 wrap-anywhere">
              <h3 className="font-semibold">{booking.first_name} {booking.last_name} · #{booking.id}</h3>
              <p className="text-muted">{booking.phone}</p>
              {booking.rooms.filter(room => departing ? room.status === 'checked_in'
                : room.check_in === 'clean' || room.check_in === 'dirty').map(room =>
                <p key={room.assignment_id}>
                  {bg ? 'Стая' : 'Room'} {room.number} · {day.formatRange(new Date(room.arrival), new Date(room.departure))}
                  {departing && room.departure <= today && <span className="mt-1 block font-semibold text-amber-900">
                    {room.departure === today ? (bg ? 'Напускане днес' : 'Due out today')
                      : (bg ? 'Просрочено напускане' : 'Checkout overdue')}
                  </span>}
                  {!departing && room.check_in === 'dirty' && <span className="mt-1 block font-semibold text-amber-900">
                    {bg ? 'Непочистена стая' : 'Dirty room'}
                  </span>}
                </p>)}
            </div>
            <StayAction hotelId={hotelId} booking={booking} language={language} onSignedOut={onSignedOut}
              onRefresh={success => success ? onComplete() : reload()} />
          </article>)}
          {(page > 1 || data.next) && <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>{bg ? 'Назад' : 'Previous'}</Button>
            <span>{page}</span>
            <Button variant="secondary" disabled={!data.next} onClick={() => setPage(page + 1)}>{bg ? 'Напред' : 'Next'}</Button>
          </div>}
        </>}
    </div>
  </dialog>
}
