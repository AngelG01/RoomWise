import { useEffect, useState } from 'react'
import { CalendarDays, ChevronDown, Plus } from 'lucide-react'
import { apiBase } from './auth'
import BookingPage from './BookingPage'
import CancelReservation, { canCancel, canEdit } from './CancelReservation'
import PaymentDetails, { type PaymentSummary } from './PaymentDetails'
import CheckIn, { type Readiness } from './CheckIn'
import CheckOut from './CheckOut'
import ExtendStay from './ExtendStay'
import TransferRoom from './TransferRoom'
import Button from './components/Button'
import Input from './components/Input'
import Select from './components/Select'
import type { Language } from './language'

export const statuses = {
  pending: ['Pending', 'Чакаща', 'bg-[#fcf0d7] text-[#714711]'],
  confirmed: ['Confirmed', 'Потвърдена', 'bg-[#e3edf8] text-[#203e63]'],
  checked_in: ['Checked in', 'Настанени', 'bg-[#cde9df] text-[#124b40]'],
  checked_out: ['Checked out', 'Напуснали', 'bg-[#e9edef] text-[#42515a]'],
  cancelled: ['Cancelled', 'Отменена', 'bg-red-50 text-red-800'],
  expired: ['Expired hold', 'Изтекла', 'bg-orange-50 text-orange-900'],
}

export type Booking = {
  payment?: PaymentSummary
  version: string
  id: number
  first_name: string
  last_name: string
  phone: string
  headcount: number
  internal_notes: string
  pending_deadline: string | null
  total: string
  currency: string
  rooms: {
    assignment_id: number
    check_in: Readiness
    checked_in_at: string | null
    checked_out_at: string | null
    transferred_to?: number | null
    early_charge: string | null
    charge: string
    room_id: number
    max_occupancy: number
    number: string
    arrival: string
    departure: string
    agreed_amount: string
    status: keyof typeof statuses
    cancelled_at: string | null
  }[]
}
type Page = { results: Booking[]; count: number; next: string | null }
type Props = { timeZone?: string; hotelId: string; language: Language; newHref: string; onSignedOut: () => void }

