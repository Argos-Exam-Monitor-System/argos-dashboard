import { isAxiosError } from 'axios'
import { useState, type FormEvent } from 'react'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'
import { CatalogRecognition } from '@/components/molecules/CatalogRecognition'
import { PageHeading } from '@/components/molecules/PageHeading'
import { ResourceError } from '@/components/molecules/ResourceError'
import { ResourcePager } from '@/components/molecules/ResourcePager'
import { PresetForm } from '@/components/organisms/PresetForm'
import { env } from '@/config/env'
import { field } from '@/services/filterFields'
import {
  deletePreset,
  loadCatalog,
  presetNameLength,
  type CatalogItem,
  type Preset,
  type PresetFilters,
} from '@/services/presets'
import { usePresets } from '@/services/usePresets'
import { useResource } from '@/services/useResource'

const pageSize = 10

const authorOptions: Record<NonNullable<PresetFilters['author']>, string> = {
  mine: 'Meus presets',
  system: 'Do sistema',
  others: 'De outros professores',
}

function Catalog() {
  const catalog = useResource(loadCatalog)
  return (
    <section className="session-card" aria-labelledby="catalog-heading">
      <h2 id="catalog-heading">Catálogo</h2>
      {catalog.status === 'loading' && (
        <EstadoConsulta estado="carregando" mensagem="Carregando catálogo…" />
      )}
      {catalog.status === 'error' && (
        <ResourceError message="Não foi possível carregar o catálogo." retry={catalog.reload} />
      )}
      {catalog.status === 'ready' &&
        (catalog.data.length ? (
          <ul className="bare-list t17-list preset-catalog-options">
            {catalog.data.map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong>
                <CatalogRecognition item={item} />
              </li>
            ))}
          </ul>
        ) : (
          <EstadoConsulta estado="vazio" mensagem="Nenhum item no catálogo." />
        ))}
    </section>
  )
}

