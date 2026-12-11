import {
  errorStatus,
  isAlert,
  mergeEvent,
  type Change,
  type LiveEvent,
  type LiveSource,
  type ParticipantExit,
  type Snapshot,
} from './model'

export type ConnectionState = 'loading' | 'connecting' | 'live' | 'retrying' | 'error'

export function watchLive(
  source: LiveSource,
  signal: AbortSignal,
  callbacks: {
    snapshot: (snapshot: Snapshot, exits: ReadonlyMap<string, ParticipantExit>) => void
    status: (state: ConnectionState, error?: unknown) => void
    alert: (event: LiveEvent) => void
    codeChanged: (occurredAt: string) => void
  },
) {
  let snapshot: Snapshot | undefined
  let attempt: AbortController | undefined
  let reconcile: (() => void) | undefined
  let applyReview: ((event: LiveEvent) => void) | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let failures = 0
  let reconnecting = false
  let terminal = false
  const exits = new Map<string, ParticipantExit>()
  const knownEvents = new Set<string>()

  function publish() {
    if (snapshot) callbacks.snapshot(snapshot, new Map(exits))
  }

  function updateEvent(event: LiveEvent, notify = false) {
    if (!snapshot || signal.aborted) return
    const previous = snapshot.events.find((item) => item.id === event.id)
    snapshot = {
      ...snapshot,
      events: [
        ...snapshot.events.filter((item) => item.id !== event.id),
        mergeEvent(previous, event),
      ],
    }
    publish()
    if (notify && !knownEvents.has(event.id) && isAlert(event) && !event.reviewed_at) {
      callbacks.alert(event)
    }
    knownEvents.add(event.id)
  }

  function stop() {
    clearTimeout(retry)
    attempt?.abort()
  }

  function connect() {
    stop()
    if (signal.aborted || terminal || document.visibilityState === 'hidden') return
    const controller = new AbortController()
    attempt = controller
    const active = () => !controller.signal.aborted
    let opened = false
    let live = false
    let syncing = false
    let invalidated = false
    let buffered = new Map<string, LiveEvent>()

    function fail(error: unknown) {
      if (!active()) return
      controller.abort()
      const status = errorStatus(error)
      if (status === 403 || status === 404 || status === 401) {
        terminal = true
        callbacks.status('error', error)
        return
      }
      reconnecting = true
      callbacks.status('retrying', error)
      retry = setTimeout(connect, Math.min(1000 * 2 ** failures++, 8000))
    }

    async function reload() {
      if (!active()) return
      if (syncing) {
        invalidated = true
        return
      }
      syncing = true
      try {
        const fresh = await source.load(controller.signal)
        if (!active()) return
        const previousEvents = new Map(snapshot?.events.map((event) => [event.id, event]))
        const events = new Map(
          fresh.events.map((event) => [event.id, mergeEvent(previousEvents.get(event.id), event)]),
        )
        for (const event of buffered.values()) {
          events.set(event.id, mergeEvent(event, events.get(event.id) ?? event))
        }
        buffered = new Map()
        for (const id of events.keys()) knownEvents.add(id)
        snapshot = { ...fresh, events: [...events.values()] }
        publish()
        syncing = false
        if (invalidated) {
          invalidated = false
          void reload()
        } else if (opened) {
          failures = 0
          reconnecting = false
          live = true
          callbacks.status('live')
        }
      } catch (error) {
        fail(error)
      }
    }

    function receive(change: Change) {
      if (!active()) return
      if (change.type === 'event') {
        if (syncing) {
          buffered.set(change.event.id, mergeEvent(buffered.get(change.event.id), change.event))
        }
        if (!syncing || (opened && !reconnecting && live)) updateEvent(change.event, true)
        return
      }
      if (
        change.type === 'participant' &&
        (change.kind === 'left' || change.kind === 'removed') &&
        change.connectionId
      ) {
        exits.set(change.participationId, {
          connectionId: change.connectionId,
          occurredAt: change.occurredAt,
          kind: change.kind,
        })
      }
      if (change.type === 'session' && change.kind === 'code_changed')
        callbacks.codeChanged(change.occurredAt)
      void reload()
    }

    reconcile = () => void reload()
    applyReview = (event) => {
      if (syncing && active()) buffered.set(event.id, mergeEvent(buffered.get(event.id), event))
      updateEvent(event)
    }
    callbacks.status(reconnecting ? 'retrying' : 'connecting')
    void reload().then(() => {
      if (!active()) return
      void Promise.resolve()
        .then(() =>
          source.stream(
            controller.signal,
            () => {
              opened = true
              void reload()
            },
            receive,
          ),
        )
        .then(() => fail(new Error('Conexão encerrada.')), fail)
    })
  }

  function onVisibility() {
    if (terminal) return
    if (document.visibilityState === 'hidden') {
      stop()
      reconnecting = true
      callbacks.status('retrying')
    } else {
      connect()
    }
  }

  document.addEventListener('visibilitychange', onVisibility)
  signal.addEventListener(
    'abort',
    () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    },
    { once: true },
  )
  connect()

  return {
    reconcile: () => reconcile?.(),
    updateEvent(event: LiveEvent) {
      applyReview?.(event)
    },
  }
}
