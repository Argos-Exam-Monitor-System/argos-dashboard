import { useRef, type ComponentProps } from 'react'
import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'

type Props = Pick<
  ComponentProps<'input'>,
  'name' | 'aria-invalid' | 'aria-describedby' | 'defaultValue' | 'disabled' | 'required'
> & { id: string }

const timeOptions = (count: number) =>
  Array.from({ length: count }, (_, index) => String(index).padStart(2, '0'))
const hours = timeOptions(24)
const minutes = timeOptions(60)

export function TimeField(props: Props) {
  const input = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const hour = useRef<HTMLSelectElement>(null)
  const minute = useRef<HTMLSelectElement>(null)
  const headingId = `${props.id}-time-heading`

  function open() {
    const [h, m] = input.current?.value.trim().split(':') ?? []
    const now = new Date(Date.now())
    if (hour.current) hour.current.value = hours.includes(h) ? h : hours[now.getHours()]
    if (minute.current) minute.current.value = minutes.includes(m) ? m : minutes[now.getMinutes()]
    dialog.current?.showModal()
  }

  function apply(value: string) {
    if (input.current) input.current.value = value
    dialog.current?.close()
  }

  return (
    <div className="date-field-control time-field-control">
      <input {...props} ref={input} type="text" placeholder="HH:mm" autoComplete="off" />
      <button
        type="button"
        className="calendar-trigger"
        aria-label="Selecionar horário"
        aria-haspopup="dialog"
        disabled={props.disabled}
        onClick={open}
      >
        <InterfaceIcon name="clock" />
      </button>
      <dialog className="calendar-dialog time-dialog" ref={dialog} aria-labelledby={headingId}>
        <h3 id={headingId}>Selecionar horário</h3>
        <div className="calendar-time">
          <label className="session-field">
            Hora
            <select ref={hour} size={5} defaultValue="00" disabled={props.disabled}>
              {hours.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="session-field">
            Minuto
            <select ref={minute} size={5} defaultValue="00" disabled={props.disabled}>
              {minutes.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="t17-actions calendar-actions">
          <button type="button" className="t17-secondary" onClick={() => dialog.current?.close()}>
            Cancelar
          </button>
          <button
            type="button"
            className="t17-secondary"
            disabled={props.disabled}
            onClick={() => apply('')}
          >
            Limpar
          </button>
          <button
            type="button"
            className="login-action"
            disabled={props.disabled}
            onClick={() => {
              if (hour.current && minute.current)
                apply(`${hour.current.value}:${minute.current.value}`)
            }}
          >
            Aplicar horário
          </button>
        </div>
      </dialog>
    </div>
  )
}
