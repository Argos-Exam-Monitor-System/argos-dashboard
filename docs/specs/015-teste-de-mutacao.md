# SPEC 015 — Teste de mutação do Dashboard

## 1. Identificação e objetivo

A T41-dashboard ([issue #15](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/15))
depende do CI da T40-dashboard ([issue #13](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/13)).
A entrega mede e fortalece, com StrykerJS e Vitest, os testes das permissões por papel e dos estados
das sessões e participações. Os relatórios inicial e final são evidências para a T42.

## 2. Referências

- [Documentação central do ARGOS na revisão consultada](https://github.com/Argos-Exam-Monitor-System/argos-infra/tree/e7e9dd23caf88ccf8c892522d9da5f57a0e2836d/docs/project),
  em especial o registro de decisões, o contrato de identidade, RN-11, RN-12, RF-44 a RF-46 e o Plano de Testes.
- SPECs [002](002-login-keycloak.md), [010](010-papeis-e-sessoes.md),
  [011](011-integrar-sessoes-e-preparar-presets-e-espera.md), [012](012-sessao-ao-vivo.md) e
  [014](014-relatorios-historico-coordenacao.md).
- [Correção da seleção de testes no Vitest 5](https://github.com/stryker-mutator/stryker-js/pull/6214).

## 3. Escopo de mutação

Os arquivos e intervalos oficiais estão em `stryker.config.json`. Os intervalos selecionam as
decisões listadas abaixo no código da revisão de base. Mudanças nesses intervalos exigem nova linha
de base para uma comparação oficial.

| Regras                                                                         | Arquivos e trechos selecionados                                                                                                                                                        |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Papéis, rotas protegidas, destino inicial, entrada e retorno após autenticação | `routes/dashboard.ts`, `RequireSession.tsx`, decisões de `SessionFeedback.tsx` e trechos de `features/auth/session.ts` ligados a status, retorno e token                               |
| Propriedade e habilitação de operações                                         | `services/useSessionAccess.ts`, `getOwnTeacherId` em `services/sessions.ts` e trechos de `WaitingRoomPage.tsx`, `LiveSessionPage.tsx` e `HistorySessionPage.tsx`                       |
| Estados da sessão e da participação                                            | Decisões por estado nas páginas de sessão, `SessionList.tsx`, `ParticipationList.tsx`, `currentConnection`, `participantState`, `pendingSwitch` e tratamento de mudanças no `watch.ts` |
| Alertas e evidências associados ao estado ao vivo                              | Classificação, evidência e revisão em `features/live/model.ts`, conciliação de REST/SSE em `watch.ts` e condições de revisão e abertura de evidência em `LiveActivity.tsx`             |
| Acesso ao pedido de relatórios                                                 | Consulta institucional e apresentação condicionada ao carregamento autorizado em `ReportsPage.tsx`                                                                                     |

A mutação cobre código do Dashboard. Layout, estilos, dados de demonstração, mocks, suítes, geração
e download de PDF e validação integrada pertencem às verificações próprias. O executor mantém a
suíte completa disponível. Playwright pertence à T53.

## 4. Comportamento e decisões de autorização

- Professor consulta e conduz sessões próprias conforme seu estado. Participante e conta sem
  papel autorizado recebem acesso negado. Coordenação e auditoria exigem papel de coordenador.
- Em sessão alheia, o coordenador consulta, sem condução nem revisão de alerta (CT-067, CT-092,
  CT-093, CT-111). O professor recebe acesso negado (CT-069).
- Coordenador pode pedir relatório geral ou individual de qualquer sessão e professor pode pedir
  os das próprias sessões, em qualquer estado (CT-085, RF-45, RF-46, `022-Q-01`/`022-Q-02`).
- O coordenador dono pode autorizar uma troca elegível de computador em sessão criada ou em
  andamento e marcar alertas como analisados, inclusive após a finalização. A confirmação de
  10/12/2026 ratifica a matriz de autorização documentada na [SPEC 014](014-relatorios-historico-coordenacao.md).
  A recusa ao coordenador citada nas decisões centrais `028-Q-03` e `018-Q-04`/`018-Q-11`
  aplica-se à sessão alheia (CT-092 e CT-093). Essa interpretação fica registrada aqui para
  conciliação futura do texto central.
- Em modo API, o Dashboard verifica a propriedade da sessão. A prévia Ao vivo usa a regra
  própria de `canConduct()` para o perfil de demonstração e fica fora do escopo oficial.
- Cobrir criada, em andamento e finalizada, participação pendente, aprovada, recusada e encerrada,
  conexão ativa e desconectada, saída voluntária e reingresso. Rotas e chamadas ficam condicionadas
  ao estado confirmado. Dados e serviços são simulados nas suítes do Dashboard.

## 5. Metodologia e aceite

1. Registrar build, lint, formatação, testes e cobertura V8 antes da configuração.
2. Fixar Core e executor Vitest na versão 10.1.1. Reutilizar a configuração do Vitest e
   comprovar instalação por `npm ci`, execução sem mutantes ativos e eliminação de um mutante
   conhecido por um teste existente. Verificar no JSON que testes selecionados foram executados.
3. Medir e arquivar HTML e JSON antes de fortalecer a suíte. Tratar como anomalia um mutante
   sobrevivente com testes associados e nenhuma execução registrável.
4. Melhorar asserções sobre navegação, controles, estados exibidos e chamadas feitas ou recusadas.
   Usar fixtures sintéticas determinísticas. A leitura dos sobreviventes orienta quais testes incluir.
5. Repetir a medição com os mesmos arquivos, intervalos e versões, sem reaproveitar resultados
   incrementais. Registrar escores, diferença em pontos percentuais e contagens por classificação,
   com justificativas para sobreviventes relevantes e limitações. O escore é informativo.
6. Repetir as verificações convencionais. O workflow sob demanda publica HTML e JSON, e o
   [resumo versionado](../quality/mutation/README.md) identifica revisão, ambiente, comandos,
   resultados e localização dos relatórios para a T42. Revisão e integração seguem a issue #15.
