import { EstadoConsulta } from '@/components/EstadoConsulta'
import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'
import { ResourceError } from '@/components/molecules/ResourceError'
import { historySessionPath, liveSessionPath, waitingRoomPath } from '@/routes/dashboard'
import type { useSessions } from '@/services/useSessions'

const labels = { created: 'Criada', in_progress: 'Em andamento', finished: 'Finalizada' }
const groups = [
  ['in_progress', 'Em andamento'],
  ['created', 'Próximas'],
  ['finished', 'Finalizadas'],
] as const
const day = new Intl.DateTimeFormat('pt-BR', { day: '2-digit' })
const month = new Intl.DateTimeFormat('pt-BR', { month: 'short' })
const fullDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeStyle: 'short' })
const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })

export function SessionList({
  sessions,
  showWaitingRoom,
}: {
  sessions: ReturnType<typeof useSessions>
  showWaitingRoom: boolean
}) {
  if (sessions.status === 'loading')
    return <EstadoConsulta estado="carregando" mensagem="Carregando sessões…" />
  if (sessions.status === 'error')
    return <ResourceError message="Não foi possível carregar as sessões." retry={sessions.reload} />
  const { items, page, total_pages } = sessions.data
  return (
    <>
      {!items.length && (
        <EstadoConsulta estado="vazio" mensagem="Você ainda não tem sessões nesta página." />
      )}
      {groups.map(([status, group]) => {
        const entries = items.filter((item) => item.status === status)
        return (
          entries.length > 0 && (
            <section key={group} aria-label={group}>
              <h2>{group}</h2>
              <ul className="session-list">
                {entries.map((item) => {
                  const deadline = new Date(item.deadline)
                  return (
                    <li key={item.id}>
                      <time
                        dateTime={item.deadline}
                        title={fullDate.format(deadline)}
                        aria-label={fullDate.format(deadline)}
                      >
                        {day.format(deadline)}
                        <small>
                          {month.format(deadline)} · {time.format(deadline)}
                        </small>
                      </time>
                      <div className="session-summary">
                        <strong>{item.title}</strong>
                        <small>{item.class_group}</small>
                      </div>
                      <span className={'session-status ' + item.status}>{labels[item.status]}</span>
                      {item.status === 'finished' && (
                        <Link
                          className="workflow-link session-room-link"
                          to={historySessionPath(item.id)}
                          aria-label={`Consultar histórico de ${item.title}`}
                        >
                          Histórico
                        </Link>
                      )}
                      {item.status === 'in_progress' && (
                        <Link
                          className="workflow-link session-room-link session-live-link"
                          aria-label={`Acompanhar ao vivo: ${item.title}`}
                          to={liveSessionPath(item.id)}
                        >
                          Ao vivo
                        </Link>
                      )}
                      {showWaitingRoom && item.status === 'created' && (
                        <Link
                          className="workflow-link session-room-link"
                          aria-label={`Abrir sala de espera de ${item.title}`}
                          to={waitingRoomPath(item.id)}
                        >
                          Sala de espera
                        </Link>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        )
      })}
      {total_pages > 1 && (
        <nav className="session-pager" aria-label="Paginação de sessões">
          <button
            type="button"
            aria-label="Anterior"
            disabled={page === 0}
            onClick={() => sessions.setPage(page - 1)}
          >
            <InterfaceIcon name="previous" />
          </button>
          <span>
            Página {page + 1} de {total_pages}
          </span>
          <button
            type="button"
            aria-label="Próxima"
            disabled={page + 1 >= total_pages}
            onClick={() => sessions.setPage(page + 1)}
          >
            <InterfaceIcon name="next" />
          </button>
        </nav>
      )}
    </>
  )
}
import { Link } from 'react-router-dom'
