import type { ComponentPropsWithRef } from 'react'
import Field, { type FieldProps } from './Field'

type InputProps = Omit<ComponentPropsWithRef<'input'>, 'type' | 'children'> & FieldProps & {
  type?: 'text' | 'tel' | 'email' | 'password' | 'number' | 'date' | 'datetime-local'
}

export default function Input({
  label,
  type = 'text',
  id,
  hint,
  error,
  className = '',
  'aria-describedby': description,
  ...props
}: InputProps) {
  return (
    <Field label={label} id={id} hint={hint} error={error} required={props.required} aria-describedby={description}>
      {control => <input {...props} {...control} type={type} className={`${control.className} ${className}`} />}
    </Field>
  )
}
