# SPEC 017 — Playwright no fluxo do professor

## 1. Identificação

- **Tarefa:** T53
- **Issue:** argos-dashboard #17
- **Repositório:** argos-dashboard
- **Branch:** feature/t53-playwright
- **Dependências formais:** T40-dashboard e T26.
- **Dependências funcionais:** T09, T17 e T30.
- **Status:** Implementada e verificada localmente. O CI do PR #56 reprovou o E2E-001. A validação remota da correção e a revisão seguem pendentes.

## 2. Objetivo

Implementar testes automatizados de sistema com Playwright para verificar o fluxo principal do professor no ARGOS Dashboard, executando a aplicação compilada com dados simulados em ambiente controlado, tanto localmente quanto no GitHub Actions.

Proteger as funcionalidades entregues nas tarefas anteriores contra regressões, complementando os testes unitários, de componentes e de integração existentes.

## 3. Fontes de referência

- Issue #17 do argos-dashboard.
- AGENTS.md do repositório.
- Documentação vigente em argos-infra/docs/project.
- Registro central de decisões.
- Contratos de identidade, REST e SSE.
- OpenAPI do argos-backend.
- SPECs 002, 010, 011, 012, 014 e 015 do Dashboard.
- Planejamento do argos-dashboard, especialmente D3 e D6.
- Plano e Estratégia de Testes vigentes.
- Protótipo ARGOS Dashboard v2.

Em caso de divergência, prevalecem a documentação central e os contratos vigentes, conforme a decisão 0312-Q15.

## 4. Estratégia de execução

### 4.1. Aplicação

Utilizar Playwright Test como dependência de desenvolvimento, inicialmente com Chromium.

Os testes deverão executar contra os arquivos compilados pelo Vite, utilizando um servidor local de preview.

A configuração de testes deverá garantir explicitamente:

- VITE_DATA_SOURCE=mock durante o build.
- Configuração de autenticação correspondente ao ambiente isolado.
- Inicialização e encerramento controlados do servidor.
- Porta fixa e verificação de disponibilidade.
- Ausência de dependência do backend real.
- Isolamento em relação aos ambientes locais e de produção.

A execução não deverá reutilizar silenciosamente um servidor de desenvolvimento ou um build criado com configurações incompatíveis.

### 4.2. Autenticação

Utilizar uma instância isolada do Keycloak, compatível com a versão adotada pelo argos-infra.

Reproduzir as configurações relevantes do contrato de identidade:

- Realm de teste.
- Client público argos-dashboard.
- Authorization Code com PKCE S256.
- Papéis reais utilizados pelo Dashboard.
- Redirect URIs e Web Origins restritas à origem de testes.
- Usuários exclusivamente fictícios.

Utilizar o fluxo de autenticação existente, sem implementar bypass de login ou autorização no frontend.

O ambiente deverá ser reproduzível no Windows e no GitHub Actions, sem exigir a inicialização de toda a infraestrutura do ARGOS.

A configuração de teste deverá permanecer isolada dos realms institucionais e de produção.

Não utilizar credenciais pessoais, SUAP real, tokens versionados ou segredos em variáveis VITE_*.

### 4.3. Dados simulados

Reaproveitar e adequar os mocks existentes, mantendo a decisão arquitetural D3.

O ambiente simulado deverá representar de maneira coerente:

- Presets.
- Sessões.
- Participações.
- Computadores e conexões.
- Situação inicial do ambiente.
- Eventos e alertas.
- Evidências.
- Histórico.
- Relatórios.

A mesma sessão criada pelo professor deverá permanecer identificável durante todo o fluxo.

As alterações realizadas em uma etapa deverão ser refletidas nas etapas posteriores, utilizando os mesmos identificadores.

Os mocks deverão permitir:

- Criar uma sessão.
- Disponibilizar um pedido fictício de ingresso associado à sessão.
- Aprovar o participante.
- Iniciar a sessão.
- Emitir um novo alerta de forma controlada.
- Consultar a evidência associada.
- Marcar o alerta como analisado.
- Encerrar a sessão.
- Consultar seu histórico.
- Solicitar e acompanhar relatórios.
- Baixar PDFs sintéticos válidos.

