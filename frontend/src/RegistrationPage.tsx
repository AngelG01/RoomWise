import { useState, type FormEvent } from 'react'
import { register, validate, type Errors } from './registration'
import { redirectToAccount } from './auth'
import { ArrowRight } from 'lucide-react'
import PasswordField from './components/PasswordField'
import Button from './components/Button'
import Input from './components/Input'
import LanguageSwitcher from './components/LanguageSwitcher'
import Wordmark from './components/Wordmark'
import { useLanguage, type Language } from './language'

const copy = {
  en: {
    title: 'Create your account',
    intro: 'You’ll be signed in automatically after registration.',
    first: 'First name', last: 'Last name', email: 'Email address',
    password: 'Password', confirm: 'Confirm password',
    hint: 'Use at least 8 characters.',
    show: 'Show', hide: 'Hide',
    submit: 'Create account', existing: 'Already have an account?', signIn: 'Sign in',
    preview: 'Design preview only. Use sample details.',
    registrationNotice: 'Preview only. No account was created.',
    signInNotice: 'Sign-in is not available in this preview.',
  },
  bg: {
    title: 'Създайте своя профил',
    intro: 'След регистрация ще влезете автоматично в профила си.',
    first: 'Име', last: 'Фамилия', email: 'Имейл адрес',
    password: 'Парола', confirm: 'Потвърдете паролата',
    hint: 'Използвайте поне 8 символа.',
    show: 'Покажи', hide: 'Скрий',
    submit: 'Създаване на профил', existing: 'Вече имате профил?', signIn: 'Вход',
    preview: 'Само за преглед. Използвайте примерни данни.',
    registrationNotice: 'Това е преглед. Не е създаден профил.',
    signInNotice: 'Входът все още не е достъпен.',
  },
}

const errorText: Record<string, Record<Language, string>> = {
  required: { en: 'This field is required.', bg: 'Това поле е задължително.' },
  invalid: { en: 'Enter a valid email address.', bg: 'Въведете валиден имейл адрес.' },
  unique: { en: 'This email is already registered.', bg: 'Този имейл вече е регистриран.' },
  mismatch: { en: 'Passwords do not match.', bg: 'Паролите не съвпадат.' },
  password_too_short: { en: copy.en.hint, bg: copy.bg.hint },
  password_too_common: { en: 'Choose a less common password.', bg: 'Изберете по-рядко използвана парола.' },
  password_too_similar: { en: 'Avoid using your name or email.', bg: 'Не използвайте името или имейла си.' },
  password_entirely_numeric: { en: 'Use more than just numbers.', bg: 'Не използвайте само цифри.' },
  max_length: { en: 'This value is too long.', bg: 'Стойността е твърде дълга.' },
  unavailable: { en: 'Could not confirm registration. Please try again.', bg: 'Регистрацията не е потвърдена. Опитайте отново.' },
  fallback: { en: 'Check this value.', bg: 'Проверете въведените данни.' },
}

type Props = { preview?: boolean; onSuccess?: () => void }

export default function RegistrationPage({ preview = false, onSuccess = redirectToAccount }: Props) {
  const { language, changeLanguage } = useLanguage()
  const [notice, setNotice] = useState<'preview' | 'registrationNotice' | 'signInNotice' | null>(preview ? 'preview' : null)
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const text = copy[language]

  function message(field: keyof Errors) {
    const code = errors[field]
    return code ? errorText[code]?.[language] ?? errorText.fallback[language] : undefined
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (preview) return setNotice('registrationNotice')
    if (busy) return
    setNotice(null)
    const form = event.currentTarget
    const values = new FormData(form)
    const data = {
      first_name: String(values.get('first_name')).trim(),
      last_name: String(values.get('last_name')).trim(),
      email: String(values.get('email')).trim(),
      password: String(values.get('password')),
    }
    let issues: Errors | null = validate(data, String(values.get('confirm')))
    if (!Object.keys(issues).length) {
      setErrors({})
      setBusy(true)
      issues = await register(data)
      if (!issues) {
        form.reset()
        onSuccess()
        return
      }
      setBusy(false)
    }
    setErrors(issues)
    const field = form.elements.namedItem(Object.keys(issues)[0])
    if (field instanceof HTMLInputElement) requestAnimationFrame(() => field.focus())
  }

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-6 sm:py-10">
      <div className="mb-4 self-end sm:absolute sm:top-5 sm:right-6">
        <LanguageSwitcher language={language} onChange={changeLanguage} />
      </div>
      <div className="mb-6 flex text-[1.75rem]"><Wordmark /></div>
      <section aria-labelledby="registration-title"
        className="w-full max-w-[30rem] rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-8">
        <h1 id="registration-title" className="type-page">{text.title}</h1>
        <p className="type-body mt-1.5 text-muted">{text.intro}</p>
        <form noValidate onSubmit={submit} onChange={event => {
          if (!(event.target instanceof HTMLInputElement)) return
          const field = event.target.name
          setErrors(previous => ({ ...previous, [field]: undefined, form: undefined,
            ...(field === 'password' && { confirm: undefined }) }))
        }}>
          <fieldset disabled={busy} className="mt-6 grid min-w-0 gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input name="first_name" aria-required="true" label={text.first} error={message('first_name')} autoComplete="given-name" />
              <Input name="last_name" aria-required="true" label={text.last} error={message('last_name')} autoComplete="family-name" />
            </div>
            <Input name="email" aria-required="true" label={text.email} error={message('email')} type="email" autoComplete="email" placeholder="name@example.com" />
            <PasswordField text={text} error={message('password')} />
            <PasswordField text={text} confirm error={message('confirm')} />
            {errors.form && <p role="alert" className="type-body text-red-700">{message('form')}</p>}
            <Button loading={busy} type="submit" className="mt-2">
              {text.submit} <ArrowRight size={17} aria-hidden="true" />
            </Button>
          </fieldset>
        </form>
        <p className="type-body mt-5 text-center text-slate-600">
          {text.existing}{' '}
          {preview ? <button type="button" onClick={() => setNotice('signInNotice')}
            className="cursor-pointer rounded-sm font-semibold text-brand hover:underline focus-visible:outline-brand">
            {text.signIn}
          </button> : <a className="font-semibold text-brand hover:underline" href="/login/">{text.signIn}</a>}
        </p>
      </section>
      {notice && <p role="status" className="type-caption mt-4 text-center text-slate-600">{text[notice]}</p>}
    </main>
  )
}
