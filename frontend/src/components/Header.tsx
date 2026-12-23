import { Bell, ChevronDown, LogOut, Settings } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Language } from '../language'
import LanguageSwitcher from './LanguageSwitcher'

import HotelSwitcher, { hotelLabel, type Hotel } from './HotelSwitcher'

type Props = {
  hotels: Hotel[]
  hotel: Hotel
  onHotelChange: (id: string) => void
  owner: string
  language: Language
  onLanguageChange: (language: Language) => void
  live?: { email: string; onSignOut: () => void; settingsHref: string }
}

const labels = {
  en: {
    profile: 'Owner profile', settings: 'Settings',
    notifications: 'Notifications', notice: 'Notifications are planned for a later release.',
  },
  bg: {
    profile: 'Профил на собственика', settings: 'Настройки',
    notifications: 'Известия', notice: 'Известията ще бъдат налични в следваща версия.',
  },
}

export default function Header({ hotels, hotel, onHotelChange, owner, language, onLanguageChange, live }: Props) {
  const text = labels[language]
  const [panel, setPanel] = useState<'hotels' | 'profile' | 'notifications' | null>(null)
  const picker = useRef<HTMLDivElement>(null)
  const actions = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const initials = owner.split(' ').map(part => part[0]).slice(0, 2).join('')

  useEffect(() => {
    if (!panel) return
    function dismiss(event: Event) {
      const active = panel === 'hotels' ? picker : actions
      if (!active.current?.contains(event.target as Node)) setPanel(null)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [panel])

  return (
    <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-x-2 border-b border-line bg-surface px-4 py-1.5 sm:flex-nowrap sm:pl-20 lg:px-6">
      <div ref={picker} className="order-last w-full min-w-0 sm:order-first sm:w-auto">
        <HotelSwitcher hotels={hotels} hotel={hotel} language={language} open={panel === 'hotels'}
          onOpen={open => setPanel(open ? 'hotels' : null)} onChange={onHotelChange}
          addHref={live ? `?hotel=${hotel.id}&add=1` : '/design/hotel-setup/'} />
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4">
        <LanguageSwitcher language={language} onChange={onLanguageChange} compact />
        <div ref={actions} className="relative flex items-center gap-2"
          onKeyDown={event => {
            if (panel && event.key === 'Escape') {
              setPanel(null)
              trigger.current?.focus()
            }
          }}>
          <button type="button" aria-label={text.notifications} aria-expanded={panel === 'notifications'}
            className="grid size-11 cursor-pointer place-items-center rounded-control hover:bg-workspace focus-visible:outline-brand"
            onClick={event => {
              trigger.current = event.currentTarget
              setPanel(panel === 'notifications' ? null : 'notifications')
            }}>
            <Bell size={21} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <span className="h-6 border-l border-line" aria-hidden="true" />
          <button type="button" aria-label={text.profile} aria-expanded={panel === 'profile'}
            className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-control px-1 hover:bg-workspace focus-visible:outline-brand"
            onClick={event => {
              trigger.current = event.currentTarget
              setPanel(panel === 'profile' ? null : 'profile')
            }}>
            <span className="grid size-9 place-items-center rounded-full bg-highlight text-sm font-semibold text-brand">{initials}</span>
            <span className="hidden max-w-40 truncate text-sm font-semibold md:block">{owner}</span>
            <ChevronDown size={16} className="hidden sm:block" aria-hidden="true" />
          </button>
          {panel && panel !== 'hotels' && (
            <div className="absolute right-0 top-full z-10 mt-2 w-64 max-w-[90vw] rounded-panel border border-line bg-surface p-3 text-sm shadow-overlay">
              {panel === 'profile' ? (
                <>
                  <p className="break-all px-2 py-1 font-semibold">{owner}</p>
                  {live && owner !== live.email && <p className="type-caption break-all px-2 pb-1 text-muted">{live.email}</p>}
                  <p className="type-caption mb-2 px-2 text-muted">{hotelLabel(hotel, hotels)}</p>
                  <a href={live?.settingsHref ?? '#settings'} onClick={() => setPanel(null)}
                    className="flex min-h-11 items-center gap-2 rounded-control px-2 hover:bg-workspace">
                    <Settings size={17} aria-hidden="true" />{text.settings}
                  </a>
                  {live && (
                    <button type="button" onClick={live.onSignOut}
                      className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-control px-2 hover:bg-workspace">
                      <LogOut size={17} aria-hidden="true" />{language === 'bg' ? 'Изход' : 'Sign out'}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <p className="mb-1 font-semibold">{text.notifications}</p>
                  <p className="text-muted">{text.notice}</p>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
