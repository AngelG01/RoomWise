export function redirectToAccount() {
  window.location.replace('/account/')
}

export const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api/v1/').replace(/\/+$/, '')

export async function postAuth(action: 'login' | 'register' | 'logout' | 'password-reset' | 'password-reset/confirm', data: object) {
  return postWithCsrf(`auth/${action}`, data)
}

export async function postWithCsrf(path: string, data: object) {
  return writeWithCsrf(path, 'POST', data)
}

export async function writeWithCsrf(
  path: string, method: 'POST' | 'PATCH' | 'DELETE', data?: object,
  options: { params?: URLSearchParams; signal?: AbortSignal } = {},
) {
  const signal = (timeout: number) => options.signal
    ? AbortSignal.any([options.signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout)
  const csrf = await fetch(`${apiBase}/auth/csrf/`, {
    cache: 'no-store', signal: signal(10000),
  })
  if (!csrf.ok) throw new Error('CSRF request failed')
  const { csrfToken } = await csrf.json()
  if (!csrfToken) throw new Error('Missing CSRF token')
  const query = options.params ? '?' + options.params.toString() : ''
  return fetch(`${apiBase}/${path}/${query}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify(data),
    signal: signal(15000),
  })
}

export type HotelSummary = { id: number; name: string; city: string; time_zone?: string }
export type Account = { email: string; owner: string; hotels: HotelSummary[] }

export async function currentAccount(signal: AbortSignal): Promise<Account | null> {
  const response = await fetch(`${apiBase}/auth/me/`, {
    cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  })
  if (response.status === 403 || response.status === 401) return null
  if (!response.ok) throw new Error('Account request failed')
  const { user, hotels } = await response.json()
  if (typeof user?.email !== 'string' || !user.email) throw new Error('Missing account')
  if (!Array.isArray(hotels) || hotels.some(hotel =>
    !Number.isSafeInteger(hotel?.id) || typeof hotel.name !== 'string' || typeof hotel.city !== 'string'
  )) throw new Error('Invalid hotels')
  const owner = [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.email
  return { email: user.email, owner, hotels }
}
