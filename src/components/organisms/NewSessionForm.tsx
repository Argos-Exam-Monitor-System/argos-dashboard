import { useRef, useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { ResourceError } from '@/components/molecules/ResourceError'
import { SessionField } from '@/components/molecules/SessionField'
import { usePresets } from '@/services/usePresets'
import type { SessionCreated, SessionCreateRequest } from '@/services/sessions'

type Errors = Partial<Record<keyof SessionCreateRequest, string>>
type Problem = {
  detail?: string
  errors?: { field: keyof SessionCreateRequest; message: string }[]
}

export function NewSessionForm({
  create,
}: {
  create: (request: SessionCreateRequest) => Promise<SessionCreated>
}) {
  const presets = usePresets()
  const options = presets.status === 'ready' ? presets.data : []
  const [errors, setErrors] = useState<Errors>({})
  const [failure, setFailure] = useState('')
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(false)
  const submitting = useRef(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    const form = event.currentTarget
    const data = new FormData(form)
    const read = (name: keyof SessionCreateRequest) => String(data.get(name) ?? '').trim()
    const title = read('title')
    const class_group = read('class_group')
    const description = read('description')
    const deadline = new Date(read('deadline'))
    const preset_id = read('preset_id')
    const invalid: Errors = {}
    if (!title || title.length > 200) invalid.title = 'Informe um título de até 200 caracteres.'
    if (!class_group || class_group.length > 100)
      invalid.class_group = 'Informe uma turma de até 100 caracteres.'
    if (Number.isNaN(deadline.getTime())) invalid.deadline = 'Informe a data e a hora-limite.'
    if (!options.some((option) => option.id === preset_id))
      invalid.preset_id = 'Selecione um preset disponível.'
    setErrors(invalid)
    setFailure('')
    setCode('')
    const first = Object.keys(invalid)[0]
    if (first) {
      const field = form.elements.namedItem(first)
      if (field instanceof HTMLElement) field.focus()
      return
    }

    submitting.current = true
    setPending(true)
    try {
      const created = await create({
        title,
        class_group,
        ...(description && { description }),
        deadline: deadline.toISOString(),
        preset_id,
      })
      form.reset()
      setCode(created.code)
    } catch (error) {
      const problem = isAxiosError<Problem>(error) ? error.response?.data : undefined
      setFailure(problem?.detail || 'Não foi possível criar a sessão. Tente novamente.')
      if (Array.isArray(problem?.errors))
        setErrors(Object.fromEntries(problem.errors.map(({ field, message }) => [field, message])))
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  return (
    <section className="session-card" aria-labelledby="new-session">
      <h2 id="new-session">Nova sessão</h2>
      <form noValidate onSubmit={submit}>
        <fieldset disabled={pending}>
          <SessionField name="title" label="Título da avaliação" error={errors.title}>
            {(props) => (
              <input
                {...props}
                required
                maxLength={200}
                placeholder="Ex.: Prova 2 · Estruturas de Dados"
              />
            )}
          </SessionField>
          <div className="session-field-row">
            <SessionField name="class_group" label="Turma" error={errors.class_group}>
              {(props) => <input {...props} required maxLength={100} placeholder="Ex.: INF-3A" />}
            </SessionField>
            <SessionField name="deadline" label="Horário-limite" error={errors.deadline}>
              {(props) => <input {...props} required type="datetime-local" />}
            </SessionField>
          </div>
          <SessionField name="description" label="Descrição (opcional)" error={errors.description}>
            {(props) => <textarea {...props} rows={2} />}
          </SessionField>
          <SessionField name="preset_id" label="Preset" error={errors.preset_id}>
            {(props) => (
              <select {...props} required defaultValue="" disabled={!options.length}>
                <option value="">Selecione um preset</option>
                {options.map((option) => (
                  <option value={option.id} key={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            )}
          </SessionField>
          {presets.status === 'loading' && (
            <EstadoConsulta estado="carregando" mensagem="Carregando presets…" />
          )}
          {presets.status === 'error' && (
            <ResourceError message="Não foi possível carregar os presets." retry={presets.reload} />
          )}
          {presets.status === 'ready' && !options.length && (
            <EstadoConsulta estado="vazio" mensagem="Nenhum preset disponível." />
          )}
          {failure && <EstadoConsulta estado="erro" mensagem={failure} />}
          <button type="submit" className="login-action" disabled={pending || !options.length}>
            {pending ? 'Criando sessão…' : 'Criar sessão e gerar código'}
          </button>
        </fieldset>
      </form>
      {code && (
        <p role="status" className="creation-success">
          Sessão criada. Código de ingresso: <strong>{code}</strong>
        </p>
      )}
    </section>
  )
}