Reutilizar páginas, componentes e regras existentes. Não criar uma aplicação paralela exclusivamente para os testes.

Preservar os contratos de dados, permissões e estados vigentes.

O comportamento real em modo API não deverá ser substituído ou enfraquecido pelas adaptações dos mocks.

## 5. Cenários de teste

### E2E-001 — Fluxo completo do professor

**Pré-condições:**

- Build executado em modo mock.
- Keycloak de teste disponível.
- Professor fictício cadastrado.
- Preset disponível.
- Contexto de navegador isolado.

**Fluxo:**

1. Acessar uma rota protegida sem autenticação.
2. Autenticar-se pela interface do Keycloak.
3. Confirmar o acesso ao Dashboard com o papel professor.
4. Acessar a tela Sessões.
5. Criar uma sessão com dados válidos.
6. Confirmar sua criação e identificação.
7. Acessar a Sala de espera dessa sessão.
8. Conferir o participante fictício, seu computador e a situação inicial do ambiente.
9. Aprovar o pedido de ingresso.
10. Confirmar a atualização do estado do participante.
11. Iniciar a sessão e confirmar a disponibilização do link **Acompanhar ao vivo**.
12. Abrir o link e confirmar a navegação para a tela Ao vivo da mesma sessão.
13. Verificar a presença do participante aprovado.
14. Habilitar o som e disparar um novo alerta simulado associado ao participante.
15. Confirmar que o novo alerta aparece na linha do tempo.
16. Verificar seu destaque visual e o comportamento de notificação sonora.
17. Abrir a evidência sintética correspondente.
18. Marcar o alerta como analisado.
19. Encerrar a sessão com confirmação.
20. Abrir **Consultar histórico** para a mesma sessão e conferir o estado finalizado.
21. Confirmar a presença dos registros esperados.
22. Selecionar a mesma sessão em **Relatórios** e solicitar o relatório geral.
23. Acompanhar a geração até o estado ready.
24. Baixar o PDF geral.
25. Solicitar o relatório individual do participante aprovado.
26. Acompanhar a geração até o estado ready.
27. Baixar o PDF individual.

**Resultado esperado:**

O professor conclui o fluxo completo utilizando a mesma sessão e o mesmo participante, sem depender dos serviços reais de negócio.

Os dois downloads deverão ser efetivamente capturados pelo Playwright.

Validar a associação de cada pedido à sessão ou participação correspondente, a extensão, o tamanho não nulo e a assinatura de arquivo PDF. O arquivo sintético deverá ser estruturalmente válido.

### E2E-002 — Proteção de rota

Acessar uma rota protegida sem sessão autenticada.

Confirmar o redirecionamento para o mecanismo de autenticação e a indisponibilidade do conteúdo protegido.

### E2E-003 — Acesso indevido de participante

Autenticar-se com uma conta fictícia de participante.

Confirmar que o Dashboard recusa o acesso às funcionalidades do professor.

### E2E-004 — Criação de sessão inválida

Autenticar-se como professor e tentar criar uma sessão sem os campos obrigatórios.

Verificar a apresentação da validação e confirmar que a sessão inválida não foi criada.

### E2E-005 — Logout

Autenticar-se como professor, realizar logout e tentar acessar novamente uma rota protegida.

Confirmar o encerramento da sessão de autenticação e a proteção da rota.

## 6. Rastreabilidade

Relacionar os cenários automatizados aos casos aplicáveis do Plano de Testes vigente, especialmente:

- CT-001 e CT-002: autenticação.
- CT-012 e CT-013: criação e validação da sessão.
- CT-016 e CT-018: início e encerramento.
- CT-026 e CT-027: conferência e aprovação.
- CT-059: estado das participações.
- CT-060 e CT-061: alerta e evidência.
- CT-062: marcação como analisado.
- CT-063, CT-064 e CT-065: relatórios.
- CT-066: histórico.
- CT-091: acesso indevido de participante.

Conferir a numeração e os resultados esperados na documentação central antes de registrar a matriz definitiva.

A aprovação de um cenário simulado não comprova a execução integrada de todas as capacidades do caso correspondente.

## 7. Qualidade dos testes

