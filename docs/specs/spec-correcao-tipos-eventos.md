# SPEC — Correção dos rótulos de eventos no Dashboard

## 1. Identificação e objetivo

- Repositório: `argos-dashboard`.
- Tipo: correção de defeito (bugfix).
- Título da issue: Corrigir e padronizar a tradução dos tipos de eventos no Dashboard.
- Branch sugerida: `fix/event-type-labels`.
- Relação: SPEC 012 (Ao vivo), SPEC 014 (Histórico e Coordenação), RF-42 e RF-48.
- Dependências: contrato vigente de eventos e integridade; nenhuma alteração em outro repositório prevista.

Apresentar todos os tipos de eventos oficiais em português do Brasil, tanto na linha do tempo quanto no painel de detalhes, sem modificar os identificadores técnicos, a classificação ou os dados recebidos da API.

## 2. Contexto e referências

Na sessão finalizada “Prova E2E 8997eb”, em `/sessoes/7323fae1-5512-47b1-9ced-c11fbd33a400/historico`, foram observados rótulos em inglês, como `monitoring started`, `browser url changed`, `clock changed`, `event chain broken`, `debugger attached` e `client restarted offline`.

Na revisão de `develop` consultada em 10/12/2026, `src/components/organisms/LiveActivity.tsx` contém o mapa `eventNames` com 13 entradas, das quais 11 correspondem aos 31 tipos oficiais. A função `title` usa como fallback o identificador com underscores substituídos por espaços. O componente é compartilhado por `LiveSessionPage.tsx` e `HistorySessionPage.tsx`. Os identificadores não oficiais `connection_lost` e `sequence_gap` também aparecem em `src/features/live/mock.ts`, inclusive na simulação de reconexão.

Fontes de verdade, a conferir novamente antes da implementação:

