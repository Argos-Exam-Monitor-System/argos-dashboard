# SPEC 014 — Relatórios, Histórico e Coordenação

## 1. Identificação

- **Tarefa:** T30
- **Issue:** argos-dashboard #14
- **Repositório:** argos-dashboard
- **Branch sugerida:** `feature/t30-relatorios-historico-coordenacao`
- **Status:** Implementada e validada localmente
- **Dependências:** T17, T26, T27, T28, T52 e T54.
- **Dependências operacionais:** T48, T51 e infraestrutura do ambiente integrado.

## 2. Objetivo

Completar os fluxos de solicitação, acompanhamento e download de relatórios PDF, consulta histórica, supervisão institucional e auditoria no ARGOS Dashboard, integrando as funcionalidades aos contratos reais do backend.

Concluir também a integração da autorização de troca de computador preparada na T17.

## 3. Fontes de referência

- Issue #14 do argos-dashboard.
- AGENTS.md do argos-dashboard.
- argos-infra/docs/project, incluindo registro de decisões, requisitos, contratos comuns e Plano de Testes.
- argos-backend/docs/openapi/openapi.json.
- SPECs do backend referentes à T27, T28, T52 e T54.
- SPECs anteriores do Dashboard, especialmente T17 e T26.
- Protótipo ARGOS · Dashboard v2.html.
- Planejamento do argos-dashboard.
- Plano de Testes v5.6 ou revisão vigente em docs/project.

Em divergências de comportamento ou integração, prevalecem as decisões vigentes em docs/project e os contratos confirmados. Divergências materiais devem ser registradas antes da implementação do ponto afetado.

## 4. Escopo

### 4.1. Relatórios

Implementar a tela `/relatorios` conforme o protótipo vigente.

A interface deverá permitir:

- Selecionar uma sessão à qual o usuário tenha acesso.
- Consultar os relatórios anteriormente solicitados para a sessão.
- Solicitar relatório geral.
- Solicitar relatório individual de uma participação da sessão.
- Acompanhar os estados da geração.
- Baixar relatórios concluídos.
- Solicitar novamente um relatório cuja geração falhou.
- Acessar os relatórios a partir do contexto de uma sessão histórica.

O professor acessa relatórios das próprias sessões. O coordenador pode solicitar, consultar e baixar relatórios de qualquer sessão, conforme RF-45 e RF-46.

A lista lateral reúne as páginas devolvidas pela API em uma única lista de sessões. A sessão selecionada na URL fica destacada na lista e determina quais pedidos são exibidos.

Na visão de coordenação, o seletor acima da lista reúne os professores responsáveis pelas sessões disponíveis. O filtro começa em **Todos os professores**. Ao trocar de professor, a sessão selecionada é mantida quando ainda corresponde ao filtro.

A busca por título fica acima da lista e funciona em conjunto com o filtro de professor. As listas de sessões e pedidos têm altura limitada e rolagem própria.

O contrato vigente permite solicitar relatórios independentemente do estado da sessão ou da participação. Não introduzir restrições adicionais sem decisão formal.

### 4.2. Histórico

Disponibilizar a consulta das sessões finalizadas acessíveis ao usuário.

A consulta detalhada deverá apresentar, conforme os dados disponíveis na API:

- Título, turma e professor responsável.
- Informações temporais da sessão.
- Participantes e respectivos computadores.
- Eventos e alertas registrados.
- Estado de análise dos alertas.
- Evidências e respectivos estados.
- Pedidos de PDF associados, com geração, acompanhamento e download no próprio Histórico pelos mesmos componentes de Relatórios.

Reutilizar os componentes e serviços da tela Ao vivo quando aplicável, sem duplicar a implementação da linha do tempo, das evidências e da apresentação dos participantes.

A consulta histórica não deve manter monitoramento SSE contínuo nem reproduzir sons de alertas históricos.

Não disponibilizar ações de condução de sessão finalizada.

A marcação de alerta como analisado não deverá ser expandida por esta tarefa. Preservar o comportamento autorizado pelo contrato vigente, inclusive a decisão 018-Q-04, sem permitir essa operação a um coordenador em consulta de sessão alheia.

