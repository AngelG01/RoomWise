import { Building2, Check, ChevronDown, Plus } from 'lucide-react'
import { useId, useRef } from 'react'
import type { Language } from '../language'

export type Hotel = { id: string; name: string; city: string }

export function hotelLabel(hotel: Hotel, hotels: Hotel[]) {
  const duplicate = hotels.some(item =>
    item.id !== hotel.id && item.name === hotel.name && item.city === hotel.city)
  return [hotel.name, hotel.city, duplicate && '#' + hotel.id].filter(Boolean).join(' · ')
}

type Props = {
  hotel: Hotel
  hotels: Hotel[]
  language: Language
  open: boolean
  onOpen: (open: boolean) => void
  onChange: (id: string) => void
  addHref?: string
}

export default function HotelSwitcher({ hotel, hotels, language, open, onOpen, onChange, addHref }: Props) {
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()
  const label = hotelLabel(hotel, hotels)
  const title = language === 'bg' ? 'Смяна на хотел' : 'Switch hotel'

  function close() {
    onOpen(false)
    trigger.current?.focus()
  }

  return (
    <div className="relative min-w-0" onKeyDown={event => {
      if (event.key === 'Escape' && open) return close()
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      onOpen(true)
      const items = panel.current!.querySelectorAll<HTMLElement>('button, a')
      const index = Array.from(items).indexOf(document.activeElement as HTMLElement)
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
        : event.key === 'ArrowDown' ? (index + 1) % items.length : index <= 0 ? items.length - 1 : index - 1
      requestAnimationFrame(() => items[next]?.focus())
    }}>
      <button ref={trigger} type="button" aria-label={title + ': ' + label} aria-expanded={open}
        aria-controls={id} onClick={() => onOpen(!open)}
        className="flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-control px-2 font-semibold hover:bg-workspace focus-visible:outline-brand aria-expanded:bg-highlight aria-expanded:text-brand">
        <Building2 size={21} className="shrink-0 text-brand" aria-hidden="true" />
        <span className="truncate" title={label}>{label}</span>
        <ChevronDown size={16} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={id} ref={panel} hidden={!open}
        className="absolute left-0 top-full z-20 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-panel border border-line bg-surface p-2 text-sm shadow-overlay">
        <div className="max-h-[45dvh] overflow-y-auto">
          {hotels.map(item => (
            <button key={item.id} type="button" aria-pressed={item.id === hotel.id}
              onClick={() => { close(); onChange(item.id) }}
              className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-control px-3 py-2 text-left font-medium hover:bg-workspace focus-visible:outline-brand focus-visible:-outline-offset-2 aria-pressed:bg-highlight aria-pressed:font-semibold aria-pressed:text-brand">
              <span className="flex-1 break-words">{hotelLabel(item, hotels)}</span>
              {item.id === hotel.id && <Check size={18} aria-hidden="true" />}
            </button>
          ))}
        </div>
        {addHref && <div className="mt-2 border-t border-line pt-2">
          <a href={addHref} className="flex min-h-11 items-center gap-2 rounded-control px-3 font-semibold text-brand hover:bg-workspace focus-visible:outline-brand">
            <Plus size={18} aria-hidden="true" />{language === 'bg' ? 'Добавяне на друг хотел' : 'Add another hotel'}
          </a>
        </div>}
      </div>
    </div>
  )
}
