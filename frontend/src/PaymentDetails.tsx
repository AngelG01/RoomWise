import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { postWithCsrf } from './auth'
import Button from './components/Button'
import Input from './components/Input'
import Select from './components/Select'
import type { Language } from './language'
import type { Booking } from './ReservationList'
import { methods } from './paymentMethods'
import RefundFields, { emptyRefund, refundCents } from './RefundFields'
import CancellationDecision from './CancellationDecision'

const kinds = { payment: ['Payment', 'Плащане'], deposit: ['Deposit', 'Депозит'] }
const statuses = {
  unpaid: ['Unpaid', 'Неплатено'], deposit: kinds.deposit,
  partially_paid: ['Partially paid', 'Частично платено'], fully_paid: ['Fully paid', 'Платено изцяло'],
}

export type PaymentSummary = {
  status: keyof typeof statuses | null
  received: string
  retained?: string
  cancellation_available?: string
  pending_refund?: string
  pending_decisions?: { id: number; amount: string; cancelled_at: string }[]
  refunded?: string
  refunds?: {
    id: number
    amount: string
    currency: string
    method: keyof typeof methods
    refunded_on: string
    notes: string
  }[]
  outstanding: string
  excess: string
  receipts: {
    id: number
    amount: string
    currency: string
    method: keyof typeof methods
    kind: keyof typeof kinds
    received_on: string
  }[]
}

type Props = {
  hotelId: string
  booking: Booking
  transactionKey?: string
  language: Language
  timeZone?: string
  onSaved: (updated: Booking) => void
  onSignedOut: () => void
  onRefresh: () => void
}