- Priorizar seletores semânticos por papel, nome acessível, rótulo e texto.
- Utilizar identificadores de teste somente quando necessário.
- Evitar seletores dependentes de classes CSS ou posição dos elementos.
- Utilizar asserções com espera automática.
- Evitar esperas fixas arbitrárias.
- Controlar a emissão de eventos e a evolução dos estados simulados.
- Garantir isolamento entre testes e novas execuções.
- Não depender da ordem de execução dos cenários independentes.
- Não ignorar etapas obrigatórias quando a funcionalidade estiver indisponível.
- Não substituir as ações reais da interface por manipulação direta de componentes ou estados internos para forçar sua aprovação.

Para a notificação sonora, utilizar uma verificação objetiva do acionamento do mecanismo de áudio, sem depender de reprodução física por alto-falantes.

## 8. Configuração do CI

Estender o workflow existente da T40-dashboard.

Preservar:

- npm ci.
- Build.
- ESLint.
- Prettier.
- Vitest.
- Cobertura V8.

Acrescentar:

- Preparação do ambiente isolado de autenticação.
- Instalação do Chromium e das dependências de sistema necessárias.
- Build explícito em modo mock.
- Execução do Playwright.
- Publicação das evidências de teste.
- Encerramento dos serviços de teste, inclusive em caso de falha.

Garantir que uma falha no Playwright resulte em falha no pipeline.

Preservar a proteção existente das branches main e develop.

Os testes E2E deverão ficar separados da descoberta de testes do Vitest e do escopo de mutação do Stryker.

## 9. Evidências

Configurar:

- Relatório HTML do Playwright.
- Resultado de cada cenário no terminal.
- Trace para diagnóstico de falhas.
- Screenshot em caso de falha.
- Vídeo em caso de falha, caso o custo seja aceitável.

Publicar os artefatos relevantes no GitHub Actions.

Não versionar relatórios gerados, estados de autenticação, traces, vídeos ou capturas de cada execução.

As evidências deverão utilizar exclusivamente dados fictícios e possuir acesso e retenção apropriados.

Registrar na SPEC ou em documento de resultados:

- Revisão testada.
- Versões das ferramentas.
- Comandos executados.
- Cenários aprovados e reprovados.
- Duração observada.
- Limitações.
- Localização dos artefatos do CI.

## 10. Fora do escopo

- Executar toda a infraestrutura real no CI do Dashboard.
- Validar o SUAP institucional real.
- Validar geração de PDFs pelo JasperReports.
- Validar mensageria RabbitMQ.
- Validar armazenamento real no MinIO.
- Validar captura real de evidências pelo cliente.
- Realizar testes de carga.
- Ampliar o escopo dos testes de mutação.
- Refatorar funcionalidades sem relação direta com os testes.
- Alterar contratos entre repositórios.

As integrações reais continuam vinculadas às respectivas issues e aos ensaios de integração com o Compose.

## 11. Critérios de aceite

- [x] Playwright instalado e configurado.
- [x] Chromium disponível localmente e instalação configurada no CI.
- [x] Execução contra build em modo mock.
- [x] Autenticação real pelo Keycloak isolado.
- [x] Fluxo completo do professor aprovado.
- [x] Sessão e participante mantidos coerentes durante o fluxo.
- [x] Aprovação e início da sessão verificados.
- [x] Recebimento de novo alerta verificado.
- [x] Visualização de evidência verificada.
- [x] Encerramento e histórico verificados.
- [x] Solicitação, acompanhamento e download dos PDFs verificados.
- [x] Cenários complementares executados.
- [x] Repetições locais sem falhas intermitentes observadas.
- [x] Testes unitários e análise estática aprovados.
- [x] Disparo automático configurado no workflow existente.
- [x] Execução efetiva no GitHub Actions, com falha no E2E-001 registrada no resumo da T42.
- [x] Falhas E2E impedem aprovação do pipeline.
- [x] Artefatos de teste disponíveis localmente.
- [x] Instruções de execução local documentadas.
- [x] Resultados e limitações registrados.
- [ ] PR revisado e integrado ao develop após autorização para publicação e integração.

## 12. Decisões da implementação

