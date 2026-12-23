import { useRef, useState } from 'react'
import { BedDouble, Pencil, Plus, Trash2 } from 'lucide-react'
import Button from './components/Button'
import Input from './components/Input'
import type { Language } from './language'

const copy = {
  en: {
    failed: 'Could not confirm the change. Refresh before trying again.',
    gone: 'This record is no longer available. Refresh to see the latest list.',
    inUse: 'This room type is in use and cannot be deleted.',
    title: 'Room types', intro: 'Set the default nightly rate for each room type.',
    name: 'Room type', rate: 'Nightly rate', actions: 'Actions', add: 'Add room type',
    edit: 'Edit', editTitle: 'Edit room type', save: 'Save changes', cancel: 'Cancel',
    remove: 'Delete', confirm: 'Delete room type?', empty: 'No room types yet.',
    warning: 'This will remove the following room type from this hotel.',
    missing: 'Enter a room type name.', duplicate: 'This name is already in use.',
    invalid: 'Enter a rate from 0 to 99,999,999.99 with up to two decimal places.',
    preview: 'Preview only. Sample rates and changes reset when you leave this page.',
  },
  bg: {
    failed: 'Промяната не е потвърдена. Презаредете страницата преди нов опит.',
    gone: 'Записът вече не е наличен. Презаредете страницата.',
    inUse: 'Този тип стая се използва и не може да бъде изтрит.',
    title: 'Типове стаи', intro: 'Задайте стандартна цена за нощувка за всеки тип стая.',
    name: 'Тип стая', rate: 'Цена за нощувка', actions: 'Действия', add: 'Добавяне на тип стая',
    edit: 'Редактиране', editTitle: 'Редактиране на тип стая', save: 'Запазване', cancel: 'Отказ',
    remove: 'Изтриване', confirm: 'Изтриване на тип стая?', empty: 'Все още няма типове стаи.',
    warning: 'Следният тип стая ще бъде премахнат от този хотел.',
    missing: 'Въведете име на типа стая.', duplicate: 'Това име вече се използва.',
    invalid: 'Въведете цена от 0 до 99 999 999,99 с до два знака след десетичната запетая.',
    preview: 'Само за преглед. Примерните цени и промените се нулират при напускане на страницата.',
  },
}

export type RoomType = { id: number; en: string; bg: string; rate: number }
export type Action = { kind: 'add' } | { kind: 'edit' | 'delete'; item: RoomType }

export type SaveError = 'duplicate' | 'invalid' | 'inUse' | 'failed' | 'gone'
export type Details = { name: string; default_nightly_rate: string }
type Props = {
  rows: RoomType[]
  language: Language
  currency: string
  preview?: boolean
  save: (action: Action, details?: Details) => Promise<SaveError | null>
}

