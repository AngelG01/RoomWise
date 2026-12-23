import { useState, type FormEvent } from 'react'
import { BedDouble, Check, Plus, Tag } from 'lucide-react'
import Button from './components/Button'
import Input from './components/Input'
import Select from './components/Select'
import type { Language } from './language'
import type { RoomType } from './RoomTypesEditor'
import { writeWithCsrf } from './auth'

const copy = {
  en: {
    details: 'Room details',
    edit: 'Edit room', save: 'Save changes', updateFailed: 'Could not save changes. Please try again.',
    gone: 'This room is no longer available. Return to the room list.',
    duplicate: 'This room name or number is already in use at this hotel.',
    failed: 'Could not confirm creation. Check the room name or number before retrying.',
    stale: 'This room type is unavailable. Refresh to see the latest types.',
    saved: 'Room created', another: 'Add another room',
    title: 'Add room', number: 'Room name or number', example: 'Garden Suite or 101-A', type: 'Room type', choose: 'Select a room type',
    capacity: 'Maximum occupancy', status: 'Housekeeping status', rate: 'Nightly rate',
    states: ['Clean', 'Dirty', 'Cleaning', 'Out of service'],
    custom: 'Use custom price', price: 'Custom nightly rate (EUR)',
    inherit: 'Updates when the room type rate changes.', individual: 'Applies only to this room.',
    defaultRate: 'Room type rate', customRate: 'Custom rate',
    cancel: 'Cancel', create: 'Create room', preview: 'Preview only. Sample prices are shown and no rooms are saved.',
    valid: 'Room details are valid. No room was saved.',
    badNumber: 'Enter a name or number of up to 32 characters on one line.', badCapacity: 'Enter a whole number of at least 1.',
    badPrice: 'Enter a nonnegative price with up to two decimal places.',
  },
  bg: {
    details: 'Данни за стаята',
    edit: 'Редактиране на стая', save: 'Запазване', updateFailed: 'Промените не бяха запазени. Опитайте отново.',
    gone: 'Стаята вече не е налична. Върнете се към списъка със стаи.',
    duplicate: 'Това име или номер на стая вече се използва в хотела.',
    failed: 'Създаването не е потвърдено. Проверете името или номера преди нов опит.',
    stale: 'Този тип стая не е наличен. Презаредете страницата.',
    saved: 'Стаята е създадена', another: 'Добавяне на друга стая',
    title: 'Добавяне на стая', number: 'Име или номер на стая', example: 'Стая с гледка или 101-А', type: 'Тип стая', choose: 'Изберете тип стая',
    capacity: 'Максимален брой гости', status: 'Статус на почистване', rate: 'Цена за нощувка',
    states: ['Чиста', 'Мръсна', 'В процес на почистване', 'Извън експлоатация'],
    custom: 'Индивидуална цена', price: 'Индивидуална цена за нощувка (EUR)',
    inherit: 'Следва цената за избрания тип стая.', individual: 'Важи само за тази стая.',
    defaultRate: 'Цена за типа стая', customRate: 'Цена за тази стая',
    cancel: 'Отказ', create: 'Създаване на стая', preview: 'Само за преглед. Цените са примерни и стаите не се запазват.',
    valid: 'Данните са валидни. Стаята не е запазена.',
    badNumber: 'Въведете име или номер до 32 знака на един ред.', badCapacity: 'Въведете цяло число, не по-малко от 1.',
    badPrice: 'Въведете неотрицателна цена с до два знака след десетичната запетая.',
  },
}

export type RoomDetails = {
  occupied?: boolean
  id: number
  number: string
  room_type_id: number
  max_occupancy: number
  nightly_rate_override: string | null
  housekeeping_status: 'clean' | 'dirty' | 'cleaning' | 'out_of_service'
}

export type RoomEdit = {
  room: RoomDetails
  cancel: () => void
  saved: (number: string) => void
}

type Props = {
  language: Language
  rows: RoomType[]
  currency: string
  live?: { hotelId: string; onSignedOut: () => void; edit?: RoomEdit }
}

