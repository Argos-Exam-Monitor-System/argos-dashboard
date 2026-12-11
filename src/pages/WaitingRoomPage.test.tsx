import { render, screen, within } from '@testing-library/react'
import { entryCodeStore } from '@/features/auth/entryCodes'
import userEvent from '@testing-library/user-event'
import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { env } from '@/config/env'
import { session } from '@/features/auth/session'
import { WaitingRoomPage } from '@/pages/WaitingRoomPage'
import { waitingRoomPath, waitingRoomRoute } from '@/routes/dashboard'
import { http } from '@/services/http/cliente'
import type { Connection } from '@/services/participations'
import { sessionsEndpoint, type AccessCode, type AssessmentSession } from '@/services/sessions'

const assessment: AssessmentSession = {
  id: '8a9b0c1d-2e3f-4a5b-9c6d-7e8f9a0b1c2d',
  title: 'Avaliação prática',
  class_group: 'INF-3A',
  created_at: '2026-12-03T13:00:00Z',
  code_generated_at: '2026-12-03T13:00:00Z',
  deadline: '2026-12-03T15:00:00Z',
  status: 'created',
  preset_id: 'preset-1',
  blacklist_version: 1,
  teacher: { id: 'professor-interno', name: 'Professor' },
}
const endpoint = `${sessionsEndpoint}/${assessment.id}`
const knownCode = { code: 'ABC123', generated_at: assessment.code_generated_at }
const replacementCode = { code: 'NOV123', generated_at: '2026-12-03T13:20:00Z' }
const originalAdapter = http.defaults.adapter
const originalMode = env.mockResources
const participation = {
  id: 'participacao-1',
  status: 'pending',
  late_entry: true,
  participant: { id: 'aluno-1', name: 'Aluno de teste', registration: '12345' },
  connections: [],
}
const authorizePath = '/api/v1/participations/participacao-1/connections/conexao-nova/authorize'
const originalConnection: Connection = {
  id: 'conexao-antiga',
  computer: { id: 'maquina-antiga', hostname: 'LAB-01' },
  status: 'online',
  windows_user: '12345',
  windows_user_mismatch: false,
  os: 'Windows 11',
}
const requestedConnection: Connection = {
  ...originalConnection,
  id: 'conexao-nova',
  computer: { id: 'maquina-nova', hostname: 'LAB-02' },
  awaiting_authorization: true,
}

