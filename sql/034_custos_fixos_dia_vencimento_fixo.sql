-- =====================================================================
-- FLYNOW GESTÃO — Fase 4, parte 43
-- Custos Fixos ganha um "dia fixo do mês" pra vencimento (dia_vencimento),
-- em vez de uma data única que precisava ser atualizada manualmente todo
-- mês depois de pagar. Pedido da usuária: "PRECISO QUE ESSA DATA SEJA UM
-- DIA FIXO NO MES E SEJA ALERTADO MENSALMENTE."
-- =====================================================================
-- Como rodar: cole este arquivo inteiro no SQL Editor do Supabase → Run.
-- Só adiciona uma coluna nova (nullable) — não mexe em nenhum dado
-- existente. A coluna antiga "data_vencimento" continua existindo e
-- funcionando normalmente pra quem ainda não migrou pra dia fixo (a
-- migração acontece sozinha, pela tela, na próxima vez que o custo fixo
-- for editado e salvo — ver js/render-custosfixos.js). Seguro rodar mais
-- de uma vez.
-- =====================================================================

alter table public.custos_fixos
  add column if not exists dia_vencimento smallint;

alter table public.custos_fixos drop constraint if exists custos_fixos_dia_vencimento_check;
alter table public.custos_fixos add constraint custos_fixos_dia_vencimento_check check (dia_vencimento is null or dia_vencimento between 1 and 31);

comment on column public.custos_fixos.dia_vencimento is 'Fase 4/parte 43 — dia fixo do mês (1 a 31) em que este custo fixo normalmente vence. Quando preenchido, o sistema recalcula sozinho a PRÓXIMA ocorrência (mês atual ou o seguinte, conforme a data de hoje) toda vez que a tela é aberta — nunca mais precisa atualizar manualmente depois de pagar. Null = custo fixo ainda usando o campo antigo (data_vencimento), uma data única.';

-- =====================================================================
-- FIM.
-- =====================================================================
