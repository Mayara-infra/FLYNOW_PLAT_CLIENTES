-- =====================================================================
-- FLYNOW GESTÃO — Venda fiado: data prevista de pagamento
-- =====================================================================
-- Pedido da Mayara: "quero a opção quando eu colocar fiado, tenha a opção
-- de data prevista de pagamento, e nas vendas fiados ainda não recebida me
-- sinalizar quando tiver perto de receber".
--
-- Coluna nullable e aditiva — vendas fiado já existentes (sem essa data)
-- continuam funcionando normalmente, só aparecem sem o selo de vencimento
-- na tela de Entradas (ver _ent_badgeVencimentoFiado, js/render-entradas.js).
-- Nenhuma mudança de RLS: "vendas_all" (migration 003) já é
-- company_id-only, sem restrição por papel — esta coluna entra no mesmo
-- guarda-chuva.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase e execute. É seguro rodar mais de uma vez.
-- =====================================================================

alter table public.vendas add column if not exists data_prevista_pagamento date;

comment on column public.vendas.data_prevista_pagamento is 'Só relevante quando status=''fiado'' — quando a usuária espera receber. Opcional (pode ficar em branco). Usado pela tela de Entradas (card "Vendas fiado ainda não recebidas") pra avisar quando está perto do vencimento ou já atrasada, via Calc.diasParaVencer.';

-- =====================================================================
-- FIM.
-- =====================================================================
