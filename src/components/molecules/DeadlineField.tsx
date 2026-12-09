import { useRef, useState, type ComponentProps } from 'react'
import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'

type Props = Pick<
  ComponentProps<'input'>,
  'id' | 'name' | 'aria-invalid' | 'aria-describedby' | 'defaultValue'
>

const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })
const fullDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' })
const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const timeOptions = (count: number) =>
  Array.from({ length: count }, (_, index) => String(index).padStart(2, '0'))
const hours = timeOptions(24)
const minutes = timeOptions(60)

function localValue(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function DeadlineField(props: Props) {
  return (
    <DateTimeField
      {...props}
      required
      title="Escolher horário-limite"
      triggerLabel="Abrir calendário do horário-limite"
    />
  )
}

export function DateTimeField({
  title,
  triggerLabel,
  required,
  ...props
}: Props & { title: string; triggerLabel: string; required?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [selected, setSelected] = useState<Date>()
  const [month, setMonth] = useState<Date>()
  const [time, setTime] = useState('')
  const headingId = `${props.id}-calendar-heading`

  function open() {
    const date = input.current?.value
      ? new Date(input.current.value)
      : new Date(Date.now() + (required ? 3_600_000 : 0))
    setSelected(date)
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1))
    setTime(localValue(date).slice(11))
    dialog.current?.showModal()
  }

  function changeMonth(offset: number) {
    if (month) setMonth(new Date(month.getFullYear(), month.getMonth() + offset, 1))
  }

  function apply() {
    if (input.current && selected && time) {
      input.current.value = `${localValue(selected).slice(0, 10)}T${time}`
      dialog.current?.close()
    }
  }

  const year = month?.getFullYear() ?? 0
  const monthIndex = month?.getMonth() ?? 0
  const days = month ? new Date(year, monthIndex + 1, 0).getDate() : 0

  return (
    <>
      <div className="date-field-control">
        <input {...props} ref={input} required={required} type="datetime-local" />
        <button
          type="button"
          className="calendar-trigger"
          aria-label={triggerLabel}
          aria-haspopup="dialog"
          onClick={open}
        >
          <InterfaceIcon name="calendar" />
        </button>
      </div>
      <dialog className="calendar-dialog" ref={dialog} aria-labelledby={headingId}>
        <h3 id={headingId}>{title}</h3>
        {month && selected && (
          <>
            <div className="calendar-navigation">
              <button
                type="button"
                className="calendar-nav-button"
                aria-label="Mês anterior"
                onClick={() => changeMonth(-1)}
              >
                <InterfaceIcon name="previous" />
              </button>
              <strong aria-live="polite">{monthName.format(month)}</strong>
              <button
                type="button"
                className="calendar-nav-button"
                aria-label="Próximo mês"
                onClick={() => changeMonth(1)}
              >
                <InterfaceIcon name="next" />
              </button>
            </div>
            <div className="calendar-grid" role="group" aria-label="Dias do mês">
              {weekdays.map((day) => (
                <span key={day} aria-hidden="true">
                  {day}
                </span>
              ))}
              {Array.from({ length: days }, (_, index) => {
                const date = new Date(year, monthIndex, index + 1)
                const checked = date.toDateString() === selected.toDateString()
                return (
                  <button
                    type="button"
                    key={index}
                    aria-label={fullDate.format(date)}
                    aria-pressed={checked}
                    style={index === 0 ? { gridColumnStart: month.getDay() + 1 } : undefined}
                    onClick={() => setSelected(date)}
                  >
                    {index + 1}
                  </button>
                )
              })}
            </div>
            <div className="calendar-time" role="group" aria-label="Horário">
              <label className="session-field">
                Hora
                <select
                  value={time.slice(0, 2)}
                  onChange={(event) => setTime(`${event.currentTarget.value}:${time.slice(3)}`)}
                >
                  {hours.map((hour) => (
                    <option key={hour}>{hour}</option>
                  ))}
                </select>
              </label>
              <label className="session-field">
                Minutos
                <select
                  value={time.slice(3)}
                  onChange={(event) => setTime(`${time.slice(0, 2)}:${event.currentTarget.value}`)}
                >
                  {minutes.map((minute) => (
                    <option key={minute}>{minute}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="t17-actions calendar-actions">
              <button
                type="button"
                className="t17-secondary"
                onClick={() => dialog.current?.close()}
              >
                Fechar
              </button>
              <button type="button" className="login-action" disabled={!time} onClick={apply}>
                Usar data e hora
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  )
}
