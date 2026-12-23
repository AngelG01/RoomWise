import Input from './components/Input'
import Select from './components/Select'
import type { Language } from './language'
import { methods } from './paymentMethods'

export const emptyRefund = { mode: '', amount: '', method: '', notes: '' }
export type RefundDraft = typeof emptyRefund

export function refundCents(draft: RefundDraft, available: number) {
  if (draft.mode === 'full') return available
  if (draft.mode !== 'partial') return 0
  const value = draft.amount.trim().replace(',', '.')
  const amount = Math.round(Number(value) * 100)
  return /^\d{1,10}(\.\d{1,2})?$/.test(value) && amount > 0 && amount < available ? amount : 0
}

type Props = {
  draft: RefundDraft
  onChange: (draft: RefundDraft) => void
  available: number
  language: Language
  money: Intl.NumberFormat
  checkout?: boolean
  fixed?: boolean
}

export default function RefundFields({ draft, onChange, available, language, money, checkout, fixed }: Props) {
  const bg = language === 'bg'
  const amount = refundCents(draft, available)
  const update = (change: Partial<RefundDraft>) => onChange({ ...draft, ...change })
  return (
    <div className="space-y-3">
      {!fixed && <Select label={bg ? 'Възстановяване на сума' : 'Refund decision'} value={draft.mode}
        placeholder={bg ? 'Изберете действие' : 'Choose an option'}
        onChange={event => update({ mode: event.target.value })}
        options={[
          { value: 'full', label: bg ? 'Пълно възстановяване' : 'Full refund' },
          { value: 'partial', label: bg ? 'Частично възстановяване' : 'Partial refund', disabled: available < 2 },
          ...(checkout ? [
            { value: 'none', label: bg ? 'Без възстановяване · договорена цена' : 'No refund · original charge' },
            { value: 'later', label: bg ? 'Възстановяване по-късно' : 'Refund later' },
          ] : []),
        ]} />}
      {draft.mode === 'later' && <p className="text-muted">
        {bg ? 'Надплатената сума остава в резервацията. Запишете връщането от „Резервации“, когато върнете парите.'
          : 'The excess stays on this booking. Record the refund from Reservations when you return the money.'}
      </p>}
      {draft.mode === 'partial' && <>
        <Input label={bg ? 'Сума за връщане' : 'Refund amount'} inputMode="decimal" value={draft.amount}
          onChange={event => update({ amount: event.target.value })}
          error={draft.amount && !amount ? (bg ? 'Въведете сума над нула и под надплатената сума.' : 'Enter a positive amount below the available refund.') : undefined} />
        {amount > 0 && <p className="text-muted">
          {bg ? 'Остатък за връщане' : 'Still refundable'} · {money.format((available - amount) / 100)}
        </p>}
        {checkout && <p className="text-muted">{bg ? 'За да задържите такса, включете я в „Друга сума“.'
          : 'To retain a fee, include it in the custom room charge.'}</p>}
      </>}
      {(draft.mode === 'full' || draft.mode === 'partial') && <>
        <Select label={bg ? 'Начин на връщане' : 'Refund method'} value={draft.method}
          placeholder={bg ? 'Изберете метод' : 'Choose a method'}
          options={Object.entries(methods).map(([value, labels]) => ({ value, label: labels[bg ? 1 : 0] }))}
          onChange={event => update({ method: event.target.value })} />
        <Input label={bg ? 'Бележка (по избор)' : 'Notes (optional)'} maxLength={500}
          value={draft.notes} onChange={event => update({ notes: event.target.value })} />
        <p className="text-muted">{bg ? 'RoomWise само записва връщането. Не превежда пари.'
          : 'RoomWise records the refund. You must return the money yourself.'}</p>
      </>}
    </div>
  )
}
