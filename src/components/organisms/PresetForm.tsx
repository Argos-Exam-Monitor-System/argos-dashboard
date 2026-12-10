import { isAxiosError } from 'axios'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { CatalogRecognition } from '@/components/molecules/CatalogRecognition'
import { ResourceError } from '@/components/molecules/ResourceError'
import { useSessionClaims } from '@/features/auth/session'
import {
  copyNameFor,
  loadCatalog,
  presetNameLength,
  sameName,
  savePreset,
  type FreeItem,
  type Preset,
} from '@/services/presets'
import { useResource } from '@/services/useResource'

type Props = {
  original?: Preset
  onCancel: () => void
  onSave: (preset: Preset, copied: boolean) => void
}

export function PresetForm({ original, onCancel, onSave }: Props) {
  const headingId = useId()
  const nameId = useId()
  const nameErrorId = useId()
  const claims = useSessionClaims()
  const copying = Boolean(original && !original.owned)
  const title = original
    ? `${copying ? 'Criar cópia de' : 'Editar preset'} ${original.name}`
    : 'Novo preset'
  const submitLabel = copying ? 'Criar cópia' : original ? 'Salvar alterações' : 'Criar preset'
  const [nameError, setNameError] = useState('')
  const catalog = useResource(loadCatalog)
  const [selected, setSelected] = useState(
    () => new Set(original?.items.flatMap((item) => item.catalog_item?.id ?? [])),
  )
  const [freeItems, setFreeItems] = useState<{ key: string; item: FreeItem }[]>(
    () =>
      original?.items.flatMap(({ id, free_item }) =>
        free_item ? [{ key: id, item: free_item }] : [],
      ) ?? [],
  )
  const [failure, setFailure] = useState('')
  const [pending, setPending] = useState(false)
  const submitting = useRef(false)
  const nameInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    nameInput.current?.focus()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || catalog.status !== 'ready') return
    const name = String(new FormData(event.currentTarget).get('preset_name') ?? '').trim()
    const free = freeItems.map(({ item }) => ({ ...item, value: item.value.trim() }))
    if (copying && original && sameName(name, original.name)) {
      setNameError(copyNameMessage)
      setFailure('')
      nameInput.current?.focus()
      return
    }
    setNameError('')
    if (!name || free.some(({ value }) => !value)) {
      setFailure('Preencha o nome do preset e o valor dos itens livres adicionados.')
      return
    }
    setFailure('')
    submitting.current = true
    setPending(true)
    try {
      const result = await savePreset(
        {
          name,
          items: [
            ...Array.from(selected, (id) => ({ catalog_item_id: id })),
            ...free.map((free_item) => ({ free_item })),
          ],
        },
        original,
      )
      onSave(result.preset, result.copied)
    } catch (error) {
      const problem = isAxiosError<{
        detail?: string
        errors?: { field?: string; message: string }[]
      }>(error)
        ? error.response?.data
        : undefined
      const errors = Array.isArray(problem?.errors) ? problem.errors : []
      const nameProblem = errors.find(({ field }) => field === 'name')
      if (nameProblem) {
        setNameError(capitalize(nameProblem.message))
        nameInput.current?.focus()
      }
      const fieldMessages = errors
        .filter(({ field }) => field !== 'name')
        .map(({ message }) => message)
        .join(' ')
      if (nameProblem && !fieldMessages) return
      setFailure(
        fieldMessages || problem?.detail || 'Não foi possível salvar o preset. Tente novamente.',
      )
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  return (
    <section className="session-card preset-editor" aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      {original && copying && (
        <p className="t17-notice">
          {original.author_type === 'system'
            ? 'Ao salvar, você cria uma cópia deste preset do sistema e o original fica preservado.'
            : `Este preset é de ${original.author?.name ?? 'outro professor'}. Ao salvar, você cria uma cópia em seu nome e o original fica preservado.`}{' '}
          Dê à cópia um nome diferente do original.
        </p>
      )}
      <form onSubmit={submit}>
        <fieldset disabled={pending}>
          <div className="session-field">
            <label htmlFor={nameId}>Nome do preset</label>
            <input
              id={nameId}
              ref={nameInput}
              name="preset_name"
              required
              maxLength={presetNameLength}
              defaultValue={
                original && copying
                  ? copyNameFor(claims?.name || claims?.preferred_username, original.name)
                  : original?.name
              }
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? nameErrorId : undefined}
            />
            {nameError && (
              <span id={nameErrorId} role="alert">
                {nameError}
              </span>
            )}
          </div>
          <fieldset className="preset-items">
            <legend>Itens do catálogo</legend>
            {catalog.status === 'loading' && (
              <EstadoConsulta estado="carregando" mensagem="Carregando catálogo…" />
            )}
            {catalog.status === 'error' && (
              <ResourceError
                message="Não foi possível carregar o catálogo."
                retry={catalog.reload}
              />
            )}
            {catalog.status === 'ready' &&
              (catalog.data.length ? (
                <ul className="bare-list preset-catalog-options">
                  {catalog.data.map((item) => (
                    <li key={item.id}>
                      <label>
                        <input
                          type="checkbox"
                          checked={selected.has(item.id)}
                          onChange={({ currentTarget: { checked } }) =>
                            setSelected((previous) => {
                              const next = new Set(previous)
                              if (checked) next.add(item.id)
                              else next.delete(item.id)
                              return next
                            })
                          }
                        />{' '}
                        {item.name}
                      </label>
                      <CatalogRecognition item={item} />
                    </li>
                  ))}
                </ul>
              ) : (
                <EstadoConsulta estado="vazio" mensagem="Nenhum item no catálogo." />
              ))}
          </fieldset>
          <fieldset className="preset-items">
            <legend>Itens livres</legend>
            {freeItems.map(({ key, item }, index) => (
              <div key={key} className="session-field-row">
                <label className="session-field">
                  Tipo do item {index + 1}
                  <select
                    value={item.type}
                    onChange={({ currentTarget: { value } }) =>
                      setFreeItems((items) =>
                        items.map((entry) =>
                          entry.key === key
                            ? { ...entry, item: { ...entry.item, type: value as FreeItem['type'] } }
                            : entry,
                        ),
                      )
                    }
                  >
                    <option value="program">Programa</option>
                    <option value="domain_url">Domínio ou URL</option>
                  </select>
                </label>
                <label className="session-field">
                  Valor do item {index + 1}
                  <input
                    value={item.value}
                    required
                    maxLength={255}
                    onChange={({ currentTarget: { value } }) =>
                      setFreeItems((items) =>
                        items.map((entry) =>
                          entry.key === key ? { ...entry, item: { ...entry.item, value } } : entry,
                        ),
                      )
                    }
                  />
                </label>
                <button
                  type="button"
                  className="t17-secondary"
                  onClick={() =>
                    setFreeItems((items) => items.filter((entry) => entry.key !== key))
                  }
                >
                  Remover item {index + 1}
                </button>
              </div>
            ))}
            <button
              type="button"
              className="t17-secondary"
              onClick={() =>
                setFreeItems((items) => [
                  ...items,
                  { key: crypto.randomUUID(), item: { type: 'program', value: '' } },
                ])
              }
            >
              Adicionar item livre
            </button>
          </fieldset>
          {failure && <EstadoConsulta estado="erro" mensagem={failure} />}
          <div className="t17-actions">
            <button
              type="submit"
              className="login-action"
              disabled={pending || catalog.status !== 'ready'}
            >
              {pending ? 'Salvando…' : submitLabel}
            </button>
            <button type="button" className="t17-secondary" onClick={onCancel}>
              Cancelar
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  )
}

const copyNameMessage = 'Altere o nome para criar a sua cópia.'

function capitalize(message: string) {
  const text = message.endsWith('.') ? message : `${message}.`
  return text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)
}
