import {
  canConduct,
  evidenceLabel,
  participantState,
  type LiveEvent,
  type LiveSource,
} from '@/features/live/model'
import { makeMockServer } from '@/features/live/mock'
import { watchLive } from '@/features/live/watch'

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
  it('calcula dois minutos de pendência sem mudar o estado da API', async () => {
    const data = await makeMockServer()
      .source(['professor'], true)
      .load(new AbortController().signal)
    const pending = data.events.find((event) => event.evidence?.status === 'pending')!
    const reference = Date.parse(pending.received_at)
    expect(evidenceLabel(pending, reference + 120_000)).toBe('Pendente')
    expect(evidenceLabel(pending, reference + 120_001)).toBe('Atrasada')
    expect(pending.evidence?.status).toBe('pending')
    expect(
      new Set(
        data.participations.map((item) =>
          participantState(item, data.session.status, data.events, new Map()),
        ),
      ),
    ).toEqual(new Set(['Aguardando', 'Em prova', 'Desconectado', 'Saiu', 'Encerrada']))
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
      receive({ type: 'event', event: liveEvent })
      receive({ type: 'event', event: liveEvent })
      receive({ type: 'event', event: { ...liveEvent, reviewed_at: gap.received_at } })
      expect(monitor.alert).toHaveBeenCalledExactlyOnceWith(liveEvent)
    } finally {
      monitor.abort()
    }
  })

  it('recupera evento persistido durante a queda e volta a ouvir após a recarga', async () => {
    vi.useFakeTimers()
    const server = makeMockServer()
    const source = server.source(['professor'], true)
    const load = vi.spyOn(source, 'load')
    const stream = vi.spyOn(source, 'stream')
    const monitor = observe(source)
    try {
      await vi.advanceTimersByTimeAsync(0)
      const initialCount = monitor.snapshot.mock.lastCall?.[0].events.length
      expect(monitor.status).toHaveBeenLastCalledWith('live')
      server.disconnect()
      await vi.advanceTimersByTimeAsync(0)
      expect(monitor.status.mock.lastCall?.[0]).toBe('retrying')
      load.mockRejectedValueOnce(new Error('REST indisponível'))
      await vi.advanceTimersByTimeAsync(1000)
      expect(stream).toHaveBeenCalledTimes(1)
      expect(monitor.snapshot.mock.lastCall?.[0].events).toHaveLength(initialCount)
      await vi.advanceTimersByTimeAsync(2000)
      expect(monitor.status).toHaveBeenLastCalledWith('live')
      expect(load.mock.invocationCallOrder[3]).toBeLessThan(stream.mock.invocationCallOrder[1])
      expect(monitor.snapshot.mock.lastCall?.[0].events).toHaveLength(initialCount + 1)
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
