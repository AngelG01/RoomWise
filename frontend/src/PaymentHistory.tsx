import { useEffect, useRef, useState } from 'react'
import { Download } from 'lucide-react'
import { apiBase } from './auth'
import Button from './components/Button'
import Select from './components/Select'
import Input from './components/Input'
import type { Language } from './language'
import type { PaymentSummary } from './PaymentDetails'
import { methods } from './paymentMethods'

type Transaction = { reservation_id: number; guest: string; rooms: string[] } & (
  PaymentSummary['receipts'][number] |
  (Omit<NonNullable<PaymentSummary['refunds']>[number], 'notes'> & { kind: 'refund' })
)
type History = {
  results: Transaction[]
  refunded: string
  next: string | null
  previous: string | null
  total: string
  currency: string
}
type Props = {
  hotelId: string
  language: Language
  onSignedOut: () => void
  paymentRevision?: number
  onOpen: (bookingId: number, transactionKey: string) => void
}
const emptyFilters = { start: '', end: '', method: '', guest: '', kind: '' }

function historyParams(filters: typeof emptyFilters, page?: number) {
  const params = new URLSearchParams()
  if (page) params.set('page', String(page))
  if (filters.start) params.set('start', filters.start)
  if (filters.end) params.set('end', filters.end)
  if (filters.method) params.set('method', filters.method)
  if (filters.kind) params.set('kind', filters.kind)
  if (filters.guest) params.set('guest', filters.guest)
  return params
}

function sameFilters(a: typeof emptyFilters, b: typeof emptyFilters) {
  return a.start === b.start && a.end === b.end && a.method === b.method
    && a.kind === b.kind && a.guest.trim() === b.guest.trim()
}

