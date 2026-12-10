# SPEC — Dados do evento na linha do tempo e no detalhe

## 1. Identificação e objetivo

- Repositório: `argos-dashboard`.
- Tipo: correção de defeito (bugfix).
- Branch: `fix/dados-do-evento`.
- Relação: SPEC 012 (Ao vivo), SPEC 014 (Histórico e Coordenação), [correção dos rótulos](spec-correcao-tipos-eventos.md), RF-27, RF-42.
- Dependências: contrato vigente de eventos e integridade; nenhuma alteração em outro repositório.

Mostrar ao professor e à coordenação o conteúdo de `data` de cada evento: a URL acessada, o ajuste do relógio, o `extension_id`, o caminho do processo e os demais campos do contrato. Os valores e a classificação recebidos da API não mudam.

## 2. Contexto

Na sessão "UI E2E ca525" (`/sessoes/3f4d3db9-10d2-4ef5-b1f8-9c840a318c95/ao-vivo`), o evento `browser_url_changed` com o item "ChatGPT" mostrava só o item da blacklist, e a URL enviada (`https://chatgpt.com/c/abc-UI`) não aparecia. Um acesso a site comum, registrado como informativo, aparecia sem texto.

Causa: em `LiveActivity.tsx`, a descrição usava só `data.description`, `data.name` ou `data.window_title`, com o item da blacklist como alternativa. Nenhum componente lia `data.url` nem os outros campos.

Fontes consultadas em 10/12/2026: `argos-infra` `d021f4a` ([eventos e integridade](https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/contratos/eventos-e-integridade.md), `lgpd.md` e `testes/nfr-04-minimizacao.md`) e `argos-dashboard` `22114b1`. O Serviço de Relatórios já lista todos os campos de `data` no PDF individual, com os rótulos "Endereço", "Caminho" e "Linha de comando" (`IndividualReportRenderer.detailLabel`); esta correção usa os mesmos termos.

O inventário de LGPD dá leitura dos eventos ao professor responsável e à coordenação. A divergência do NFR-04, que trata da gravação de URLs fora da blacklist, é do cliente e da retenção. A tela não amplia o acesso: mostra o que a API já entrega a esses perfis.

## 3. Comportamento esperado

- **Linha do tempo.** Depois do nome do participante, mostrar o item da blacklist, quando houver, e o dado principal do tipo, sem repetir o mesmo texto:
  - URL (`browser_url_changed`);
  - nome ou `extension_id` (extensões);
  - "Relógio adiantado/atrasado …" ou "Fuso de … para …" (`clock_changed`);
  - quantidade de monitores (`monitor_connected`);
  - unidade (`removable_storage_connected`);
  - nos demais tipos, `name`, `window_title` ou `url`.

  `data.description`, quando existe, continua tendo preferência. Cada parte é cortada em 120 caracteres com reticências.

- **Detalhe.** Acrescentar "Item da blacklist" e uma linha por campo de `data`, em ordem estável e com rótulos em português. Os valores conhecidos recebem formato:
  - navegador, origem da instalação, ligação e tipo da unidade ou da alteração viram texto legível;
  - `shift_seconds` vira "adiantado 5 min";
  - os deslocamentos de fuso viram `UTC−03:00`;
  - `last_seen_at` vira data e hora;
  - booleanos viram Sim/Não.

  A URL e o caminho aparecem inteiros. `description` e o `reason` de `event_chain_broken` já têm lugar próprio e não se repetem.

- **Campo desconhecido.** Aparece com a chave técnica em `code` e o valor em texto (objetos em JSON). Valor fora do formato esperado é mostrado como veio.
- Todo valor externo é texto: nada vira link nem HTML.
- O comportamento vale para Ao vivo e Histórico, pelo REST e pelo SSE, porque o componente é compartilhado.
- Ficam como estão: filtros, ordenação, classificação, sons, evidência, revisão, permissões e layout.

## 4. Critérios de aceite

- [x] CA-01 — O alerta de URL mostra o item e a URL na linha do tempo, e "Item da blacklist" e "Endereço" no detalhe. A URL não vira link.
- [x] CA-02 — O acesso informativo a um site comum mostra a URL na linha do tempo e no detalhe.
- [x] CA-03 — O ajuste do relógio, a troca de fuso, o `extension_id` e o caminho do processo aparecem no detalhe com rótulo em português.
- [x] CA-04 — Campos desconhecidos e valores fora do formato não quebram a tela e ficam visíveis como texto.
- [x] CA-05 — `npm run build`, `npm run lint`, `npm run format:check` e `npm test` passam.
- [ ] CA-06 — Conferência no navegador da sessão "UI E2E ca525" e da largura de 390 px.

## 5. Registro da execução em 10/12/2026

- Arquivos:
  - `src/features/live/eventData.ts` (novo): resumo e campos do detalhe;
  - `LiveActivity.tsx`: usa as duas funções;
  - `mock.ts`: acesso informativo a URL e alerta de relógio com print, conforme o contrato;
  - testes em `eventData.test.ts` (novo), `LiveActivity.test.tsx` e `watch.test.ts`. O teste dos estados de evidência passou a exigir alerta do cliente, e não só `process_started`, porque o alerta de relógio também tem print.
- Testes direcionados: 52 casos em 3 arquivos, aprovados. `npm test`: 213 casos aprovados. `npm run lint`, `npm run format:check` e `npm run build` aprovados.
- Pendente: o CA-06, a conferência visual com a API real. Ela exige login no Keycloak, que não foi feito nesta execução.

## 6. Fora do escopo

Minimização das URLs gravadas (NFR-04), mudanças na API, no cliente ou no relatório, tradução de textos livres e redesign do painel.