- [Contrato de eventos e integridade — argos-infra](https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/contratos/eventos-e-integridade.md): catálogo de eventos do cliente e da API, campos e motivos de integridade.
- [Decisões centrais](https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/decisoes.md), [contratos comuns](https://github.com/Argos-Exam-Monitor-System/argos-infra/tree/develop/docs/project/contratos) e [glossário](https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/glossario.md).
- [ClientEventTypes.java — argos-backend](https://github.com/Argos-Exam-Monitor-System/argos-backend/blob/develop/monitoring/src/main/java/br/edu/argos/monitoring/domain/ClientEventTypes.java): catálogo de 20 tipos aceitos do cliente (não inclui eventos exclusivos do servidor).
- [SPEC-015 — backend](https://github.com/Argos-Exam-Monitor-System/argos-backend/blob/develop/docs/specs/015-eventos-recepcao-fila-e-alertas.md): validação dos tipos, integridade e eventos gerados pela API.
- `AGENTS.md`, SPECs 012 e 014 e protótipo vigente do Dashboard.

O arquivo usa nome descritivo porque a issue específica da correção não foi identificada nas fontes acessíveis.

Revisões consultadas em 10/12/2026:

| Repositório       | Revisão                                                                                                                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `argos-dashboard` | Base local confirmada no `develop` remoto em `cbd09a1dcf07a99db3d7b3a6b71f5268741c79b1`. SPECs 012 e 014, protótipo e código.                                                                              |
| `argos-infra`     | Checkout local `ee97c5194a3c5df7a8c1c75b6add586a803766ac` e `develop` remoto `d021f4a69cc82dfbeb2c24056dd46d6b48e8e43a`. Decisões, índice dos contratos, glossário e contrato de eventos e integridade.    |
| `argos-backend`   | Checkout local `0ab426c0f632d80ff68078aee4f974bd47aa510d` e `develop` remoto `d440750d846cd8003204b4e090e5be844d15d250`. O catálogo Java e a SPEC 015 consultados têm conteúdo idêntico nas duas revisões. |

O contrato remoto confirma os 31 tipos, os quatro motivos de integridade e a classificação dos eventos corrigidos na demonstração. Em relação à cópia local, a documentação central acrescenta `evidence_refused` e `screen_agent_stopped` como motivos de `client_tampering_detected`. O catálogo de tipos e os motivos de `event_chain_broken` permanecem iguais.

## 3. Comportamento esperado

### 3.1. Catálogo de rótulos

Adotar os seguintes rótulos como decisão de apresentação desta correção. Não traduzir ou alterar os valores de `LiveEvent.type`.

| Tipo oficial do cliente (20)  | Rótulo pt-BR                                     |
| ----------------------------- | ------------------------------------------------ |
| `monitoring_started`          | Monitoramento iniciado                           |
| `monitoring_stopped`          | Monitoramento encerrado                          |
| `process_started`             | Processo iniciado                                |
| `process_ended`               | Processo encerrado                               |
| `window_focus_changed`        | Troca de janela                                  |
| `window_hidden_from_capture`  | Janela oculta da captura de tela                 |
| `browser_url_changed`         | URL do navegador detectada                       |
| `browser_ai_sidebar_opened`   | Painel de IA do navegador aberto                 |
| `browser_extension_detected`  | Extensão de navegador detectada                  |
| `vscode_extension_detected`   | Extensão do VS Code detectada                    |
| `monitor_connected`           | Monitor adicional conectado                      |
| `removable_storage_connected` | Dispositivo de armazenamento removível conectado |
| `network_changed`             | Alteração de rede                                |
| `proxy_changed`               | Alteração de proxy                               |
| `virtual_machine_detected`    | Máquina virtual detectada                        |
| `debugger_attached`           | Depurador detectado no cliente                   |
| `clock_changed`               | Alteração do relógio ou fuso horário             |
| `windows_session_locked`      | Sessão do Windows bloqueada                      |
| `windows_session_switched`    | Troca de sessão do Windows                       |
| `client_tampering_detected`   | Indício de adulteração do cliente                |

| Tipo oficial da API (11)     | Rótulo pt-BR                                |
| ---------------------------- | ------------------------------------------- |
| `participant_disconnected`   | Participante desconectado                   |
| `participant_reconnected`    | Participante reconectado                    |
| `participant_left`           | Saída voluntária                            |
| `simultaneous_connection`    | Conexão simultânea                          |
| `windows_user_mismatch`      | Conta Windows divergente                    |
| `computer_switch_authorized` | Troca de computador autorizada              |
| `hmac_key_reissued`          | Chave de integridade emitida                |
| `client_restarted_offline`   | Cliente reiniciado sem conexão              |
| `event_chain_broken`         | Quebra da cadeia de integridade dos eventos |
| `evidence_inconsistent`      | Inconsistência na evidência                 |
| `evidence_event_missing`     | Evento da evidência ausente                 |

Os 11 rótulos oficiais já existentes permanecem inalterados. O rótulo de URL é intencionalmente neutro, pois `already_open` e `still_active` podem indicar uma página já aberta, não uma nova navegação. O rótulo de adulteração não constitui determinação de fraude.

### 3.2. Motivos de integridade

Quando `type` for `event_chain_broken`, apresentar o motivo conhecido em português no painel de detalhes, adicionalmente à descrição existente, sem duplicar texto quando já houver uma apresentação equivalente.

| `data.reason`        | Texto proposto                         |
| -------------------- | -------------------------------------- |
| `invalid_hmac`       | Assinatura de integridade inválida     |
| `sequence_gap`       | Lacuna na sequência de eventos         |
| `sequence_reused`    | Número de sequência reutilizado        |
| `sequence_regressed` | Número de sequência informado regrediu |

Se o motivo estiver ausente, vazio, malformado ou não for reconhecido, manter o título e os demais detalhes; para um motivo desconhecido não vazio, usar “Motivo não reconhecido” e preservar seu valor técnico em texto nos detalhes. Não inferir um motivo ou alterar a classificação do evento. Não expandir o escopo para traduzir todo o objeto `data`.

### 3.3. Tipo desconhecido e compatibilidade

Se a API retornar um tipo ainda não contemplado, exibir “Tipo de evento não reconhecido” na linha do tempo e nos detalhes, com o identificador original disponível no painel de detalhes. Não ocultar o evento, não modificar o identificador, não falhar na renderização e não substituir por outro tipo oficial. Renderizar valores externos como texto, nunca HTML bruto. Manter a classificação recebida.

`connection_lost` e `sequence_gap` não são tipos oficiais. Não manter esses nomes como tipos canônicos nem criar aliases silenciosos para payloads reais. Caso apareçam em registros antigos, tratá-los pelo fallback, preservando o valor original. Se houver evidência de que a API vigente ainda os emite como `type`, registrar a divergência contratual para alinhamento; não mascará-la no frontend.

### 3.4. Consistência das telas

Usar os mesmos rótulos na linha do tempo e no título do detalhe de Ao vivo (`/sessoes/:id/ao-vivo`) e Histórico (`/sessoes/:id/historico`), inclusive na consulta autorizada do coordenador. Os dados carregados via REST e os recebidos por SSE devem usar a mesma apresentação, sem tratamento especial no transporte.

Manter filtros, ordenação, seleção, sons, destaque de alertas, estados dos participantes, evidências, ações, permissões e layout atuais. Verificar rótulos longos em desktop e na largura menor já suportada; ajustar somente se necessário para evitar sobreposição ou corte indevido.

## 4. Decisões técnicas

- Extrair o mapa e a resolução de rótulos/motivos para um módulo puro e testável próximo a `src/features/live/` (por exemplo, `eventLabels.ts`), respeitando as convenções locais. Reutilizar a mesma função em todas as apresentações de tipo que forem identificadas no escopo.
- Manter `LiveEvent.type` como string na fronteira da API, permitindo evolução e fallback. O catálogo de apresentação pode ter tipagem fechada; a consulta deve aceitar strings desconhecidas e verificar propriedades próprias do mapa (ou usar `Map`), inclusive para entradas como `constructor` e `__proto__`.
- Corrigir os mocks iniciais e os da reconexão: `connection_lost` deve ser substituído por `participant_disconnected`, evento de origem `server`, classificado como `alert`, com `data.last_seen_at` coerente com a desconexão; `sequence_gap` deve ser representado por `event_chain_broken`, origem `server`, classificação `alert`, com `data.reason: 'sequence_gap'`, `missing_from` e `missing_to` coerentes com o cenário. Não fabricar evidências de tela para esses eventos de origem servidor. A queda do SSE continua sendo uma queda de transporte, e o evento gravado durante ela é uma ocorrência independente para testar a recuperação REST/SSE.
- Revisar a construção dos mocks afetados: a existência de evidência não pode determinar por si só a origem ou a classificação de um evento. O mock atual de `window_focus_changed` com evidência pendente também diverge do contrato (troca de foco é registro); corrigir esse exemplo de forma localizada, mantendo a demonstração dos cinco estados de evidência por meio de eventos compatíveis. Preservar os cenários de saída voluntária e revisão.
- Atualizar referências a tipos antigos nos testes/fixtures ativos, sem reescrever registros de evidências históricas. Não adicionar biblioteca de internacionalização nem duplicar catálogo por tela. Não alterar API, SSE, banco, backend, infra, cliente ou serviço de relatórios.
- Se a fonte central tiver novos tipos ou semântica conflitante com esta SPEC, documentar e solicitar alinhamento apenas do ponto divergente antes de mudar o contrato ou ampliar o escopo.

## 5. Critérios de aceite

- [x] CA-01 — Todos os 20 tipos do cliente e 11 da API da revisão consultada têm rótulo explícito em português, conforme as tabelas; os 11 rótulos válidos existentes são preservados.
- [x] CA-02 — Os seis eventos relatados no E2E aparecem traduzidos na linha do tempo e nos detalhes, no Ao vivo e no Histórico, para perfis autorizados. O identificador original não é alterado. Verificado com fixtures equivalentes.
- [x] CA-03 — Os quatro motivos contratuais de `event_chain_broken` aparecem corretamente nos detalhes; motivo ausente ou desconhecido não quebra a interface.
- [x] CA-04 — Tipos desconhecidos, inclusive identificadores legados e chaves especiais de objeto, permanecem visíveis com fallback em português, identificador técnico consultável e classificação inalterada.
- [x] CA-05 — Mocks ativos não emitem `connection_lost` ou `sequence_gap` como tipo. Desconexão, integridade, origem, dados e classificação correspondem ao contrato, e os cinco estados de evidência continuam demonstráveis.
- [x] CA-06 — Testes de regressão confirmam rótulos em ambos os contextos, filtros e comportamento de seleção/revisão, e a reconexão continua recuperando eventos sem duplicidade. Nenhuma mudança de autorização, classificação real ou acionamento sonoro por causa da tradução.
- [x] CA-07 — `npm run build`, `npm run lint`, `npm run format:check` e `npm test` passam. Os resultados estão registrados abaixo.
- [ ] CA-08 — Conferir visualmente as duas telas em desktop e largura menor. Validar a sessão E2E original no ambiente autorizado, se ainda existir e estiver acessível, sem alterar seus registros. Caso indisponível, usar massa equivalente em ambiente real autorizado ou registrar a validação real como pendente, distinguindo-a de testes com mock.

## 6. Verificação e evidências

Adicionar teste parametrizado do catálogo com os 31 pares esperados a partir de uma tabela de referência independente da implementação; cobrir motivos, fallback e entradas desconhecidas. Adicionar teste de renderização do componente compartilhado para lista e detalhe, com cobertura dos fluxos das duas páginas usando a infraestrutura existente. Exercitar `mock.ts` e a reconciliação em `watch.test.ts`, conforme os cenários já existentes. Não instalar uma nova ferramenta apenas para esta correção.

Registrar na SPEC/PR: SHA das fontes consultadas, arquivos alterados, quantidade de testes e resultados, evidência da verificação visual, modo de dados usado e validações reais feitas ou pendentes. Não anexar tokens, nomes reais de participantes ou prints com dados pessoais.

### Registro da execução em 10/12/2026

- Branch local `fix/event-type-labels`. A busca na lista de issues do Dashboard no GitHub não identificou uma issue para a correção.
- `eventLabels.ts` centraliza o catálogo e os motivos. `LiveActivity.tsx` usa o catálogo nas duas telas. `mock.ts` corrige as fixtures de desconexão, integridade e troca de foco. A cobertura foi adicionada em `eventLabels.test.ts`, `LiveActivity.test.tsx`, `index.test.tsx` e `watch.test.ts`.
- Testes direcionados aprovados com 137 casos em quatro arquivos. `npm test` aprovado com 187 casos em 11 arquivos. `npm run lint` e `npm run format:check` aprovados. `npm run build` aprovado com aviso do Vite sobre o pacote JavaScript de 527,26 kB após minificação.
- Chromium 159, com dados sintéticos equivalentes e autenticação simulada. Em cada tela, a seleção dos seis eventos relatados, de um rótulo longo adicional e do tipo desconhecido mostrou o mesmo rótulo na linha do tempo e no painel. Em 1440 px foram conferidas as duas áreas lado a lado e, em 390 px, empilhadas. O título de quebra de integridade ocupou duas linhas no painel sem corte ou rolagem horizontal. O motivo ficou legível nas duas larguras. A composição do Ao vivo foi comparada com sua prancha no protótipo.
- Validação real da sessão original pendente. A API e o Keycloak locais estavam indisponíveis e o daemon do Docker estava inacessível. A verificação com fixtures não escreve registros reais.

## 7. Fora do escopo

Tradução de todos os textos livres da API ou de metadados técnicos, internacionalização geral, alteração de PDF/relatórios, revisão de regras de negócio, mudanças no contrato ou na persistência, redesign das telas, alteração de infraestrutura ou correções não relacionadas. A tradução é exclusivamente de apresentação.
