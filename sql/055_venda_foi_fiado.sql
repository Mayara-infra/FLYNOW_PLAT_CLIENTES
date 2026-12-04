-- =====================================================================
-- 055 — "um local FIADOS, onde fica consolidado todos os fiados
-- cadastrados, em status, em aberto, concluido, vencido" (pedido da
-- Mayara).
--
-- Problema: hoje, quando uma venda fiado é totalmente recebida
-- (Store.marcarVendaRecebida / registrarPagamentoParcialVenda), o campo
-- vendas.status vira 'pago' de novo — exatamente igual a uma venda que
-- nunca foi fiado. Isso apaga o rastro de que ela já foi fiado algum
-- dia, e por isso não dava pra montar uma lista de "fiados concluídos".
--
-- Solução: nova coluna foi_fiado, gravada UMA VEZ na criação da venda
-- (Store.addVenda) e NUNCA mais alterada depois — nem quando o
-- pagamento é recebido. Puramente aditivo (migration zero-downtime,
-- mesmo padrão de sempre neste projeto): nenhuma coluna existente muda
-- de tipo/nome, nenhuma linha é excluída.
-- =====================================================================

alter table public.vendas
  add column if not exists foi_fiado boolean not null default false;

-- Toda venda que HOJE está com status='fiado' obviamente foi fiado —
-- cobre o caso mais comum e óbvio.
update public.vendas
set foi_fiado = true
where status = 'fiado' and foi_fiado = false;

-- Backfill best-effort para vendas já 'pago' DE ANTES desta migration,
-- que foram fiado no passado mas já foram recebidas — o sistema não tem
-- 100% de certeza nesses casos (não existia nenhum campo gravando isso
-- antes), então usamos os dois sinais mais fortes disponíveis:
--
-- 1) data_prevista_pagamento preenchida — esse campo só é usado/tem
--    sentido para venda fiado (ver sql/050); se está preenchido, a
--    venda quase certamente começou como fiado.
update public.vendas
set foi_fiado = true
where foi_fiado = false
  and data_prevista_pagamento is not null;

-- 2) venda com uma Entrada vinculada cuja descrição menciona "fiado" ou
--    "pagamento parcial"/"quitação" (texto gerado por
--    Store.marcarVendaRecebida / Store.registrarPagamentoParcialVenda
--    quando a venda não tinha uma descrição própria — ver esses dois
--    métodos em js/store.js).
update public.vendas v
set foi_fiado = true
where v.foi_fiado = false
  and exists (
    select 1 from public.entradas e
    where e.venda_id = v.id
      and (
        e.descricao ilike '%fiado%'
        or e.descricao ilike '%pagamento parcial%'
        or e.descricao ilike '%quita%'
      )
  );

-- NOTA: este backfill não tem como recuperar 100% do histórico — uma
-- venda fiado antiga, já quitada, SEM data prevista de pagamento E com
-- uma Entrada de descrição totalmente customizada (sem nenhuma destas
-- palavras) continua invisível em "Fiados → Concluído". É uma limitação
-- conhecida e aceitável: a partir de agora (toda venda nova), o
-- histórico fica completo e confiável para sempre.
