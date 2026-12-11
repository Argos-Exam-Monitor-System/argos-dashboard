import {
  currentConnection,
  demoSessionId,
  isAlert,
  LiveError,
  type Action,
  type Change,
  type Evidence,
  type LiveEvent,
  type LiveSource,
  type Snapshot,
} from '@/features/live/model'
import type { Participation } from '@/services/participations'
import type { AccessCode, AssessmentSession } from '@/services/sessions'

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

function makeEvent(
  index: number,
  fields: Pick<LiveEvent, 'type' | 'origin' | 'classification' | 'data' | 'blacklist_item'>,
  age = 0,
): LiveEvent {
  const occurredAt = timestamp(-age)
  return {
    id: crypto.randomUUID(),
    participation_id: `participacao-${index}`,
    connection_id: `conexao-${index}`,
    ...fields,
    classification_divergence: false,
    occurred_at: occurredAt,
    received_at: occurredAt,
  }
}

function processAlert(index: number, status: Evidence['status'], age = 0): LiveEvent {
  return {
    ...makeEvent(
      index,
      {
        type: 'process_started',
        origin: 'client',
        classification: 'alert',
        blacklist_item: 'Aplicativo de demonstração',
        data: {
          name: 'demo.exe',
          description: 'Aplicativo monitorado aberto durante a prova.',
        },
      },
      age,
    ),
    evidence: { id: crypto.randomUUID(), sha256: 'a'.repeat(64), status },
  }
}

function sequenceGap(missingFrom: number, missingTo: number, age = 0) {
  return makeEvent(
    10,
    {
      type: 'event_chain_broken',
      origin: 'server',
      classification: 'alert',
      data: { reason: 'sequence_gap', missing_from: missingFrom, missing_to: missingTo },
    },
    age,
  )
}

const voluntaryExit = {
  type: 'participant_left',
  origin: 'server',
  classification: 'record',
  data: {},
} as const

