import { useEffect, useRef, useState } from 'react'
import { LogOut } from 'lucide-react'
import { postWithCsrf } from './auth'
import Button from './components/Button'
import Input from './components/Input'
import Select from './components/Select'
import RefundFields, { emptyRefund, refundCents } from './RefundFields'
import type { Language } from './language'
import type { Booking } from './ReservationList'

type Props = {
  hotelId: string
  booking: Booking
  language: Language
  onSignedOut: () => void
  onRefresh: (success: boolean) => void
}
type Choice = { basis: string; custom: string }

export default function CheckOut(props: Props) {
  const [open, setOpen] = useState(false)
  const occupied = props.booking.rooms.filter(room => room.status === 'checked_in')
  if (!occupied.length) return null
  return <>
    <Button onClick={() => setOpen(true)}>
      <LogOut size={17} />{props.language === 'bg' ? 'Освобождаване' : 'Check out'}
    </Button>
    {open && <DepartureDialog {...props} occupied={occupied} onClose={() => setOpen(false)} />}
  </>
}

function DepartureDialog({ booking, hotelId, language, onSignedOut, onRefresh, occupied, onClose }:
  Props & { occupied: Booking['rooms']; onClose: () => void }) {
  const bg = language === 'bg'
  const dialog = useRef<HTMLDialogElement>(null)
  const [target, setTarget] = useState('all')
  const [choices, setChoices] = useState<Record<number, Choice>>({})
  const [reviewed, setReviewed] = useState(false)
  const [refund, setRefund] = useState(emptyRefund)
  const [refundKey] = useState(() => crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const money = new Intl.NumberFormat(bg ? 'bg-BG' : 'en-IE', { style: 'currency', currency: booking.currency })
  const selected = occupied.filter(room => target === 'all' || target === String(room.assignment_id))
  const departures = selected.map(room => {
    const choice = choices[room.assignment_id]
    const basis = choice?.basis ?? 'original'
    const amount = basis === 'custom' ? choice.custom.trim().replace(',', '.')
      : basis === 'actual' ? room.early_charge! : room.agreed_amount
    return { assignment_id: room.assignment_id, basis, amount }
  })
  const valid = departures.every(item => /^\d{1,10}(\.\d{1,2})?$/.test(item.amount))
  const cents = (value: string) => Math.round(Number(value) * 100)
  // Receipts belong to the whole booking. Only replace charges for departing rooms.
  const adjustment = departures.reduce((sum, item, i) =>
    sum + cents(item.amount) - cents(selected[i].charge ?? selected[i].agreed_amount), 0)
  const payment = booking.payment
  const balance = valid && payment?.status
    ? cents(payment.outstanding) - cents(payment.excess) + adjustment : null
  const received = payment ? cents(payment.received) : 0
  const pending = cents(payment?.pending_refund ?? '0')
  const available = balance !== null && balance < 0 && selected.some(room => room.early_charge != null)
    ? -balance : 0
  const amount = refundCents(refund, available)
  const immediate = available > 0 && (refund.mode === 'full' || refund.mode === 'partial')
  const decided = !available || refund.mode === 'later' || refund.mode === 'none'
    || (immediate && amount > 0 && !!refund.method)
  const canConfirm = balance !== null && decided && reviewed && !busy && !failed

  function resetReview() {
    setRefund(emptyRefund)
    setReviewed(false)
  }

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  async function submit() {
    if (!canConfirm) return
    setBusy(true)
    try {
      const response = await postWithCsrf('hotels/' + hotelId + '/reservations/' + booking.id + '/check-out', {
        version: booking.version, departures, payment_reviewed: reviewed,
        ...(immediate && { refund: {
          request_key: refundKey, amount: (amount / 100).toFixed(2), method: refund.method,
          notes: refund.notes.trim(), confirmed: reviewed,
        } }),
      })
      if ([401, 403].includes(response.status)) return onSignedOut()
      if (response.status !== 204) throw new Error('Checkout unconfirmed')
      onRefresh(true)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return <dialog ref={dialog} aria-labelledby="departure-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}
    className="m-auto w-[calc(100%-2rem)] max-w-lg space-y-4 rounded-panel bg-white p-5 text-sm text-ink shadow-xl backdrop:bg-slate-950/45 sm:p-6">
    <h2 id="departure-title" className="type-section">{bg ? 'Освобождаване' : 'Check out'} · #{booking.id}</h2>
    <p className="font-semibold wrap-anywhere">{booking.first_name} {booking.last_name}</p>
    <fieldset disabled={busy || failed} className="min-w-0 space-y-4">
      {occupied.length > 1 && <Select label={bg ? 'Освобождаване на' : 'Rooms to check out'} value={target}
        onChange={event => { setTarget(event.target.value); resetReview() }}
        options={[{ value: 'all', label: bg ? 'Всички заети стаи' : 'All occupied rooms' },
          ...occupied.map(room => ({ value: String(room.assignment_id), label: (bg ? 'Стая ' : 'Room ') + room.number }))]} />}
      {selected.map(room => {
        const id = room.assignment_id
        const current = choices[id] ?? { basis: 'original', custom: '' }
        function change(update: Partial<Choice>) {
          setChoices({ ...choices, [id]: { ...current, ...update } })
          resetReview()
        }
        return <div key={id} className="space-y-3 rounded-lg border border-line p-3">
          <div className="flex flex-wrap justify-between gap-2 font-semibold wrap-anywhere">
            <span>{bg ? 'Стая' : 'Room'} {room.number}</span>
            <span>{money.format(Number(room.agreed_amount))}</span>
          </div>
          {room.early_charge != null && <Select label={bg ? 'Цена при ранно напускане' : 'Early departure charge'}
            value={current.basis} onChange={event => change({ basis: event.target.value })}
            options={[
              { value: 'original', label: bg ? 'Договорена цена' : 'Original charge' },
              { value: 'actual', label: (bg ? 'Реални нощувки' : 'Nights stayed') + ' · ' + money.format(Number(room.early_charge)) },
              { value: 'custom', label: bg ? 'Друга сума' : 'Custom amount' },
            ]} />}
          {current.basis === 'custom' && <Input label={(bg ? 'Сума' : 'Amount') + ' · ' + booking.currency}
            inputMode="decimal" value={current.custom} onChange={event => change({ custom: event.target.value })}
            error={!/^\d{1,10}([.,]\d{1,2})?$/.test(current.custom.trim()) ? (bg ? 'Въведете сума.' : 'Enter a valid amount.') : undefined} />}
        </div>
      })}
      {payment?.status ? <>
        <dl aria-live="polite" className="space-y-2 rounded-lg bg-slate-50 p-4 tabular-nums">
          <div className="flex flex-wrap justify-between gap-2">
            <dt>{bg ? 'Общо за резервацията' : 'Booking total'}</dt>
            <dd>{balance === null ? '—' : money.format((received - pending + balance) / 100)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <dt>{bg ? 'Получено' : 'Received'}</dt>
            <dd>{money.format(received / 100)}</dd>
          </div>
          {pending > 0 && <div className="flex flex-wrap justify-between gap-2">
            <dt>{bg ? 'Очаква връщане' : 'Refund pending'}</dt>
            <dd>{money.format(pending / 100)}</dd>
          </div>}
          <div className={'flex flex-wrap justify-between gap-2 border-t border-line pt-2 text-base font-semibold ' +
            (balance === 0 ? 'text-brand' : 'text-ink')}>
            <dt>{balance !== null && balance < 0 ? (bg ? 'Надплатено' : 'Excess paid')
              : balance === 0 ? (bg ? 'Платено изцяло' : 'Fully paid') : (bg ? 'Остатък' : 'Outstanding')}</dt>
            <dd>{balance === null ? '—' : money.format(Math.abs(balance) / 100)}</dd>
          </div>
        </dl>
        {selected.length < booking.rooms.length && <p className="text-muted">
          {bg ? 'Сумите са за цялата резервация.' : 'These amounts cover the entire reservation.'}
        </p>}
        {available > 0 && <RefundFields checkout language={language} money={money} available={available}
          draft={refund} onChange={next => {
            if (next.mode === 'none') {
              const restored = { ...choices }
              for (const room of selected) delete restored[room.assignment_id]
              setChoices(restored)
            }
            setRefund(next)
            setReviewed(false)
          }} />}
        {refund.mode === 'none' && <p className="text-muted">
          {bg ? 'Възстановени са договорените цени. Няма да се запише връщане на пари.'
            : 'Original room charges restored. No refund will be recorded.'}
        </p>}
        {balance !== null && decided && <label className={'flex items-start gap-3 rounded-lg p-3 ' +
          (balance === 0 ? 'bg-teal-50 text-teal-950' : 'bg-amber-50 text-amber-950')}>
          <input type="checkbox" className="mt-1" checked={reviewed} onChange={event => setReviewed(event.target.checked)} />
          {immediate
            ? (bg ? 'Потвърждавам, че днес върнах ' : 'I confirm I returned ') + money.format(amount / 100)
              + (bg ? ' на госта.' : ' to the guest today.')
            : balance > 0
            ? (bg ? 'Потвърждавам освобождаването с неплатен остатък. Сумата остава дължима.'
              : 'I agree to check out with an unpaid balance. The amount will remain outstanding.')
            : balance < 0
              ? (bg ? 'Проверих надплатената сума. Тя няма да се възстанови автоматично.'
                : 'I reviewed the excess payment. No refund will be issued automatically.')
              : (bg ? 'Проверих плащанията по резервацията.' : 'I reviewed the reservation payments.')}
        </label>}
      </> : <p role="alert">{bg ? 'Липсват данни за плащанията. Обновете резервацията.'
        : 'Payment details unavailable. Refresh the reservation before checkout.'}</p>}
      <p className="text-muted">{bg ? 'Освободените стаи ще бъдат отбелязани като мръсни.' : 'Departing rooms will be marked Dirty.'}</p>
    </fieldset>
    {failed || !payment?.status ? <>
      {failed && <p role="alert">{immediate
        ? (bg ? 'Няма потвърждение. Обновете резервацията и проверете върнатата сума, преди да предприемете друго действие.'
          : 'Checkout and refund unconfirmed. Refresh and check the refunded amount before returning any more money.')
        : (bg ? 'Освобождаването не е потвърдено. Обновете данните.' : 'Checkout unconfirmed. Refresh to review the booking.')}</p>}
      <Button onClick={() => onRefresh(false)}>{bg ? 'Обнови' : 'Refresh'}</Button>
    </> : <div className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" disabled={busy} onClick={onClose}>{bg ? 'Отказ' : 'Cancel'}</Button>
      <Button disabled={!canConfirm} loading={busy} onClick={submit}>
        {immediate ? (bg ? 'Освободи и запиши връщането' : 'Check out and record refund')
          : (bg ? 'Потвърди освобождаването' : 'Confirm checkout')}
      </Button>
    </div>}
  </dialog>
}
