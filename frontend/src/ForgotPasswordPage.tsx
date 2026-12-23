import { useState } from 'react'
import { ArrowLeft, ArrowRight, MailCheck } from 'lucide-react'
import { postAuth } from './auth'
import Button from './components/Button'
import Input from './components/Input'
import LanguageSwitcher from './components/LanguageSwitcher'
import Wordmark from './components/Wordmark'
import { useLanguage } from './language'

const copy = {
  en: {
    failed: 'Something went wrong. Please try again.',
    limited: 'Too many attempts. Please try again later.',
    title: 'Forgot your password?',
    intro: 'Enter the email address you use for RoomWise to get a password reset link.',
    email: 'Email address',
    invalid: 'Enter a valid email address.',
    send: 'Send reset link',
    sent: 'Check your email',
    details: 'If an account matches that address, you’ll receive a link to reset your password. The link expires in one hour.',
    change: 'Use a different email',
    back: 'Back to sign in',
    preview: 'Design preview only. No email will be sent.',
  },
  bg: {
    failed: 'Възникна грешка. Опитайте отново.',
    limited: 'Твърде много опити. Опитайте отново по-късно.',
    title: 'Забравена парола?',
    intro: 'Въведете имейл адреса си за RoomWise, за да получите връзка за смяна на паролата.',
    email: 'Имейл адрес',
    invalid: 'Въведете валиден имейл адрес.',
    send: 'Изпращане на връзка',
    sent: 'Проверете пощата си',
    details: 'Ако има профил с този адрес, ще получите връзка за смяна на паролата. Връзката е валидна един час.',
    change: 'Използвайте друг имейл',
    back: 'Обратно към входа',
    preview: 'Само за преглед. Няма да бъде изпратен имейл.',
  },
}

export default function ForgotPasswordPage({ preview = false }: { preview?: boolean }) {
  const { language, changeLanguage } = useLanguage()
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<'failed' | 'limited' | null>(null)
  const [invalid, setInvalid] = useState(false)
  const [busy, setBusy] = useState(false)
  const text = copy[language]

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-6 sm:py-20">
      <div className="mb-4 self-end sm:absolute sm:top-5 sm:right-6">
        <LanguageSwitcher language={language} onChange={changeLanguage} />
      </div>
      <div className="mb-6 flex text-[1.75rem]"><Wordmark /></div>
      <section aria-labelledby="recovery-title"
        className="w-full max-w-[30rem] rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-8">
        {sent && (
          <div className="mb-4 grid size-12 place-items-center rounded-full bg-highlight text-brand">
            <MailCheck aria-hidden="true" />
          </div>
        )}
        <div aria-live="polite">
          <h1 id="recovery-title" className="type-page">{sent ? text.sent : text.title}</h1>
          <p className="type-body mt-2 text-muted">{sent ? text.details : text.intro}</p>
        </div>
        {sent ? (
          <Button className="mt-6 w-full" variant="secondary" onClick={() => setSent(false)}>
            {text.change}
          </Button>
        ) : (
          <form className="mt-6 grid gap-5" noValidate onSubmit={async event => {
            event.preventDefault()
            if (busy) return
            setError(null)
            const input = event.currentTarget.querySelector('input')!
            if (!input.value.trim() || !input.validity.valid) {
              setInvalid(true)
              input.focus()
              return
            }
            if (preview) return setSent(true)
            setBusy(true)
            try {
              const response = await postAuth('password-reset', { email: input.value.trim(), language })
              if (response.status === 202) setSent(true)
              else if (response.status === 400) setInvalid(true)
              else setError(response.status === 429 ? 'limited' : 'failed')
            } catch {
              setError('failed')
            } finally {
              setBusy(false)
            }
          }}>
            <Input disabled={busy} type="email" label={text.email} placeholder="name@example.com" autoComplete="off"
              aria-required="true" error={invalid ? text.invalid : undefined} onChange={() => setInvalid(false)} />
            {error && <p role="alert" className="type-body text-red-700">{text[error]}</p>}
            <Button loading={busy} type="submit">{text.send} <ArrowRight size={17} aria-hidden="true" /></Button>
          </form>
        )}
        <a className="mx-auto mt-5 flex w-fit items-center gap-2 rounded-sm text-sm font-semibold text-brand hover:underline focus-visible:outline-brand"
          href={preview ? '/design/login/' : '/login/'}>
          <ArrowLeft size={16} aria-hidden="true" />{text.back}
        </a>
      </section>
      {preview && <p className="type-caption mt-4 text-center text-slate-600">{text.preview}</p>}
    </main>
  )
}