export default function PaymentDetails(props: Props) {
  const [open, setOpen] = useState(false)
  const [refunding, setRefunding] = useState(false)
  const [decisionId, setDecisionId] = useState<number | null>(null)
  const { booking, language } = props
  const payment = booking.payment
  if (!payment || (!payment.status && !payment.receipts.length)) return null
  const bg = language === 'bg'
  const index = bg ? 1 : 0
  const locale = bg ? 'bg-BG' : 'en-IE'
  const money = (value: string, currency = booking.currency) =>
    Number(value).toLocaleString(locale, { style: 'currency', currency })
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  const excess = Number(payment.excess) > 0
  const localDay = new Intl.DateTimeFormat('sv-SE', { timeZone: props.timeZone ?? 'Europe/Sofia' })
  const earlyDates = booking.rooms.flatMap(room => {
    if (room.status !== 'checked_out' || !room.checked_out_at) return []
    const checkout = localDay.format(new Date(room.checked_out_at))
    return checkout < room.departure ? [checkout] : []
  }).sort()
  const available = Math.round(Number(payment.cancellation_available ?? 0) * 100)
  const manage = props.transactionKey === undefined
  const refundable = excess && !available && earlyDates.length > 0 && manage

  return <section className="space-y-3 rounded-xl border border-line bg-white p-4 text-sm text-ink">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="font-semibold">{bg ? 'Плащания' : 'Payments'}</h4>
      {payment.status && <span className={'rounded-full px-2.5 py-1 text-xs font-semibold ' +
        (payment.status === 'fully_paid' ? 'bg-teal-50 text-teal-800' : 'bg-amber-50 text-amber-900')}>
        {statuses[payment.status][index]}
      </span>}
    </div>
    <dl aria-live="polite" className="grid gap-2 tabular-nums [grid-template-columns:repeat(auto-fit,minmax(min(100%,8rem),1fr))]">
      {payment.status && <div><dt className="text-muted">{bg ? 'Обща цена' : 'Booking total'}</dt>
        <dd className="font-semibold">{money(booking.total)}</dd></div>}
      {Number(payment.retained) > 0 && <div><dt className="text-muted">{bg ? 'Задържана такса' : 'Cancellation fee retained'}</dt>
        <dd className="font-semibold">{money(payment.retained!)}</dd></div>}
      {Number(payment.refunded) > 0 && <div><dt className="text-muted">{bg ? 'Върнато' : 'Refunded'}</dt>
        <dd className="font-semibold">{money(payment.refunded!)}</dd></div>}
      <div><dt className="text-muted">{Number(payment.refunded) > 0 ? (bg ? 'Нетно получено' : 'Net received') : (bg ? 'Получено' : 'Received')}</dt>
        <dd className="font-semibold text-brand">{money(payment.received)}</dd></div>
      <div><dt className="text-muted">{excess ? (bg ? 'Надплатено' : 'Excess paid') : (bg ? 'Остатък' : 'Outstanding')}</dt>
        <dd className="font-semibold">{money(excess ? payment.excess : payment.outstanding)}</dd></div>
    </dl>
    {payment.receipts.length ? <ul className="divide-y divide-line border-t border-line">
      {payment.refunds?.map(row => <li key={'refund:' + row.id} aria-current={'refund:' + row.id === props.transactionKey ? 'true' : undefined}
        className="flex flex-wrap justify-between gap-2 py-2 aria-current:rounded-lg aria-current:bg-rose-50 aria-current:px-2">
        <div className="min-w-0 wrap-anywhere">
          {bg ? 'Върната сума' : 'Refund'} · {methods[row.method][index]}
          {'refund:' + row.id === props.transactionKey && <p className="text-xs font-semibold text-rose-800">
            {bg ? 'Избрано възстановяване' : 'Selected refund'} #{row.id}
          </p>}
          <p className="text-xs text-muted">{day.format(new Date(row.refunded_on))}</p>
          {row.notes && <p className="text-sm text-muted">{row.notes}</p>}
        </div>
        <strong className="font-semibold text-rose-800 tabular-nums">{money('-' + row.amount, row.currency)}</strong>
      </li>)}
      {payment.receipts.map(row => <li key={row.id} aria-current={row.kind + ':' + row.id === props.transactionKey ? 'true' : undefined}
        className="flex flex-wrap justify-between gap-2 py-2 aria-current:rounded-lg aria-current:bg-highlight aria-current:px-2">
        <div>{kinds[row.kind][index]} · {methods[row.method][index]}
          {row.kind + ':' + row.id === props.transactionKey && <p className="text-xs font-semibold text-brand">
            {bg ? 'Избрано плащане' : 'Selected payment'} #{row.id}
          </p>}
          <p className="text-xs text-muted">{day.format(new Date(row.received_on))}</p>
        </div>
        <strong className="font-semibold tabular-nums">{money(row.amount, row.currency)}</strong>
      </li>)}
    </ul> : <p className="text-muted">{bg ? 'Няма записани плащания.' : 'No payments recorded.'}</p>}
    {payment.pending_decisions?.map(decision => <div key={decision.id} className="space-y-3 rounded-control border border-amber-200 bg-amber-50 p-4">
      <p className="font-semibold">{bg ? 'Очаква връщане' : 'Refund pending'} · {money(decision.amount)}</p>
      {manage && (decisionId === decision.id
        ? <DeferredRefund {...props} decisionId={decision.id} earliest={localDay.format(new Date(decision.cancelled_at))}
          today={localDay.format(new Date())} available={Math.round(Number(decision.amount) * 100)} close={() => setDecisionId(null)} />
        : <Button variant="secondary" onClick={() => setDecisionId(decision.id)}>
          {bg ? 'Запиши върнатата сума' : 'Record returned money'}
        </Button>)}
    </div>)}
    {available > 0 && manage && <CancellationDecision key={booking.version} {...props} available={available} />}
    {refundable && !refunding && <Button onClick={() => setRefunding(true)}>
      {bg ? 'Запиши връщане' : 'Record refund'}
    </Button>}
    {refundable && refunding && <DeferredRefund {...props} earliest={earlyDates[0]} today={localDay.format(new Date())}
      available={Math.round(Number(payment.excess) * 100)} close={() => setRefunding(false)} />}
    {!refundable && !available && payment.status && manage && <Button variant="secondary" onClick={() => setOpen(true)}>
      <Plus size={16} />{bg ? 'Добави плащане' : 'Record payment'}
    </Button>}
    {open && <PaymentDialog {...props} balance={payment.outstanding} onClose={() => setOpen(false)} />}
  </section>
}

