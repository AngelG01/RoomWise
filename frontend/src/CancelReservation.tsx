import { useEffect, useRef, useState } from 'react'
import { postWithCsrf } from './auth'
import Button from './components/Button'
import type { Language } from './language'
import type { Booking } from './ReservationList'

type Props = {
  hotelId: string
  booking: Booking
  language: Language
  onSignedOut: () => void
  onClose: () => void
  onRefresh: (cancelled: boolean) => void
}

export default function CancelReservation({ hotelId, booking, language, onSignedOut, onClose, onRefresh }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'stale' | 'failed' | null>(null)
  const bg = language === 'bg'
  const day = new Intl.DateTimeFormat(bg ? 'bg-BG' : 'en-GB', { dateStyle: 'medium', timeZone: 'UTC' })

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  async function cancel() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const response = await postWithCsrf('hotels/' + hotelId + '/reservations/' + booking.id + '/cancel', {
        version: booking.version,
      })
      if ([401, 403].includes(response.status)) return onSignedOut()
      if ([404, 409].includes(response.status)) return setError('stale')
      if (response.status !== 204) throw new Error('Cancellation unconfirmed')
      onRefresh(true)
    } catch {
      setError('failed')
    } finally {
      setBusy(false)
    }
  }

  return <dialog ref={dialog} aria-labelledby="cancel-title" aria-describedby="cancel-description"
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}
    className="m-auto w-[calc(100%-2rem)] max-w-md rounded-panel bg-surface p-6 text-ink shadow-xl backdrop:bg-slate-950/45">
    <h2 id="cancel-title" className="type-section">
      {bg ? 'Отмяна на резервация' : 'Cancel reservation'} #{booking.id}?
    </h2>
    <div className="my-4 space-y-2 rounded-lg bg-slate-50 p-4 text-sm wrap-anywhere">
      <p className="font-semibold">{booking.first_name} {booking.last_name}</p>
      {booking.rooms.map((room, i) => <p key={i}>
        {bg ? 'Стая' : 'Room'} {room.number} · {day.formatRange(new Date(room.arrival), new Date(room.departure))}
      </p>)}
    </div>
    <p id="cancel-description" className="text-sm text-muted">
      {bg ? 'Всички стаи в резервацията ще бъдат освободени. Записът ще остане в историята. Действието е необратимо.'
        : 'All rooms on this reservation will be released. The booking will stay in your history. This cannot be undone.'}
    </p>
    {error && <p role="alert" className="mt-3 text-sm text-red-800">
      {error === 'stale'
        ? (bg ? 'Резервацията е променена. Обновете списъка.' : 'The booking has changed. Refresh the list to review it.')
        : (bg ? 'Отмяната не е потвърдена. Проверете списъка.' : 'Cancellation unconfirmed. Refresh the list to check its status.')}
    </p>}
    <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
      {error ? <Button variant="secondary" onClick={() => onRefresh(false)}>
        {bg ? 'Обнови списъка' : 'Refresh list'}
      </Button> : <>
        <Button variant="secondary" disabled={busy} onClick={onClose}>{bg ? 'Запази резервацията' : 'Keep reservation'}</Button>
        <Button variant="danger" loading={busy} onClick={cancel}>{bg ? 'Потвърди отмяната' : 'Confirm cancellation'}</Button>
      </>}
    </div>
  </dialog>
}
