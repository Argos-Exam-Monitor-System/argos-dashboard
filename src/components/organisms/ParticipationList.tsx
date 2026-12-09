import { ConnectionDetails } from '@/components/molecules/ConnectionDetails'
import { currentConnection } from '@/features/live/model'
import type { Participation } from '@/services/participations'

const statusLabels = {
  pending: 'Pendente',
  approved: 'Aprovada',
  rejected: 'Recusada',
  ended: 'Encerrada',
}

type Props = {
  participations: Participation[]
  canDecide: boolean
  busy: boolean
  onDecide?: (id: string, action: 'approve' | 'reject') => void
  onAuthorize?: (participationId: string, connectionId: string) => void
}

export function ParticipationList({
  participations,
  canDecide,
  busy,
  onDecide,
  onAuthorize,
}: Props) {
  return (
    <ul className="bare-list participation-list">
      {participations.map((entry) => (
        <li key={entry.id} data-status={entry.status}>
          <article>
            <div className="participation-heading">
              <div>
                <h3>{entry.participant.name}</h3>
                <span className="t17-muted">Matrícula {entry.participant.registration}</span>
              </div>
              <div className="participation-badges">
                {entry.late_entry && <span className="session-status">Ingresso tardio</span>}
                <span className={`session-status participation-${entry.status}`}>
                  {statusLabels[entry.status]}
                </span>
              </div>
            </div>
            {entry.connections.length ? (
              entry.connections.map((connection) => (
                <ConnectionDetails
                  key={connection.id}
                  connection={connection}
                  currentHostname={currentConnection(entry)?.computer.hostname}
                  busy={busy}
                  onAuthorize={
                    entry.status === 'approved' && onAuthorize
                      ? () => onAuthorize(entry.id, connection.id)
                      : undefined
                  }
                />
              ))
            ) : (
              <p className="t17-muted">Nenhum computador informado.</p>
            )}
            {canDecide && entry.status === 'pending' && (
              <div className="participation-actions">
                <button
                  type="button"
                  className="login-action"
                  disabled={busy || !onDecide}
                  aria-label={`Aprovar ${entry.participant.name}`}
                  onClick={() => onDecide?.(entry.id, 'approve')}
                >
                  Aprovar
                </button>
                <button
                  type="button"
                  className="t17-secondary"
                  disabled={busy || !onDecide}
                  aria-label={`Recusar ${entry.participant.name}`}
                  onClick={() => onDecide?.(entry.id, 'reject')}
                >
                  Recusar
                </button>
              </div>
            )}
          </article>
        </li>
      ))}
    </ul>
  )
}
