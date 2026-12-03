import axios from 'axios'
import { env } from '@/config/env'
import { session } from '@/features/auth/session'

export const http = axios.create({
  baseURL: env.apiBaseUrl,
  headers: { 'Content-Type': 'application/json' },
})

http.interceptors.request.use((config) => {
  const token = session.getAccessToken()
  if (!token) throw new Error('Sessão sem token de acesso.')
  config.headers.set('Authorization', `Bearer ${token}`)
  return config
})
