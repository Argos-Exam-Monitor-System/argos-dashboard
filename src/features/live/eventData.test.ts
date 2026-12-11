import { eventDetails, eventSummary } from '@/features/live/eventData'
import type { LiveEvent } from '@/features/live/model'

function event(type: string, data: Record<string, unknown>, blacklist_item?: string): LiveEvent {
  return {
    id: 'evento-1',
    participation_id: 'participacao-1',
    connection_id: 'conexao-1',
    origin: 'client',
    type,
    classification: blacklist_item ? 'alert' : 'record',
    classification_divergence: false,
    data,
    occurred_at: '2026-12-10T12:00:00Z',
    received_at: '2026-12-10T12:00:01Z',
    blacklist_item,
  }
}

const details = (item: LiveEvent) =>
  Object.fromEntries(eventDetails(item).map(({ label, value }) => [label, value]))

describe('Resumo do evento na linha do tempo', () => {
  it.each([
    [
      event('browser_url_changed', { url: 'https://chatgpt.com/c/abc-UI' }, 'ChatGPT'),
      'ChatGPT · https://chatgpt.com/c/abc-UI',
    ],
    [
      event('browser_url_changed', { url: 'https://exemplo.invalid/a' }),
      'https://exemplo.invalid/a',
    ],
    [
      event('process_started', { name: 'demo.exe', path: 'C:\\demo.exe' }, 'Demo'),
      'Demo · demo.exe',
    ],
    [event('window_focus_changed', { window_title: 'Prova' }), 'Prova'],
    [event('browser_extension_detected', { extension_id: 'abc', name: 'Ext' }), 'Ext'],
    [event('vscode_extension_detected', { extension_id: 'editor.nome' }), 'editor.nome'],
    [event('clock_changed', { kind: 'clock', shift_seconds: 125 }), 'Relógio adiantado 2 min 5 s'],
    [event('clock_changed', { kind: 'clock', shift_seconds: -3600 }), 'Relógio atrasado 1 h'],
    [
      event('clock_changed', { kind: 'timezone', from: 'A Standard Time', to: 'UTC' }),
      'Fuso de A Standard Time para UTC',
    ],
    [event('monitor_connected', { monitors: 2, previous: 1 }), '2 monitores ativos'],
    [event('removable_storage_connected', { drive: 'E:', kind: 'removable' }), 'Unidade E:'],
    [event('process_started', { name: 'Demo' }, 'Demo'), 'Demo'],
  ])('resume %#', (item, expected) => {
    expect(eventSummary(item)).toBe(expected)
  })

  it.each([
    event('windows_session_locked', {}),
    event('clock_changed', { kind: 'clock', shift_seconds: 'x' }),
    event('browser_url_changed', { url: '  ' }),
  ])('fica vazio sem dado legível %#', (item) => {
    expect(eventSummary(item)).toBeUndefined()
  })

  it('prefere a descrição e encurta textos longos', () => {
    expect(eventSummary(event('process_started', { name: 'a', description: 'Texto' }))).toBe(
      'Texto',
    )
    const url = `https://exemplo.invalid/${'a'.repeat(300)}`
    const summary = eventSummary(event('browser_url_changed', { url }))!
    expect(summary).toHaveLength(120)
    expect(summary.endsWith('…')).toBe(true)
  })
})

