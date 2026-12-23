import { useState } from 'react'
import { postWithCsrf, type HotelSummary } from './auth'
import { ArrowRight, Hotel } from 'lucide-react'
import Button from './components/Button'
import Input from './components/Input'
import LanguageSwitcher from './components/LanguageSwitcher'
import Select from './components/Select'
import Wordmark from './components/Wordmark'
import { useLanguage, type Language } from './language'

const copy = {
  en: {
    title: 'Welcome to RoomWise',
    add: 'Add another hotel', cancel: 'Cancel',
    addIntro: 'Enter the new hotel’s details. You can switch between hotels from your account.',
    intro: 'Set up your first hotel. You can add rooms later.',
    name: 'Hotel name', example: 'Hotel Rila', city: 'City (optional)', sofia: 'Sofia',
    zone: 'Time zone', currency: 'Currency', submit: 'Create hotel',
    required: 'Enter your hotel name.',
    logout: 'Sign out',
    invalid: 'Check the hotel details and try again.',
    failed: 'Could not confirm creation. Reload to check your account before trying again.',
    preview: 'Design preview only. Nothing will be saved.',
    valid: 'Your details look good. No hotel was created in this preview.',
    zones: ['Sofia', 'Athens', 'Berlin', 'London'],
    currencies: ['Euro', 'US dollar', 'British pound'],
  },
  bg: {
    title: 'Добре дошли в RoomWise',
    add: 'Добавяне на друг хотел', cancel: 'Отказ',
    addIntro: 'Въведете данните за новия хотел. Можете да сменяте хотелите от профила си.',
    intro: 'Добавете първия си хотел. Можете да въведете стаите по-късно.',
    name: 'Име на хотела', example: 'Хотел Рила', city: 'Град (по избор)', sofia: 'София',
    zone: 'Часова зона', currency: 'Валута', submit: 'Създаване на хотел',
    required: 'Въведете името на хотела.',
    logout: 'Изход',
    invalid: 'Проверете данните за хотела и опитайте отново.',
    failed: 'Създаването не е потвърдено. Презаредете страницата, преди да опитате отново.',
    preview: 'Само за преглед. Данните няма да бъдат запазени.',
    valid: 'Данните са валидни. В този преглед не се създава хотел.',
    zones: ['София', 'Атина', 'Берлин', 'Лондон'],
    currencies: ['Евро', 'Щатски долар', 'Британска лира'],
  },
}

type Props = { preview: true } | {
  preview?: false
  onCreated: (hotel: HotelSummary, language: Language) => void
  onExpired: () => void
  onSignOut: () => void
  onCancel?: (language: Language) => void
}

export default function HotelSetupPage(props: Props) {
  const { language, changeLanguage } = useLanguage()
  const text = copy[language]
  const [status, setStatus] = useState<'preview' | 'required' | 'valid' | 'invalid' | 'failed' | 'saving'>('preview')
  const busy = status === 'saving'
  const cancel = props.preview ? undefined : props.onCancel

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-6 sm:py-16">
      <div className="mb-4 self-end sm:absolute sm:top-5 sm:right-6">
        <LanguageSwitcher language={language} onChange={changeLanguage} />
      </div>
      <div className="mb-6 flex text-[1.75rem]"><Wordmark /></div>
      <section aria-labelledby="setup-title"
        className="w-full max-w-[34rem] rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-8">
        <div className="mb-4 grid size-12 place-items-center rounded-control bg-highlight text-brand">
          <Hotel aria-hidden="true" />
        </div>
        <h1 id="setup-title" className="type-page">{cancel ? text.add : text.title}</h1>
        <p className="type-body mt-2 text-muted">{cancel ? text.addIntro : text.intro}</p>
        <form className="mt-6" noValidate onChange={() => setStatus('preview')}
          onSubmit={async event => {
            event.preventDefault()
            if (busy) return
            const name = event.currentTarget.elements.namedItem('name') as HTMLInputElement
            if (!name.value.trim()) {
              setStatus('required')
              name.focus()
              return
            }
            if (props.preview) return setStatus('valid')
            const data = Object.fromEntries(new FormData(event.currentTarget))
            setStatus('saving')
            try {
              const response = await postWithCsrf('hotels', data)
              if (response.status === 403 || response.status === 401) return props.onExpired()
              if (response.status === 400) return setStatus('invalid')
              if (response.status !== 201) return setStatus('failed')
              const hotel = await response.json()
              if (!hotel?.id || !hotel.name) return setStatus('failed')
              props.onCreated(hotel, language)
            } catch {
              setStatus('failed')
            }
          }}>
          <fieldset disabled={busy} className="grid min-w-0 gap-5">
          <Input name="name" label={text.name} placeholder={text.example} maxLength={150}
            autoComplete="organization" required error={status === 'required' ? text.required : undefined} />
          <Input name="city" label={text.city} placeholder={text.sofia} maxLength={100} autoComplete="address-level2" />
          <div className="grid gap-5 sm:grid-cols-2">
            <Select name="time_zone" label={text.zone} defaultValue="Europe/Sofia"
              options={copy.en.zones.map((city, i) => ({ value: 'Europe/' + city, label: text.zones[i] }))} />
            <Select name="currency" label={text.currency} defaultValue="EUR"
              options={['EUR', 'USD', 'GBP'].map((value, i) => ({ value, label: value + ' · ' + text.currencies[i] }))} />
          </div>
          {(status === 'invalid' || status === 'failed') && (
            <p role="alert" className="type-body text-red-700">{text[status]}</p>
          )}
          <Button loading={busy} type="submit" className="mt-1">{text.submit} <ArrowRight size={17} aria-hidden="true" /></Button>
          </fieldset>
        </form>
      </section>
      {props.preview ? <p role="status" className="type-caption mt-4 text-center text-slate-600">
        {status === 'valid' ? text.valid : text.preview}
      </p> : cancel ? (
        <Button className="mt-3" variant="ghost" disabled={busy} onClick={() => cancel(language)}>{text.cancel}</Button>
      ) : (
        <Button className="mt-3" variant="ghost" disabled={busy} onClick={props.onSignOut}>{text.logout}</Button>
      )}
    </main>
  )
}
