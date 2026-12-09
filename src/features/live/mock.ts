import {
  canConduct,
  isAlert,
  LiveError,
  type Action,
  type Change,
  type Evidence,
  type LiveEvent,
  type LiveSource,
  type Snapshot,
} from '@/features/live/model'
import { demoSessionId } from '@/features/live/model'
import type { AccessCode } from '@/services/sessions'

const names = [
  'Lucas Ferreira',
  'Bruno Teixeira',
  'Marina Costa',
  'Laura Martins',
  'Gabriel Moura',
  'Sofia Ramos',
  'Isabela Pinto',
  'Rafael Dias',
  'Diego Araújo',
  'Clara Neves',
  'Felipe Gomes',
  'Yasmin Prado',
]
const timestamp = (offset = 0) => new Date(Date.now() + offset).toISOString()

function makeEvent(index: number, type: string, status?: Evidence['status'], age = 0): LiveEvent {
  return {
    id: crypto.randomUUID(),
    participation_id: `participacao-${index}`,
    connection_id: `conexao-${index}`,
    origin: status ? 'client' : 'server',
    classification: status || type === 'sequence_gap' ? 'alert' : 'record',
    classification_divergence: false,
    type,
    data: { description: status ? 'Aplicativo monitorado aberto durante a prova.' : undefined },
    occurred_at: timestamp(-age),
    received_at: timestamp(-age),
    evidence: status ? { id: crypto.randomUUID(), sha256: 'a'.repeat(64), status } : undefined,
  }
}

function syntheticJpeg() {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 392
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#e6d2a3'
  ctx.fillRect(0, 0, 640, 392)
  ctx.fillStyle = '#f7ebcb'
  ctx.fillRect(24, 24, 420, 314)
  ctx.fillStyle = '#6e5438'
  ctx.fillRect(24, 24, 420, 39)
  ctx.font = '22px system-ui'
  ctx.fillStyle = '#f7ebcb'
  ctx.fillText('Prova · Banco de Dados', 40, 51)
  ctx.fillStyle = '#c9b48e'
  for (let y = 90; y < 280; y += 24) ctx.fillRect(40, y, 220, 8)
  ctx.fillStyle = '#3a2716'
  ctx.fillRect(274, 107, 341, 225)
  ctx.fillStyle = '#f7ebcb'
  ctx.fillText('Aplicativo de demonstração', 294, 154)
  ctx.fillStyle = '#c2581c'
  ctx.fillRect(294, 178, 260, 12)
  ctx.fillStyle = '#3a2716'
  ctx.fillText('Captura sintética · ARGOS', 26, 373)
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('JPEG indisponível.'))),
      'image/jpeg',
    ),
  )
}

