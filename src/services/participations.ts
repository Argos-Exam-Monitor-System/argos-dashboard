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