O Histórico usa `/sessoes/:id/historico`, acessível em Minhas sessões e na Coordenação, sem item próprio no menu.

### 4.3. Coordenação

Implementar a tela `/coordenacao`, acessível exclusivamente ao papel coordenador.

Apresentar as sessões de todos os professores, incluindo sessões criadas, em andamento e finalizadas.

Disponibilizar os filtros confirmados pela T28:

- Nome do professor.
- Turma.
- Período de criação da sessão.
- Estado da sessão.

A listagem deverá utilizar a paginação fornecida pela API.

Permitir ao coordenador acessar:

- Sessões em andamento na tela Ao vivo, em modo consulta.
- Sessões finalizadas no Histórico.
- Relatórios gerais e individuais.
- Eventos, alertas e evidências.
- Trilha de auditoria.

As telas de acompanhamento deverão ser reutilizadas. Não criar versões duplicadas exclusivamente para o coordenador.

### 4.4. Auditoria

Integrar a consulta da trilha de auditoria da T52 à área de Coordenação.

A Coordenação exibe até quatro registros recentes em uma linha do tempo compacta, na ordem da API. O link “Ver trilha de auditoria completa” abre `/coordenacao/auditoria`, rota exclusiva do coordenador, com todos os filtros, paginação e detalhes disponíveis.

Apresentar, conforme o contrato:

- Usuário responsável pela ação, quando informado.
- Ação realizada.
- Entidade afetada.
- Identificador da entidade.
- Sessão relacionada, quando informada.
- Data e horário.
- Detalhes relevantes da operação.

Disponibilizar os filtros suportados pela API:

- Sessão.
- Usuário.
- Ação.
- Período.

Respeitar a paginação e a ordem fornecidas pelo backend.

Quando a API retornar somente identificadores, não inventar nomes de usuários ou sessões. Resolver referências somente por dados e endpoints autorizados disponíveis.

Não disponibilizar criação, edição ou exclusão de registros de auditoria.

### 4.5. Troca de computador

Integrar a ação preparada na T17 ao endpoint definitivo da T54.
Aplicar a confirmação e a atualização dos dados na Sala de espera e no Ao vivo.

Identificar conexões que aguardam autorização por meio de `Connection.awaiting_authorization`.

Apresentar ao professor responsável:

- Participante relacionado.
- Computador atualmente utilizado.
- Novo computador.
- Situação inicial do novo ambiente, quando disponível.
- Ação de autorizar a troca.

Antes de enviar a autorização, apresentar confirmação explícita.

Durante a requisição, impedir acionamentos duplicados.

Após sucesso, atualizar os dados da participação e suas conexões utilizando a API.

A interface não deverá:

- Criar uma nova participação.
- Encerrar diretamente a conexão anterior.
- Autorizar uma conexão sem `awaiting_authorization`.
- Simular sucesso antes da confirmação do backend.
- Disponibilizar a ação em uma sessão finalizada ou a um usuário sem a autorização exigida.

O backend será responsável pelo encerramento da conexão anterior e pelo registro de `computer_switch_authorized`.

Preservar a identidade da participação e seu histórico entre os computadores utilizados.

## 5. Contratos de integração

Todos os endpoints públicos utilizam o prefixo `/api/v1`.

### 5.1. Relatórios — T27

| Método | Endpoint                 |
| ------ | ------------------------ |
| POST   | `/sessions/{id}/reports` |
| GET    | `/sessions/{id}/reports` |
| GET    | `/reports/{id}`          |
| GET    | `/reports/{id}/download` |

Solicitação geral:

- `type`: `general`.
- Não enviar `participation_id`.

Solicitação individual:

- `type`: `individual`.
- `participation_id`: UUID da participação selecionada.

O POST responde com HTTP 202 e o objeto Report inicialmente em `pending`.

Utilizar o identificador retornado pela API para acompanhar o relatório. Cada solicitação aceita cria um novo relatório, inclusive uma nova solicitação após falha.

Mapeamento dos estados:

| Valor da API | Apresentação |
| ------------ | ------------ |
| pending      | Pendente     |
| processing   | Processando  |
| ready        | Pronto       |
| failed       | Falhou       |

O estado `ready` habilita o download.

