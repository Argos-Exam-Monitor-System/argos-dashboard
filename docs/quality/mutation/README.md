# Teste de mutação do Dashboard · T41

A [SPEC 015](../../specs/015-teste-de-mutacao.md) descreve o escopo e os critérios. A base é a
revisão `635c2c0` de `develop`. As medições exercitam as regras do Dashboard com identidade,
HTTP e SSE simulados. Os resultados se aplicam aos testes do frontend.

## Ambiente e reprodução

- Windows x64, Node.js 24.14.1 e npm 11.11.0.
- StrykerJS Core e Vitest Runner 10.1.1, Vitest e cobertura V8 5.1.0, TypeScript 6.0.3, Vite 8.3.8
  e jsdom 29.1.1.
- Vitest com `vite.config.ts`, jsdom, o setup do Dashboard e seleção de testes por cobertura.
  Stryker com quatro workers e cache incremental desativado.
- O escopo de arquivos e intervalos está em [stryker.config.json](../../../stryker.config.json).

```sh
npm ci
npm run build
npm run lint
npm run format:check
npm test
npm test -- --coverage
npm run test:mutation -- --dryRunOnly
npm run test:mutation -- --mutate 'src/routes/dashboard.ts:51-51'
npm run test:mutation
```

Cada execução de mutação grava `index.html` e `report.json` em `reports/mutation/run/`. Copie
os dois arquivos da primeira execução oficial antes de executar o mesmo comando com os testes
reforçados.

Para reproduzir a medição inicial, use as suítes da revisão `635c2c0` com a configuração e o
lockfile da T41. Para a medição final, use também os testes atualizados pela T41. O inventário
compara arquivo, posição, operador e substituição de cada mutante.

## Linha de base convencional

| Verificação             | Resultado na base                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| Build                   | Passou. Vite emitiu um aviso sobre um bundle acima de 500 kB.                            |
| Lint                    | Passou.                                                                                  |
| Formatação              | O Prettier apontou apenas o rascunho local não rastreado `docs/015-teste-de-mutacao.md`. |
| Vitest                  | 85 testes aprovados em 8 arquivos.                                                       |
| Vitest com cobertura V8 | 85 aprovados. Instruções 70,29%, branches 60,99%, funções 69,48% e linhas 72,92%.        |

## Validação do executor

`npm ci` instalou as versões do lockfile. O Stryker executou os 85 testes da linha de base sem
mutante ativo. Na execução focada em `canAccess`, os oito mutantes foram eliminados. Os registros
`killedBy` apontam para o CT-012 de navegação e `testsCompleted` registra uma ou duas execuções
por mutante. O JSON desse controle fica em `reports/mutation/smoke/report.json`.

O Windows bloqueou `taskkill /T /F` no encerramento dos workers dentro da sandbox. A validação
acima foi repetida com permissão para encerrar os processos do Stryker.

## Medição inicial

O Stryker instrumentou 16 arquivos e gerou 1.063 mutantes. A primeira medição levou 14 min 24 s
e registrou 47,98% de escore, com 509 eliminados, 354 sobreviventes, 199 sem cobertura, um
timeout e zero erros. Nenhum sobrevivente com testes associados registrou zero testes executados.

As maiores lacunas estavam nos controles ao vivo, na revisão de alerta no Histórico e na
comparação da propriedade pelo `teacher.id`. Exemplos da medição inicial incluem liberar as
ações ao substituir a comparação de propriedade por `true`, esconder as ações ao usar `false`
e ignorar a decisão de estado ao finalizar a sessão.

## Testes fortalecidos

- Professor dono consegue conduzir a sessão ao vivo e revisar alertas no Histórico com um
  `sub` diferente do `teacher.id`. Coordenador em sessão alheia acompanha ao vivo, sem acesso às
  ações de condução ou de revisão. O encerramento requer confirmação, envia uma requisição e abre
  a opção de Histórico quando a API reporta o estado finalizado.
- Professor recebe recusa ao abrir o formulário de relatório de sessão alheia. Coordenador pode
  pedir o PDF individual de sessão alheia criada ou em andamento, com o ID da participação.
- A Sala de espera oferece o atalho para Ao vivo após iniciar, retira os controles de início e
  cancelamento e reflete a recusa de um ingresso pendente.
- Casos tabelados exercitam os estados da participação por estado da sessão, as conexões
  fechadas e pendentes, os estados de evidência e a interrupção da observação após 401, 403 ou 404. Registro comum e registro com divergência de classificação exercitam notificações distintas.
- Claims e token ficam indisponíveis depois de sair ou quando a sessão expira.

## Resultado final

A segunda medição levou 15 min 44 s. Os relatórios têm os mesmos 1.063 mutantes em 16 arquivos,
identificados por arquivo, posição, operador e substituição. Em ambas as rodadas, todos os
sobreviventes com testes associados registraram pelo menos um teste executado.

| Métrica           | Inicial |  Final |
| ----------------- | ------: | -----: |
| Escore de mutação |  47,98% | 60,68% |
| Eliminados        |     509 |    644 |
| Sobreviventes     |     354 |    336 |
| Sem cobertura     |     199 |     82 |
| Timeouts          |       1 |      1 |
| Erros             |       0 |      0 |

O escore aumentou **12,70 pontos percentuais**. Foram eliminados 95 mutantes que já tinham
cobertura e sobreviviam, além de 40 que estavam sem cobertura. Outros 77 passaram a ser
exercitados e sobreviveram. Nenhum mutante antes eliminado voltou a sobreviver. O único timeout
nas duas rodadas é o mutante em `watch.ts:109` que força novas recargas e atinge o limite de
ativações do Stryker. O cálculo do escore conta o timeout como detectado.

### Resultados por arquivo

