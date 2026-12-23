import { BedDouble, LogIn, LogOut, Plus } from 'lucide-react'
import type { Language } from './language'

type Props = {
  language: Language
  addRoomHref: string
  bookingHref: string
  onStayAction: (action: 'check-in' | 'check-out') => void
}

export default function DashboardActions({ language, addRoomHref, bookingHref, onStayAction }: Props) {
  const bg = language === 'bg'
  return (
    <div role="group" aria-label={bg ? 'Бързи действия' : 'Quick actions'}
      className="w-full sm:w-auto">
      <div className="grid grid-cols-2 gap-2 text-sm font-[550] sm:flex [&_svg]:stroke-[1.6]">
        <button type="button" onClick={() => onStayAction('check-in')} aria-haspopup="dialog"
          className="flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-control border border-line bg-surface px-2 py-2 text-[#214840] hover:bg-highlight sm:px-3">
          <LogIn size={17} aria-hidden="true" />{bg ? 'Настаняване' : 'Check in'}
        </button>
        <button type="button" onClick={() => onStayAction('check-out')} aria-haspopup="dialog"
          className="flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-control border border-line bg-surface px-2 py-2 text-[#214840] hover:bg-highlight sm:px-3">
          <LogOut size={17} aria-hidden="true" />{bg ? 'Напускане' : 'Check out'}
        </button>
        <a href={addRoomHref}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-control border border-line bg-surface px-2 py-2 text-center text-[#214840] hover:bg-highlight sm:px-3">
          <BedDouble size={18} className="shrink-0" aria-hidden="true" />
          {bg ? 'Добавяне на стая' : 'Add room'}
        </a>
        <a href={bookingHref}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-control bg-brand px-2 py-2 text-center text-white hover:bg-teal-900 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-4">
          <Plus size={18} className="shrink-0" aria-hidden="true" />
          {bg ? 'Нова резервация' : 'New reservation'}
        </a>
      </div>
    </div>
  )
}