export default function ReservationList({ hotelId, timeZone, language, newHref, onSignedOut }: Props) {
  const bg = language === 'bg'
  const [editing, setEditing] = useState<Booking | null>(null)
  const [cancelling, setCancelling] = useState<Booking | null>(null)
  const [cancelledId, setCancelledId] = useState<number | null>(null)
  const [stayNotice, setStayNotice] = useState('')
  const [date, setDate] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [retry, setRetry] = useState(0)
  const [data, setData] = useState<Page | 'error' | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ page: String(page) })
    if (date) params.set('date', date)
    if (status) params.set('status', status)
    setData(null)
    async function load() {
      try {
        const response = await fetch(apiBase + '/hotels/' + hotelId + '/reservations/?' + params, {
          cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        })
        if (controller.signal.aborted) return
        if ([401, 403].includes(response.status)) return onSignedOut()
        if (!response.ok) throw new Error('Reservations unavailable')
        const result = await response.json()
        if (!controller.signal.aborted) setData(result)
      } catch {
        if (!controller.signal.aborted) setData('error')
      }
    }
    void load()
    return () => controller.abort()
  }, [hotelId, date, status, page, retry, onSignedOut])

  if (editing) return <BookingPage hotelId={hotelId} timeZone={timeZone} language={language}
    onSignedOut={onSignedOut} editing={editing} onClose={() => {
      setEditing(null)
      setData(null)
      setPage(1)
      setRetry(n => n + 1)
      document.documentElement.scrollTop = 0
    }} />

  function refreshStay(success: boolean, message: string, id: number) {
    setCancelledId(null)
    setStayNotice(success ? message + ' · #' + id : '')
    setData(null)
    if (status) setPage(1)
    setRetry(n => n + 1)
    document.documentElement.scrollTop = 0
  }

  const locale = bg ? 'bg-BG' : 'en-GB'
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  const filtered = Boolean(date || status)
  const rowGrid = 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_8rem_18px]'
  return <section className="space-y-5 pt-5 sm:space-y-7 sm:pt-[30px]">
    {cancelling && <CancelReservation hotelId={hotelId} booking={cancelling} language={language}
      onSignedOut={onSignedOut} onClose={() => setCancelling(null)} onRefresh={(cancelled, partial) => {
        if (partial) {
          setCancelling(null)
          return refreshStay(true, bg ? 'Избраните стаи са отменени' : 'Selected rooms cancelled', cancelling.id)
        }
        setCancelledId(cancelled ? cancelling.id : null)
        setStayNotice('')
        setCancelling(null)
        setData(null)
        if (!cancelled || status) setPage(1)
        setRetry(n => n + 1)
        document.documentElement.scrollTop = 0
      }} />}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="hotel-page-title">{bg ? 'Резервации' : 'Reservations'}</h1>
      <a href={newHref} className="inline-flex min-h-11 items-center gap-2 rounded-control bg-brand px-4 text-sm font-[550] text-white hover:bg-teal-900">
        <Plus size={18} />{bg ? 'Нова резервация' : 'New reservation'}
      </a>
    </div>
    {stayNotice && <div role="status" className="flex items-center justify-between gap-3 rounded-lg bg-teal-50 px-4 text-sm text-teal-900">
      {stayNotice}
      <Button variant="ghost" onClick={() => setStayNotice('')}>{bg ? 'Затвори' : 'Dismiss'}</Button>
    </div>}
    {cancelledId && <div role="status" className="flex items-center justify-between gap-3 rounded-lg bg-teal-50 px-4 text-sm text-teal-900">
      {bg ? `Резервация #${cancelledId} е отменена. Стаите са освободени.`
        : `Reservation #${cancelledId} cancelled. Rooms released.`}
      <Button variant="ghost" onClick={() => setCancelledId(null)}>{bg ? 'Затвори' : 'Dismiss'}</Button>
    </div>}
    <div className="overflow-hidden rounded-panel border border-line bg-surface shadow-panel">
      <div className="grid gap-4 border-b border-line p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[14rem_14rem_auto] lg:items-end">
        <Input type="date" label={bg ? 'Нощувка на' : 'Night of'} value={date}
          onChange={e => { setDate(e.target.value); setPage(1) }} />
        <Select label={bg ? 'Статус' : 'Status'} value={status}
          options={[{ value: '', label: bg ? 'Всички статуси' : 'All statuses' },
            ...Object.entries(statuses).map(([value, labels]) => ({ value, label: labels[bg ? 1 : 0] }))]}
          onChange={e => { setStatus(e.target.value); setPage(1) }} />
        {filtered && <Button variant="ghost" className="justify-self-start"
          onClick={() => { setDate(''); setStatus(''); setPage(1) }}>
          {bg ? 'Изчисти филтрите' : 'Clear filters'}
        </Button>}
      </div>
      {!data ? <p role="status" className="p-6">{bg ? 'Зареждане…' : 'Loading reservations…'}</p>
        : data === 'error' ? <div role="alert" className="space-y-3 p-6">
          <p>{bg ? 'Резервациите не се заредиха.' : 'Could not load reservations.'}</p>
          <Button variant="secondary" onClick={() => setRetry(n => n + 1)}>{bg ? 'Опитай пак' : 'Try again'}</Button>
        </div> : !data.count ? <div role="status" className="space-y-3 px-5 py-14 text-center">
          <CalendarDays className="mx-auto text-brand" size={32} />
          <p className="font-semibold">{filtered ? (bg ? 'Няма съвпадения' : 'No matching reservations')
            : (bg ? 'Все още няма резервации' : 'No reservations yet')}</p>
          <p className="text-sm text-muted">{filtered ? (bg ? 'Променете датата или статуса.' : 'Try a different date or status.')
            : (bg ? 'Тук ще виждате записаните резервации.' : 'Your saved reservations will appear here.')}</p>
        </div> : <>
          <div className={'hidden gap-4 border-b border-line bg-[#eef2ee] px-5 py-3 text-[13px] font-medium text-brand lg:grid ' + rowGrid}>
            <span>{bg ? 'Гост' : 'Guest'}</span>
            <span className="flex justify-between">
              <span>{bg ? 'Стая и престой' : 'Room and stay'}</span>
              <span className="w-28 text-center">{bg ? 'Статус на престоя' : 'Stay status'}</span>
            </span>
            <span className="text-right">{bg ? 'Цена' : 'Price'}</span>
          </div>
          <div className="divide-y divide-line text-sm">
            {data.results.map(item => {
              const money = new Intl.NumberFormat(locale, { style: 'currency', currency: item.currency })
              return <details key={item.id} className="group">
                <summary className={'grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 hover:bg-workspace group-open:bg-highlight focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand motion-safe:transition-colors sm:gap-4 sm:p-5 ' + rowGrid}>
                  <div className="min-w-0 wrap-anywhere">
                    <p className="text-[15px] font-[550]">{item.first_name} {item.last_name}</p>
                    <p className="mt-1 text-[13px] text-muted">{item.phone}</p>
                  </div>
                  <div className="col-span-2 row-start-2 space-y-3 lg:col-span-1 lg:col-start-2 lg:row-start-1">
                    {item.rooms.map(room => <div key={room.assignment_id} className="flex flex-wrap items-center justify-between gap-2 lg:grid lg:grid-cols-[minmax(0,1fr)_7rem]">
                      <div className="min-w-0 wrap-anywhere">
                        <p className="font-medium">{bg ? 'Стая' : 'Room'} {room.number}</p>
                        <p className="mt-1 text-[13px] text-muted">{day.format(new Date(room.arrival))} – {day.format(new Date(room.departure))}</p>
                      </div>
                      <span className={'justify-self-center rounded-full px-3 py-1 text-xs font-medium ' + statuses[room.status][2]}>
                        {room.transferred_to ? (bg ? 'Преместени' : 'Transferred') : statuses[room.status][bg ? 1 : 0]}
                      </span>
                    </div>)}
                  </div>
                  <span className="max-w-36 text-right text-[15px] font-[550] tabular-nums wrap-anywhere">
                    {item.rooms.every(room => room.status === 'cancelled') &&
                      <span className="block text-xs font-normal text-muted">{bg ? 'Първоначална цена' : 'Original price'}</span>}
                    {money.format(Number(item.total))}
                  </span>
                  <ChevronDown size={18} className="hidden text-muted transition-transform group-open:rotate-180 lg:block" />
                  <span className="col-span-2 flex items-center gap-1 text-brand lg:hidden">
                    {bg ? 'Детайли' : 'Details'}<ChevronDown size={16} className="group-open:rotate-180" />
                  </span>
                </summary>
                <div className="space-y-3 border-t border-line bg-workspace p-4 sm:p-5">
                  <p className="font-medium text-brand">#{item.id} · {item.headcount} {bg ? 'гости' : 'guests'}</p>
                  {item.rooms.map((room, i) => <p key={i} className="break-words">
                    {bg ? 'Стая' : 'Room'} {room.number} · {money.format(Number(room.charge ?? room.agreed_amount))}
                    {room.cancelled_at && <> · {bg ? 'Отменена на' : 'Cancelled on'} {new Date(room.cancelled_at).toLocaleString(locale, { timeZone, timeZoneName: 'short' })}</>}
                    {room.charge != null && room.charge !== room.agreed_amount &&
                      <> ({bg ? 'договорена цена' : 'original charge'} {money.format(Number(room.agreed_amount))})</>}
                    {room.checked_in_at && <> · {bg ? 'Настанени' : 'Checked in'} {new Date(room.checked_in_at).toLocaleString(locale, { timeZone, timeZoneName: 'short' })}</>}
                    {room.checked_out_at && <> · {room.transferred_to ? (bg ? 'Преместени в' : 'Moved to') + ' ' + item.rooms.find(r => r.assignment_id === room.transferred_to)?.number
                      : (bg ? 'Напуснали' : 'Checked out')} · {new Date(room.checked_out_at).toLocaleString(locale, { timeZone, timeZoneName: 'short' })}</>}
                  </p>)}
                  <PaymentDetails hotelId={hotelId} booking={item} language={language} timeZone={timeZone}
                    onSignedOut={onSignedOut} onRefresh={() => setRetry(n => n + 1)}
                    onSaved={updated => setData(previous => previous && previous !== 'error'
                      ? { ...previous, results: previous.results.map(row => row.id === updated.id ? updated : row) }
                      : previous)} />
                  <CheckIn hotelId={hotelId} booking={item} language={language} onSignedOut={onSignedOut}
                    onRefresh={success => refreshStay(success, bg ? 'Успешно настаняване' : 'Check-in complete', item.id)} />
                  <TransferRoom hotelId={hotelId} booking={item} language={language} onSignedOut={onSignedOut}
                    onRefresh={success => refreshStay(success, bg ? 'Успешно преместване' : 'Room transferred', item.id)} />
                  <ExtendStay hotelId={hotelId} booking={item} language={language} onSignedOut={onSignedOut}
                    onRefresh={success => refreshStay(success, bg ? 'Престоят е удължен' : 'Stay extended', item.id)} />
                  <CheckOut hotelId={hotelId} booking={item} language={language} onSignedOut={onSignedOut}
                    onRefresh={success => refreshStay(success, bg ? 'Успешно освобождаване' : 'Checkout complete', item.id)} />
                  {item.pending_deadline && item.rooms.some(room => room.status === 'pending') && <p>{bg ? 'Краен срок' : 'Hold deadline'} · {new Date(item.pending_deadline).toLocaleString(locale, { timeZoneName: 'short' })}</p>}
                  {item.rooms.some(canCancel) &&
                    <div className="flex flex-wrap gap-2">
                      {canEdit(item) && <Button variant="secondary" onClick={() => {
                        setEditing(item)
                        setCancelledId(null)
                        document.documentElement.scrollTop = 0
                      }}>{bg ? 'Редактиране на резервация' : 'Edit reservation'}</Button>}
                      <Button variant="secondary" className="text-red-700" onClick={() => setCancelling(item)}>
                        {item.rooms.length > 1 ? (bg ? 'Отмяна на стаи' : 'Cancel rooms') : (bg ? 'Отмяна на резервация' : 'Cancel reservation')}
                      </Button>
                    </div>}
                  {item.internal_notes && <p className="whitespace-pre-wrap break-words"><b>{bg ? 'Бележки' : 'Internal notes'}</b> · {item.internal_notes}</p>}
                </div>
              </details>
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3 text-sm">
            <span className="mr-auto text-muted">{bg ? 'Общо' : 'Total'} · {data.count}</span>
            {(page > 1 || data.next) && <>
              <Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>{bg ? 'Назад' : 'Previous'}</Button>
              <span>{page}</span>
              <Button variant="secondary" disabled={!data.next} onClick={() => setPage(page + 1)}>{bg ? 'Напред' : 'Next'}</Button>
            </>}
          </div>
        </>}
    </div>
  </section>
}