- **Mocks e D3/D6.** A opção aprovada na D3 usa objetos por recurso no formato dos contratos. A
  D6 remete ao seletor da D3. O enunciado antigo da D6 cita MSW. A T53 usa o modo mock atual
  e associa seus dados em memória à sessão original por ID e ao proprietário autenticado.
  O estado acompanha a navegação dentro da SPA. Recarregar todo o documento reinicia essa simulação.
- **Ambiente.** Usar Node.js 24, Playwright Test e Chromium, com um worker e zero retries.
  O preview serve o build de produção em `dist-e2e/` na origem `http://127.0.0.1:41753`.
  As variáveis públicas OIDC e a fonte mock são explícitas, com arquivos `.env` e proxy da API
  desabilitados nesse modo. O navegador bloqueia origens externas e qualquer rota `/api/v1`.
- **Identidade.** O Keycloak 26.8.2 usa o digest
  `sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3`
  do override vigente do argos-infra. O realm `argos-e2e` é importado em memória
  (`dev-mem`) em `http://127.0.0.1:41853`. O client público `argos-dashboard` exige
  Authorization Code com PKCE S256 e permite somente o callback e logout da origem de teste.
  Cada execução cria sua senha fictícia temporária e seu contêiner. O Playwright aguarda
  o discovery OIDC e remove o contêiner por ID no encerramento, com limpeza por etiqueta
  da execução no GitHub Actions.
- **Relatórios.** O mock usa o polling existente e gera um PDF de uma página com `pdf-lib`.
  Cada download é associado ao pedido por metadados que incluem tipo, ID do relatório,
  ID da sessão e, quando aplicável, ID da participação.
- **Evidências.** A autenticação fica fora da captura. O HTML e a saída do terminal usam
  títulos e etapas estáticas. Nas falhas da jornada autenticada, o trace dispensa captura de
  rede, snapshots e fontes, passa por inspeção ZIP e é comparado com os valores de autenticação
  observados em memória antes de ser conservado. As capturas são restritas a páginas da jornada
  após o callback e mascaram campos de entrada. A etapa de upload aceita somente o diretório
  auditado, com retenção de sete dias. E2Es de autenticação têm resultado e etapa no HTML.

### Cobertura parcial do Plano de Testes v5.6

| Cenário | Casos e recorte verificado                                                                                                                                                                                                                                                                    |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E2E-001 | CT-001 (OIDC isolado), CT-012, CT-016, CT-018 (estado no Dashboard), CT-026, CT-027 (aprovação no Dashboard), CT-059 (estados da participação da jornada), CT-060, CT-061, CT-062, CT-063 e CT-064 (pedidos e downloads sintéticos), CT-065 (caminho até pronto), CT-066 (histórico simulado) |
| E2E-002 | CT-002 (ausência de autenticação)                                                                                                                                                                                                                                                             |
| E2E-003 | CT-091 (recusa no Dashboard)                                                                                                                                                                                                                                                                  |
| E2E-004 | CT-013 (validação na interface)                                                                                                                                                                                                                                                               |
| E2E-005 | SPEC 002 (logout OIDC e proteção subsequente)                                                                                                                                                                                                                                                 |

A cobertura integrada de SUAP, respostas HTTP da API de negócio, SSE pela rede,
monitoramento do cliente, geração assíncrona real e persistência está nos ensaios dos
serviços responsáveis.

## 13. Registro da execução local

- **Revisão:** árvore de trabalho de `feature/t53-playwright` sobre `develop` em `69b1c3d`.
- **Ambiente em 10/12/2026:** Windows, PowerShell, Node.js 24.14.1, npm 11.11.0, Docker 29.7.2,
  Keycloak 26.8.2, Vite 8.3.8, Playwright 1.66.0 e Chromium 160.0.8195.19.
  O Vitest usa a versão 5.1.0 e o Stryker usa 10.1.1.
- **Mutação:** 19 intervalos foram reposicionados para acompanhar as mesmas regras
  nos arquivos alterados. Os 16 arquivos selecionados, as versões e a configuração
  do executor foram preservados. O dry run verifica a execução sem mutantes ativos.

