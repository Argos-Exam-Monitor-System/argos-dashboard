import { env } from '@/config/env'
import { session } from '@/features/auth/session'
import { downloadReport } from '@/services/reports'

describe('download de PDF no modo API', () => {
  const mode = env.mockResources

  beforeEach(() => {
    env.mockResources = false
  })

  afterEach(() => {
    env.mockResources = mode
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('RPT-006 · busca o PDF com Bearer no cabeçalho e libera a URL temporária', async () => {
    vi.useFakeTimers()
    vi.spyOn(session, 'accessToken').mockResolvedValue('token-sintetico')
    const fetchPdf = vi.fn().mockResolvedValue(
      new Response('%PDF', {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'attachment; filename="relatorio.pdf"',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchPdf)
    const create = vi.fn(() => 'blob:temporaria')
    const revoke = vi.fn()
    vi.stubGlobal(
      'URL',
      Object.assign(class extends URL {}, { createObjectURL: create, revokeObjectURL: revoke }),
    )
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe('relatorio.pdf')
      expect(this.href).toBe('blob:temporaria')
    })
    const signal = new AbortController().signal
    await downloadReport('r1', signal)
    expect(fetchPdf).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/\/api\/v1\/reports\/r1\/download$/),
      {
        headers: { Authorization: 'Bearer token-sintetico', Accept: 'application/pdf' },
        signal,
      },
    )
    expect(click).toHaveBeenCalledOnce()
    await vi.runAllTimersAsync()
    expect(revoke).toHaveBeenCalledWith('blob:temporaria')
  })

  it('renova o Bearer quando a API recusa o token e repete pelo endpoint integrado', async () => {
    const accessToken = vi
      .spyOn(session, 'accessToken')
      .mockResolvedValueOnce('atual')
      .mockResolvedValueOnce('renovado')
    const fetchPdf = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
    vi.stubGlobal('fetch', fetchPdf)

    await expect(downloadReport('r1', new AbortController().signal)).rejects.toMatchObject({
      status: 404,
    })
    expect(accessToken.mock.calls).toEqual([[30], [-1]])
    expect(fetchPdf.mock.calls.map(([url, init]) => [url, init.headers.Authorization])).toEqual([
      [expect.stringMatching(/\/api\/v1\/reports\/r1\/download$/), 'Bearer atual'],
      [expect.stringMatching(/\/api\/v1\/reports\/r1\/download$/), 'Bearer renovado'],
    ])
  })

  it('respeita Retry-After e recusa corpo que não é PDF', async () => {
    vi.spyOn(session, 'accessToken').mockResolvedValue('token-sintetico')
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response('falha', { status: 503, headers: { 'Retry-After': '10' } }),
        )
        .mockResolvedValueOnce(
          new Response('mensagem', { headers: { 'Content-Type': 'text/plain' } }),
        ),
    )
    const signal = new AbortController().signal
    await expect(downloadReport('r1', signal)).rejects.toMatchObject({
      status: 503,
      retryAt: expect.any(Number),
    })
    await expect(downloadReport('r1', signal)).rejects.toMatchObject({ status: 502 })
  })
})