function PresetFilterForm({
  filters,
  catalog,
  onFilter,
}: {
  filters: PresetFilters
  catalog: CatalogItem[]
  onFilter: (filters: PresetFilters) => void
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    onFilter({
      q: field(data, 'q'),
      author: field(data, 'author') as PresetFilters['author'],
      catalog_item_id: field(data, 'catalog_item_id'),
    })
  }

  return (
    <form
      className="preset-filter"
      aria-label="Filtros dos presets"
      onSubmit={submit}
      onReset={() => onFilter({})}
    >
      <div className="preset-filter-grid">
        <div className="session-field">
          <label htmlFor="preset-filter-q">Buscar por nome</label>
          <input
            id="preset-filter-q"
            name="q"
            type="search"
            maxLength={presetNameLength}
            defaultValue={filters.q}
            placeholder="Ex.: sem IA"
          />
        </div>
        <div className="session-field">
          <label htmlFor="preset-filter-author">Autor</label>
          <select id="preset-filter-author" name="author" defaultValue={filters.author ?? ''}>
            <option value="">Todos os autores</option>
            {Object.entries(authorOptions).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {catalog.length > 0 && (
          <div className="session-field">
            <label htmlFor="preset-filter-item">Contém o item</label>
            <select
              id="preset-filter-item"
              name="catalog_item_id"
              defaultValue={filters.catalog_item_id ?? ''}
            >
              <option value="">Qualquer item</option>
              {catalog.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <div className="t17-actions">
        <button className="login-action">Filtrar presets</button>
        <button type="reset" className="t17-secondary">
          Limpar filtros
        </button>
      </div>
    </form>
  )
}

function deletionFailure(error: unknown) {
  const status = isAxiosError(error) ? error.response?.status : undefined
  if (status === 404) return 'Este preset já foi excluído.'
  if (status === 403) return 'Somente o autor pode excluir o preset.'
  return 'Não foi possível excluir o preset. Tente novamente.'
}

export function PresetsPage() {
  const [query, setQuery] = useState<{ page: number; filters: PresetFilters }>({
    page: 0,
    filters: {},
  })
  const presets = usePresets(query.filters, query.page, pageSize)
  const catalog = useResource(loadCatalog)
  const [editor, setEditor] = useState<{ original?: Preset }>()
  const [confirmation, setConfirmation] = useState('')
  const [deleting, setDeleting] = useState<{ preset: Preset; pending: boolean; error?: string }>()
  const filtered = Object.values(query.filters).some(Boolean)

  async function confirmDeletion(preset: Preset) {
    setDeleting({ preset, pending: true })
    try {
      await deletePreset(preset.id)
      setDeleting(undefined)
      setConfirmation(`Preset excluído: ${preset.name}.`)
      const lastOnPage = presets.status === 'ready' && presets.data.items.length === 1
      if (lastOnPage && query.page > 0) setQuery({ ...query, page: query.page - 1 })
      else presets.reload()
    } catch (error) {
      setDeleting({ preset, pending: false, error: deletionFailure(error) })
    }
  }

  return (
    <>
      <PageHeading title="Presets" subtitle="Prepare as regras de bloqueio para suas sessões." />
      <div className="container sessions-content t17-content">
        {env.mockResources && (
          <p className="t17-notice t17-full">
            Presets de demonstração. Catálogo, edição e exclusão estão disponíveis no modo API.
          </p>
        )}
        {confirmation && (
          <p role="status" className="creation-success t17-full">
            {confirmation}
          </p>
        )}
        <section className="session-card" aria-labelledby="presets-heading">
          <div className="t17-section-heading">
            <h2 id="presets-heading">
              Presets disponíveis
              <span className="t17-muted preset-count" role="status">
                {presets.status === 'ready' &&
                  ` · ${presets.data.total_items} ${presets.data.total_items === 1 ? 'encontrado' : 'encontrados'}`}
              </span>
            </h2>
            {!env.mockResources && (
              <button
                className="login-action"
                type="button"
                disabled={Boolean(editor)}
                onClick={() => setEditor({})}
              >
                Novo preset
              </button>
            )}
          </div>
          <PresetFilterForm
            filters={query.filters}
            catalog={!env.mockResources && catalog.status === 'ready' ? catalog.data : []}
            onFilter={(filters) => {
              setQuery({ page: 0, filters })
              setDeleting(undefined)
            }}
          />
          {presets.status === 'loading' && (
            <EstadoConsulta estado="carregando" mensagem="Carregando presets…" />
          )}
          {presets.status === 'error' && (
            <ResourceError message="Não foi possível carregar os presets." retry={presets.reload} />
          )}
          {presets.status === 'ready' && (
            <>
              {presets.data.items.length ? (
                <ul className="bare-list t17-list">
                  {presets.data.items.map((preset) => (
                    <li key={preset.id}>
                      <div className="t17-section-heading">
                        <div>
                          <strong>{preset.name}</strong>
                          <div className="t17-muted">
                            {preset.author_type === 'system'
                              ? 'Sistema'
                              : preset.owned
                                ? 'Você'
                                : (preset.author?.name ?? 'Autor indisponível')}
                          </div>
                        </div>
                        {!env.mockResources && (
                          <div className="t17-actions">
                            <button
                              type="button"
                              className="t17-secondary t17-icon"
                              disabled={Boolean(editor) || Boolean(deleting?.pending)}
                              aria-label={
                                preset.owned
                                  ? `Editar preset ${preset.name}`
                                  : `Criar cópia do preset ${preset.name}`
                              }
                              title={preset.owned ? 'Editar preset' : 'Criar cópia'}
                              onClick={() => {
                                setDeleting(undefined)
                                setEditor({ original: preset })
                              }}
                            >
                              <InterfaceIcon name={preset.owned ? 'edit' : 'copy'} />
                            </button>
                            {preset.owned && (
                              <button
                                type="button"
                                className="t17-secondary t17-danger t17-icon"
                                disabled={Boolean(editor) || Boolean(deleting?.pending)}
                                aria-label={`Excluir ${preset.name}`}
                                title="Excluir"
                                onClick={() => setDeleting({ preset, pending: false })}
                              >
                                <InterfaceIcon name="trash" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      {deleting?.preset.id === preset.id && (
                        <div
                          className="preset-delete-confirmation"
                          role="alertdialog"
                          aria-labelledby={`delete-${preset.id}`}
                        >
                          <p id={`delete-${preset.id}`}>
                            Excluir <strong>{preset.name}</strong>? Ele deixa de aparecer para novas
                            sessões. As sessões que já o usaram não mudam.
                          </p>
                          {deleting.error && (
                            <EstadoConsulta estado="erro" mensagem={deleting.error} />
                          )}
                          <div className="t17-actions">
                            <button
                              type="button"
                              className="t17-secondary"
                              disabled={deleting.pending}
                              onClick={() => setDeleting(undefined)}
                            >
                              Manter preset
                            </button>
                            <button
                              type="button"
                              className="t17-secondary t17-danger"
                              disabled={deleting.pending}
                              onClick={() => void confirmDeletion(preset)}
                            >
                              {deleting.pending ? 'Excluindo…' : 'Confirmar exclusão'}
                            </button>
                          </div>
                        </div>
                      )}
                      {preset.items.length > 0 && (
                        <details className="recognition preset-items-preview">
                          <summary>Ver itens de {preset.name}</summary>
                          <ul className="preset-item-summary">
                            {preset.items.map((item) => (
                              <li key={item.id}>
                                {item.catalog_item?.name ?? item.free_item?.value}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <EstadoConsulta
                  estado="vazio"
                  mensagem={
                    filtered
                      ? 'Nenhum preset encontrado com esses filtros.'
                      : 'Nenhum preset disponível.'
                  }
                />
              )}
              <ResourcePager
                page={query.page}
                total={presets.data.total_pages}
                onPage={(page) => {
                  setQuery({ ...query, page })
                  setDeleting(undefined)
                }}
                label="Paginação dos presets"
                className="preset-pager"
              />
            </>
          )}
        </section>
        {editor ? (
          <PresetForm
            original={editor.original}
            onCancel={() => setEditor(undefined)}
            onSave={(saved, copied) => {
              setConfirmation(
                copied ? `Cópia criada: ${saved.name}.` : `Preset salvo: ${saved.name}.`,
              )
              setEditor(undefined)
              presets.reload()
            }}
          />
        ) : (
          !env.mockResources && <Catalog />
        )}
      </div>
    </>
  )
}
