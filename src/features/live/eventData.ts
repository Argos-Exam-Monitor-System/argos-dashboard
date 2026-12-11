import type { LiveEvent } from '@/features/live/model'

// Apresentação dos campos de `data` conforme o contrato de eventos e integridade do argos-infra.
// Os valores vêm do cliente ou da API e são sempre mostrados como texto.

export type EventDetail = { key: string; label: string; value: string; known: boolean }

const summaryLimit = 120

const labels = new Map<string, string>([
  ['url', 'Endereço'],
  ['browser', 'Navegador'],
  ['name', 'Nome'],
  ['original_name', 'Nome original'],
  ['path', 'Caminho'],
  ['signer', 'Assinante'],
  ['command_line', 'Linha de comando'],
  ['window_title', 'Título da janela'],
  ['pid', 'PID do processo'],
  ['process_count', 'Quantidade de processos'],
  ['extension_id', 'ID da extensão'],
  ['version', 'Versão'],
  ['source', 'Origem da instalação'],
  ['shift_seconds', 'Ajuste do relógio'],
  ['from', 'Fuso anterior'],
  ['to', 'Fuso novo'],
  ['offset_minutes_from', 'Diferença de UTC anterior'],
  ['offset_minutes_to', 'Diferença de UTC nova'],
  ['monitors', 'Monitores ativos'],
  ['previous', 'Monitores na leitura anterior'],
  ['drive', 'Unidade'],
  ['bus', 'Ligação'],
  ['focused', 'Janela em foco na leitura'],
  ['still_active', 'Captura de ocorrência em andamento'],
  ['already_open', 'Já aberta no início ou na troca da blacklist'],
  ['already_running', 'Já aberto no início ou na troca da blacklist'],
  ['already_installed', 'Já instalada no início ou na troca da blacklist'],
  ['already_connected', 'Já conectado no início do monitoramento'],
  ['already_attached', 'Já ligado no início do monitoramento'],
  ['last_seen_at', 'Último sinal'],
  ['from_sequence', 'Sequência inicial'],
  ['to_sequence', 'Sequência final'],
  ['unsigned_events', 'Eventos sem assinatura'],
  ['sequence', 'Sequência'],
  ['missing_from', 'Sequência ausente a partir de'],
  ['missing_to', 'Sequência ausente até'],
  ['previous_last_sequence', 'Última sequência anterior'],
  ['reported_last_sequence', 'Última sequência informada'],
  ['event_id', 'ID do evento'],
  ['rejected_event_id', 'ID do evento recusado'],
  ['evidence_id', 'ID da evidência'],
  ['previous_connection_id', 'Conexão anterior'],
  ['other_connection_id', 'Outra conexão aberta'],
  ['removed_by', 'Professor responsável (ID)'],
])

const browsers = new Map([
  ['chrome', 'Google Chrome'],
  ['edge', 'Microsoft Edge'],
])
const sources = new Map([
  ['store', 'Loja oficial'],
  ['developer', 'Modo de desenvolvedor'],
  ['command_line', 'Linha de comando'],
  ['external', 'Instalação externa'],
])
const buses = new Map([
  ['usb', 'USB'],
  ['sd', 'Cartão SD'],
  ['other', 'Outra'],
])
const storageKinds = new Map([
  ['removable', 'Pendrive ou cartão'],
  ['external', 'Disco externo'],
])
const clockKinds = new Map([
  ['clock', 'Relógio'],
  ['timezone', 'Fuso horário'],
])
const tamperingReasons = new Map([
  ['evidence_refused', 'Print recusado pelo Serviço de Evidências'],
  ['screen_agent_stopped', 'Agente de tela parado'],
])
const clock = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium' })

const text = (value: unknown) =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
const integer = (value: unknown) => (Number.isInteger(value) ? (value as number) : undefined)

function shorten(value: string) {
  return value.length > summaryLimit ? `${value.slice(0, summaryLimit - 1)}…` : value
}

function duration(total: number) {
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const parts = [hours && `${hours} h`, minutes && `${minutes} min`, seconds && `${seconds} s`]
  return parts.filter(Boolean).join(' ') || '0 s'
}

