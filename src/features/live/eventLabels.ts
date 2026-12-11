const eventLabels = new Map<string, string>([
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
  ['participant_removed', 'Aluno retirado pelo professor'],
  ['participant_left', 'Saída voluntária'],
  ['simultaneous_connection', 'Conexão simultânea'],
  ['windows_user_mismatch', 'Conta Windows divergente'],
  ['computer_switch_authorized', 'Troca de computador autorizada'],
  ['hmac_key_reissued', 'Chave de integridade emitida'],
  ['client_restarted_offline', 'Cliente reiniciado sem conexão'],
  ['event_chain_broken', 'Quebra da cadeia de integridade dos eventos'],
  ['evidence_inconsistent', 'Inconsistência na evidência'],
  ['evidence_event_missing', 'Evento da evidência ausente'],
])

const reasonLabels = new Map<string, string>([
  ['invalid_hmac', 'Assinatura de integridade inválida'],
  ['sequence_gap', 'Lacuna na sequência de eventos'],
  ['sequence_reused', 'Número de sequência reutilizado'],
  ['sequence_regressed', 'Número de sequência informado regrediu'],
])

type Label = { label: string; code?: string }

export function eventTypeLabel(type: string): Label {
  const label = eventLabels.get(type)
  return label ? { label } : { label: 'Tipo de evento não reconhecido', code: type }
}

export function integrityReasonLabel(reason: unknown): Label | undefined {
  if (typeof reason !== 'string' || reason.trim() === '') return undefined
  const label = reasonLabels.get(reason)
  return label ? { label } : { label: 'Motivo não reconhecido', code: reason }
}
