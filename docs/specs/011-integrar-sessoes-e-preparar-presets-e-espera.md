# T17 · Integrar Sessões e preparar Presets e Sala de espera

**Issue** [argos-dashboard #11](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/11)

## Objetivo e sequência

O professor cria uma sessão com um preset válido, confere e decide os pedidos de ingresso e inicia a sessão. Esta SPEC propõe começar pela integração de Sessões, herdada da T09, e avançar para Presets e Sala de espera em seguida. A primeira etapa, sozinha, entrega parte da T17.

| Etapa | Entrega                                                                       | Dependência                              |
| ----- | ----------------------------------------------------------------------------- | ---------------------------------------- |
| 1     | Confirmar listagem, criação e seletor de presets de Sessões contra a API real | Backend #10 (T12) e #11 (T13)            |
| 2     | Completar gestão de presets, conferência de ingresso e início da sessão       | Backend #10 (T12), #11 (T13) e #13 (T14) |
| 3     | Habilitar autorização real de troca de computador na Sala de espera           | Backend #28 (T54)                        |

A tela Ao vivo pertence à T26. O planejamento em PDF lista T12 e T14 como dependências da T17. A issue atual também explicita T13 para migrar Sessões para a API.

## Referências

- Regras e decisões vigentes em [argos-infra/docs/project](https://github.com/Argos-Exam-Monitor-System/argos-infra/tree/develop/docs/project), incluindo `0312-Q15`, `011-Q-04`, `API-Q-12`, `PT-PD-08`, `0312-C8` e `API-Q-04`.
- [OpenAPI verificado no backend em 730c7c2](https://github.com/Argos-Exam-Monitor-System/argos-backend/blob/730c7c296ed58088cde8ae126e59593b4fa2b35e/docs/openapi/openapi.json). Conferir o commit efetivamente usado no ambiente local antes da integração.
- Protótipo `docs/ARGOS · Dashboard v2.html` para o layout compartilhado e a Sala de espera D5. A issue #11 também aponta para a referência específica de Presets. Preservar composição, tipografia, cores, espaçamento e navegação.

## 1. Sessões — `/sessoes`

- Reaproveitar `SessionsPage`, `useSessions`, `usePresets`, `useResource` e o cliente Axios com Bearer do Keycloak. A base `880e717` do Dashboard já tem caminhos para mock e API. Começar por validar o modo `VITE_DATA_SOURCE=api` e corrigir as lacunas encontradas. Preservar o seletor atual de fontes e manter demonstrações explicitamente identificadas e isoladas da API.
- Listar as sessões do professor autenticado por `GET /api/v1/sessions` com a paginação contratada. Carregar o seletor por `GET /api/v1/presets` e enviar um `preset_id` retornado por essa consulta real ao criar.
- Enviar título, turma, descrição opcional, horário-limite e preset por `POST /api/v1/sessions`. Interpretar o horário digitado no fuso local e enviar o instante em UTC. Exigir horário futuro e de até quatro horas no momento da criação (`011-Q-04`), com o backend como autoridade.
- Impedir envio repetido durante a criação. Exibir os erros de validação junto aos campos correspondentes, quando identificáveis, e preservar o preenchimento em caso de falha. Em caso de sucesso, destacar o código devolvido no `201` e recarregar a primeira página. Se a recarga falhar, manter a confirmação da sessão criada e oferecer nova tentativa apenas da consulta.
- Permitir abrir a Sala de espera pela sessão selecionada na etapa 2, usando seu ID real.

## 2. Presets e Sala de espera

### Presets — `/presets`

- Consultar catálogo em `GET /api/v1/catalog` e exibir os itens com suas características de reconhecimento. Listar presets via `GET /api/v1/presets`, mostrar autoria e exibir os presets retornados como de sistema, incluindo **Prova sem IA** e **Prova sem IA e sem comunicação**, com autor **Sistema**.
- Criar por `POST /api/v1/presets` com itens do catálogo e itens livres no formato do OpenAPI. Permitir usar um preset de outro professor como está.
- Ao editar, avisar antes da confirmação que a edição de preset de outro autor gera uma cópia. Usar `PUT /api/v1/presets/{id}` e o ID retornado pelo backend. A edição do próprio preset retorna `200`. A edição do preset de outro autor retorna `201` com a cópia e sua origem. O backend preserva as regras registradas nas sessões já criadas.
- Permitir criar ou editar um preset dentro da criação da sessão, reutilizando o formulário e preservando o preenchimento da sessão. Após o sucesso, atualizar os presets disponíveis e selecionar o ID devolvido, inclusive quando for uma cópia. Em caso de falha, manter o formulário e a seleção anterior.

### Sala de espera — `/sessoes/:id/espera`

- Consultar a sessão e suas participações via `GET /api/v1/sessions/{id}` e `GET /api/v1/sessions/{id}/participations`. Mostrar participante, computador, divergência de conta Windows, indicação de ingresso tardio e situação inicial disponível da conexão. Incluir programas, extensões do navegador e do VS Code, monitores, rede e proxy quando fornecidos.
- Professor dono aprova ou recusa pedidos pendentes por `POST /api/v1/participations/{id}/approve` e `POST /api/v1/participations/{id}/reject`. Após sucesso, atualizar a lista. Continuar aceitando decisões sobre pedidos tardios com a sessão em andamento. Bloquear cliques repetidos enquanto a ação está em curso. Em caso de conflito, informar e permitir atualizar a lista.
- Professor dono inicia uma sessão criada via `POST /api/v1/sessions/{id}/start`. Refletir o estado confirmado pela API e manter em destaque o código conhecido da criação ou da regeneração. O início e a consulta de detalhes não retornam o código em texto (`API-Q-12`). Se o código estiver indisponível após recarga, oferecer a geração explícita de um novo código pelo endpoint `POST /api/v1/sessions/{id}/code` quando permitida, avisando que o anterior será invalidado. Iniciar a sessão nunca regenera o código automaticamente.
- Na sala de espera e no Ao vivo, recuperar o código conhecido ao recarregar a mesma aba. O código fica associado à conta e à sessão no armazenamento da aba e só aparece para o professor dono quando `code_generated_at` corresponde ao valor salvo. O logout limpa os códigos armazenados.
- Reusar a proteção de rotas e o perfil atual. Exibir ações de condução somente ao professor dono conforme contrato, inclusive para quem acumula perfis. Tratar acesso negado, sessão inexistente, carregamento, lista vazia e erro com opção de nova tentativa onde fizer sentido. A autorização final é do backend.
- Usar atualização via REST após ações e prever atualização manual da lista para novos pedidos. SSE e a tela Ao vivo ficam na T26.

## 3. Troca de computador

A T54 expõe `Connection.awaiting_authorization` (`028-Q-10` / `028-Q-11`). Na Sala de espera, o professor dono autoriza apenas uma conexão que aguarda troca em uma participação aprovada, em sessões criadas ou em andamento. A ação usa `POST /api/v1/participations/{id}/connections/{connectionId}/authorize` com os IDs retornados pela API. Após sucesso, recarregar as participações e confirmar a permanência da participação original e o encerramento da conexão antiga. Em caso de conflito, oferecer atualização da sala. A ausência do indicador mantém a ação indisponível.

## Critérios de aceite

| Casos                   | Verificação                                                                                                                                                                                                                                                                |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CT-012, CT-013          | No Compose, professor autenticado consulta presets reais, cria sessão, vê o código e confirma a persistência após recarregar. Ausência de preset, horário inválido e horário acima do limite são tratados. Outra conta recebe a lista correspondente à própria identidade. |
| CT-008 a CT-011         | Catálogo e autoria visíveis. Preset aceita itens de catálogo e livres. É possível usar preset alheio. Editá-lo gera cópia com origem registrada e preserva o original.                                                                                                     |
| CT-075, CT-076          | Criação ou edição de preset no formulário de sessão associa o ID correto e preserva os demais campos.                                                                                                                                                                      |
| CT-026 a CT-029, CT-078 | Um participante solicita ingresso pelo Swagger. Professor confere ambiente inicial e divergência, aprova e recusa pedidos e consegue decidir sobre um ingresso tardio.                                                                                                     |
| CT-016                  | Professor inicia a sessão e a API confirma `in_progress`. Código conhecido fica destacado. Ao entrar sem ter o código, o professor consegue gerar outro explicitamente, quando permitido.                                                                                  |
| CT-092 e T54            | Coordenador sem vínculo de dono não conduz sessão alheia. Após a T54, validar troca real no Compose e autorização restrita ao dono.                                                                                                                                        |

Executar `npm run build`, `npm run lint`, `npm run format:check` e `npm test`. Cobrir mudanças críticas no Vitest e conferir a interface no navegador. A conclusão da issue exige validação com o Compose real, registro dos casos executados para a T42, CI verde e revisão do PR para `develop`. Registrar separadamente qualquer etapa pendente.