describe('Dados do evento no detalhe', () => {
  it('mostra a URL inteira e os demais campos do navegador', () => {
    const url = `https://chatgpt.com/c/abc-UI?q=${'b'.repeat(300)}`
    expect(
      details(
        event(
          'browser_url_changed',
          { url, browser: 'edge', pid: 42, focused: true, still_active: true },
          'ChatGPT',
        ),
      ),
    ).toEqual({
      Endereço: url,
      Navegador: 'Microsoft Edge',
      'PID do processo': '42',
      'Janela em foco na leitura': 'Sim',
      'Captura de ocorrência em andamento': 'Sim',
    })
  })

  it('mostra o caminho e a linha de comando do processo', () => {
    expect(
      details(
        event('process_started', {
          name: 'demo.exe',
          original_name: 'Demo.exe',
          path: 'C:\\Programas\\demo.exe',
          command_line: 'demo.exe --x',
          already_running: true,
          process_count: 3,
        }),
      ),
    ).toEqual({
      Nome: 'demo.exe',
      'Nome original': 'Demo.exe',
      Caminho: 'C:\\Programas\\demo.exe',
      'Linha de comando': 'demo.exe --x',
      'Quantidade de processos': '3',
      'Já aberto no início ou na troca da blacklist': 'Sim',
    })
  })

  it('mostra o ajuste do relógio e a troca de fuso', () => {
    expect(details(event('clock_changed', { kind: 'clock', shift_seconds: -90 }))).toEqual({
      'Ajuste do relógio': 'atrasado 1 min 30 s',
      'Tipo da alteração': 'Relógio',
    })
    expect(
      details(
        event('clock_changed', {
          kind: 'timezone',
          from: 'E. South America Standard Time',
          to: 'UTC',
          offset_minutes_from: -180,
          offset_minutes_to: 330,
        }),
      ),
    ).toEqual({
      'Fuso anterior': 'E. South America Standard Time',
      'Fuso novo': 'UTC',
      'Diferença de UTC anterior': 'UTC−03:00',
      'Diferença de UTC nova': 'UTC+05:30',
      'Tipo da alteração': 'Fuso horário',
    })
  })

  it('mostra extensões, unidades e motivo de adulteração', () => {
    expect(
      details(
        event('browser_extension_detected', {
          browser: 'chrome',
          extension_id: 'abcdef',
          name: 'Ext',
          version: '1.2',
          source: 'developer',
        }),
      ),
    ).toEqual({
      Navegador: 'Google Chrome',
      Nome: 'Ext',
      'ID da extensão': 'abcdef',
      Versão: '1.2',
      'Origem da instalação': 'Modo de desenvolvedor',
    })
    expect(
      details(event('removable_storage_connected', { drive: 'E:', kind: 'external', bus: 'usb' })),
    ).toEqual({ Unidade: 'E:', Ligação: 'USB', 'Tipo da unidade': 'Disco externo' })
    expect(
      details(
        event('client_tampering_detected', {
          reason: 'evidence_refused',
          evidence_id: 'ev-1',
          status: 413,
        }),
      ),
    ).toEqual({
      'ID da evidência': 'ev-1',
      Motivo: 'Print recusado pelo Serviço de Evidências',
      'Código HTTP da recusa': '413',
    })
  })

  it('omite a descrição e o motivo de integridade, que já têm lugar no detalhe', () => {
    const item = event('event_chain_broken', {
      reason: 'sequence_gap',
      description: 'Texto',
      missing_from: 3,
      missing_to: 4,
    })
    expect(details(item)).toEqual({
      'Sequência ausente a partir de': '3',
      'Sequência ausente até': '4',
    })
  })

  it('mantém campos desconhecidos como texto, com a chave técnica', () => {
    const list = eventDetails(
      event('evento_futuro', {
        campo_novo: '<b>x</b>',
        lista: [1, 2],
        vazio: null,
        desconhecido_ok: false,
      }),
    )
    expect(list).toEqual([
      { key: 'campo_novo', label: 'campo_novo', value: '<b>x</b>', known: false },
      { key: 'desconhecido_ok', label: 'desconhecido_ok', value: 'Não', known: false },
      { key: 'lista', label: 'lista', value: '[\n  1,\n  2\n]', known: false },
      { key: 'vazio', label: 'vazio', value: '—', known: false },
    ])
  })

  it('preserva valores fora do formato esperado', () => {
    const token = 'x'.repeat(500)
    const nested = { payload: [{ token }] }
    const structured = eventDetails(
      event('event_chain_broken', { description: nested, reason: nested }),
    )
    expect(structured.map(({ value }) => JSON.parse(value))).toEqual([nested, nested])
    expect(
      details(
        event('clock_changed', { kind: 'outro', shift_seconds: 1.5, offset_minutes_to: 'x' }),
      ),
    ).toEqual({
      'Ajuste do relógio': '1.5',
      'Diferença de UTC nova': 'x',
      'Tipo da alteração': 'outro',
    })
    expect(details(event('participant_disconnected', { last_seen_at: 'ontem' }))).toEqual({
      'Último sinal': 'ontem',
    })
  })
})
