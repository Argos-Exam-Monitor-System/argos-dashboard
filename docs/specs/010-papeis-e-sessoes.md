# T09 — Navegação por papel e tela Sessões

[Issue #10 do ARGOS Dashboard](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/10)

Branch sugerida: `feat/t09-sessoes` · Destino: `docs/specs/010-papeis-e-sessoes.md`

## Objetivo

Permitir ao professor e ao coordenador consultar as próprias sessões e criar uma sessão com um preset existente. Adaptar a navegação ao papel do Keycloak e bloquear o participante. A seleção de um preset existente faz parte da T09. A gestão de presets, a Sala de espera e o início da sessão pertencem à T17.

## Papéis, rotas e menu

Reaproveitar a sessão Keycloak, `RequireSession`, `MainLayout` e `TopBar`. Ler os papéis do realm em `realm_access.roles`. Centralizar a política para que menu, destino após login e acesso direto por URL sigam as mesmas regras. A API mantém a autorização e a verificação de propriedade.

| Contexto                                   | Comportamento                                                                                                                                                         |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pessoa sem sessão                          | Segue o fluxo de login existente.                                                                                                                                     |
| Professor                                  | Abre `/sessoes` após login. Vê Sessões, Presets e Relatórios. Presets pode levar a uma rota informativa até a T17.                                                    |
| Participante ou conta sem papel autorizado | Vê **Acesso negado**, com opção de sair. O Dashboard impede o acesso direto às rotas protegidas e não dispara chamadas dos recursos do professor.                     |
| Coordenador                                | Vê Sessões, Presets, Relatórios e Coordenação. Pode listar e criar sessões próprias pelo mesmo fluxo do professor. Abre `/sessoes` após login como padrão desta SPEC. |

**Decisão confirmada com o time.** Conforme a RN-23, o papel `coordenador` herda o acesso às rotas do professor e acrescenta `/coordenacao`. Calcular as permissões de forma cumulativa. Um token com `coordenador` e `professor` deve apresentar cada atalho uma vez. A lista de atalhos do coordenador na issue #10, limitada a Coordenação e Relatórios, ficou desatualizada.

**Coordenação e auditoria.** Na T09, o atalho exclusivo leva à rota de Coordenação existente, com o estado informativo atual enquanto a tela estiver em preparação. A consulta institucional e a trilha de auditoria serão entregues na [T30](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/14), com os dados de auditoria da [T52](https://github.com/Argos-Exam-Monitor-System/argos-backend/issues/27). Segundo o RF-49 e as RN-11 e RN-12, o coordenador consulta sessões próprias e alheias na área institucional. As sessões alheias ficam em modo consulta, sem ações de condução ou edição do histórico. A solicitação de relatórios de outras sessões segue os RF-45 e RF-46. A trilha fica em Coordenação.

Participantes e contas sem papel autorizado são direcionados a `/acesso-negado` após o login ou ao tentar abrir uma rota do painel. A tela usa a marca ARGOS fora do layout do painel, explica quais perfis têm acesso, orienta o participante a usar o aplicativo no computador do laboratório e oferece o botão **Sair** pelo fluxo de encerramento da sessão do Keycloak.

## Lista de sessões

Em `/sessoes`, seguir a estrutura de **Minhas sessões** e **Nova sessão** do protótipo vigente. Mostrar as sessões retornadas para a pessoa autenticada. Exibir título, turma, horário-limite em formato local e estado em português para `created`, `in_progress` e `finished`.

Tratar carregamento, vazio e erro com **Tentar novamente**. Usar os metadados do contrato para navegar entre páginas quando houver mais de uma. Recarregar a lista após criação. Se apenas a recarga falhar, manter a confirmação de criação e oferecer nova tentativa de carregar a lista sem repetir o POST.

## Criação de sessão

| Campo na tela  | Campo no JSON | Validação                                                        |
| -------------- | ------------- | ---------------------------------------------------------------- |
| Título         | `title`       | Obrigatório, até 200 caracteres.                                 |
| Turma          | `class_group` | Obrigatória, até 100 caracteres.                                 |
| Descrição      | `description` | Opcional. Omitir quando vazia.                                   |
| Horário-limite | `deadline`    | Obrigatório. Converter a data e hora local para ISO-8601 em UTC. |
| Preset         | `preset_id`   | Obrigatório. Enviar o UUID do preset escolhido.                  |

Para o horário-limite, selecionar hora e minuto. Ao enviar o formulário, combinar o horário selecionado com a data atual no fuso local do navegador.

O seletor começa sem valor e usa a lista de presets disponíveis. Apresentar carregamento, ausência de opções e erro com recarga. Impedir o envio até existir uma seleção válida. Mostrar erros perto dos campos, impedir submissões duplicadas enquanto aguarda a resposta e preservar os valores se a criação falhar. Quando o backend devolver ProblemDetail com erros por campo, apresentá-los no formulário.

Ao criar, confirmar o sucesso e atualizar a listagem. O `201` retorna o código de ingresso. Como proposta de interface, exibir o código recém-retornado na confirmação, sem persistir no armazenamento do navegador. A listagem não retorna esse código.

A [referência visual específica de Sessões com preset](https://claude.ai/artifact/9pZqPQyq3zmHuppJ4JcYoM#artboard-Main) estava inacessível durante a elaboração. Enquanto estiver indisponível, usar a composição do [HTML vigente](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/blob/develop/docs/ARGOS%20%C2%B7%20Dashboard%20v2.html) com um seletor no lugar do campo de lista de bloqueio livre. Reaproveitar componentes e estilos seguindo Atomic Design e validar layout, foco e teclado no navegador.

## Contrato e implementação

| Operação                | Resposta                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/sessions`  | `200 PageSession`, com `items`, `page`, `size`, `total_items` e `total_pages`. A primeira página é zero. |
| `POST /api/v1/sessions` | Recebe `SessionCreateRequest`. Retorna `201 SessionCreated`, com estado `created` e código de ingresso.  |
| `GET /api/v1/presets`   | `200 Preset[]` para o seletor.                                                                           |

Usar um hook por recurso em `services/`, como `useSessions` e `usePresets`, com carregamento, erro e recarga. Reaproveitar o Axios e passar o Bearer da sessão nas chamadas de API. Manter os DTOs e fixtures de cada recurso no formato do Swagger. No mock, isolar sessões por identidade e manter novas sessões acessíveis após recarregar a lista durante a execução do app.

Centralizar a chave mock/API em `config/env.ts` e documentar a variável no `.env.example`. A chave seleciona a fonte de Sessões e Presets. O login Keycloak continua ativo nos dois modos. Uma falha da API deve produzir o estado de erro da tela, sem troca silenciosa para mock.

## Critérios de aceite

- [x] Professor entra pelo fluxo existente, vê o menu do seu papel e consulta suas sessões. A lista e o seletor apresentam carregamento, vazio, erro e nova tentativa quando aplicável.
- [x] **CT-012**. Com dados válidos, o formulário cria uma sessão no estado `created`, confirma a criação e atualiza a lista. O envio duplicado fica bloqueado.
- [x] **CT-013**. Testar separadamente a ausência de horário-limite e a de preset. Em cada caso, mostrar erro e impedir o POST.
- [x] **CT-091**. Participante autenticado vê a tela independente de **Acesso negado**, inclusive ao abrir URL direta. O painel não exibe navegação ou dados de perfil nem consulta recursos de professor. **Sair** é acessível por teclado. Na validação integrada, comprovar também o `403` da API com token de participante.
- [x] O coordenador abre `/sessoes`, vê os quatro atalhos uma vez e lista e cria sessões próprias. Testar com `coordenador` sozinho e com `professor` e `coordenador` juntos.
- [x] Só o coordenador tem o atalho Coordenação e acesso a `/coordenacao` por URL. O professor e o participante recebem **Acesso negado** nessa rota.
- [ ] Os casos da issue estão cobertos com Vitest e Testing Library. `npm run build`, `npm run lint`, `npm run format:check` e `npm test` passam. O PR foi revisado e integrado em `develop` com CI verde.
- [ ] Com mock desligado e o Compose ativo, o professor seleciona um preset, cria a sessão e confirma que ela aparece em nova consulta. Registrar essa evidência separadamente da validação com mock.

## Validação local em 03/12/2026

- **Mock com Keycloak real.** No Chromium, professor e coordenador criaram uma sessão, receberam o código de ingresso e viram o título na lista atualizada. Dois logins de coordenador, um apenas com `coordenador` e outro também com `professor`, abriram `/sessoes`, exibiram os quatro atalhos uma vez e acessaram `/coordenacao` por URL. Layout e foco por teclado conferidos em 1440 e 390 px, sem rolagem horizontal.
- **API com a infraestrutura do Compose.** Com PostgreSQL e Keycloak da infra `42f6401` e o backend `293b0a7` no profile `local`, o professor carregou os presets e enviou a criação pelo navegador. O POST devolveu `201`, estado `created` e código. O GET seguinte devolveu `200` com a sessão fixa do controller. O título informado não apareceu na consulta. A persistência permanece pendente da T13.
- **Participante.** O login real abriu **Acesso negado**. Uma requisição de verificação separada com o mesmo access token recebeu `403` em `GET /api/v1/sessions`. Os testes de rota também verificam que a navegação do participante não dispara consultas a sessões ou presets.
- **Testes automatizados.** CT-012 cobre criação, código, recarga, isolamento por identidade e bloqueio de envio duplicado. CT-013 cobre a falta de horário-limite e de preset separadamente. Os testes cobrem também paginação, estados de consulta, erros por campo e nova tentativa após falha de recarga sem repetir o POST.

Build, lint e verificação de formatação passaram. O Vitest executou 33 testes em quatro arquivos, todos aprovados.

## Referências e dependências

- Planejamento do Dashboard (D1 e D3), Declaração de Requisitos de 01/12 (RN-23) e Plano de Testes v5.6. A issue ainda cita a versão v5.5.
- [Realm T02](https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/keycloak/realms/argos-dev.json) e [OpenAPI da T05](https://github.com/Argos-Exam-Monitor-System/argos-backend/blob/develop/docs/openapi/openapi.json).
- [T12 de Presets](https://github.com/Argos-Exam-Monitor-System/argos-backend/issues/10) e [T13 de Sessões](https://github.com/Argos-Exam-Monitor-System/argos-backend/issues/11) para o aceite integrado. Os controllers consultados em `develop` retornavam exemplos fixos.
