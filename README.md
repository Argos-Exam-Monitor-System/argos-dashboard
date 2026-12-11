# ARGOS Dashboard

Interface web para professores e coordenadores acompanharem sessões de avaliação do ARGOS.
O professor escolhe o preset que compõe a blacklist da sessão junto com os sinais gerais, recebe
pedidos de ingresso, conduz a sessão e acompanha participantes, registros e alertas ao vivo.
Sessões finalizadas têm histórico com alertas e evidências. Em **Relatórios**, é possível solicitar
PDFs gerais ou individuais, acompanhar
a geração e baixar o resultado. A área **Coordenação** reúne a consulta
institucional de sessões e a trilha de auditoria.

Os alertas e as evidências subsidiam a análise humana. A decisão sobre uma ocorrência cabe ao
responsável pela avaliação (RN-08 e RN-14). [Requisitos do ARGOS][requisitos]

## Executar localmente

### Pré-requisitos

| Para                                 | Ferramentas e serviços                                                                                                                                                                    |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desenvolvimento e testes do frontend | Git, Node.js **24** e npm. O CI e a imagem Docker usam Node.js 24. No Node.js 22, o lockfile atual exige pelo menos 22.13 por causa do ESLint e do jsdom.                                 |
| Demonstração (mock)                  | Os requisitos do frontend, navegador e Keycloak oficial local. Para iniciá-lo, use Docker Engine com Compose 2.24.4 ou posterior. O Compose sobe também o PostgreSQL usado pelo Keycloak. |
| Modo integrado (API)                 | Os requisitos anteriores, a infraestrutura local e o backend com JDK 21 e Maven Wrapper. Use o Cliente ARGOS e os serviços de Evidências ou Relatórios para os fluxos que dependem deles. |

### 1. Obter o código e preparar o ambiente

```bash
git clone --branch develop https://github.com/Argos-Exam-Monitor-System/argos-dashboard.git
cd argos-dashboard
npm ci
cp .env.example .env
```

No PowerShell, use `Copy-Item .env.example .env` no lugar de `cp`. Se já tiver um `.env`,
compare-o com o [modelo](.env.example) e preserve sua configuração local. O modelo usa
`VITE_DATA_SOURCE=mock`.

### 2. Subir o Keycloak oficial

Em outro terminal, clone o [argos-infra][infra] ao lado do Dashboard e siga a preparação do
`.env` no guia da infraestrutura. Para o login local, defina `ARGOS_DEV_PASSWORD` com um valor
de teste e mantenha `SUAP_ENABLED=false`. Na raiz da infraestrutura, inicie o Keycloak e seu banco
com os arquivos Compose oficiais. [Guia local do argos-infra][infra-local]

```bash
docker compose config --quiet
docker compose up -d keycloak
docker compose ps
```

O Keycloak estará em `http://localhost:8081`. A [configuração OIDC local][oidc-local] deve
responder com o emissor `http://localhost:8081/realms/argos-dev`. Para o modo API, suba a
infraestrutura completa conforme o [README da infraestrutura][infra-readme].

### 3. Abrir o Dashboard

Na raiz do Dashboard, execute o comando abaixo.

```bash
npm run dev -- --strictPort
```

