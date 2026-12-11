import { http } from '@/services/http/cliente'

export async function decideParticipation(
  participationId: string,
  decision: 'approve' | 'reject' | 'remove',
  signal?: AbortSignal,
) {
  const endpoint = `/api/v1/participations/${encodeURIComponent(participationId)}/${decision}`
  return (await http.post<Participation>(endpoint, undefined, { signal })).data
}

export const decisionErrors: Record<number, string> = {
  403: 'Você não tem autorização para decidir este pedido.',
  404: 'O pedido de ingresso não está mais disponível. Os dados foram atualizados.',
  409: 'O estado do pedido mudou. Confira os dados atualizados antes de tentar novamente.',
}

export const removalErrors: Record<number, string> = {
  403: 'Você não tem autorização para retirar este aluno.',
  404: 'A participação não está mais disponível. Os dados foram atualizados.',
  409: 'O estado da participação mudou. Confira os dados atualizados antes de retirar o aluno.',
}

export async function authorizeConnection(
  participationId: string,
  connectionId: string,
  signal?: AbortSignal,
) {
  const endpoint = `/api/v1/participations/${encodeURIComponent(participationId)}/connections/${encodeURIComponent(connectionId)}/authorize`
  return (await http.post<Connection>(endpoint, undefined, { signal })).data
}

export function pendingSwitch(item: Participation, connectionId: string) {
  return (
    item.status === 'approved' &&
    item.connections.some(
      (connection) =>
        connection.id === connectionId &&
        connection.awaiting_authorization === true &&
        connection.status !== 'closed',
    )
  )
}

export const switchErrors: Record<number, string> = {
  403: 'Você não tem autorização para esta troca.',
  404: 'O pedido de troca não está mais disponível. Os dados foram atualizados.',
  409: 'O estado da troca mudou. Confira os dados atualizados antes de tentar novamente.',
}

export interface InitialState {
  programs?: { name: string; original_name?: string; path?: string; signer?: string }[]
  browser_extensions?: { browser: string; id: string; name?: string }[]
  vscode_extensions?: { id: string; name?: string }[]
  monitors?: { id: string; width?: number; height?: number; primary?: boolean }[]
  network?: { interfaces?: { name: string; type: string; connected?: boolean }[] }
  proxy?: { enabled?: boolean; server?: string; auto_config_url?: string }
}

export interface Connection {
  id: string
  computer: { id: string; hostname: string }
  status: 'online' | 'offline' | 'closed'
  joined_at?: string
  awaiting_authorization?: boolean
  windows_user: string
  windows_user_mismatch: boolean
  os: string
  initial_state?: InitialState
}

export interface Participation {
  id: string
  participant: { id: string; name: string; registration: string }
  status: 'pending' | 'approved' | 'rejected' | 'ended'
  late_entry: boolean
  connections: Connection[]
}
