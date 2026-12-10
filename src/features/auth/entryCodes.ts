import type { AccessCode } from '@/services/sessions'

const prefix = 'argos.entryCode:'
let logoutVersion = 0

export function entryCodeStore(subject?: string) {
  const memory = new Map<string, AccessCode>()
  const version = logoutVersion
  const key = (id: string) => `${prefix}${encodeURIComponent(subject ?? '')}:${id}`

  return {
    get(id: string): AccessCode | undefined {
      if (version !== logoutVersion) return
      if (memory.has(id)) return memory.get(id)
      if (!subject) return
      try {
        const raw = window.sessionStorage.getItem(key(id))
        if (!raw) return
        const value: AccessCode | null = JSON.parse(raw)
        if (typeof value?.code === 'string' && typeof value.generated_at === 'string') {
          return value
        }
      } catch {
        // A navegação da aba continua funcionando com o armazenamento em memória.
      }
    },
    set(id: string, value: AccessCode) {
      if (version !== logoutVersion) return
      memory.set(id, value)
      if (!subject) return
      try {
        window.sessionStorage.setItem(key(id), JSON.stringify(value))
      } catch {
        // Mantém o código disponível enquanto a aplicação está aberta.
      }
    },
    delete(id: string) {
      if (version !== logoutVersion) return
      memory.delete(id)
      if (!subject) return
      try {
        window.sessionStorage.removeItem(key(id))
      } catch {
        // A exibição do código também depende da versão vigente retornada pela API.
      }
    },
  }
}

export function clearEntryCodes(storage: Storage) {
  logoutVersion++
  for (let index = storage.length - 1; index >= 0; index--) {
    const key = storage.key(index)
    if (key?.startsWith(prefix)) storage.removeItem(key)
  }
}

export type EntryCodeStore = ReturnType<typeof entryCodeStore>
