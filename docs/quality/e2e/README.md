# Testes E2E do Dashboard · T53

Registro de execução para a T42 — Relatórios de Teste do ARGOS. A suíte verifica, no Chromium, o
fluxo do professor da criação da sessão ao histórico e ao download dos relatórios. O Dashboard
usa um build de produção com dados simulados e autentica por OIDC real em um Keycloak isolado.
O escopo, os critérios de aceite e as decisões técnicas estão na [SPEC 017](../../specs/017-playwright-no-fluxo-professor.md).

## Ambiente e reprodução

- A validação ocorreu em 10/12/2026 no Windows, via PowerShell, na árvore de trabalho de
  `feature/t53-playwright` sobre `develop` em `69b1c3d`. A implementação foi registrada no commit
  local `c7ecc4a`.
- Node.js 24.14.1, npm 11.11.0, Vite 8.3.8, Playwright Test 1.66.0 e Chromium 160.0.8195.19.
- Docker 29.7.2 e Keycloak 26.8.2 com o realm isolado `argos-e2e`. Os PDFs sintéticos foram
  gerados e validados com `pdf-lib` 1.17.1.
- A suíte usou um worker, zero retries, contas fictícias e um contexto novo por cenário.

Com o Docker disponível, execute os comandos na raiz do repositório. O preview e o Keycloak
precisam das portas locais `41753` e `41853`, respectivamente.

```powershell
npm.cmd ci
npx.cmd playwright install chromium
npx.cmd playwright test
npx.cmd playwright test --repeat-each=3 --retries=0
node e2e/check-publication.ts
```

Na validação registrada, o Vite local mantinha um binário aberto na raiz. A instalação limpa
foi concluída em um diretório isolado com o mesmo lockfile. A SPEC 017 registra esse procedimento
e os comandos complementares de build, lint, formatação, Vitest e Stryker.

## Resultados por cenário

Os cinco cenários passaram na confirmação final. A rastreabilidade indica o recorte exercitado
pela suíte no [Plano de Testes v5.6](https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/356067d/docs/project/testes/plano-de-testes.md).

| Cenário | Comportamento observado                                                                                                                                                                                                                                                                                               | Rastreabilidade                                                                                    | Resultado |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------- |
| E2E-001 | Professor autenticou, criou e iniciou a sessão após aprovar a participação. O alerta apareceu com destaque e acionamento do som. O print e a revisão permaneceram no histórico da sessão encerrada. Os PDFs geral e individual foram baixados e conferidos pela estrutura dos arquivos e pelos metadados dos pedidos. | CT-001, CT-012, CT-016, CT-018, CT-026, CT-027 e CT-059 a CT-066, no recorte descrito na SPEC 017. | Aprovado  |
| E2E-002 | O acesso direto a Relatórios sem sessão abriu o login com PKCE e deixou o conteúdo protegido indisponível.                                                                                                                                                                                                            | CT-002, ausência de autenticação.                                                                  | Aprovado  |
| E2E-003 | O login como participante exibiu **Acesso negado** e manteve indisponíveis as ações de professor.                                                                                                                                                                                                                     | CT-091, recusa na interface.                                                                       | Aprovado  |
| E2E-004 | A tentativa sem horário-limite e preset exibiu os erros dos campos e impediu a criação.                                                                                                                                                                                                                               | CT-013, validação na interface.                                                                    | Aprovado  |
| E2E-005 | Sair encerrou o SSO e uma nova aba do mesmo contexto voltou a exigir login.                                                                                                                                                                                                                                           | [SPEC 002](../../specs/002-login-keycloak.md), logout e proteção subsequente.                      | Aprovado  |

## Repetições e falha controlada

| Repetição             | Aprovados | Falhas |
| --------------------- | --------: | -----: |
| 1                     |         5 |      0 |
| 2                     |         5 |      0 |
| 3                     |         5 |      0 |
| **Total sem retries** |    **15** |  **0** |

A falha deliberada após os downloads do E2E-001 retornou código 1. O HTML identificou a etapa da
falha, o screenshot e o trace passaram pela auditoria de publicação, e o contêiner foi removido.
Para repetir a checagem, introduza temporariamente uma falha ao fim da jornada autenticada,
execute `npx.cmd playwright test --grep E2E-001` e confira o código de saída, a auditoria e a
limpeza. A instrumentação usada na validação foi retirada da suíte.

## Evidências para a T42

Os caminhos são relativos à raiz do Dashboard e estão ignorados pelo Git.

| Evidência local                                                                       | Caminho                                       |
| ------------------------------------------------------------------------------------- | --------------------------------------------- |
| Confirmação local mais recente dos cinco cenários                                     | `e2e-results/publication/index.html`          |
| Resultados das três repetições                                                        | `.t53-validation.local/repeticoes/index.html` |
| Falha controlada, captura da tela e trace auditado                                    | `.t53-validation.local/falha/`                |
| Capturas da Sala de espera, Ao vivo, Histórico e Relatórios em 1440 × 900 e 390 × 844 | `.t53-validation.local/`                      |

O ZIP da falha pode ser aberto com
`npx.cmd playwright show-trace .t53-validation.local/falha/1-trace.zip`. O trace inspecionado tinha
a entrada de rede vazia. A captura ocorreu após a autenticação, com os campos de entrada mascarados.

## Limitações e situação do CI

- O Keycloak local comprova o fluxo OIDC e os papéis da suíte. SUAP institucional, autorização
  HTTP da API de negócio e entrega de SSE pela rede ficam nos ensaios integrados.
- O mock apresenta os estados e alertas exercitados pela jornada e usa uma evidência sintética.
  O teste de som verifica o acionamento do áudio no navegador. O fluxo de relatórios cobre o
  caminho até **Pronto** e o download dos arquivos sintéticos. Captura pelo cliente, persistência
  e geração real de PDFs ficam fora dessa validação.
- O job `quality` do [Dashboard CI](../../../.github/workflows/ci.yml) está configurado para rodar
  o Playwright e publicar somente o conjunto auditado em `dashboard-playwright`, com retenção de
  sete dias em **Actions → Dashboard CI → execução → Artifacts**.

Em 11/12/2026, a [segunda tentativa do CI no PR #56](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/actions/runs/48714202102/attempts/2)
registrou quatro cenários aprovados e uma falha em E2E-001 na revisão de integração `ce68ba1`.
A auditoria e o upload de `dashboard-playwright` foram concluídos. O trace mostra que o teste
esperou pelo botão **Ampliar print**, mas a revisão de integração já usava **Ampliar captura de tela**
como nome acessível. O seletor foi ajustado para reconhecer os dois rótulos no painel de detalhes
do evento.

Após integrar `develop` em `8b2db6b`, o commit `398afab` passou localmente no build, lint,
formatação, nos 250 testes Vitest com cobertura, nos cinco cenários Playwright e no dry run do
Stryker. O [Dashboard CI da correção](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/actions/runs/48775144845)
também aprovou os cinco cenários, confirmou a limpeza do ambiente e publicou o relatório auditado
em `dashboard-playwright`.
