import { env } from '@/config/env'
import { session } from '@/features/auth/session'
import { errorStatus, LiveError } from '@/features/live/model'
import { http } from '@/services/http/cliente'
import { findMockSession, findMockSessionServer, sessionsEndpoint } from '@/services/sessions'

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

function mockReportStatus(report: Report): Report {
  const age = Date.now() - Date.parse(report.requested_at)
  return { ...report, status: age >= 6000 ? 'ready' : age >= 3000 ? 'processing' : 'pending' }
}

async function mockReportSession(id: string, signal: AbortSignal) {
  signal.throwIfAborted()
  const claims = session.getClaims()
  if (!claims?.sub) throw new LiveError(401, 'Sua sessão expirou. Entre novamente.')
  const roles = claims.realm_access?.roles ?? []
  const teacher = { id: claims.sub, name: claims.name ?? 'Conta autenticada' }
  const coordinator = roles.includes('coordenador')
  const assessment = findMockSession(id, teacher, coordinator)
  const server = assessment && findMockSessionServer(id, teacher, coordinator)
  if (!assessment || !server) throw new LiveError(404, 'Sessão não encontrada.')
  return server.source(roles, assessment.teacher.id === teacher.id).load(signal)
}

export async function listReports(id: string, signal: AbortSignal) {
  if (env.mockResources) {
    await mockReportSession(id, signal)
    return (reports.get(id) ?? []).map(mockReportStatus)
  }
  await token(signal)
  return (await http.get<Report[]>(path(id), { signal, timeout: 12000 })).data
}

export async function requestReport(id: string, payload: ReportRequest, signal: AbortSignal) {
  if (env.mockResources) {
    const snapshot = await mockReportSession(id, signal)
    if (
      payload.type === 'individual' &&
      !snapshot.participations.some((item) => item.id === payload.participation_id)
    )
      throw new LiveError(422, 'Participação inválida para esta sessão.')
    const entry: Report = {
      ...payload,
      id: crypto.randomUUID(),
      session_id: id,
      status: 'pending',
      requested_at: new Date().toISOString(),
      requested_by: session.getClaims()?.name ?? snapshot.session.teacher.name,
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
  if (import.meta.env.VITE_DATA_SOURCE !== 'api' && env.mockResources) {
    const report = Array.from(reports.values())
      .flat()
      .find((entry) => entry.id === id)
    if (!report) throw new ReportDownloadError(404)
    await mockReportSession(report.session_id, signal)
    if (mockReportStatus(report).status !== 'ready') throw new ReportDownloadError(409)
    const { syntheticReport } = await import('./mockReportPdf')
    const blob = await syntheticReport(report)
    signal.throwIfAborted()
    savePdf(blob, `demonstracao-${report.type}-${report.id}.pdf`)
    return
  }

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
  savePdf(
    blob,
    filename.length <= 180 && /[^.]\.pdf$/i.test(filename) ? filename : `relatorio-${key}.pdf`,
  )
}

function savePdf(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = filename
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