function renderRoom({
  owner,
  knownCode,
  pendingSwap = false,
  authorizationError,
  codeError,
  status = assessment.status,
  subject,
  initialConnections = [],
}: {
  owner: boolean
  knownCode?: AccessCode
  pendingSwap?: boolean
  authorizationError?: 403 | 404 | 409
  codeError?: number
  status?: AssessmentSession['status']
  subject?: string
  initialConnections?: Connection[]
}) {
  const initialCodes = entryCodeStore(subject)
  if (knownCode) initialCodes.set(assessment.id, knownCode)
  let participantStatus = pendingSwap ? 'approved' : participation.status
  let connections = pendingSwap ? [originalConnection, requestedConnection] : initialConnections
  const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
    let data: unknown
    switch (config.url) {
      case sessionsEndpoint:
        data = { items: owner ? [assessment] : [] }
        break
      case endpoint:
        data = { ...assessment, status }
        break
      case `${endpoint}/participations`:
        data = [{ ...participation, status: participantStatus, connections }]
        break
      case `${endpoint}/start`:
        data = { ...assessment, status: 'in_progress' }
        break
      case `${endpoint}/end`:
        data = { ...assessment, status: 'finished', closure_type: 'teacher' }
        break
      case `${endpoint}/code`:
        if (codeError)
          throw new AxiosError('Falha', undefined, config, undefined, {
            config,
            data: { detail: 'Não foi possível gerar um novo código.' },
            status: codeError,
            statusText: 'Error',
            headers: {},
          })
        data = replacementCode
        break
      case '/api/v1/participations/participacao-1/approve':
        participantStatus = 'approved'
        break
      case '/api/v1/participations/participacao-1/reject':
        participantStatus = 'rejected'
        break
      case authorizePath:
        if (authorizationError)
          throw new AxiosError('Conflito', undefined, config, undefined, {
            config,
            data: {},
            status: authorizationError,
            statusText: 'Conflict',
            headers: {},
          })
        connections = [
          { ...originalConnection, status: 'closed' },
          { ...requestedConnection, awaiting_authorization: false },
        ]
        data = connections[1]
        break
      default:
        throw new Error(`Operação inesperada ${config.url}`)
    }
    return { config, data, status: 200, statusText: '', headers: {} }
  })
  http.defaults.adapter = adapter
  render(
    <MemoryRouter initialEntries={[waitingRoomPath(assessment.id)]}>
      <Routes>
        <Route element={<Outlet context={initialCodes} />}>
          <Route path={waitingRoomRoute} element={<WaitingRoomPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
  return adapter
}

describe('Sala de espera', () => {
  beforeEach(() => {
    env.mockResources = false
    vi.spyOn(session, 'getAccessToken').mockReturnValue('token-de-teste')
  })

  afterEach(() => {
    sessionStorage.clear()
    env.mockResources = originalMode
    http.defaults.adapter = originalAdapter
    vi.restoreAllMocks()
  })

  it('recupera o código vigente da mesma aba ao reabrir a sala de espera', async () => {
    const subject = 'professor-teste'
    entryCodeStore(subject).set(assessment.id, {
      code: 'ABC123',
      generated_at: assessment.code_generated_at,
    })
    const adapter = renderRoom({ owner: true, subject })

    expect(await screen.findByText('ABC123')).toBeVisible()
    expect(adapter.mock.calls.map(([config]) => config.url)).not.toContain(`${endpoint}/code`)
    expect(entryCodeStore('outro-professor').get(assessment.id)).toBeUndefined()
  })

  it('CT-016 e CT-029 · conserva o código ao iniciar e permite decidir pedido tardio', async () => {
    const user = userEvent.setup()
    const adapter = renderRoom({
      owner: true,
      knownCode: { code: 'ABC123', generated_at: assessment.code_generated_at },
    })
    await user.click(await screen.findByRole('button', { name: 'Iniciar sessão com 0 alunos' }))
    expect(await screen.findByText(/Sala de espera · Em andamento/)).toBeVisible()
    expect(screen.getByRole('link', { name: 'Acompanhar ao vivo' })).toHaveAttribute(
      'href',
      `/sessoes/${assessment.id}/ao-vivo`,
    )
    expect(screen.queryByRole('button', { name: /Iniciar sessão/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar sessão' })).not.toBeInTheDocument()
    expect(screen.getByText('ABC123')).toBeVisible()
    expect(screen.getByText('Ingresso tardio')).toBeVisible()
    await user.click(await screen.findByRole('button', { name: 'Aprovar Aluno de teste' }))
    expect(await screen.findByText('Aprovada')).toBeVisible()
    expect(adapter.mock.calls.map(([config]) => config.url)).not.toContain(`${endpoint}/code`)
  })

  it('atualiza o estado visível ao recusar pedido pendente', async () => {
    const adapter = renderRoom({ owner: true, status: 'in_progress' })
    await userEvent.click(await screen.findByRole('button', { name: 'Recusar Aluno de teste' }))
    expect(await screen.findByText('Recusada')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Aprovar Aluno de teste' })).not.toBeInTheDocument()
    expect(
      adapter.mock.calls
        .filter(([config]) => config.method === 'post')
        .map(([config]) => config.url),
    ).toEqual(['/api/v1/participations/participacao-1/reject'])
  })

  it.each([
    ['Aprovar', 'Aprovada', 'approve'],
    ['Recusar', 'Recusada', 'reject'],
  ])('permite %s após conferir uma situação inicial extensa', async (label, status, action) => {
    const path = `C:\\Programas\\${'a'.repeat(300)}.exe`
    const programs = Array.from({ length: 200 }, (_, index) => ({
      name: `Programa ${index}`,
      path,
    }))
    const adapter = renderRoom({
      owner: true,
      initialConnections: [
        {
          ...originalConnection,
          windows_user_mismatch: true,
          initial_state: {
            programs,
            browser_extensions: [{ browser: 'edge', name: 'Extensão fictícia', id: 'abc' }],
            vscode_extensions: [],
            monitors: [
              { id: 'monitor-1', width: 1920, height: 1080, primary: true },
              { id: 'monitor-2', height: 900, primary: false },
            ],
            network: { interfaces: [{ name: 'Ethernet', type: 'ethernet', connected: true }] },
            proxy: { enabled: false },
          },
        },
      ],
    })
    const user = userEvent.setup()
    const trigger = await screen.findByRole('button', { name: 'Ver situação inicial' })
    expect(screen.getByText('Conta Windows diferente da matrícula do SUAP.')).toBeVisible()
    expect(screen.queryByText(/Programa 199/)).not.toBeInTheDocument()
    const dialog = screen.getByRole<HTMLDialogElement>('dialog', { hidden: true })
    dialog.showModal = () => {
      dialog.open = true
    }
    dialog.close = () => {
      dialog.open = false
      dialog.dispatchEvent(new Event('close'))
    }

    await user.click(trigger)
    expect(screen.getByRole('dialog', { name: 'Situação inicial' })).toBe(dialog)
    const modal = within(dialog)
    expect(modal.getByText(`Programa 199 · ${path}`)).toBeVisible()
    expect(modal.getByText('edge · Extensão fictícia · abc')).toBeVisible()
    expect(modal.getByText('monitor-1 · 1920 × 1080 · Principal')).toBeVisible()
    expect(modal.getByText('monitor-2 · Altura 900 px · Secundário')).toBeVisible()
    expect(modal.getByText('Ethernet · ethernet · Conectada')).toBeVisible()
    expect(modal.getByText('Inativo')).toBeVisible()
    expect(modal.getByText('Nenhum informado')).toBeVisible()
    await user.click(modal.getByRole('button', { name: 'Fechar situação inicial' }))
    expect(screen.queryByRole('dialog')).toBeNull()

    await user.click(screen.getByRole('button', { name: `${label} Aluno de teste` }))
    expect(await screen.findByText(status)).toBeVisible()
    expect(
      adapter.mock.calls
        .filter(([config]) => config.method === 'post')
        .map(([config]) => config.url),
    ).toEqual([`/api/v1/participations/participacao-1/${action}`])
  })

  it('CT-016 · gera novo código somente após confirmar a invalidação', async () => {
    const user = userEvent.setup()
    const adapter = renderRoom({ owner: true })
    await user.click(await screen.findByRole('button', { name: 'Gerar novo código' }))
    expect(screen.getByText(/O código anterior perde a validade/)).toBeVisible()
    expect(adapter.mock.calls.every(([config]) => config.method === 'get')).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Confirmar novo código' }))
    expect(await screen.findByText('NOV123')).toBeVisible()
  })

  it('permite cancelar pelo teclado e separa as confirmações da sessão e do código', async () => {
    const user = userEvent.setup()
    const adapter = renderRoom({ owner: true, knownCode })
    const changeCode = await screen.findByRole('button', { name: 'Trocar código' })
    await user.click(screen.getByRole('button', { name: 'Cancelar sessão' }))
    expect(changeCode).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Manter sessão' }))
    changeCode.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: 'Cancelar sessão' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Iniciar sessão/ })).toBeDisabled()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Confirmar troca' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(changeCode).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Confirmar troca' })).toBeNull()
    expect(screen.getByText(knownCode.code)).toBeVisible()
    expect(adapter.mock.calls.every(([config]) => config.method === 'get')).toBe(true)
  })

  it('mantém o código vigente e a confirmação quando o POST falha', async () => {
    const user = userEvent.setup()
    const subject = 'professor-teste'
    const adapter = renderRoom({ owner: true, knownCode, codeError: 503, subject })
    await user.click(await screen.findByRole('button', { name: 'Trocar código' }))
    const confirm = screen.getByRole('button', { name: 'Confirmar troca' })
    await user.click(confirm)
    expect(await screen.findByText('Não foi possível gerar um novo código.')).toBeVisible()
    expect(confirm).toBeEnabled()
    expect(screen.getByText(knownCode.code)).toBeVisible()
    expect(screen.queryByText(replacementCode.code)).toBeNull()
    expect(entryCodeStore(subject).get(assessment.id)).toEqual(knownCode)
    expect(adapter.mock.calls.filter(([config]) => config.url === `${endpoint}/code`)).toHaveLength(
      1,
    )
  })

  it('CT-092 · mantém a sessão alheia em consulta', async () => {
    renderRoom({ owner: false, knownCode })
    expect(await screen.findByText('Aluno de teste')).toBeVisible()
    expect(screen.getByText('Professor responsável').nextElementSibling).toHaveTextContent(
      assessment.teacher.name,
    )
    expect(screen.queryByRole('button', { name: /Iniciar sessão/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cancelar sessão' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Gerar novo código' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Trocar código' })).toBeNull()
    expect(screen.queryByText(knownCode.code)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Aprovar Aluno de teste' })).toBeNull()
  })

  it('CT-032 · autoriza apenas a nova conexão e recarrega a mesma participação', async () => {
    const user = userEvent.setup()
    const adapter = renderRoom({ owner: true, pendingSwap: true })
    const authorize = await screen.findByRole('button', { name: 'Autorizar troca para LAB-02' })
    expect(screen.getByText('Aguardando autorização')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Autorizar troca para LAB-01' })).toBeNull()
    await user.click(authorize)
    expect(adapter.mock.calls.every(([config]) => config.method === 'get')).toBe(true)
    expect(screen.getByText('Computador atual:')).toHaveTextContent('LAB-01')
    expect(screen.getByRole('button', { name: 'Confirmar autorização' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('button', { name: 'Autorizar troca para LAB-02' })).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.dblClick(screen.getByRole('button', { name: 'Confirmar autorização' }))
    expect(await screen.findByText('Troca de computador autorizada.')).toBeVisible()
    expect(await screen.findByText('Conexão encerrada')).toBeVisible()
    expect(screen.getByText('Aluno de teste')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Autorizar troca/ })).toBeNull()
    expect(
      adapter.mock.calls.filter(
        ([config]) => config.url === authorizePath && config.method === 'post',
      ),
    ).toHaveLength(1)
  })

  it('CT-092 · permite consultar a troca pendente sem ação para quem não é dono', async () => {
    renderRoom({ owner: false, pendingSwap: true })
    expect(await screen.findByText('Aguardando autorização')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Autorizar troca/ })).toBeNull()
  })

  it('oferece atualização da sala quando uma autorização recebe 409', async () => {
    const user = userEvent.setup()
    renderRoom({ owner: true, pendingSwap: true, authorizationError: 409 })
    await user.click(await screen.findByRole('button', { name: 'Autorizar troca para LAB-02' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar autorização' }))
    expect(await screen.findByText(/O estado da troca mudou/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Atualizar sala' }))
    expect(await screen.findByText('Aguardando autorização')).toBeVisible()
    expect(screen.queryByText(/O estado da troca mudou/)).toBeNull()
  })

  it.each([
    [403, 'Você não tem autorização para esta troca.'],
    [404, 'O pedido de troca não está mais disponível.'],
  ] as const)(
    'trata a resposta %s de autorização sem assumir sucesso',
    async (authorizationError, message) => {
      const user = userEvent.setup()
      renderRoom({ owner: true, pendingSwap: true, authorizationError })
      await user.click(await screen.findByRole('button', { name: 'Autorizar troca para LAB-02' }))
      await user.click(screen.getByRole('button', { name: 'Confirmar autorização' }))
      expect(await screen.findByText(message, { exact: false })).toBeVisible()
      expect(screen.queryByText('Troca de computador autorizada.')).toBeNull()
    },
  )

  it('não autoriza troca em sessão finalizada', async () => {
    renderRoom({ owner: true, pendingSwap: true, status: 'finished' })
    expect(await screen.findByText('Aguardando autorização')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Autorizar troca/ })).toBeNull()
  })

  it('cancela após confirmação e retira o código da sala finalizada', async () => {
    const user = userEvent.setup()
    const adapter = renderRoom({
      owner: true,
      knownCode: { code: 'ABC123', generated_at: assessment.code_generated_at },
    })
    await user.click(await screen.findByRole('button', { name: 'Cancelar sessão' }))
    expect(screen.getByText(/invalida o código de ingresso/)).toBeVisible()
    expect(adapter.mock.calls.every(([config]) => config.method === 'get')).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Manter sessão' }))
    expect(screen.getByText('ABC123')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Cancelar sessão' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar cancelamento' }))
    expect(await screen.findByText('Sessão cancelada.')).toBeVisible()
    expect(screen.getByText(/Sala de espera · Finalizada/)).toBeVisible()
    expect(screen.queryByText('ABC123')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Trocar código' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Gerar novo código' })).toBeNull()
    expect(adapter.mock.calls.filter(([config]) => config.url === `${endpoint}/end`)).toHaveLength(
      1,
    )
  })
})
