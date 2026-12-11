# ARGOS Dashboard · Correções finais de interface

## Escopo e referências

O pedido de correções finais delimita a entrega. As issues [#10][issue-10],
[#11][issue-11], [#12][issue-12] e [#14][issue-14] e as SPECs 010, 011, 012 e 014
descrevem os fluxos existentes. Usar o protótipo local `docs/ARGOS · Dashboard v2.html`
e os componentes do Dashboard para manter a composição e os estilos. A base é a
`develop` em `b66fa07`, com a documentação central do `argos-infra` em `356067d`.
Aplicam-se RF-20, CT-026, CT-078, PT-PD-14 e 011-Q-04.

## Plano

1. Limitar o painel de detalhes compartilhado à altura disponível. Permitir rolagem
   interna com foco visível e quebra de rótulos e dados longos. Manter a descrição e
   os campos estruturados completos. Preservar a abertura do print e a ação de análise.
2. Substituir a listagem da situação inicial no card por **Ver situação inicial**.
   Mostrar os dados da conexão por categoria em um diálogo com cabeçalho acessível,
   rolagem e retorno do foco. Manter identidade, estados, divergências e ações no card.
3. Adotar o mesmo campo de horário em Nova sessão e Ao vivo. Permitir digitar `HH:mm`,
   selecionar hora e minuto e limpar o valor. Validar a sintaxe antes da conversão.
   Interpretar a hora na data local do envio, aplicar a janela atual de quatro horas
   e serializar o instante em UTC com os payloads existentes.
4. Exercitar os fluxos no Vitest e no Chromium em 1440 × 900, 1366 × 768 e 390 × 844.
   Conferir os intervalos da T41 e testar a integração quando a pilha real estiver disponível.

## Critérios de aceite

- [x] Ao vivo e Histórico exibem registros extensos completos sem alargar as colunas.
- [x] O painel rola pelo teclado e mantém disponíveis o print e a análise do alerta.
- [x] Listas extensas ficam no diálogo adequado à conexão, com rolagem e retorno do foco.
- [x] Aprovação, recusa, ingresso tardio e troca de computador preservam as regras existentes.
- [x] O horário aceita seleção e digitação, cancelamento e limpeza pelo teclado.
- [x] Sintaxe, limites, dia local e formato UTC são verificados nos fluxos de horário.
- [x] Verificação visual nas três dimensões solicitadas e execução das verificações do repositório.
- [ ] Validação dos fluxos contra a API real.

## Verificação em 11/12/2026

- Vitest passou em 241 testes de 12 arquivos. A regressão cobre a situação inicial com
  200 programas, aprovação e recusa, dados extensos e estruturados, validação de horário,
  virada do dia e payloads UTC. Build, lint e `git diff --check` passaram. O build emitiu
  um aviso de tamanho do bundle JavaScript.
- O Prettier passou no código e na documentação com os artefatos locais da T53 excluídos.
  `npm run format:check` sem filtros apontou sete arquivos gerados em `dist-e2e/` e
  `e2e-results/`, preservados ao trocar de branch.
- O Chromium passou nos 13 cenários Playwright locais, com respostas de demonstração,
  em 1440 × 900, 1366 × 768 e 390 × 844. Foram verificados os dois painéis de evento,
  a abertura do print, a análise do alerta, o modal com 220 programas, a aprovação e a
  recusa, a seleção por teclado e os payloads de criação e edição. O protótipo HTML foi
  aberto para comparar a composição e a paleta. As capturas estão em
  `.dashboard-final-polish.local/evidencias/index.html`.
- Os nove intervalos de linha deslocados da configuração do Stryker foram realinhados
  e comparados com o código da base para preservar o escopo da T41.
- A suíte da T53 está na branch `feature/t53-playwright`. A execução com Keycloak
  real e a validação contra a pilha ARGOS ficaram pendentes porque o daemon Docker
  local estava indisponível.

## Arquivos alterados

| Área               | Arquivos                                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Detalhes do evento | `LiveActivity.tsx`, `LiveSessionPage.css`, `eventData.ts`                                                                      |
| Situação inicial   | `ConnectionDetails.tsx`, `SessionWorkflow.css`                                                                                 |
| Horário            | `TimeField.tsx`, `InterfaceIcon.tsx`, `NewSessionForm.tsx`, `LiveSessionPage.tsx`, `sessions.ts`                               |
| Regressão          | `LiveActivity.test.tsx`, `eventData.test.ts`, `SessionsPage.test.tsx`, `WaitingRoomPage.test.tsx`, `src/routes/index.test.tsx` |
| Escopo de mutação  | `stryker.config.json`                                                                                                          |
| Aceite             | `docs/specs/correcoes-finais-interface.md`                                                                                     |

[issue-10]: https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/10
[issue-11]: https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/11
[issue-12]: https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/12
[issue-14]: https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/14
