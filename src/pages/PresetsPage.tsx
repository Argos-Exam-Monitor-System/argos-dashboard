import { useState } from 'react'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { CatalogRecognition } from '@/components/molecules/CatalogRecognition'
import { PageHeading } from '@/components/molecules/PageHeading'
import { ResourceError } from '@/components/molecules/ResourceError'
import { PresetForm } from '@/components/organisms/PresetForm'
import { env } from '@/config/env'
import { loadCatalog, type Preset } from '@/services/presets'
import { usePresets } from '@/services/usePresets'
import { useResource } from '@/services/useResource'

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

export function PresetsPage() {
  const presets = usePresets()
  const [editor, setEditor] = useState<{ original?: Preset }>()
  const [confirmation, setConfirmation] = useState('')

  return (
    <>
      <PageHeading title="Presets" subtitle="Prepare as regras de bloqueio para suas sessões." />
      <div className="container sessions-content t17-content">
        {env.mockResources && (
          <p className="t17-notice t17-full">
            Presets de demonstração. Catálogo e edição estão disponíveis no modo API.
          </p>
        )}
        {confirmation && (
          <p role="status" className="creation-success t17-full">
            {confirmation}
          </p>
        )}
        <section className="session-card" aria-labelledby="presets-heading">
          <div className="t17-section-heading">
            <h2 id="presets-heading">Presets disponíveis</h2>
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
          {presets.status === 'loading' && (
            <EstadoConsulta estado="carregando" mensagem="Carregando presets…" />
          )}
          {presets.status === 'error' && (
            <ResourceError message="Não foi possível carregar os presets." retry={presets.reload} />
          )}
          {presets.status === 'ready' &&
            (presets.data.length ? (
              <ul className="bare-list t17-list">
                {presets.data.map((preset) => (
                  <li key={preset.id}>
                    <div className="t17-section-heading">
                      <div>
                        <strong>{preset.name}</strong>
                        <div className="t17-muted">
                          {preset.author_type === 'system'
                            ? 'Sistema'
                            : (preset.author?.name ?? 'Autor indisponível')}
                        </div>
                      </div>
                      {!env.mockResources && (
                        <button
                          type="button"
                          className="t17-secondary"
                          disabled={Boolean(editor)}
                          aria-label={`Editar ${preset.name}`}
                          onClick={() => setEditor({ original: preset })}
                        >
                          Editar
                        </button>
                      )}
                    </div>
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
              <EstadoConsulta estado="vazio" mensagem="Nenhum preset disponível." />
            ))}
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
