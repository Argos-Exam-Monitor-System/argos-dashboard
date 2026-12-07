import { isAxiosError } from 'axios'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { CatalogRecognition } from '@/components/molecules/CatalogRecognition'
import { ResourceError } from '@/components/molecules/ResourceError'
import { loadCatalog, savePreset, type FreeItem, type Preset } from '@/services/presets'
import { useResource } from '@/services/useResource'

type Props = {
  original?: Preset
  onCancel: () => void
  onSave: (preset: Preset, copied: boolean) => void
}

export function PresetForm({ original, onCancel, onSave }: Props) {
  const headingId = useId()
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
      const problem = isAxiosError<{ detail?: string; errors?: { message: string }[] }>(error)
        ? error.response?.data
        : undefined
      const fieldMessages = Array.isArray(problem?.errors)
        ? problem.errors.map(({ message }) => message).join(' ')
        : ''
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
      <h2 id={headingId}>{original ? `Editar ${original.name}` : 'Novo preset'}</h2>
      {original && (
        <p className="t17-notice">
          {original.author_type === 'system'
            ? 'Ao salvar, você cria uma cópia deste preset do sistema.'
            : 'Se o preset for de outro professor, salvar cria uma cópia em seu nome e preserva o original.'}
        </p>
      )}
      <form onSubmit={submit}>
        <fieldset disabled={pending}>
          <label className="session-field">
            Nome do preset
            <input
              ref={nameInput}
              name="preset_name"
              required
              maxLength={150}
              defaultValue={original?.name}
            />
          </label>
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
              {pending ? 'Salvando…' : 'Salvar preset'}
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
