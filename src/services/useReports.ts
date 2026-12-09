import { useCallback, useEffect, useRef, useState } from 'react'
import { errorStatus } from '@/features/live/model'
import {
  isGenerating,
  listReports,
  requestReport,
  type Report,
  type ReportRequest,
} from './reports'

const pollInterval = 3000

function mergeReports(previous: Report[], fresh: Report[]) {
  const byId = new Map(previous.map((entry) => [entry.id, entry]))
  for (const entry of fresh) {
    const current = byId.get(entry.id)
    if (
      current &&
      (!isGenerating(current) || (current.status === 'processing' && entry.status === 'pending'))
    )
      continue
    byId.set(entry.id, entry)
  }
  return [...byId.values()].sort((a, b) => Date.parse(b.requested_at) - Date.parse(a.requested_at))
}

// O consumidor usa a chave da sessão para desmontar o contexto inteiro ao trocá-la.
export function useReports(id: string) {
  const [reports, setReports] = useState<Report[]>()
  const [error, setError] = useState<unknown>()
  const [requestError, setRequestError] = useState<unknown>()
  const [requesting, setRequesting] = useState(false)
  const lifetime = useRef<AbortController>(null)
  const reading = useRef<AbortController>(null)
  const writing = useRef<AbortController>(null)
  const reload = useCallback(async () => {
    const controller = lifetime.current
    if (!controller || controller.signal.aborted || reading.current === controller) return
    reading.current = controller
    try {
      const entries = await listReports(id, controller.signal)
      if (controller.signal.aborted) return
      setReports((previous) => mergeReports(previous ?? [], entries))
      setError(undefined)
    } catch (failure) {
      if (controller.signal.aborted) return
      const status = errorStatus(failure)
      if (status === 401 || status === 403 || status === 404) setReports(undefined)
      setError(failure)
    } finally {
      if (reading.current === controller) reading.current = null
    }
  }, [id])

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    void reload()
    return () => controller.abort()
  }, [reload])

  const polling = reports?.some(isGenerating) ?? false
  useEffect(() => {
    if (!polling) return
    const timer = window.setInterval(() => void reload(), pollInterval)
    return () => window.clearInterval(timer)
  }, [polling, reload])

  async function submit(payload: ReportRequest) {
    const controller = lifetime.current
    if (!controller || controller.signal.aborted || writing.current === controller) return
    writing.current = controller
    setRequesting(true)
    setRequestError(undefined)
    try {
      const entry = await requestReport(id, payload, controller.signal)
      if (controller.signal.aborted) return
      setReports((previous) => mergeReports(previous ?? [], [entry]))
      void reload()
    } catch (failure) {
      if (!controller.signal.aborted) setRequestError(failure)
    } finally {
      if (writing.current === controller) writing.current = null
      if (!controller.signal.aborted) setRequesting(false)
    }
  }

  return { reports, error, requestError, requesting, reload, submit }
}
