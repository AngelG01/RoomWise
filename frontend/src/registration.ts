import { postAuth } from './auth'

const fields = ['first_name', 'last_name', 'email', 'password'] as const
export type Registration = Record<typeof fields[number], string>
export type Errors = Partial<Record<keyof Registration | 'confirm' | 'form', string>>

export function validate(data: Registration, confirmation: string): Errors {
  const errors: Errors = {}
  for (const field of fields) {
    if (!data[field].trim()) errors[field] = 'required'
  }
  if (data.email && !/^[^\s@]+@[^\s@]+$/.test(data.email)) errors.email = 'invalid'
  if (!errors.password && Array.from(data.password).length < 8) errors.password = 'password_too_short'
  if (!confirmation) errors.confirm = 'required'
  else if (data.password !== confirmation) errors.confirm = 'mismatch'
  return errors
}

export async function register(data: Registration): Promise<Errors | null> {
  try {
    const response = await postAuth('register', data)
    if (response.status === 201) return null
    if (response.status === 400) {
      const { errors } = await response.json()
      const result: Errors = {}
      for (const field of fields) {
        const code = errors?.[field]?.[0]?.code
        if (typeof code === 'string') result[field] = code
      }
      if (Object.keys(result).length) return result
    }
    return { form: 'unavailable' }
  } catch {
    return { form: 'unavailable' }
  }
}
