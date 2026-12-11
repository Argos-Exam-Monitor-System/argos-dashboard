import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LiveActivity } from '@/components/organisms/LiveActivity'
import { makeMockServer } from '@/features/live/mock'
import type { LiveEvent } from '@/features/live/model'

async function renderEvent(fields: Partial<LiveEvent>) {
  const source = makeMockServer().source(['professor'], true)
  const snapshot = await source.load(new AbortController().signal)
  const gap = snapshot.events.find(({ type }) => type === 'event_chain_broken')!
  render(
    <LiveActivity
      snapshot={{ ...snapshot, events: [{ ...gap, ...fields }] }}
      source={source}
      exits={new Map()}
      now={Date.now()}
      canReview={false}
      busy={false}
      review={vi.fn()}
    />,
  )
  return within(screen.getByRole('region', { name: 'Detalhes do evento' }))
}

describe('Detalhes do evento de monitoramento', () => {
  it.each([
    ['invalid_hmac', 'Assinatura de integridade inválida'],
    ['sequence_gap', 'Lacuna na sequência de eventos'],
    ['sequence_reused', 'Número de sequência reutilizado'],
    ['sequence_regressed', 'Número de sequência informado regrediu'],
  ])('mostra o motivo %s junto à descrição original', async (reason, label) => {
    const details = await renderEvent({ data: { reason, description: 'Descrição existente.' } })
    expect(details.getByText(label)).toBeVisible()
    expect(details.getByText('Descrição existente.')).toBeVisible()
  })

  it('evita duplicar o motivo quando ele já aparece na descrição', async () => {
    const label = 'Lacuna na sequência de eventos'
    const details = await renderEvent({ data: { reason: 'sequence_gap', description: label } })
    expect(details.getByText(label)).toBeVisible()
    expect(details.getByText('Motivo de integridade')).toBeVisible()
  })

  it.each([undefined, { code: 'sequence_gap' }])(
    'preserva o detalhe quando o motivo é %j',
    async (reason) => {
      const details = await renderEvent({ data: { reason } })
      expect(
        details.getByRole('heading', { name: 'Quebra da cadeia de integridade dos eventos' }),
      ).toBeVisible()
      expect(details.queryByText('Motivo de integridade')).toBeNull()
    },
  )

  it('mostra o código de um motivo desconhecido como texto', async () => {
    const reason = '<strong>motivo_futuro</strong>'
    const details = await renderEvent({ data: { reason } })
    expect(details.getByText(/Motivo não reconhecido/)).toBeVisible()
    expect(details.getByText(reason, { selector: 'code' })).toBeVisible()
  })

  it('mostra a URL acessada e o item da blacklist na linha do tempo e no detalhe', async () => {
    const url = 'https://chatgpt.com/c/abc-UI'
    const details = await renderEvent({
      type: 'browser_url_changed',
      origin: 'client',
      blacklist_item: 'ChatGPT',
      data: { browser: 'chrome', url, pid: 7 },
    })
    const timeline = within(screen.getByRole('region', { name: 'Linha do tempo' }))
    expect(timeline.getByText(new RegExp(`ChatGPT · ${url}`))).toBeVisible()
    expect(details.getByText('Item da blacklist').nextElementSibling).toHaveTextContent('ChatGPT')
    expect(details.getByText('Endereço').nextElementSibling).toHaveTextContent(url)
    expect(details.queryByRole('link')).toBeNull()
  })

  it('mostra o endereço de um acesso informativo sem item da blacklist', async () => {
    const url = 'https://exemplo.invalid/pagina?aba=1'
    const details = await renderEvent({
      type: 'browser_url_changed',
      origin: 'client',
      classification: 'record',
      blacklist_item: undefined,
      data: { url },
    })
    const timeline = within(screen.getByRole('region', { name: 'Linha do tempo' }))
    expect(timeline.getByText(new RegExp(url.replace(/[?.]/g, '\\$&')))).toBeVisible()
    expect(details.getByText('Informativo')).toBeVisible()
    expect(details.getByText(url)).toBeVisible()
    expect(details.queryByText('Item da blacklist')).toBeNull()
  })

  it('mostra ajuste do relógio, extensão, caminho e campos desconhecidos', async () => {
    const details = await renderEvent({
      type: 'process_started',
      origin: 'client',
      data: { name: 'demo.exe', path: 'C:\\Demo\\demo.exe', extension_id: 'abc', extra: 1 },
    })
    expect(details.getByText('Caminho').nextElementSibling).toHaveTextContent('C:\\Demo\\demo.exe')
    expect(details.getByText('ID da extensão').nextElementSibling).toHaveTextContent('abc')
    expect(details.getByText('extra', { selector: 'code' })).toBeVisible()
    cleanup()
    const clock = await renderEvent({
      type: 'clock_changed',
      origin: 'client',
      data: { kind: 'clock', shift_seconds: 300 },
    })
    expect(clock.getByText('Ajuste do relógio').nextElementSibling).toHaveTextContent(
      'adiantado 5 min',
    )
  })

  it('mostra o código de um tipo desconhecido somente nos detalhes', async () => {
    const type = '<strong>evento_futuro</strong>'
    const details = await renderEvent({ type, data: { reason: 'invalid_hmac' } })
    const title = 'Tipo de evento não reconhecido'
    const timeline = within(screen.getByRole('region', { name: 'Linha do tempo' }))
    expect(timeline.getByRole('button', { name: new RegExp(title) })).toBeVisible()
    expect(timeline.queryByText(type)).toBeNull()
    expect(details.getByRole('heading', { name: title })).toBeVisible()
    expect(details.getByText(type, { selector: 'code' })).toBeVisible()
    expect(details.queryByText('Motivo de integridade')).toBeNull()
  })
})

