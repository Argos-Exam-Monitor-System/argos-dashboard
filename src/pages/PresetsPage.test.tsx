import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { MemoryRouter } from 'react-router-dom'
import { env } from '@/config/env'
import { session } from '@/features/auth/session'
import { PresetsPage } from '@/pages/PresetsPage'
import { http } from '@/services/http/cliente'
import type { CatalogItem, Preset, PresetPage } from '@/services/presets'

const presets = '/api/v1/presets'
const catalog = '/api/v1/catalog'
const originalAdapter = http.defaults.adapter
const originalMode = env.mockResources

const chatgpt: CatalogItem = {
  id: 'c1a2b3c4-d5e6-4f70-8192-a3b4c5d6e7f8',
  name: 'ChatGPT',
  category: 'site',
  rules: { domains: ['chatgpt.com'] },
}
const own: Preset = {
  id: 'p-own',
  name: 'Meu preset',
  author_type: 'teacher',
  author: { id: 'u-me', name: 'Professora Teste' },
  created_at: '2026-12-10T12:00:00Z',
  owned: true,
  items: [{ id: 'i-1', catalog_item: { id: chatgpt.id, name: 'ChatGPT', category: 'site' } }],
}
const other: Preset = {
  id: 'p-other',
  name: 'Prova de redes',
  author_type: 'teacher',
  author: { id: 'u-other', name: 'Professor Colega' },
  created_at: '2026-12-10T12:00:00Z',
  owned: false,
  items: [],
}

function page(items: Preset[], number = 0, totalPages = 1): PresetPage {
  return { items, page: number, size: 10, total_items: items.length, total_pages: totalPages }
}

function problem(config: InternalAxiosRequestConfig, status: number, data: unknown) {
  return new AxiosError(String(status), undefined, config, undefined, {
    config,
    status,
    statusText: '',
    headers: {},
    data,
  })
}

function serve(handle: (config: InternalAxiosRequestConfig) => unknown) {
  const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
    if (config.url === catalog) return response(config, [chatgpt])
    return response(config, await handle(config))
  })
  http.defaults.adapter = adapter
  return adapter
}

/** Como a API: 201 no POST e no PUT que devolve outro preset (a cópia). */
function response(config: InternalAxiosRequestConfig, data: unknown) {
  const copied =
    config.method === 'put' && config.url !== `${presets}/${(data as Preset | undefined)?.id}`
  const status = config.method === 'post' || copied ? 201 : config.method === 'delete' ? 204 : 200
  return { config, data, status, statusText: '', headers: {} }
}

function listCalls(adapter: ReturnType<typeof serve>) {
  return adapter.mock.calls
    .map(([config]) => config)
    .filter((config) => config.url === presets && config.method === 'get')
}

function renderPresets() {
  return render(
    <MemoryRouter>
      <PresetsPage />
    </MemoryRouter>,
  )
}