export default function AddRoomForm({ language, rows, currency, live }: Props) {
  const text = copy[language]
  const edit = live?.edit
  const room = edit?.room
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'duplicate' | 'stale' | 'failed' | 'gone' | 'updateFailed' | null>(null)
  const [type, setType] = useState(room?.room_type_id.toString() ?? '')
  const [custom, setCustom] = useState(room?.nightly_rate_override != null)
  const [price, setPrice] = useState(room?.nightly_rate_override ?? '')
  const [checked, setChecked] = useState(false)
  const [valid, setValid] = useState(false)
  const [number, setNumber] = useState(room?.number ?? '')
  const [capacity, setCapacity] = useState(room?.max_occupancy.toString() ?? '')
  const selected = rows.find(item => String(item.id) === type)
  const normalized = price.trim().replace(',', '.')
  const priceValid = /^\d{1,8}(\.\d{1,2})?$/.test(normalized)
  const rate = custom ? (priceValid ? Number(normalized) : undefined) : selected?.rate
  const money = new Intl.NumberFormat(language === 'bg' ? 'bg-BG' : 'en-IE', {
    style: 'currency', currency,
  })
  const formatted = rate === undefined ? '—' : money.format(rate)
  const errors = {
    number: !/^[^\p{Cc}]{1,32}$/u.test(number.trim()) ? text.badNumber : undefined,
    type: !selected ? text.choose : undefined,
    capacity: !/^\d+$/.test(capacity) || +capacity < 1 || +capacity > 2147483647 ? text.badCapacity : undefined,
    price: custom && !priceValid ? text.badPrice : undefined,
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setChecked(true)
    const invalid = Object.entries(errors).find(([, error]) => error)
    if (invalid) {
      event.currentTarget.querySelector<HTMLElement>(`[name="${invalid[0]}"]`)?.focus()
      return
    }
    if (!live) return setValid(true)
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError(null)
    try {
      const path = `hotels/${live.hotelId}/rooms`
      const fields = {
        number: number.trim(), room_type_id: selected?.id, max_occupancy: Number(capacity),
        nightly_rate_override: custom ? normalized : null, housekeeping_status: data.get('status'),
      }
      const changes = room ? Object.fromEntries(Object.entries(fields).filter(
        ([key, value]) => room[key as keyof RoomDetails] !== value
      )) : fields
      if (edit && !Object.keys(changes).length) return edit.cancel()
      const response = room
        ? await writeWithCsrf(`${path}/${room.id}`, 'PATCH', changes)
        : await writeWithCsrf(path, 'POST', changes)
      if (response.status === 401 || response.status === 403) return live.onSignedOut()
      if (edit && response.status === 404) return setError('gone')
      if (response.status === 400) {
        const { errors } = await response.json()
        if (errors?.number?.[0]?.code === 'unique') return setError('duplicate')
        if (errors?.room_type_id) return setError('stale')
      }
      if (edit) {
        if (response.status !== 200) return setError('updateFailed')
        return edit.saved((await response.json()).number)
      }
      if (response.status !== 201) return setError('failed')
      setValid(true)
    } catch {
      setError(edit ? 'updateFailed' : 'failed')
    } finally {
      setBusy(false)
    }
  }

  if (live && valid) return (
    <section className="my-8 grid max-w-2xl justify-items-start gap-5 rounded-panel border border-line bg-surface p-6 shadow-panel">
      <Check size={36} className="rounded-full bg-highlight p-2 text-brand" aria-hidden="true" />
      <h1 className="hotel-page-title min-w-0 wrap-anywhere">{text.saved} · {number.trim()}</h1>
      <Button onClick={() => window.location.reload()}>{text.another}</Button>
    </section>
  )

  const panel = 'grid min-w-0 gap-4 rounded-panel border border-line bg-surface p-4 shadow-panel sm:p-6'
  const icon = 'size-8 shrink-0 rounded-full bg-highlight p-1.5 text-brand'
  return (
    <section className={edit ? '' : 'py-5 sm:py-[30px]'}>
      {edit ? <h2 className="type-section mb-4 break-words">{text.edit} · {edit.room.number}</h2>
        : <h1 className={live ? 'hotel-page-title mb-5 sm:mb-7' : 'type-page mb-5'}>{text.title}</h1>}
      <form className="room-form" noValidate onSubmit={submit} onChange={() => { setValid(false); setError(null) }}>
        <fieldset disabled={busy} className={'grid min-w-0 items-start gap-5' +
          (edit ? '' : ' xl:grid-cols-[minmax(0,1.65fr)_minmax(19rem,1fr)]')}>
          <div className={panel + ' sm:grid-cols-2'}>
            <h2 className="type-section flex items-center gap-3 sm:col-span-2">
              <BedDouble className={icon} strokeWidth={1.6} aria-hidden="true" />{text.details}
            </h2>
            <Input name="number" label={text.number} required placeholder={text.example}
              value={number} onChange={event => setNumber(event.target.value)}
              error={error === 'duplicate' ? text.duplicate : checked ? errors.number : undefined} />
            <Select name="type" label={text.type} placeholder={text.choose} required value={type}
              onChange={event => setType(event.target.value)} error={checked ? errors.type : undefined}
              options={rows.map(item => ({ value: String(item.id), label: item[language] }))} />
            <Input name="capacity" label={text.capacity} required inputMode="numeric" placeholder="2"
              value={capacity} onChange={event => setCapacity(event.target.value)} error={checked ? errors.capacity : undefined} />
            <Select name="status" label={text.status} defaultValue={room?.housekeeping_status ?? 'clean'}
              options={['clean', 'dirty', 'cleaning', 'out_of_service'].map((value, i) => ({
                value, label: text.states[i], disabled: value === 'out_of_service' && room?.occupied,
              }))} />
          </div>
          <div className={panel}>
            <h2 className="type-section flex items-center gap-3">
              <Tag className={icon} strokeWidth={1.6} aria-hidden="true" />{text.rate}
            </h2>
            <div className="grid gap-1 rounded-control bg-highlight px-4 py-3 text-brand" aria-live="polite">
              <span className="text-sm font-medium">{custom ? text.customRate : text.defaultRate}</span>
              <span className="text-2xl font-[550] tracking-tight tabular-nums wrap-anywhere">{formatted}</span>
              <p className="type-caption">{custom ? text.individual : text.inherit}</p>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 border-t border-line pt-3 text-sm font-medium">
              <input type="checkbox" role="switch" checked={custom} onChange={event => setCustom(event.target.checked)}
                className="peer sr-only" />
              <span aria-hidden="true" className="h-6 w-11 shrink-0 rounded-full bg-slate-400 p-1 peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand peer-focus-visible:ring-offset-2">
                <span className={`block size-4 rounded-full bg-white motion-safe:transition-transform ${custom ? 'translate-x-5' : ''}`} />
              </span>
              {text.custom}
            </label>
            {custom && <Input name="price" label={text.price.replace('EUR', currency)} required inputMode="decimal" value={price}
              hint={selected ? `${text.defaultRate} · ${money.format(selected.rate)}` : undefined}
              onChange={event => setPrice(event.target.value)} error={checked ? errors.price : undefined} />}
            {error && error !== 'duplicate' && <p role="alert" className="text-sm text-red-700">{text[error]}</p>}
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
              {edit ? <Button variant="secondary" onClick={edit.cancel}>{text.cancel}</Button>
                : !busy && <a href={live ? `?hotel=${live.hotelId}` : '/design/sidebar/#rooms'} className="rounded-control px-3 py-3 text-sm font-medium text-brand hover:bg-workspace">{text.cancel}</a>}
              <Button loading={busy} type="submit">{edit ? text.save : <><Plus size={17} aria-hidden="true" />{text.create}</>}</Button>
            </div>
          </div>
        </fieldset>
      </form>
      {!live && <p role="status" className="type-body mt-4 flex items-center justify-center gap-2 text-center text-muted">
        {valid && <Check size={18} className="text-brand" />}{valid ? text.valid : text.preview}
      </p>}
    </section>
  )
}
