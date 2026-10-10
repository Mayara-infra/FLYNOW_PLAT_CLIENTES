-- =============================================================================
-- FLYNOW GESTÃO — Fase 4, parte 88: "Arquivar" um orçamento (mesmo princípio
-- de Produtos, ver sql/042)
-- -----------------------------------------------------------------------------
-- Pedido da Mayara: "...tambem a opção de excluir os orçamento mesmo que ja
-- aprovado, ou editar e aqruivar". Excluir e editar o cabeçalho já não
-- dependem de coluna nova (só mudou a trava em js/store.js) — arquivar, sim:
-- precisa de um jeito de "tirar da lista principal sem apagar nada", pro
-- orçamento já aprovado (virou venda de verdade — nunca deve sumir de vez)
-- sair da frente sem perder o documento nem o vínculo com a venda gerada.
--
-- Simples alter de coluna, sem view nenhuma envolvida (sem o risco de coluna
-- no meio da lista que já pegou as entregas #74/#75).
-- =============================================================================

alter table public.orcamentos
  add column if not exists arquivado boolean not null default false;

comment on column public.orcamentos.arquivado is
  'Fase 4, parte 88 — orçamento "aposentado": some da lista principal de Vendas, mas continua existindo inteiro (inclusive se já aprovado e com venda gerada). Ver Store.arquivarOrcamento/desarquivarOrcamento.';
