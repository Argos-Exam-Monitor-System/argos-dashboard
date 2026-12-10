import { useId } from 'react'
import { DateTimeField } from '@/components/molecules/DateTimeField'

export function PeriodFields({ label, hint }: { label: string; hint?: string }) {
  const id = useId()
  return (
    <fieldset className="t30-period" aria-describedby={hint ? `${id}-help` : undefined}>
      <legend>{label}</legend>
      {hint && <p id={`${id}-help`}>{hint}</p>}
      <div className="t30-period-fields">
        <div className="session-field">
          <label htmlFor={`${id}-from`}>Início</label>
          <DateTimeField
            id={`${id}-from`}
            name="from"
            title="Escolher início do período"
            triggerLabel="Abrir calendário do início"
          />
        </div>
        <div className="session-field">
          <label htmlFor={`${id}-to`}>Fim</label>
          <DateTimeField
            id={`${id}-to`}
            name="to"
            title="Escolher fim do período"
            triggerLabel="Abrir calendário do fim"
          />
        </div>
      </div>
    </fieldset>
  )
}