function syntheticJpeg(caption = 'Aplicativo de demonstração') {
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
  ctx.fillText(caption, 294, 154)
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

export const exampleParticipant: Participation = {
  id: 'participacao-demo',
  participant: {
    id: 'aluno-demo',
    name: 'Ana Ribeiro',
    registration: 'DEMO-001',
  },
  status: 'pending',
  late_entry: false,
  connections: [
    {
      id: 'conexao-demo',
      computer: { id: 'maquina-demo', hostname: 'LAB-DEMO-07' },
      status: 'online',
      windows_user: 'aluno.demo',
      windows_user_mismatch: false,
      os: 'Windows 11',
      initial_state: {
        programs: [{ name: 'Editor de texto' }],
        browser_extensions: [{ browser: 'chrome', id: 'extensao-demo', name: 'Assistente de IA' }],
        monitors: [{ id: 'Monitor 1', primary: true }],
      },
    },
  ],
}

function demoSnapshot(session: AssessmentSession): Snapshot {
  return {
    session,
    participations: names.map((name, index) => ({
      id: `participacao-${index}`,
      participant: { id: `aluno-${index}`, name, registration: `DEMO-${index + 1}` },
      status:
        session.status === 'finished' || index === 5 || index === 6
          ? 'ended'
          : index === 1
            ? 'pending'
            : 'approved',
      late_entry: false,
      connections: [
        {
          id: `conexao-${index}`,
          computer: { id: `pc-${index}`, hostname: `LAB2-PC${String(index + 1).padStart(2, '0')}` },
          status:
            session.status === 'finished' || index === 5 || index === 6
              ? 'closed'
              : index === 4
                ? 'offline'
                : 'online',
          windows_user: 'demo',
          windows_user_mismatch: false,
          os: 'Windows',
        },
      ],
    })),
    events: [
      processAlert(0, 'received', 10_000),
      processAlert(2, 'pending', 20_000),
      makeEvent(
        3,
        {
          type: 'window_focus_changed',
          origin: 'client',
          classification: 'record',
          data: { window_title: 'Prova · Banco de Dados' },
        },
        140_000,
      ),
      processAlert(3, 'pending', 150_000),
      makeEvent(
        4,
        {
          type: 'participant_disconnected',
          origin: 'server',
          classification: 'alert',
          data: { last_seen_at: timestamp(-196_000) },
        },
        180_000,
      ),
      makeEvent(5, voluntaryExit, 190_000),
      processAlert(7, 'inconsistent', 200_000),
      processAlert(8, 'not_received', 210_000),
      processAlert(9, 'received_late', 220_000),
      sequenceGap(12, 14, 230_000),
      makeEvent(
        10,
        {
          type: 'browser_url_changed',
          origin: 'client',
          classification: 'record',
          data: {
            browser: 'chrome',
            url: 'https://exemplo.invalid/material?aba=2',
            pid: 4120,
            focused: true,
          },
        },
        240_000,
      ),
      {
        ...makeEvent(
          11,
          {
            type: 'clock_changed',
            origin: 'client',
            classification: 'alert',
            data: { kind: 'clock', shift_seconds: 300 },
          },
          250_000,
        ),
        evidence: { id: crypto.randomUUID(), sha256: 'b'.repeat(64), status: 'received' },
      },
    ],
  }
}

type MockSession = {
  session: AssessmentSession
  code?: AccessCode
  preview: boolean
  update?: (session: AssessmentSession) => void
}

function newParticipation(session: AssessmentSession): Participation {
  const connection = exampleParticipant.connections[0]
  return {
    ...exampleParticipant,
    id: crypto.randomUUID(),
    participant: { ...exampleParticipant.participant, id: crypto.randomUUID() },
    connections: [
      {
        ...connection,
        id: crypto.randomUUID(),
        computer: { ...connection.computer, id: crypto.randomUUID() },
        joined_at: session.created_at,
      },
    ],
  }
}

function closeConnections(item: Participation) {
  return item.connections.map((connection) => ({ ...connection, status: 'closed' as const }))
}

function defaultMockSession(): MockSession {
  const started = timestamp(-20 * 60_000)
  return {
    preview: true,
    code: { code: 'DEMO24', generated_at: started },
    session: {
      id: demoSessionId,
      title: 'Prova 2 · Redes I',
      class_group: 'INF-2A',
      teacher: { id: 'professor-demo', name: 'Professor de demonstração' },
      deadline: timestamp(72 * 60_000),
      status: 'in_progress',
      created_at: started,
      started_at: started,
      code_generated_at: started,
      blacklist_version: 1,
      preset_id: 'preset-demo',
    },
  }
}

export function makeMockServer(initial = defaultMockSession()) {
  const { session, preview } = initial
  let code = initial.code
  let state: Snapshot = preview
    ? demoSnapshot(session)
    : { session, participations: [newParticipation(session)], events: [] }
  const images = new Map<string, Blob>()
  const subscribers = new Set<{ receive: (change: Change) => void; close: () => void }>()
  let unavailableUntil = 0

  function publish(change: Change) {
    for (const subscriber of subscribers) subscriber.receive(change)
  }

  function saveEvent(event: LiveEvent) {
    state = { ...state, events: [...state.events.filter((item) => item.id !== event.id), event] }
    publish({ type: 'event', event })
  }

  function saveSession(session: AssessmentSession, kind: string, occurredAt: string) {
    state = { ...state, session }
    initial.update?.(session)
    publish({ type: 'session', kind, occurredAt })
    return session
  }

  function checkActive() {
    if (state.session.status === 'finished') throw new LiveError(409, 'A sessão foi finalizada.')
  }

  function endSession() {
    checkActive()
    const ended_at = timestamp()
    code = undefined
    state = {
      ...state,
      participations: state.participations.map((item) => ({
        ...item,
        status: item.status === 'rejected' ? 'rejected' : 'ended',
        connections: closeConnections(item),
      })),
    }
    return saveSession(
      { ...state.session, status: 'finished', ended_at, closure_type: 'teacher' },
      'end',
      ended_at,
    )
  }

  function renewCode() {
    checkActive()
    code = { code: crypto.randomUUID().slice(0, 6).toUpperCase(), generated_at: timestamp() }
    saveSession(
      { ...state.session, code_generated_at: code.generated_at },
      'code_changed',
      code.generated_at,
    )
    return code
  }

  function access(roles: string[], isOwner: boolean) {
    const mayConduct = isOwner && (roles.includes('professor') || roles.includes('coordenador'))
    return {
      checkRead() {
        if (!mayConduct && !roles.includes('coordenador'))
          throw new LiveError(403, 'Acesso negado.')
      },
      checkWrite() {
        if (!mayConduct) throw new LiveError(403, 'Acesso negado.')
      },
    }
  }

  function changeParticipation(id: string, kind: 'approve' | 'reject' | 'remove'): Participation {
    checkActive()
    const item = state.participations.find((participation) => participation.id === id)
    if (!item) throw new LiveError(404, 'O pedido não está mais disponível.')

    const removing = kind === 'remove'
    if (item.status !== (removing ? 'approved' : 'pending'))
      throw new LiveError(409, 'O estado da participação mudou.')

    const status = { approve: 'approved', reject: 'rejected', remove: 'ended' } as const
    const updated: Participation = {
      ...item,
      status: status[kind],
      late_entry: kind === 'approve' ? state.session.status === 'in_progress' : item.late_entry,
      connections: kind === 'approve' ? item.connections : closeConnections(item),
    }
    state = {
      ...state,
      participations: state.participations.map((entry) => (entry.id === id ? updated : entry)),
    }
    const connectionId = (currentConnection(item) ?? item.connections[0])?.id
    publish({
      type: 'participant',
      kind: removing ? 'removed' : updated.status,
      participationId: id,
      connectionId,
      occurredAt: timestamp(),
    })
    if (removing && connectionId) {
      saveEvent({
        ...makeEvent(0, {
          type: 'participant_removed',
          origin: 'server',
          classification: 'record',
          data: { removed_by: session.teacher.id },
        }),
        participation_id: id,
        connection_id: connectionId,
      })
    }
    return updated
  }

  function room(roles: string[], isOwner: boolean) {
    const { checkWrite } = access(roles, isOwner)
    return {
      load: source(roles, isOwner).load,
      start() {
        checkWrite()
        if (state.session.status !== 'created' || Date.parse(state.session.deadline) <= Date.now())
          throw new LiveError(409, 'A sessão não pode mais ser iniciada.')
        const started_at = timestamp()
        return saveSession(
          { ...state.session, status: 'in_progress', started_at },
          'started',
          started_at,
        )
      },
      end() {
        checkWrite()
        return endSession()
      },
      code() {
        checkWrite()
        return renewCode()
      },
      decide(id: string, decision: 'approve' | 'reject') {
        checkWrite()
        changeParticipation(id, decision)
      },
    }
  }

  function source(roles: string[], isOwner: boolean): LiveSource {
    const { checkRead, checkWrite } = access(roles, isOwner)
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
            subscribers.delete(subscriber)
            signal.removeEventListener('abort', close)
            resolve()
          }
          const subscriber = { receive, close }
          subscribers.add(subscriber)
          signal.addEventListener('abort', close, { once: true })
          opened()
        })
      },
      async action(action: Action, signal) {
        signal.throwIfAborted()
        checkWrite()
        if (action.kind === 'review') {
          const event = state.events.find((item) => item.id === action.eventId)
          if (!event || !isAlert(event)) throw new LiveError(422, 'O evento não é um alerta.')
          if (event.reviewed_at) return event
          const reviewed = { ...event, reviewed_at: timestamp(), reviewed_by: session.teacher.id }
          saveEvent(reviewed)
          return reviewed
        }
        if (action.kind === 'approve' || action.kind === 'reject' || action.kind === 'remove') {
          return changeParticipation(action.participationId, action.kind)
        }
        if (action.kind === 'code') return renewCode()
        if (action.kind === 'end') return endSession()
        if (action.kind === 'deadline') {
          checkActive()
          return saveSession(
            { ...state.session, deadline: action.deadline },
            'deadline',
            timestamp(),
          )
        }
        throw new LiveError(409, 'A ação não está disponível.')
      },
      async evidence(id, signal) {
        signal.throwIfAborted()
        checkRead()
        const evidence = state.events.find((event) => event.evidence?.id === id)?.evidence
        if (evidence?.status !== 'received' && evidence?.status !== 'received_late') {
          throw new LiveError(409, 'O print está indisponível.')
        }
        return images.get(id) ?? syntheticJpeg()
      },
    }
  }

  async function alertForApprovedParticipant() {
    if (state.session.status !== 'in_progress') return
    const participant = state.participations.find(
      (item) => item.status === 'approved' && currentConnection(item)?.status === 'online',
    )
    const connection = participant && currentConnection(participant)
    if (!participant || !connection) return
    const image = await syntheticJpeg('Alteração do relógio')
    const digest = await crypto.subtle.digest('SHA-256', await image.arrayBuffer())
    if (state.session.status !== 'in_progress') return
    const sha256 = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('')
    const event = makeEvent(0, {
      type: 'clock_changed',
      origin: 'client',
      classification: 'alert',
      data: { kind: 'clock', shift_seconds: 300 },
    })
    const evidence = { id: crypto.randomUUID(), status: 'received' as const, sha256 }
    images.set(evidence.id, image)
    saveEvent({
      ...event,
      participation_id: participant.id,
      connection_id: connection.id,
      evidence,
    })
  }

  return {
    source,
    room,
    preview,
    code: () => code,
    alert() {
      if (preview && state.session.status === 'in_progress') {
        saveEvent(processAlert(0, 'received'))
      } else {
        return alertForApprovedParticipant()
      }
    },
    disconnect() {
      unavailableUntil = Date.now() + 2500
      for (const subscriber of subscribers) subscriber.close()
      // A lacuna de um participante é persistida enquanto o dashboard está sem SSE.
      saveEvent(sequenceGap(31, 32))
    },
    advanceParticipant() {
      if (state.session.status !== 'in_progress') return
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
        saveEvent({ ...makeEvent(0, voluntaryExit), connection_id: connection.id })
      publish({
        type: 'participant',
        kind,
        participationId: item.id,
        connectionId: updated.connections[0].id,
        occurredAt: timestamp(),
      })
    },
  }
}