describe('Página de presets (SPEC-030)', () => {
  beforeEach(() => {
    env.mockResources = false
    vi.spyOn(session, 'getAccessToken').mockReturnValue('token-de-teste')
    vi.spyOn(session, 'getClaims').mockReturnValue({ name: 'Professora Teste' })
  })
  afterEach(() => {
    env.mockResources = originalMode
    http.defaults.adapter = originalAdapter
    vi.restoreAllMocks()
  })

  it('filtra por nome, autor e item do catálogo, e volta à primeira página', async () => {
    const adapter = serve((config) =>
      config.params.page === 1 ? page([other], 1, 2) : page([own], 0, 2),
    )
    const user = userEvent.setup()
    renderPresets()

    expect(await screen.findByText('Meu preset')).toBeVisible()
    expect(listCalls(adapter)[0].params).toEqual({ page: 0, size: 10 })

    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(await screen.findByText('Prova de redes')).toBeVisible()
    expect(listCalls(adapter).at(-1)?.params).toMatchObject({ page: 1 })

    await user.type(screen.getByLabelText('Buscar por nome'), '  sem IA ')
    await user.selectOptions(screen.getByLabelText('Autor'), 'mine')
    await user.selectOptions(await screen.findByLabelText('Contém o item'), chatgpt.id)
    await user.click(screen.getByRole('button', { name: 'Filtrar presets' }))

    await waitFor(() =>
      expect(listCalls(adapter).at(-1)?.params).toEqual({
        q: 'sem IA',
        author: 'mine',
        catalog_item_id: chatgpt.id,
        page: 0,
        size: 10,
      }),
    )

    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    await waitFor(() => expect(listCalls(adapter).at(-1)?.params).toEqual({ page: 0, size: 10 }))
  })

  it('mostra a mensagem própria quando os filtros não encontram presets', async () => {
    serve((config) => (config.params.q ? page([]) : page([own])))
    const user = userEvent.setup()
    renderPresets()
    await screen.findByText('Meu preset')
    await user.type(screen.getByLabelText('Buscar por nome'), 'inexistente')
    await user.click(screen.getByRole('button', { name: 'Filtrar presets' }))
    expect(await screen.findByText('Nenhum preset encontrado com esses filtros.')).toBeVisible()
  })

  it('oferece a exclusão só no preset do usuário e pede confirmação', async () => {
    let stored = [own, other]
    const adapter = serve((config) => {
      if (config.method === 'delete') {
        expect(config.url).toBe(`${presets}/${own.id}`)
        stored = [other]
        return ''
      }
      return page(stored)
    })
    const user = userEvent.setup()
    renderPresets()

    await screen.findByText('Meu preset')
    expect(screen.queryByRole('button', { name: `Excluir ${other.name}` })).toBeNull()
    await user.click(screen.getByRole('button', { name: `Excluir ${own.name}` }))
    const dialog = screen.getByRole('alertdialog')
    expect(within(dialog).getByText(/As sessões que já o usaram não mudam/)).toBeVisible()

    await user.click(within(dialog).getByRole('button', { name: 'Manter preset' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(adapter.mock.calls.some(([config]) => config.method === 'delete')).toBe(false)

    await user.click(screen.getByRole('button', { name: `Excluir ${own.name}` }))
    await user.click(screen.getByRole('button', { name: 'Confirmar exclusão' }))

    expect(await screen.findByText('Preset excluído: Meu preset.')).toBeVisible()
    await waitFor(() => expect(screen.queryByText('Meu preset')).toBeNull())
  })

  it('mantém a confirmação com a mensagem quando a exclusão falha', async () => {
    serve((config) => {
      if (config.method === 'delete') throw problem(config, 403, { detail: 'Negado.' })
      return page([own])
    })
    const user = userEvent.setup()
    renderPresets()
    await user.click(await screen.findByRole('button', { name: `Excluir ${own.name}` }))
    await user.click(screen.getByRole('button', { name: 'Confirmar exclusão' }))
    expect(await screen.findByText('Somente o autor pode excluir o preset.')).toBeVisible()
    expect(screen.getByRole('alertdialog')).toBeVisible()
  })

  it('sugere o nome da cópia e exige um nome diferente do original', async () => {
    let puts = 0
    serve((config) => {
      if (config.method === 'put') {
        puts++
        expect(config.url).toBe(`${presets}/${other.id}`)
        const body = JSON.parse(config.data)
        return { ...other, id: 'p-copy', name: body.name, owned: true }
      }
      return page([own, other])
    })
    const user = userEvent.setup()
    renderPresets()

    await user.click(await screen.findByRole('button', { name: `Editar ${other.name}` }))
    expect(screen.getByText(/Este preset é de Professor Colega/)).toBeVisible()
    const name = screen.getByRole('textbox', { name: 'Nome do preset' })
    expect(name).toHaveValue('Professora Teste - Prova de redes')

    await user.clear(name)
    await user.type(name, '  prova DE redes ')
    await user.click(screen.getByRole('button', { name: 'Salvar preset' }))
    expect(name).toHaveAccessibleDescription('Altere o nome para criar a sua cópia.')
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(puts).toBe(0)

    await user.clear(name)
    await user.type(name, 'Redes da Professora Teste')
    await user.click(screen.getByRole('button', { name: 'Salvar preset' }))
    expect(await screen.findByText('Cópia criada: Redes da Professora Teste.')).toBeVisible()
    expect(puts).toBe(1)
  })

  it('mostra no campo o 422 da API para o nome da cópia', async () => {
    serve((config) => {
      if (config.method === 'put')
        throw problem(config, 422, {
          errors: [{ field: 'name', message: 'altere o nome para criar a sua cópia' }],
        })
      return page([other])
    })
    const user = userEvent.setup()
    renderPresets()
    await user.click(await screen.findByRole('button', { name: `Editar ${other.name}` }))
    await user.click(screen.getByRole('button', { name: 'Salvar preset' }))
    const name = screen.getByRole('textbox', { name: 'Nome do preset' })
    await waitFor(() =>
      expect(name).toHaveAccessibleDescription('Altere o nome para criar a sua cópia.'),
    )
  })

  it('edita o próprio preset com o nome atual, sem aviso de cópia', async () => {
    serve((config) => {
      if (config.method === 'put') return { ...own, updated_at: '2026-12-10T13:00:00Z' }
      return page([own])
    })
    const user = userEvent.setup()
    renderPresets()
    await user.click(await screen.findByRole('button', { name: `Editar ${own.name}` }))
    expect(screen.queryByText(/cria uma cópia/)).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Nome do preset' })).toHaveValue('Meu preset')
    await user.click(screen.getByRole('button', { name: 'Salvar preset' }))
    expect(await screen.findByText('Preset salvo: Meu preset.')).toBeVisible()
  })
})
