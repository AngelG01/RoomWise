import { messages, type Language } from '../language'

type Props = {
  compact?: boolean
  language: Language
  onChange: (language: Language) => void
}

export default function LanguageSwitcher({ language, onChange, compact = false }: Props) {
  return (
    <label className={`relative inline-flex min-h-11 items-center gap-2 rounded-control bg-surface text-sm font-medium transition-colors hover:bg-highlight focus-within:ring-2 focus-within:ring-brand focus-within:ring-offset-2 ${compact ? 'px-1' : 'border border-line px-3 shadow-panel'}`}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="1.7">
        <circle cx="12" cy="12" r="9.5" />
        <ellipse cx="12" cy="12" rx="4" ry="9.5" />
        <path d="M2.5 12h19" />
      </svg>
      <span aria-hidden="true">{language.toUpperCase()}</span>
      <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 fill-none stroke-current" strokeWidth="1.6">
        <path d="m3 6 5 5 5-5" />
      </svg>
      <select
        aria-label={messages[language].language}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
        value={language}
        onChange={event => onChange(event.target.value === 'bg' ? 'bg' : 'en')}
      >
        <option value="en" lang="en">English</option>
        <option value="bg" lang="bg">Български</option>
      </select>
    </label>
  )
}