function DeferredRefund({ booking, hotelId, language, earliest, today, available, close, onSaved, onRefresh, onSignedOut, decisionId }:
  Props & { earliest: string; today: string; available: number; close: () => void; decisionId?: number }) {
  const bg = language === 'bg'
  const money = new Intl.NumberFormat(bg ? 'bg-BG' : 'en-IE', { style: 'currency', currency: booking.currency })
  const [draft, setDraft] = useState(decisionId ? { ...emptyRefund, mode: 'full' } : emptyRefund)
  const [date, setDate] = useState(today)
  const [confirmed, setConfirmed] = useState(false)
  const [state, setState] = useState<'idle' | 'busy' | 'retry' | 'refresh'>('idle')
  const [key] = useState(() => crypto.randomUUID())
  const amount = refundCents(draft, available)
  const valid = amount > 0 && !!draft.method && date >= earliest && date <= today

  async function save() {
    if (!confirmed || !valid || state === 'busy' || state === 'refresh') return
    setState('busy')
    try {
      const response = await postWithCsrf(`hotels/${hotelId}/reservations/${booking.id}/refunds`, {
        version: booking.version, request_key: key, confirmed, amount: (amount / 100).toFixed(2),
        ...(decisionId && { decision_id: decisionId }),
        method: draft.method, refunded_on: date, notes: draft.notes.trim(),
      })
      if ([401, 403].includes(response.status)) return onSignedOut()
      if (!response.ok) return setState(response.status >= 500 ? 'retry' : 'refresh')
      const updated: Booking = await response.json()
      close()
      onSaved(updated)
    } catch {
      setState('retry')
    }
  }

  return <div className="space-y-3 border-t border-line pt-3">
    <fieldset disabled={state !== 'idle'} className="min-w-0 space-y-3">
      <RefundFields draft={draft} language={language} money={money} available={available} fixed={!!decisionId}
        onChange={next => { setDraft(next); setConfirmed(false) }} />
      <Input type="date" label={bg ? 'Дата на връщане' : 'Refund date'} min={earliest} max={today} value={date}
        onChange={event => { setDate(event.target.value); setConfirmed(false) }} />
      {valid && <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
        {bg ? 'Потвърждавам, че върнах' : 'I confirm I returned'} {money.format(amount / 100)}
      </label>}
    </fieldset>
    {state === 'retry' && <p role="alert">{bg ? 'Няма потвърждение. Опитайте отново.' : 'Refund unconfirmed. Retry this same entry.'}</p>}
    {state === 'refresh' && <p role="alert">{bg ? 'Обновете и проверете сумата и датата.' : 'Refresh and check the available amount and date.'}</p>}
    <div className="flex flex-wrap gap-2">
      {state === 'idle' && <Button variant="secondary" onClick={close}>{bg ? 'Отказ' : 'Cancel'}</Button>}
      {(state === 'refresh' || state === 'retry') && <Button variant="secondary" onClick={() => { close(); onRefresh() }}>
        {bg ? 'Обнови' : 'Refresh'}
      </Button>}
      {state !== 'refresh' && <Button loading={state === 'busy'} disabled={!valid || !confirmed} onClick={save}>
        {state === 'retry' ? (bg ? 'Повтори' : 'Retry') : (bg ? 'Запиши връщането' : 'Save refund')}
      </Button>}
    </div>
  </div>
}

