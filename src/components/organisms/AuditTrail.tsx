import { useCallback, useState, type FormEvent } from 'react'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { PeriodFields } from '@/components/molecules/PeriodFields'
import { ResourceError } from '@/components/molecules/ResourceError'
import { ResourcePager } from '@/components/molecules/ResourcePager'
import { sessionUuid } from '@/features/live/api'
import { listAudit, type AuditFilters } from '@/services/audit'
import { field, period } from '@/services/filterFields'
import { reportError } from '@/services/reports'
import { useResource } from '@/services/useResource'

const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium' })
const actions = new Map([
  ['participation.requested', 'Ingresso solicitado'],
  ['participation.approved', 'Participação aprovada'],
  ['participation.rejected', 'Participação recusada'],
  ['participation.left', 'Saída voluntária'],
  ['session.ended', 'Sessão finalizada'],
  ['report.requested', 'Relatório solicitado'],
])

export function AuditTrail({ people }: { people: ReadonlyMap<string, string> }) {
  const [query, setQuery] = useState<{ page: number; filters: AuditFilters }>({
    page: 0,
    filters: {},
  })
  const [validation, setValidation] = useState('')
  const load = useCallback(
    (signal: AbortSignal) => listAudit(query.filters, query.page, signal),
    [query],
  )
  const audit = useResource(load)

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    try {
      const session_id = field(data, 'session_id')
      const user_id = field(data, 'user_id')
      if ([session_id, user_id].some((value) => value && !sessionUuid.test(value))) {
        throw new Error('Informe identificadores UUID válidos para sessão e usuário.')
      }
      setQuery({
        page: 0,
        filters: { session_id, user_id, action: field(data, 'action'), ...period(data) },
      })
      setValidation('')
    } catch (error) {
      setValidation((error as Error).message)
    }
  }

  return (
    <section className="t17-full t30-panel t30-audit" aria-labelledby="coordination-audit">
      <h2 id="coordination-audit">Trilha de auditoria</h2>
      <form className="t30-filter" onSubmit={filter} aria-label="Filtros da auditoria">
        <label>
          ID da sessão
          <input name="session_id" />
        </label>
        <label>
          ID do usuário
          <input name="user_id" />
        </label>
        <label>
          Ação
          <input name="action" maxLength={80} />
        </label>
        <PeriodFields label="Período da ação, inclusive" />
        <button className="t17-secondary">Filtrar auditoria</button>
      </form>
      {validation && <p role="alert">{validation}</p>}
      {audit.status === 'loading' && (
        <EstadoConsulta estado="carregando" mensagem="Carregando auditoria…" />
      )}
      {audit.status === 'error' && (
        <ResourceError
          message={reportError(audit.error, 'Não foi possível carregar a auditoria.')}
          retry={audit.reload}
        />
      )}
      {audit.status === 'ready' && (
        <>
          {audit.data.items.length === 0 && (
            <EstadoConsulta estado="vazio" mensagem="Nenhum registro encontrado." />
          )}
          <ul className="t30-list t30-audit-list">
            {audit.data.items.map((entry) => (
              <li key={entry.id}>
                <div>
                  <strong>{actions.get(entry.action) ?? entry.action}</strong>
                  {actions.has(entry.action) && (
                    <p className="t17-muted">
                      <small>{entry.action}</small>
                    </p>
                  )}
                  <p>
                    <time dateTime={entry.occurred_at}>
                      {date.format(new Date(entry.occurred_at))}
                    </time>
                  </p>
                  <dl>
                    <dt>Usuário</dt>
                    <dd>
                      {entry.user_id
                        ? (people.get(entry.user_id) ?? entry.user_id)
                        : 'Não informado'}
                    </dd>
                    <dt>Entidade</dt>
                    <dd>
                      {entry.entity}
                      {entry.entity_id && ` · ${entry.entity_id}`}
                    </dd>
                    {entry.session_id && (
                      <>
                        <dt>Sessão</dt>
                        <dd>{entry.session_id}</dd>
                      </>
                    )}
                  </dl>
                  {entry.details && Object.keys(entry.details).length > 0 && (
                    <details>
                      <summary>Detalhes da ação</summary>
                      <dl>
                        {Object.entries(entry.details).map(([key, value]) => (
                          <div key={key}>
                            <dt>{key}</dt>
                            <dd>{typeof value === 'string' ? value : JSON.stringify(value)}</dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <ResourcePager
            page={query.page}
            total={audit.data.total_pages}
            onPage={(page) => setQuery({ ...query, page })}
            label="Paginação da auditoria"
          />
        </>
      )}
    </section>
  )
}
