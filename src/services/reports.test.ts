import { session } from '@/features/auth/session'
import { downloadReport } from '@/services/reports'

describe('download de PDF', () => {
  afterEach(() => {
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