function shift(seconds: number) {
  if (seconds === 0) return 'sem diferença'
  return `${seconds > 0 ? 'adiantado' : 'atrasado'} ${duration(Math.abs(seconds))}`
}

function utcOffset(minutes: number) {
  const sign = minutes < 0 ? '−' : '+'
  const absolute = Math.abs(minutes)
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0')
  return `UTC${sign}${hours}:${String(absolute % 60).padStart(2, '0')}`
}

function generic(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não'
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  return JSON.stringify(value, null, 2)
}

function mapped(values: Map<string, string>, value: unknown) {
  return (typeof value === 'string' && values.get(value)) || generic(value)
}

function formatValue(type: string, key: string, value: unknown): string {
  switch (key) {
    case 'browser':
      return mapped(browsers, value)
    case 'source':
      return mapped(sources, value)
    case 'bus':
      return mapped(buses, value)
    case 'kind':
      return mapped(type === 'clock_changed' ? clockKinds : storageKinds, value)
    case 'reason':
      return mapped(tamperingReasons, value)
    case 'shift_seconds':
      return integer(value) === undefined ? generic(value) : shift(value as number)
    case 'offset_minutes_from':
    case 'offset_minutes_to':
      return integer(value) === undefined ? generic(value) : utcOffset(value as number)
    case 'last_seen_at': {
      const date = typeof value === 'string' ? new Date(value) : undefined
      return date && !Number.isNaN(date.getTime()) ? clock.format(date) : generic(value)
    }
    default:
      return generic(value)
  }
}

function label(type: string, key: string) {
  if (key === 'kind') return type === 'clock_changed' ? 'Tipo da alteração' : 'Tipo da unidade'
  if (key === 'reason') return 'Motivo'
  if (key === 'status' && type === 'client_tampering_detected') return 'Código HTTP da recusa'
  return labels.get(key)
}

/** Campos de `data` mostrados no detalhe, em ordem estável, com rótulos em português. */
export function eventDetails(event: LiveEvent): EventDetail[] {
  const order = [...labels.keys()]
  const rank = (key: string) => {
    const index = order.indexOf(key)
    return index === -1 ? order.length : index
  }
  return Object.entries(event.data ?? {})
    .filter(([key, value]) => {
      // A descrição vira parágrafo e o motivo de integridade já tem linha própria no detalhe.
      if (!text(value)) return true
      return key !== 'description' && !(key === 'reason' && event.type === 'event_chain_broken')
    })
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([key, value]) => {
      const known = label(event.type, key)
      return {
        key,
        label: known ?? key,
        value: formatValue(event.type, key, value),
        known: known !== undefined,
      }
    })
}

function clockSummary(data: Record<string, unknown>) {
  if (data.kind === 'timezone') {
    const from = text(data.from)
    const to = text(data.to)
    return from && to ? `Fuso de ${from} para ${to}` : 'Fuso horário alterado'
  }
  const seconds = integer(data.shift_seconds)
  return seconds === undefined ? undefined : `Relógio ${shift(seconds)}`
}

function mainValue(event: LiveEvent): string | undefined {
  const data = event.data ?? {}
  switch (event.type) {
    case 'browser_url_changed':
      return text(data.url)
    case 'browser_extension_detected':
    case 'vscode_extension_detected':
      return text(data.name) ?? text(data.extension_id)
    case 'clock_changed':
      return clockSummary(data)
    case 'monitor_connected': {
      const monitors = integer(data.monitors)
      return monitors === undefined ? undefined : `${monitors} monitores ativos`
    }
    case 'removable_storage_connected':
      return text(data.drive) && `Unidade ${text(data.drive)}`
    default:
      return text(data.name) ?? text(data.window_title) ?? text(data.url)
  }
}

/** Texto curto da linha do tempo: item da blacklist e o dado principal do evento. */
export function eventSummary(event: LiveEvent): string | undefined {
  const parts = [text(event.blacklist_item), text(event.data?.description) ?? mainValue(event)]
  const unique = parts.filter(
    (part, index): part is string => part !== undefined && parts.indexOf(part) === index,
  )
  return unique.length ? unique.map(shorten).join(' · ') : undefined
}
