import type { ReactNode } from 'react'
import type { SessionCreateRequest } from '@/services/sessions'

type Props = {
  name: keyof SessionCreateRequest
  label: string
  error?: string
  children: (props: {
    id: string
    name: string
    'aria-invalid': boolean
    'aria-describedby'?: string
  }) => ReactNode
}

export function SessionField({ name, label, error, children }: Props) {
  const id = 'session-' + name
  return (
    <div className="session-field">
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        name,
        'aria-invalid': Boolean(error),
        'aria-describedby': error ? id + '-error' : undefined,
      })}
      {error && (
        <span id={id + '-error'} role="alert">
          {error}
        </span>
      )}
    </div>
  )
}
