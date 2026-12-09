import { env } from '@/config/env'
import { session } from '@/features/auth/session'
import { errorStatus, LiveError } from '@/features/live/model'
import { http } from '@/services/http/cliente'
import { sessionsEndpoint } from '@/services/sessions'

export type ReportRequest = { type: 'general' } | { type: 'individual'; participation_id: string }
export type ReportStatus = 'pending' | 'processing' | 'ready' | 'failed'
export type Report = {
  id: string
  status: ReportStatus
  session_id: string
  requested_at: string
  requested_by: string
  error?: string
  pages?: number
} & ReportRequest

const reports = new Map<string, Report[]>()
const path = (id: string) => `${sessionsEndpoint}/${encodeURIComponent(id)}/reports`

async function token(signal: AbortSignal, minValidity = 30) {
  signal.throwIfAborted()
  const access = await session.accessToken(minValidity)
  signal.throwIfAborted()
  if (!access) throw new LiveError(401, 'Sua sessão expirou. Entre novamente.')
  return access
}

export function isGenerating(report: Report) {
  return report.status === 'pending' || report.status === 'processing'
}

export async function listReports(id: string, signal: AbortSignal) {
  if (env.mockResources) {
    const now = Date.now()
    return (reports.get(id) ?? []).map((report): Report => {
      const age = now - Date.parse(report.requested_at)
      return { ...report, status: age >= 6000 ? 'ready' : age >= 3000 ? 'processing' : 'pending' }
    })
  }
  await token(signal)
  return (await http.get<Report[]>(path(id), { signal, timeout: 12000 })).data
}

export async function requestReport(id: string, payload: ReportRequest, signal: AbortSignal) {
  if (env.mockResources) {
    const entry: Report = {
      ...payload,
      id: crypto.randomUUID(),
      session_id: id,
      status: 'pending',
      requested_at: new Date().toISOString(),
      requested_by: 'Demonstração',
    }
    reports.set(id, [entry, ...(reports.get(id) ?? [])])
    return entry
  }
  await token(signal)
  return (await http.post<Report>(path(id), payload, { signal, timeout: 12000 })).data
}

export class ReportDownloadError extends LiveError {
  readonly retryAt?: number

  constructor(status: number, retryAt?: number) {
    super(status, 'Não foi possível baixar o PDF.')
    this.retryAt = retryAt
  }
}

export async function downloadReport(id: string, signal: AbortSignal) {
  const key = encodeURIComponent(id)
  const url = `${env.apiBaseUrl?.replace(/\/+$/, '') ?? ''}/api/v1/reports/${key}/download`
  const get = async (minValidity: number) =>
    fetch(url, {
      headers: {
        Authorization: `Bearer ${await token(signal, minValidity)}`,
        Accept: 'application/pdf',
      },
      signal,
    })
  let response = await get(30)
  if (response.status === 401) response = await get(-1)
  if (!response.ok) {
    const retry = response.headers.get('Retry-After')
    const now = Date.now()
    const retryAt = retry && (/^\d+$/.test(retry) ? now + Number(retry) * 1000 : Date.parse(retry))
    throw new ReportDownloadError(response.status, retryAt && retryAt > now ? retryAt : undefined)
  }
  const blob = await response.blob()
  if (blob.type.split(';')[0] !== 'application/pdf' || !blob.size) {
    throw new ReportDownloadError(502)
  }
  signal.throwIfAborted()
  const header = response.headers.get('Content-Disposition') ?? ''
  const plain = /(?:^|;)\s*filename\s*=\s*(?:"([^"]*)"|([^;]*))/i.exec(header)
  const encoded = /(?:^|;)\s*filename\*\s*=\s*UTF-8'[^']*'([^;]+)/i.exec(header)
  let filename = plain?.[1] ?? plain?.[2] ?? ''
  if (encoded) {
    try {
      filename = decodeURIComponent(encoded[1].trim())
    } catch {
      // Um valor inválido mantém a alternativa simples.
    }
  }
  filename = filename.replace(/[^\p{L}\p{N} ._-]/gu, '_').trim()
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download =
    filename.length <= 180 && /[^.]\.pdf$/i.test(filename) ? filename : `relatorio-${key}.pdf`
  try {
    document.body.append(anchor)
    anchor.click()
  } finally {
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
  }
}

export function reportError(error: unknown, fallback: string) {
  const status = errorStatus(error)
  if (status === 401) return 'Sua sessão expirou. Entre novamente.'
  if (status === 403) return 'Você não tem acesso a este recurso.'
  if (status === 404) return 'Recurso não encontrado.'
  if (status === 409) return 'O relatório ainda não está pronto para download.'
  if (status === 503) return 'O armazenamento está temporariamente indisponível.'
  return fallback
}
