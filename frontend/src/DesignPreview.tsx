import { useEffect, useState } from 'react'
import Button from './components/Button'
import InputPreview from './InputPreview'
import SelectPreview from './SelectPreview'
import BadgePreview from './BadgePreview'

const examples = [
  ['primary', 'New reservation'],
  ['secondary', 'Check in'],
  ['danger', 'Cancel reservation'],
  ['ghost', 'View details'],
] as const

function ButtonPreview() {
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    if (!busy) return
    const timer = window.setTimeout(() => setBusy(null), 1500)
    return () => window.clearTimeout(timer)
  }, [busy])

  return (
    <section id="buttons" className="mb-6 scroll-mt-6 rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-6">
      <h2 className="type-section">Buttons</h2>
      <p className="type-body mt-1 text-muted">
        Select an example to preview loading. No reservations will change.
      </p>
      <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {examples.map(([variant, label]) => (
          <div key={variant} className="grid gap-3">
            <h3 className="type-card capitalize">{variant}</h3>
            <Button variant={variant} loading={busy === variant} onClick={() => setBusy(variant)}>
              {label}
            </Button>
            <Button variant={variant} disabled>Disabled</Button>
          </div>
        ))}
      </div>
    </section>
  )
}

const colors = [
  ['Deep teal', 'brand'], ['Teal', 'accent'], ['Mint', 'highlight'],
  ['Dark slate', 'ink'], ['Slate', 'muted'], ['Border', 'line'],
  ['Workspace', 'workspace'], ['White', 'surface'],
]

const samples = [
  ['Page · 28', 'type-page', 'Dashboard', 'Табло'],
  ['Section · 20', 'type-section', 'Today’s stays', 'Престои днес'],
  ['Card · 16', 'type-card', 'Available rooms', 'Свободни стаи'],
  ['Body · 14', 'type-body', 'Room 204 is ready.', 'Стая 204 е готова.'],
  ['Caption · 13', 'type-caption', 'Updated 5 min ago', 'Обновено преди 5 мин'],
  ['Statistic · 30', 'type-stat', '€1,280.00', '1 280,00 €'],
]

export default function DesignPreview() {
  const [theme] = useState(() => getComputedStyle(document.documentElement))

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="type-card text-brand">RoomWise</p>
          <h1 className="type-page mt-1">Design preview</h1>
        </div>
        <a href="/" className="type-body rounded-control border border-line bg-surface px-4 py-2 text-brand hover:bg-highlight">
          Check connection →
        </a>
      </header>
      <a href="/design/add-room/" className="mb-6 mr-3 inline-flex rounded-control bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-teal-900">
        Preview add room →
      </a>
      <a href="/design/room-types/" className="mb-6 mr-3 inline-flex rounded-control bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-teal-900">
        Preview room types →
      </a>
      <a href="/design/hotel-setup/" className="mb-6 mr-3 inline-flex rounded-control bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-teal-900">
        Preview hotel setup →
      </a>
      <a href="/design/reset-password/" className="mb-6 mr-3 inline-flex rounded-control bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-teal-900">
        Preview new password →
      </a>
      <a href="/design/login/" className="mb-6 mr-3 inline-flex rounded-control bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-teal-900">
        Preview sign-in →
      </a>
      <a href="/design/register/" className="mb-6 mr-3 inline-flex rounded-control bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-teal-900">
        Preview registration →
      </a>
      <a href="/design/sidebar/" className="mb-6 inline-flex rounded-control bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-teal-900">
        Preview sidebar →
      </a>
      <a href="/design/layout/" className="mb-6 inline-flex rounded-control px-4 py-3 text-sm font-semibold text-brand hover:bg-highlight">
        Compare screen sizes →
      </a>
      <BadgePreview />
      <SelectPreview />
      <InputPreview />
      <ButtonPreview />
      <section className="rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-6">
        <h2 className="type-section">Color palette</h2>
        <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
          {colors.map(([name, token]) => {
            const hex = theme.getPropertyValue(`--color-${token}`).trim()
            return (
              <li key={token}>
                <div className="h-16 rounded-control ring-1 ring-ink/10 ring-inset" style={{ backgroundColor: hex }} />
                <p className="mt-2 text-sm font-medium">{name}</p>
                <p className="type-caption text-muted uppercase">{hex}</p>
              </li>
            )
          })}
        </ul>
      </section>
      <section aria-labelledby="type-heading" className="mt-6 rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-6">
        <h2 id="type-heading" className="type-section">Typography · Inter</h2>
        <div className="mt-4 divide-y divide-line">
          {samples.map(([label, style, english, bulgarian]) => (
            <div key={style} className="grid items-center gap-2 py-4 md:grid-cols-[9rem_1fr_1fr]">
              <span className="type-caption text-muted">{label} px</span>
              <p lang="en" className={style}>{english}</p>
              <p lang="bg" className={style}>{bulgarian}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="mt-6 grid gap-6 sm:grid-cols-2">
        <div className="rounded-panel border border-line bg-surface p-6 shadow-panel">
          <h2 className="type-section">Spacing</h2>
          <div className="mt-5 flex items-end gap-4">
            {[4, 8, 12, 16, 24, 32].map(size => (
              <div key={size} className="type-caption text-center">
                <div className="mb-2 w-5 rounded-t bg-accent" style={{ height: `calc(var(--spacing) * ${size / 4})` }} />
                {size}
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-panel border border-line bg-surface p-6 shadow-panel">
          <h2 className="type-section">Corners & shadows</h2>
          <div className="type-caption mt-5 flex flex-wrap gap-4">
            <span className="rounded-control border border-line p-3 shadow-panel">Control · 8 px</span>
            <span className="rounded-panel border border-line p-3 shadow-overlay">Overlay · 12 px</span>
          </div>
        </div>
      </section>
    </main>
  )
}