export default function PaymentHistory({ hotelId, language, onSignedOut, paymentRevision, onOpen }: Props) {
  const bg = language === 'bg'
  const locale = bg ? 'bg-BG' : 'en-IE'
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  const [page, setPage] = useState(1)
  const [draft, setDraft] = useState(emptyFilters)
  const [filters, setFilters] = useState(emptyFilters)
  const invalid = Boolean(draft.start && draft.end && draft.start > draft.end)
  const changed = !sameFilters(draft, filters)
  const filtered = !sameFilters(filters, emptyFilters)
  const [revision, setRevision] = useState(0)
  const [history, setHistory] = useState<History | null>(null)
  const [failed, setFailed] = useState(false)
  const [exportState, setExportState] = useState<'idle' | 'loading' | 'failed'>('idle')
  const download = useRef<AbortController | null>(null)

  useEffect(() => () => download.current?.abort(), [hotelId])

  async function exportCsv() {
    const controller = new AbortController()
    download.current = controller
    setExportState('loading')
    const params = historyParams(filters)
    params.set('language', language)
    try {
      const response = await fetch(`${apiBase}/hotels/${hotelId}/payments/export/?${params}`, {
        cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]),
      })
      if (controller.signal.aborted) return
      if (response.status === 401 || response.status === 403) return onSignedOut()
      if (!response.ok || !response.headers.get('content-type')?.startsWith('text/csv')) {
        throw new Error('Payment export failed')
      }
      const file = await response.blob()
      if (controller.signal.aborted) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = `roomwise-payments-${hotelId}.csv`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      setExportState('idle')
    } catch {
      if (!controller.signal.aborted) setExportState('failed')
    }
  }

  useEffect(() => {
    const reload = () => setRevision(value => value + 1)
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      setFailed(false)
      const params = historyParams(filters, page)
      const response = await fetch(`${apiBase}/hotels/${hotelId}/payments/?${params}`, {
        cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      })
      if (controller.signal.aborted) return
      if (response.status === 401 || response.status === 403) return onSignedOut()
      if (!response.ok) throw new Error('Payment history request failed')
      const data: History = await response.json()
      if (!Array.isArray(data.results) || !/^-?\d+\.\d{2}$/.test(data.total) || !/^[A-Z]{3}$/.test(data.currency)) {
        throw new Error('Invalid payment history')
      }
      if (!controller.signal.aborted) setHistory(data)
    }
    load().catch(() => {
      if (!controller.signal.aborted) {
        setHistory(null)
        setFailed(true)
      }
    })
    return () => controller.abort()
  }, [hotelId, page, filters, revision, paymentRevision, onSignedOut])

  function applyFilters(next: typeof emptyFilters) {
    setDraft(next)
    if (sameFilters(filters, next)) return
    setFilters(next)
    goTo(1)
  }

  function goTo(next: number) {
    setHistory(null)
    setPage(next)
  }

  const title = bg ? 'История на плащанията' : 'Payment history'
  const columns = bg ? ['Гост', 'Стаи', 'Дата', 'Метод', 'Сума'] : ['Guest', 'Rooms', 'Date', 'Method', 'Amount']
  const hasRefunds = Number(history?.refunded) > 0
  const action = 'cursor-pointer text-sm font-semibold text-brand hover:underline disabled:invisible'

  return (
    <section className="overflow-hidden rounded-panel border border-line bg-surface shadow-panel">
      <div className="@container border-b border-line p-4 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="type-section mr-auto">{title}</h2>
          <div aria-live="polite" aria-atomic="true">
            {history && (
              <div className="flex flex-wrap items-baseline gap-x-3 text-sm text-muted">
                <span>{hasRefunds ? (bg ? 'Нетно получено' : 'Net received') : filtered
                  ? (bg ? 'Общо по филтрите' : 'Filtered total')
                  : (bg ? 'Общо получени' : 'Total received')}</span>
                <strong className="text-xl font-semibold tabular-nums text-brand">
                  {Number(history.total).toLocaleString(locale, {
                    style: 'currency', currency: history.currency, minimumFractionDigits: 2, maximumFractionDigits: 2,
                  })}
                </strong>
              </div>
            )}
          </div>
          <Button variant="secondary" className="w-full @min-[42rem]:ml-3 @min-[42rem]:w-auto"
            disabled={!history?.results.length || changed} loading={exportState === 'loading'} onClick={exportCsv}>
            <Download size={16} aria-hidden="true" />{bg ? 'Експорт в CSV' : 'Export CSV'}
          </Button>
        </div>
        {hasRefunds && <p className="mt-2 text-sm text-muted">
          {bg ? 'Върнатите суми са приспаднати от общата сума и са отрицателни в CSV файла.'
            : 'Refunds reduce the net total and appear as negative amounts in the CSV.'}
        </p>}
        {exportState === 'failed' && <p role="alert" className="mt-2 text-sm text-red-700">
          {bg ? 'Неуспешен експорт. Опитайте отново.' : 'Could not export payments. Please try again.'}
        </p>}
        <form className="mt-4 grid grid-cols-2 items-end gap-3 @min-[66rem]:grid-cols-[1fr_10rem_10rem_11rem_12rem_auto_auto]"
          onSubmit={event => {
            event.preventDefault()
            if (!invalid && changed) applyFilters({ ...draft, guest: draft.guest.trim() })
          }}>
          <div className="col-span-2 min-w-0 @min-[66rem]:col-span-1">
            <Input label={bg ? 'Име на гост' : 'Guest name'} maxLength={301} autoComplete="off"
              placeholder={bg ? 'Име или фамилия' : 'First or last name'} value={draft.guest}
              onChange={event => setDraft({ ...draft, guest: event.target.value })} />
          </div>
          <Input type="date" label={bg ? 'От' : 'From'} value={draft.start} className="min-w-0"
            onChange={event => setDraft({ ...draft, start: event.target.value })} />
          <Input type="date" label={bg ? 'До' : 'To'} value={draft.end} className="min-w-0"
            onChange={event => setDraft({ ...draft, end: event.target.value })} />
          <div className="col-span-2 min-w-0 @min-[26rem]:col-span-1">
            <Select label={bg ? 'Начин на плащане' : 'Payment method'} value={draft.method}
              placeholder={bg ? 'Всички методи' : 'All methods'}
              options={Object.entries(methods).map(([value, labels]) => ({ value, label: labels[bg ? 1 : 0] }))}
              onChange={event => setDraft({ ...draft, method: event.target.value })} />
          </div>
          <div className="col-span-2 min-w-0 @min-[26rem]:col-span-1">
            <Select label={bg ? 'Вид плащане' : 'Payment type'} value={draft.kind}
              placeholder={bg ? 'Всички видове' : 'All types'}
              options={[
                { value: 'deposit', label: bg ? 'Депозити' : 'Deposits' },
                { value: 'payment', label: bg ? 'Редовни плащания' : 'Regular payments' },
                { value: 'refund', label: bg ? 'Върнати суми' : 'Refunds' },
              ]}
              onChange={event => setDraft({ ...draft, kind: event.target.value })} />
          </div>
          <Button type="submit" disabled={!changed || invalid}>{bg ? 'Приложи' : 'Apply'}</Button>
          <Button variant="secondary" disabled={!changed && !filtered} onClick={() => applyFilters(emptyFilters)}>
            {bg ? 'Изчисти' : 'Clear'}
          </Button>
        </form>
        {invalid && <p role="alert" className="mt-2 text-sm text-red-700">
          {bg ? 'Крайната дата не може да е преди началната.' : 'The end date cannot be before the start date.'}
        </p>}
        {changed && !invalid && <p className="mt-2 text-sm text-muted">
          {bg ? 'Промените още не са приложени.' : 'Filter changes haven’t been applied yet.'}
        </p>}
      </div>
      {failed ? (
        <div role="alert" className="p-5">
          {bg ? 'Неуспешно зареждане на историята.' : 'Could not load payment history.'}
          <button className={action + ' ml-3'} onClick={() => setRevision(value => value + 1)}>
            {bg ? 'Опитайте отново' : 'Try again'}
          </button>
        </div>
      ) : !history ? (
        <p role="status" className="p-5 text-muted">{bg ? 'Зареждане…' : 'Loading payments…'}</p>
      ) : !history.results.length && filtered ? (
        <p role="status" className="p-5 text-muted">{bg ? 'Няма плащания по избраните критерии.' : 'No payments match these filters.'}</p>
      ) : !history.results.length ? (
        <p className="p-5 text-muted">{bg ? 'Все още няма записани плащания.' : 'No payments recorded yet.'}</p>
      ) : (
        <>
          <table aria-label={title} className="block w-full text-left text-sm md:table">
            <thead className="sr-only bg-workspace text-muted md:not-sr-only">
              <tr>{columns.map(label => <th key={label} scope="col" className="px-5 py-3 font-medium last:text-right">{label}</th>)}</tr>
            </thead>
            <tbody className="block divide-y divide-line md:table-row-group">
              {history.results.map(row => {
                const refund = row.kind === 'refund'
                const day = refund ? row.refunded_on : row.received_on
                const key = row.kind + ':' + row.id
                const view = refund ? (bg ? 'Преглед на възстановяване' : 'View refund') : (bg ? 'Преглед на плащане' : 'View payment')
                return <tr key={key} onClick={() => onOpen(row.reservation_id, key)}
                  className="grid cursor-pointer grid-cols-[1fr_auto] items-center gap-1 p-4 transition-colors hover:bg-workspace focus-within:bg-workspace md:table-row md:*:px-5 md:*:py-4">
                  <th scope="row" className="wrap-anywhere font-semibold">
                    <button type="button" aria-haspopup="dialog"
                      aria-label={`${view} #${row.id} · ${row.guest}`}
                      className="cursor-pointer text-left text-brand underline decoration-brand/40 underline-offset-4">
                      {row.guest}
                    </button>
                  </th>
                  <td className="col-start-1 wrap-anywhere text-muted">
                    <span className="md:hidden">{columns[1]} · </span>{row.rooms.join(', ') || '—'}
                  </td>
                  <td className="col-start-1 text-muted">
                    <time dateTime={day}>{date.format(new Date(day))}</time>
                  </td>
                  <td className="col-start-2 row-start-3 text-right md:text-left">
                    {methods[row.method][bg ? 1 : 0]}
                  </td>
                  <td className="col-start-2 row-span-2 row-start-1 text-right align-middle">
                    <div className={'font-semibold tabular-nums' + (refund ? ' text-rose-800' : '')}>
                      {(Number(row.amount) * (refund ? -1 : 1)).toLocaleString(locale, { style: 'currency', currency: row.currency })}
                    </div>
                    {refund && <span className="mt-1 inline-block rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800">
                      {bg ? 'Върната сума' : 'Refund'}
                    </span>}
                    {row.kind === 'deposit' && <span className="mt-1 inline-block rounded-full bg-highlight px-2 py-0.5 text-xs font-medium text-brand">
                      {bg ? 'Депозит' : 'Deposit'}
                    </span>}
                  </td>
                </tr>
              })}
            </tbody>
          </table>
          {(history.previous || history.next) && (
            <nav aria-label={title} className="flex items-center justify-between border-t border-line p-4 text-sm">
              <button className={action} disabled={!history.previous} onClick={() => goTo(page - 1)}>{bg ? 'Назад' : 'Previous'}</button>
              <span>{bg ? 'Страница' : 'Page'} {page}</span>
              <button className={action} disabled={!history.next} onClick={() => goTo(page + 1)}>{bg ? 'Напред' : 'Next'}</button>
            </nav>
          )}
        </>
      )}
    </section>
  )
}
