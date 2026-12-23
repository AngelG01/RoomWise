import { useState } from 'react'
import BalanceDialog from './BalanceDialog'
import { ArrowLeft, CalendarDays, Coins, DoorOpen, ReceiptText } from 'lucide-react'
import type { Language } from './language'
import useDashboard from './useDashboard'
import PaymentHistory from './PaymentHistory'
import OutstandingBalances from './OutstandingBalances'

type Props = { hotelId: string; language: Language; onSignedOut: () => void; dashboardHref: string; timeZone?: string }

export default function PaymentsPage({ hotelId, language, onSignedOut, dashboardHref, timeZone }: Props) {
  const bg = language === 'bg'
  const { data, loading, failed, refresh } = useDashboard(hotelId, onSignedOut)
  const [selected, setSelected] = useState<{ bookingId: number; transactionKey?: string } | null>(null)
  function openReservation(bookingId: number, transactionKey?: string) {
    setSaved(null)
    setSelected({ bookingId, transactionKey })
  }
  const [paymentRevision, setPaymentRevision] = useState(0)
  const [saved, setSaved] = useState<number | null>(null)
  function refreshPayments() {
    refresh()
    setPaymentRevision(value => value + 1)
  }
  const stats = data?.statistics
  const money = new Intl.NumberFormat(bg ? 'bg-BG' : 'en-IE', {
    style: 'currency', currency: stats?.currency ?? 'EUR',
  })
  const cards = [
    {
      title: bg ? 'Нетно днес' : 'Net received today',
      detail: bg ? 'След върнатите суми' : 'After refunds',
      amount: stats?.net_received_today, icon: Coins, tone: 'bg-highlight text-brand',
    },
    {
      title: bg ? 'Нетно този месец' : 'Net received this month',
      detail: bg ? 'От началото на месеца' : 'Month to date',
      amount: stats?.received_this_month, icon: CalendarDays, tone: 'bg-highlight text-brand',
    },
    {
      title: bg ? 'Общо за плащане' : 'Outstanding',
      detail: bg ? 'Включва и бъдещи потвърдени престои' : 'Includes future confirmed stays',
      amount: stats?.outstanding, icon: ReceiptText, tone: 'bg-amber-50 text-amber-800',
    },
    {
      title: bg ? 'Неплатени след напускане' : 'Unpaid after checkout',
      detail: bg ? 'Част от общата сума за плащане' : 'Included in outstanding',
      amount: stats?.unpaid_after_checkout, icon: DoorOpen, tone: 'bg-rose-50 text-rose-800',
    },
  ]
  const invalid = !loading && cards.some(({ amount }) => !amount || !Number.isFinite(Number(amount)))

  return (
    <section className="space-y-5 py-5 sm:space-y-7 sm:py-[30px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="hotel-page-title">{bg ? 'Плащания' : 'Payments'}</h1>
        <a className="flex items-center gap-2 text-sm font-semibold text-brand hover:underline" href={dashboardHref}>
          <ArrowLeft size={16} aria-hidden="true" />
          {bg ? 'Към таблото' : 'Back to dashboard'}
        </a>
      </div>
      {failed || invalid ? (
        <div role="alert" className="rounded-panel border border-line bg-surface p-5">
          {bg ? 'Неуспешно зареждане на плащанията.' : 'Could not load payment totals.'}
          <button onClick={refresh} className="ml-3 cursor-pointer font-semibold text-brand hover:underline">
            {bg ? 'Опитайте отново' : 'Try again'}
          </button>
        </div>
      ) : (
        <dl aria-busy={loading} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {cards.map(({ title, detail, amount, icon: Icon, tone }) => (
            <div key={title} className="row-span-3 grid min-w-0 grid-rows-subgrid gap-2 rounded-panel border border-line bg-surface p-3 shadow-panel sm:p-5">
              <dt className="flex flex-col gap-2 text-sm font-semibold sm:flex-row sm:items-center">
                <Icon className={`size-8 shrink-0 rounded-full p-1.5 ${tone}`} aria-hidden="true" />
                {title}
              </dt>
              <dd className="wrap-anywhere text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
                {loading ? <span className="block h-7 w-3/4 rounded bg-highlight motion-safe:animate-pulse" /> : money.format(Number(amount))}
              </dd>
              <dd className="text-sm text-muted">{detail}</dd>
            </div>
          ))}
        </dl>
      )}
      {saved && <p role="status" className="rounded-xl bg-highlight px-4 py-3 text-sm font-medium text-brand">
        {bg ? 'Записано плащане по резервация' : 'Payment recorded for reservation'} #{saved}
      </p>}
      <OutstandingBalances hotelId={hotelId} language={language} onSignedOut={onSignedOut}
        paymentRevision={paymentRevision} onOpen={openReservation} />
      <PaymentHistory hotelId={hotelId} language={language} onSignedOut={onSignedOut}
        paymentRevision={paymentRevision} onOpen={openReservation} />
      {selected && <BalanceDialog hotelId={hotelId} {...selected} timeZone={timeZone ?? data?.time_zone}
        language={language} onSignedOut={onSignedOut} onClose={() => setSelected(null)} onRefresh={refreshPayments}
        onSaved={() => { setSaved(selected.bookingId); setSelected(null); refreshPayments() }} />}
    </section>
  )
}