export default function RoomTypesEditor({ rows, language, currency, preview, save }: Props) {
  const text = copy[language]
  const [busy, setBusy] = useState(false)
  const [action, setAction] = useState<Action | null>(null)
  const [error, setError] = useState<'missing' | SaveError | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const item = action && action.kind !== 'add' ? action.item : null
  const deleting = action?.kind === 'delete'
  const money = new Intl.NumberFormat(language === 'bg' ? 'bg-BG' : 'en-IE', {
    style: 'currency', currency,
  })

  function open(next: Action) {
    setError(null)
    setAction(next)
    dialog.current?.showModal()
  }

  async function submit(form: HTMLFormElement) {
    if (!action || busy) return
    let details: Details | undefined
    if (!deleting) {
      const data = new FormData(form)
      const name = String(data.get('name')).trim()
      const rate = String(data.get('rate')).trim().replace(',', '.')
      if (!name) return setError('missing')
      if (rows.some(row => row.id !== item?.id && [row.en, row.bg].some(value =>
        value.toLowerCase() === name.toLowerCase()))) return setError('duplicate')
      if (!/^\d{1,8}(\.\d{1,2})?$/.test(rate)) return setError('invalid')
      details = { name, default_nightly_rate: rate }
    }
    setBusy(true)
    try {
      const issue = await save(action, details)
      if (issue) setError(issue)
      else dialog.current?.close()
    } catch {
      setError('failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="py-5 sm:py-[30px]">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 sm:mb-7">
        <div>
          <h1 className={preview ? 'type-page' : 'hotel-page-title'}>{text.title}</h1>
          <p className="mt-1.5 text-sm text-muted">{text.intro}</p>
        </div>
        <Button className="w-full sm:w-auto" onClick={() => open({ kind: 'add' })}><Plus size={18} />{text.add}</Button>
      </div>
      <div className="overflow-hidden rounded-panel border border-line bg-surface shadow-panel">
        <table className="block w-full table-fixed text-left text-sm sm:table">
          <thead className="sr-only bg-[#eef2ee] text-[13px] text-brand sm:not-sr-only sm:table-header-group">
            <tr>
              <th scope="col" className="px-5 py-3 font-medium">{text.name}</th>
              <th scope="col" className="w-[27%] text-right font-medium">{text.rate}</th>
              <th scope="col" className="w-44 text-center font-medium">{text.actions}</th>
            </tr>
          </thead>
          <tbody className="block divide-y divide-line sm:table-row-group sm:border-t sm:border-line">
            {rows.map(row => (
              <tr key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-4 py-3 hover:bg-workspace motion-safe:transition-colors sm:table-row">
                <th scope="row" className="col-span-2 text-[15px] font-[550] sm:px-5 sm:py-5">
                  <div className="flex items-center gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-highlight text-brand">
                      <BedDouble size={19} strokeWidth={1.6} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 [overflow-wrap:anywhere]">{row[language]}</span>
                  </div>
                </th>
                <td className="text-[15px] font-[550] tabular-nums wrap-anywhere sm:text-right">
                  <span aria-hidden="true" className="block text-xs font-normal text-muted sm:hidden">{text.rate}</span>
                  {money.format(row.rate)}
                </td>
                <td className="sm:py-2">
                  <div className="flex items-center justify-center gap-1">
                    <button aria-label={text.edit + ' ' + row[language]} onClick={() => open({ kind: 'edit', item: row })}
                      className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control px-2 text-sm font-medium text-brand hover:bg-highlight focus-visible:outline-brand">
                      <Pencil size={16} aria-hidden="true" />{text.edit}
                    </button>
                    <button aria-label={text.remove + ' ' + row[language]} onClick={() => open({ kind: 'delete', item: row })}
                      className="grid size-11 cursor-pointer place-items-center rounded-control text-muted hover:bg-red-50 hover:text-red-700 focus-visible:outline-brand">
                      <Trash2 size={17} aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <div className="grid justify-items-center gap-3 px-5 py-12 text-center">
          <BedDouble className="text-brand" size={32} strokeWidth={1.6} aria-hidden="true" />
          <p className="type-section">{text.empty}</p>
        </div>}
      </div>
      {preview && <p className="type-caption mt-4 text-muted">{text.preview}</p>}
      <dialog ref={dialog} onCancel={event => { if (busy) event.preventDefault() }} aria-labelledby="room-dialog-title" onClose={() => setAction(null)}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-panel bg-surface p-6 text-ink shadow-overlay backdrop:bg-slate-950/40">
        {action && <form className="grid gap-5" noValidate onChange={() => setError(null)}
          onSubmit={event => { event.preventDefault(); submit(event.currentTarget) }}>
          <h2 id="room-dialog-title" className="type-section flex items-center gap-3">
            {deleting ? <Trash2 size={20} className="text-red-700" aria-hidden="true" />
              : <BedDouble size={32} strokeWidth={1.6} className="rounded-full bg-highlight p-1.5 text-brand" aria-hidden="true" />}
            {deleting ? text.confirm : item ? text.editTitle : text.add}
          </h2>
          {deleting ? (
            <p className="text-sm text-muted">{text.warning}<strong className="mt-2 block wrap-anywhere text-ink">{item?.[language]}</strong></p>
          ) : <>
            <Input disabled={busy} autoFocus required label={text.name} name="name" maxLength={100} defaultValue={item?.[language]}
              error={error === 'missing' || error === 'duplicate' ? text[error] : undefined} />
            <Input disabled={busy} required label={text.rate + ' (' + currency + ')'} name="rate" inputMode="decimal" placeholder="0.00"
              defaultValue={item?.rate.toFixed(2)} error={error === 'invalid' ? text.invalid : undefined} />
          </>}
          {(error === 'failed' || error === 'gone' || error === 'inUse') && (
            <p role="alert" className="text-sm text-red-700">{text[error]}</p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button disabled={busy} variant="secondary" onClick={() => dialog.current?.close()}>{text.cancel}</Button>
            <Button loading={busy} variant={deleting ? 'danger' : 'primary'} type="submit">{deleting ? text.remove : item ? text.save : text.add}</Button>
          </div>
        </form>}
      </dialog>
    </section>
  )
}