function PaymentDialog({ booking, hotelId, timeZone = 'Europe/Sofia', language, balance, onClose, onRefresh, onSaved, onSignedOut }:
  Props & { balance: string; onClose: () => void }) {
  const bg = language === 'bg'
  const dialog = useRef<HTMLDialogElement>(null)
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date())
  const [date, setDate] = useState(today)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('cash')
  const [kind, setKind] = useState('payment')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<'refresh' | 'retry' | null>(null)
  const [key] = useState(() => crypto.randomUUID())
  const normalized = amount.trim().replace(',', '.')
  const valid = /^\d{1,10}(\.\d{1,2})?$/.test(normalized) && Number(normalized) > 0
  const excess = valid && Number(normalized) > Number(balance)
  const disabled = !valid || !date || date > today || (excess && !confirmed)
  const options = (labels: Record<string, string[]>) =>
    Object.entries(labels).map(([value, names]) => ({ value, label: names[bg ? 1 : 0] }))

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  async function save() {
    if (busy || disabled || failure === 'refresh') return
    setBusy(true)
    try {
      const response = await postWithCsrf('hotels/' + hotelId + '/reservations/' + booking.id + '/payments', {
        version: booking.version, request_key: key, amount: normalized, method, kind, received_on: date,
      })
      if ([401, 403].includes(response.status)) return onSignedOut()
      if (!response.ok) return setFailure(response.status >= 500 ? 'retry' : 'refresh')
      const updated: Booking = await response.json()
      onSaved(updated)
      onClose()
    } catch {
      setFailure('retry')
    } finally {
      setBusy(false)
    }
  }

  return <dialog ref={dialog} aria-labelledby="payment-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}
    className="m-auto w-[calc(100%-2rem)] max-w-md rounded-panel bg-white p-5 text-sm text-ink shadow-xl backdrop:bg-slate-950/45 sm:p-6">
    <form className="space-y-4" onSubmit={event => { event.preventDefault(); void save() }}>
      <div>
        <h2 id="payment-title" className="type-section">{bg ? 'Добави плащане' : 'Record payment'} · #{booking.id}</h2>
        <p className="wrap-anywhere">{booking.first_name} {booking.last_name}</p>
      </div>
      <p className="flex flex-wrap justify-between gap-2 rounded-lg bg-highlight p-3 font-semibold text-brand">
        {bg ? 'Остатък' : 'Outstanding'}<span>{balance} {booking.currency}</span>
      </p>
      <fieldset disabled={busy || !!failure} className="min-w-0 space-y-3">
        <Input label={(bg ? 'Сума' : 'Amount') + ' (' + booking.currency + ')'} inputMode="decimal"
          value={amount} placeholder="0.00" onChange={event => { setAmount(event.target.value); setConfirmed(false) }}
          error={amount && !valid ? (bg ? 'Въведете положителна сума с до 2 десетични знака.' : 'Enter a positive amount with up to 2 decimal places.') : undefined} />
        <Select label={bg ? 'Вид' : 'Type'} value={kind} options={options(kinds)} onChange={event => setKind(event.target.value)} />
        <Select label={bg ? 'Начин на плащане' : 'Payment method'} value={method} options={options(methods)} onChange={event => setMethod(event.target.value)} />
        <Input label={bg ? 'Дата на получаване' : 'Date received'} type="date" max={today} value={date} onChange={event => setDate(event.target.value)} />
        {excess && <label className="flex items-start gap-2 text-amber-900">
          <input type="checkbox" className="mt-1" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
          {bg ? 'Потвърждавам, че получената сума надвишава остатъка.' : 'I confirm the amount received exceeds the outstanding balance.'}
        </label>}
      </fieldset>
      <p className="text-muted">{bg ? 'Запишете вече получена сума. RoomWise не тегли пари от госта.' : 'Record money already received. RoomWise won’t charge the guest.'}</p>
      {failure && <p role="alert" className="text-red-700">{failure === 'retry'
        ? (bg ? 'Няма потвърждение. Опитайте отново или проверете историята.' : 'Save unconfirmed. Retry this payment or check the history.')
        : (bg ? 'Плащането не е записано. Обновете резервацията.' : 'Payment was not saved. Refresh the reservation and check the balance.')}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" disabled={busy} onClick={onClose}>{bg ? 'Отказ' : 'Cancel'}</Button>
        {failure === 'refresh' ? <Button onClick={() => { onClose(); onRefresh() }}>{bg ? 'Обнови' : 'Refresh'}</Button>
          : <Button type="submit" disabled={disabled} loading={busy}>{failure ? (bg ? 'Повтори' : 'Retry') : (bg ? 'Запази' : 'Save payment')}</Button>}
      </div>
    </form>
  </dialog>
}
