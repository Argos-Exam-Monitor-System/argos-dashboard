import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fetchEventSource } from '@microsoft/fetch-event-source'
import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { env } from '@/config/env'
import { session, useSessionClaims } from '@/features/auth/session'
import { LiveSessionPage } from '@/pages/LiveSessionPage'
import { http } from '@/services/http/cliente'
import type { Participation } from '@/services/participations'
import type { AssessmentSession } from '@/services/sessions'

vi.mock('@microsoft/fetch-event-source', () => ({
  fetchEventSource: vi.fn(),
  EventStreamContentType: 'text/event-stream',
}))
vi.mock('@/features/auth/session', async (original) => ({
  ...(await original<typeof import('@/features/auth/session')>()),
  useSessionClaims: vi.fn(),
  session: {
    getAccessToken: vi.fn().mockReturnValue('token-sintetico'),
    accessToken: vi.fn().mockResolvedValue('token-sintetico'),
  },
}))

const assessment: AssessmentSession = {
  id: '8a9b0c1d-2e3f-4a5b-9c6d-7e8f9a0b1c2d',
  title: 'Avaliação sintética',
  class_group: 'INF-TESTE',
  status: 'in_progress',
  created_at: '2026-12-11T12:00:00Z',
  started_at: '2026-12-11T12:00:00Z',
  deadline: '2026-12-11T14:00:00Z',
  code_generated_at: '2026-12-11T12:00:00Z',
  teacher: { id: 'professor-interno', name: 'Professor de teste' },
  blacklist_version: 1,
  preset_id: 'preset-teste',
}
const pending: Participation = {
  id: 'participacao-teste',
  participant: { id: 'aluno-teste', name: 'Aluno de teste', registration: '90000004' },
  status: 'pending',
  late_entry: true,
  connections: [
    {
      id: 'conexao-teste',
      computer: { id: 'pc-teste', hostname: 'LAB-TESTE' },
      status: 'online',
      windows_user: '90000004',
      windows_user_mismatch: true,
      os: 'Windows 11',
      joined_at: '2026-12-11T12:05:00Z',
      initial_state: { programs: [{ name: 'Programa sintético' }] },
    },
  ],
}
const endpoint = `/api/v1/sessions/${assessment.id}`
const originalAdapter = http.defaults.adapter
const originalMode = env.mockResources

