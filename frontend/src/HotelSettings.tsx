import { useState, type FormEvent } from 'react'
import { Building2 } from 'lucide-react'
import { writeWithCsrf, type HotelSummary } from './auth'
import type { Hotel } from './components/HotelSwitcher'
import Button from './components/Button'
import Input from './components/Input'
import type { Language } from './language'

type Props = {
  hotel: Hotel
  language: Language
  onSaved: (hotel: HotelSummary) => void
  onSignedOut: () => void
}

export default function HotelSettings({ hotel, language, onSaved, onSignedOut }: Props) {
  const bg = language === 'bg'
  const [draft, setDraft] = useState<Partial<Pick<Hotel, 'name' | 'city'>>>({})
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'failed' | 'gone'>('idle')
  const name = draft.name ?? hotel.name
  const city = draft.city ?? hotel.city
  const changes = {
    ...(name.trim() !== hotel.name && { name: name.trim() }),
    ...(city.trim() !== hotel.city && { city: city.trim() }),
  }
  const busy = status === 'saving'

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !name.trim() || !Object.keys(changes).length) return
    setStatus('saving')
    try {
      const response = await writeWithCsrf(`hotels/${hotel.id}`, 'PATCH', changes)
      if (response.status === 401 || response.status === 403) return onSignedOut()
      if (response.status === 404) return setStatus('gone')
      if (!response.ok) return setStatus('failed')
      const updated: HotelSummary = await response.json()
      if (String(updated.id) !== hotel.id || typeof updated.name !== 'string' || typeof updated.city !== 'string') {
        return setStatus('failed')
      }
      onSaved(updated)
      setDraft({})
      setStatus('saved')
    } catch {
      setStatus('failed')
    }
  }

  return (
    <form onSubmit={save} onChange={() => setStatus('idle')} className="settings-form min-w-0 rounded-panel border border-line bg-surface p-4 shadow-panel sm:p-6">
      <h2 className="type-section mb-5 flex items-center gap-3">
        <Building2 className="size-8 shrink-0 rounded-full bg-highlight p-1.5 text-brand" strokeWidth={1.6} aria-hidden="true" />
        {bg ? 'Данни за хотела' : 'Hotel details'}
      </h2>
      <fieldset disabled={busy} className="grid min-w-0 gap-5 sm:grid-cols-2">
        <Input label={bg ? 'Име на хотела' : 'Hotel name'} required maxLength={150} value={name}
          autoComplete="organization" onChange={event => setDraft({ ...draft, name: event.target.value })}
          error={!name.trim() ? (bg ? 'Въведете име на хотела.' : 'Enter a hotel name.') : undefined} />
        <Input label={bg ? 'Град (по избор)' : 'City (optional)'} maxLength={100} value={city}
          autoComplete="address-level2" onChange={event => setDraft({ ...draft, city: event.target.value })} />
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4 sm:col-span-2">
          {status === 'saved' && <p role="status" className="mr-auto text-sm font-medium text-brand">
            {bg ? 'Промените са запазени.' : 'Hotel details saved.'}
          </p>}
          {status === 'failed' && <p role="alert" className="mr-auto text-sm text-red-700">
            {bg ? 'Неуспешно запазване. Опитайте отново.' : 'Could not save changes. Please try again.'}
          </p>}
          {status === 'gone' && <p role="alert" className="mr-auto text-sm text-red-700">
            {bg ? 'Този хотел вече не е достъпен.' : 'This hotel is no longer available.'}
          </p>}
          <Button variant="secondary" disabled={!Object.keys(draft).length}
            onClick={() => { setDraft({}); setStatus('idle') }}>{bg ? 'Отказ' : 'Cancel'}</Button>
          <Button type="submit" loading={busy} disabled={!name.trim() || !Object.keys(changes).length}>
            {bg ? 'Запазване' : 'Save changes'}
          </Button>
        </div>
      </fieldset>
    </form>
  )
}
