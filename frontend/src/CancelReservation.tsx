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
  onRefresh: (cancelled: boolean, partial?: boolean) => void
}

export function canCancel(room: Booking['rooms'][number]) {
  return room.status === 'pending' || room.status === 'confirmed'
}

export function canEdit(booking: Booking) {
  return booking.rooms.some(canCancel) && booking.rooms.every(room => canCancel(room) || room.status === 'cancelled')
}

export default function CancelReservation({ hotelId, booking, language, onSignedOut, onClose, onRefresh }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'stale' | 'failed' | null>(null)
  const bg = language === 'bg'
  const day = new Intl.DateTimeFormat(bg ? 'bg-BG' : 'en-GB', { dateStyle: 'medium', timeZone: 'UTC' })
  const eligible = booking.rooms.filter(canCancel)
  const [selected, setSelected] = useState(() => eligible.length === 1 ? [eligible[0].assignment_id] : [])
  const remaining = booking.rooms.filter(room => room.status !== 'cancelled' && !selected.includes(room.assignment_id))
  const cents = (value: string) => Math.round(Number(value) * 100)
  const total = remaining.reduce((sum, room) => sum + cents(room.charge ?? room.agreed_amount),
    cents(booking.payment?.retained ?? '0'))
  const excess = cents(booking.payment?.received ?? '0') - cents(booking.payment?.pending_refund ?? '0') - total
  const money = (amount: number) => (amount / 100).toLocaleString(bg ? 'bg-BG' : 'en-IE', {
    style: 'currency', currency: booking.currency,
  })

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  async function cancel() {
    if (busy || !selected.length) return
    setBusy(true)
    setError(null)
    try {
      const response = await postWithCsrf('hotels/' + hotelId + '/reservations/' + booking.id + '/cancel', {
        version: booking.version,
        ...(booking.rooms.length > 1 && { assignment_ids: selected }),
      })
      if ([401, 403].includes(response.status)) return onSignedOut()
      if ([404, 409].includes(response.status)) return setError('stale')
      if (response.status !== 204) throw new Error('Cancellation unconfirmed')
      onRefresh(true, remaining.length > 0)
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
      {booking.rooms.length > 1 ? (bg ? 'Отмяна на стаи' : 'Cancel rooms') : (bg ? 'Отмяна на резервация' : 'Cancel reservation')} #{booking.id}?
    </h2>
    <div className="my-4 space-y-2 rounded-lg bg-slate-50 p-4 text-sm wrap-anywhere">
      <p className="font-semibold">{booking.first_name} {booking.last_name}</p>
      {eligible.length > 1 && <label className="flex items-center gap-2 border-b border-line py-2 font-semibold">
        <input type="checkbox" className="size-4 accent-brand" disabled={busy || !!error}
          checked={selected.length === eligible.length}
          onChange={event => setSelected(event.target.checked ? eligible.map(room => room.assignment_id) : [])} />
        {bg ? 'Избери всички' : 'Select all'}
      </label>}
      <div className="max-h-52 divide-y divide-line overflow-y-auto">
        {eligible.map(room => <label key={room.assignment_id} className="flex items-center gap-3 py-2">
          {eligible.length > 1 && <input type="checkbox" className="size-4 shrink-0 accent-brand"
            disabled={busy || !!error} checked={selected.includes(room.assignment_id)}
            onChange={event => setSelected(event.target.checked ? [...selected, room.assignment_id]
              : selected.filter(id => id !== room.assignment_id))} />}
          <span>{bg ? 'Стая' : 'Room'} {room.number}
            <span className="block text-xs text-muted">{day.formatRange(new Date(room.arrival), new Date(room.departure))}</span>
          </span>
          <span className="ml-auto tabular-nums">{money(cents(room.agreed_amount))}</span>
        </label>)}
      </div>
    </div>
    <div aria-live="polite" className="mb-4 space-y-2 text-sm">
      <p className="flex justify-between gap-2 font-semibold">
        {bg ? 'Нова обща сума' : 'Revised total'} <span>{money(total)}</span>
      </p>
      {selected.length > 0 && excess > 0 && <p className="rounded-control bg-amber-50 p-3 text-amber-950">
        {bg ? 'Надплатено' : 'Excess paid'} · {money(excess)}. {bg ? 'Сумата няма да бъде върната автоматично.' : 'No refund will be issued automatically.'}
      </p>}
    </div>
    <p id="cancel-description" className="text-sm text-muted">
      {!selected.length ? (bg ? 'Изберете стаи за отмяна.' : 'Select the rooms to cancel.')
        : remaining.length ? (bg ? 'Само избраните стаи ще бъдат освободени. Действието е необратимо.'
          : 'Only the selected rooms will be released. This cannot be undone.')
        : (bg ? 'Цялата резервация ще бъде отменена. Действието е необратимо.'
          : 'The entire reservation will be cancelled. This cannot be undone.')}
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
        <Button variant="danger" disabled={!selected.length} loading={busy} onClick={cancel}>{bg ? 'Потвърди отмяната' : 'Confirm cancellation'}</Button>
      </>}
    </div>
  </dialog>
}
