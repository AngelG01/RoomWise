import { useEffect, useRef, useState } from 'react'
import {
  BedDouble, Brush, CalendarDays, DoorClosed, CreditCard,
  House, Menu, Settings, X,
} from 'lucide-react'
import type { Language } from '../language'
import Wordmark from './Wordmark'

export const sections = [
  { id: 'dashboard', icon: House, en: 'Dashboard', bg: 'Табло' },
  { id: 'calendar', icon: CalendarDays, en: 'Calendar', bg: 'Календар' },
  { id: 'reservations', icon: BedDouble, en: 'Reservations', bg: 'Резервации' },
  { id: 'rooms', icon: DoorClosed, en: 'Rooms', bg: 'Стаи' },
  { id: 'housekeeping', icon: Brush, en: 'Housekeeping', bg: 'Почистване' },
  { id: 'payments', icon: CreditCard, en: 'Payments', bg: 'Плащания' },
  { id: 'settings', icon: Settings, en: 'Settings', bg: 'Настройки' },
] as const

type Props = {
  language: Language
  active: typeof sections[number]['id']
  hrefFor?: (id: string) => string
}

export default function Sidebar({ language, active, hrefFor }: Props) {
  const drawer = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const navigation = language === 'bg' ? 'Навигация' : 'Navigation'

  useEffect(() => {
    if (!open) return
    const desktop = window.matchMedia('(min-width: 64rem)')
    const closeOnDesktop = () => {
      if (desktop.matches) drawer.current?.close()
    }
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [open])

  function panel(mobile: boolean) {
    return (
      <nav aria-label={navigation} className="flex h-full flex-col overflow-y-auto bg-surface px-3 pb-4">
        <div className="flex min-h-20 items-center justify-between px-3 text-[1.625rem]">
          <Wordmark />
          {mobile && (
            <button type="button" aria-label={language === 'bg' ? 'Затвори менюто' : 'Close menu'}
              onClick={() => drawer.current?.close()} className="grid size-11 cursor-pointer place-items-center rounded-control hover:bg-workspace">
              <X size={20} aria-hidden="true" />
            </button>
          )}
        </div>
        <ul className="flex grow flex-col gap-1 pt-3">
          {sections.map(({ id, icon: Icon, ...label }) => (
            <li key={id} className={id === 'settings' ? 'mt-auto border-t border-line pt-3' : ''}>
              <a href={hrefFor ? hrefFor(id) : `#${id}`} aria-current={active === id ? 'page' : undefined}
                onClick={() => mobile && drawer.current?.close()}
                className={`flex min-h-12 items-center gap-3 rounded-xl px-4 text-base focus-visible:outline-2 focus-visible:outline-brand motion-safe:transition-colors ${active === id
                  ? 'bg-highlight font-semibold text-teal-900'
                  : 'font-medium hover:bg-workspace hover:text-brand'}`}>
                <Icon size={21} strokeWidth={1.75} aria-hidden="true" />
                {label[language]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    )
  }

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-line lg:block">
        {panel(false)}
      </aside>
      <button type="button" aria-label={language === 'bg' ? 'Отвори менюто' : 'Open menu'}
        aria-expanded={open} aria-haspopup="dialog"
        onClick={() => { drawer.current?.showModal(); setOpen(true) }}
        className="fixed left-4 top-1.5 z-40 grid size-11 cursor-pointer place-items-center rounded-control hover:bg-workspace focus-visible:outline-brand lg:hidden">
        <Menu size={22} aria-hidden="true" />
      </button>
      <dialog ref={drawer} aria-label={navigation} onClose={() => setOpen(false)}
        onClick={event => { if (event.target === event.currentTarget) drawer.current?.close() }}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-72 max-w-[95vw] bg-surface text-ink shadow-overlay backdrop:bg-ink/35">
        {panel(true)}
      </dialog>
    </>
  )
}
