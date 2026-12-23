import { useState } from 'react'

const sizes = [
  { name: 'Desktop', width: 1440, height: 900 },
  { name: 'Tablet', width: 768, height: 1024 },
  { name: 'Phone', width: 390, height: 844 },
]

function Frame({ name, width, height }: typeof sizes[number]) {
  const [result, setResult] = useState('Checking…')
  return (
    <section className="min-w-0">
      <h2 className="type-card">{name} · {width} × {height}</h2>
      <p className="type-caption mb-3 text-muted">{result}</p>
      <div className="@container overflow-hidden rounded-panel border border-line bg-surface shadow-panel"
        style={{ aspectRatio: width / height }}>
        <iframe
          title={name}
          src="/design/sidebar/"
          width={width}
          height={height}
          style={{ transformOrigin: 'top left', transform: `scale(calc(100cqw / ${width}px))` }}
          onLoad={async event => {
            const doc = event.currentTarget.contentDocument
            if (!doc) return
            await doc.fonts.ready
            const root = doc.documentElement
            const header = doc.querySelector('header')
            const nav = doc.querySelector('aside')
            if (!header || !nav) return setResult('Open the layout preview to check')
            const mode = nav.offsetWidth ? 'Sidebar' : 'Drawer'
            const fit = root.scrollWidth > root.clientWidth ? 'Overflow' : 'Fits'
            setResult(`${root.lang.toUpperCase()} · ${mode} · ${fit} · ${header.offsetHeight}px header`)
          }}
        />
      </div>
    </section>
  )
}

export default function LayoutReview() {
  return (
    <main className="mx-auto max-w-[1800px] p-5">
      <h1 className="type-page">Layout review</h1>
      <p className="type-body my-4">Change language in one preview and reload to compare all three.</p>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)_minmax(0,0.65fr)]">
        {sizes.map(size => <Frame key={size.name} {...size} />)}
      </div>
    </main>
  )
}