it('amplia o mesmo print e mantém o modal aberto quando chega um evento mais recente', async () => {
  const imageUrl = 'blob:print-do-evento'
  const createObjectURL = vi.fn(() => imageUrl)
  const revokeObjectURL = vi.fn()
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL }))
  try {
    const source = makeMockServer().source(['professor'], true)
    const snapshot = await source.load(new AbortController().signal)
    const evidence = { id: 'print', sha256: 'a'.repeat(64), status: 'received_late' as const }
    const event = { ...snapshot.events[0], id: 'evento-com-print', evidence }
    let receivePrint!: (blob: Blob) => void
    const download = new Promise<Blob>((resolve) => {
      receivePrint = resolve
    })
    const fetchEvidence = vi.spyOn(source, 'evidence').mockReturnValue(download)
    const view = (events: LiveEvent[]) => (
      <LiveActivity
        snapshot={{ ...snapshot, events }}
        source={source}
        exits={new Map()}
        now={Date.now()}
        canReview={false}
        busy={false}
        review={vi.fn()}
      />
    )
    const { rerender, unmount } = render(
      view([{ ...event, evidence: { ...evidence, status: 'pending' } }]),
    )
    expect(screen.getByRole('status', { name: 'Aguardando print' })).toBeVisible()
    expect(fetchEvidence).not.toHaveBeenCalled()
    rerender(view([event]))
    expect(screen.getByRole('status', { name: 'Carregando print' })).toBeVisible()
    await act(async () => receivePrint(new Blob(['jpeg'], { type: 'image/jpeg' })))
    const user = userEvent.setup()
    const preview = await screen.findByRole('button', { name: 'Ampliar captura de tela' })
    const image = within(preview).getByAltText('')
    expect(image).toBeVisible()
    expect(image).toHaveAttribute('src', imageUrl)
    expect(screen.queryByRole('status', { name: /print/ })).toBeNull()
    expect(screen.queryByText('Ampliar print')).not.toBeInTheDocument()
    const dialog = screen.getByRole<HTMLDialogElement>('dialog', { hidden: true })
    dialog.showModal = () => {
      dialog.open = true
    }
    dialog.close = () => {
      dialog.open = false
    }

    await user.click(image)
    const modal = within(screen.getByRole('dialog', { name: 'Print do evento' }))
    const close = modal.getByRole('button', { name: 'Fechar print' })
    expect(close).toHaveFocus()
    expect(close.textContent).toBe('')
    expect(modal.getAllByRole('button')).toEqual([close])
    expect(modal.getByRole('img')).toHaveAttribute('src', imageUrl)

    rerender(
      view([
        event,
        { ...event, id: 'mais-recente', received_at: '2099-12-10T12:00:00Z', evidence: undefined },
      ]),
    )
    expect(screen.getByRole('dialog', { name: 'Print do evento' })).toBe(dialog)
    await user.click(close)
    expect(screen.queryByRole('dialog')).toBeNull()
    preview.focus()
    await user.keyboard('{Enter}')
    expect(modal.getByRole('img')).toHaveAttribute('src', imageUrl)
    expect(fetchEvidence).toHaveBeenCalledExactlyOnceWith(evidence.id, expect.any(AbortSignal))
    expect(createObjectURL).toHaveBeenCalledOnce()
    unmount()
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith(imageUrl)
  } finally {
    vi.unstubAllGlobals()
  }
})