O estado `failed` apresenta mensagem de falha apropriada e permite uma nova solicitação, sem substituir o registro anterior.

Não calcular porcentagens ou previsões de conclusão sem informação fornecida pela API.

### 5.2. Acompanhamento assíncrono

Utilizar polling REST controlado como abordagem inicial.

- Intervalo inicial sugerido de três segundos.
- Consultar somente enquanto existirem relatórios não concluídos no contexto exibido.
- Não iniciar uma requisição enquanto outra consulta equivalente estiver em andamento.
- Atualizar os dados imediatamente após a aceitação de uma solicitação.
- Interromper o polling ao finalizar os pedidos acompanhados.
- Cancelar requisições e temporizadores ao sair da tela ou trocar o contexto.
- Evitar que respostas antigas sobrescrevam dados de outra sessão.
- Não regredir um relatório terminal por causa de uma resposta atrasada.
- Recuperar o estado real ao recarregar a página.
- Tratar falha temporária de consulta separadamente de falha de geração.

Não repetir automaticamente o POST de solicitação, inclusive após falha de comunicação ou renovação do token. Cada pedido aceito gera um novo relatório.

O polling não deve bloquear a navegação ou outras operações do Dashboard.

### 5.3. Download

Buscar o PDF pela API, utilizando a autenticação Bearer no cabeçalho, conforme API-R-01.

Utilizar a infraestrutura de autenticação existente e receber o arquivo como Blob.

Criar uma URL de objeto temporária para o download e liberá-la quando não for mais necessária.

Respeitar o nome informado pela API quando disponível e utilizar um nome seguro terminado em `.pdf` como fallback.

Não:

- Colocar tokens em URLs.
- Acessar diretamente o MinIO.
- Expor credenciais ou chaves de armazenamento.
- Utilizar as rotas internas do Serviço de Relatórios.
- Baixar respostas de erro como se fossem arquivos PDF.

Tratar respostas de acesso negado, relatório inexistente, relatório ainda não pronto e indisponibilidade do armazenamento. Respeitar `Retry-After`, quando retornado.

### 5.4. Histórico — T28

Utilizar a listagem de sessões próprias e as rotas públicas de consulta de sessão, participações, conexões, eventos, evidências e relatórios.

Confirmar os parâmetros, DTOs e paginação no OpenAPI vigente.

Reutilizar a infraestrutura de carregamento e ordenação da T26.

Preservar a regra vigente de classificação: um evento conta como alerta quando classificado como alerta ou quando apresenta divergência de classificação.

Não utilizar dados internos de montagem dos PDFs para construir a interface histórica.

### 5.5. Coordenação — T28

`GET /coordination/sessions`

Parâmetros confirmados:

- `teacher_id`: UUID do professor.
- `class_group`: turma, por igualdade sem distinção entre maiúsculas e minúsculas.
- `from`: início inclusivo do período de criação.
- `to`: fim exclusivo do período de criação.
- `status`: `created`, `in_progress` ou `finished`.
- `page`: página iniciada em zero.
- `size`: tamanho entre 1 e 200.

Os filtros de nome do professor, turma, período e estado da interface são cumulativos. Na busca por nome, o dashboard aplica os demais filtros na API, reúne as páginas correspondentes e filtra por trecho do nome sem distinção entre maiúsculas e minúsculas.

Reiniciar a paginação ao alterar os filtros.

Validar períodos inválidos antes da consulta e preservar a semântica temporal do contrato ao converter datas da interface para ISO-8601.

Não aplicar pesquisa parcial de turma como se fosse suportada pelo backend.

Não filtrar apenas a página já carregada e apresentá-la como resultado global.

### 5.6. Auditoria — T52

`GET /audit`

Parâmetros confirmados:

- `session_id`.
- `user_id`.
- `session_title`.
- `user_name`.
- `action`.
- `from`.
- `to`.
- `page`.
- `size`.

Os filtros são cumulativos. A interface busca por trecho do título da sessão e do nome do autor, sem distinção entre maiúsculas e minúsculas, e envia o código exato da ação escolhida na lista. O período da auditoria é inclusivo.

Apresentar os registros na ordem retornada pela API: `occurred_at` decrescente, com desempate por `id`.

