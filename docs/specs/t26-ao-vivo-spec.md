# T26 · Sessão ao vivo no ARGOS Dashboard

**Issue** [argos-dashboard #12](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/12)

O professor responsável acompanha uma sessão em tempo real, consulta prints e conduz a sessão. O coordenador abre a mesma tela, inclusive para sessão de outro professor, com permissão de consulta.

## Entregas

1. **Preparação com mock.** Entregar a rota protegida `/sessoes/:id/ao-vivo` com cenário demonstrável e identificado como demonstração. Exercitar alerta, os estados de print, participantes, ações do professor, consulta pelo coordenador e reconexão com atualização de estado. Usar fixtures sintéticas e um roteiro reproduzível. O login segue pelo Keycloak.
2. **Integração real.** Usar o SSE da T21 com Bearer, REST para hidratar e reconciliar a tela, e a API central para carregar o JPEG. Para fechar a issue, validar o fluxo no Compose com o cliente ARGOS e o provocador, registrar os casos da issue para a T42 e obter CI verde e revisão de outra pessoa antes de integrar ao `develop`.

A T21 está integrada ao backend pelo [PR #49](https://github.com/Argos-Exam-Monitor-System/argos-backend/pull/49). O [PR #27 da T17](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/pull/27) está aberto na consulta inicial. O `develop` do Dashboard ainda tem a rota antiga `/sessoes/ao-vivo` como placeholder. A T17 já tem serviços, componentes e navegação de Sessões e Sala de espera para reaproveitar. A [T23](https://github.com/Argos-Exam-Monitor-System/argos-backend/issues/15) está aberta e é a dependência funcional para validar entrega e abertura do print real. A [T29](https://github.com/Argos-Exam-Monitor-System/argos-backend/issues/19) é relevante para validar a transição real para `not_received`.

## Tela e permissões

- Usar o artboard **Sessão ao vivo** do HTML vigente `ARGOS · Dashboard v2.html`. Reaproveitar o shell, os tokens de estilo e os componentes do Dashboard. Preservar cabeçalho da sessão e tempo restante, indicadores, lista de alunos, linha do tempo com filtros e painel do evento selecionado. Conferir desktop e largura menor sem corte das informações e dos controles. Usar os dados entregues pela API nas áreas do protótipo que exibem dados simulados. A chave interna de armazenamento exibida no protótipo fica fora da interface porque o contrato entrega apenas ID, SHA-256, estado e JPEG à Dashboard.
- Abrir pelo ID de uma sessão em andamento na listagem e no fluxo da Sala de espera, reaproveitando a navegação da T17. A URL direta precisa funcionar após recarregar. O modo de coordenação deve poder abrir a mesma rota por ID. A listagem institucional, histórico e relatórios ficam na T30. Playwright fica na T53. Autorização de troca de computador segue o trabalho da T54 e o fluxo já existente na T17.
- Mapear `pending` para aguardando. Em sessão em andamento, participação aprovada com conexão ativa elegível `online` fica em prova e com conexão atual `offline`, desconectada. Tratar `requested`, `approved`, `rejected`, `connected`, `disconnected` e `left`; respeitar o ID da conexão nas transições. `left` chega com `status: ended` e aparece como **Saiu**. Após recarga, usar o registro `participant_left` da participação quando disponível. `ended` sozinho significa encerramento da participação e não comprova saída voluntária. Ao finalizar a sessão, refletir o estado encerrado e preservar a indicação de quem já saiu quando houver a informação.
- Mostrar registros e alertas na linha do tempo. Alertas novos recebidos ao vivo recebem destaque visual e som uma vez por ID do evento. Oferecer interação explícita para habilitar o som quando o navegador bloquear reprodução automática. Carregamento inicial, atualização do mesmo alerta, marcação de análise, ressincronização e registros informativos não disparam som. O alerta e a evidência servem de apoio à análise humana.
- O professor dono pode marcar alerta como analisado, editar horário-limite, trocar código (avisar que o anterior perde validade) e finalizar a sessão com confirmação na página. Mostrar sucesso ou erro vindo da API, impedir duplo envio e refletir o estado retornado e os eventos SSE. Reusar validação e formatação de prazo de acordo com o contrato vigente da ação. Mostrar o código em texto quando recebido pelo fluxo de início ou de troca, usando o estado em memória existente. A consulta da sessão só entrega o instante de geração e o SSE `code_changed` chega sem o texto. Invalidar o código local se a troca vier de outra aba. Recarregar a tela não regenera código.
- Coordenador pode filtrar, selecionar alertas e abrir evidências de sessão de outro professor. As quatro ações de condução ficam indisponíveis para ele. Mostrar acesso negado para professor sem autorização e distinguir sessão inexistente, erro de carga, lista vazia e desconexão do SSE.

## Contrato de integração

Em desenvolvimento, usar o proxy Vite de `/api/v1`. Usar a composição da URL e a sessão Keycloak existentes. REST JSON reutiliza o cliente HTTP. SSE e print usam `fetch` com o token atual de acesso apenas no header `Authorization: Bearer`. Usar `VITE_DATA_SOURCE` para selecionar os adaptadores mock ou API, com a mesma tela e sem fallback silencioso.

| Operação              | API confirmada no OpenAPI do `develop`                                                                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| Obter estado          | `GET /api/v1/sessions/{id}`, `GET /api/v1/sessions/{id}/participations`, `GET /api/v1/sessions/{id}/events` |
| Ouvir alterações      | `GET /api/v1/sessions/{id}/stream` usando `@microsoft/fetch-event-source`                                   |
| Abrir print           | `GET /api/v1/evidence/{id}/content`, com o ID de `Event.evidence`                                           |
| Marcar como analisado | `POST /api/v1/events/{id}/reviewed`                                                                         |
| Editar horário-limite | `PATCH /api/v1/sessions/{id}/deadline` com `{ "deadline": "<data/hora ISO 8601>" }`                         |
| Trocar código         | `POST /api/v1/sessions/{id}/code`                                                                           |
| Finalizar sessão      | `POST /api/v1/sessions/{id}/end`                                                                            |

A consulta de eventos é paginada (`page` começa em 0, `size` padrão 50 e máximo 200) e a API ordena do mais antigo ao mais recente. Na carga e na reconexão, percorrer as páginas necessárias para recuperar o estado exibido, os indicadores e os eventos de saída. `evento` e `alerta` enviam o `Event` completo. Consolidar registros por `Event.id`. `sessao` traz `started`, `deadline_changed`, `code_changed` e `ended`. Ignorar keep-alives e mensagens fora do escopo sem afetar o stream.

### Evidências

| Dado recebido                     | Exibição                                    |
| --------------------------------- | ------------------------------------------- |
| Sem `Event.evidence`              | Sem print associado                         |
| `pending` até 2 minutos inclusive | Pendente                                    |
| `pending` há mais de 2 minutos    | Atrasada                                    |
| `received`                        | Recebida e pode abrir                       |
| `received_late`                   | Recebida com atraso e pode abrir            |
| `not_received`                    | Não recebida                                |
| `inconsistent`                    | Inconsistente, com indicação da divergência |

O contrato não expõe a data de início da pendência em `EvidenceRef`. Usar `Event.received_at` como referência para o cálculo local, sujeito à confirmação do time se houver outro campo no backend em uso. Atualizar o rótulo ao cruzar o limite mesmo sem novo evento. Atualizar o estado do print ao receber o evento correspondente ou pela recarga REST. A atualização do SSE quando a evidência chega pertence à T23. Usar um JPEG sintético no mock. Exibir o JPEG retornado pela API via URL de objeto criada do blob, revogando-a ao fechar, trocar de evento ou desmontar. Tratar imagem indisponível e erros HTTP sem inventar um novo estado de evidência. Se o contrato em uso responder `409` para pendente ou inconsistente, mostrar a informação sem abrir o arquivo. As decisões de integridade e ausência final vêm do backend.

### Reconexão

Na entrada, carregar sessão, participações e eventos por REST antes de ouvir. Quando o SSE cair, manter o último estado exibido com aviso de reconexão, renovar ou obter o token atual pela sessão existente, recarregar o estado por REST e só então reabrir o SSE. Manter o aviso até a recarga e a abertura válida da conexão. Se REST falhar, manter o aviso e tentar novamente com intervalo limitado. Usar o tratamento de autenticação existente se a sessão expirar sem renovação e tratar 403/404 como estados terminais.

O backend fecha o stream no `exp` do token e ignora `Last-Event-ID`. A aplicação controla a reconexão, inclusive quando o servidor encerra a resposta ou a aba volta a ficar ativa, para que a biblioteca não pule a etapa REST. Para cobrir a janela entre o primeiro snapshot e a assinatura, após abrir o stream confirmar o estado por REST enquanto acumula as mensagens novas e aplicar as atualizações de forma idempotente. Validar a corrida em teste, incluindo um alerta gravado nesse intervalo e uma marcação de análise concorrente. Manter só uma inscrição por tela. Cancelar requisições, timers e assinatura ao mudar sessão, sair da tela ou fazer logout.

## Validação

| Caso                   | Verificação observável                                                                                                                                                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CT-015, CT-017, CT-018 | O professor troca o código e invalida o anterior, ajusta o limite refletido no cliente e encerra após confirmação.                                                                                                                                        |
| CT-059                 | Estado de cada participante aparece corretamente, incluindo sair e desconectar, durante SSE e após recarga.                                                                                                                                               |
| CT-060                 | Um novo alerta do cliente ganha destaque e toca uma vez.                                                                                                                                                                                                  |
| CT-061, EVD-004        | A evidência disponível abre para o professor dono. Testar todos os rótulos no mock e os estados que o ambiente real permite reproduzir.                                                                                                                   |
| CT-062                 | Professor marca alerta do cliente e do servidor como analisado e a atualização se reflete sem duplicar nem tocar.                                                                                                                                         |
| CT-111, EVD-008        | Coordenador consulta sessão e print de outro professor, sem ações de condução. Professor de outra sessão recebe acesso negado.                                                                                                                            |
| TRN-09, TRN-14         | A interface trata alerta e print como elementos de análise humana.                                                                                                                                                                                        |
| Reconexão              | Derrubar apenas o SSE. Enquanto indisponível, alterar o estado da sessão ou gerar alerta. Confirmar aviso, recarga REST antes da nova escuta, atualização sem duplicação e recepção dos próximos eventos. Repetir com renovação de token e falha de REST. |
| PD-15                  | Com 50 participantes, medir p95 de até 2 s da aceitação pela API à exibição na tela. A medição de backend até SSE não cobre a etapa de exibição.                                                                                                          |

Rodar `npm run build`, `npm run lint`, `npm run format:check` e `npm test`. Cobrir no Vitest o limiar de dois minutos, a reconexão e a corrida de atualização, alerta novo versus atualização e a matriz de permissões. Anotar os resultados do mock e do Compose separadamente, com cenário, resultado e evidência para a T42. Marcar como pendente qualquer caso sem teste real.

## Referências

- [Registro de decisões do ARGOS](https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/decisoes.md) · `API-R-01`, `0312-Q8`, `0312-Q9`, `0312-Q11` e decisões `018`.
- [OpenAPI do backend](https://github.com/Argos-Exam-Monitor-System/argos-backend/blob/develop/docs/openapi/openapi.json) e [SPEC 018 da T21](https://github.com/Argos-Exam-Monitor-System/argos-backend/blob/develop/docs/specs/018-sse-por-sessao-e-alerta-analisado.md).
- [Contrato de evidências](https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/contratos/evidencias.md).
- Fontes de projeto consultadas: protótipo **ARGOS · Dashboard v2**, Plano de Testes v5.6, Declaração de Requisitos, Planejamento do Dashboard e Cronograma Individual. O Plano v5.6 anexado ainda lista PD-15 como aberta e seu CT-059 não inclui **Saiu**. Aplicar as decisões posteriores `0312-Q9` e `0312-Q11`, já refletidas na issue.
