import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { apiBase } from './auth'
import type { Language } from './language'
import PaymentDetails from './PaymentDetails'
import { statuses, type Booking } from './ReservationList'

type Props = {
  hotelId: string
  bookingId: number
  transactionKey?: string
  timeZone?: string
  language: Language
  onSignedOut: () => void
  onClose: () => void
  onSaved: () => void
  onRefresh: () => void
}

export default function BalanceDialog({ hotelId, bookingId, transactionKey, timeZone, language, onSignedOut, onClose, onSaved, onRefresh }: Props) {
  const bg = language === 'bg'
  const dates = new Intl.DateTimeFormat(bg ? 'bg-BG' : 'en-IE', { dateStyle: 'medium', timeZone: 'UTC' })
  const dialog = useRef<HTMLDialogElement>(null)
  const [booking, setBooking] = useState<Booking | null>(null)
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch(`${apiBase}/hotels/${hotelId}/reservations/${bookingId}/`, {
        cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      })
      if (controller.signal.aborted) return
      if (response.status === 401 || response.status === 403) return onSignedOut()
      if (!response.ok) throw new Error('Reservation unavailable')
      const result: Booking = await response.json()
      if (result.id !== bookingId || !result.payment || !Array.isArray(result.rooms)) throw new Error('Invalid reservation')
      if (!controller.signal.aborted) setBooking(result)
    }
    load().catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [bookingId, hotelId, revision, onSignedOut])

  function reload() {
    setFailed(false)
    setBooking(null)
    setRevision(value => value + 1)
    onRefresh()
  }

  return (
    <dialog ref={dialog} aria-labelledby="balance-title" onCancel={event => { event.preventDefault(); onClose() }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg space-y-4 rounded-panel bg-surface p-4 text-ink shadow-xl backdrop:bg-slate-950/45 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 id="balance-title" className="type-section">{bg ? 'Резервация' : 'Reservation'} #{bookingId}</h2>
        <button type="button" className="cursor-pointer rounded-full p-2 hover:bg-highlight"
          aria-label={bg ? 'Затвори' : 'Close'} onClick={onClose}><X size={20} /></button>
      </div>
      {failed ? (
        <div role="alert" className="text-sm">
          {bg ? 'Неуспешно зареждане на резервацията.' : 'Could not load the reservation.'}
          <button onClick={reload} className="ml-2 cursor-pointer font-semibold text-brand hover:underline">
            {bg ? 'Опитайте отново' : 'Try again'}
          </button>
        </div>
      ) : !booking ? (
        <p role="status">{bg ? 'Зареждане…' : 'Loading reservation…'}</p>
      ) : (
        <>
          <div className="wrap-anywhere">
            <h3 className="font-semibold">{booking.first_name} {booking.last_name}</h3>
            <p className="text-sm text-muted">{booking.phone}</p>
          </div>
          <ul className="divide-y divide-line border-t border-line text-sm">
            {booking.rooms.map(room => (
              <li key={room.assignment_id} className="flex flex-wrap items-center justify-between gap-2 pt-3 pb-2">
                <div className="wrap-anywhere">
                  <p className="font-medium">{bg ? 'Стая' : 'Room'} {room.number}</p>
                  <p className="text-muted">{dates.formatRange(new Date(room.arrival), new Date(room.departure))}</p>
                </div>
                <span className={'rounded-full px-2 py-1 text-xs ' + statuses[room.status][2]}>
                  {statuses[room.status][bg ? 1 : 0]}
                </span>
              </li>
            ))}
          </ul>
          {transactionKey !== undefined || (booking.payment?.status && Number(booking.payment.outstanding) > 0) ? (
            <PaymentDetails hotelId={hotelId} booking={booking} language={language} timeZone={timeZone} transactionKey={transactionKey}
              onSaved={onSaved} onSignedOut={onSignedOut} onRefresh={reload} />
          ) : <p role="status" className="text-sm text-brand">
            {bg ? 'Вече няма сума за плащане.' : 'This reservation no longer has a balance due.'}
          </p>}
        </>
      )}
    </dialog>
  )
}