Utilizar os campos do objeto AuditEntry conforme o OpenAPI.

### 5.7. Troca de computador — T54

`POST /participations/{id}/connections/{connectionId}/authorize`

Utilizar os identificadores da participação existente e da conexão que aguarda autorização.

Respostas relevantes:

- 200: conexão autorizada.
- 401: autenticação inválida ou expirada.
- 403: operação não autorizada.
- 404: participação ou conexão inexistente ou incompatível.
- 409: conflito com o estado atual.

Em conflito, informar a alteração de estado e atualizar os dados antes de permitir nova tentativa.

Confirmar os eventos SSE relacionados à troca no contrato vigente. Reutilizar a reconciliação REST da T26 para manter a interface consistente.

## 6. Controle de acesso

Preservar a integração com Keycloak e os mecanismos de proteção de rotas existentes.

Centralizar ou reutilizar as regras de autorização do Dashboard, distinguindo:

- Papel autenticado.
- Propriedade da sessão.
- Estado da sessão.
- Operação solicitada.

O professor não pode consultar sessões, relatórios ou evidências de outros professores.

O coordenador possui acesso institucional de consulta, inclusive ao Ao vivo de outros professores, e pode solicitar e baixar seus relatórios.

Em sessões alheias, não disponibilizar ações de condução, incluindo:

- Aprovar ou recusar participantes.
- Autorizar troca de computador.
- Alterar horário-limite.
- Trocar código de ingresso.
- Iniciar ou finalizar sessão.
- Marcar alertas como analisados.

Nas sessões próprias do coordenador, respeitar as permissões efetivamente estabelecidas para cada endpoint, sem presumir que todas as operações de professor são autorizadas.

A ocultação de ações não substitui a autorização do backend.

Identificar a propriedade pelo `teacher.id` da listagem de sessões próprias, cujo escopo é determinado pelo token no servidor. O `sub` do Keycloak e esse identificador pertencem a espaços de identidade distintos.

As decisões `018-Q-04` e `028-Q-03` do registro de decisões citam 403 para coordenador. A matriz de autorização e os testes da API em `9286fe3` permitem ambas as operações ao coordenador dono, em linha com a SPEC 023 do backend para sessões próprias. A decisão da T30 aprovada em 08/12/2026 é seguir a matriz da API em sessões próprias. O coordenador em sessão alheia recebe somente ações de consulta e relatórios.

Tratar acesso direto por URL e respostas 403 sem revelar dados de recursos não autorizados.

Não utilizar parâmetros de navegação como fonte de verdade para permissões.

## 7. Arquitetura frontend

Preservar React, TypeScript, React Router, Axios, Keycloak e as demais dependências existentes.

Seguir o Atomic Design e as convenções do AGENTS.md.

- Reutilizar componentes de tabelas, filtros, estados, botões, modais e linha do tempo.
- Concentrar contratos HTTP e mocks em services/.
- Utilizar hooks por recurso para carregamento, erro, atualização e cancelamento.
- Reutilizar o cliente HTTP e a autenticação existentes.
- Preservar a seleção de fonte de dados em config/env.ts.
- Manter dados simulados compatíveis com os DTOs reais.
- Não adicionar dependências sem necessidade demonstrada.
- Não realizar refatorações gerais fora do escopo.

Nunca utilizar mock como fallback silencioso para uma API indisponível.

## 8. Interface e experiência de uso

Utilizar o protótipo ARGOS · Dashboard v2 como referência visual principal.
Usar somente PDF e exibir os indicadores e registros de auditoria suportados pela API, incluindo pedidos de relatório. A T52 não promete auditoria de cada acesso a prints ou download de PDF.

Preservar:

- Identidade visual.
- Tipografia.
- Paleta e tokens.
- Espaçamentos.
- Cabeçalho e navegação.
- Hierarquia de informações.
- Componentes compartilhados.

Todas as telas deverão possuir estados de:

- Carregamento inicial.
- Ausência de dados.
- Erro com possibilidade de recuperação.
- Acesso negado.
- Operação em andamento.
- Sucesso ou falha de ações.

As interfaces devem funcionar por teclado, com foco visível, rótulos acessíveis e textos em português do Brasil.

Estados de relatório não devem depender exclusivamente de cor para serem compreendidos.