it.each([undefined, 'pending', 'not_received', 'inconsistent'] as const)(
  'mantém a ampliação indisponível com status de evidência %s',
  async (status) => {
    const evidence = status && { id: 'print', sha256: 'a'.repeat(64), status }
    const details = await renderEvent({ evidence })
    expect(details.queryByRole('button')).toBeNull()
    expect(details.queryByRole('dialog', { hidden: true })).toBeNull()
    expect(details.queryByRole('status', { name: 'Aguardando print' }) !== null).toBe(
      status === 'pending',
    )
  },
)

it('mantém a lista de eventos acessível por teclado sem cortar os itens antigos', async () => {
  const source = makeMockServer().source(['professor'], true)
  const snapshot = await source.load(new AbortController().signal)
  const events = Array.from({ length: 30 }, (_, index) => ({
    ...snapshot.events[0],
    id: `evento-${index}`,
    sequence: index,
    evidence: undefined,
    data: { description: `Ocorrência ${index}` },
  }))
  render(
    <LiveActivity
      snapshot={{ ...snapshot, events }}
      source={source}
      exits={new Map()}
      now={Date.now()}
      canReview={false}
      busy={false}
      review={vi.fn()}
    />,
  )

  const timeline = screen.getByRole('list', { name: 'Eventos da linha do tempo' })
  expect(timeline).toHaveAttribute('tabindex', '0')
  expect(within(timeline).getAllByRole('listitem')).toHaveLength(30)
  const oldest = within(timeline).getAllByRole('button').at(-1)!
  oldest.focus()
  await userEvent.keyboard('{Enter}')
  expect(oldest).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('region', { name: 'Detalhes do evento' })).toHaveTextContent(
    'Ocorrência 0',
  )
})

it('expõe todos os valores extensos no painel focável e mantém a ação de análise', async () => {
  const source = makeMockServer().source(['professor'], true)
  const snapshot = await source.load(new AbortController().signal)
  const review = vi.fn()
  const token = 'a'.repeat(500)
  const event = {
    ...snapshot.events[0],
    classification: 'alert' as const,
    reviewed_at: undefined,
    evidence: undefined,
    data: Object.fromEntries(
      Array.from({ length: 70 }, (_, index) => [`campo_${index}`, token + index]),
    ),
  }
  render(
    <LiveActivity
      snapshot={{ ...snapshot, events: [event] }}
      source={source}
      exits={new Map()}
      now={Date.now()}
      canReview
      busy={false}
      review={review}
    />,
  )
  const details = screen.getByRole('region', { name: 'Detalhes do evento' })
  const information = within(details).getByRole('region', { name: 'Informações do evento' })
  expect(information).toHaveAttribute('tabindex', '0')
  expect(
    within(information).getByText('campo_69').closest('dt')?.nextElementSibling?.textContent,
  ).toBe(token + '69')
  await userEvent.click(within(details).getByRole('button', { name: 'Marcar como analisado' }))
  expect(review).toHaveBeenCalledExactlyOnceWith(event.id)
})
