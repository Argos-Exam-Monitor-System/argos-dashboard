import { eventTypeLabel, integrityReasonLabel } from '@/features/live/eventLabels'

describe('Rótulos de monitoramento', () => {
  it.each([
    ['monitoring_started', 'Monitoramento iniciado'],
    ['monitoring_stopped', 'Monitoramento encerrado'],
    ['process_started', 'Processo iniciado'],
    ['process_ended', 'Processo encerrado'],
    ['window_focus_changed', 'Troca de janela'],
    ['window_hidden_from_capture', 'Janela oculta da captura de tela'],
    ['browser_url_changed', 'URL do navegador detectada'],
    ['browser_ai_sidebar_opened', 'Painel de IA do navegador aberto'],
    ['browser_extension_detected', 'Extensão de navegador detectada'],
    ['vscode_extension_detected', 'Extensão do VS Code detectada'],
    ['monitor_connected', 'Monitor adicional conectado'],
    ['removable_storage_connected', 'Dispositivo de armazenamento removível conectado'],
    ['network_changed', 'Alteração de rede'],
    ['proxy_changed', 'Alteração de proxy'],
    ['virtual_machine_detected', 'Máquina virtual detectada'],
    ['debugger_attached', 'Depurador detectado no cliente'],
    ['clock_changed', 'Alteração do relógio ou fuso horário'],
    ['windows_session_locked', 'Sessão do Windows bloqueada'],
    ['windows_session_switched', 'Troca de sessão do Windows'],
    ['client_tampering_detected', 'Indício de adulteração do cliente'],
    ['participant_disconnected', 'Participante desconectado'],
    ['participant_reconnected', 'Participante reconectado'],
    ['participant_left', 'Saída voluntária'],
    ['simultaneous_connection', 'Conexão simultânea'],
    ['windows_user_mismatch', 'Conta Windows divergente'],
    ['computer_switch_authorized', 'Troca de computador autorizada'],
    ['hmac_key_reissued', 'Chave de integridade emitida'],
    ['client_restarted_offline', 'Cliente reiniciado sem conexão'],
    ['event_chain_broken', 'Quebra da cadeia de integridade dos eventos'],
    ['evidence_inconsistent', 'Inconsistência na evidência'],
    ['evidence_event_missing', 'Evento da evidência ausente'],
  ])('exibe %s como %s', (type, label) => {
    expect(eventTypeLabel(type)).toEqual({ label })
  })

  it.each([
    'future_event',
    'connection_lost',
    'sequence_gap',
    'constructor',
    '__proto__',
    'toString',
  ])('preserva o código desconhecido %s', (type) => {
    expect(eventTypeLabel(type)).toEqual({ label: 'Tipo de evento não reconhecido', code: type })
  })
})

describe('Motivos de integridade', () => {
  it.each([
    ['invalid_hmac', 'Assinatura de integridade inválida'],
    ['sequence_gap', 'Lacuna na sequência de eventos'],
    ['sequence_reused', 'Número de sequência reutilizado'],
    ['sequence_regressed', 'Número de sequência informado regrediu'],
  ])('exibe %s como %s', (reason, label) => {
    expect(integrityReasonLabel(reason)).toEqual({ label })
  })

  it.each([undefined, null, '', '   ', 42, {}, []])('omite o motivo inválido %j', (reason) => {
    expect(integrityReasonLabel(reason)).toBeUndefined()
  })

  it.each(['future_reason', 'constructor', '__proto__', 'toString'])(
    'preserva o código do motivo desconhecido %s',
    (reason) => {
      expect(integrityReasonLabel(reason)).toEqual({
        label: 'Motivo não reconhecido',
        code: reason,
      })
    },
  )
})