As contagens seguem a ordem **eliminados / sobreviventes / sem cobertura / timeouts / erros**.
Os caminhos são relativos a `src/`.

| Arquivo                                      | Escore inicial | Contagens iniciais | Escore final | Contagens finais |
| -------------------------------------------- | -------------: | -----------------: | -----------: | ---------------: |
| `components/organisms/LiveActivity.tsx`      |         53,33% |        16/14/0/0/0 |       73,33% |       22/8/0/0/0 |
| `components/organisms/ParticipationList.tsx` |         52,94% |        18/14/2/0/0 |       73,53% |       25/9/0/0/0 |
| `components/organisms/SessionList.tsx`       |         40,00% |        14/21/0/0/0 |       40,00% |      14/21/0/0/0 |
| `features/auth/session.ts`                   |         59,70% |       80/40/14/0/0 |       67,16% |      90/36/8/0/0 |
| `features/live/model.ts`                     |         68,42% |        91/35/7/0/0 |       85,71% |     114/19/0/0/0 |
| `features/live/watch.ts`                     |         45,95% |       67/43/37/1/0 |       52,70% |     77/36/34/1/0 |
| `pages/HistorySessionPage.tsx`               |         16,33% |         8/1/40/0/0 |       44,90% |      22/22/5/0/0 |
| `pages/LiveSessionPage.tsx`                  |          7,43% |       13/71/91/0/0 |       26,29% |    46/100/29/0/0 |
| `pages/ReportsPage.tsx`                      |         57,14% |          8/4/2/0/0 |       71,43% |       10/3/1/0/0 |
| `pages/WaitingRoomPage.tsx`                  |         63,25% |       105/60/1/0/0 |       66,87% |     111/55/0/0/0 |
| `routes/RequireSession.tsx`                  |         88,89% |         24/3/0/0/0 |       88,89% |       24/3/0/0/0 |
| `routes/SessionFeedback.tsx`                 |         75,61% |         31/9/1/0/0 |       75,61% |       31/9/1/0/0 |
| `routes/dashboard.ts`                        |         82,35% |         14/2/1/0/0 |       82,35% |       14/2/1/0/0 |
| `services/participations.ts`                 |         50,00% |        11/11/0/0/0 |      100,00% |       22/0/0/0/0 |
| `services/sessions.ts`                       |         50,00% |          2/2/0/0/0 |       50,00% |        2/2/0/0/0 |
| `services/useSessionAccess.ts`               |         20,59% |         7/24/3/0/0 |       58,82% |      20/11/3/0/0 |

### Sobreviventes e limitações

- No Ao vivo, inverter a comparação de propriedade ou exibir controles também ao coordenador
  de sessão alheia passou a falhar nos testes. As ações específicas de troca de computador e
  regeneração do código ainda têm lacunas. Por exemplo, remover o ramo que limpa um código
  conhecido após o encerramento sobreviveu, pois a fixture encerra a sessão sem código em memória.
- Remover a condição `action.kind === 'review' && !canReview` em `LiveSessionPage.tsx:283`
  preserva o resultado do guard atual. `canReview` é igual a `conductor`, e `!conductor` já
  bloqueia a ação antes dessa condição. A equivalência se aplica a essa substituição específica.
- A distinção entre saída e encerramento é testada no modelo, inclusive após reingresso. O ramo
  do SSE que grava uma saída voluntária e a notificação de código trocado em outra aba continuam
  sem cobertura direta em `watch.ts:132` e `watch.ts:138`.
- O rótulo de evidência recebida com atraso passou a ser verificado no modelo. O botão de abertura
  dessa evidência em `LiveActivity.tsx:251` ainda admite a perda do ramo `received_late`.
- Em 10/12/2026 foi confirmado que o coordenador dono pode autorizar troca de computador e
  marcar alertas como analisados. A SPEC 015 registra a regra por propriedade e estado. Os
  testes complementares usam transporte simulado e preservam o cenário de consulta em sessão
  alheia. Os escores acima correspondem às duas rodadas arquivadas, anteriores a essa confirmação.

## Regressão convencional da medição arquivada

| Verificação             | Resultado final                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build                   | Passou, com o mesmo aviso de bundle acima de 500 kB.                                                                                              |
| Lint                    | Passou.                                                                                                                                           |
| Formatação              | Na rodada arquivada, o comando global apontou apenas o rascunho local duplicado. A SPEC consolidada está em `docs/specs/015-teste-de-mutacao.md`. |
| Vitest                  | 104 testes aprovados em 8 arquivos, 19 a mais que na base.                                                                                        |
| Vitest com cobertura V8 | 104 aprovados. Instruções 74,50%, branches 66,03%, funções 73,80% e linhas 77,16%.                                                                |

## Validação complementar em 10/12/2026

Os testes de rota confirmaram a marcação do alerta pelo coordenador dono no Histórico e a
autorização da troca na Sala de espera. Em sessão alheia, a troca permanece disponível
para consulta, sem botão de autorização. Build, lint, formatação e 107 testes em oito suítes
passaram com a SPEC consolidada.

## Evidências para a T42

As pastas locais ignoradas pelo Git `reports/mutation/initial/` e `reports/mutation/final/`
guardam o HTML, o JSON e a saída do terminal de cada medição. O workflow
[Dashboard Mutation](../../../.github/workflows/dashboard-mutation.yml) publica o HTML e o JSON
como artefato por execução, com retenção de 30 dias. O GitHub disponibiliza o disparo manual
quando o workflow está na branch padrão. O workflow de qualidade da T40 continua responsável
pelo CI convencional.
[Execução manual no GitHub Actions](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)

O PDF local `reports/mutation/relatorio-t41-dashboard.pdf` reúne a comparação por arquivo,
a regra confirmada e os caminhos das evidências detalhadas.
