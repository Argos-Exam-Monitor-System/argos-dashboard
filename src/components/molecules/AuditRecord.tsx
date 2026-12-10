import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'
import type { AuditEntry } from '@/services/audit'

const typeLabels = new Map([
  ['general', 'Relatório geral'],
  ['individual', 'Relatório individual'],
  ['teacher', 'Encerramento pelo professor'],
  ['deadline', 'Encerramento pelo horário-limite'],
  ['participation', 'Participação'],
  ['session', 'Sessão'],
])

export function AuditRecord({
  entry,
  action,
  date,
}: {
  entry: AuditEntry
  action: string
  date: string
}) {
  const sessionTitle =
    entry.entity === 'report' || entry.entity === 'session' ? entry.session_title : undefined
  const detailType = entry.details?.type ?? entry.details?.closure
  const type = typeof detailType === 'string' ? detailType : entry.entity

  return (
    <details className="audit-record-compact">
      <summary>
        <span className="audit-record-action">
          <strong>{action}</strong>
          {sessionTitle && <small>{sessionTitle}</small>}
        </span>
        <span className="audit-record-user">
          <span>{entry.user_name ?? 'Não informado'}</span>
          {entry.user_registration && <small>Matrícula {entry.user_registration}</small>}
        </span>
        <span className="audit-record-id">
          ID <code>{entry.id}</code>
        </span>
        <time dateTime={entry.occurred_at}>{date}</time>
        <InterfaceIcon name="down" />
      </summary>
      <dl className="audit-record-compact-details">
        <div>
          <dt>Código da ação</dt>
          <dd>
            <code>{entry.action}</code>
          </dd>
        </div>
        <div>
          <dt>Tipo</dt>
          <dd>{typeLabels.get(type.toLowerCase()) ?? type}</dd>
        </div>
      </dl>
    </details>
  )
}
