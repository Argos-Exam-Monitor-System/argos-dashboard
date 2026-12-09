import { useCallback, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'
import { PeriodFields } from '@/components/molecules/PeriodFields'
import { ResourceError } from '@/components/molecules/ResourceError'
import { ResourcePager } from '@/components/molecules/ResourcePager'
import { sessionUuid } from '@/features/live/api'
import { auditTrailPath } from '@/routes/dashboard'
import { listAudit, type AuditFilters } from '@/services/audit'
import { field, period } from '@/services/filterFields'
import { reportError } from '@/services/reports'
import { useResource } from '@/services/useResource'

const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium' })
const recentDate = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})
const actions = new Map([
  ['participation.requested', 'Ingresso solicitado'],
  ['participation.approved', 'Participação aprovada'],
  ['participation.rejected', 'Participação recusada'],
  ['participation.left', 'Saída voluntária'],
  ['session.ended', 'Sessão finalizada'],
  ['report.requested', 'Relatório solicitado'],
])

function loadRecentAudit(signal: AbortSignal) {
  return listAudit({}, 0, signal, 4)
}

export function AuditPreview({
  people,
  sessions,
}: {
  people: ReadonlyMap<string, string>
  sessions: ReadonlyMap<string, string>
}) {
  const audit = useResource(loadRecentAudit)
  return (
    <section className="coord-audit" aria-labelledby="coord-audit-heading">
      <h2 id="coord-audit-heading">Atividade recente</h2>
      {audit.status === 'loading' && (
        <EstadoConsulta estado="carregando" mensagem="Carregando atividade recente…" />
      )}
      {audit.status === 'error' && (
        <ResourceError
          message={reportError(audit.error, 'Não foi possível carregar a atividade recente.')}
          retry={audit.reload}
        />
      )}
      {audit.status === 'ready' &&
        (audit.data.items.length ? (
          <ol className="coord-audit-timeline">
            {audit.data.items.map((entry) => {
              const actor = entry.user_id && people.get(entry.user_id)
              const sessionTitle = entry.session_id && sessions.get(entry.session_id)
              return (
                <li key={entry.id}>
                  <div className="coord-audit-entry">
                    <strong>{actions.get(entry.action) ?? entry.action}</strong>
                    <time dateTime={entry.occurred_at}>
                      {recentDate.format(new Date(entry.occurred_at))}
                    </time>
                  </div>
                  {(actor || sessionTitle) && (
                    <p>{[actor, sessionTitle].filter(Boolean).join(' · ')}</p>
                  )}
                </li>
              )
            })}
          </ol>
        ) : (
          <EstadoConsulta estado="vazio" mensagem="Nenhum registro de auditoria." />
        ))}
      <Link className="workflow-link coord-audit-link" to={auditTrailPath}>
        Ver trilha de auditoria completa
        <InterfaceIcon name="next" />
      </Link>
    </section>
  )
}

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
    <section aria-labelledby="audit-records">
      <form
        className="t30-filter-card"
        onSubmit={filter}
        aria-labelledby="audit-filters"
        onReset={() => {
          setQuery({ page: 0, filters: {} })
          setValidation('')
        }}
      >
        <h2 id="audit-filters">Filtros da auditoria</h2>
        <div className="t30-filter-grid">
          <div className="session-field">
            <label htmlFor="audit-session">ID da sessão</label>
            <input id="audit-session" name="session_id" />
          </div>
          <div className="session-field">
            <label htmlFor="audit-user">ID do usuário</label>
            <input id="audit-user" name="user_id" />
          </div>
          <div className="session-field">
            <label htmlFor="audit-action">Ação</label>
            <input
              id="audit-action"
              name="action"
              maxLength={80}
              placeholder="Ex.: report.requested"
            />
          </div>
        </div>
        <PeriodFields
          label="Período da ação"
          hint="O intervalo inclui a data e a hora de início e de fim."
        />
        {validation && <p role="alert">{validation}</p>}
        <div className="t30-filter-actions">
          <button type="reset" className="t17-secondary">
            Limpar filtros
          </button>
          <button className="login-action">Filtrar auditoria</button>
        </div>
      </form>
      <h2 id="audit-records">Registros</h2>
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
                <article className="audit-record">
                  <header>
                    <h3>{actions.get(entry.action) ?? entry.action}</h3>
                    <time dateTime={entry.occurred_at}>
                      {date.format(new Date(entry.occurred_at))}
                    </time>
                  </header>
                  <dl className="audit-record-fields">
                    <div>
                      <dt>Usuário</dt>
                      <dd>
                        {entry.user_id
                          ? (people.get(entry.user_id) ?? entry.user_id)
                          : 'Não informado'}
                      </dd>
                    </div>
                    <div>
                      <dt>Entidade</dt>
                      <dd>
                        {entry.entity}
                        {entry.entity_id && <small>{entry.entity_id}</small>}
                      </dd>
                    </div>
                    {entry.session_id && (
                      <div>
                        <dt>Sessão</dt>
                        <dd>{entry.session_id}</dd>
                      </div>
                    )}
                  </dl>
                  {(actions.has(entry.action) ||
                    (entry.details && Object.keys(entry.details).length > 0)) && (
                    <details>
                      <summary>Detalhes da ação</summary>
                      <dl>
                        {actions.has(entry.action) && (
                          <div>
                            <dt>Código da ação</dt>
                            <dd>{entry.action}</dd>
                          </div>
                        )}
                        {Object.entries(entry.details ?? {}).map(([key, value]) => (
                          <div key={key}>
                            <dt>{key}</dt>
                            <dd>{typeof value === 'string' ? value : JSON.stringify(value)}</dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  )}
                </article>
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
