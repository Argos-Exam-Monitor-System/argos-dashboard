import {
  fetchEventSource,
  EventStreamContentType,
  type EventSourceMessage,
} from '@microsoft/fetch-event-source'
import { env } from '@/config/env'
import { session } from '@/features/auth/session'
import {
  LiveError,
  errorStatus,
  type Change,
  type LiveEvent,
  type LiveSource,
} from '@/features/live/model'
import { http } from '@/services/http/cliente'
import { decideParticipation, type Participation } from '@/services/participations'
import { sessionsEndpoint, type AccessCode, type AssessmentSession } from '@/services/sessions'

export const sessionUuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

function apiUrl(path: string) {
  return `${env.apiBaseUrl?.replace(/\/+$/, '') ?? ''}${path}`
}

async function token(signal: AbortSignal, force = false) {
  signal.throwIfAborted()
  const access = await session.accessToken(force ? -1 : 30)
  signal.throwIfAborted()
  if (!access) throw new LiveError(401, 'Sua sessão expirou. Entre novamente.')
  return access
}

function readChange(message: EventSourceMessage, sessionId: string): Change | undefined {
  if (!['evento', 'alerta', 'participante', 'sessao'].includes(message.event)) return
  try {
    const data = JSON.parse(message.data)
    if (
      (message.event === 'evento' || message.event === 'alerta') &&
      typeof data?.id === 'string' &&
      typeof data.type === 'string' &&
      Number.isFinite(Date.parse(data.occurred_at)) &&
      Number.isFinite(Date.parse(data.received_at)) &&
      ['alert', 'record'].includes(data.classification)
    )
      return { type: 'event', event: data }
    if (
      message.event === 'participante' &&
      typeof data?.participation_id === 'string' &&
      [
        'requested',
        'approved',
        'rejected',
        'connected',
        'disconnected',
        'left',
        'removed',
      ].includes(data.kind)
    ) {
      return {
        type: 'participant',
        kind: data.kind,
        participationId: data.participation_id,
        connectionId: data.connection_id,
        occurredAt: data.occurred_at,
      }
    }
    if (
      message.event === 'sessao' &&
      data?.session_id === sessionId &&
      ['started', 'ended', 'deadline_changed', 'code_changed'].includes(data.kind)
    ) {
      return { type: 'session', kind: data.kind, occurredAt: data.occurred_at }
    }
  } catch {
    // Mensagens inválidas não interrompem a assinatura.
  }
}

export function apiLiveSource(id: string): LiveSource {
  const endpoint = `${sessionsEndpoint}/${id}`
  let refreshedStream = false
  async function get<T>(path: string, signal: AbortSignal, params?: Record<string, number>) {
    return (await http.get<T>(path, { signal, params, timeout: 12_000 })).data
  }

  async function listEvents(signal: AbortSignal) {
    const events = new Map<string, LiveEvent>()
    let page = 0
    let totalPages: number
    do {
      const result = await get<{ items: LiveEvent[]; total_pages: number }>(
        `${endpoint}/events`,
        signal,
        { page, size: 200 },
      )
      for (const event of result.items) events.set(event.id, event)
      totalPages = result.total_pages
      page++
    } while (page < totalPages)
    return [...events.values()]
  }

  async function load(signal: AbortSignal) {
    const [assessment, participations, events] = await Promise.all([
      get<AssessmentSession>(endpoint, signal),
      get<Participation[]>(`${endpoint}/participations`, signal),
      listEvents(signal),
    ])
    return { session: assessment, participations, events }
  }

  return {
    async load(signal) {
      await token(signal)
      try {
        return await load(signal)
      } catch (error) {
        if (errorStatus(error) !== 401) throw error
        await token(signal, true)
        return load(signal)
      }
    },
    async stream(signal, opened, receive) {
      const access = await token(signal)
      try {
        await fetchEventSource(apiUrl(`${endpoint}/stream`), {
          headers: { Authorization: `Bearer ${access}` },
          signal,
          openWhenHidden: true,
          async onopen(response) {
            if (!response.ok)
              throw new LiveError(response.status, 'Não foi possível abrir o stream.')
            if (
              response.status !== 200 ||
              response.headers.get('content-type')?.split(';')[0]?.trim() !==
                EventStreamContentType ||
              !response.body
            ) {
              throw new LiveError(502, 'A API retornou uma resposta inválida para o stream.')
            }
            refreshedStream = false
            opened()
          },
          onmessage(message) {
            const change = readChange(message, id)
            if (change) receive(change)
          },
          onerror(error) {
            // A nova tentativa sempre passa pelo snapshot REST.
            throw error
          },
        })
      } catch (error) {
        if (refreshedStream || errorStatus(error) !== 401) throw error
        refreshedStream = true
        await token(signal, true)
        throw new LiveError(503, 'Reconectando com o token renovado.')
      }
    },
    async action(action, signal) {
      await token(signal)
      if (action.kind === 'approve' || action.kind === 'reject' || action.kind === 'remove')
        return decideParticipation(action.participationId, action.kind, signal)
      if (action.kind === 'review')
        return (
          await http.post<LiveEvent>(
            `/api/v1/events/${encodeURIComponent(action.eventId)}/reviewed`,
            undefined,
            { signal },
          )
        ).data
      if (action.kind === 'deadline')
        return (
          await http.patch<AssessmentSession>(
            `${endpoint}/deadline`,
            { deadline: action.deadline },
            { signal },
          )
        ).data
      if (action.kind === 'code')
        return (await http.post<AccessCode>(`${endpoint}/code`, undefined, { signal })).data
      return (await http.post<AssessmentSession>(`${endpoint}/end`, undefined, { signal })).data
    },
    async evidence(evidenceId, signal) {
      const url = apiUrl(`/api/v1/evidence/${encodeURIComponent(evidenceId)}/content`)
      const request = async (force: boolean) =>
        fetch(url, {
          headers: { Authorization: `Bearer ${await token(signal, force)}`, Accept: 'image/jpeg' },
          signal,
        })
      let response = await request(false)
      if (response.status === 401) response = await request(true)
      if (!response.ok)
        throw new LiveError(response.status, 'Não foi possível obter o print pela API.')
      const blob = await response.blob()
      if (blob.type !== 'image/jpeg' || !blob.size) throw new LiveError(502, 'JPEG indisponível.')
      return blob
    },
  }
}