Na tela de Relatórios, a faixa escura segue o padrão do Ao vivo, com o estado e seu horário, o título da sessão e os campos Participantes, Turma e Professor responsável. A geração de PDF fica à direita na faixa. Abaixo, o filtro por sessão ocupa a coluna esquerda e os pedidos da sessão selecionada ficam à direita. Em telas estreitas, a lista de sessões aparece antes dos pedidos. O Histórico usa o mesmo cabeçalho e acrescenta os horários da sessão.

Os filtros de período da Coordenação e da Trilha de auditoria usam seletores de data e hora. A contagem fica ao lado do título da lista na Coordenação. No Ao vivo, o som dos alertas pode ser habilitado e desabilitado, e o estado da conexão fica em uma seção expansível abaixo da linha do tempo.

Na Trilha de auditoria, cada linha exibe ID, nome e matrícula do usuário, ação e data. Ações de sessão e relatório exibem o título da sessão. O painel expansível mostra o código da ação e o tipo. A interface usa o nome, a matrícula e o título fornecidos pela API.

Na Coordenação, o filtro por nome do professor fica entre o título **Sessões** e a lista. Turma, estado e período de criação ficam recolhidos em **Mais filtros** ao abrir a tela. O total informado pela API aparece junto ao título da lista. Em desktop, a lista de sessões e a atividade recente aparecem lado a lado. Em telas estreitas, aparecem em uma coluna.

## 9. Testes

Utilizar Vitest e Testing Library conforme as convenções existentes.

### 9.1. Relatórios

Verificar:

- Solicitação geral com payload correto.
- Solicitação individual com identificador de participação correto.
- Validação da seleção obrigatória do participante.
- Resposta 202 e apresentação do relatório pendente.
- Evolução para processing, ready e failed.
- Transição direta observada de pending para ready ou failed.
- Cancelamento do polling.
- Ausência de requisições concorrentes equivalentes.
- Proteção contra respostas obsoletas.
- Falha de consulta sem alterar indevidamente o estado da geração.
- Recuperação dos relatórios após recarregamento.
- Download autenticado.
- Tratamento de erros de download.
- Nova solicitação após falha.
- Proteção contra duplo acionamento.

### 9.2. Histórico e Coordenação

Verificar:

- Consulta de sessões finalizadas.
- Exibição de participantes, eventos, alertas e evidências.
- Reutilização das telas sem ações indevidas.
- Filtros isolados e combinados.
- Semântica do período e paginação.
- Acesso do coordenador à sessão de outro professor.
- Acesso direto por URL.
- Bloqueio de acesso por professor não responsável.
- Solicitação e download de relatórios pelo coordenador.
- Ausência de sons e monitoramento contínuo na consulta histórica.

### 9.3. Auditoria

Verificar:

- Acesso exclusivo do coordenador.
- Carregamento dos registros.
- Filtros e paginação.
- Campos opcionais ausentes.
- Estados de vazio, erro e acesso negado.
- Ausência de ações de alteração.

### 9.4. Troca de computador

Verificar:

- Identificação da conexão que aguarda autorização.
- Preservação da conexão atual até a confirmação.
- Envio dos identificadores corretos.
- Atualização após sucesso.
- Tratamento de 403, 404 e 409.
- Ausência de ação em sessão finalizada.
- Ausência de ação para usuário sem autorização.
- Preservação da mesma participação após a troca.

### 9.5. Rastreabilidade

Casos obrigatórios da issue:

| Caso    | Cenário                                         |
| ------- | ----------------------------------------------- |
| CT-063  | Solicitação de relatório geral                  |
| CT-064  | Solicitação de relatório individual             |
| CT-065  | Estado da geração                               |
| CT-066  | Histórico de sessão finalizada                  |
| CT-067  | Coordenador consulta sessão alheia              |
| CT-085  | Coordenador solicita relatório de sessão alheia |
| RPT-006 | Coordenador consulta relatório de sessão alheia |

Cobertura complementar de regressão e integração:

