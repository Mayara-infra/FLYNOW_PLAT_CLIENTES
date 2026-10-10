-- =============================================================================
-- FLYNOW GESTÃO — Fase 4, parte 90: "Arquivar" uma compra no cartão depois de
-- finalizada (mesmo princípio de Produtos/Orçamentos, ver sql/042 e sql/046)
-- -----------------------------------------------------------------------------
-- Pedido da Mayara: "...colocar um sinal de finalizado e a opção de arquivar
-- depois de finalizado". O "sinal de finalizado" é calculado na hora (não
-- precisa de coluna — ver Calc.parcelasPagasCompraCartao, campo `finalizado`,
-- todas as parcelas já venceram); arquivar, sim, precisa de um jeito de "tirar
-- da lista principal sem apagar nada" depois que a compra terminou de
-- parcelar.
--
-- Simples alter de coluna, sem view nenhuma envolvida.
-- =============================================================================

alter table public.compras_cartao
  add column if not exists arquivado boolean not null default false;

comment on column public.compras_cartao.arquivado is
  'Fase 4, parte 90 — compra no cartão "aposentada" (já finalizou todas as parcelas): some da lista principal de "Compras no cartão", mas continua existindo inteira. Ver Store.arquivarCompraCartao/desarquivarCompraCartao — só pode ser arquivada quando Calc.parcelasPagasCompraCartao(...).finalizado for true.';