Abra [http://localhost:5173/login](http://localhost:5173/login). Use `localhost` para corresponder à
origem cadastrada no client do Keycloak. O navegador abre o login do Keycloak. Selecione
**Entrar com email e senha** e use uma das contas fictícias descritas abaixo. O professor chega à
tela **Sessões** após o login.

## Autenticação e permissões

O Dashboard autentica via OIDC com o client público `argos-dashboard`, usando Authorization Code
com PKCE S256. No ambiente local, o Compose importa o realm `argos-dev`. O ambiente institucional
usa o realm `argos` e a federação do Keycloak com o SUAP. O Dashboard recebe a identidade do
Keycloak nos dois ambientes. A homologação do SUAP segue um roteiro próprio.
[Contrato de identidade][identidade] · [Homologação SUAP][suap]

| Configuração do client     | Valor local                     |
| -------------------------- | ------------------------------- |
| URL do Keycloak            | `http://localhost:8081`         |
| Origem web                 | `http://localhost:5173`         |
| Redirecionamento de login  | `http://localhost:5173/sessoes` |
| Redirecionamento de logout | `http://localhost:5173/login`   |

O ambiente local fornece `professor-a`, `professor-b`, `coordenador` e `participante-1` a
`participante-3`. Use a senha fictícia definida na infraestrutura em `ARGOS_DEV_PASSWORD`
antes da importação do realm. [Contas de desenvolvimento][infra-contas] · [Tema do Keycloak][tema]

As rotas do Dashboard exigem sessão autenticada. Ao abrir uma rota protegida, o login preserva
o caminho solicitado, inclusive os parâmetros e o fragmento, sujeito às permissões abaixo. Use
**Sair** no menu do perfil para encerrar a sessão no Keycloak. O retorno cadastrado é `/login`,
de onde o Dashboard abre o formulário de autenticação para uma nova entrada.

| Papel          | Sessões e alertas                                                                                                                                                                                 | Relatórios                                                                | Coordenação e auditoria                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------- |
| `professor`    | Consulta e conduz as próprias sessões conforme o estado. Pode marcar alertas próprios como analisados, inclusive no histórico.                                                                    | Solicita e baixa PDFs gerais e individuais das próprias sessões.          | Acesso restrito ao coordenador.                          |
| `coordenador`  | Tem as funções de professor nas próprias sessões. Em sessões alheias, consulta participantes, Ao vivo, histórico, alertas e evidências, sem conduzir a sessão nem marcar alertas como analisados. | Solicita e baixa PDFs gerais e individuais de sessões próprias e alheias. | Acesso à consulta institucional e à trilha de auditoria. |
| `participante` | Usa o Cliente ARGOS. Se tentar abrir o Dashboard, recebe **Acesso negado**.                                                                                                                       | Indisponível no Dashboard.                                                | Indisponível no Dashboard.                               |

O frontend controla rotas e ações visíveis a partir de `realm_access.roles`, da propriedade e do
estado da sessão. O backend aplica a autorização de cada requisição, inclusive quando ela é feita
fora do Dashboard. [Requisitos e regras de negócio][requisitos] · [SPEC 014](docs/specs/014-relatorios-historico-coordenacao.md)

## Variáveis de ambiente

As variáveis `VITE_*` são públicas e ficam incorporadas ao build estático. Use o `.env` do frontend
somente para configurações públicas. Guarde credenciais nos ambientes dos serviços responsáveis.

| Variável                  | Referência local        | Uso e referência de produção                                                                                                                                                                      |
| ------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL`       | `http://localhost:8080` | Origem da API, sem o caminho `/api/v1`. Em desenvolvimento, é o destino do proxy Vite para `/api/v1` (fallback `http://127.0.0.1:8080`). No Docker oficial, fica vazia para usar o mesmo domínio. |
| `VITE_DATA_SOURCE`        | `mock`                  | Seleciona a demonstração ou a API. Na ausência da variável, o frontend usa `mock`. O Dockerfile define `api`.                                                                                     |
| `VITE_APP_NAME`           | `ARGOS Dashboard`       | Nome lido pela configuração, sem consumidor na interface atual. O Dockerfile usa o mesmo valor.                                                                                                   |
| `VITE_KEYCLOAK_URL`       | `http://localhost:8081` | URL base do Keycloak. No build Docker, informe a URL pública com `/auth`, como `https://<domínio>/auth`.                                                                                          |
| `VITE_KEYCLOAK_REALM`     | `argos-dev`             | Realm do client. O Dockerfile usa `argos`.                                                                                                                                                        |
| `VITE_KEYCLOAK_CLIENT_ID` | `argos-dashboard`       | Identificador do client público nos dois ambientes.                                                                                                                                               |

Reinicie o Vite após editar o `.env`. Para mudar a configuração de uma instalação estática,
reconstrua e publique o build com os novos valores.

## Fontes de dados

### Modo demonstração (mock)

Defina `VITE_DATA_SOURCE=mock` no `.env` e entre pelo Keycloak oficial local. O Dashboard usa
sessões e presets de demonstração em memória, associados à identidade autenticada, com prévias de
participantes, alertas e evidências simuladas. Abra **Sessões** ou acesse `/sessoes/espera` e
`/sessoes/ao-vivo` após o login. Recarregar a página reinicia os dados em memória.

O modo funciona com Vite e Keycloak, incluindo o banco do Keycloak. Sessões criadas em modo demonstração recebem um pedido fictício que pode ser conferido e aprovado.
A mesma sessão pode ser iniciada, acompanhada ao vivo, finalizada e consultada no Histórico.
O Ao vivo permite gerar um alerta sintético. Relatórios simulam a geração e permitem baixar PDFs
de demonstração quando o pedido fica pronto. Use o modo integrado para verificar permissões da API, persistência, ingresso real,
transmissão SSE e geração de PDFs.

### Modo integrado (API)

1. Suba a pilha local conforme o [README do argos-infra][infra-readme].
2. Configure o ambiente do backend com as credenciais correspondentes da infraestrutura e
   compile com o Maven Wrapper. Siga a preparação e a exportação do ambiente no
   [README do argos-backend][backend-local]. Na raiz do backend, inicie o JAR no perfil `local`
   e confira [a saúde da API](http://127.0.0.1:8080/actuator/health).

   ```bash
   java -jar application/target/application-0.0.1-SNAPSHOT.jar --spring.profiles.active=local
   ```

3. No `.env` do Dashboard, selecione a API, reinicie o Vite e entre com um usuário do realm local.

   ```dotenv
   VITE_DATA_SOURCE=api
   VITE_API_BASE_URL=http://localhost:8080
   ```

O frontend consulta dados e executa ações com REST autenticado. Na tela **Ao vivo**, carrega o
estado inicial da sessão por REST e acompanha atualizações por SSE. Após uma interrupção, a
reconexão consulta o estado novamente. O histórico de sessões finalizadas usa consultas REST.

| Fluxo                                                | Dependências e caminho dos dados                                                                                                                                                                           |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sessões, presets, histórico, coordenação e auditoria | API, PostgreSQL e Keycloak. O Dashboard consulta e opera pela API.                                                                                                                                         |
| Ingresso e monitoramento reais                       | Cliente ARGOS e API. O processamento dos eventos usa RabbitMQ. O Dashboard acompanha o stream autenticado da API.                                                                                          |
| Evidências                                           | O Serviço de Evidências recebe a captura do Cliente ARGOS, armazena no MinIO e confirma o envio via RabbitMQ. O Dashboard abre o JPEG pela API quando estiver disponível.                                  |
| Relatórios                                           | A API registra o pedido. O Serviço de Relatórios consome a fila no RabbitMQ, consulta os dados na API e salva o PDF no MinIO. O Dashboard acompanha o status e baixa o PDF pela API quando estiver pronto. |

Consulte os guias de [Evidências][evidencias] e de [Relatórios][relatorios] para preparar esses
serviços. A API é o ponto de acesso do Dashboard a dados, evidências e relatórios. PostgreSQL,
RabbitMQ e MinIO são acessados pelos componentes de servidor responsáveis por cada fluxo.

## Testes e qualidade

Execute os comandos abaixo na raiz do Dashboard após `npm ci`.

| Comando                  | Finalidade                                                                                                 |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `npm run build`          | Verifica os tipos com TypeScript e gera o frontend estático em `dist/`.                                    |
| `npm run lint`           | Analisa o código com ESLint.                                                                               |
| `npm run format`         | Reformata os arquivos com Prettier.                                                                        |
| `npm run format:check`   | Verifica a formatação dos arquivos.                                                                        |
| `npm test`               | Executa a suíte uma vez.                                                                                   |
| `npm run test:watch`     | Mantém o Vitest aberto e reexecuta testes ao editar arquivos.                                              |
| `npm test -- --coverage` | Mede a cobertura com V8. Exibe o resumo no terminal e gera `coverage/index.html`.                          |
| `npm run test:mutation`  | Executa o Stryker com Vitest. Gera `reports/mutation/run/index.html` e `reports/mutation/run/report.json`. |

As suítes usam Vitest, Testing Library e jsdom para verificar componentes e regras de fluxo com
dependências simuladas. A mutação avalia se os testes detectam mudanças em trechos selecionados de
autenticação e autorização, propriedade, estados da sessão e da participação, alertas, evidências e
acesso ao pedido de relatórios. A lista de arquivos e intervalos está em
[`stryker.config.json`](stryker.config.json). O [registro da T41](docs/quality/mutation/README.md)
traz o procedimento, as medições e suas limitações.

No GitHub, abra **Actions**, selecione o workflow e a execução e procure **Artifacts**.
O CI publica `vitest-coverage`. O workflow manual de mutação publica
`dashboard-mutation-<execução>-<tentativa>` com HTML e JSON por 30 dias. [GitHub Actions][actions]

Para uma verificação manual local, entre como `professor-a`, abra **Sessões**, crie uma sessão
com um preset e confira a lista. Abra `/relatorios?sessao=exemplo#pedidos` em uma nova aba para
conferir o retorno à rota com parâmetros e fragmento. Use **Sair** e confira a abertura de um novo
login no Keycloak. Repita com `coordenador` para abrir **Coordenação** e com `participante-1` para conferir a recusa
de acesso. No modo API, use uma sessão de teste e compare a consulta e as ações do dono com as da
consulta institucional. [Plano de Testes do ARGOS][testes]

### Playwright no Windows e no GitHub Actions

Com Node.js 24 e Docker Desktop em modo de contêineres Linux, execute os comandos na raiz do
repositório pelo PowerShell.

```powershell
npm.cmd ci
npx.cmd playwright install chromium
npx.cmd playwright test
npx.cmd playwright test --repeat-each=3 --retries=0
```

O Playwright compila a demonstração em `dist-e2e/`, serve o preview em
`http://127.0.0.1:41753` e provisiona um Keycloak temporário em `http://127.0.0.1:41853`.
Mantenha essas portas livres. A primeira execução pode baixar a imagem do Keycloak.
A suíte faz o login com contas fictícias e gerencia o contêiner até o final da execução.
Os serviços de negócio são simulados.

Abra `e2e-results/publication/index.html` no navegador para consultar os resultados.
Se uma etapa da jornada autenticada falhar, o HTML pode incluir uma captura de tela e um
trace verificado. Abra o ZIP com `npx.cmd playwright show-trace <caminho-do-trace>`.
Para conferir o conjunto de arquivos pronto para publicação, execute
`node e2e/check-publication.ts`.

O job `quality` do **Dashboard CI** instala o Chromium com
`npx playwright install --with-deps chromium` e executa a mesma suíte após a cobertura
Vitest. Falhas no Playwright reprovam o job. O artefato `dashboard-playwright` fica
disponível por sete dias em **Actions → execução → Artifacts**.
[SPEC 017](docs/specs/017-playwright-no-fluxo-professor.md)

## CI/CD, Docker e produção

| Workflow                                                       | Gatilho                                                                      | O que executa                                                                                                                                                                     |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Dashboard CI](.github/workflows/ci.yml)                       | Push em `main` ou `develop` e pull request com destino a uma dessas branches | Instala com `npm ci`, verifica build, lint, formatação, Vitest com cobertura e a jornada E2E no Node.js 24.                                                                       |
| [Docker](.github/workflows/docker.yml)                         | Push em `main` ou `develop` e pull request                                   | Confere a construção da imagem com uma URL de Keycloak de exemplo.                                                                                                                |
| [Dashboard Mutation](.github/workflows/dashboard-mutation.yml) | Disparo manual                                                               | Instala com `npm ci` e executa a campanha de mutação no Node.js 24.                                                                                                               |
| [Deploy](.github/workflows/deploy.yml)                         | Publicação de release                                                        | Chama o workflow reutilizável do `argos-infra`. O fluxo de produção exige uma release `vX.Y.Z` com tag em `main`, aprovação no ambiente `production` e validação após publicação. |

O [Dockerfile](Dockerfile) tem duas etapas. Node.js 24 em Alpine instala as dependências e gera
`dist/`. O [Nginx sem privilégios](docker/nginx.conf) serve a SPA na porta interna 8080 e
devolve o `index.html` para rotas do React Router. A borda da infraestrutura serve a interface
em HTTPS e encaminha `/api/` e `/auth/` no mesmo domínio, com tratamento próprio para SSE.
O build de produção usa a fonte `api`, o realm `argos`, a URL pública do Keycloak com `/auth`
e o client `argos-dashboard`. Cadastre a origem pública e os caminhos `/sessoes` e `/login`
no client do realm de produção. [Guia oficial de deploy][deploy]

## Solução de problemas

| Sintoma                                        | O que conferir                                                                                                                                                                                                                                                                                           |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keycloak indisponível                          | Use `docker compose ps` e `docker compose logs --tail=100 keycloak` no `argos-infra`. Abra a [configuração OIDC local][oidc-local] e confira URL e realm.                                                                                                                                                |
| Redirecionamento inválido ou erro de origem    | Acesse por `http://localhost:5173`. Confira origem, retorno de login a `/sessoes` e retorno de logout a `/login` no client correto.                                                                                                                                                                      |
| Acesso negado                                  | Confira o papel da conta. Coordenação e auditoria exigem `coordenador`. Para ações de condução ou revisão, confirme a propriedade e o estado da sessão.                                                                                                                                                  |
| API indisponível ou 401                        | Confira o perfil `local`, a porta 8080, a [saúde da API](http://127.0.0.1:8080/actuator/health) e o destino do proxy. Para 401, entre novamente e compare o emissor da API com `http://localhost:8081/realms/argos-dev`.                                                                                 |
| Porta ocupada                                  | `--strictPort` faz o Vite avisar quando a porta 5173 estiver ocupada. Se o PostgreSQL local bloquear a porta 5432 do Compose, ajuste `POSTGRES_PORT` na infraestrutura e `DB_PORT` no backend. Se mudar a porta do Dashboard ou do Keycloak, atualize as URLs, origens web e redirecionamentos afetados. |
| Modo ou configuração inesperados               | Compare o `.env` com [`.env.example`](.env.example), verifique sobreposições do Vite e use exatamente `mock` ou `api`. Reinicie o Vite ou reconstrua o build estático.                                                                                                                                   |
| Ao vivo não atualiza                           | Na aba **Rede** do navegador, verifique se `/api/v1/sessions/<id>/stream` responde `200` com `text/event-stream`. Confira a sessão, o acesso e a conectividade com a API. Em produção, verifique o proxy SSE sem buffering. [Guia de deploy][deploy]                                                     |
| PDF permanece pendente ou a evidência não abre | Confira o worker correspondente, RabbitMQ e MinIO. Para PDF, acompanhe o estado do pedido. Para evidência, confira se a captura está disponível para consulta.                                                                                                                                           |

## Arquitetura do frontend

O frontend usa React e TypeScript com Vite e React Router. O `keycloak-js` gerencia a sessão
OIDC. O Axios envia requisições REST com token Bearer, e `@microsoft/fetch-event-source` mantém o
stream SSE autenticado. Evidências e PDFs são obtidos pela API.

| Local                                       | Responsabilidade                                                        |
| ------------------------------------------- | ----------------------------------------------------------------------- |
| `src/pages/` e `src/routes/`                | Telas, rotas protegidas e navegação por papel.                          |
| `src/components/` e `src/layouts/`          | Átomos, moléculas e organismos do Atomic Design e layout compartilhado. |
| `src/features/auth/` e `src/features/live/` | Sessão OIDC, regras de Ao vivo, fonte de dados e observação do stream.  |
| `src/services/`                             | Cliente HTTP, operações de domínio e hooks de consulta e acesso.        |
| `src/config/` e `src/test/`                 | Configuração do ambiente e preparação comum dos testes.                 |

Use `@/` para importar a partir de `src/`. O alias é compartilhado pela aplicação e pelos testes.

## Referências

- A fonte de verdade para escopo, requisitos, decisões, contratos, arquitetura, modelo de dados e
  testes é o [argos-infra/docs/project][projeto], conforme `0312-Q15`. Consulte o
  [registro de decisões][decisoes], o [glossário][glossario], os [contratos comuns][contratos] e o
  [Plano de Testes][testes].
- [SPECs do Dashboard](docs/specs/) · [SPEC 016](docs/specs/016-readme-dashboard.md) · [AGENTS.md](AGENTS.md)
- [Repositório do backend][backend] · [Repositório da infraestrutura][infra] · [Guia local][infra-local] · [Guia de deploy][deploy]

[projeto]: https://github.com/Argos-Exam-Monitor-System/argos-infra/tree/develop/docs/project
[decisoes]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/decisoes.md
[glossario]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/glossario.md
[contratos]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/contratos/README.md
[identidade]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/contratos/identidade.md
[requisitos]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/requisitos/requisitos.md
[testes]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/testes/plano-de-testes.md
[infra]: https://github.com/Argos-Exam-Monitor-System/argos-infra
[infra-readme]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/README.md#desenvolvimento
[infra-local]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/infra/servicos-locais.md
[infra-contas]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/infra/servicos-locais.md#realm-de-desenvolvimento
[tema]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/infra/tema-login-keycloak.md
[suap]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/tests/t33/HOMOLOGACAO.md
[deploy]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/infra/deploy.md
[backend]: https://github.com/Argos-Exam-Monitor-System/argos-backend
[backend-local]: https://github.com/Argos-Exam-Monitor-System/argos-backend/blob/develop/README.md#desenvolvimento
[evidencias]: https://github.com/Argos-Exam-Monitor-System/argos-evidence/blob/develop/README.md
[relatorios]: https://github.com/Argos-Exam-Monitor-System/argos-report/blob/develop/README.md#configurar-o-consumidor-integrado
[oidc-local]: http://localhost:8081/realms/argos-dev/.well-known/openid-configuration
[actions]: https://github.com/Argos-Exam-Monitor-System/argos-dashboard/actions
