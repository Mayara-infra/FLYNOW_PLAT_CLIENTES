-- =============================================================================
-- FLYNOW GESTÃO — Fase 4, parte 83: "Arquivar produto"
-- -----------------------------------------------------------------------------
-- Pedido da Mayara: produtos já vendidos não podem ser excluídos (o sistema
-- bloqueia de propósito, pra não perder o histórico de vendas/relatórios —
-- ver Store.removeFicha), mas isso deixava produtos descontinuados
-- acumulando pra sempre nas listas de Produtos e Catálogo. "Arquivar" tira
-- o produto das listas ativas sem apagar nada: a ficha continua existindo
-- inteira (histórico de vendas, relatórios, Dashboard, Análise — tudo
-- intacto), só passa a ficar de fora das telas do dia a dia.
--
-- Simples alter de coluna, sem view nenhuma envolvida (sem o risco de
-- coluna no meio da lista que já pegou as entregas #74/#75).
-- =============================================================================

alter table public.fichas_tecnicas
  add column if not exists arquivado boolean not null default false;

comment on column public.fichas_tecnicas.arquivado is
  'Produto "aposentado" (Fase 4, parte 83): some das listas ativas de Produtos e Catálogo (e da vitrine pública), mas mantém todo o histórico de vendas/estoque intacto. Ver Store.arquivarFicha/desarquivarFicha.';
