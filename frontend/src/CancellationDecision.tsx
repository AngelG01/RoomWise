import { useState } from 'react'
import { postWithCsrf } from './auth'
import Button from './components/Button'
import Input from './components/Input'
import Select from './components/Select'
import { emptyRefund, refundCents } from './RefundFields'
import type { Language } from './language'
import type { Booking } from './ReservationList'

type Props = {
  hotelId: string
  booking: Booking
  available: number
  language: Language
  onSaved: (updated: Booking) => void
  onRefresh: () => void
  onSignedOut: () => void
}

export default function CancellationDecision({ hotelId, booking, available, language, onSaved, onRefresh, onSignedOut }: Props) {
  const bg = language === 'bg'
  const [mode, setMode] = useState('')
  const [amount, setAmount] = useState('')
  const [state, setState] = useState<'idle' | 'saving' | 'refresh'>('idle')
  const [key] = useState(() => crypto.randomUUID())
  const refund = refundCents({ ...emptyRefund, mode, amount }, available)
  const valid = mode === 'retain' || refund > 0
  const money = (cents: number) => (cents / 100).toLocaleString(bg ? 'bg-BG' : 'en-IE', {
    style: 'currency', currency: booking.currency,
  })

  async function save() {
    if (!valid || state !== 'idle') return
    setState('saving')
    try {
      const response = await postWithCsrf(`hotels/${hotelId}/reservations/${booking.id}/cancellation-decision`, {
        version: booking.version, request_key: key, refund_amount: (refund / 100).toFixed(2),
        retained: ((available - refund) / 100).toFixed(2),
      })
      if ([401, 403].includes(response.status)) return onSignedOut()
      if (!response.ok) return setState('refresh')
      onSaved(await response.json())
    } catch {
      setState('refresh')
    }
  }

  return <div className="space-y-3 rounded-control border border-line bg-slate-50 p-4">
    <h5 className="font-semibold">{bg ? 'Надплатено след отмяна' : 'Cancellation overpayment'} · {money(available)}</h5>
    <fieldset disabled={state !== 'idle'} className="min-w-0 space-y-3">
      <Select label={bg ? 'Решение за сумата' : 'Cancellation decision'} value={mode}
        placeholder={bg ? 'Изберете действие' : 'Choose an option'}
        options={[
          { value: 'full', label: bg ? 'Върни цялата сума' : 'Refund all' },
          { value: 'partial', label: bg ? 'Върни част и задръж остатъка' : 'Refund part and retain the rest', disabled: available < 2 },
          { value: 'retain', label: bg ? 'Задръж цялата сума' : 'Retain all' },
        ]} onChange={event => { setMode(event.target.value); setAmount('') }} />
      {mode === 'partial' && <Input label={bg ? 'Сума за връщане' : 'Amount to refund'} inputMode="decimal"
        value={amount} onChange={event => setAmount(event.target.value)}
        error={amount && !valid ? (bg ? 'Въведете сума над нула и под надплатеното.' : 'Enter an amount above zero and below the excess.') : undefined} />}
    </fieldset>
    {valid && <div aria-live="polite" className="space-y-1">
      <p className="flex justify-between gap-2">{bg ? 'За връщане' : 'To refund'} <strong>{money(refund)}</strong></p>
      <p className="flex justify-between gap-2">{bg ? 'Такса за отмяна' : 'Cancellation fee'} <strong>{money(available - refund)}</strong></p>
      <p className="pt-1 text-muted">{bg ? 'Решението е окончателно. Записването не превежда пари.'
        : 'This decision is final. Saving it does not send money.'}</p>
    </div>}
    {state === 'refresh' ? <>
      <p role="alert">{bg ? 'Обновете и проверете решението.' : 'Refresh to check whether the decision was saved.'}</p>
      <Button variant="secondary" onClick={onRefresh}>{bg ? 'Обнови' : 'Refresh'}</Button>
    </> : <Button disabled={!valid} loading={state === 'saving'} onClick={save}>
      {bg ? 'Запиши решението' : 'Save decision'}
    </Button>}
  </div>
}
