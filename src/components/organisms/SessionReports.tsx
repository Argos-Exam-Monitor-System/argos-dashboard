import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'
import { ResourceError } from '@/components/molecules/ResourceError'
import { env } from '@/config/env'
import type { Participation } from '@/services/participations'
import {
  downloadReport,
  reportError,
  ReportDownloadError,
  type Report,
  type ReportStatus,
} from '@/services/reports'
import { useReports } from '@/services/useReports'

const labels: Record<ReportStatus, string> = {
  pending: 'Pendente',
  processing: 'Processando',
  ready: 'Pronto',
  failed: 'Falhou',
}
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function SessionReports({
  id,
  participations,
  requestTarget,
}: {
  id: string
  participations: Participation[]
  requestTarget?: HTMLElement | null
}) {
  const result = useReports(id)
  const [type, setType] = useState<Report['type']>('general')
  const [person, setPerson] = useState('')
  const [downloading, setDownloading] = useState<string>()
  const [downloadFailure, setDownloadFailure] = useState('')
  const [retryAfter, setRetryAfter] = useState<{ id: string; at: number }>()
  const lifetime = useRef<AbortController>(null)
  const activeDownload = useRef<AbortController>(null)

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!retryAfter) return
    const timer = window.setTimeout(
      () => setRetryAfter(undefined),
      Math.max(0, retryAfter.at - Date.now()),
    )
    return () => window.clearTimeout(timer)
  }, [retryAfter])

  async function download(report: Report) {
    const controller = lifetime.current
    if (
      !controller ||
      controller.signal.aborted ||
      activeDownload.current === controller ||
      report.status !== 'ready' ||
      retryAfter?.id === report.id
    )
      return
    activeDownload.current = controller
    setDownloading(report.id)
    setDownloadFailure('')
    try {
      await downloadReport(report.id, controller.signal)
    } catch (failure) {
      if (controller.signal.aborted) return
      const at = failure instanceof ReportDownloadError ? failure.retryAt : undefined
      if (at) setRetryAfter({ id: report.id, at })
      setDownloadFailure(
        reportError(failure, 'Não foi possível baixar o PDF.') +
          (at ? ` Tente novamente após ${date.format(at)}.` : ''),
      )
    } finally {
      if (activeDownload.current === controller) activeDownload.current = null
      if (!controller.signal.aborted) setDownloading(undefined)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (type === 'general') void result.submit({ type })
    else if (participations.some(({ id }) => id === person)) {
      void result.submit({ type, participation_id: person })
    }
  }

  const request = result.reports && (
    <form className="t30-filter report-request" onSubmit={submit} aria-label="Solicitar relatório">
      <label>
        Tipo de PDF
        <select
          className="project-select"
          value={type}
          onChange={(event) =>
            setType(event.target.value === 'individual' ? 'individual' : 'general')
          }
        >
          <option value="general">PDF geral</option>
          <option value="individual">PDF individual</option>
        </select>
      </label>
      {type === 'individual' && (
        <label>
          Participante
          <select
            className="project-select"
            required
            value={person}
            onChange={(event) => setPerson(event.target.value)}
          >
            <option value="">Selecione</option>
            {participations.map((item) => (
              <option key={item.id} value={item.id}>
                {item.participant.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        className="login-action icon-action"
        disabled={result.requesting || (type === 'individual' && !person)}
      >
        <InterfaceIcon name="report" />
        {result.requesting ? 'Solicitando…' : 'Gerar relatório'}
      </button>
    </form>
  )
  const list = (
    <>
      {result.requestError !== undefined && (
        <p role="alert">
          {reportError(
            result.requestError,
            'Não foi possível confirmar o pedido. Atualize a lista antes de solicitar outro PDF.',
          )}
        </p>
      )}
      {result.error !== undefined && (
        <ResourceError
          message={reportError(result.error, 'Não foi possível atualizar os pedidos.')}
          retry={result.reload}
        />
      )}
      {!result.error && !result.reports && (
        <EstadoConsulta estado="carregando" mensagem="Carregando relatórios…" />
      )}
      {result.reports?.length === 0 && (
        <EstadoConsulta estado="vazio" mensagem="Ainda não há pedidos para esta sessão." />
      )}
      {downloadFailure && <p role="alert">{downloadFailure}</p>}
      {Boolean(result.reports?.length) && (
        <ul
          className="t30-list report-orders"
          aria-label="Lista de pedidos de relatório"
          tabIndex={requestTarget === undefined ? undefined : 0}
        >
          {result.reports?.map((report) => (
            <li key={report.id}>
              <div>
                <strong>{report.type === 'general' ? 'PDF geral' : 'PDF individual'}</strong>
                <p className="t17-muted">
                  <time dateTime={report.requested_at}>
                    {date.format(new Date(report.requested_at))}
                  </time>
                  {report.type === 'individual' &&
                    ` · ${participations.find(({ id }) => id === report.participation_id)?.participant.name ?? report.participation_id}`}
                  {report.pages !== undefined && ` · ${report.pages} pág.`}
                </p>
                {report.status === 'failed' && (
                  <p>{report.error || 'Não foi possível gerar o relatório.'}</p>
                )}
              </div>
              <div className="t30-row-actions">
                <span className="session-status" data-report-status={report.status} role="status">
                  {labels[report.status]}
                </span>
                {report.status === 'ready' &&
                  (env.mockResources ? (
                    <small>PDF disponível no modo API</small>
                  ) : (
                    <button
                      type="button"
                      className="t17-secondary icon-action"
                      disabled={Boolean(downloading) || retryAfter?.id === report.id}
                      onClick={() => void download(report)}
                    >
                      <InterfaceIcon name="download" />
                      {downloading === report.id ? 'Baixando…' : 'Baixar'}
                    </button>
                  ))}
                {report.status === 'failed' && (
                  <button
                    type="button"
                    className="t17-secondary"
                    disabled={result.requesting}
                    onClick={() =>
                      void result.submit(
                        report.type === 'general'
                          ? { type: 'general' }
                          : { type: 'individual', participation_id: report.participation_id },
                      )
                    }
                  >
                    Tentar de novo
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
  const toolbar = (
    <div className="t17-section-heading t30-toolbar">
      <h2>Pedidos de relatório</h2>
      <button
        type="button"
        className="t17-secondary icon-action"
        onClick={() => void result.reload()}
      >
        <InterfaceIcon name="refresh" />
        Atualizar pedidos
      </button>
    </div>
  )
  const inlineRequest = requestTarget === undefined
  return (
    <section
      className={inlineRequest ? 'report-orders-panel t30-panel' : 'report-orders-panel'}
      aria-label="Pedidos de relatório"
    >
      {toolbar}
      {inlineRequest ? request : requestTarget && createPortal(request, requestTarget)}
      {list}
    </section>
  )
}