function setup({
  owner = true,
  roles = ['professor'],
  status = assessment.status,
  participantStatus = pending.status,
  error,
  hold,
}: {
  owner?: boolean
  roles?: string[]
  status?: AssessmentSession['status']
  participantStatus?: Participation['status']
  error?: number
  hold?: Promise<void>
} = {}) {
  let entries = [{ ...structuredClone(pending), status: participantStatus }]
  let events: unknown[] = []
  let stream: Parameters<typeof fetchEventSource>[1] | undefined
  vi.mocked(useSessionClaims).mockReturnValue({
    sub: 'professor-keycloak',
    realm_access: { roles },
  })
  vi.mocked(fetchEventSource).mockImplementation(async (_url, options) => {
    stream = options
    await options.onopen?.(
      new Response('stream', { headers: { 'Content-Type': 'text/event-stream' } }),
    )
    return new Promise<void>((resolve) =>
      options.signal?.addEventListener('abort', () => resolve(), { once: true }),
    )
  })
  const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
    let data: unknown
    if (config.method === 'post') {
      await hold
      if (error) {
        if (error === 404 || error === 409) entries = []
        throw new AxiosError('Falha sintética', undefined, config, undefined, {
          config,
          data: {},
          status: error,
          statusText: 'Erro',
          headers: {},
        })
      }
      const decision = config.url?.split('/').at(-1)
      entries = entries.map((item) => ({
        ...item,
        status: decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'ended',
        connections: item.connections.map((connection) => ({
          ...connection,
          status: decision === 'remove' ? 'closed' : connection.status,
        })),
      }))
      if (decision === 'remove')
        events = [
          {
            id: 'evento-retirada',
            type: 'participant_removed',
            classification: 'record',
            participation_id: pending.id,
            connection_id: pending.connections[0].id,
            occurred_at: '2026-12-11T12:10:00Z',
            received_at: '2026-12-11T12:10:00Z',
            origin: 'server',
            data: { removed_by: assessment.teacher.id },
          },
        ]
      data = entries[0]
    } else if (config.url === '/api/v1/sessions') data = { items: owner ? [assessment] : [] }
    else if (config.url === endpoint) data = { ...assessment, status }
    else if (config.url === `${endpoint}/participations`) data = structuredClone(entries)
    else if (config.url === `${endpoint}/events`) data = { items: events, total_pages: 1 }
    else throw new Error(`Operação inesperada: ${config.url}`)
    return { config, data, status: 200, statusText: 'OK', headers: {} }
  })
  http.defaults.adapter = adapter
  const view = render(
    <MemoryRouter initialEntries={[`/sessoes/${assessment.id}/ao-vivo`]}>
      <Routes>
        <Route element={<Outlet context={new Map()} />}>
          <Route path="/sessoes/:id/ao-vivo" element={<LiveSessionPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
  return {
    ...view,
    adapter,
    posts: () => adapter.mock.calls.filter(([config]) => config.method === 'post'),
    async emit(next: Participation['status'], kind = 'requested') {
      entries = [{ ...structuredClone(pending), status: next }]
      await act(async () =>
        stream?.onmessage?.({
          event: 'participante',
          id: '',
          data: JSON.stringify({
            kind,
            participation_id: pending.id,
            connection_id: pending.connections[0].id,
            occurred_at: '2026-12-11T12:10:00Z',
          }),
        }),
      )
    },
  }
}

beforeEach(() => {
  env.mockResources = false
  vi.clearAllMocks()
})
afterEach(() => {
  http.defaults.adapter = originalAdapter
  env.mockResources = originalMode
})

describe('Condução de participantes ao vivo', () => {
  it.each([
    ['Aprovar', 'approve', 'Participação aprovada.', 'Em prova'],
    ['Recusar', 'reject', 'Participação recusada.', 'Recusada'],
  ])(
    'permite %s ingresso tardio pela API e mantém o acompanhamento',
    async (label, route, notice, state) => {
      const test = setup()
      const button = await screen.findByRole('button', { name: `${label} Aluno de teste` })
      await waitFor(() => expect(button).toBeEnabled())
      const region = screen.getByRole('region', { name: 'Pedidos de ingresso' })
      expect(within(region).getByText('1 pedido aguardando aprovação.')).toBeVisible()
      expect(within(region).getByText('Ingresso tardio')).toBeVisible()
      expect(within(region).getByText(/Conta Windows diferente/)).toBeVisible()
      const dialog = within(region).getByRole<HTMLDialogElement>('dialog', { hidden: true })
      dialog.showModal = () => {
        dialog.open = true
      }
      dialog.close = () => {
        dialog.open = false
        dialog.dispatchEvent(new Event('close'))
      }
      await userEvent.click(within(region).getByRole('button', { name: 'Ver situação inicial' }))
      const environment = within(region).getByRole('dialog', { name: 'Situação inicial' })
      expect(within(environment).getByText('Programa sintético')).toBeVisible()
      await userEvent.click(
        within(environment).getByRole('button', { name: 'Fechar situação inicial' }),
      )
      await userEvent.click(button)
      expect(await screen.findByText(notice)).toBeVisible()
      expect(await screen.findByText('Nenhum pedido aguardando aprovação.')).toBeVisible()
      expect(
        screen.getByRole('button', { name: new RegExp(`Aluno de teste.*${state}`) }),
      ).toBeVisible()
      expect(test.posts()).toHaveLength(1)
      expect(test.posts()[0][0].url).toBe(`/api/v1/participations/${pending.id}/${route}`)
      expect(test.posts()[0][0].headers.get('Authorization')).toBe('Bearer token-sintetico')
      expect(fetchEventSource).toHaveBeenCalledTimes(1)
    },
  )

  it('recebe novo pedido após saída e depois reflete aprovação por SSE', async () => {
    const test = setup({ participantStatus: 'ended' })
    await screen.findByText('Nenhum pedido aguardando aprovação.')
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Atualizar pedidos' })).toBeEnabled(),
    )
    await test.emit('pending')
    expect(await screen.findByRole('button', { name: 'Aprovar Aluno de teste' })).toBeEnabled()
    await test.emit('approved', 'approved')
    expect(await screen.findByText('Nenhum pedido aguardando aprovação.')).toBeVisible()
    expect(test.posts()).toHaveLength(0)
  })

  it.each([403, 404, 409, 500])('trata falha %s sem assumir aprovação', async (error) => {
    const test = setup({ error })
    const button = await screen.findByRole('button', { name: 'Aprovar Aluno de teste' })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)
    expect(await screen.findByRole('alert')).toBeVisible()
    expect(screen.queryByText('Participação aprovada.')).not.toBeInTheDocument()
    if (error === 404 || error === 409)
      expect(await screen.findByText('Nenhum pedido aguardando aprovação.')).toBeVisible()
    else expect(screen.getByRole('button', { name: 'Aprovar Aluno de teste' })).toBeEnabled()
    expect(test.posts()).toHaveLength(1)
  })

  it('bloqueia ações concorrentes enquanto uma decisão está em curso', async () => {
    let release!: () => void
    const hold = new Promise<void>((resolve) => {
      release = resolve
    })
    const test = setup({ hold })
    const button = await screen.findByRole('button', { name: 'Aprovar Aluno de teste' })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.dblClick(button)
    expect(button).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Recusar Aluno de teste' })).toBeDisabled()
    await act(async () => release())
    expect(await screen.findByText('Participação aprovada.')).toBeVisible()
    expect(test.posts()).toHaveLength(1)
  })

  it.each([['professor'], ['professor', 'coordenador']])(
    'mantém sessão alheia em consulta com %j',
    async (...roles) => {
      const test = setup({ owner: false, roles })
      expect(await screen.findByRole('region', { name: 'Pedidos de ingresso' })).toBeVisible()
      expect(
        screen.queryByRole('button', { name: 'Aprovar Aluno de teste' }),
      ).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Retirar .* da sessão/ })).not.toBeInTheDocument()
      expect(test.posts()).toHaveLength(0)
    },
  )

  it('pede confirmação, permite cancelar com foco e retira aluno aprovado', async () => {
    const test = setup({ participantStatus: 'approved' })
    const remove = await screen.findByRole('button', { name: 'Retirar Aluno de teste da sessão' })
    await waitFor(() => expect(remove).toBeEnabled())
    await userEvent.click(remove)
    expect(screen.getByRole('heading', { name: 'Retirar aluno da sessão?' })).toHaveFocus()
    expect(screen.getByText(/Todas as conexões serão encerradas/)).toHaveTextContent('LAB-TESTE')
    expect(test.posts()).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar retirada' }))
    expect(remove).toHaveFocus()
    await userEvent.click(remove)
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar retirada' }))
    expect(await screen.findByText('Aluno retirado da sessão.')).toBeVisible()
    expect(await screen.findByRole('button', { name: /Aluno de teste.*Retirado/ })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Aluno retirado pelo professor' })).toBeVisible()
    expect(
      within(screen.getByRole('region', { name: 'Detalhes do evento' })).getByText(
        'Professor de teste',
      ),
    ).toBeVisible()
    expect(test.posts()[0][0].url).toBe(`/api/v1/participations/${pending.id}/remove`)
    await test.emit('pending')
    expect(await screen.findByRole('button', { name: 'Aprovar Aluno de teste' })).toBeEnabled()
  })

  it.each([403, 404, 409, 500])(
    'trata falha %s na retirada sem encerrar visualmente o aluno',
    async (error) => {
      const test = setup({ participantStatus: 'approved', error })
      const button = await screen.findByRole('button', { name: 'Retirar Aluno de teste da sessão' })
      await waitFor(() => expect(button).toBeEnabled())
      await userEvent.click(button)
      await userEvent.click(screen.getByRole('button', { name: 'Confirmar retirada' }))
      expect(await screen.findByRole('alert')).toBeVisible()
      expect(screen.queryByText('Aluno retirado da sessão.')).not.toBeInTheDocument()
      expect(test.posts()).toHaveLength(1)
    },
  )

  it('não permite decidir ou retirar em sessão finalizada', async () => {
    const test = setup({ status: 'finished', participantStatus: 'approved' })
    await screen.findByRole('heading', { name: 'Avaliação sintética' })
    expect(screen.queryByRole('region', { name: 'Pedidos de ingresso' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Retirar .* da sessão/ })).not.toBeInTheDocument()
    expect(test.posts()).toHaveLength(0)
    expect(session.accessToken).toHaveBeenCalled()
  })
})
