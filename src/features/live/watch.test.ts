import {
  canConduct,
  currentConnection,
  evidenceLabel,
  LiveError,
  participantState,
  type LiveEvent,
  type LiveSource,
} from '@/features/live/model'
import { makeMockServer } from '@/features/live/mock'
import { watchLive } from '@/features/live/watch'
import { pendingSwitch, type Connection, type Participation } from '@/services/participations'
import type { AssessmentSession } from '@/services/sessions'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function observe(source: LiveSource) {
  const controller = new AbortController()
  const callbacks = { snapshot: vi.fn(), status: vi.fn(), alert: vi.fn(), codeChanged: vi.fn() }
  watchLive(source, controller.signal, callbacks)
  return { ...callbacks, abort: () => controller.abort() }
}

describe('Sessão ao vivo', () => {
  const connected: Connection = {
    id: 'conexao-atual',
    computer: { id: 'computador-atual', hostname: 'LAB-01' },
    status: 'online',
    joined_at: '2026-12-03T13:00:00Z',
    windows_user: 'conta-de-teste',
    windows_user_mismatch: false,
    os: 'Windows',
  }
  const participation: Participation = {
    id: 'participacao-de-teste',
    participant: { id: 'aluno-de-teste', name: 'Aluno de teste', registration: '000' },
    status: 'approved',
    late_entry: false,
    connections: [connected],
  }

  it.each<{
    session: AssessmentSession['status']
    entry: Participation['status']
    connection: Connection['status']
    label: string
  }>([
    { session: 'created', entry: 'approved', connection: 'online', label: 'Aguardando' },
    { session: 'in_progress', entry: 'pending', connection: 'offline', label: 'Aguardando' },
    { session: 'in_progress', entry: 'approved', connection: 'online', label: 'Em prova' },
    { session: 'in_progress', entry: 'approved', connection: 'offline', label: 'Desconectado' },
    { session: 'in_progress', entry: 'ended', connection: 'closed', label: 'Encerrada' },
    { session: 'finished', entry: 'approved', connection: 'online', label: 'Encerrada' },
    { session: 'finished', entry: 'rejected', connection: 'closed', label: 'Recusada' },
  ])('exibe $label com sessão $session e participação $entry/$connection', (state) => {
    const item: Participation = {
      ...participation,
      status: state.entry,
      connections: [{ ...connected, status: state.connection }],
    }
    expect(participantState(item, state.session, [], new Map())).toBe(state.label)
  })

  it('seleciona a conexão atual e só admite a troca aberta que aguarda autorização', () => {
    const closed: Connection = {
      ...connected,
      id: 'conexao-anterior',
      status: 'closed',
      awaiting_authorization: true,
    }
    const waiting: Connection = {
      ...connected,
      id: 'conexao-pendente',
      awaiting_authorization: true,
    }
    const item = { ...participation, connections: [closed, waiting, connected] }
    expect(currentConnection(item)).toBe(connected)
    expect(
      currentConnection({
        ...item,
        connections: [{ ...closed, awaiting_authorization: false }, waiting],
      }),
    ).toBeUndefined()
    expect(pendingSwitch(item, waiting.id)).toBe(true)
    expect(pendingSwitch(item, closed.id)).toBe(false)
    expect(pendingSwitch(item, connected.id)).toBe(false)
    expect(pendingSwitch(item, 'conexao-inexistente')).toBe(false)
    expect(pendingSwitch({ ...item, status: 'pending' }, waiting.id)).toBe(false)
  })

  it.each([401, 403, 404])('encerra a consulta com %i sem reabrir o stream', async (code) => {
    vi.useFakeTimers()
    const source = makeMockServer().source(['professor'], true)
    const error = new LiveError(code, 'Consulta indisponível')
    const load = vi.fn().mockRejectedValue(error)
    const stream = vi.spyOn(source, 'stream')
    const monitor = observe({ ...source, load })
    try {
      await vi.advanceTimersByTimeAsync(9000)
      expect(monitor.status).toHaveBeenLastCalledWith('error', error)
      expect(monitor.snapshot).not.toHaveBeenCalled()
      expect(stream).not.toHaveBeenCalled()
      expect(load).toHaveBeenCalledOnce()
    } finally {
      monitor.abort()
      vi.useRealTimers()
    }
  })

  it('distingue retirada de saída voluntária após recarga e novo ingresso', async () => {
    const source = makeMockServer().source(['professor'], true)
    const signal = new AbortController().signal
    const initial = await source.load(signal)
    const participant = initial.participations[0]
    await source.action({ kind: 'remove', participationId: participant.id }, signal)
    const fresh = await source.load(signal)
    const removed = fresh.participations.find(({ id }) => id === participant.id)!
    expect(removed.connections.every(({ status }) => status === 'closed')).toBe(true)
    expect(participantState(removed, fresh.session.status, fresh.events, new Map())).toBe(
      'Retirado',
    )
    expect(
      participantState(
        { ...removed, status: 'pending' },
        fresh.session.status,
        fresh.events,
        new Map(),
      ),
    ).toBe('Aguardando')
    await expect(
      source.action({ kind: 'remove', participationId: participant.id }, signal),
    ).rejects.toMatchObject({ status: 409 })
    expect(fresh.events.filter(({ type }) => type === 'participant_removed')).toHaveLength(1)
  })
  it('calcula dois minutos de pendência sem mudar o estado da API', async () => {
    const data = await makeMockServer()
      .source(['professor'], true)
      .load(new AbortController().signal)
    const pending = data.events.find((event) => event.evidence?.status === 'pending')!
    const reference = Date.parse(pending.received_at)
    expect(evidenceLabel(pending, reference + 120_000)).toBe('Pendente')
    expect(evidenceLabel(pending, reference + 120_001)).toBe('Atrasada')
    expect(pending.evidence?.status).toBe('pending')
    const evidence = pending.evidence!
    expect(evidenceLabel({ ...pending, evidence: undefined }, reference)).toBe(
      'Sem print associado',
    )
    expect(
      evidenceLabel({ ...pending, evidence: { ...evidence, status: 'received' } }, reference),
    ).toBe('Recebida')
    expect(
      evidenceLabel({ ...pending, evidence: { ...evidence, status: 'received_late' } }, reference),
    ).toBe('Recebida com atraso')
    expect(
      evidenceLabel({ ...pending, evidence: { ...evidence, status: 'not_received' } }, reference),
    ).toBe('Não recebida')
    expect(
      evidenceLabel({ ...pending, evidence: { ...evidence, status: 'inconsistent' } }, reference),
    ).toBe('Inconsistente')
    expect(
      new Set(
        data.participations.map((item) =>
          participantState(item, data.session.status, data.events, new Map()),
        ),
      ),
    ).toEqual(new Set(['Aguardando', 'Em prova', 'Desconectado', 'Saiu', 'Encerrada']))
  })

  it('demonstra os cinco estados de evidência com alertas do cliente e mantém os eventos de servidor sem print', async () => {
    const data = await makeMockServer()
      .source(['professor'], true)
      .load(new AbortController().signal)
    const captured = data.events.filter(({ evidence }) => evidence)
    expect(new Set(captured.map(({ evidence }) => evidence?.status))).toEqual(
      new Set(['pending', 'received', 'received_late', 'not_received', 'inconsistent']),
    )
    for (const event of captured) {
      expect(event).toMatchObject({ origin: 'client', classification: 'alert' })
      if (event.type === 'process_started')
        expect(event).toMatchObject({
          blacklist_item: expect.any(String),
          data: { name: expect.any(String) },
        })
      else expect(event).toMatchObject({ type: 'clock_changed', data: { kind: 'clock' } })
    }
    expect(data.events.some(({ type }) => ['connection_lost', 'sequence_gap'].includes(type))).toBe(
      false,
    )
    const focus = data.events.find(({ type }) => type === 'window_focus_changed')!
    expect(focus).toMatchObject({ origin: 'client', classification: 'record' })
    expect(focus.evidence).toBeUndefined()
    const disconnected = data.events.find(({ type }) => type === 'participant_disconnected')!
    expect(disconnected).toMatchObject({ origin: 'server', classification: 'alert' })
    expect(disconnected.evidence).toBeUndefined()
    expect(
      Date.parse(disconnected.occurred_at) - Date.parse(String(disconnected.data.last_seen_at)),
    ).toBeGreaterThanOrEqual(15_000)
    const gap = data.events.find(({ type }) => type === 'event_chain_broken')!
    expect(gap).toMatchObject({
      origin: 'server',
      classification: 'alert',
      data: { reason: 'sequence_gap', missing_from: 12, missing_to: 14 },
    })
    expect(gap.evidence).toBeUndefined()
  })

  it('respeita dono, outro professor e coordenador com papel duplo', async () => {
    const server = makeMockServer()
    const signal = new AbortController().signal
    expect(canConduct(['professor'], true)).toBe(true)
    expect(canConduct(['professor'], false)).toBe(false)
    expect(canConduct(['professor', 'coordenador'], true)).toBe(false)
    await expect(server.source(['professor'], false).load(signal)).rejects.toMatchObject({
      status: 403,
    })
    const coordinator = server.source(['coordenador', 'professor'], false)
    await expect(coordinator.load(signal)).resolves.toHaveProperty('events')
    await expect(coordinator.action({ kind: 'end' }, signal)).rejects.toMatchObject({ status: 403 })
  })

  it('distingue a saída da conexão ativa de uma saída anterior ao reingresso', async () => {
    const data = await makeMockServer()
      .source(['professor'], true)
      .load(new AbortController().signal)
    const exit = data.events.find(({ type }) => type === 'participant_left')!
    const participant = data.participations.find(({ id }) => id === exit.participation_id)!
    const recentConnection = {
      ...participant.connections[0],
      id: 'outra-conexao',
      joined_at: new Date(Date.parse(exit.occurred_at) - 1000).toISOString(),
    }
    expect(
      participantState(
        { ...participant, connections: [...participant.connections, recentConnection] },
        'finished',
        data.events,
        new Map(),
      ),
    ).toBe('Saiu')
    expect(
      participantState(
        {
          ...participant,
          connections: [
            ...participant.connections,
            {
              ...recentConnection,
              joined_at: new Date(Date.parse(exit.occurred_at) + 1000).toISOString(),
            },
          ],
        },
        'finished',
        data.events,
        new Map(),
      ),
    ).toBe('Encerrada')
  })

  it('concilia o alerta entre REST e SSE e preserva revisão concorrente', async () => {
    const source = makeMockServer().source(['professor'], true)
    const base = await source.load(new AbortController().signal)
    const gap: LiveEvent = { ...base.events[0], id: 'alerta-na-janela' }
    const liveEvent = { ...gap, id: 'alerta-ao-vivo' }
    const response = deferred<typeof base>()
    let receive!: Parameters<LiveSource['stream']>[2]
    const monitor = observe({
      ...source,
      load: vi.fn().mockResolvedValueOnce(base).mockReturnValueOnce(response.promise),
      stream(signal, opened, listener) {
        receive = listener
        opened()
        return new Promise<void>((resolve) =>
          signal.addEventListener('abort', () => resolve(), { once: true }),
        )
      },
    })
    try {
      await vi.waitFor(() => expect(receive).toBeTypeOf('function'))
      receive({ type: 'event', event: gap })
      receive({
        type: 'event',
        event: { ...gap, reviewed_at: gap.received_at, reviewed_by: 'professor' },
      })
      response.resolve({ ...base, events: [...base.events, gap] })
      await vi.waitFor(() => expect(monitor.status).toHaveBeenLastCalledWith('live'))
      const events: LiveEvent[] = monitor.snapshot.mock.lastCall?.[0].events
      expect(events.filter(({ id }) => id === gap.id)).toEqual([
        expect.objectContaining({ reviewed_by: 'professor' }),
      ])
      expect(monitor.alert).not.toHaveBeenCalled()
      receive({
        type: 'event',
        event: {
          ...gap,
          id: 'registro',
          type: 'monitoring_started',
          classification: 'record',
          classification_divergence: false,
          data: {},
          evidence: undefined,
          blacklist_item: undefined,
        },
      })
      expect(monitor.alert).not.toHaveBeenCalled()
      receive({ type: 'event', event: liveEvent })
      receive({ type: 'event', event: liveEvent })
      receive({ type: 'event', event: { ...liveEvent, reviewed_at: gap.received_at } })
      expect(monitor.alert).toHaveBeenCalledExactlyOnceWith(liveEvent)
      const divergence: LiveEvent = {
        ...gap,
        id: 'divergencia',
        type: 'clock_changed',
        classification: 'record',
        classification_divergence: true,
        data: { kind: 'clock', shift_seconds: 12 },
        evidence: undefined,
      }
      receive({ type: 'event', event: divergence })
      expect(monitor.alert).toHaveBeenCalledTimes(2)
      expect(monitor.alert).toHaveBeenLastCalledWith(divergence)
    } finally {
      monitor.abort()
    }
  })

  it('recupera evento persistido durante a queda e volta a ouvir após a recarga', async () => {
    vi.useFakeTimers()
    const server = makeMockServer()
    const source = server.source(['professor'], true)
    const load = vi.spyOn(source, 'load')
    let receive!: Parameters<LiveSource['stream']>[2]
    const originalStream = source.stream
    const stream = vi.spyOn(source, 'stream').mockImplementation((signal, opened, listener) => {
      receive = listener
      return originalStream(signal, opened, listener)
    })
    const monitor = observe(source)
    try {
      await vi.advanceTimersByTimeAsync(0)
      const initialEvents: LiveEvent[] = monitor.snapshot.mock.lastCall?.[0].events
      const initialIds = initialEvents.map(({ id }) => id)
      expect(monitor.status).toHaveBeenLastCalledWith('live')
      server.disconnect()
      await vi.advanceTimersByTimeAsync(0)
      expect(monitor.status.mock.lastCall?.[0]).toBe('retrying')
      load.mockRejectedValueOnce(new Error('REST indisponível'))
      await vi.advanceTimersByTimeAsync(1000)
      expect(stream).toHaveBeenCalledTimes(1)
      expect(monitor.snapshot.mock.lastCall?.[0].events).toEqual(initialEvents)
      await vi.advanceTimersByTimeAsync(2000)
      expect(monitor.status).toHaveBeenLastCalledWith('live')
      expect(load.mock.invocationCallOrder[3]).toBeLessThan(stream.mock.invocationCallOrder[1])
      const recovered: LiveEvent[] = monitor.snapshot.mock.lastCall?.[0].events
      const newEvents = recovered.filter(({ id }) => !initialIds.includes(id))
      expect(newEvents).toEqual([
        expect.objectContaining({
          type: 'event_chain_broken',
          origin: 'server',
          classification: 'alert',
          data: { reason: 'sequence_gap', missing_from: 31, missing_to: 32 },
        }),
      ])
      const [gap] = newEvents
      expect(gap.evidence).toBeUndefined()
      expect(recovered).toEqual([...initialEvents, gap])
      receive({ type: 'event', event: gap })
      expect(monitor.snapshot.mock.lastCall?.[0].events).toEqual(recovered)
      expect(monitor.alert).not.toHaveBeenCalled()
      server.alert()
      expect(monitor.alert).toHaveBeenCalledTimes(1)
      monitor.abort()
      expect(stream.mock.lastCall?.[0].aborted).toBe(true)
    } finally {
      monitor.abort()
      vi.useRealTimers()
    }
  })
})
