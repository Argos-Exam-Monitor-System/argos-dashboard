import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import { EvidenceImage } from '@/components/molecules/EvidenceImage'
import { eventDetails, eventSummary } from '@/features/live/eventData'
import { eventTypeLabel, integrityReasonLabel } from '@/features/live/eventLabels'
import {
  currentConnection,
  evidenceLabel,
  isAlert,
  participantState,
  type LiveEvent,
  type LiveSource,
  type ParticipantExit,
  type Snapshot,
} from '@/features/live/model'

const filters = [
  ['all', 'Todos'],
  ['alert', 'Alertas'],
  ['record', 'Informativos'],
  ['reviewed', 'Analisados'],
] as const
const clock = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short' })

function summaryText(event: LiveEvent) {
  const summary = eventSummary(event)
  return summary ? ` · ${summary}` : ''
}

function description(event: LiveEvent) {
  const value = event.data?.description
  return typeof value === 'string' && value.trim() !== '' ? value : undefined
}

export function LiveActivity({
  snapshot,
  exits,
  source,
  now,
  recent,
  canReview,
  busy,
  review,
  onRemove,
}: {
  snapshot: Snapshot
  exits: ReadonlyMap<string, ParticipantExit>
  source: LiveSource
  now: number
  recent?: string
  canReview: boolean
  busy: boolean
  review: (id: string) => void
  onRemove?: (id: string) => void
}) {
  const [person, setPerson] = useState<string>()
  const [filter, setFilter] = useState<(typeof filters)[number][0]>('all')
  const [selection, setSelection] = useState<string>()
  const detail = useRef<HTMLElement>(null)
  const { events, participations, session } = snapshot
  const visible = events
    .filter((event) => {
      if (person && event.participation_id !== person) return false
      if (filter === 'alert') return isAlert(event)
      if (filter === 'record') return !isAlert(event)
      if (filter === 'reviewed') return Boolean(event.reviewed_at)
      return true
    })
    .sort(
      (a, b) =>
        Date.parse(b.received_at) - Date.parse(a.received_at) ||
        Date.parse(b.occurred_at) - Date.parse(a.occurred_at) ||
        (b.sequence ?? 0) - (a.sequence ?? 0) ||
        b.id.localeCompare(a.id),
    )
  const selected = visible.find((event) => event.id === selection) ?? visible[0]
  const selectedId = selected?.id
  useLayoutEffect(() => {
    if (detail.current) detail.current.scrollTop = 0
  }, [selectedId])

  const participants = new Map(participations.map((item) => [item.id, item]))
  const counts = new Map<string, number>()
  for (const event of events) {
    if (isAlert(event) && !event.reviewed_at)
      counts.set(event.participation_id, (counts.get(event.participation_id) ?? 0) + 1)
  }

  return (
    <div className="live-grid">
      <section aria-labelledby="live-students">
        <div className="live-section-heading">
          <h2 id="live-students">Alunos</h2>
          {person && (
            <button
              type="button"
              className="workflow-link live-clear-filter"
              onClick={() => {
                setPerson(undefined)
                setSelection(undefined)
              }}
            >
              Ver todos
            </button>
          )}
        </div>
        {participations.length === 0 && <p>Nenhuma participação registrada.</p>}
        <ul className="live-list">
          {participations.map((item) => {
            const state = participantState(item, session.status, events, exits)
            const hostname =
              currentConnection(item)?.computer.hostname ??
              item.connections.at(-1)?.computer.hostname
            const count = counts.get(item.id) ?? 0
            return (
              <li key={item.id} className="live-student-entry">
                <button
                  type="button"
                  className="live-student"
                  aria-pressed={person === item.id}
                  onClick={() => {
                    setPerson(person === item.id ? undefined : item.id)
                    setSelection(undefined)
                  }}
                >
                  <span
                    className="live-dot"
                    data-online={state === 'Em prova'}
                    data-alert={count > 0}
                  />
                  <span>
                    {item.participant.name}
                    <small>
                      {hostname && `${hostname} · `}
                      {state}
                    </small>
                  </span>
                  {count > 0 && (
                    <span className="live-count" aria-label={`${count} alertas abertos`}>
                      {count > 99 ? '99+' : count}
                    </span>
                  )}
                </button>
                {onRemove && session.status === 'in_progress' && item.status === 'approved' && (
                  <button
                    type="button"
                    className="t17-secondary live-remove"
                    aria-label={`Retirar ${item.participant.name} da sessão`}
                    disabled={busy}
                    onClick={() => onRemove(item.id)}
                  >
                    Retirar
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </section>
      <section aria-labelledby="live-timeline">
        <div className="live-section-heading">
          <h2 id="live-timeline">Linha do tempo</h2>
          <div className="live-filters" role="group" aria-label="Filtrar linha do tempo">
            {filters.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={value === filter}
                onClick={() => {
                  setFilter(value)
                  setSelection(undefined)
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <ul className="live-list live-timeline" tabIndex={0} aria-label="Eventos da linha do tempo">
          {visible.map((event) => (
            <li key={event.id}>
              <button
                type="button"
                className="live-event"
                data-alert={isAlert(event)}
                data-recent={recent === event.id}
                aria-pressed={selected?.id === event.id}
                onClick={() => setSelection(event.id)}
              >
                <time dateTime={event.occurred_at}>
                  {clock.format(new Date(event.occurred_at))}
                </time>
                <span className="live-event-bar" />
                <span>
                  <strong>{eventTypeLabel(event.type).label}</strong>
                  <small>
                    {participants.get(event.participation_id)?.participant.name ?? 'Sessão'}
                    {summaryText(event)}
                  </small>
                </span>
                <span className="live-event-badges">
                  {recent === event.id && <span className="live-pill">Novo alerta</span>}
                  {event.evidence && <span className="live-pill">Print</span>}
                  {event.reviewed_at && <span className="live-pill">Analisado</span>}
                </span>
              </button>
            </li>
          ))}
          {visible.length === 0 && <li className="live-empty">Nada registrado com este filtro.</li>}
        </ul>
      </section>
      <section
        ref={detail}
        className="live-detail"
        aria-label="Detalhes do evento"
        tabIndex={selected ? 0 : undefined}
      >
        {selected ? (
          <EventDetail
            key={selected.id}
            event={selected}
            source={source}
            now={now}
            participant={participants.get(selected.participation_id)?.participant.name ?? 'Sessão'}
            removedBy={
              selected.type === 'participant_removed' &&
              selected.data.removed_by === session.teacher.id
                ? session.teacher.name
                : undefined
            }
            hostname={
              participants
                .get(selected.participation_id)
                ?.connections.find(({ id }) => id === selected.connection_id)?.computer.hostname
            }
            canReview={canReview}
            busy={busy}
            review={review}
            onOpenEvidence={() => setSelection(selected.id)}
          />
        ) : (
          <p className="live-empty">Selecione um evento para ver os detalhes.</p>
        )}
      </section>
    </div>
  )
}

function EventDetail({
  event,
  source,
  now,
  participant,
  removedBy,
  hostname,
  canReview,
  busy,
  review,
  onOpenEvidence,
}: {
  event: LiveEvent
  source: LiveSource
  now: number
  participant: string
  removedBy?: string
  hostname?: string
  canReview: boolean
  busy: boolean
  review: (id: string) => void
  onOpenEvidence: () => void
}) {
  const alert = isAlert(event)
  const type = eventTypeLabel(event.type)
  const summary = description(event)
  const reason =
    event.type === 'event_chain_broken' ? integrityReasonLabel(event.data?.reason) : undefined
  const evidence = event.evidence
  const canOpen = evidence?.status === 'received' || evidence?.status === 'received_late'
  return (
    <>
      <header>
        <div>
          <h2>{type.label}</h2>
          <small>
            {participant}
            {hostname && ` · ${hostname}`} · {clock.format(new Date(event.occurred_at))}
          </small>
        </div>
        <span className="live-pill" data-alert={alert}>
          {alert ? 'Alerta' : 'Informativo'}
        </span>
      </header>
      {evidence && (canOpen || evidence.status === 'pending') && (
        <EvidenceImage
          key={evidence.id}
          source={source}
          id={evidence.id}
          pending={evidence.status === 'pending'}
          onOpen={onOpenEvidence}
        />
      )}
      <div className="live-detail-content">
        {summary && summary !== reason?.label && <p>{summary}</p>}
        {event.classification_divergence && (
          <p>O cliente e a API classificaram este evento de forma diferente.</p>
        )}
        <dl>
          {type.code !== undefined && (
            <>
              <dt>Código do tipo</dt>
              <dd>
                <code>{type.code}</code>
              </dd>
            </>
          )}
          {reason && (
            <>
              <dt>Motivo de integridade</dt>
              <dd>
                {reason.label}
                {reason.code !== undefined && (
                  <>
                    {' '}
                    · <code>{reason.code}</code>
                  </>
                )}
              </dd>
            </>
          )}
          {event.blacklist_item && (
            <>
              <dt>Item da blacklist</dt>
              <dd>{event.blacklist_item}</dd>
            </>
          )}
          {eventDetails(event)
            .filter(({ key }) => key !== 'removed_by' || !removedBy)
            .map(({ key, label, value, known }) => (
              <Fragment key={key}>
                <dt>{known ? label : <code>{label}</code>}</dt>
                <dd>{value}</dd>
              </Fragment>
            ))}
          <dt>Origem</dt>
          <dd>{event.origin === 'server' ? 'API central' : 'Cliente ARGOS'}</dd>
          {removedBy && (
            <>
              <dt>Retirado por</dt>
              <dd>{removedBy}</dd>
            </>
          )}
          <dt>Evidência</dt>
          <dd>
            <span className="live-pill" data-evidence={evidence?.status}>
              {evidenceLabel(event, now)}
            </span>
          </dd>
          {evidence && (
            <>
              <dt>SHA-256</dt>
              <dd>
                <code>{evidence.sha256}</code>
              </dd>
            </>
          )}
        </dl>
        {evidence?.status === 'inconsistent' && (
          <p>O hash recebido diverge do hash declarado no evento.</p>
        )}
        {alert && canReview && !event.reviewed_at && (
          <button
            type="button"
            className="login-action"
            disabled={busy}
            onClick={() => review(event.id)}
          >
            Marcar como analisado
          </button>
        )}
        {event.reviewed_at && <p>Analisado às {clock.format(new Date(event.reviewed_at))}.</p>}
        {alert && <small>Use o alerta e o print como apoio à análise humana.</small>}
      </div>
    </>
  )
}
