import { isAxiosError } from 'axios'
import type { Participation } from '@/services/participations'
import type { AccessCode, AssessmentSession } from '@/services/sessions'

export const demoSessionId = 'demonstracao'
export const maxSessionDuration = 4 * 60 * 60_000

export interface Evidence {
  id: string
  sha256: string
  status: 'pending' | 'received' | 'received_late' | 'not_received' | 'inconsistent'
}

export interface LiveEvent {
  id: string
  participation_id: string
  connection_id: string
  origin: 'client' | 'server'
  type: string
  classification: 'alert' | 'record'
  classification_divergence: boolean
  data: Record<string, unknown>
  occurred_at: string
  received_at: string
  sequence?: number
  blacklist_item?: string
  evidence?: Evidence
  reviewed_at?: string
  reviewed_by?: string
}

export interface Snapshot {
  session: AssessmentSession
  participations: Participation[]
  events: LiveEvent[]
}

export interface ParticipantExit {
  connectionId: string
  occurredAt: string
  kind?: 'left' | 'removed'
}

export type Change =
  | { type: 'event'; event: LiveEvent }
  | {
      type: 'participant'
      kind: string
      participationId: string
      connectionId?: string
      occurredAt: string
    }
  | { type: 'session'; kind: string; occurredAt: string }

export type Action =
  | { kind: 'review'; eventId: string }
  | { kind: 'approve' | 'reject' | 'remove'; participationId: string }
  | { kind: 'deadline'; deadline: string }
  | { kind: 'code' | 'end' }

export interface LiveSource {
  load(signal: AbortSignal): Promise<Snapshot>
  stream(signal: AbortSignal, opened: () => void, receive: (change: Change) => void): Promise<void>
  action(
    action: Action,
    signal: AbortSignal,
  ): Promise<AccessCode | AssessmentSession | LiveEvent | Participation>
  evidence(id: string, signal: AbortSignal): Promise<Blob>
}

export class LiveError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function errorStatus(error: unknown) {
  return error instanceof LiveError
    ? error.status
    : isAxiosError(error)
      ? error.response?.status
      : undefined
}

export function actionError(error: unknown) {
  if (isAxiosError<{ detail?: string; errors?: { message: string }[] }>(error)) {
    return error.response?.data?.errors?.[0]?.message ?? error.response?.data?.detail
  }
  if (error instanceof LiveError) return error.message
}

export function canConduct(roles: readonly string[], isOwner: boolean) {
  return isOwner && roles.includes('professor') && !roles.includes('coordenador')
}

export function isAlert(event: LiveEvent) {
  return event.classification === 'alert' || event.classification_divergence
}

export function evidenceLabel(event: LiveEvent, now: number) {
  switch (event.evidence?.status) {
    case 'pending':
      return now - Date.parse(event.received_at) > 120_000 ? 'Atrasada' : 'Pendente'
    case 'received':
      return 'Recebida'
    case 'received_late':
      return 'Recebida com atraso'
    case 'not_received':
      return 'Não recebida'
    case 'inconsistent':
      return 'Inconsistente'
    default:
      return 'Sem print associado'
  }
}

export function mergeEvent(previous: LiveEvent | undefined, event: LiveEvent): LiveEvent {
  if (!previous) return event
  const reviewed = event.reviewed_at ? event : previous
  const evidence = event.evidence
  return {
    ...event,
    reviewed_at: reviewed.reviewed_at,
    reviewed_by: reviewed.reviewed_by,
    evidence:
      evidence && evidence.status !== 'pending' ? evidence : (previous.evidence ?? evidence),
  }
}

export function currentConnection(item: Participation) {
  return item.connections.find(
    (connection) => connection.status !== 'closed' && !connection.awaiting_authorization,
  )
}

export function participantState(
  item: Participation,
  status: AssessmentSession['status'],
  events: LiveEvent[],
  exits: ReadonlyMap<string, ParticipantExit>,
) {
  if (item.status === 'rejected') return 'Recusada'
  const active = currentConnection(item)
  if (item.status === 'ended') {
    // A API lista as conexões na ordem de ingresso. Uma saída antiga não encerra a conexão nova.
    const latest = active ?? item.connections.at(-1)
    const matchesExit = (connectionId: string, occurredAt: string) =>
      latest?.id === connectionId ||
      (latest?.joined_at &&
        Date.parse(latest.joined_at) <= Date.parse(occurredAt) &&
        item.connections.some(({ id }) => id === connectionId))
    const exit = exits.get(item.id)
    if (exit && matchesExit(exit.connectionId, exit.occurredAt))
      return exit.kind === 'removed' ? 'Retirado' : 'Saiu'
    const ending = events
      .filter(
        (event) =>
          ['participant_left', 'participant_removed'].includes(event.type) &&
          event.participation_id === item.id &&
          matchesExit(event.connection_id, event.occurred_at),
      )
      .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at))[0]
    if (ending) return ending.type === 'participant_removed' ? 'Retirado' : 'Saiu'
  }
  if (status === 'finished' || item.status === 'ended') return 'Encerrada'
  if (item.status === 'pending' || status === 'created') return 'Aguardando'
  return active?.status === 'online' ? 'Em prova' : 'Desconectado'
}
