import { useEffect, useRef, useState } from 'react'
import { BedDouble, Phone, Users, X } from 'lucide-react'
import { apiBase } from './auth'
import BookingPage from './BookingPage'
import CancelReservation, { canCancel, canEdit } from './CancelReservation'
import PaymentDetails from './PaymentDetails'
import CheckIn from './CheckIn'
import CheckOut from './CheckOut'
import ExtendStay from './ExtendStay'
import TransferRoom from './TransferRoom'
import Button from './components/Button'
import type { Language } from './language'
import { statuses, type Booking } from './ReservationList'

type Props = {
  hotelId: string
  reservationId: number
  timeZone: string
  language: Language
  onSignedOut: () => void
  onClose: (action?: 'saved' | 'cancelled' | 'refresh' | 'checked_in' | 'checked_out') => void
}

export default function CalendarReservation({ hotelId, reservationId, timeZone, language, onSignedOut, onClose }: Props) {
  const panel = useRef<HTMLDialogElement>(null)
  const [booking, setBooking] = useState<Booking | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [editing, setEditing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const bg = language === 'bg'
  const locale = bg ? 'bg-BG' : 'en-GB'
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: booking?.currency ?? 'EUR' })

  useEffect(() => {
    const element = panel.current!
    element.showModal()
    return () => element.close()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch(apiBase + '/hotels/' + hotelId + '/reservations/' + reservationId + '/', {
        cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      })
      if (controller.signal.aborted) return
      if ([401, 403].includes(response.status)) return onSignedOut()
      if (!response.ok) throw new Error('Booking unavailable')
      const details: Booking = await response.json()
      if (!controller.signal.aborted) setBooking(details)
    }
    load().catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [hotelId, reservationId, onSignedOut, retry])

  function changeMode(edit: boolean) {
    setEditing(edit)
    if (panel.current) panel.current.scrollTop = 0
  }

  return <dialog ref={panel} aria-labelledby="reservation-title"
    onCancel={event => {
      event.preventDefault()
      if (!editing && !cancelling) onClose()
    }}
    className={'reservation-panel fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full overflow-y-auto overscroll-contain bg-white text-ink shadow-xl backdrop:bg-slate-950/40 ' +
      (editing ? 'max-w-[68rem]' : 'max-w-md')}>
    <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
      <h2 id="reservation-title" className="type-section">{bg ? 'Резервация' : 'Reservation'} #{reservationId}</h2>
      {!editing && <Button variant="ghost" aria-label={bg ? 'Затвори' : 'Close'} onClick={() => onClose()}>
        <X size={20} />
      </Button>}
    </div>
    {failed ? <div role="alert" className="space-y-4 p-6">
      <p>{bg ? 'Резервацията не се зареди.' : 'Could not load reservation.'}</p>
      <Button variant="secondary" onClick={() => { setFailed(false); setRetry(n => n + 1) }}>
        {bg ? 'Опитай пак' : 'Try again'}
      </Button>
    </div> : !booking ? <p role="status" className="p-6">{bg ? 'Зареждане…' : 'Loading reservation…'}</p>
      : editing ? <div className="min-h-full bg-workspace px-4 sm:px-6">
        <BookingPage hotelId={hotelId} timeZone={timeZone} language={language} editing={booking}
          onSignedOut={onSignedOut} onClose={() => changeMode(false)} onSaved={() => onClose('saved')} />
      </div> : <div className="space-y-6 p-5 text-sm wrap-anywhere sm:p-6">
        <div className="space-y-2">
          <h3 className="type-section">{booking.first_name} {booking.last_name}</h3>
          <a className="flex items-center gap-2 font-medium text-brand hover:underline" href={'tel:' + booking.phone}>
            <Phone size={16} />{booking.phone}
          </a>
          <p className="flex items-center gap-2 text-muted"><Users size={16} />
            {bg ? 'Брой гости' : 'Guests'} · {booking.headcount}
          </p>
        </div>
        <div className="divide-y divide-line rounded-panel border border-line">
          {booking.rooms.map((room, i) => <div key={i} className="space-y-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="flex min-w-0 items-center gap-2 font-semibold"><BedDouble size={17} className="shrink-0 text-brand" />
                {bg ? 'Стая' : 'Room'} {room.number}
              </h4>
              <span className={'rounded-full px-3 py-1 text-xs font-medium ' + statuses[room.status][2]}>
                {room.transferred_to ? (bg ? 'Преместени' : 'Transferred') : statuses[room.status][bg ? 1 : 0]}
              </span>
            </div>
            <div className="flex flex-wrap justify-between gap-2 text-muted">
              <span>{day.formatRange(new Date(room.arrival), new Date(room.departure))}</span>
              <span>{money.format(Number(room.charge ?? room.agreed_amount))}</span>
            </div>
            {room.checked_in_at && <p className="text-muted">{bg ? 'Настанени' : 'Checked in'} · {new Date(room.checked_in_at).toLocaleString(locale, { timeZone, timeZoneName: 'short' })}</p>}
            {room.checked_out_at && <p className="text-muted">{room.transferred_to ? (bg ? 'Преместени в' : 'Moved to') + ' ' + booking.rooms.find(r => r.assignment_id === room.transferred_to)?.number
              : (bg ? 'Напуснали' : 'Checked out')} · {new Date(room.checked_out_at).toLocaleString(locale, { timeZone, timeZoneName: 'short' })}</p>}
          </div>)}
          {!booking.payment?.status && <div className="flex flex-wrap justify-between gap-2 rounded-b-panel bg-slate-50 p-4 text-base font-semibold">
            {bg ? 'Обща цена' : 'Booking total'}<span>{money.format(Number(booking.total))}</span>
          </div>}
        </div>
        {booking.pending_deadline && booking.rooms.some(room => room.status === 'pending') &&
          <p>{bg ? 'Краен срок' : 'Hold deadline'} · {new Date(booking.pending_deadline).toLocaleString(locale, { timeZone, timeZoneName: 'short' })}</p>}
        {booking.internal_notes && <div>
          <h4 className="mb-2 font-semibold">{bg ? 'Вътрешни бележки' : 'Internal notes'}</h4>
          <p className="whitespace-pre-wrap text-slate-600">{booking.internal_notes}</p>
        </div>}
        <PaymentDetails hotelId={hotelId} booking={booking} language={language} timeZone={timeZone}
          onSignedOut={onSignedOut} onSaved={setBooking} onRefresh={() => setRetry(n => n + 1)} />
        <CheckIn hotelId={hotelId} booking={booking} language={language} onSignedOut={onSignedOut}
          onRefresh={success => onClose(success ? 'checked_in' : 'refresh')} />
        <TransferRoom hotelId={hotelId} booking={booking} language={language} onSignedOut={onSignedOut}
          onRefresh={success => onClose(success ? 'saved' : 'refresh')} />
        <ExtendStay hotelId={hotelId} booking={booking} language={language} onSignedOut={onSignedOut}
          onRefresh={success => onClose(success ? 'saved' : 'refresh')} />
        <CheckOut hotelId={hotelId} booking={booking} language={language} onSignedOut={onSignedOut}
          onRefresh={success => onClose(success ? 'checked_out' : 'refresh')} />
        {booking.rooms.some(canCancel) && <div className="grid gap-3 border-t border-line pt-5">
          {canEdit(booking) && <Button onClick={() => changeMode(true)}>{bg ? 'Редактиране на резервация' : 'Edit reservation'}</Button>}
          <Button variant="secondary" onClick={() => setCancelling(true)}>
            {booking.rooms.length > 1 ? (bg ? 'Отмяна на стаи' : 'Cancel rooms') : (bg ? 'Отмяна на резервация' : 'Cancel reservation')}
          </Button>
        </div>}
        {cancelling && <CancelReservation hotelId={hotelId} booking={booking} language={language}
          onSignedOut={onSignedOut} onClose={() => setCancelling(false)}
          onRefresh={(cancelled, partial) => onClose(partial ? 'saved' : cancelled ? 'cancelled' : 'refresh')} />}
      </div>}
  </dialog>
}
