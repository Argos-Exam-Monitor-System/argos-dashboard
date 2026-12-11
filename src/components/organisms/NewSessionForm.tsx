import { useRef, useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { Link } from 'react-router-dom'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { ResourceError } from '@/components/molecules/ResourceError'
import { SessionField } from '@/components/molecules/SessionField'
import { TimeField } from '@/components/molecules/TimeField'
import { PresetForm } from '@/components/organisms/PresetForm'
import { env } from '@/config/env'
import { waitingRoomPath } from '@/routes/dashboard'
import type { Preset } from '@/services/presets'
import { usePresets } from '@/services/usePresets'
import {
  deadlineFromLocalTime,
  type SessionCreated,
  type SessionCreateRequest,
} from '@/services/sessions'

type Errors = Partial<Record<keyof SessionCreateRequest, string>>
type Problem = {
  detail?: string
  errors?: { field: keyof SessionCreateRequest; message: string }[]
}

const maxDeadlineWindow = 4 * 60 * 60 * 1000

export function NewSessionForm({
  create,
}: {
  create: (request: SessionCreateRequest) => Promise<SessionCreated>
}) {
  const presets = usePresets()
  const [selectedId, setSelectedId] = useState('')
  const [editor, setEditor] = useState<{ original?: Preset }>()
  const [savedPreset, setSavedPreset] = useState<Preset>()
  const [presetMessage, setPresetMessage] = useState('')
  const listedPresets = presets.status === 'ready' ? presets.data.items : []
  const options =
    savedPreset && !listedPresets.some(({ id }) => id === savedPreset.id)
      ? [...listedPresets, savedPreset]
      : listedPresets
  const selectedPreset = options.find((option) => option.id === selectedId)
  const [errors, setErrors] = useState<Errors>({})
  const [failure, setFailure] = useState('')
  const [created, setCreated] = useState<SessionCreated>()
  const [pending, setPending] = useState(false)
  const submitting = useRef(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || editor) return
    const form = event.currentTarget
    const data = new FormData(form)
    const read = (name: keyof SessionCreateRequest) => String(data.get(name) ?? '').trim()
    const title = read('title')
    const class_group = read('class_group')
    const description = read('description')
    const now = Date.now()
    const localTime = read('deadline')
    const deadline = deadlineFromLocalTime(localTime, now)
    const deadlineTime = deadline.getTime()
    const preset_id = read('preset_id')
    const invalid: Errors = {}
    if (!title || title.length > 200) invalid.title = 'Informe um título de até 200 caracteres.'
    if (!class_group || class_group.length > 100)
      invalid.class_group = 'Informe uma turma de até 100 caracteres.'
    if (!localTime) invalid.deadline = 'Informe o horário-limite.'
    else if (Number.isNaN(deadlineTime))
      invalid.deadline = 'Informe um horário válido no formato HH:mm.'
    else if (deadlineTime <= now) invalid.deadline = 'Informe um horário-limite futuro.'
    else if (deadlineTime > now + maxDeadlineWindow)
      invalid.deadline = 'Informe um horário-limite de até quatro horas a partir de agora.'
    if (!options.some((option) => option.id === preset_id))
      invalid.preset_id = 'Selecione um preset disponível.'
    setErrors(invalid)
    setFailure('')
    setCreated(undefined)
    const first = Object.keys(invalid)[0]
    if (first) {
      const field = form.elements.namedItem(first)
      if (field instanceof HTMLElement) field.focus()
      return
    }

    submitting.current = true
    setPending(true)
    try {
      const result = await create({
        title,
        class_group,
        ...(description && { description }),
        deadline: deadline.toISOString(),
        preset_id,
      })
      form.reset()
      setSelectedId('')
      setPresetMessage('')
      setCreated(result)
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
    <>
      <section className="session-card" aria-labelledby="new-session">
        <h2 id="new-session">Nova sessão</h2>
        <form noValidate onSubmit={submit}>
          <fieldset disabled={pending || Boolean(editor)}>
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
                {(props) => <TimeField {...props} required />}
              </SessionField>
            </div>
            <SessionField
              name="description"
              label="Descrição (opcional)"
              error={errors.description}
            >
              {(props) => <textarea {...props} rows={2} />}
            </SessionField>
            <SessionField name="preset_id" label="Preset" error={errors.preset_id}>
              {(props) => (
                <select
                  {...props}
                  required
                  value={selectedId}
                  onChange={(event) => setSelectedId(event.currentTarget.value)}
                  disabled={!options.length}
                >
                  <option value="">Selecione um preset</option>
                  {options.map((option) => (
                    <option value={option.id} key={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              )}
            </SessionField>
            {!env.mockResources && (
              <div className="t17-actions">
                <button type="button" className="t17-secondary" onClick={() => setEditor({})}>
                  Criar preset
                </button>
                <button
                  type="button"
                  className="t17-secondary"
                  disabled={!selectedPreset}
                  onClick={() => setEditor({ original: selectedPreset })}
                >
                  {selectedPreset && !selectedPreset.owned
                    ? 'Criar cópia do preset selecionado'
                    : 'Editar preset selecionado'}
                </button>
              </div>
            )}
            {presetMessage && (
              <p role="status" className="t17-notice">
                {presetMessage}
              </p>
            )}
            {presets.status === 'loading' && (
              <EstadoConsulta estado="carregando" mensagem="Carregando presets…" />
            )}
            {presets.status === 'error' && (
              <ResourceError
                message="Não foi possível carregar os presets."
                retry={presets.reload}
              />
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
        {created?.code && (
          <div className="creation-success">
            <p role="status">
              Sessão criada. Código de ingresso: <strong>{created.code}</strong>
            </p>
            {!env.mockResources && created.id && (
              <Link className="workflow-link session-room-link" to={waitingRoomPath(created.id)}>
                Abrir sala de espera
              </Link>
            )}
          </div>
        )}
      </section>
      {editor && (
        <PresetForm
          original={editor.original}
          onCancel={() => setEditor(undefined)}
          onSave={(preset, copied) => {
            setSavedPreset(preset)
            setSelectedId(preset.id)
            setErrors((previous) => ({ ...previous, preset_id: undefined }))
            setPresetMessage(
              copied ? `Cópia selecionada: ${preset.name}.` : `Preset selecionado: ${preset.name}.`,
            )
            setEditor(undefined)
            presets.reload()
          }}
        />
      )}
    </>
  )
}