| Comando no PowerShell                                                                     | Resultado observado                                                                                                                                                                                                               |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm.cmd ci`                                                                              | A tentativa na raiz retornou `EPERM` ao remover o binário de Rolldown, em uso pelo Vite já aberto na porta 5173.                                                                                                                  |
| `npm.cmd --prefix .t53-ci.local ci`                                                       | Aprovado em 20 s com o mesmo lockfile. As dependências foram restauradas na raiz preservando o binário aberto, cujo SHA-256 coincidiu com o da instalação limpa. O npm reportou 12 avisos de auditoria, 11 moderados e 1 crítico. |
| `npm.cmd run build`                                                                       | Aprovado em 8,2 s. O Vite avisou sobre o tamanho do chunk principal.                                                                                                                                                              |
| `npm.cmd run lint`                                                                        | Aprovado em 12,7 s.                                                                                                                                                                                                               |
| `npm.cmd run format:check`                                                                | Aprovado em 6 s.                                                                                                                                                                                                                  |
| `npm.cmd test -- --coverage`                                                              | 232 testes aprovados em 12 arquivos, em 33,8 s. Cobertura V8 de 78,16% de instruções e 80,76% de linhas.                                                                                                                          |
| `npx.cmd vitest list --filesOnly` e `npx.cmd playwright test --list`                      | O Vitest listou 12 arquivos de `src/`. O Playwright listou os cinco cenários em dois arquivos de `e2e/`.                                                                                                                          |
| `npx.cmd playwright test`                                                                 | Cinco cenários aprovados em 88,7 s e novamente na confirmação final em 76,6 s, incluindo a preparação do ambiente.                                                                                                                |
| `npx.cmd playwright test --repeat-each=3 --retries=0`                                     | 15 aprovações em 123 s, sem falhas observadas. O contêiner e as portas E2E foram liberados.                                                                                                                                       |
| `npm.cmd run test:mutation -- --dryRunOnly`                                               | 232 testes aprovados em 66,6 s na repetição fora do sandbox, com saída 0. A primeira execução completou os testes e encontrou uma restrição do sandbox no `taskkill`. Nenhum mutante foi executado e nenhum escore foi calculado. |
| `$env:VITE_DATA_SOURCE='api'; npm.cmd exec -- vite build --outDir .t53-ci.local/dist-api` | Build API aprovado. O módulo sintético de geração de PDF ficou fora desse build. Os testes Vitest verificaram a troca de código e as permissões no Ao vivo integrado e o download pela API com renovação do Bearer.               |

**GitHub Actions.** O job `quality` foi estendido mantendo seu limite de 15 minutos.
O relatório de cobertura continua em `vitest-coverage`. O artefato `dashboard-playwright`
foi disponibilizado após a auditoria na execução que reprovou o E2E-001. A retenção configurada
é de sete dias. O resumo para a T42 registra a causa e o estado da revalidação.

### Evidências e verificação visual

O [resumo técnico para a T42](../quality/e2e/README.md) reúne os resultados por cenário e os
caminhos das evidências locais.

- A confirmação final está em `e2e-results/publication/index.html` e as três repetições
  estão em `.t53-validation.local/repeticoes/index.html`.
- Uma execução controlada com falha após os downloads retornou código 1. O relatório
  identificou a etapa da falha e publicou localmente HTML, screenshot e trace verificado
  em `.t53-validation.local/falha/`. A execução de validação, incluindo a auditoria e
  a confirmação da remoção do contêiner, durou 71,4 s. A falha deliberada foi retirada
  da suíte após a verificação.
- A auditoria inspecionou os três arquivos destinados ao upload. Para o trace, verificou
  as entradas do ZIP, a ausência de tráfego e a ausência de valores de autenticação
  observados em memória. A verificação com amostras sintéticas recusou credencial,
  cookie, código, tokens, tráfego OIDC e arquivo de estado autenticado. A captura de
  tela foi inspecionada com os campos de entrada mascarados.
- A Sala de espera, o Ao vivo, o Histórico e os Relatórios foram conferidos no Chromium
  em **1440 × 900** e **390 × 844**, com o protótipo HTML aberto como referência.
  As asserções de layout confirmaram a ausência de rolagem horizontal nas telas
  conferidas. As capturas locais estão em `.t53-validation.local/`.