- CT-032: troca de computador.
- CT-068: consulta sem alteração do histórico.
- CT-069: restrição de acesso do professor.
- CT-092 e CT-093: restrições de ações do coordenador.
- CT-111: coordenador acompanha sessão alheia em tempo real, em modo consulta.
- CT-118: isolamento das rotas internas de dados de relatório, verificado na integração do backend.
- RPT-005: estados dos relatórios.
- RPT-007: restrição de relatórios a professor não responsável.
- NFR-16: geração não bloqueante.
- TRN-11, TRN-12 e TRN-22.

Conferir a correspondência de cada cenário com a revisão vigente do Plano de Testes antes de registrar resultados oficiais.

## 10. Validação integrada

Executar a integração contra a API real no ambiente Compose, com:

- Keycloak.
- PostgreSQL.
- RabbitMQ.
- MinIO.
- argos-backend.
- argos-report.
- Dashboard utilizando a fonte de dados real.

Utilizar dados sintéticos e pelo menos dois professores, um coordenador, participantes e sessões em estados diferentes.

Validar:

1. Login do professor.
2. Consulta de uma sessão própria.
3. Solicitação do PDF geral.
4. Acompanhamento até ready.
5. Download e abertura do PDF geral.
6. Solicitação e download do PDF individual.
7. Recarregamento da página com os relatórios persistidos.
8. Consulta do histórico.
9. Login do coordenador.
10. Filtros da Coordenação.
11. Consulta ao Ao vivo de outro professor.
12. Consulta ao histórico de outro professor.
13. Solicitação e download de relatório de sessão alheia.
14. Consulta de auditoria.
15. Autorização da troca de computador pelo professor responsável.
16. Tentativas de acesso e operações não autorizadas.
17. Parada temporária do argos-report, continuidade da navegação e retomada dos pedidos após sua reinicialização.

Utilizar o cliente ARGOS real quando disponível para validar a troca completa. Se indisponível, exercitar o contrato de ingresso com clientes de teste autenticados, diferenciando essa validação da execução ponta a ponta com o cliente Windows.

Registrar separadamente os resultados obtidos com mocks, API real e pilha integrada.

## 11. Verificações obrigatórias

Executar:

- `npm run build`
- `npm run lint`
- `npm run format:check`
- `npm test`

Executar também a cobertura conforme a configuração vigente do CI.

Verificar a interface no navegador em 1440 px e 390 px e comparar com o protótipo.

## 12. Fora do escopo

- Implementação ou alteração das regras de negócio do backend.
- Geração e diagramação dos PDFs no argos-report.
- Alteração de contratos entre repositórios sem aprovação.
- Alteração da infraestrutura compartilhada.
- Playwright e sua integração com CI, pertencentes à T53.
- Teste de mutação com Stryker, pertencente à T41-dashboard.
- Reestruturação geral do Dashboard.
- Funcionalidades não relacionadas à T30.

## 13. Critérios de aceite

- [x] Professor solicita e baixa PDF geral pela interface.
- [x] Professor solicita e baixa PDF individual pela interface.
- [x] Estados assíncronos são apresentados corretamente, com os estados intermediário e de falha exercitados no Vitest.
- [x] Falhas de geração permitem nova solicitação explícita.
- [x] Download ocorre pela API autenticada.
- [x] Histórico apresenta dados reais das sessões finalizadas.
- [x] Coordenação consulta todas as sessões com filtros e paginação.
- [x] Coordenador acessa Ao vivo e Histórico de sessões alheias em modo consulta.
- [x] Coordenador solicita e baixa relatórios de sessões alheias.
- [x] Professor não acessa sessões, evidências ou relatórios alheios.
- [x] Auditoria integrada e restrita ao coordenador.
- [x] Autorização de troca de computador integrada à T54.
- [x] Participação e histórico preservados após a troca.
- [x] Interface consistente com o protótipo e os componentes existentes.
- [ ] Testes automatizados e análise estática aprovados no repositório inteiro. A checagem global de formatação aponta somente a SPEC local da T26.
- [x] Fluxos do Dashboard validados contra a pilha real, sem mock.
- [x] Resultados e evidências registrados na SPEC.
- [ ] PR revisado e integrado à develop, critério externo de encerramento da issue.

## 14. Registro de execução

