# T26 · Sessão ao vivo no ARGOS Dashboard

**Issue** [argos-dashboard #12](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/12)

O professor responsável acompanha uma sessão em tempo real, consulta prints e conduz a sessão. O coordenador abre a mesma tela, inclusive para sessão de outro professor, com permissão de consulta.

## Ajuste autorizado · rolagem dos detalhes da evidência (11/12/2026)

Murilo solicitou nesta conversa limitar a altura dos detalhes quando houver muito
texto e manter o botão de análise fora da área rolável, abaixo dela. O ajuste usa
o painel compartilhado pelo Ao vivo e pelo Histórico, sem alterar permissões.

- Detalhes com altura máxima de `min(24rem, 45dvh)` e rolagem vertical quando necessário.
- Preservar texto completo, quebra de URLs e hashes e acesso à área por teclado.
- Cabeçalho e prévia do print permanecem fora da rolagem dos detalhes.
- Botão, estado de análise e orientação de análise humana ficam em rodapé separado.
- Verificar textos longos e curtos em desktop e 390 px; executar build, lint,
  formatação e suíte existente. Evidências e limitações serão registradas ao final.

Validação em 11/12/2026: build, lint, formatação e `npm test -- --maxWorkers=1`
passaram novamente sobre `develop` (`a56ada3`), com 259 testes em 13 arquivos.
Permanece o aviso preexistente de chunk
JavaScript acima de 500 kB. `git diff --check` passou.

Após autorização expressa do Murilo para Playwright/Edge local, o componente real
foi renderizado em página temporária com dados exclusivamente sintéticos. Em
1440×900, 900×900, 390×844 e 390×667, URLs extensas ficaram na região rolável,
sem transbordamento horizontal; a rolagem por teclado preservou a posição relativa
do rodapé e a ação de análise funcionou. Texto curto não exigiu rolagem; registro,
consulta sem permissão e alerta já analisado preservaram a ausência do botão.
A inspeção visual confirmou o rodapé abaixo dos detalhes no desktop e em 390 px.

Evidência: [resultados de rolagem](../evidencias/rolagem-evidencia-20261211.json).
O navegador conectado estava indisponível; foi usado Edge headless autorizado.
Não foi repetido o ensaio autenticado completo, nem houve deploy.
Alteração na branch isolada `fix/painel-evidencia-rolagem`, pronta para revisão humana.

## Extensão aprovada · ingresso e retirada manual (11/12/2026)

Murilo autorizou nesta conversa implementar os pedidos na tela ao vivo seguindo o
design system existente e aprovou explicitamente a retirada manual e o novo ingresso.
Esta extensão cobre RF-21, RF-22, RN-22 e a decisão `1112-retirada`.

- Exibir **Pedidos de ingresso**, contador e vazio, atualizados por REST/SSE. Reusar
  `ParticipationList` e `ConnectionDetails`: matrícula, computador, conta Windows,
  indicação de ingresso tardio e situação inicial. Dono aprova/recusa pelos endpoints
  existentes, sem sair do acompanhamento. Oferecer atualização e acesso à Sala de espera.
- Na lista de alunos, dono retira participação aprovada com confirmação identificando
  aluno/computador e explicando que novo ingresso exige aprovação. A rota
  `POST /participations/{id}/remove` é definida na SPEC-029 do backend. Não apagar dados.
- Distinguir **Retirado** de **Saiu**, inclusive após recarga e no histórico, usando
  `participant_removed` e SSE `removed`. Preservar retorno automático após queda no
  mesmo computador quando a participação segue aprovada. Retirada e saída não impedem
  novo pedido pendente na mesma participação.
- Coordenador de sessão alheia apenas consulta; sem ações na sessão finalizada ou
  durante reconexão. Impedir envio concorrente; informar 403/404/409 e falhas de rede.
- Usar cartões, tokens, botões e espaçamentos compartilhados. Validar teclado,
  confirmação/cancelamento e desktop/390 px quando o navegador estiver acessível.

Registro de verificações desta extensão ao final desta spec.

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

Na edição do horário-limite, preencher o seletor de hora e minuto com o horário vigente. Ao salvar, combinar a seleção com a data atual no fuso do navegador e enviar o novo prazo em UTC.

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

Solicitação aprovada por Murilo em 11/12/2026: enquanto o print está `pending`,
reservar sua área de prévia e centralizar um ícone simples de carregamento animado.
Manter o indicador durante o download, substituindo-o pela imagem quando disponível.
Não buscar conteúdo antes de `received`/`received_late`; preservar os rótulos de
evidência, fornecer nome acessível e respeitar preferência por movimento reduzido.

Validação local deste ajuste: build, lint, formatação e 249 testes PASS. O teste
existente cobre a transição de pendente para download e imagem, sem buscar o JPEG
antes da disponibilidade. Playwright/Edge com login real e metadados sintéticos
confirmou o indicador em desktop/390 px, animação ativa e movimento reduzido.

O contrato não expõe a data de início da pendência em `EvidenceRef`. Usar `Event.received_at` como referência para o cálculo local, sujeito à confirmação do time se houver outro campo no backend em uso. Atualizar o rótulo ao cruzar o limite mesmo sem novo evento. Atualizar o estado do print ao receber o evento correspondente ou pela recarga REST. A atualização do SSE quando a evidência chega pertence à T23. Usar um JPEG sintético no mock. Exibir o JPEG retornado pela API via URL de objeto criada do blob, revogando-a ao trocar de evento ou desmontar. Tratar imagem indisponível e erros HTTP sem inventar um novo estado de evidência. Se o contrato em uso responder `409` para pendente ou inconsistente, mostrar a informação sem abrir o arquivo. As decisões de integridade e ausência final vêm do backend.

### Reconexão

Na entrada, carregar sessão, participações e eventos por REST antes de ouvir. Quando o SSE cair, manter o último estado exibido com aviso de reconexão, renovar ou obter o token atual pela sessão existente, recarregar o estado por REST e só então reabrir o SSE. Manter o aviso até a recarga e a abertura válida da conexão. Se REST falhar, manter o aviso e tentar novamente com intervalo limitado. Usar o tratamento de autenticação existente se a sessão expirar sem renovação e tratar 403/404 como estados terminais.

O backend fecha o stream no `exp` do token e ignora `Last-Event-ID`. A aplicação controla a reconexão, inclusive quando o servidor encerra a resposta ou a aba volta a ficar ativa, para que a biblioteca não pule a etapa REST. Para cobrir a janela entre o primeiro snapshot e a assinatura, após abrir o stream confirmar o estado por REST enquanto acumula as mensagens novas e aplicar as atualizações de forma idempotente. Validar a corrida em teste, incluindo um alerta gravado nesse intervalo e uma marcação de análise concorrente. Manter só uma inscrição por tela. Cancelar requisições, timers e assinatura ao mudar sessão, sair da tela ou fazer logout.

## Validação

| Caso                   | Verificação observável                                                                                                                                                                                                                                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CT-015, CT-017, CT-018 | O professor troca o código e invalida o anterior, ajusta o limite refletido no cliente e encerra após confirmação.                                                                                                                                                                                             |
| CT-059                 | Estado de cada participante aparece corretamente, incluindo sair e desconectar, durante SSE e após recarga.                                                                                                                                                                                                    |
| CT-060                 | Um novo alerta do cliente ganha destaque e toca uma vez.                                                                                                                                                                                                                                                       |
| CT-061, EVD-004        | A evidência disponível abre para o professor dono. Testar todos os rótulos no mock e os estados que o ambiente real permite reproduzir.                                                                                                                                                                        |
| CT-062                 | Professor marca alerta do cliente e do servidor como analisado e a atualização se reflete sem duplicar nem tocar.                                                                                                                                                                                              |
| CT-111, EVD-008        | Coordenador consulta sessão e print de outro professor, sem ações de condução. Professor de outra sessão recebe acesso negado.                                                                                                                                                                                 |
| TRN-09, TRN-14         | A interface trata alerta e print como elementos de análise humana.                                                                                                                                                                                                                                             |
| Reconexão              | Derrubar apenas o SSE. Enquanto indisponível, alterar o estado da sessão ou gerar alerta. Confirmar aviso, recarga REST antes da nova escuta, atualização sem duplicação e recepção dos próximos eventos. Repetir com falha de REST e também sem interromper a conexão, deixando o token expirar naturalmente. |
| PD-15                  | Com 50 participantes, medir p95 de até 2 s da aceitação pela API à exibição na tela. A medição de backend até SSE não cobre a etapa de exibição.                                                                                                                                                               |

Rodar `npm run build`, `npm run lint`, `npm run format:check` e `npm test`. Cobrir no Vitest o limiar de dois minutos, a reconexão e a corrida de atualização, alerta novo versus atualização e a matriz de permissões. Anotar os resultados do mock e do Compose separadamente, com cenário, resultado e evidência para a T42. Marcar como pendente qualquer caso sem teste real.

## Referências

- [Registro de decisões do ARGOS](https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/decisoes.md) · `API-R-01`, `0312-Q8`, `0312-Q9`, `0312-Q11` e decisões `018`.
- [OpenAPI do backend](https://github.com/Argos-Exam-Monitor-System/argos-backend/blob/develop/docs/openapi/openapi.json) e [SPEC 018 da T21](https://github.com/Argos-Exam-Monitor-System/argos-backend/blob/develop/docs/specs/018-sse-por-sessao-e-alerta-analisado.md).
- [Contrato de evidências](https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/contratos/evidencias.md).
- Fontes de projeto consultadas: protótipo **ARGOS · Dashboard v2**, Plano de Testes v5.6, Declaração de Requisitos, Planejamento do Dashboard e Cronograma Individual. O Plano v5.6 anexado ainda lista PD-15 como aberta e seu CT-059 não inclui **Saiu**. Aplicar as decisões posteriores `0312-Q9` e `0312-Q11`, já refletidas na issue.

## Roteiro local

### Demonstração

1. Inicie o dashboard com `VITE_DATA_SOURCE=mock` e entre pelo Keycloak com um professor. Em **Sessões**, abra **Ao vivo** na sessão em andamento. A URL direta é `/sessoes/demonstracao/ao-vivo`. Uma nova entrada na demonstração reinicia os dados sintéticos.
2. Confira **Aguardando**, **Em prova**, **Desconectado**, **Saiu** e **Encerrada** na lista. Use **Alterar estado de Lucas** para passar por desconexão, saída, novo pedido e aprovação. Filtre por aluno e pelos botões da linha do tempo. A classificação da API fornece alerta e registro informativo, incluindo a divergência como alerta. O filtro **Analisados** usa a marcação da API.
3. Entre com o som inicialmente desabilitado. Clique em **Habilitar som dos alertas** e **Gerar alerta**. O novo alerta ganha destaque e toca uma vez. Selecione o evento, confira o JPEG sintético exibido no painel e marque o alerta como analisado. O mesmo ID fica na linha do tempo sem tocar novamente. Nos eventos iniciais, confira também os estados pendente, atrasada, recebida com atraso, não recebida e inconsistente. Recarregue a demonstração para repor a evidência pendente na janela de dois minutos.
4. Clique em **Simular queda do stream**. A demonstração grava uma **Lacuna na sequência** durante a queda, sem enviá-la pela assinatura. Confira o aviso de reconexão, a inclusão do registro no próximo snapshot e o retorno do estado conectado. Clique em **Gerar alerta** novamente para comprovar que a escuta retomou.
5. Use **Visualizar como** para entrar como coordenador e conferir a consulta da linha do tempo e do print sem ações de condução. Escolha **Outro professor** para reproduzir acesso negado. Volte ao professor responsável, altere o horário-limite, confirme a troca de código e finalize a sessão com confirmação na página.

### API

1. Inicie o dashboard com `VITE_DATA_SOURCE=api` e configure `VITE_API_BASE_URL` com o endereço da API ou do proxy do Compose. Use a origem e a porta autorizadas no client `argos-dashboard` do Keycloak.
2. Entre com um professor, crie uma sessão de teste e inicie pela Sala de espera. Abra **Acompanhar ao vivo**. Confirme no navegador os GET de sessão, participações e eventos, a abertura `200 text/event-stream` e a segunda leitura REST. Ao alternar de aba e retornar, confira a ressincronização. Recarregue a URL da sessão.
3. Troque o código e confirme o aviso. Abra a mesma sessão em outra aba e regenere o código para conferir que a anterior perde o valor em memória. Edite o horário-limite e finalize a sessão após confirmar. Entre com um coordenador e visite o mesmo ID, de outro professor, em modo consulta. Entre com outro professor e confirme o `403`.
4. Com cliente ARGOS, provocador e mensageria disponíveis, faça o ingresso, provoque alertas do cliente e do servidor, teste a revisão e os estados da participação. Em uma interrupção somente do stream, gere um alerta e confirme a recuperação via REST e a recepção de alertas posteriores. Repita na expiração do token. A abertura real do JPEG requer que a T23 esteja implantada com o Serviço de Evidências e o MinIO. A T29 é a dependência do estado final `not_received`.
5. Para PD-15, use 50 participantes e a mesma base de tempo para a aceitação pela API e a apresentação no navegador. Registre o p95 dessa medição.

### Decisões de integração

- A T21 entrega alterações de participação por ID de conexão e confirma os detalhes pelo REST. O Dashboard reconcilia a participação ao receber essas mensagens e usa o registro `participant_left` para distinguir saída voluntária após recarga. A decisão `018-Q-04`/ `018-Q-11` autoriza revisão para professor dono mesmo após finalizar a sessão e mantém coordenadores em consulta.
- A revisão da T21 consultada no checkout local é `01b0f3b`. A revisão servida localmente documenta stream real e paginação de eventos. No código dessa revisão, o endpoint de evidência ainda é um contrato de exemplo com JPEG de 1 × 1 pixel. O Compose original, consultado durante a validação, tinha Keycloak e PostgreSQL, sem Serviço de Evidências.
- A branch local `feature/t26-ao-vivo` foi criada de `feat/t17-integracao-sessoes` (`1a3797b`), pois o PR #27 estava aberto. Refaça a revisão final contra o `develop` quando a T17 for integrada.

## Resultados locais da T26

Em 07/12/2026, a demonstração e a API foram exercitadas no navegador. A validação da API usou o binário local da T21 (`01b0f3b`), Keycloak, PostgreSQL e RabbitMQ isolados, com a topologia versionada. O login do Dashboard usou o fluxo normal do Keycloak. Um emissor de teste enviou as requisições de ingresso, saída, heartbeat e lotes assinados de eventos pelo protocolo do cliente, usando identidades sintéticas. Os alertas foram persistidos pelo backend real. A execução com o aplicativo ARGOS e o provocador permanece pendente. O Compose original recusou a credencial de teste versionada e seu ambiente foi preservado.

| Caso      | Mock                                                                                                                   | API real                                                                                                                                                                                                                                                                                                                                                              |
| --------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CT-015    | Passou. Confirmação e troca de código refletidas na tela.                                                              | Passou na tela e no protocolo. A troca externa ocultou o código anterior pelo SSE. O ingresso HTTP devolveu `422` com o código antigo e `201` com o novo.                                                                                                                                                                                                             |
| CT-017    | Passou. Novo horário-limite exibido.                                                                                   | Passou na tela e no protocolo. O valor salvo pela tela apareceu no heartbeat. Na simulação anterior de perda do stream, a alteração de prazo fora da tela também foi recuperada pelo REST. A conferência no aplicativo ARGOS permanece pendente.                                                                                                                      |
| CT-018    | Passou. Confirmação na página e sessão encerrada.                                                                      | Passou na tela e no protocolo. Após a confirmação, a tela exibiu a sessão encerrada e o heartbeat respondeu com `session_status: finished`. A parada do monitoramento no aplicativo ARGOS permanece pendente.                                                                                                                                                         |
| CT-059    | Passou. Cinco estados visíveis e transições verificadas durante a escuta.                                              | Passou com participantes sintéticos. Foram conferidos Aguardando, Em prova, Desconectado, Saiu e Encerrada. Sem heartbeat, a API manteve a participação aprovada e a conexão offline. Em outra participação, a saída registrou `participant_left`. Após o REST da reconexão e após recarregar a página, a tela continuou mostrando Desconectado e Saiu separadamente. |
| CT-060    | Passou. Novo alerta destacado e um disparo de som após habilitá-lo.                                                    | Passou com emissor de teste. O lote recebeu `202`, o alerta chegou por SSE e disparou o som uma vez. Outro alerta novo fez o mesmo após a reconexão natural. Falta repetir com o aplicativo ARGOS e o provocador.                                                                                                                                                     |
| CT-061    | Passou. JPEG sintético de 640 × 392 e seis rótulos de evidência.                                                       | Pendente com o JPEG real e os estados da T23 e T29.                                                                                                                                                                                                                                                                                                                   |
| CT-062    | Passou. Revisão de alertas simulados do cliente e do servidor sem repetição do som.                                    | Passou. O professor marcou pela tela um alerta do emissor de teste e um alerta do servidor (`participant_disconnected`). Os dois POSTs responderam `200`, o GET com `reviewed=true` confirmou autor e horário e cada alerta permaneceu em uma única linha, sem novo disparo de som.                                                                                   |
| CT-111    | Passou. Coordenador consultou em modo leitura e outro professor recebeu acesso negado.                                 | Passou na validação isolada anterior. Coordenador consultou sessão alheia em andamento, recebeu `403` ao tentar conduzir e outro professor recebeu `403` na leitura.                                                                                                                                                                                                  |
| EVD-004   | Passou com o JPEG sintético na visão do professor.                                                                     | Pendente com a T23.                                                                                                                                                                                                                                                                                                                                                   |
| EVD-008   | Passou com o mesmo JPEG sintético na visão de coordenador.                                                             | Consulta em modo leitura passou no CT-111. O JPEG permanece pendente com a T23.                                                                                                                                                                                                                                                                                       |
| TRN-09    | Passou. O painel apresenta o alerta como apoio à análise humana.                                                       | Passou com alerta real do servidor. O painel exibiu a orientação de apoio à análise humana.                                                                                                                                                                                                                                                                           |
| TRN-14    | Passou com o JPEG sintético e a orientação de análise humana.                                                          | Pendente com o JPEG real da T23.                                                                                                                                                                                                                                                                                                                                      |
| Reconexão | Passou. Alerta persistido durante a queda recuperado por REST sem som nem duplicação. Novos alertas voltaram a chegar. | Passou na expiração natural do Bearer com a API real. O detalhe da captura está abaixo.                                                                                                                                                                                                                                                                               |
| PD-15     | Sem medição.                                                                                                           | Passou localmente com 50 participantes. Foram 150 alertas aceitos e exibidos, com p95 de 486,8 ms até a exibição na linha do tempo.                                                                                                                                                                                                                                   |

O protótipo HTML e a tela foram abertos no navegador para conferir o cabeçalho, os indicadores, a lista, a linha do tempo e o painel. Em 390 px, os controles permaneceram dentro da largura disponível. Foram exercitados o link da Sala de espera, o link em Sessões e a entrada e recarga por URL direta.

### Expiração natural do Bearer

1. No realm isolado, configure `accessTokenLifespan=90`. Use uma sessão em andamento com participantes sintéticos. Abra **Ao vivo** como professor, habilite o som e envie um alerta. Para conferir os estados, interrompa apenas os heartbeats de um participante e peça a saída voluntária de outro pela API. Mantenha um terceiro participante ativo para enviar alertas depois da reconexão.
2. Deixe a página visível e aguarde o `exp` do JWT que abriu o SSE. Na captura de rede, verifique o término da resposta inicial. Confira se os GETs da sessão, participações e eventos terminam antes da segunda requisição do stream. Compare o `jti` e o `exp` dos Bearers em memória, sem salvar as credenciais.
3. Verifique que os eventos carregados continuam únicos e silenciosos. Envie um novo alerta e confira um único destaque e disparo do oscilador. Recarregue a página e confira novamente Desconectado, Saiu e a persistência das revisões.

Na primeira execução, a resposta SSE `200 text/event-stream` terminou naturalmente perto de `exp` (cerca de 1 s depois, na captura do navegador). Não houve bloqueio de rede, comando para fechar a assinatura ou renovação forçada na tela. O Dashboard concluiu os três GETs com `200` e um Bearer válido, com `jti` diferente, antes de abrir o segundo SSE `200` com esse mesmo Bearer. Foram observadas 4 linhas e 2 disparos de som imediatamente antes e depois da reconexão. Um alerta enviado em seguida apareceu uma vez e disparou um som adicional. A recarga completa manteve os mesmos IDs e a distinção entre os participantes desconectado e que saiu.

A segunda execução manteve também um alerta pendente na tela. Antes e depois da troca de Bearer, a linha do tempo manteve 5 linhas e a contagem de disparos permaneceu em 3. O alerta pendente apareceu uma única vez e continuou no GET com `reviewed=false`. O alerta novo posterior à reconexão apareceu uma vez e elevou a contagem para 4. A captura confirmou novamente o término natural do primeiro stream, os três GETs `200` e a segunda assinatura `200` com o Bearer válido, nessa ordem.

### Verificações e formatação

- `npm.cmd run build`, `npm.cmd run lint` e `npm.cmd test` passaram. O Vitest executou 51 testes.
- `node node_modules/prettier/bin/prettier.cjs --write docs/specs/012-sessao-ao-vivo.md` formatou esta SPEC.
- `npm.cmd run format:check` apontou somente `docs/specs/t26-ao-vivo-spec.md`, o anexo original não rastreado, preservado intacto.
- O Prettier passou nos arquivos da entrega com a seleção abaixo. `git diff --check` passou.

```powershell
$entrega = @(git diff --name-only --diff-filter=ACMRT; git ls-files --others --exclude-standard) |
  Where-Object { $_ -ne 'docs/specs/t26-ao-vivo-spec.md' -and (Test-Path -LiteralPath $_ -PathType Leaf) }
node node_modules/prettier/bin/prettier.cjs --check --ignore-unknown @entrega
```

O HTML original `docs/ARGOS · Dashboard v2.html` foi preservado. O SHA-256 conferido no início e no fim da validação foi `8308D9E38F17EBA38BD6DB27D394357F5D7A5DC97CA2F7B2FBE22FF75E1F5E8B`.

### Cliente, provocador e estado do print

Em 07/12/2026, `docker compose ls -a`, `docker ps -a` e `docker inspect` confirmaram que o Compose ativo `argos-infra` tinha somente `postgres:16.6-alpine` e `quay.io/keycloak/keycloak:26.0.7`. Nenhuma versão da API ou do Serviço de Evidências estava em execução no Compose. A imagem de backend da validação T48 estava parada. O Compose de produção define `api` por `BACKEND_REF` e `evidence` por `EVIDENCE_REF` no perfil `evidencias`. Esses serviços não estavam implantados na pilha ativa.

A comparação possível foi executada com a API T21 do checkout local `01b0f3b` (`application-0.0.1-SNAPSHOT.jar`, OpenAPI `1.0.0`), Keycloak, PostgreSQL e RabbitMQ temporários. A sessão `640a4686-e95c-48e5-8bfa-e7538d5ef55b` recebeu o evento sintético assinado `8fb4373f-1802-44cf-a7aa-aae928acb2cf`, com ID de evidência `3e49c19d-30b1-426d-9a18-cbf736c782d3` e SHA-256 declarado. O lote respondeu `202`. Pelo SSE, a linha entrou com o destaque de novo alerta, apareceu uma vez e disparou o oscilador uma vez. Para professor dono e coordenador, `GET /api/v1/sessions/{id}/events` retornou `evidence.status: pending` e o painel exibiu **Pendente** com o mesmo SHA-256. O navegador não pediu o conteúdo do print enquanto a evidência estava pendente. Isso confirma o mapeamento de estado na T26, com um emissor de teste pelo protocolo do cliente.

| Cenário bloqueado                               | Dependência observada                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CT-060 com o cliente ARGOS e o provocador       | O checkout público do cliente em `906dcb4d` oferece a bandeja da T10 e uma demonstração local de processos. O provocador tem a lista `SCENARIOS` vazia, e o repositório publica artefatos de cobertura. Para repetir o teste, é necessário um build Windows com um cenário funcional do provocador (T11/T19) e ingresso, fila e envio de eventos do cliente (T24), além de uma API T21 e RabbitMQ ativos.                                          |
| CT-061, EVD-004, EVD-008 e TRN-14 com JPEG real | O cliente precisa capturar, enfileirar e enviar o print (T25). O Serviço de Evidências precisa receber, armazenar e publicar em `api.evidencias.recebidas` (T22). O `develop` do serviço em `ea98cad` possui Dockerfile e documentação, sem o crate da T22. A API com T23 precisa consumir o aviso e servir o JPEG autorizado pelo endpoint de conteúdo. Na T21 conferida, o endpoint ainda é um contrato de exemplo que devolve um JPEG de 1 × 1. |
| Transição final para `not_received`             | A T29 precisa conferir evidências que continuarem pendentes dez minutos após o encerramento.                                                                                                                                                                                                                                                                                                                                                       |

Fontes consultadas por revisão e tarefa

- [Provocador no cliente 906dcb4d](https://github.com/Argos-Exam-Monitor-System/argos-client/blob/906dcb4d3126dbe11c9d3252f0fa58c3d87e2f71/crates/argos-provoker/src/main.rs) · [T11](https://github.com/Argos-Exam-Monitor-System/argos-client/issues/7), [T19](https://github.com/Argos-Exam-Monitor-System/argos-client/issues/10), [T24](https://github.com/Argos-Exam-Monitor-System/argos-client/issues/12) e [T25](https://github.com/Argos-Exam-Monitor-System/argos-client/issues/13).
- [Árvore do Serviço de Evidências em ea98cad](https://github.com/Argos-Exam-Monitor-System/argos-evidence/tree/ea98cadf0a6e6f7ef4bdbc2fdd8a720d2a2ed592) · [T22](https://github.com/Argos-Exam-Monitor-System/argos-evidence/issues/1), [T23](https://github.com/Argos-Exam-Monitor-System/argos-backend/issues/15) e [T29](https://github.com/Argos-Exam-Monitor-System/argos-backend/issues/19).

### PD-15 · Latência até a linha do tempo

Em 07/12/2026, o Dashboard da branch local `feature/t26-ao-vivo` (base `1a3797b` com as alterações locais da T26) foi exercitado em `VITE_DATA_SOURCE=api`, via proxy do Vite 8.3.8, em Chromium headless 158.0.8127.108 (Windows, 1440 × 1000, aba visível e som desabilitado). A API foi o binário local da T21, revisão `01b0f3b`, pacote `0.0.1-SNAPSHOT`, OpenAPI `1.0.0`, Java 21.0.12. A infraestrutura isolada usou Keycloak `26.0.7`, PostgreSQL `16.6-alpine` e RabbitMQ `3.13.7-management-alpine`, com a topologia oficial e quatro consumidores de `api.eventos.processar`.

A preparação seguiu `RealtimeApiIntegrationTest.nfr09LatenciaComCinquentaParticipantes` do backend. Um emissor sintético autenticou, ingressou e obteve por heartbeat as chaves de 50 participações aprovadas na mesma sessão (`c35dc5d2-5264-451c-ae52-c99213cb1eda`). O teste manteve heartbeats escalonados, com um envio por participante aproximadamente a cada 4 s. Houve 160 heartbeats periódicos concluídos sem falhas, além dos 50 iniciais. As consultas REST antes e depois de cada onda retornaram 50 de 50 aprovados e online. O mínimo observado na lista do navegador foi 50 em prova. A página usou uma única assinatura SSE `200`.

Foram disparadas três ondas de 50 requisições concorrentes pelo navegador, uma por participante em cada onda, com intervalo de 4 s após a conferência da onda anterior. Cada lote continha um único alerta sintético assinado e um marcador com o UUID do evento, exibido na linha do tempo. Um `MutationObserver` registrou a primeira inserção de cada UUID na lista. A observação foi confirmada no segundo `requestAnimationFrame` após a inserção, com uma oportunidade de pintura entre os quadros. O instante do `202` foi registrado assim que o `fetch` recebeu os cabeçalhos, com confirmação de `accepted: 1` no corpo. Ambos os instantes usaram o mesmo `performance.now()` da aba. A latência foi a diferença entre o quadro de confirmação e o `202`. Os percentis usam o menor índice ordenado que atinge o percentil, `ceil(p × n)`. A janela de observação foi de até 30 s por onda.

| Onda      | Aceitos | Exibidos | Perdas | Duplicidades |          p50 |          p95 |       Máximo |
| --------- | ------: | -------: | -----: | -----------: | -----------: | -----------: | -----------: |
| 1         |      50 |       50 |      0 |            0 |     285,2 ms |     345,5 ms |     379,8 ms |
| 2         |      50 |       50 |      0 |            0 |     263,3 ms |     502,6 ms |     508,5 ms |
| 3         |      50 |       50 |      0 |            0 |     208,2 ms |     253,8 ms |     302,1 ms |
| **Total** | **150** |  **150** |  **0** |        **0** | **249,2 ms** | **486,8 ms** | **508,5 ms** |

O **p95 de 486,8 ms cumpriu a meta de 2.000 ms** neste ambiente. Os 150 IDs exibidos também foram encontrados na consulta REST de alertas persistidos. A captura individual ficou em `%TEMP%\argos-pd15-resultados.json`, com UUIDs, instantes relativos da aba e latências, sem Bearers ou chaves. A primeira tentativa, descartada para o cálculo de latência, manteve 50 participantes, mas recebeu 150 respostas `503` e zero `202` após falha na inicialização do RabbitMQ. A rodada acima foi feita em nova sessão após a importação da topologia e a confirmação dos quatro consumidores.

## Validação da extensão de 11/12/2026

Implementação preparada para revisão humana. A alteração preexistente de
`package-lock.json` foi preservada fora desta entrega.

- `npm.cmd run build`, `npm.cmd run lint` e `npm.cmd run format:check`: PASS.
  O build avisa sobre o tamanho do chunk principal; nenhuma dependência foi adicionada.
- `npm.cmd test`: PASS inicial, 102 testes em nove arquivos. Uma rodada concorrente
  com a inicialização do Docker e a análise Java teve três timeouts. A repetição
  `npm.cmd test -- --maxWorkers=1` passou os mesmos 102 testes, sem alterar critérios.
- Os testes novos cobrem aprovação/recusa, ingresso tardio, novo pedido após
  encerramento, sucesso/403/404/409/500, prevenção de envio concorrente, consulta
  de sessão alheia, confirmação/cancelamento da retirada, foco de teclado,
  identificação do professor e sessão finalizada. As regras distinguem retirada
  de saída após recarga e permitem novo pedido pendente.
- A [SPEC-029 do backend](https://github.com/Argos-Exam-Monitor-System/argos-backend/blob/feat/retirar-participante-da-sessao/docs/specs/029-retirada-manual-participante.md)
  registra `clean verify` com a seleção pertinente: 622 testes, incluindo retirada,
  novo ingresso, heartbeat sem credenciais após retirada, SSE e permissões com
  PostgreSQL/RabbitMQ isolados.
- Após os ajustes finais de foco e identificação do professor, build, lint,
  formatação e os 16 testes de `LiveSessionPage.test.tsx` passaram novamente.
  A auditoria ganhou o rótulo e filtro **Aluno retirado pelo professor**.

### Ensaio com a dashboard e o núcleo nativo do client

O [roteiro reproduzível](../../tests/e2e/participations.py) usa login PKCE real no
Keycloak local, dashboard em `VITE_DATA_SOURCE=api`, API Java e PostgreSQL/RabbitMQ
em banco/vhost isolados. O `protocol_probe` usa o Agent Rust, a fila, o heartbeat,
a assinatura e o envio reais; as observações são sintéticas e não usam coletores
do desktop. Nenhuma autenticação foi substituída.

```powershell
# Na raiz da infra; JAVA_HOME aponta para JDK 21 e os serviços locais estão ativos.
cargo build --locked --manifest-path argos-client/Cargo.toml -p argos-client --example protocol_probe
python argos-dashboard/tests/e2e/participations.py --output "$env:TEMP/argos-ui-admission-e2e-20261211"
# Para reutilizar somente os processos identificados no manifesto desse ensaio:
python argos-dashboard/tests/e2e/participations.py --reuse-services --output "$env:TEMP/argos-ui-admission-e2e-20261211"
```

Resultado: **13 verificações PASS**, registradas no
[relatório sem credenciais](../evidencias/participacoes-e2e-20261211.json).
Cobertura: criação/início pela UI, ingresso tardio por SSE, aprovação e evento
assinado persistido, reconexão no mesmo computador sem nova aprovação, consulta
do coordenador e proibição de conduzir sessão alheia, cancelamento/retirada,
heartbeat encerrado sem chave, repetição 409, recusa e nova aprovação, troca de
computador, retirada com troca pendente, histórico/auditoria após recarga e
sessão finalizada. Todos os dados são sintéticos.

Playwright com Edge/Chromium local foi autorizado por Murilo após indisponibilidade
do capturador da conversa. Capturas em desktop e 390 px foram inspecionadas e
comparadas ao artboard **Sessão ao vivo** de `docs/ARGOS · Dashboard v2.html`.
O painel e os controles permanecem legíveis, sem rolagem horizontal no teste móvel.
A primeira tentativa parou por um seletor de teste ambíguo de horário-limite;
o seletor foi corrigido com correspondência exata, sem mudar a aplicação.

Os artefatos locais estão em `%TEMP%/argos-ui-admission-e2e-20261211`; uma busca
por valores secretos do ambiente e padrões JWT não encontrou credenciais nos
artefatos. O roteiro deixa os serviços e dados isolados para revisão, sem apagar
volumes ou recursos existentes.

Limites: o ensaio não instala o MSI nem exercita bandeja, coletores Windows,
políticas do laboratório ou produção. A revisão humana e a publicação coordenada
da API e da dashboard continuam pendentes.

### Atualização da base antes dos PRs

A entrega foi reaplicada sobre `develop` em `b66fa07`, em checkout isolado,
preservando as mudanças recentes de usabilidade, auditoria e apresentação de
eventos. O gerador de eventos da demonstração passou a usar o formato atual;
o roteiro E2E passou a preencher o campo de horário no formato `HH:mm` vigente.

- Build, lint e formatação: PASS após a integração.
- `npm.cmd test -- --maxWorkers=1`: **249 testes PASS em 13 arquivos**.
- Novo ensaio com a API baseada em `9beb197`: **13 verificações PASS**, sem
  substituição de autenticação, com dados sintéticos e isolamento de banco/vhost.
- Capturas revisadas: [desktop](../evidencias/participacoes-desktop-20261211.png),
  [390 px](../evidencias/participacoes-mobile-20261211.png) e
  [confirmação](../evidencias/retirada-confirmacao-20261211.png).
- Artefatos da nova rodada: `%TEMP%/argos-pr-participations-20261211`.
  O relatório versionado identifica as bases usadas. A busca por credenciais do
  ambiente e padrões JWT passou novamente.

Em worktrees fora da raiz da infra, o roteiro aceita `ARGOS_E2E_INFRA_ROOT`,
`ARGOS_E2E_BACKEND_ROOT` e `ARGOS_E2E_API_JAR`. Sem essas variáveis, usa os
checkouts irmãos e o JAR padrão do backend. A preparação exige portas locais
livres; `--reuse-services` confere os PIDs do manifesto antes de usar os serviços.
