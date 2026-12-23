import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import BookingRoom, { validRate, type Stay } from './BookingRoom'
import { BedDouble, CalendarDays, CheckCircle2, UserRound } from 'lucide-react'
import { postWithCsrf, writeWithCsrf } from './auth'
import Button from './components/Button'
import Input from './components/Input'
import Select from './components/Select'
import Field from './components/Field'
import type { Language } from './language'

import type { Booking } from './ReservationList'

function localDeadline(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

type Props = {
  draft?: { roomId: number; arrival: string; departure: string }
  editing?: Booking
  onClose?: () => void
  onSaved?: () => void
  timeZone?: string
  hotelId: string
  language: Language
  onSignedOut: () => void
  cancelHref?: string
}
type Quote = {
  currency: string
  subtotal: string
  total: string
  rooms: { preserved?: boolean; agreed_amount: string; nights: { date: string; rate: string }[] }[]
}
export default function BookingPage(props: Props) {
  const [sequence, setSequence] = useState(0)
  const editing = useMemo(() => props.editing && ({
    ...props.editing, rooms: props.editing.rooms.filter(room => room.status !== 'cancelled'),
  }), [props.editing])
  return <BookingForm {...props} editing={editing} key={sequence} onNew={() => setSequence(n => n + 1)} />
}

function BookingForm({ editing, draft, onClose, onSaved, timeZone = 'Europe/Sofia', hotelId, language, onSignedOut, cancelHref, onNew }: Props & { onNew: () => void }) {
  const bg = language === 'bg'
  const panelRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = panelRef.current
    if (!element) return
    element.showModal()
    return () => element.close()
  }, [])
  const path = `hotels/${hotelId}`
  const [clock, setClock] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone }).format(clock)
  const [first, setFirst] = useState(editing?.first_name ?? '')
  const retained = Number(editing?.payment?.retained ?? 0)
  const [last, setLast] = useState(editing?.last_name ?? '')
  const [phone, setPhone] = useState(editing?.phone ?? '')
  const [notes, setNotes] = useState(editing?.internal_notes ?? '')
  const [checked, setChecked] = useState(false)
  const phoneValid = /^\+?[0-9 ().-]+$/.test(phone.trim()) && /\d/.test(phone)
  const attempt = useRef<{ payload: string; key: string } | null>(null)
  const nextKey = useRef(editing?.rooms.length ?? 1)
  const [stays, setStays] = useState<Stay[]>(() => editing?.rooms.map((r, key) => ({
    key, arrival: r.arrival, departure: r.departure, rate: '',
    room: { id: r.room_id, number: r.number, max_occupancy: r.max_occupancy },
  })) ?? [{ key: 0, arrival: draft?.arrival ?? '', departure: draft?.departure ?? '', rate: '',
    preferredId: draft?.roomId }])
  const [headcount, setHeadcount] = useState(String(editing?.headcount ?? 1))
  const [override, setOverride] = useState(false)
  const [status, setStatus] = useState<string>(editing?.rooms[0].status ?? 'confirmed')
  const [deadline, setDeadline] = useState(localDeadline(editing?.pending_deadline))
  const [amount, setAmount] = useState('')
  const [quote, setQuote] = useState<Quote | null>(null)
  const [quoteFailed, setQuoteFailed] = useState(false)
  const [revision, retry] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<number | null>(null)
  const capacity = [...new Map(stays.map(s => [s.room?.id, s.room?.max_occupancy ?? 0])).values()]
    .reduce((sum, size) => sum + size, 0)
  const ready = stays.every((stay, i) => stay.room && validRate(stay.rate) && (
    stay.arrival >= today || (stay.arrival === editing?.rooms[i]?.arrival && stay.room.id === editing.rooms[i].room_id)
  )) && validRate(amount)
  const exceeds = ready && Number(headcount) > capacity
  const price = amount.trim().replace(',', '.')
  const pending = status === 'pending'
  const statusText = pending ? (bg ? 'В изчакване' : 'Pending') : (bg ? 'Потвърдена' : 'Confirmed')

  const proposal = useMemo(() => ({
    rooms: stays.map(({ room, arrival, departure, rate }) => ({
      room_id: room?.id, arrival, departure, ...(rate && { nightly_rate: rate.trim().replace(',', '.') }),
    })),
    ...(price && { total: price }),
  }), [stays, price])

  useEffect(() => {
    if (!ready || saved) return
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      const response = await writeWithCsrf(path + '/reservations/quote', 'POST', proposal, {
        signal, params: editing ? new URLSearchParams({ editing: String(editing.id) }) : undefined,
      })
      if (signal.aborted) return
      if ([401, 403].includes(response.status)) return onSignedOut()
      if (response.status === 409) {
        setStays(previous => previous.map(stay => ({ ...stay, key: nextKey.current++, preferredId: undefined, room: undefined })))
        setOverride(false)
        setError(bg ? 'Проверете отново свободните стаи.' : 'Availability changed. Please select rooms again.')
        return
      }
      if (!response.ok) throw new Error('Quote unavailable')
      const result = await response.json()
      if (!signal.aborted) setQuote(result)
    }
    const timer = window.setTimeout(() => {
      load().catch(() => { if (!signal.aborted) setQuoteFailed(true) })
    }, 250)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [proposal, editing, ready, path, onSignedOut, revision, saved, bg])

  function changeRooms(next: Stay[]) {
    setStays(next)
    setOverride(false)
    setQuote(null)
    setQuoteFailed(false)
    setError('')
  }

  function addRoom() {
    const { arrival, departure } = stays[0]
    changeRooms([...stays, { key: nextKey.current++, arrival, departure, rate: '' }])
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!quote || !ready || busy || saved || (exceeds && !override)) return
    setChecked(true)
    if (!first.trim() || !last.trim() || !phoneValid) {
      const invalid = !first.trim() ? 'first_name' : !last.trim() ? 'last_name' : 'phone'
      event.currentTarget.querySelector<HTMLInputElement>(`[name="${invalid}"]`)?.focus()
      return
    }
    if (pending && deadline && new Date(deadline).getTime() <= Date.now()) {
      return setError(bg ? 'Изберете бъдещ срок.' : 'Choose a future deadline.')
    }
    setBusy(true)
    setError('')
    try {
      const data = {
        ...proposal, first_name: first.trim(), last_name: last.trim(), phone: phone.trim(),
        internal_notes: notes.trim(), headcount: Number(headcount), status,
        capacity_override: !!exceeds && override, expected_total: quote.total,
        ...(stays.length > 1 && { expected_amounts: quote.rooms.map(line => line.agreed_amount) }),
        pending_deadline: pending && deadline ? new Date(deadline).toISOString() : null,
      }
      const payload = JSON.stringify(data)
      if (attempt.current?.payload !== payload) attempt.current = { payload, key: crypto.randomUUID() }
      const response = editing
        ? await writeWithCsrf(path + '/reservations/' + editing.id, 'PATCH', { ...data, version: editing.version })
        : await postWithCsrf(path + '/reservations', { ...data, request_key: attempt.current.key })
      if ([401, 403].includes(response.status)) return onSignedOut()
      const result = await response.json()
      if (response.status === 409) {
        if (['not_editable', 'stale_booking'].includes(result.code)) {
          return setError(bg ? 'Резервацията се промени. Отворете я отново.' : 'Reservation changed. Reopen it from the list.')
        }
        if (result.code === 'price_changed') {
          setQuote(null)
          retry(n => n + 1)
          return setError(bg ? 'Цената е променена. Проверете я отново.' : 'The price changed. Review it again.')
        }
        changeRooms(stays.map(stay => ({ ...stay, key: nextKey.current++, preferredId: undefined, room: undefined })))
        return setError(bg ? 'Проверете отново свободните стаи.' : 'Please reselect rooms from the updated availability lists.')
      }
      if (response.status === 400) return setError(bg ? 'Проверете данните за престоя.' : 'Check the stay details and try again.')
      if (!response.ok) throw new Error('Booking request failed')
      if (onSaved) return onSaved()
      setSaved(result.id)
      document.documentElement.scrollTop = 0
    } catch {
      setError(bg ? 'Записът не е потвърден. Опитайте отново със същите данни.' : 'Save unconfirmed. Retry without changing the details.')
    } finally {
      setBusy(false)
    }
  }

  const money = new Intl.NumberFormat(bg ? 'bg-BG' : 'en-IE', { style: 'currency', currency: quote?.currency ?? 'EUR' })
  const date = new Intl.DateTimeFormat(bg ? 'bg-BG' : 'en-GB', { dateStyle: 'medium', timeZone: 'UTC' })
  const panel = 'min-w-0 rounded-panel border border-line bg-surface p-4 shadow-panel sm:p-6'
  const heading = 'type-section flex items-center gap-3 sm:col-span-2'
  const icon = 'size-8 shrink-0 rounded-full bg-highlight p-1.5 text-brand'
  const form = <section className="booking-form py-5 sm:py-[30px]">
    {draft && <Button className="float-right" variant="ghost" disabled={busy} onClick={onClose}>
      {bg ? 'Затвори' : 'Close'}
    </Button>}
    <h1 className="hotel-page-title mb-5 wrap-anywhere sm:mb-7">{saved ? (bg ? 'Резервацията е записана' : 'Reservation saved') : editing
      ? (bg ? 'Редактиране на резервация' : 'Edit reservation') + ' #' + editing.id
      : (bg ? 'Нова резервация' : 'New reservation')}</h1>
    <form onSubmit={submit} autoComplete="off" onChange={() => setError('')}
      className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(19rem,1fr)]">
      {!saved && <div className="grid min-w-0 gap-5">
        <fieldset disabled={busy} className={panel + ' grid gap-4 sm:grid-cols-2'}>
          <h2 className={heading}>
            <UserRound className={icon} strokeWidth={1.6} aria-hidden="true" />
            {bg ? 'Данни за контакт' : 'Contact details'}
          </h2>
          <Input label={bg ? 'Име' : 'First name'} required name="first_name" maxLength={150}
            value={first} onChange={event => setFirst(event.target.value)}
            error={checked && !first.trim() ? (bg ? 'Въведете име.' : 'Enter a first name.') : undefined} />
          <Input label={bg ? 'Фамилия' : 'Last name'} required name="last_name" maxLength={150}
            value={last} onChange={event => setLast(event.target.value)}
            error={checked && !last.trim() ? (bg ? 'Въведете фамилия.' : 'Enter a last name.') : undefined} />
          <div className="sm:col-span-2">
            <Input type="tel" label={bg ? 'Телефон' : 'Phone number'} required name="phone" maxLength={32}
              value={phone} onChange={event => setPhone(event.target.value)}
              error={checked && !phoneValid ? (bg ? 'Въведете валиден телефонен номер.' : 'Enter a valid phone number.') : undefined} />
          </div>
        </fieldset>
        <fieldset disabled={busy} className={panel + ' grid gap-4 sm:grid-cols-2'}>
          <h2 className={heading}>
            <BedDouble className={icon} strokeWidth={1.6} aria-hidden="true" />
            {bg ? 'Данни за престоя' : 'Stay details'}
          </h2>
          {stays.map((stay, index) => <BookingRoom key={stay.key} today={today} editing={editing?.id} originalArrival={editing?.rooms[index].arrival}
            index={index} stays={stays} path={path}
            language={language} onSignedOut={onSignedOut}
            onChange={updated => changeRooms(stays.map(item => item.key === stay.key ? updated : item))}
            onRemove={() => changeRooms(stays.filter(item => item.key !== stay.key))} />)}
          {!editing && <Button className="justify-self-start border-line text-brand sm:col-span-2" variant="secondary" onClick={addRoom}>
            {bg ? '+ Добавяне на още една стая' : '+ Add another room'}
          </Button>}
          <Input type="number" label={bg ? 'Брой гости' : 'Guests'} required min={1} max={2147483647}
            value={headcount} onChange={event => { setHeadcount(event.target.value); setOverride(false) }} />
          <Select label={bg ? 'Статус' : 'Status'} value={status} onChange={event => setStatus(event.target.value)}
            options={[{ value: 'confirmed', label: bg ? 'Потвърдена' : 'Confirmed' }, { value: 'pending', label: bg ? 'В изчакване' : 'Pending' }]} />
          {exceeds && <label className="flex items-center gap-3 rounded-control bg-amber-50 p-3 text-sm text-amber-950 sm:col-span-2">
            <input type="checkbox" required checked={override} onChange={event => setOverride(event.target.checked)} />
            {bg ? 'Разрешавам превишаване на общия капацитет.' : 'I approve exceeding the combined room capacity.'}
          </label>}
          {pending && <div className="sm:col-span-2"><Input type="datetime-local" value={deadline}
            label={bg ? 'Срок (по избор)' : 'Hold deadline (optional)'} onChange={event => setDeadline(event.target.value)}
            hint={(bg ? 'Часова зона на устройството · ' : 'Device time zone · ') + Intl.DateTimeFormat().resolvedOptions().timeZone} /></div>}
          <div className="sm:col-span-2">
            <Input label={bg ? 'Обща цена (по избор)' : 'Custom total (optional)'} inputMode="decimal" value={amount}
              hint={bg ? 'Оставете празно за автоматично изчисление.' : 'Leave blank to use the sum of room prices.'}
              onChange={event => {
                const next = event.target.value
                if (next.trim().replace(',', '.') !== price) setQuote(null)
                setQuoteFailed(false)
                setAmount(next)
              }} error={!validRate(amount) ? (bg ? 'Невалидна сума.' : 'Enter a valid amount.') : undefined} />
          </div>
          <div className="sm:col-span-2">
            <Field label={bg ? 'Вътрешни бележки (по избор)' : 'Internal notes (optional)'}>
              {control => <textarea {...control} rows={3} maxLength={2000} name="internal_notes"
                value={notes} onChange={event => setNotes(event.target.value)} />}
            </Field>
          </div>
        </fieldset>
      </div>}
      <div className={panel + ' grid gap-4' + (!draft && !editing && !saved ? ' xl:sticky xl:top-24' : '')}>
        <h2 className="type-section flex items-center gap-3">
          {saved ? <CheckCircle2 className={icon} /> : <CalendarDays className={icon} strokeWidth={1.6} aria-hidden="true" />}
          {saved ? '#' + saved : (bg ? 'Престой' : 'Stay summary')}
        </h2>
        {(first || last) && <p className="wrap-anywhere font-[550]">{first.trim()} {last.trim()}</p>}
        {saved && <p className="wrap-anywhere text-sm">{phone.trim()}</p>}
        <p className="text-sm text-slate-600">{bg ? 'Гости' : 'Guests'} · {headcount} · {statusText}</p>
        {stays.map(({ key, room, arrival, departure }, index) => {
          const line = quote?.rooms[index]
          return <div key={key} className="grid gap-1 border-t border-line pt-4 text-sm tabular-nums">
            <div className="flex flex-wrap justify-between gap-2 font-[550]">
              <span className="wrap-anywhere">{bg ? 'Стая' : 'Room'} {room?.number ?? '—'}</span>
              {line && stays.length > 1 && <span>{money.format(Number(line.agreed_amount))}</span>}
            </div>
            <p className="text-slate-600">{room ? date.formatRange(new Date(arrival), new Date(departure))
              : (bg ? 'Изберете дати и стая.' : 'Choose dates and a room.')}</p>
            {line?.preserved && <p>{bg ? 'Запазена договорена цена' : 'Original room price retained'}</p>}
            {line && !line.preserved && <p>{line.nights.length} × {money.format(Number(line.nights[0].rate))}</p>}
          </div>
        })}
        {pending && deadline && <p className="text-sm">{bg ? 'Срок' : 'Hold until'} · {deadline.replace('T', ' ')} ({Intl.DateTimeFormat().resolvedOptions().timeZone})</p>}
        {quote && <>
          {price && stays.length > 1 && <p className="text-sm text-slate-600">
            {bg ? 'Общата цена се разпределя според цените на стаите или по нощувки, ако всички цени са нула.'
              : 'The total is split by room cost, or by nights if all rates are zero.'}
          </p>}
          {quote.total !== quote.subtotal && <p className="text-sm">{bg ? 'Преди корекция' : 'Before adjustment'} · {money.format(Number(quote.subtotal))}</p>}
          {retained > 0 && <p className="text-sm">{bg ? 'Такса за отмяна' : 'Cancellation fee'} · {money.format(retained)}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-highlight px-4 py-3 font-medium text-brand">
            {bg ? 'Общо' : 'Total'}<span className="text-2xl font-[550] tracking-tight tabular-nums wrap-anywhere">{money.format(Number(quote.total) + retained)}</span>
          </div>
        </>}
        {ready && !quote && !quoteFailed && <p role="status">{bg ? 'Изчисляване…' : 'Calculating price…'}</p>}
        {quoteFailed && <Button variant="secondary" onClick={() => { setQuoteFailed(false); retry(n => n + 1) }}>
          {bg ? 'Повторно изчисляване' : 'Retry price calculation'}
        </Button>}
        {quote && !saved && <p className="text-sm text-slate-600">
          {bg ? 'След запазване ще резервирате избраните стаи.' : 'Saving reserves all selected rooms.'}
        </p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {saved && editing ? <Button onClick={onClose}>{bg ? 'Към резервациите' : 'Back to reservations'}</Button>
          : saved ? <><Button onClick={onNew}>{bg ? 'Нова резервация' : 'New reservation'}</Button>
          <a className="text-center text-sm font-semibold text-brand hover:underline" href={cancelHref}>
            {bg ? 'Всички резервации' : 'All reservations'}
          </a></>
          : <>
            <Button type="submit" loading={busy} disabled={!ready || !quote || (exceeds && !override)}>
              {editing ? (bg ? 'Запази промените' : 'Save changes') : (bg ? 'Запазване на резервацията' : 'Save reservation')}
            </Button>
            {!busy && onClose && <Button variant="ghost" onClick={onClose}>{bg ? 'Отказ' : 'Cancel'}</Button>}
            {!busy && !onClose && <a className="text-center text-sm font-semibold text-brand hover:underline" href={cancelHref}>
              {bg ? 'Отказ' : 'Cancel'}
            </a>}
          </>}
      </div>
    </form>
  </section>
  if (!draft) return form
  return <dialog ref={panelRef} aria-label={bg ? 'Нова резервация' : 'New reservation'}
    onCancel={event => { event.preventDefault(); if (!busy) onClose?.() }}
    className="reservation-panel fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-[68rem] overflow-y-auto overscroll-contain bg-workspace px-4 text-ink shadow-xl backdrop:bg-slate-950/40 sm:px-6">
    {form}
  </dialog>
}
