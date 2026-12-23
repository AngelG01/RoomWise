import StatusBadge, { type Status } from './components/StatusBadge'

const groups: Record<string, Status[]> = {
  Reservations: ['pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled'],
  Housekeeping: ['clean', 'dirty', 'cleaning', 'out_of_service'],
  Payments: ['unpaid', 'deposit', 'partially_paid', 'fully_paid'],
}

export default function BadgePreview() {
  return (
    <section id="badges" aria-labelledby="badge-heading" className="mb-6 scroll-mt-6 rounded-panel border border-line bg-surface px-5 pt-5 shadow-panel sm:px-6">
      <h2 className="type-section" id="badge-heading">Status badges</h2>
      <div className="divide-y divide-line">
        {Object.entries(groups).map(([group, values]) => (
          <div key={group} className="grid items-start gap-3 py-5 lg:grid-cols-[9rem_1fr]">
            <h3 className="type-card">{group}</h3>
            <div className="grid gap-3">
              {(['en', 'bg'] as const).map(language => (
                <div key={language} className="grid grid-cols-[2rem_1fr] items-baseline gap-2">
                  <span className="type-caption text-muted uppercase">{language}</span>
                  <div className="flex flex-wrap gap-2">
                    {values.map(status => (
                      <StatusBadge key={status} status={status} language={language} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
