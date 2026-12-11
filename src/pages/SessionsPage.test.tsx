import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { MemoryRouter } from 'react-router-dom'
import { env } from '@/config/env'
import { session } from '@/features/auth/session'
import { SessionsPage } from '@/pages/SessionsPage'
import { http } from '@/services/http/cliente'
import { presetFixtures, type Preset, type PresetPage } from '@/services/presets'
import type { PageSession, SessionCreateRequest } from '@/services/sessions'

const presets = '/api/v1/presets'
const sessions = '/api/v1/sessions'
const empty: PageSession = { items: [], page: 0, size: 10, total_pages: 0, total_items: 0 }
const now = '2026-12-03T10:30'
const deadline = '14:30'
const originalAdapter = http.defaults.adapter
const originalMode = env.mockResources

function presetPage(items: Preset[]): PresetPage {
  return { items, page: 0, size: 200, total_items: items.length, total_pages: 1 }
}
function renderSessions() {
  return render(
    <MemoryRouter>
      <SessionsPage />
    </MemoryRouter>,
  )
}
function serve(handle: (config: InternalAxiosRequestConfig) => unknown) {
  const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
    expect(config.headers.get('Authorization')).toBe('Bearer token-de-teste')
    return {
      config,
      data: await handle(config),
      status: config.method === 'get' ? 200 : 201,
      statusText: '',
      headers: {},
    }
  })
  http.defaults.adapter = adapter
  return adapter
}
function deferred<T>() {
  let resolve!: (data: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
async function fill(missing?: 'deadline' | 'preset_id', deadlineInput = deadline) {
  const user = userEvent.setup()
  await screen.findByRole('option', { name: presetFixtures[0].name })
  await user.type(screen.getByLabelText('Título da avaliação'), 'Avaliação prática')
  await user.type(screen.getByLabelText('Turma'), 'INF-3A')
  if (missing !== 'deadline')
    fireEvent.change(screen.getByLabelText('Horário-limite'), { target: { value: deadlineInput } })
  if (missing !== 'preset_id')
    await user.selectOptions(screen.getByLabelText('Preset'), presetFixtures[0].id)
  return user
}

describe('Sessões no contrato T05', () => {
  beforeEach(() => {
    env.mockResources = false
    vi.spyOn(Date, 'now').mockReturnValue(new Date(now).getTime())
    vi.spyOn(session, 'getAccessToken').mockReturnValue('token-de-teste')
  })
  afterEach(() => {
    env.mockResources = originalMode
    http.defaults.adapter = originalAdapter
    vi.restoreAllMocks()
  })

  it('CT-012 · envia UTC, omite a descrição vazia e confirma o código mesmo se a recarga falhar', async () => {
    const posting = deferred<{ code: string }>()
    let reads = 0
    const adapter = serve((config) => {
      if (config.url === presets) return presetPage(presetFixtures)
      expect(config.url).toBe(sessions)
      if (config.method === 'post') return posting.promise
      reads++
      if (reads === 2) throw Error('Falha de consulta')
      return empty
    })
    renderSessions()
    expect(screen.getByText('Carregando sessões…')).toBeVisible()
    expect(screen.getByText('Carregando presets…')).toBeVisible()
    const user = await fill()
    const send = screen.getByRole('button', { name: /Criar sessão/ })
    await user.dblClick(send)
    expect(send).toBeDisabled()
    expect(screen.getByLabelText('Horário-limite')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Selecionar horário' })).toBeDisabled()
    const posts = () => adapter.mock.calls.filter(([config]) => config.method === 'post')
    expect(posts()).toHaveLength(1)
    expect(JSON.parse(posts()[0][0].data)).toEqual({
      title: 'Avaliação prática',
      class_group: 'INF-3A',
      deadline: new Date('2026-12-03T14:30').toISOString(),
      preset_id: presetFixtures[0].id,
    })
    posting.resolve({ code: 'K7M2QX' })
    expect(await screen.findByText('K7M2QX')).toBeVisible()
    await screen.findByText('Não foi possível carregar as sessões.')
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByText(/ainda não tem sessões/)).toBeVisible()
    expect(screen.getByText('K7M2QX')).toBeVisible()
    expect(reads).toBe(3)
    expect(posts()).toHaveLength(1)
  })

  it.each([
    ['deadline', 'Horário-limite', 'Informe o horário-limite.'],
    ['preset_id', 'Preset', 'Selecione um preset disponível.'],
  ] as const)('CT-013 · exige %s isoladamente', async (missing, label, message) => {
    const adapter = serve((config) => (config.url === presets ? presetPage(presetFixtures) : empty))
    renderSessions()
    const user = await fill(missing)
    await user.click(screen.getByRole('button', { name: /Criar sessão/ }))
    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(message)
    expect(screen.getByLabelText(label)).toHaveFocus()
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(adapter.mock.calls.every(([config]) => config.method === 'get')).toBe(true)
  })

  it.each([
    ['10:29', 'Informe um horário-limite futuro.'],
    ['10:30', 'Informe um horário-limite futuro.'],
    ['14:31', 'Informe um horário-limite de até quatro horas a partir de agora.'],
  ])('CT-013 · rejeita o horário %s fora da janela de criação', async (value, message) => {
    const adapter = serve((config) => (config.url === presets ? presetPage(presetFixtures) : empty))
    renderSessions()
    const user = await fill(undefined, value)
    await user.click(screen.getByRole('button', { name: /Criar sessão/ }))
    const field = screen.getByLabelText('Horário-limite')
    expect(field).toHaveAccessibleDescription(message)
    expect(field).toHaveFocus()
    expect(field).toHaveValue(value)
    expect(adapter.mock.calls.every(([config]) => config.method === 'get')).toBe(true)
  })

  it.each(['24:00', '12:60', '12:30:00', '1:30', ':30'])(
    'rejeita o horário digitado %s sem enviar a criação',
    async (value) => {
      const adapter = serve((config) =>
        config.url === presets ? presetPage(presetFixtures) : empty,
      )
      renderSessions()
      const user = await fill(undefined, value)
      await user.click(screen.getByRole('button', { name: /Criar sessão/ }))
      expect(screen.getByLabelText('Horário-limite')).toHaveAccessibleDescription(
        'Informe um horário válido no formato HH:mm.',
      )
      expect(adapter.mock.calls.every(([config]) => config.method === 'get')).toBe(true)
    },
  )

  it('seleciona, cancela e limpa o horário sem submeter o formulário', async () => {
    const adapter = serve((config) => {
      if (config.url === presets) return presetPage(presetFixtures)
      return config.method === 'post' ? { code: 'ABC123' } : empty
    })
    renderSessions()
    const user = await fill(undefined, '12:05')
    const field = screen.getByLabelText('Horário-limite')
    const trigger = screen.getByRole('button', { name: 'Selecionar horário' })
    const dialog = screen.getByRole<HTMLDialogElement>('dialog', { hidden: true })
    dialog.showModal = () => {
      dialog.open = true
    }
    dialog.close = () => {
      dialog.open = false
    }
    const picker = within(dialog)

    await user.click(trigger)
    expect(picker.getByRole('listbox', { name: 'Hora' })).toHaveValue('12')
    expect(picker.getByRole('listbox', { name: 'Minuto' })).toHaveValue('05')
    await user.selectOptions(picker.getByLabelText('Hora'), '13')
    await user.click(picker.getByRole('button', { name: 'Cancelar' }))
    expect(field).toHaveValue('12:05')

    await user.click(trigger)
    await user.click(picker.getByRole('button', { name: 'Limpar' }))
    expect(field).toHaveValue('')

    await user.click(trigger)
    await user.selectOptions(picker.getByLabelText('Hora'), '14')
    await user.selectOptions(picker.getByLabelText('Minuto'), '00')
    await user.click(picker.getByRole('button', { name: 'Aplicar horário' }))
    expect(field).toHaveValue('14:00')
    expect(adapter.mock.calls.every(([config]) => config.method === 'get')).toBe(true)

    await user.click(screen.getByRole('button', { name: /Criar sessão/ }))
    expect(await screen.findByText('ABC123')).toBeVisible()
    const post = adapter.mock.calls.find(([config]) => config.method === 'post')?.[0]
    expect(JSON.parse(post?.data).deadline).toBe(new Date('2026-12-03T14:00').toISOString())
    expect(field).toHaveValue('')
  })

  it('usa a data local do envio se o formulário ficar aberto durante a virada do dia', async () => {
    vi.mocked(Date.now).mockReturnValue(new Date('2026-12-03T23:59').getTime())
    const adapter = serve((config) => {
      if (config.url === presets) return presetPage(presetFixtures)
      return config.method === 'post' ? { code: 'ABC123' } : empty
    })
    renderSessions()
    const user = await fill(undefined, '00:30')
    const send = screen.getByRole('button', { name: /Criar sessão/ })

    await user.click(send)
    expect(screen.getByLabelText('Horário-limite')).toHaveAccessibleDescription(
      'Informe um horário-limite futuro.',
    )
    expect(adapter.mock.calls.every(([config]) => config.method === 'get')).toBe(true)

    vi.mocked(Date.now).mockReturnValue(new Date('2026-12-04T00:01').getTime())
    await user.click(send)
    expect(await screen.findByText('ABC123')).toBeVisible()
    const post = adapter.mock.calls.find(([config]) => config.method === 'post')?.[0]
    expect(JSON.parse(post?.data).deadline).toBe(new Date('2026-12-04T00:30').toISOString())
    expect(screen.getByLabelText('Horário-limite')).toHaveValue('')
  })

  it('associa erros aos campos e preserva o formulário até o POST ser aceito', async () => {
    let attempts = 0
    const adapter = serve((config) => {
      if (config.method !== 'post')
        return config.url === presets ? presetPage(presetFixtures) : empty
      const request: SessionCreateRequest = JSON.parse(config.data)
      expect(request.description).toBe('Texto opcional')
      if (++attempts === 1)
        throw new AxiosError('422', undefined, config, undefined, {
          config,
          status: 422,
          statusText: '',
          headers: {},
          data: {
            detail: 'Dados rejeitados.',
            errors: [{ field: 'preset_id', message: 'Preset indisponível.' }],
          },
        })
      return { code: 'ABC123' }
    })
    renderSessions()
    const user = await fill()
    await user.type(screen.getByLabelText('Descrição (opcional)'), 'Texto opcional')
    await user.click(screen.getByRole('button', { name: /Criar sessão/ }))
    expect(await screen.findByText('Dados rejeitados.')).toBeVisible()
    expect(screen.getByLabelText('Preset')).toHaveAccessibleDescription('Preset indisponível.')
    expect(screen.getByLabelText('Título da avaliação')).toHaveValue('Avaliação prática')
    expect(screen.getByLabelText('Horário-limite')).toHaveValue(deadline)
    await user.click(screen.getByRole('button', { name: /Criar sessão/ }))
    expect(await screen.findByText('ABC123')).toBeVisible()
    expect(screen.getByLabelText('Título da avaliação')).toHaveValue('')
    expect(adapter.mock.calls.filter(([config]) => config.method === 'post')).toHaveLength(2)
  })

  it('oferece recarga dos presets e impede a criação com o seletor vazio', async () => {
    let reads = 0
    serve((config) => {
      if (config.url !== presets) return empty
      if (++reads === 1) throw Error()
      return presetPage([])
    })
    renderSessions()
    expect(await screen.findByText('Não foi possível carregar os presets.')).toBeVisible()
    expect(screen.getByRole('button', { name: /Criar sessão/ })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByText('Nenhum preset disponível.')).toBeVisible()
    expect(screen.getByRole('combobox')).toBeDisabled()
    expect(screen.getByRole('button', { name: /Criar sessão/ })).toBeDisabled()
  })

  it('CT-075 · seleciona o ID da cópia e conserva o preenchimento da sessão', async () => {
    const original = presetFixtures[0]
    const copy = {
      ...original,
      id: 'preset-copiado',
      name: 'Cópia de teste',
      owned: true,
      author_type: 'teacher',
    }
    const adapter = serve((config) => {
      if (config.url === presets) return presetPage([original])
      if (config.url === '/api/v1/catalog') return []
      if (config.method === 'put') {
        expect(config.url).toBe(`${presets}/${original.id}`)
        return copy
      }
      if (config.method === 'post') return { code: 'ABC123' }
      return empty
    })
    renderSessions()
    const user = await fill()
    await user.click(screen.getByRole('button', { name: 'Criar cópia do preset selecionado' }))
    expect(screen.getByText(/cria uma cópia deste preset do sistema/)).toBeVisible()
    const name = screen.getByRole('textbox', { name: 'Nome do preset' })
    await user.clear(name)
    await user.type(name, copy.name)
    await user.click(screen.getByRole('button', { name: 'Criar cópia' }))
    expect(await screen.findByText(`Cópia selecionada: ${copy.name}.`)).toBeVisible()
    await waitFor(() => expect(screen.queryByText('Carregando presets…')).toBeNull())
    expect(screen.getByLabelText('Preset')).toHaveValue(copy.id)
    expect(screen.getByRole('button', { name: 'Editar preset selecionado' })).toBeEnabled()
    expect(screen.getByLabelText('Horário-limite')).toHaveValue(deadline)
    expect(screen.getByLabelText('Título da avaliação')).toHaveValue('Avaliação prática')
    await user.click(screen.getByRole('button', { name: /Criar sessão/ }))
    await screen.findByText('ABC123')
    const post = adapter.mock.calls.find(([config]) => config.method === 'post')?.[0]
    expect(JSON.parse(post?.data).preset_id).toBe(copy.id)
  })

  it('oferece a edição ao selecionar um preset próprio e mantém sua seleção depois de salvar', async () => {
    const own: Preset = {
      ...presetFixtures[0],
      id: 'preset-proprio',
      name: 'Meu preset',
      owned: true,
      author_type: 'teacher',
    }
    const saved = { ...own, name: 'Meu preset atualizado' }
    let stored = own
    const adapter = serve((config) => {
      if (config.url === presets) return presetPage([stored])
      if (config.method === 'put') {
        stored = saved
        return stored
      }
      return config.url === '/api/v1/catalog' ? [] : empty
    })
    const user = userEvent.setup()
    renderSessions()
    await screen.findByRole('option', { name: own.name })
    await user.selectOptions(screen.getByLabelText('Preset'), own.id)
    await user.click(screen.getByRole('button', { name: 'Editar preset selecionado' }))
    expect(screen.getByRole('heading', { name: `Editar preset ${own.name}` })).toBeVisible()
    const name = screen.getByRole('textbox', { name: 'Nome do preset' })
    fireEvent.change(name, { target: { value: saved.name } })
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(await screen.findByRole('option', { name: saved.name })).toBeVisible()
    expect(screen.getByLabelText('Preset')).toHaveValue(own.id)
    expect(adapter.mock.calls.find(([config]) => config.method === 'put')?.[0].url).toBe(
      `${presets}/${own.id}`,
    )
  })

  it('navega entre páginas usando os metadados retornados pela API', async () => {
    const pages: number[] = []
    serve((config) => {
      if (config.url === presets) return presetPage(presetFixtures)
      const page: number = config.params.page
      pages.push(page)
      return {
        ...empty,
        page,
        total_pages: 2,
        total_items: 11,
        items: [
          {
            id: 'item-' + page,
            title: 'Avaliação ' + page,
            class_group: 'INF',
            status: page ? 'finished' : 'created',
            deadline: '2026-12-20T10:30:00Z',
          },
        ],
      }
    })
    renderSessions()
    await screen.findByText('Avaliação 0')
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Próxima' }))
    await screen.findByText('Avaliação 1')
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled()
    expect(
      within(screen.getByRole('navigation', { name: 'Paginação de sessões' })).getByText(
        'Página 2 de 2',
      ),
    ).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }))
    expect(await screen.findByText('Avaliação 0')).toBeVisible()
    expect(pages).toEqual([0, 1, 0])
  })
})