export function makeMockServer() {
  const started = timestamp(-20 * 60_000)
  let code: AccessCode = { code: 'DEMO24', generated_at: started }
  let state: Snapshot = {
    session: {
      id: demoSessionId,
      title: 'Prova 2 · Redes I',
      class_group: 'INF-2A',
      teacher: { id: 'professor-demo', name: 'Professor de demonstração' },
      deadline: timestamp(72 * 60_000),
      status: 'in_progress',
      created_at: started,
      started_at: started,
      code_generated_at: code.generated_at,
      blacklist_version: 1,
      preset_id: 'preset-demo',
    },
    participations: names.map((name, index) => ({
      id: `participacao-${index}`,
      participant: { id: `aluno-${index}`, name, registration: `DEMO-${index + 1}` },
      status: index === 1 ? 'pending' : index === 5 || index === 6 ? 'ended' : 'approved',
      late_entry: false,
      connections: [
        {
          id: `conexao-${index}`,
          computer: { id: `pc-${index}`, hostname: `LAB2-PC${String(index + 1).padStart(2, '0')}` },
          status: index === 4 ? 'offline' : index === 5 || index === 6 ? 'closed' : 'online',
          windows_user: 'demo',
          windows_user_mismatch: false,
          os: 'Windows',
        },
      ],
    })),
    events: [
      makeEvent(0, 'process_started', 'received', 10_000),
      makeEvent(2, 'process_started', 'pending', 20_000),
      makeEvent(3, 'window_focus_changed', 'pending', 150_000),
      makeEvent(4, 'connection_lost', undefined, 180_000),
      makeEvent(5, 'participant_left', undefined, 190_000),
      makeEvent(7, 'process_started', 'inconsistent', 200_000),
      makeEvent(8, 'process_started', 'not_received', 210_000),
      makeEvent(9, 'process_started', 'received_late', 220_000),
      makeEvent(10, 'sequence_gap', undefined, 230_000),
    ],
  }
  let subscriber: { receive: (change: Change) => void; close: () => void } | undefined
  let unavailableUntil = 0

  function saveEvent(event: LiveEvent) {
    state = { ...state, events: [...state.events.filter((item) => item.id !== event.id), event] }
    subscriber?.receive({ type: 'event', event })
  }

  function source(roles: string[], isOwner: boolean): LiveSource {
    function checkRead() {
      if (!roles.includes('coordenador') && !canConduct(roles, isOwner)) {
        throw new LiveError(403, 'Acesso negado.')
      }
    }
    return {
      async load(signal) {
        signal.throwIfAborted()
        checkRead()
        return state
      },
      stream(signal, opened, receive) {
        checkRead()
        return new Promise<void>((resolve, reject) => {
          if (signal.aborted) return resolve()
          if (Date.now() < unavailableUntil)
            return reject(new LiveError(503, 'Stream indisponível.'))
          function close() {
            if (subscriber?.receive === receive) subscriber = undefined
            signal.removeEventListener('abort', close)
            resolve()
          }
          subscriber = { receive, close }
          signal.addEventListener('abort', close, { once: true })
          opened()
        })
      },
      async action(action: Action, signal) {
        signal.throwIfAborted()
        if (!canConduct(roles, isOwner)) throw new LiveError(403, 'Acesso negado.')
        if (action.kind === 'review') {
          const event = state.events.find((item) => item.id === action.eventId)
          if (!event || !isAlert(event)) throw new LiveError(422, 'O evento não é um alerta.')
          if (event.reviewed_at) return event
          const reviewed = { ...event, reviewed_at: timestamp(), reviewed_by: 'professor-demo' }
          saveEvent(reviewed)
          return reviewed
        }
        if (state.session.status === 'finished')
          throw new LiveError(409, 'A sessão foi finalizada.')
        const session = { ...state.session }
        if (action.kind === 'deadline') session.deadline = action.deadline
        if (action.kind === 'code') {
          code = { code: crypto.randomUUID().slice(0, 6).toUpperCase(), generated_at: timestamp() }
          session.code_generated_at = code.generated_at
        }
        if (action.kind === 'end') {
          session.status = 'finished'
          session.ended_at = timestamp()
          session.closure_type = 'teacher'
        }
        state = { ...state, session }
        subscriber?.receive({
          type: 'session',
          kind: action.kind === 'code' ? 'code_changed' : action.kind,
          occurredAt: action.kind === 'code' ? code.generated_at : timestamp(),
        })
        return action.kind === 'code' ? code : session
      },
      async evidence(id, signal) {
        signal.throwIfAborted()
        checkRead()
        const evidence = state.events.find((event) => event.evidence?.id === id)?.evidence
        if (evidence?.status !== 'received' && evidence?.status !== 'received_late') {
          throw new LiveError(409, 'O print está indisponível.')
        }
        return syntheticJpeg()
      },
    }
  }

  return {
    source,
    code: () => code,
    alert: () => saveEvent(makeEvent(0, 'process_started', 'received')),
    disconnect() {
      unavailableUntil = Date.now() + 2500
      subscriber?.close()
      saveEvent(makeEvent(10, 'sequence_gap'))
    },
    advanceParticipant() {
      const item = state.participations[0]
      const connection = item.connections[0]
      const kind =
        item.status === 'ended'
          ? 'requested'
          : item.status === 'pending'
            ? 'approved'
            : connection.status === 'online'
              ? 'disconnected'
              : 'left'
      const status = {
        requested: 'pending',
        approved: 'approved',
        disconnected: 'approved',
        left: 'ended',
      } as const
      const updated = {
        ...item,
        status: status[kind],
        connections: [
          {
            ...connection,
            id: kind === 'requested' ? crypto.randomUUID() : connection.id,
            status:
              kind === 'left'
                ? ('closed' as const)
                : kind === 'disconnected'
                  ? ('offline' as const)
                  : ('online' as const),
          },
        ],
      }
      state = { ...state, participations: [updated, ...state.participations.slice(1)] }
      if (kind === 'left')
        saveEvent({ ...makeEvent(0, 'participant_left'), connection_id: connection.id })
      subscriber?.receive({
        type: 'participant',
        kind,
        participationId: item.id,
        connectionId: updated.connections[0].id,
        occurredAt: timestamp(),
      })
    },
  }
}