Validação local de 08/12/2026. Branch `feature/t30-relatorios-historico-coordenacao` a partir de `0fe8b72`. Os contratos foram conferidos nas revisões integradas do backend `9286fe3`, do argos-infra `5d86f1a` e do argos-report `6a57a37`. O ambiente usou PostgreSQL, RabbitMQ, MinIO e Keycloak do Compose oficial, com rede e volumes exclusivos para a execução. API e Serviço de Relatórios foram compilados e executados a partir das cópias isoladas. O Dashboard usou `VITE_DATA_SOURCE=api`.

| Caso                                             | Ambiente e resultado observado                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CT-063 e CT-064                                  | Pilha completa. Professor pediu, baixou e abriu no Chromium os PDFs geral e individual da sessão finalizada. Arquivos de 35.194 e 33.764 bytes gerados pelo argos-report.                                                                                                                                                                                                  |
| CT-065 e RPT-005                                 | Pilha completa. Pedido em andamento, PDF pronto e recuperação da lista após recarregar a página. Vitest exercitou `pending`, `processing`, `ready`, `failed`, cancelamento, concorrência, erro transitório e ausência de repetição do POST.                                                                                                                                |
| CT-066                                           | Pilha completa. Histórico com participantes, computadores, eventos, alertas, relatórios e evidência JPEG exibida via Blob. O JPEG sintético foi provisionado no MinIO e reconciliado pelo backend após receber um recibo de teste pelo RabbitMQ. A consulta ocorreu sem SSE e sem som.                                                                                     |
| CT-067 e CT-111                                  | Pilha completa. Coordenador abriu Histórico e Ao vivo de sessão alheia em consulta e recebeu por SSE a mudança real de computador.                                                                                                                                                                                                                                         |
| CT-085 e RPT-006                                 | Pilha completa. Coordenador pediu PDF geral e individual em sessão alheia, aguardou a geração e baixou o individual. A trilha exibiu o pedido e a API confirmou a autoria do coordenador nos dois tipos de relatório.                                                                                                                                                      |
| CT-032, CT-092 e TRN-22                          | Pilha completa. Professor autorizou trocas na Sala de espera e no Ao vivo. Coordenador autorizou troca na própria Sala de espera. A API rejeitou tentativa de autorizar sessão alheia. A participação permaneceu a mesma. Vitest cobriu confirmação, duplicidade, sessão finalizada, 403, 404 e 409.                                                                       |
| CT-068, CT-069, CT-093, RPT-007, TRN-11 e TRN-12 | API real e interface. Professor alheio recebeu 403 nas consultas de sessão, evidência e relatórios e na marcação de alerta. Coordenador em sessão alheia permaneceu em consulta e recebeu 403 ao chamar a marcação de alerta. Coordenador dono marcou alerta em sessão finalizada. Vitest também verificou a ausência da ação de marcação em sessão alheia do coordenador. |
| CT-118                                           | API real. As rotas internas recusaram chamada sem chave, com chave inválida e com Bearer de professor.                                                                                                                                                                                                                                                                     |
| NFR-16                                           | Pilha completa. Com o argos-report parado, foi possível solicitar o PDF e navegar. Após reiniciar o consumidor, o pedido persistido chegou a pronto.                                                                                                                                                                                                                       |
| Coordenação e Auditoria                          | API real e interface. Filtros cumulativos, paginação, intervalo de criação com limites iguais, acesso negado ao professor e consulta de auditoria com filtro por ação. Vitest verificou campos opcionais ausentes e parâmetros enviados ao servidor.                                                                                                                       |

O Chromium comparou as pranchas de Relatórios e Coordenação com a aplicação em 1440 px e conferiu Relatórios, Coordenação e Histórico em 390 px. As telas não tiveram rolagem horizontal nas larguras verificadas. As capturas e os PDFs sintéticos foram guardados na pasta local de evidências da execução, fora do Git.

O build e o lint passaram. O Vite emitiu aviso de chunk JavaScript acima de 500 kB. O Vitest e a cobertura passaram com 66 testes e 70,84% de cobertura global de linhas. A checagem global de formatação apontou somente `docs/specs/t26-ao-vivo-spec.md`, arquivo local preservado. A troca usou clientes de teste autenticados. A execução com o cliente Windows e a revisão externa do PR estão pendentes.
